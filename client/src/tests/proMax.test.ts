import { describe, it, expect } from 'vitest';
import { priceOf, FREE_SELECTION, proCovers } from '../utils/proMax';

// The same totals are checked on the server (server/tests/integration/phase7.test.ts): if one side changes, both fail.
const p = (o: any) => priceOf({ ...FREE_SELECTION, ...o });

describe('Pro Max price (mirrors the server)', () => {
  it('agreed prices', () => {
    expect(p({ messages: 100 })).toBe(29); // ₹19 → minimum ₹29
    expect(p({ messages: -1 })).toBe(39);
    expect(p({ notes: 50 })).toBe(59);
    expect(p({ notes: 150 })).toBe(149);
    expect(p({ notes: 300 })).toBe(279);
    expect(p({ calls: 60 })).toBe(79);
    expect(p({ calls: 200 })).toBe(249);
    expect(p({ photos: 20, messages: -1 })).toBe(54);
    expect(p({ photos: -1, messages: -1, extras: true })).toBe(97);
  });
  it('in-between values', () => {
    expect(p({ notes: 100 })).toBe(104);
    expect(p({ notes: 400 })).toBe(374);
    expect(p({ calls: 130 })).toBe(164);
    expect(p({ messages: -1, notes: 150, calls: 60, photos: 20, extras: true })).toBe(311);
  });
  it('nothing above Free is not sellable; Pro hint', () => {
    expect(p({})).toBe(0);
    expect(proCovers({ ...FREE_SELECTION, notes: 100 })).toBe(true);
    expect(proCovers({ ...FREE_SELECTION, calls: 10 })).toBe(false);
  });
});
