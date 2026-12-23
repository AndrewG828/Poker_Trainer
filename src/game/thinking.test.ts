import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { newDeck, seededRng, shuffle } from '@/poker/cards';
import { legal } from '@/poker/rules';
import { replay, scriptOf } from '@/poker/script';
import { playHand, randomAction, randomHand } from '@/poker/testing';
import { isBig } from './thinking';
import { actionFor } from './testing';

const STACKS = [100_000, 100_000];

/** The line leads to a decision, `word` is what the player does there. */
const big = (line: string, word: string, stacks: readonly number[] = STACKS): boolean => {
  const state = playHand(stacks, line);
  return isBig(state, actionFor(state, word));
};

describe('decisions that take longer', () => {
  it('are all-ins, made or faced, on every street', () => {
    expect(big('', 'a')).toBe(true);
    expect(big('a', 'c')).toBe(true);
    expect(big('a', 'f')).toBe(true);
    expect(big('c x | x', 'a')).toBe(true);
    // Only the opponent has no more than this, which makes it an all-in for both.
    expect(big('', '5000', [100_000, 5_000])).toBe(true);
    expect(big('5000', 'c', [100_000, 5_000])).toBe(true);
  });

  it('are large bets on the river, made or faced', () => {
    const river = 'c x | x x | x x |';
    // The pot is 400.
    expect(big(river, '300')).toBe(true);
    expect(big(river, '280')).toBe(false);
    expect(big(`${river} 300`, 'c')).toBe(true);
    expect(big(`${river} 300`, 'f')).toBe(true);
    expect(big(`${river} 280`, 'f')).toBe(false);
    // A raise counts by what it adds to the pot after the call: 1000 on top of 400 + 280 + 280.
    expect(big(`${river} 280`, '1280')).toBe(true);
    expect(big(`${river} 280`, '700')).toBe(false);
    expect(big(`${river} 280 1280`, 'f')).toBe(true);
  });

  it('are not large bets before the river, small ones on it, or free cards', () => {
    expect(big('c x | x x |', '600')).toBe(false);
    expect(big('c x | x x | 600', 'c')).toBe(false);
    expect(big('600', 'c')).toBe(false);
    expect(big('c x | x x | x x |', 'x')).toBe(false);
  });

  it('never depend on the cards', async () => {
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        const rng = seededRng(seed);
        const { config, actions } = scriptOf(randomHand(rng).at(-1)!);
        const deck = shuffle(newDeck(), rng);
        const card = () => deck.pop()!;
        const others = {
          ...config,
          seats: config.seats.map((seat) => ({ ...seat, hole: [card(), card()] as const })),
          runout: [card(), card(), card(), card(), card()] as const,
        };
        for (let n = 0; n < actions.length; n++) {
          const state = replay({ config, actions: actions.slice(0, n) });
          const action = randomAction(legal(state)!, rng, 0.5);
          expect(isBig(replay({ config: others, actions: actions.slice(0, n) }), action)).toBe(isBig(state, action));
        }
      }),
      { numRuns: 60 },
    );
  });
});
