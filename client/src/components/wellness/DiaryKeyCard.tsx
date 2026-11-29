import React, { useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../hooks/useAuth';

/**
 * The diary key is still locked with an OLD password (2026-11-29): a password reset couldn't re-lock it, so
 * entries saved before showed "[Locked]". Enter the old password once to unlock them, or start a fresh key
 * (entries saved under the old one stay locked). Server: POST /users/key/unlock, /users/key/new.
 */
export const DiaryKeyCard: React.FC = () => {
  const { setEncryptionKeyManual, updateUser } = useAuth() as any;
  const [oldPassword, setOldPassword] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmNew, setConfirmNew] = useState(false);

  const done = (key: string) => {
    setEncryptionKeyManual(key);
    updateUser({ masterKey: key, keyLocked: false } as any);
    setTimeout(() => window.location.reload(), 300); // entries are decrypted when they load
  };

  const run = async (path: '/users/key/unlock' | '/users/key/new') => {
    if (busy || !password || (path === '/users/key/unlock' && !oldPassword)) return;
    setBusy(true); setMsg('');
    try {
      const r = await api.post(path, path === '/users/key/unlock' ? { oldPassword, password } : { password });
      if (r.data?.masterKey) done(String(r.data.masterKey));
    } catch (e: any) {
      setMsg(e?.response?.data?.message || 'Could not unlock. Please try again.');
    } finally { setBusy(false); }
  };

  const field = 'w-full px-4 py-3 rounded-2xl bg-md-surface-container-high border border-md-outline-variant/40 text-sm text-md-on-surface outline-none focus:border-md-primary';

  return (
    <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[60] w-[min(92%,420px)] p-5 rounded-[24px] bg-md-surface-container border border-md-outline-variant/40 shadow-2xl">
      <h4 className="text-md-on-surface font-medium flex items-center gap-2"><KeyRound size={16} className="text-md-primary" /> Unlock your older entries</h4>
      <p className="text-xs text-md-on-surface-variant mt-1">
        Entries saved before your password was reset are still locked with your old password. Enter it once and they open again.
      </p>
      <div className="mt-3 space-y-2">
        <input type="password" autoComplete="off" placeholder="Your OLD password (before the reset)" value={oldPassword} onChange={e => setOldPassword(e.target.value)} className={field} />
        <input type="password" autoComplete="current-password" placeholder="Your current password" value={password} onChange={e => setPassword(e.target.value)} className={field} />
      </div>
      {msg && <p className="text-xs text-md-error mt-2">{msg}</p>}
      <button onClick={() => run('/users/key/unlock')} disabled={busy || !oldPassword || !password}
        className="mt-3 w-full h-11 rounded-full bg-md-primary text-md-on-primary text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-40">
        {busy && <Loader2 size={14} className="animate-spin" />} Unlock
      </button>
      {!confirmNew ? (
        <button onClick={() => setConfirmNew(true)} className="mt-2 w-full text-xs text-md-on-surface-variant underline">I don't remember my old password</button>
      ) : (
        <div className="mt-3 p-3 rounded-2xl bg-md-error/10 border border-md-error/30">
          <p className="text-xs text-md-on-surface">Start a fresh key with your current password? New entries will be protected again, but the older ones stay locked for good.</p>
          <div className="flex gap-2 mt-2">
            <button onClick={() => setConfirmNew(false)} className="flex-1 h-9 rounded-full text-xs text-md-on-surface-variant border border-md-outline-variant/40">Cancel</button>
            <button onClick={() => run('/users/key/new')} disabled={busy || !password} className="flex-1 h-9 rounded-full text-xs bg-md-error text-md-on-error disabled:opacity-40">Start fresh key</button>
          </div>
        </div>
      )}
    </div>
  );
};
