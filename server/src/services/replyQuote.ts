/**
 * Replies to a message (owner, 2026-11-29: "the message I'm replying to doesn't seem to reach Aastha";
 * 2026-12-01: "using the reply option, it's not getting the context").
 *
 * The app stores a reply as
 *     > Replying to <who>: "<quoted text>"
 *
 *     <their new message>
 * (<who> is "Aastha"/"Aastik" or "myself"; old messages have no <who>). For the model it becomes a clear note:
 *     [Replying to your earlier message: "<quoted text>"]
 *     <their new message>
 * Two fixes on 2026-12-01:
 *  - the header is found at the start of ANY line: several quick messages are sent joined by "\n", so a reply that
 *    wasn't the first one used to go through as raw text;
 *  - `findQuotedContext` finds the quoted message in the saved chat and returns the bit of conversation around it,
 *    so replying to something from days ago (outside the history she sees) still has its context.
 * The stored chat is unchanged (the app draws the quote as a small WhatsApp-style chip).
 */
export const REPLY_RE = /^> Replying to(?: ([^:"\n]{1,30}))?: "([\s\S]*?)"\n\n/;
const REPLY_ANY_RE = /(^|\n)> Replying to(?: ([^:"\n]{1,30}))?: "([\s\S]*?)"\n\n/;

export const parseReply = (text: string): { who: string | null; quote: string; body: string; before: string } | null => {
  const t = String(text || '');
  const m = REPLY_ANY_RE.exec(t);
  if (!m) return null;
  return { who: m[2] ? m[2].trim() : null, quote: m[3], before: t.slice(0, m.index + m[1].length), body: t.slice(m.index + m[0].length) };
};

const MAX_QUOTE = 500;
const clip = (s: string, n: number) => { const q = s.replace(/\s+/g, ' ').trim(); return q.length > n ? `${q.slice(0, n)}…` : q; };

export const replyForModel = (text: string, context?: string): string => {
  const r = parseReply(text);
  if (!r) return text;
  const whose = !r.who ? 'an earlier message' : /^(myself|me|you)$/i.test(r.who) ? 'their own earlier message' : 'your earlier message';
  const note = `[Replying to ${whose}: "${clip(r.quote, MAX_QUOTE)}"${context ? `. ${context}` : ''}]`;
  return `${r.before}${note}\n${r.body}`;
};

/** The same for every message in a history window (strings only; images stay as they are). */
export const repliesForModel = <T extends { role: string; content: any }>(msgs: T[]): T[] =>
  msgs.map((m) => (m.role === 'user' && typeof m.content === 'string' && REPLY_ANY_RE.test(m.content) ? { ...m, content: replyForModel(m.content) } : m));

const norm = (s: string) => String(s || '').replace(/^> Replying to[^\n]*\n\n/, '').replace(/\s+/g, ' ').trim().toLowerCase();

const ago = (ms: number) => {
  const h = Math.round(ms / 3_600_000);
  if (h < 1) return 'a little earlier';
  if (h < 36) return `about ${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
};

/**
 * Where in the saved chat is the quoted message, and what was said around it? `older` is the decrypted chat (oldest
 * first) BEFORE the history window she already sees; returns a short note, or '' when it's not found / not needed.
 */
export const findQuotedContext = (quote: string, older: { role: string; content: string; timestamp: Date | string }[], botName: string, now = new Date()): string => {
  const want = norm(quote).slice(0, 80);
  if (want.length < 3 || !older.length) return '';
  let idx = -1;
  for (let i = older.length - 1; i >= 0; i--) {
    if (norm(older[i].content).startsWith(want) || (want.length >= 20 && norm(older[i].content).includes(want))) { idx = i; break; }
  }
  if (idx < 0) return '';
  const around = older.slice(Math.max(0, idx - 2), idx + 2);
  const lines = around.map((m) => `${m.role === 'assistant' ? botName : 'them'}: "${clip(m.content.replace(/^> Replying to[^\n]*\n\n/, ''), 160)}"`).join(' / ');
  return `That was ${ago(now.getTime() - new Date(older[idx].timestamp).getTime())}; the chat around it: ${lines}`;
};
