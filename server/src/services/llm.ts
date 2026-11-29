/**
 * LLM provider layer (ROADMAP A1, A3, A7, A8).
 *
 * - One ordered model chain per task (configurable via env), Groq first, Gemini as the last resort.
 * - Per key+model cooldowns: a 429 honours `Retry-After` and that pair is skipped (not hammered)
 *   until it expires; 5xx cools briefly; 404/decommissioned marks the model dead for an hour.
 * - Streaming never restarts once text has reached the user (no duplicated/garbled replies).
 * - Reasoning models are asked to hide their thinking, and any <think>…</think> that still
 *   arrives is stripped before it can reach the user.
 * - Image messages go to a vision-capable model instead of being silently dropped.
 */
import Groq from 'groq-sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type ContentPart = { type: string; text?: string; image_url?: { url: string } };
export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
}

export type Task = 'chat' | 'chat_lite' | 'vision' | 'brain' | 'think' | 'side';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
const list = (v: string | undefined, fallback: string[]) =>
  v ? v.split(',').map((s) => s.trim()).filter(Boolean) : fallback;

/**
 * Ordered model chains. Override per deploy without code changes (AI_CHAT_MODELS, AI_CHAT_LITE_MODELS, ...).
 * An entry is a Groq model id, or "cerebras:<model>" for Cerebras (used only when CEREBRAS_API_KEY is set).
 * Gemini is always the last resort after these.
 *
 * 2026-11-29: Groq shut down llama-3.3-70b-versatile, llama-3.1-8b-instant, qwen/qwen3-32b and the Llama 4 models
 * for free/dev accounts (Aug 2026 and earlier). The old chain was 3 dead models + Gemini, so almost every reply came
 * from Gemini's small free quota → "she's unavailable". Groq limits are per ACCOUNT and per MODEL, so spreading the
 * work over different models (not more keys) is what adds room: replies, quick decisions and background jobs each
 * get their own model first.
 */
export const MODEL_CHAINS: Record<Task, string[]> = {
  // Replies (Pro, and a free user's first 15 messages of the day): the strongest model first
  chat: list(process.env.AI_CHAT_MODELS, ['openai/gpt-oss-120b', 'cerebras:gpt-oss-120b', 'qwen/qwen3.8-27b', 'cerebras:qwen-3.8-27b', 'openai/gpt-oss-20b']),
  // Free user after 15 messages: a smaller model first, the big one only as a fallback (keeps its quota for Pro)
  chat_lite: list(process.env.AI_CHAT_LITE_MODELS, ['qwen/qwen3.8-27b', 'cerebras:qwen-3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b']),
  // Messages that contain images (Gemini also reads images and is the fallback)
  vision: list(process.env.AI_VISION_MODELS, ['qwen/qwen3.8-27b']),
  // "Think deeper" mode: reasoning returned separately (never in the reply)
  think: list(process.env.AI_THINK_MODELS, ['openai/gpt-oss-120b', 'cerebras:gpt-oss-120b', 'qwen/qwen3.8-27b']),
  // Small JSON decisions (mood / listen-vs-reply)
  brain: list(process.env.AI_BRAIN_MODELS, ['openai/gpt-oss-20b', 'qwen/qwen3.8-27b']),
  // Background jobs (quick replies, memory, notification lines, The Web, letters, nudges): never the reply model
  // first, so they can't use up the quota the next reply needs
  side: list(process.env.AI_SIDE_MODELS, ['openai/gpt-oss-20b', 'cerebras:qwen-3.8-27b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b']),
};

// Gemini = last resort. gemini-2.5-flash shuts down on 1 Dec 2026 (2026-11-29), so: the current stable Flash, then
// Flash-Lite. Gemini limits are per Google Cloud PROJECT, so keys from different projects really add room.
const GEMINI_MODELS = list(process.env.AI_GEMINI_MODELS || process.env.AI_GEMINI_FALLBACK_MODEL, ['gemini-3.8-flash', 'gemini-3.5-flash-lite']);
const GEMINI_SLOTS = 2; // a request may try two Gemini (key, model) pairs before giving up
// Total provider calls per request before giving up. Failed calls are fast (a 429 answers at once), so trying more
// models / keys costs little and saves a "she's unavailable" (was 4, 2026-11-29).
export const MAX_ATTEMPTS = 7;
// If everything is cooling down but one comes back within this long, wait for it once instead of giving up
const SHORT_WAIT_MS = 6_000;

