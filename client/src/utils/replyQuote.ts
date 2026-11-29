/**
 * Replies to a message, WhatsApp style (owner, 2026-11-29).
 * Stored as  > Replying to <who>: "<quote>"\n\n<message>   (<who> = the companion's name or "myself").
 * Old messages have no <who>. The server turns this into a clear note for the model (server/src/services/replyQuote.ts).
 */
export const REPLY_RE = /^> Replying to(?: ([^:"\n]{1,30}))?: "([\s\S]*?)"\n\n/;
const MAX_QUOTE = 500;

export interface ParsedReply { who: string | null; quote: string; body: string }

export const parseReply = (text: string): ParsedReply | null => {
  const m = REPLY_RE.exec(String(text || ''));
  if (!m) return null;
  return { who: m[1] ? m[1].trim() : null, quote: m[2], body: String(text).slice(m[0].length) };
};

/** The message without its quote header (replying to a reply must not stack quotes). */
export const stripReply = (text: string) => { const r = parseReply(text); return r ? r.body : String(text || ''); };

/** Builds the stored text. The quote is one line (so it can never break the header) and capped. */
export const makeReply = (quote: string, who: string, text: string) => {
  const q = stripReply(quote).replace(/<proposal\b[^>]*>/gi, '').replace(/\s+/g, ' ').replace(/"\s*$/, '').trim().slice(0, MAX_QUOTE);
  return q ? `> Replying to ${who}: "${q}"\n\n${text}` : text;
};

/** The first few words, then "…". */
export const shortQuote = (quote: string, max = 70) => {
  const q = quote.replace(/\s+/g, ' ').trim();
  return q.length > max ? `${q.slice(0, max).replace(/\s+\S*$/, '')}…` : q;
};
