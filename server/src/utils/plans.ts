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
 *  - Prices: Pro ₹99 / 30 days, Voice Pass ₹39 / 24 h (paymentController.ts), Pro Max = build your own (utils/proMax.ts).
 */
import { activeProMax, CALL_CHARS_PER_MIN } from './proMax';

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

export const isProUser = (user: any): boolean =>
  !!user?.isPro || (!!user?.subscriptionExpiresAt && new Date(user.subscriptionExpiresAt) > new Date());

// ---- Pro Max (utils/proMax.ts): every limit is the more generous of Free / Pro / Pro Max ----
/** Best model first, 40 memories, every letter, long Jam: Pro, or Pro Max with Extras. */
export const hasProPerks = (user: any): boolean => isProUser(user) || !!activeProMax(user)?.extras;

export const messageCap = (user: any): number => {
  if (isProUser(user)) return Infinity;
  const m = activeProMax(user);
  if (m) return Number(m.messages) < 0 ? Infinity : Math.max(FREE_DAILY_MESSAGES, Number(m.messages) || 0);
  return FREE_DAILY_MESSAGES;
};
export const photoCap = (user: any): number => {
  if (isProUser(user)) return Infinity;
  const m = activeProMax(user);
  if (m) return Number(m.photos) < 0 ? Infinity : Math.max(FREE_DAILY_PHOTOS, Number(m.photos) || 0);
  return FREE_DAILY_PHOTOS;
};

export const factLimit = (user: any) => (hasProPerks(user) ? PRO_FACTS : FREE_FACTS);

/** Messages left in this window (unlimited: 9999, shown as ∞). */
export const messagesLeft = (user: any) => {
  const cap = messageCap(user);
  return cap === Infinity ? 9999 : Math.max(0, cap - Number(user?.dailyMessageCount || 0));
};

export type VoiceSource = 'legacy' | 'pass' | 'pro' | 'max' | 'standard' | 'free' | 'none';
export interface VoiceDecision { allowed: boolean; indian: boolean; source: VoiceSource }
/**
 * May this reply be spoken, and in which voice? `call` = voice-call mode (counted in characters),
 * otherwise a voice note (counted per note). Daily allowances are used first (Voice Pass, then Pro's 10 a day),
 * then the Pro Max monthly pool, then the standard voice.
 */
export const voiceFor = (user: any, call: boolean, chars = 0): VoiceDecision => {
  const notes = Number(user?.dailyVoiceCount || 0);
  const callChars = Number(user?.dailyCallChars || 0);
  const pass = hasVoicePass(user), pro = isProUser(user), max = activeProMax(user);
  // Passes sold as "unlimited" before the change keep that until they run out (all end by 1 Dec 2026)
  if (pass && new Date(user.voiceTopUpExpires).getTime() <= LEGACY_PASS_UNTIL) return { allowed: true, indian: true, source: 'legacy' };
  if (pass && (call ? callChars + chars <= PASS_CALL_CHARS : notes < PASS_VOICE_NOTES)) return { allowed: true, indian: true, source: 'pass' };
  if (pro && !call && notes < PRO_INDIAN_VOICE_NOTES && proMonthUsed(user) < PRO_INDIAN_VOICE_MONTH) return { allowed: true, indian: true, source: 'pro' };
  if (max) {
    const left = call
      ? Number(max.callMinutes || 0) * CALL_CHARS_PER_MIN - Number(max.usedCallChars || 0) - chars
      : Number(max.notes || 0) - Number(max.usedNotes || 0);
    if (left >= (call ? 0 : 1)) return { allowed: true, indian: true, source: 'max' };
  }
  const paidVoice = pro || pass || (!!max && (Number(max.notes) > 0 || Number(max.callMinutes) > 0));
  if (paidVoice) return { allowed: true, indian: false, source: 'standard' };
  return notes < FREE_VOICE_NOTES ? { allowed: true, indian: false, source: 'free' } : { allowed: false, indian: false, source: 'none' };
};
