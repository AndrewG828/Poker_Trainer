import { describe, expect, it } from 'vitest';
import { latest, rangesFor, readRange } from './range';
import { hand, hands } from './testHands';

describe('ranges', () => {
  it('practice is left out before the newest hands are taken', () => {
    const played = [...hands(150), ...hands(30, () => ({ practice: true })), hand()];
    expect(latest(played, '100')).toHaveLength(100);
    expect(latest(played, '100').some(({ practice }) => practice)).toBe(false);
    expect(latest(played, 'all')).toHaveLength(151);
  });

  it('only ranges that make a difference are offered', () => {
    const offered = (count: number) => rangesFor(count).map(({ value }) => value);
    expect(offered(100)).toEqual(['all']);
    expect(offered(101)).toEqual(['100', 'all']);
    expect(offered(1001)).toEqual(['100', '1000', 'all']);
  });

  it('anything else in the address means all hands', () => {
    expect([undefined, '', '7', '1000'].map(readRange)).toEqual(['all', 'all', 'all', '1000']);
  });
});