const groqKeys = list(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY, []);
const cerebrasKeys = list(process.env.CEREBRAS_API_KEYS || process.env.CEREBRAS_API_KEY, []);
// Keys of one account share its limits: after a few keys of the same model, trying more only wastes attempts
const MAX_KEYS_PER_MODEL = 2;
const geminiKeys = list(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY || process.env.API_KEY, []);

// ---------------------------------------------------------------------------
// Health tracking (cooldowns / dead models)
// ---------------------------------------------------------------------------
const cooldownUntil = new Map<string, number>(); // `${keyIdx}|${model}` -> epoch ms
const deadModelUntil = new Map<string, number>(); // model -> epoch ms

const pairKey = (keyIdx: number, model: string) => `${keyIdx}|${model}`;
const now = () => Date.now();

export const _health = {
  reset() {
    cooldownUntil.clear();
    deadModelUntil.clear();
  },
  snapshot() {
    return { cooldowns: Object.fromEntries(cooldownUntil), dead: Object.fromEntries(deadModelUntil) };
  },
};

const getHeader = (headers: any, name: string): string | undefined => {
  if (!headers) return undefined;
  if (typeof headers.get === 'function') return headers.get(name) ?? undefined;
  return headers[name] ?? headers[name.toLowerCase()];
};

/** Parses Retry-After (seconds or HTTP date) and Groq's x-ratelimit-reset-* style ("7.66s", "2m59.5s"). */
export const retryAfterMs = (err: any, fallbackMs: number): number => {
  const ra = getHeader(err?.headers, 'retry-after');
  if (ra) {
    const secs = Number(ra);
    if (!isNaN(secs)) return Math.max(1000, secs * 1000);
    const date = Date.parse(ra);
    if (!isNaN(date)) return Math.max(1000, date - now());
  }
  const reset = getHeader(err?.headers, 'x-ratelimit-reset-requests') || getHeader(err?.headers, 'x-ratelimit-reset-tokens');
  if (reset) {
    const m = /(?:(\d+)m)?(?:([\d.]+)s)?/.exec(reset);
    if (m && (m[1] || m[2])) return Math.max(1000, (Number(m[1] || 0) * 60 + Number(m[2] || 0)) * 1000);
  }
  return fallbackMs;
};

export const classifyError = (err: any): 'rate_limit' | 'model_gone' | 'server' | 'client' => {
  const status = err?.status;
  const msg = String(err?.message || '').toLowerCase();
  if (status === 429) return 'rate_limit';
  if (status === 404 || msg.includes('decommissioned') || msg.includes('does not exist') || msg.includes('model_not_found'))
    return 'model_gone';
  if (status === undefined || status >= 500) return 'server';
  return 'client'; // 400/401/403/413, retrying the same request elsewhere may still help (e.g. other key)
};

const recordFailure = (keyIdx: number, model: string, err: any) => {
  const kind = classifyError(err);
  if (kind === 'rate_limit') cooldownUntil.set(pairKey(keyIdx, model), now() + retryAfterMs(err, 20_000));
  else if (kind === 'model_gone') deadModelUntil.set(model, now() + 60 * 60_000);
  else if (kind === 'server') cooldownUntil.set(pairKey(keyIdx, model), now() + 10_000);
  else cooldownUntil.set(pairKey(keyIdx, model), now() + 60_000); // e.g. invalid key
  console.warn(`[LLM] ${model} (key ${keyIdx}) failed: ${kind} ${err?.status ?? ''} ${String(err?.message || '').slice(0, 120)}`);
};

/** Candidate (model, keyIdx) pairs in priority order, skipping dead models and cooling pairs. */
export const candidates = (models: string[], keyCount: number | ((model: string) => number), perModel = Infinity): Array<{ model: string; keyIdx: number }> => {
  const out: Array<{ model: string; keyIdx: number }> = [];
  const t = now();
  for (const model of models) {
    if ((deadModelUntil.get(model) || 0) > t) continue;
    const n = typeof keyCount === 'function' ? keyCount(model) : keyCount;
    const start = n > 0 ? Math.floor(Math.random() * n) : 0; // spread load across keys
    let taken = 0;
    for (let i = 0; i < n && taken < perModel; i++) {
      const keyIdx = (start + i) % n;
      if ((cooldownUntil.get(pairKey(keyIdx, model)) || 0) > t) continue;
      out.push({ model, keyIdx });
      taken++;
    }
  }
  return out;
};

