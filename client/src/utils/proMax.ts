/**
 * Pro Max (build your own plan): the live price on the Plan screen. Mirrors server/src/utils/proMax.ts, which is
 * the ONLY place a price is decided (the order is re-priced there). Both have tests with the same totals.
 */
export const MESSAGE_OPTIONS = [40, 60, 80, 100, 120, 140, -1] as const; // -1 = unlimited
export const PHOTO_OPTIONS = [3, 10, 20, -1] as const;
export const NOTES_MAX = 600, CALLS_MAX = 600, STEP = 10;
export const MIN_PRICE = 29, EXTRAS_PRICE = 29, PRO_PRICE = 99;

const MESSAGE_POINTS: [number, number][] = [[40, 0], [100, 19], [160, 39]];
const NOTE_POINTS: [number, number][] = [[0, 0], [50, 59], [150, 149], [300, 279], [600, 564]];
const CALL_POINTS: [number, number][] = [[0, 0], [60, 79], [200, 249], [600, 749]];
const PHOTO_PRICES: Record<string, number> = { '3': 0, '10': 8, '20': 15, '-1': 29 };

export interface Selection { messages: number; notes: number; calls: number; photos: number; extras: boolean }
export const FREE_SELECTION: Selection = { messages: 40, notes: 0, calls: 0, photos: 3, extras: false };

const along = (points: [number, number][], x: number) => {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (x <= x1) return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
};

export const priceParts = (s: Selection) => ({
  messages: s.messages < 0 ? 39 : Math.round(along(MESSAGE_POINTS, s.messages)),
  notes: Math.round(along(NOTE_POINTS, s.notes)),
  calls: Math.round(along(CALL_POINTS, s.calls)),
  photos: PHOTO_PRICES[String(s.photos)] ?? 0,
  extras: s.extras ? EXTRAS_PRICE : 0,
});

export const priceOf = (s: Selection) => {
  const p = priceParts(s);
  const total = p.messages + p.notes + p.calls + p.photos + p.extras;
  return total > 0 ? Math.max(MIN_PRICE, total) : 0;
};

/** Pro already gives all of this (unlimited messages + photos, the extras, up to 100 Indian-voice notes, no calls). */
export const proCovers = (s: Selection) => s.notes <= 100 && s.calls === 0;
