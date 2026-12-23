import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { seededRng } from './cards';
import { legal } from './rules';
import {
  amountToSlider,
  betFacts,
  potFraction,
  presets,
  raiseTo,
  sliderToAmount,
  snapAmount,
  type BetFacts,
} from './sizing';
import { playHand, randomHand } from './testing';

const DEEP = 20_000; // 100 big blinds
const deep = (players: number): number[] => new Array<number>(players).fill(DEEP);
const FLOP = 'c c x |';

const listed = (stacks: readonly number[], line: string): string =>
  presets(playHand(stacks, line))
    .map(({ label, to }) => `${label}=${to}`)
    .join(' ');

describe('raiseTo', () => {
  it('bets a share of the pot when nobody has bet', () => {
    const state = playHand(deep(3), FLOP); // 600 in the middle
    expect(raiseTo(state, 0.5)).toBe(300);
    expect(raiseTo(state, 1)).toBe(600);
    expect(raiseTo(state, 0.75)).toBe(460); // 450 on a grid of 20
    expect(raiseTo(state, 0.1)).toBe(200); // never below the minimum
    expect(raiseTo(state, 100)).toBe(DEEP - 200);
  });

  it('counts the call first when raising', () => {
    const state = playHand(deep(3), `${FLOP} 600`);
    // 1200 in the middle, 600 to call: a pot-size raise adds 1800 on top of the 600.
    expect(raiseTo(state, 1)).toBe(2400);
    expect(potFraction(state, 2400)).toBe(1);
    expect(potFraction(state, 1500)).toBe(0.5);
  });

  it('works from bare facts too, and refuses where nobody may raise', () => {
    const facts: BetFacts = { pot: 1000, currentBet: 0, toCall: 0, min: 200, max: 5000, chip: 20 };
    expect(raiseTo(facts, 0.33)).toBe(340);
    expect(() => raiseTo(playHand(deep(2), 'f'), 1)).toThrow('Nobody may bet');
    expect(betFacts(playHand(deep(2), 'a'))).toBeNull();
  });
});

describe('snapAmount', () => {
  const facts: BetFacts = { pot: 1000, currentBet: 0, toCall: 0, min: 210, max: 5007, chip: 20 };
  it('rounds to chips but keeps the exact limits', () => {
    expect(snapAmount(facts, 333)).toBe(340);
    expect(snapAmount(facts, 210)).toBe(210);
    expect(snapAmount(facts, 0)).toBe(210);
    expect(snapAmount(facts, 9999)).toBe(5007);
  });
  it('goes all-in rather than leave less than a chip behind', () => {
    expect(snapAmount(facts, 4990)).toBe(5007);
    expect(snapAmount(facts, 4980)).toBe(4980);
  });
});

describe('presets', () => {
  it('offers opening sizes in big blinds, more with limpers', () => {
    expect(listed(deep(6), '')).toBe('2 bb=400 2.5 bb=500 3 bb=600 All-in=20000');
    expect(listed(deep(6), 'c f c')).toBe('4 bb=800 4.5 bb=900 5 bb=1000 All-in=20000');
  });

  it('offers multiples of the bet faced for re-raises', () => {
    expect(listed(deep(6), '500')).toBe('3x=1500 4x=2000 All-in=20000');
    expect(listed(deep(6), '500 1500')).toBe('2.2x=3300 2.5x=3760 3x=4500 All-in=20000');
  });

  it('offers shares of the pot after the flop', () => {
    expect(listed(deep(3), '600 c c |')).toBe('33%=600 50%=900 75%=1360 100%=1800 150%=2700 All-in=19400');
    expect(listed(deep(3), '600 c c | 900')).toBe('33%=2080 50%=2700 75%=3600 100%=4500 150%=6300 All-in=19400');
  });

  it('calls a size the minimum when it would be smaller than that', () => {
    expect(listed(deep(3), FLOP)).toBe('Min=200 50%=300 75%=460 100%=600 150%=900 All-in=19800');
    // Facing a bet of twice the pot, a third of the pot on top is less than a full raise.
    expect(listed(deep(3), `${FLOP} 1200`)).toBe('Min=2400 50%=2700 75%=3460 100%=4200 150%=5700 All-in=19800');
  });

  it('drops what reaches the maximum and merges what is the same', () => {
    expect(listed([2000, 2000, 2000], '600 c c |')).toBe('33%=600 50%=900 75%=1360 All-in=1400');
    expect(listed([1000, 1000, 1000], '600')).toBe('All-in=1000');
    expect(listed(deep(2), 'c x |')).toBe('50%=200 75%=300 100%=400 150%=600 All-in=19800');
    expect(listed([300, DEEP], '')).toBe('All-in=300');
  });

  it('is empty when raising is not allowed', () => {
    expect(listed(deep(2), 'a')).toBe('');
    expect(listed(deep(2), 'f')).toBe('');
  });
});

describe('slider', () => {
  it('puts a pot-size bet in the middle of the track', () => {
    const state = playHand(deep(3), '600 c c |'); // pot 1800, up to 19400
    expect(sliderToAmount(state, 0)).toBe(200);
    expect(sliderToAmount(state, 0.5)).toBe(1800);
    expect(sliderToAmount(state, 1)).toBe(19_400);
    expect(amountToSlider(state, 1800)).toBeCloseTo(0.5);
  });

  it('is even when the pot is outside the range or the stack is short', () => {
    const facts: BetFacts = { pot: 1000, currentBet: 0, toCall: 0, min: 200, max: 1000, chip: 20 };
    expect(sliderToAmount(facts, 0.5)).toBe(600);
    expect(amountToSlider(facts, 600)).toBe(0.5);
    const jam: BetFacts = { ...facts, min: 150, max: 150 };
    expect(sliderToAmount(jam, 0.3)).toBe(150);
    expect(amountToSlider(jam, 150)).toBe(1);
  });
});

describe('in random hands', () => {
  it('suggests only legal sizes, in order, and a slider that goes up', async () => {
    await fc.assert(
      fc.property(fc.nat(), (seed) => {
        for (const state of randomHand(seededRng(seed))) {
          const facts = betFacts(state);
          const sizes = presets(state);
          if (!facts) {
            expect(sizes).toEqual([]);
            continue;
          }
          const { min, max } = legal(state)!.raise!;
          const totals = sizes.map((p) => p.to);
          expect(totals).toEqual([...new Set(totals)].sort((a, b) => a - b));
          expect(totals.every((to) => Number.isInteger(to) && to >= min && to <= max)).toBe(true);
          expect(sizes.at(-1)).toEqual({ kind: 'all-in', label: 'All-in', to: max });

          const track = Array.from({ length: 21 }, (_, i) => sliderToAmount(facts, i / 20));
          expect(track).toEqual([...track].sort((a, b) => a - b));
          expect([track[0], track[20]]).toEqual([max - min < facts.chip ? max : min, max]);
          for (const to of totals) expect(sliderToAmount(facts, amountToSlider(facts, to))).toBe(to);
        }
      }),
      { numRuns: 1_000 },
    );
  });
});
