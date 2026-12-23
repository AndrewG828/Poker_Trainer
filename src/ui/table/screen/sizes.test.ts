import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { seededRng } from '@/poker/cards';
import { betFacts, presets, snapAmount, type BetFacts } from '@/poker/sizing';
import { playHand, randomHand } from '@/poker/testing';
import { isBig, stepSize, usualSize } from './sizes';

const THREE = [20_000, 20_000, 20_000]; // blinds 100/200
const usual = (stacks: readonly number[], line: string) => {
  const options = presets(playHand(stacks, line));
  return options.find(({ to }) => to === usualSize(options))?.label;
};

describe('usualSize', () => {
  it('is the same for every hand of a kind', () => {
    expect(usual(THREE, '')).toBe('2.5 bb');
    expect(usual(THREE, 'c c')).toBe('4.5 bb'); // one more for each limper
    expect(usual(THREE, '500')).toBe('3x');
    expect(usual(THREE, 'c c x | x x')).toBe('75%');
  });

  it('never proposes to go all-in as long as there is anything else', async () => {
    expect(usual([20_000, 700, 700], 'c c x | x')).not.toBe('All-in');
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const hand of randomHand(seededRng(seed))) {
          const options = presets(hand);
          const to = usualSize(options);
          if (options.length > 1) expect(to).toBeLessThan(options.at(-1)!.to);
          else expect(to).toBe(options[0]?.to ?? null);
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe('stepSize', () => {
  const facts: BetFacts = { pot: 1200, currentBet: 0, toCall: 0, min: 200, max: 5030, chip: 20 };

  it('moves by half a big blind and lands on halves', () => {
    expect(stepSize(facts, 900, 1, false, 200)).toBe(1000);
    expect(stepSize(facts, 900, -1, false, 200)).toBe(800);
    expect(stepSize(facts, 920, 1, false, 200)).toBe(1000); // 4.6 bb becomes 5
    expect(stepSize(facts, 1000, 1, true, 200)).toBe(2000); // five big blinds at once
  });

  it('stops at both ends', () => {
    expect(stepSize(facts, 200, -1, false, 200)).toBe(200);
    expect(stepSize(facts, 5000, 1, false, 200)).toBe(5030);
    expect(stepSize(facts, 5030, 1, true, 200)).toBe(5030);
    expect(stepSize(facts, 5030, -1, false, 200)).toBe(4900);
  });

  it('always moves, until it cannot any more', async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.boolean(), (seed, big) => {
        for (const hand of randomHand(seededRng(seed))) {
          const spot = betFacts(hand);
          if (!spot) continue;
          // With less than a chip between them, the minimum is everything too.
          const lowest = snapAmount(spot, spot.min);
          let to = lowest;
          for (let steps = 0; to < spot.max; steps++) {
            const next = stepSize(spot, to, 1, big, hand.config.bb);
            expect(next).toBeGreaterThan(to);
            to = next;
            if (steps > 40) break;
          }
          for (let steps = 0; to > lowest; steps++) {
            const next = stepSize(spot, to, -1, big, hand.config.bb);
            expect(next).toBeLessThan(to);
            to = next;
            if (steps > 40) break;
          }
        }
      }),
      { numRuns: 60 },
    );
  });
});

describe('isBig', () => {
  const facts: BetFacts = { pot: 1000, currentBet: 0, toCall: 0, min: 200, max: 5000, chip: 20 };
  it('means everything, or more than twice the pot', () => {
    expect(isBig(facts, 2000)).toBe(false);
    expect(isBig(facts, 2020)).toBe(true);
    expect(isBig({ ...facts, max: 600 }, 600)).toBe(true);
  });
});