// ---------------------------------------------------------------------------
// <think> stripping (works across chunk boundaries)
// ---------------------------------------------------------------------------
export const createThinkStripper = () => {
  let buffer = '';
  let inThink = false;
  const OPEN = '<think>';
  const CLOSE = '</think>';

  const push = (chunk: string): string => {
    buffer += chunk;
    let out = '';
    while (buffer.length) {
      if (inThink) {
        const end = buffer.indexOf(CLOSE);
        if (end === -1) {
          buffer = buffer.slice(Math.max(0, buffer.length - CLOSE.length)); // keep possible partial tag
          return out;
        }
        buffer = buffer.slice(end + CLOSE.length);
        inThink = false;
        continue;
      }
      const start = buffer.indexOf(OPEN);
      if (start === -1) {
        // Hold back a possible partial "<think" at the end
        let hold = 0;
        for (let k = Math.min(OPEN.length - 1, buffer.length); k > 0; k--) {
          if (OPEN.startsWith(buffer.slice(-k))) { hold = k; break; }
        }
        out += buffer.slice(0, buffer.length - hold);
        buffer = buffer.slice(buffer.length - hold);
        return out;
      }
      out += buffer.slice(0, start);
      buffer = buffer.slice(start + OPEN.length);
      inThink = true;
    }
    return out;
  };

  const flush = (): string => {
    const rest = inThink ? '' : buffer;
    buffer = '';
    return rest;
  };

  return { push, flush };
};

// ---------------------------------------------------------------------------
// Provider adapters
// ---------------------------------------------------------------------------
const groqClients = new Map<number, Groq>();
const groqClient = (idx: number) => {
  if (!groqClients.has(idx)) groqClients.set(idx, new Groq({ apiKey: groqKeys[idx], maxRetries: 0 }));
  return groqClients.get(idx)!;
};

const textOnly = (c: string | ContentPart[]) =>
  typeof c === 'string' ? c : c.filter((p) => p.type === 'text').map((p) => p.text || '').join('\n') || '[image]';

const hasImages = (messages: LlmMessage[]) =>
  messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'));

/** Only the newest user message keeps its images; older ones become text (keeps payloads small). */
const prepareForGroq = (messages: LlmMessage[], allowImages: boolean) => {
  const lastUserIdx = messages.map((m) => m.role).lastIndexOf('user');
  return messages.map((m, i) => ({
    role: m.role,
    content: allowImages && i === lastUserIdx && Array.isArray(m.content) ? m.content : textOnly(m.content),
  }));
};

/** Models that take images in the newest message (others get text only). */
const readsImages = (model: string) => /qwen3\.[0-9]|llama-4|vision|muse/i.test(model);

/**
 * A model that doesn't know one of our reasoning options answers 400. Instead of losing the model for a minute,
 * send the same request once more without them (new / preview models differ in what they accept).
 */
const withoutUnsupported = async <T,>(body: any, send: (b: any) => Promise<T>): Promise<T> => {
  try {
    return await send(body);
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    const extras = ['reasoning_effort', 'reasoning_format', 'include_reasoning'].filter((k) => k in body);
    if (err?.status === 400 && extras.length && /reasoning|unsupported|not supported|unknown|invalid/.test(msg)) {
      const plain = { ...body };
      for (const k of extras) delete plain[k];
      return await send(plain);
    }
    throw err;
  }
};

/** Reasoning models: ask the API to keep thinking out of the content. */
const reasoningParams = (model: string, showReasoning = false): Record<string, any> => {
  // Qwen3 thinks by default, and HIDDEN thinking still uses max_tokens: with a short reply budget it could think
  // the whole budget away and answer with nothing (the app then showed "I'm a little overwhelmed…").
  // Normal chat / JSON → thinking OFF. Only "think deeper" (showReasoning) keeps it, shown separately.
  if (model.startsWith('qwen/qwen3')) return showReasoning ? { reasoning_format: 'parsed' } : { reasoning_effort: 'none' };
  if (model.startsWith('openai/gpt-oss'))
    return showReasoning ? { reasoning_effort: 'medium', include_reasoning: true } : { reasoning_effort: 'low', include_reasoning: false };
  return {};
};

