import React, { useMemo, useState } from 'react';
import { MessageCircle, AudioLines, Phone, Image as ImageIcon, Sparkles } from 'lucide-react';
import { MESSAGE_OPTIONS, PHOTO_OPTIONS, NOTES_MAX, CALLS_MAX, STEP, PRO_PRICE, FREE_SELECTION, priceOf, priceParts, proCovers, type Selection } from '../../utils/proMax';

/**
 * Pro Max: build your own plan (owner, 2026-11-29). The user decides how much of each they want and sees the price
 * change as they go. The server re-prices the order (utils/proMax.ts there), this is only the live preview.
 */
interface Props {
  busy: boolean;
  hasActive: boolean;
  onBuy: (s: Selection) => void;
  onBuyPro: () => void;
}

const fmtCount = (n: number, unit: string) => (n < 0 ? 'Unlimited' : `${n} ${unit}`);

const Row: React.FC<{ icon: React.ReactNode; title: string; value: string; price: number; children: React.ReactNode }> = ({ icon, title, value, price, children }) => (
  <div className="py-3">
    <div className="flex items-center gap-3">
      <span className="w-8 h-8 rounded-full bg-md-primary/15 text-md-primary flex items-center justify-center shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-md-on-surface">{title}</p>
        <p className="text-xs text-md-on-surface-variant">{value}</p>
      </div>
      <span className="text-sm text-md-on-surface tabular-nums">{price ? `₹${price}` : 'Free'}</span>
    </div>
    <div className="mt-2 pl-11">{children}</div>
  </div>
);

const Slider: React.FC<{ min: number; max: number; step: number; value: number; onChange: (v: number) => void; label: string }> = ({ min, max, step, value, onChange, label }) => (
  <input
    type="range" min={min} max={max} step={step} value={value} aria-label={label}
    onChange={e => onChange(Number(e.target.value))}
    className="w-full accent-[rgb(var(--md-primary))] h-6 cursor-pointer"
  />
);

export const ProMaxCard: React.FC<Props> = ({ busy, hasActive, onBuy, onBuyPro }) => {
  const [sel, setSel] = useState<Selection>({ ...FREE_SELECTION, messages: 100, notes: 50 });
  const set = (k: keyof Selection, v: any) => setSel(s => ({ ...s, [k]: v }));
  const parts = useMemo(() => priceParts(sel), [sel]);
  const total = priceOf(sel);
  const rawTotal = parts.messages + parts.notes + parts.calls + parts.photos + parts.extras;
  const msgIdx = MESSAGE_OPTIONS.indexOf(sel.messages as any);
  const photoIdx = PHOTO_OPTIONS.indexOf(sel.photos as any);

  return (
    <div className="p-5 rounded-[24px] bg-md-surface-container border border-md-outline-variant/30">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-md-on-surface text-lg font-semibold flex items-center gap-2">Pro Max <span className="px-2 py-0.5 rounded-full bg-md-tertiary-container text-md-on-tertiary-container text-[10px] font-semibold tracking-wide">BUILD YOUR OWN</span></h3>
          <p className="text-sm text-md-on-surface-variant mt-1">Pick exactly how much you want. You pay for what you choose, for 30 days.</p>
        </div>
      </div>

      <div className="mt-2 divide-y divide-md-outline-variant/20">
        <Row icon={<MessageCircle size={15} />} title="Messages a day" value={msgIdx === 0 ? '40 (same as Free)' : fmtCount(sel.messages, 'a day')} price={parts.messages}>
          <Slider label="Messages a day" min={0} max={MESSAGE_OPTIONS.length - 1} step={1} value={Math.max(0, msgIdx)} onChange={i => set('messages', MESSAGE_OPTIONS[i])} />
        </Row>
        <Row icon={<AudioLines size={15} />} title="Voice notes in the Indian voice" value={sel.notes ? `${sel.notes} a month` : 'None (Free: 2 a day in the standard voice)'} price={parts.notes}>
          <Slider label="Voice notes a month" min={0} max={NOTES_MAX} step={STEP} value={sel.notes} onChange={v => set('notes', v)} />
        </Row>
        <Row icon={<Phone size={15} />} title="Voice call minutes" value={sel.calls ? `${sel.calls} minutes a month` : 'None'} price={parts.calls}>
          <Slider label="Voice call minutes a month" min={0} max={CALLS_MAX} step={STEP} value={sel.calls} onChange={v => set('calls', v)} />
        </Row>
        <Row icon={<ImageIcon size={15} />} title="Photos a day" value={photoIdx === 0 ? '3 (same as Free)' : fmtCount(sel.photos, 'a day')} price={parts.photos}>
          <Slider label="Photos a day" min={0} max={PHOTO_OPTIONS.length - 1} step={1} value={Math.max(0, photoIdx)} onChange={i => set('photos', PHOTO_OPTIONS[i])} />
        </Row>
        <label className="py-3 flex items-center gap-3 cursor-pointer">
          <span className="w-8 h-8 rounded-full bg-md-primary/15 text-md-primary flex items-center justify-center shrink-0"><Sparkles size={15} /></span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm text-md-on-surface">Extras</span>
            <span className="block text-xs text-md-on-surface-variant">Best model first, remembers 40 things, every weekly letter, 30 and 45 minute Jam</span>
          </span>
          <span className="text-sm text-md-on-surface tabular-nums mr-2">₹29</span>
          <input type="checkbox" className="w-5 h-5 accent-[rgb(var(--md-primary))]" checked={sel.extras} onChange={e => set('extras', e.target.checked)} />
        </label>
      </div>

      <div className="mt-3 pt-3 border-t border-md-outline-variant/30 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-md-on-surface-variant">Your plan</p>
          <p className="text-md-on-surface"><span className="text-3xl font-semibold tabular-nums">₹{total}</span> <span className="text-sm text-md-on-surface-variant">/ 30 days</span></p>
          {rawTotal > 0 && rawTotal < total && <p className="text-[11px] text-md-on-surface-variant">Minimum ₹{total}</p>}
        </div>
      </div>

      {proCovers(sel) && total > PRO_PRICE && (
        <button onClick={onBuyPro} disabled={busy} className="mt-3 w-full text-left p-3 rounded-2xl bg-md-primary-container/40 border border-md-primary/40 text-sm text-md-on-surface">
          Pro gives you all of this and more for ₹{PRO_PRICE}. <span className="text-md-primary font-medium">Get Pro instead</span>
        </button>
      )}

      <button
        onClick={() => onBuy(sel)}
        disabled={busy || total === 0}
        className="mt-4 w-full h-12 rounded-full bg-md-primary text-md-on-primary font-medium disabled:opacity-40"
      >
        {busy ? 'Opening…' : total === 0 ? 'Pick something above Free' : `Get Pro Max · ₹${total}`}
      </button>
      {hasActive && <p className="text-[11px] text-md-on-surface-variant mt-2 text-center">A new Pro Max replaces your current one and starts a fresh 30 days.</p>}
    </div>
  );
};
