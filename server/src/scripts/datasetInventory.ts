/**
 * What training data do we have? (2026-11-29, before building Aastha's own dataset)
 *   npm run dataset:inventory      read-only, prints COUNTS only, never any chat text
 * Run it where MONGO_URI points at the real database (Render → Shell, or locally with MONGO_URI set).
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config();

const main = async () => {
  if (!process.env.MONGO_URI) { console.log('MONGO_URI is not set.'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
  const User = (await import('../models/User')).default;
  const TrainingLog = (await import('../models/TrainingLog')).default;
  const Message = (await import('../models/Message')).default;

  const donors = await User.find({ isDataDonationOn: true }).select('_id').lean();
  const donorIds = donors.map((d: any) => d._id);
  const [users, logs, linked, byPersona, messages, donorMessages, reacted, donorReacted] = await Promise.all([
    User.countDocuments({}),
    TrainingLog.countDocuments({}),
    TrainingLog.countDocuments({ donor: { $exists: true } }),
    TrainingLog.aggregate([{ $group: { _id: '$persona', n: { $sum: 1 } } }]),
    Message.countDocuments({}),
    Message.countDocuments({ user: { $in: donorIds } }),
    Message.countDocuments({ role: 'assistant', userReaction: { $exists: true, $ne: null } }),
    Message.countDocuments({ role: 'assistant', user: { $in: donorIds }, userReaction: { $exists: true, $ne: null } }),
  ]);

  console.log('\nAastha training-data inventory (counts only)');
  console.log('───────────────────────────────────────────');
  console.log(`accounts                         ${users}`);
  console.log(`  with data donation ON          ${donors.length}`);
  console.log(`chat messages (all users)        ${messages}   ← NOT usable for training`);
  console.log(`  from donating users            ${donorMessages}`);
  console.log(`donated user→reply pairs         ${logs}`);
  console.log(`  linked to a donor (deletable)  ${linked}`);
  console.log(`  old, not linked to anyone      ${logs - linked}   ← can't be removed on opt-out`);
  console.log(`  by persona                     ${byPersona.map((p: any) => `${p._id || '?'} ${p.n}`).join(', ') || '-'}`);
  console.log(`replies with a reaction (all)    ${reacted}`);
  console.log(`  from donating users            ${donorReacted}   ← "this landed" signal we may use`);
  await mongoose.disconnect();
};

main().catch((e) => { console.error(e?.message || e); process.exit(1); });