interface CallOpts {
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  /** Receives the model's reasoning separately (think task). Never mixed into the reply text. */
  onReasoning?: (text: string) => void;
  /**
   * Why the stream ended (2026-11-25, replies cut mid-sentence): 'stop' = the model finished, 'length' = it hit
   * max tokens, 'broken' = the connection died after some text (we never restart, it would duplicate text).
   */
  onFinish?: (reason: FinishReason) => void;
}
export type FinishReason = 'stop' | 'length' | 'broken';

/** A stream piece: reply text, or reasoning (kept separate). */
export type StreamPiece = string | { reasoning: string };

export interface ProviderAdapter {
  stream(model: string, keyIdx: number, messages: LlmMessage[], opts: CallOpts): AsyncIterable<StreamPiece>;
  complete(model: string, keyIdx: number, messages: LlmMessage[], opts: CallOpts): Promise<string>;
}

const groqAdapter: ProviderAdapter = {
  async *stream(model, keyIdx, messages, opts) {
    const body: any = {
      model,
      messages: prepareForGroq(messages, readsImages(model)),
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 1024,
      stream: true,
      ...reasoningParams(model, !!opts.onReasoning),
    };
    const completion: any = await withoutUnsupported(body, (b) => groqClient(keyIdx).chat.completions.create(b));
    let finish = '';
    for await (const chunk of completion) {
      const delta = chunk?.choices?.[0]?.delta || {};
      if (chunk?.choices?.[0]?.finish_reason) finish = String(chunk.choices[0].finish_reason);
      if (delta.reasoning) yield { reasoning: String(delta.reasoning) };
      if (delta.content) yield delta.content as string;
    }
    opts.onFinish?.(finish === 'length' ? 'length' : 'stop');
  },
  async complete(model, keyIdx, messages, opts) {
    const body: any = {
      model,
      messages: prepareForGroq(messages, readsImages(model)),
      temperature: opts.temperature ?? 0.6,
      max_tokens: opts.maxTokens ?? 500,
      response_format: opts.json ? { type: 'json_object' } : undefined,
      ...reasoningParams(model),
    };
    const completion: any = await withoutUnsupported(body, (b) => groqClient(keyIdx).chat.completions.create(b));
    return completion?.choices?.[0]?.message?.content || '';
  },
};

const toGemini = (messages: LlmMessage[]) => {
  const system = messages.filter((m) => m.role === 'system').map((m) => textOnly(m.content)).join('\n\n');
  const convo = messages.filter((m) => m.role !== 'system');
  const contents = convo.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: Array.isArray(m.content)
      ? m.content.map((p) => {
          if (p.type === 'image_url' && p.image_url?.url?.startsWith('data:')) {
            const [meta, data] = p.image_url.url.split(',');
            const mimeType = meta.slice(5).split(';')[0] || 'image/jpeg';
            return { inlineData: { mimeType, data } };
          }
          return { text: p.text || '' };
        })
      : [{ text: m.content || ' ' }],
  }));
  return { system, contents };
};

const geminiAdapter: ProviderAdapter = {
  async *stream(model, keyIdx, messages, opts) {
    const { system, contents } = toGemini(messages);
    const gm = new GoogleGenerativeAI(geminiKeys[keyIdx]).getGenerativeModel({
      model,
      systemInstruction: system || undefined,
      generationConfig: { temperature: opts.temperature ?? 0.7, maxOutputTokens: opts.maxTokens ?? 1024 },
    });
    const result = await gm.generateContentStream({ contents });
    let finish = '';
    for await (const chunk of result.stream) {
      const fr = (chunk as any)?.candidates?.[0]?.finishReason;
      if (fr) finish = String(fr);
      const text = chunk.text();
      if (text) yield text;
    }
    opts.onFinish?.(finish === 'MAX_TOKENS' ? 'length' : 'stop');
  },
  async complete(model, keyIdx, messages, opts) {
    const { system, contents } = toGemini(messages);
    const gm = new GoogleGenerativeAI(geminiKeys[keyIdx]).getGenerativeModel({
      model,
      systemInstruction: system || undefined,
      generationConfig: {
        temperature: opts.temperature ?? 0.6,
        maxOutputTokens: opts.maxTokens ?? 500,
        ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      },
    });
    const result = await gm.generateContent({ contents });
    return result.response.text();
  },
};

