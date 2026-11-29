/**
 * When does a reply become a voice note? (owner, 2026-11-29: "it's abusing the voice note option, sending all the
 * time. Only in high impact moments and highly fun moments.")
 *
 * The old rule spoke whenever the message contained "talk" / "tell me" / "speak" (half of all messages) or the
 * brain's mood guess was sad / angry / concerned. Now:
 *  - asked:        they clearly asked for one ("send me a voice note", "I want to hear your voice") → yes
 *  - voice call:   always (that's the point of a call)
 *  - spontaneous:  only a real big moment, at most once per 24 h:
 *                    heavy:      very low mood AND they wrote something long and personal (≥ 25 words)
 *                    celebrate:  big news ("got the job", "I passed", "selected", "engaged"…) said with energy
 *  - never on a crisis turn (the helplines must be readable text)
 */
export const SPONTANEOUS_GAP_MS = 24 * 3_600_000;

const ASKED_RE = /\b(voice ?(note|msg|message)|send (me )?(an? )?(audio|voice)|(say|tell) (it|me|that) (out loud|in (your|ur) voice)|(want|wanna|wish i could|let me|can i) hear (your|ur) voice|hear (your|ur) voice|sing (me|for me|a song)|speak to me|awaaz)\b/i;
const BIG_NEWS_RE = /\b(got (the |my |an? )?(job|internship|offer|admission|placement)|got (in|into|selected)|i (passed|cleared|topped|won)|(passed|cleared) (my |the )?(exam|test|interview|boards|semester)|selected|placed|promotion|promoted|engaged|got married|it'?s my birthday|we won)\b/i;
const HEAVY_MOODS = new Set(['crying', 'grieving', 'heartbroken', 'devastated', 'hopeless', 'lonely', 'sad']);

export type VoiceReason = 'asked' | 'call' | 'heavy' | 'celebrate' | null;

export const voiceMoment = (o: {
  text: string; mood?: string; isVoiceMode?: boolean; risk?: string; lastSpontaneousAt?: Date | string | null; now?: Date;
}): VoiceReason => {
  if (o.risk === 'crisis') return null;
  if (o.isVoiceMode) return 'call';
  const text = String(o.text || '');
  if (ASKED_RE.test(text)) return 'asked';
  const now = (o.now || new Date()).getTime();
  const last = o.lastSpontaneousAt ? new Date(o.lastSpontaneousAt).getTime() : 0;
  if (now - last < SPONTANEOUS_GAP_MS) return null;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (HEAVY_MOODS.has(String(o.mood || '').toLowerCase()) && words >= 25) return 'heavy';
  const energy = /!{2,}|[A-Z]{4,}/.test(text) || /\b(omg|yay|finally|guess what)\b/i.test(text);
  if (BIG_NEWS_RE.test(text) && energy) return 'celebrate';
  return null;
};
