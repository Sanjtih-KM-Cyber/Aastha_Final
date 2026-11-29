import { describe, it, expect } from 'vitest';
import { makeReply, parseReply, stripReply, shortQuote } from '../utils/replyQuote';

describe('reply quotes (2026-11-29)', () => {
  it('builds and parses a reply with who wrote it', () => {
    const t = makeReply('what did you eat?', 'Aastha', 'maggi');
    expect(t).toBe('> Replying to Aastha: "what did you eat?"\n\nmaggi');
    expect(parseReply(t)).toEqual({ who: 'Aastha', quote: 'what did you eat?', body: 'maggi' });
  });

  it('replying to a reply quotes only that message, never stacks quotes', () => {
    const first = makeReply('you there?', 'myself', 'hello??');
    const second = makeReply(first, 'myself', 'ok bye');
    expect(second).toBe('> Replying to myself: "hello??"\n\nok bye');
    expect(stripReply(second)).toBe('ok bye');
  });

  it('a multi-line quote becomes one line and cannot break the header', () => {
    const t = makeReply('line one\n\nline "two"', 'Aastha', 'hm');
    expect(parseReply(t)?.body).toBe('hm');
  });

  it('old messages without a name still parse', () => {
    expect(parseReply('> Replying to: "x"\n\ny')).toEqual({ who: null, quote: 'x', body: 'y' });
  });

  it('shows only the start of a long quote', () => {
    const s = shortQuote('this is a really long message that goes on and on about chai and sleep and everything else', 30);
    expect(s.endsWith('…')).toBe(true);
    expect(s.length).toBeLessThanOrEqual(31);
  });
});
