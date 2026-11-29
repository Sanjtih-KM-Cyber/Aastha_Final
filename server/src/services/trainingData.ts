/**
 * Donated chats for training Aastha's own model (2026-11-29, before any fine-tune).
 *
 * Two problems the old code had:
 *  1. A donated pair had NO link to who donated it, so turning donation off (or deleting the account) could not
 *     remove it. Now every pair carries `donor` = a blind-index hash of the user id (not the id, not reversible
 *     without the server key), and `forgetDonor` deletes them all.
 *  2. Only the user's full name was scrubbed. Now: their full and first name, username, nickname, the names of
 *     the people in their The Web, emails, phone numbers, links, @handles and long numbers (OTPs, ids).
 */
import TrainingLog from '../models/TrainingLog';
import { Person } from '../models/Person';
import { blindIndex, decrypt } from '../utils/serverEncryption';

export const donorKey = (userId: unknown) => blindIndex(`training-donor:${String(userId)}`);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Names to remove for this user (≥ 3 letters, longest first so "Riya Sharma" goes before "Riya"). */
export const namesFor = async (user: any): Promise<string[]> => {
  const out = new Set<string>();
  const add = (v: unknown) => { const s = String(v || '').trim(); if (s.length >= 3) out.add(s); };
  add(user?.name); add(String(user?.name || '').split(/\s+/)[0]); add(user?.username);
  if (user?.nickname?.value) add(decrypt(user.nickname.value));
  try {
    const people: any[] = await Person.find({ userId: user._id }).select('name alias').lean();
    for (const p of people) {
      const n = decrypt(p.name || '');
      add(n); add(String(n).split(/\s+/)[0]);
      if (p.alias) add(decrypt(p.alias));
    }
  } catch { /* no The Web yet */ }
  return [...out].sort((a, b) => b.length - a.length);
};

export const scrubForTraining = (text: string, names: string[] = []): string => {
  let t = String(text || '');
  t = t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '<EMAIL>');
  t = t.replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, '<LINK>');
  t = t.replace(/(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,}\d/g, '<PHONE>'); // 10+ digit numbers, with or without +91 / spaces
  t = t.replace(/\b\d{5,}\b/g, '<NUMBER>');                            // OTPs, account / roll numbers
  t = t.replace(/(^|\s)@[A-Za-z0-9_.]{2,}/g, '$1<HANDLE>');
  for (const n of names) t = t.replace(new RegExp(`(?<![\\p{L}])${escapeRegex(n)}(?![\\p{L}])`, 'giu'), '<NAME>');
  return t;
};

/** One donated user→assistant pair (only called when the user has donation on). */
export const donatePair = async (user: any, input: string, output: string, names?: string[]) => {
  const list = names || (await namesFor(user));
  await TrainingLog.create({
    donor: donorKey(user._id),
    userMood: user.moodStatus || 'neutral',
    persona: user.persona || 'aastha',
    input: scrubForTraining(input, list),
    output: scrubForTraining(output, list),
  });
};

/** Donation turned off / account deleted: every pair they gave goes. */
export const forgetDonor = async (userId: unknown) => TrainingLog.deleteMany({ donor: donorKey(userId) });
