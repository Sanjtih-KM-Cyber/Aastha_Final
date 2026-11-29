/**
 * Move "what Aastha knows about me" to another account (owner, 2026-11-29: "so users can directly continue in a
 * new mail ID").
 *
 *  - exportMemory: a small JSON file (plain text, it's the user's own data) with the facts, the summary, the
 *    upcoming check-ins, the learned texting style and the closeness.
 *  - importMemory: MERGES a file into the signed-in account. Nothing already there is removed. Every field is
 *    checked and capped like the app's own memory (≤ 40 facts of ≤ 160 chars, summary ≤ 1200 chars), facts the
 *    user deleted before are not brought back, and closeness only ever goes up to what the file says.
 *
 * Chats, diary, moods and The Web are not part of it (the full data export covers those).
 */
import User from '../models/User';
import { encrypt, decrypt } from '../utils/serverEncryption';
import { MAX_FACT_LEN, MAX_SUMMARY_LEN, factFingerprint } from './memoryEditor';
import { BOND_LEVELS, levelFor } from './relationship';

export const MEMORY_FILE_KIND = 'aastha-memory';
export const MEMORY_FILE_VERSION = 1;
const MAX_FACTS = 40;
const MAX_FOLLOW_UPS = 20;
const STYLE_KEYS = ['avgWords', 'emojiRate', 'lowercase', 'hinglish', 'swears', 'abbrev', 'exclaim', 'langShare', 'samples'] as const;

const clean = (s: unknown, max: number) => String(typeof s === 'string' ? s : '').replace(/\s+/g, ' ').trim().slice(0, max);
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').replace(/[.!]+$/, '').trim();

export const exportMemory = async (userId: any) => {
  const u: any = await User.findById(userId).select('facts memorySummary followUps styleProfile bond persona').lean();
  if (!u) return null;
  const now = Date.now();
  return {
    kind: MEMORY_FILE_KIND,
    version: MEMORY_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    note: 'What Aastha knows about you. Import it in Settings, Connection, on your other account. Keep this file private.',
    summary: decrypt(u.memorySummary || ''),
    facts: (u.facts || []).map((f: string) => decrypt(f)).filter(Boolean),
    followUps: (u.followUps || [])
      .filter((f: any) => f.status === 'pending' && new Date(f.dueDate).getTime() > now)
      .map((f: any) => ({ text: decrypt(f.text || ''), dueDate: new Date(f.dueDate).toISOString() }))
      .filter((f: any) => f.text),
    style: u.styleProfile && typeof u.styleProfile === 'object' ? u.styleProfile : null,
    closeness: { points: Math.max(0, Number(u.bond?.points) || 0), level: Math.max(0, Number(u.bond?.level) || 0) },
  };
};

export type ImportResult =
  | { ok: true; facts: number; followUps: number; summary: boolean; closeness: string | null }
  | { ok: false; reason: 'invalid' | 'empty' | 'not_found' };

export const importMemory = async (userId: any, file: any): Promise<ImportResult> => {
  if (!file || typeof file !== 'object' || file.kind !== MEMORY_FILE_KIND || Number(file.version) !== MEMORY_FILE_VERSION) return { ok: false, reason: 'invalid' };
  const u: any = await User.findById(userId).select('+forgottenFacts facts memorySummary followUps styleProfile bond');
  if (!u) return { ok: false, reason: 'not_found' };

  // Facts: add the new ones (no duplicates, nothing they deleted before), keep the total at 40
  const forgotten = new Set<string>(u.forgottenFacts || []);
  const have: string[] = (u.facts || []).map((f: string) => decrypt(f)).filter(Boolean);
  const seen = new Set(have.map(norm));
  const incoming = (Array.isArray(file.facts) ? file.facts : []).slice(0, 200).map((f: unknown) => clean(f, MAX_FACT_LEN)).filter(Boolean);
  const added: string[] = [];
  for (const f of incoming) {
    if (have.length + added.length >= MAX_FACTS) break;
    const k = norm(f);
    if (seen.has(k) || forgotten.has(factFingerprint(f))) continue;
    seen.add(k); added.push(f);
  }

  // Summary: theirs if this account has none yet, otherwise both (capped)
  const oldSummary = decrypt(u.memorySummary || '').trim();
  const newSummary = clean(file.summary, MAX_SUMMARY_LEN);
  const summary = !newSummary ? oldSummary : !oldSummary ? newSummary : oldSummary.includes(newSummary) ? oldSummary : `${newSummary} ${oldSummary}`.slice(0, MAX_SUMMARY_LEN);

  // Upcoming check-ins only (past ones are meaningless on a new account)
  const now = Date.now();
  const haveFollow = new Set((u.followUps || []).map((f: any) => norm(decrypt(f.text || ''))));
  const follow = (Array.isArray(file.followUps) ? file.followUps : []).slice(0, MAX_FOLLOW_UPS)
    .map((f: any) => ({ text: clean(f?.text, 200), dueDate: new Date(f?.dueDate) }))
    .filter((f: any) => f.text && !isNaN(f.dueDate.getTime()) && f.dueDate.getTime() > now && f.dueDate.getTime() < now + 400 * 86_400_000 && !haveFollow.has(norm(f.text)));

  // Texting style: the file's if it learned from more messages
  let style: any = null;
  const s = file.style;
  if (s && typeof s === 'object' && Number(s.samples) > Number(u.styleProfile?.samples || 0)) {
    style = {};
    for (const k of STYLE_KEYS) { const v = Number(s[k]); if (Number.isFinite(v)) style[k] = Math.max(0, Math.min(k === 'avgWords' || k === 'samples' ? 100_000 : 1, v)); }
    if (typeof s.lang === 'string') style.lang = clean(s.lang, 20);
  }

  // Closeness: never lower than what they have here
  const pts = Math.max(0, Math.min(1_000_000, Number(file.closeness?.points) || 0));
  const curPts = Number(u.bond?.points) || 0;
  let closeness: string | null = null;

  const $set: any = { memoryEditedAt: new Date() }; // a running memory update can't overwrite the import
  if (added.length) $set.facts = [...(u.facts || []), ...added.map((f) => encrypt(f))];
  if (summary !== oldSummary) $set.memorySummary = summary ? encrypt(summary) : '';
  if (style) $set.styleProfile = style;
  if (pts > curPts) {
    const level = levelFor(pts);
    $set['bond.points'] = pts;
    $set['bond.level'] = level;
    closeness = BOND_LEVELS[level].name;
  }
  const update: any = { $set };
  if (follow.length) update.$push = { followUps: { $each: follow.map((f: any) => ({ text: encrypt(f.text), dueDate: f.dueDate, status: 'pending', createdAt: new Date() })) } };

  if (!added.length && summary === oldSummary && !follow.length && !style && !closeness) return { ok: false, reason: 'empty' };
  await User.updateOne({ _id: userId }, update);
  return { ok: true, facts: added.length, followUps: follow.length, summary: summary !== oldSummary, closeness };
};
