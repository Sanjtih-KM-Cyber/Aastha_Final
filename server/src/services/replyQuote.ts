/**
 * Replies to a message (owner, 2026-11-29: "the message I'm replying to doesn't seem to reach Aastha").
 *
 * The app stores a reply as
 *     > Replying to <who>: "<quoted text>"
 *
 *     <their new message>
 * (<who> is "Aastha"/"Aastik" or "myself"; old messages have no <who>). Shown to the model as-is it read like
 * part of the message and was often ignored or echoed back. For the model it's rewritten into a clear note:
 *     [Replying to your earlier message: "<quoted text>"]
 *     <their new message>
 * The stored chat is unchanged (the app draws the quote as a small WhatsApp-style chip).
 */
export const REPLY_RE = /^> Replying to(?: ([^:"\n]{1,30}))?: "([\s\S]*?)"\n\n/;

export const parseReply = (text: string): { who: string | null; quote: string; body: string } | null => {
  const m = REPLY_RE.exec(String(text || ''));
  if (!m) return null;
  return { who: m[1] ? m[1].trim() : null, quote: m[2], body: String(text).slice(m[0].length) };
};

const MAX_QUOTE = 500;

export const replyForModel = (text: string): string => {
  const r = parseReply(text);
  if (!r) return text;
  const quote = r.quote.replace(/\s+/g, ' ').trim();
  const q = quote.length > MAX_QUOTE ? `${quote.slice(0, MAX_QUOTE)}…` : quote;
  const whose = !r.who ? 'an earlier message' : /^(myself|me|you)$/i.test(r.who) ? 'their own earlier message' : 'your earlier message';
  return `[Replying to ${whose}: "${q}"]\n${r.body}`;
};

/** The same for every message in a history window (strings only; images stay as they are). */
export const repliesForModel = <T extends { role: string; content: any }>(msgs: T[]): T[] =>
  msgs.map((m) => (m.role === 'user' && typeof m.content === 'string' && REPLY_RE.test(m.content) ? { ...m, content: replyForModel(m.content) } : m));