// Cerebras (optional, 2026-11-29): OpenAI-style chat completions, on only when CEREBRAS_API_KEY is set.
// Chain entries look like "cerebras:gpt-oss-120b"; the prefix is removed before calling the API.
const CEREBRAS_URL = 'https://api.cerebras.ai/v1/chat/completions';
const cerebrasModel = (m: string) => m.replace(/^cerebras:/, '');
const httpError = async (r: Response) => {
  const text = await r.text().catch(() => '');
  const h: Record<string, string> = {};
  r.headers.forEach((v, k) => { h[k] = v; });
  return Object.assign(new Error(`cerebras ${r.status}: ${text.slice(0, 200)}`), { status: r.status, headers: h });
};
const cerebrasBody = (model: string, messages: LlmMessage[], opts: CallOpts, stream: boolean) => ({
  model: cerebrasModel(model),
  messages: messages.map((m) => ({ role: m.role, content: textOnly(m.content) })),
  temperature: opts.temperature ?? 0.7,
  max_completion_tokens: opts.maxTokens ?? (stream ? 1024 : 500),
  stream,
  ...(opts.json && !stream ? { response_format: { type: 'json_object' } } : {}),
  ...(/gpt-oss/.test(model) ? { reasoning_effort: opts.onReasoning ? 'medium' : 'low' } : {}),
});
const cerebrasSend = (keyIdx: number, body: any) => fetch(CEREBRAS_URL, {
  method: 'POST',
  headers: { Authorization: `Bearer ${cerebrasKeys[keyIdx]}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}).then(async (r) => { if (!r.ok) throw await httpError(r); return r; });

const cerebrasAdapter: ProviderAdapter = {
  async *stream(model, keyIdx, messages, opts) {
    const r = await withoutUnsupported(cerebrasBody(model, messages, opts, true), (b) => cerebrasSend(keyIdx, b));
    const reader = (r.body as any).getReader();
    const dec = new TextDecoder();
    let buf = '';
    let finish = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        let chunk: any;
        try { chunk = JSON.parse(data); } catch { continue; }
        const c = chunk?.choices?.[0];
        if (c?.finish_reason) finish = String(c.finish_reason);
        if (c?.delta?.reasoning) yield { reasoning: String(c.delta.reasoning) };
        if (c?.delta?.content) yield String(c.delta.content);
      }
    }
    opts.onFinish?.(finish === 'length' ? 'length' : 'stop');
  },
  async complete(model, keyIdx, messages, opts) {
    const r = await withoutUnsupported(cerebrasBody(model, messages, opts, false), (b) => cerebrasSend(keyIdx, b));
    const j: any = await r.json();
    return j?.choices?.[0]?.message?.content || '';
  },
};

// Adapters are swappable for tests.
const adapters = { groq: groqAdapter, gemini: geminiAdapter, cerebras: cerebrasAdapter };
export const _setAdaptersForTest = (a: Partial<typeof adapters>, keys?: { groq?: number; gemini?: number; cerebras?: number }) => {
  Object.assign(adapters, a);
  if (keys?.groq !== undefined) groqKeys.splice(0, groqKeys.length, ...Array(keys.groq).fill('test'));
  if (keys?.gemini !== undefined) geminiKeys.splice(0, geminiKeys.length, ...Array(keys.gemini).fill('test'));
  if (keys?.cerebras !== undefined) cerebrasKeys.splice(0, cerebrasKeys.length, ...Array(keys.cerebras).fill('test'));
};

type Provider = 'groq' | 'gemini' | 'cerebras';
type Attempt = { provider: Provider; model: string; keyIdx: number };
const providerOf = (model: string): Provider => (model.startsWith('cerebras:') ? 'cerebras' : 'groq');
const keysFor = (model: string) => (providerOf(model) === 'cerebras' ? cerebrasKeys.length : groqKeys.length);

/** Images go to the vision chain; anything else stays on its own task. */
const effectiveTask = (task: Task, messages: LlmMessage[]): Task =>
  (task === 'chat' || task === 'chat_lite') && hasImages(messages) ? 'vision' : task;

const plan = (task: Task, messages: LlmMessage[]): Attempt[] => {
  const chainAttempts: Attempt[] = candidates(MODEL_CHAINS[effectiveTask(task, messages)], keysFor, MAX_KEYS_PER_MODEL)
    .map((c) => ({ provider: providerOf(c.model), ...c }));
  const geminiAttempts: Attempt[] = candidates(GEMINI_MODELS, geminiKeys.length, 1)
    .slice(0, GEMINI_SLOTS)
    .map((c) => ({ provider: 'gemini', ...c }));
  // Reserve the last slot for Gemini so a Groq-wide outage still gets an answer.
  return [...chainAttempts.slice(0, MAX_ATTEMPTS - geminiAttempts.length), ...geminiAttempts];
};

/** ms until the soonest cooling (key, model) pair of this task is usable again, or null if none is cooling. */
const soonestRecovery = (task: Task, messages: LlmMessage[]): number | null => {
  const models = new Set(MODEL_CHAINS[effectiveTask(task, messages)]);
  let best: number | null = null;
  const t = now();
  for (const [k, until] of cooldownUntil) {
    const model = k.slice(k.indexOf('|') + 1);
    if (!models.has(model) || until <= t) continue;
    if (best === null || until - t < best) best = until - t;
  }
  return best;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class LlmUnavailableError extends Error {
  constructor() {
    super('All AI providers are busy or unavailable');
    this.name = 'LlmUnavailableError';
  }
}

/**
 * Streams a reply. Tries providers until one produces the first chunk; after that it never
 * switches (a mid-stream failure just ends the stream, partial text is kept, not duplicated).
 */
export async function* streamChat(
  messages: LlmMessage[],
  opts: CallOpts & { task?: Task } = {}
): AsyncGenerator<string> {
  for (let pass = 0; pass < 2; pass++) {
  if (pass === 1) {
    const wait = soonestRecovery(opts.task || 'chat', messages);
    if (wait === null || wait > SHORT_WAIT_MS) break;
    await sleep(wait + 50);
  }
  const attempts = plan(opts.task || 'chat', messages);
  for (const a of attempts) {
    const stripper = createThinkStripper();
    let started = false;
    try {
      for await (const piece of adapters[a.provider].stream(a.model, a.keyIdx, messages, opts)) {
        if (typeof piece !== 'string') {
          if (opts.onReasoning && piece.reasoning) opts.onReasoning(piece.reasoning);
          continue;
        }
        const text = stripper.push(piece);
        if (text) {
          started = true;
          yield text;
        }
      }
      const tail = stripper.flush();
      if (tail) {
        started = true;
        yield tail;
      }
      if (started) return;
      // Empty completion, treat like a soft failure and try the next candidate
      console.warn(`[LLM] ${a.model} returned an empty stream; trying next.`);
    } catch (err) {
      recordFailure(a.keyIdx, a.model, err);
      if (started) {
        console.warn('[LLM] Stream broke after partial output, ending without retry to avoid duplicate text.');
        opts.onFinish?.('broken');
        return;
      }
    }
  }
  }
  throw new LlmUnavailableError();
}

/** Non-streaming completion (JSON tasks, summaries). */
export const completeChat = async (messages: LlmMessage[], opts: CallOpts & { task?: Task } = {}): Promise<string> => {
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) {
      const wait = soonestRecovery(opts.task || 'chat', messages);
      if (wait === null || wait > SHORT_WAIT_MS) break;
      await sleep(wait + 50);
    }
    for (const a of plan(opts.task || 'chat', messages)) {
      try {
        const raw = await adapters[a.provider].complete(a.model, a.keyIdx, messages, { ...opts, onReasoning: undefined });
        const text = raw.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        if (text) return text;
      } catch (err) {
        recordFailure(a.keyIdx, a.model, err);
      }
    }
  }
  throw new LlmUnavailableError();
};
