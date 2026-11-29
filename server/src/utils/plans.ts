/**
 * What Free and Pro get (owner, 2026-11-29: "there's no difference between free and paid"). One place for it.
 *
 * Never behind Pro: safety / crisis replies and helplines, the app lock, data export, deleting your data.
 *
 *  - Messages:   Free 40 per rolling 24 h (a crisis message always goes through), Pro unlimited.
 *  - Model:      Free gets the best model for its first 15 messages of the window, then a smaller one first
 *                (the big one stays as fallback). Pro always gets the best model first.
 *  - Photos:     Free 3 per 24 h, Pro unlimited.
 *  - Memory:     Free remembers 15 things about you, Pro 40.
 *  - Letters:    Free gets the first weekly letter, Pro gets every week's.
 *  - Jam:        Free 15-minute sessions, Pro 30 / 45 (enforced in the app).
 *  - Voice (owner, 2026-11-29, "balanced"; Sarvam's Indian voice costs ~₹0.9 a voice note, the HF Space voice is free):
 *      Free        2 voice notes a day, standard voice (HF Space)
 *      Pro         10 a day in the Indian voice (Sarvam), at most 100 a month (keeps a heavy user under ~₹90 of
 *                  voice for ₹99), then the standard voice without a limit
 *      Voice Pass  ₹39 / 24 h: 20 voice notes + ~20 min of voice calls in the Indian voice, then the standard voice
 *  - Prices: Pro ₹99 / 30 days, Voice Pass ₹39 / 24 h (paymentController.ts).
 */
export const FREE_DAILY_MESSAGES = 40;
export const FREE_BEST_MODEL_MESSAGES = 15;
export const FREE_DAILY_PHOTOS = 3;
export const FREE_FACTS = 15;
export const PRO_FACTS = 40;

export const FREE_VOICE_NOTES = 2;
export const PRO_INDIAN_VOICE_NOTES = 10;
export const PRO_INDIAN_VOICE_MONTH = 100;
/** 'YYYY-MM' (India time) for the Pro monthly voice ceiling */
export const monthKey = (d = new Date()) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 7);
const proMonthUsed = (user: any) => (user?.proVoiceMonth?.key === monthKey() ? Number(user.proVoiceMonth.count || 0) : 0);
export const PASS_VOICE_NOTES = 20;
export const PASS_CALL_CHARS = 8_000; // ~20 minutes of her side of a voice call
const LEGACY_PASS_UNTIL = Date.parse('2026-12-01T00:00:00+05:30');

export const hasVoicePass = (user: any): boolean =>
  !!user?.voiceTopUpExpires && new Date(user.voiceTopUpExpires) > new Date();

export interface VoiceDecision { allowed: boolean; indian: boolean }
/**
 * May this reply be spoken, and in which voice? `call` = voice-call mode (counted in characters),
 * otherwise a voice note (counted per note). Counters live on the user and refill with the 24 h window.
 */
export const voiceFor = (user: any, call: boolean, chars = 0): VoiceDecision => {
  const notes = Number(user?.dailyVoiceCount || 0);
  const callChars = Number(user?.dailyCallChars || 0);
  const pass = hasVoicePass(user), pro = isProUser(user);
  // Passes sold as "unlimited" before the change keep that until they run out (all end by 1 Dec 2026)
  if (pass && new Date(user.voiceTopUpExpires).getTime() <= LEGACY_PASS_UNTIL) return { allowed: true, indian: true };
  if (pass && (call ? callChars + chars <= PASS_CALL_CHARS : notes < PASS_VOICE_NOTES)) return { allowed: true, indian: true };
  if (pro && !call && notes < PRO_INDIAN_VOICE_NOTES && proMonthUsed(user) < PRO_INDIAN_VOICE_MONTH) return { allowed: true, indian: true };
  if (pro || pass) return { allowed: true, indian: false };
  return { allowed: notes < FREE_VOICE_NOTES, indian: false };
};

export const isProUser = (user: any): boolean =>
  !!user?.isPro || (!!user?.subscriptionExpiresAt && new Date(user.subscriptionExpiresAt) > new Date());

export const factLimit = (user: any) => (isProUser(user) ? PRO_FACTS : FREE_FACTS);

/** Messages left in this window (Pro: 9999, shown as unlimited). */
export const messagesLeft = (user: any) =>
  isProUser(user) ? 9999 : Math.max(0, FREE_DAILY_MESSAGES - Number(user?.dailyMessageCount || 0));
