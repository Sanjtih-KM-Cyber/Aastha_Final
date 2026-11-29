import React, { useRef, useState } from 'react';
import { Download, Upload, Loader2, Check } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import api from '../../services/api';

/**
 * Move what Aastha knows to another account (owner, 2026-11-29: "so users can directly continue in a new mail ID").
 * Export = a small JSON file (facts, summary, upcoming check-ins, texting style, closeness).
 * Import = merged into this account, nothing here is removed (server/src/services/memoryTransfer.ts).
 */
export const MemoryTransferCard: React.FC<{ botName: string }> = ({ botName }) => {
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    if (busy) return;
    setBusy('export'); setMsg(null);
    try {
      const r = await api.get('/users/memory/export');
      const json = JSON.stringify(r.data, null, 2);
      const name = `${botName.toLowerCase()}-memory-${new Date().toISOString().slice(0, 10)}.json`;
      if (Capacitor.isNativePlatform()) {
        // Phone app: save to Documents and open the share sheet (Drive, WhatsApp to yourself, Files…)
        const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
        const saved = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Documents, encoding: Encoding.UTF8 });
        try {
          const { Share } = await import('@capacitor/share');
          await Share.share({ title: name, url: saved.uri });
        } catch { /* share sheet closed */ }
        setMsg({ ok: true, text: `Saved ${name} in Documents. Keep it private.` });
      } else {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        setMsg({ ok: true, text: `Downloaded ${name}. Keep it private.` });
      }
    } catch (e: any) {
      setMsg({ ok: false, text: e?.response?.data?.message || 'Could not export. Please try again.' });
    } finally { setBusy(null); }
  };

  const doImport = async (f: File | undefined) => {
    if (!f || busy) return;
    setBusy('import'); setMsg(null);
    try {
      if (f.size > 200_000) throw new Error('big');
      const file = JSON.parse(await f.text());
      const r = await api.post('/users/memory/import', { file });
      const d = r.data || {};
      if (d.nothingNew) setMsg({ ok: true, text: `${botName} already knew all of that.` });
      else {
        const bits = [d.facts ? `${d.facts} thing${d.facts === 1 ? '' : 's'} about you` : '', d.summary ? 'the notes about you' : '', d.followUps ? `${d.followUps} check-in${d.followUps === 1 ? '' : 's'}` : '', d.closeness ? `closeness: ${d.closeness}` : ''].filter(Boolean);
        setMsg({ ok: true, text: `Done. ${botName} now remembers ${bits.join(', ') || 'your old account'}.` });
        window.dispatchEvent(new Event('aastha:memory-changed'));
      }
    } catch (e: any) {
      setMsg({ ok: false, text: e?.response?.data?.message || "That file couldn't be read. Pick the .json file you exported." });
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="p-5 rounded-[24px] bg-md-surface-container border border-md-outline-variant/30">
      <h4 className="text-md-on-surface font-medium">Move to another account</h4>
      <p className="text-xs text-md-on-surface-variant mt-1">
        Export what {botName} knows about you, then import it on your new account to carry on where you left off. Chats aren't included.
      </p>
      <div className="flex flex-wrap gap-2 mt-4">
        <button onClick={doExport} disabled={!!busy} className="px-4 py-2 rounded-full text-sm bg-md-secondary-container text-md-on-secondary-container flex items-center gap-2 disabled:opacity-50">
          {busy === 'export' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Export
        </button>
        <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="px-4 py-2 rounded-full text-sm border border-md-outline-variant/50 text-md-on-surface flex items-center gap-2 disabled:opacity-50">
          {busy === 'import' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Import
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => doImport(e.target.files?.[0])} />
      </div>
      {msg && (
        <p className={`mt-3 text-xs flex items-center gap-1.5 ${msg.ok ? 'text-md-on-surface-variant' : 'text-md-error'}`}>
          {msg.ok && <Check size={14} className="text-green-400 shrink-0" />} {msg.text}
        </p>
      )}
    </div>
  );
};
