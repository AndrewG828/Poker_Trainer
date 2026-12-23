import { describe, expect, it } from 'vitest';
import type { Tendency, TendencyKey } from '@/brain/types';
import { noticesOf } from './noticed';

const tendency = (key: TendencyKey, change: Partial<Tendency> = {}): Tendency => ({ key, observed: 0.6, expected: 0.4, chances: 80, lean: 0.5, ...change });

describe('noticesOf', () => {
  it('says in which direction a habit goes, and what the bots do about it', () => {
    const [often] = noticesOf([tendency('river.fold')]);
    const [rarely] = noticesOf([tendency('river.fold', { observed: 0.2 })]);
    expect(often.title).toBe('You fold to river bets more often');
    expect(often.answer).toMatch(/bluff you more/);
    expect(rarely.title).toBe('You fold to river bets less often');
    expect(rarely.answer).toMatch(/bluff you less/);
  });

  it('the strongest come first, and what the bots do not use is left out', () => {
    const notices = noticesOf([
      tendency('flop.bet', { lean: 0.1 }),
      tendency('turn.bet', { lean: 0.01 }),
      tendency('river.bet', { lean: 0.9 }),
      tendency('pre.enter', { lean: 0 }),
    ]);
    expect(notices.map(({ key, strength }) => [key, strength])).toEqual([
      ['river.bet', 'strongly'],
      ['flop.bet', 'a little'],
    ]);
  });

  it('a habit that only follows from other streets is not claimed', () => {
    expect(noticesOf([tendency('turn.fold', { chances: 3 }), tendency('flop.fold', { observed: 0.41 })])).toEqual([]);
  });
});
