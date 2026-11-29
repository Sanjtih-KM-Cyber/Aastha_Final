/**
 * Pro Max: build your own plan (owner, 2026-11-29: "let them decide how much they want: the msgs, the notes and
 * voice call and all that"). 30 days, priced live from what they pick. Prices agreed with the owner:
 *
 *   Messages a day        40 (₹0) · 100 (₹19) · unlimited (₹39)          steps of 20 in between
 *   Indian-voice notes    50 (₹59) · 150 (₹149) · 300 (₹279) a month     steps of 10, up to 600 (₹0.95 each past 300)
 *   Voice call minutes    60 (₹79) · 200 (₹249) a month                  steps of 10, up to 600 (₹1.25 a minute past 200)
 *   Photos a day          3 (₹0) · 10 (₹8) · 20 (₹15) · unlimited (₹29)
 *   Extras                ₹29: 40 memories, every weekly letter, 30/45-min Jam, best model first
 * Minimum ₹29. In-between values are priced on the straight line between the agreed points, rounded to the rupee.
 *
 * The SERVER is the only place a price is decided: the order carries the selection, and verification re-prices it
 * and refuses any amount that doesn't match. client/src/utils/proMax.ts mirrors this for the live price only
 * (tests in both check the same totals).
 */
export const PRO_MAX_NOTE = 'pro_max';
export const PRO_MAX_DAYS = 30;
export const PRO_MAX_MIN_PRICE = 29;
export const CALL_CHARS_PER_MIN = 400; // her side of a call, same rate as the Voice Pass (8000 chars ≈ 20 min)

export const MESSAGE_OPTIONS = [40, 60, 80, 100, 120, 140, -1] as const; // -1 = unlimited
export const PHOTO_OPTIONS = [3, 10, 20, -1] as const;
export const NOTES_MAX = 600, CALLS_MAX = 600, STEP = 10;

const MESSAGE_POINTS: [number, number][] = [[40, 0], [100, 19], [160, 39]];
const NOTE_POINTS: [number, number][] = [[0, 0], [50, 59], [150, 149], [300, 279], [600, 564]];
const CALL_POINTS: [number, number][] = [[0, 0], [60, 79], [200, 249], [600, 749]];
const PHOTO_PRICES: Record<string, number> = { '3': 0, '10': 8, '20': 15, '-1': 29 };
const UNLIMITED_MESSAGES_PRICE = 39;
export const EXTRAS_PRICE = 29;

export interface ProMaxSelection { messages: number; notes: number; calls: number; photos: number; extras: boolean }

const along = (points: [number, number][], x: number) => {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
};

/** Only the values the app offers; anything else → null (never priced). */
export const normalizeSelection = (raw: any): ProMaxSelection | null => {
  if (!raw || typeof raw !== 'object') return null;
  const messages = Number(raw.messages), photos = Number(raw.photos), notes = Number(raw.notes), calls = Number(raw.calls);
  if (!(MESSAGE_OPTIONS as readonly number[]).includes(messages)) return null;
  if (!(PHOTO_OPTIONS as readonly number[]).includes(photos)) return null;
  if (!Number.isInteger(notes) || notes < 0 || notes > NOTES_MAX || notes % STEP) return null;
  if (!Number.isInteger(calls) || calls < 0 || calls > CALLS_MAX || calls % STEP) return null;
  return { messages, notes, calls, photos, extras: raw.extras === true };
};

export const priceParts = (s: ProMaxSelection) => ({
  messages: s.messages < 0 ? UNLIMITED_MESSAGES_PRICE : Math.round(along(MESSAGE_POINTS, s.messages)),
  notes: Math.round(along(NOTE_POINTS, s.notes)),
  calls: Math.round(along(CALL_POINTS, s.calls)),
  photos: PHOTO_PRICES[String(s.photos)] ?? 0,
  extras: s.extras ? EXTRAS_PRICE : 0,
});

/** Rupees for 30 days, or 0 when nothing above Free was picked (not sellable). */
export const priceOf = (s: ProMaxSelection): number => {
  const p = priceParts(s);
  const total = p.messages + p.notes + p.calls + p.photos + p.extras;
  return total > 0 ? Math.max(PRO_MAX_MIN_PRICE, total) : 0;
};

/** Compact form for the Razorpay order notes (strings, ≤ 256 chars). */
export const encodeSelection = (s: ProMaxSelection) => `m=${s.messages};n=${s.notes};c=${s.calls};p=${s.photos};x=${s.extras ? 1 : 0}`;
export const decodeSelection = (str: unknown): ProMaxSelection | null => {
  if (typeof str !== 'string' || str.length > 80) return null;
  const kv: Record<string, string> = {};
  for (const part of str.split(';')) { const [k, v] = part.split('='); if (k && v !== undefined) kv[k] = v; }
  return normalizeSelection({ messages: kv.m, notes: kv.n, calls: kv.c, photos: kv.p, extras: kv.x === '1' });
};

/** The plan as stored on the user once paid. */
export const planFromSelection = (s: ProMaxSelection, now = new Date()) => ({
  messages: s.messages, photos: s.photos, notes: s.notes, callMinutes: s.calls, extras: s.extras,
  startedAt: now, expiresAt: new Date(now.getTime() + PRO_MAX_DAYS * 86_400_000), usedNotes: 0, usedCallChars: 0,
});

/** The active Pro Max plan, or null. */
export const activeProMax = (user: any) => {
  const c = user?.customPlan;
  return c && c.expiresAt && new Date(c.expiresAt) > new Date() ? c : null;
};

/** What the app needs to show it (no internals). */
export const publicProMax = (user: any) => {
  const c = activeProMax(user);
  if (!c) return null;
  return {
    messages: c.messages, photos: c.photos, notes: c.notes, callMinutes: c.callMinutes, extras: !!c.extras, expiresAt: c.expiresAt,
    notesLeft: Math.max(0, Number(c.notes || 0) - Number(c.usedNotes || 0)),
    callMinutesLeft: Math.max(0, Math.floor((Number(c.callMinutes || 0) * CALL_CHARS_PER_MIN - Number(c.usedCallChars || 0)) / CALL_CHARS_PER_MIN)),
  };
};
