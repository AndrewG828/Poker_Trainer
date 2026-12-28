import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chartNodeOf } from '@/brain/chartNode';
import { testEngine } from '@/brain/testing';
import { seededRng } from '@/poker/cards';
import { positionOf } from '@/poker/rules';
import { betFacts, presets, snapAmount, type BetFacts } from '@/poker/sizing';
import { playHand, randomHand, type DealOptions } from '@/poker/testing';
import { isBig, stepSize, usualSize } from './sizes';

const TWO = [20_000, 20_000]; // blinds 100/200
const THREE = [20_000, 20_000, 20_000];
const usual = (stacks: readonly number[], line: string, deal?: DealOptions) => {
  const hand = playHand(stacks, line, deal);
  const options = presets(hand);
  return options.find(({ to }) => to === usualSize(options, hand))?.label;
};

describe('usualSize', () => {
  it('is the same for every hand of a kind', () => {
    expect(usual(THREE, '')).toBe('2.5 bb');
    expect(usual(THREE, 'c c')).toBe('4.5 bb'); // one more for each limper
    expect(usual([...THREE, 20_000], '500')).toBe('3x'); // the button against the cutoff
    expect(usual(THREE, 'c c x | x x')).toBe('75%');
  });

  it('is more against a raise for whoever has to act first after the flop', () => {
    const FOUR = [...THREE, 20_000];
    expect(usual(FOUR, 'f 500', { button: 3 })).toBe('4x'); // the small blind against the button
    expect(usual(FOUR, 'f 500 f', { button: 2 })).toBe('4x'); // the big blind against the button
    expect(usual(FOUR, 'f f 600', { button: 2 })).toBe('3x'); // the big blind acts after the small blind
    expect(usual(TWO, '500', { button: 1 })).toBe('4x'); // the big blind with two players
    expect(usual(TWO, 'c 700')).toBe('3x'); // the button with two players
    expect(usual(FOUR, 'f 500 1500', { button: 2 })).toBe('2.5x'); // from the second re-raise on
    expect(usual([4_000, 4_000], '400', { button: 1 })).toBe('3x'); // 20 bb
  });

  it('is the preset nearest to what the charts raise to', async () => {
    const engine = await testEngine('bots');
    /** Who raises after which folds, and the button. The player is in seat 0. */
    const SPOTS = [
      [2, 'r', 1],
      [4, 'r', 0],
      [4, 'fr', 3],
      [4, 'frf', 2],
      [4, 'ffr', 2],
      [6, 'ffr', 0],
      [6, 'rffff', 4],
    ] as const;
    for (const depth of [20, 60, 100, 200]) {
      for (const [players, line, button] of SPOTS) {
        const before = line.slice(0, line.indexOf('r'));
        const open = chartNodeOf(engine, players, depth, before).actions.find(({ token }) => token === 'r')!.toBb;
        const node = chartNodeOf(engine, players, depth, line);
        const raise = node.actions.find(({ kind, allIn }) => kind === 'raise' && !allIn)!.toBb;
        const stacks = Array<number>(players).fill(depth * 200);
        const played = [...line].map((token) => (token === 'r' ? open * 200 : 'f')).join(' ');
        const hand = playHand(stacks, played, { button });
        const where = `${players} players, ${depth} bb, "${line}"`;
        expect(hand.toAct, where).toBe(0);
        expect(positionOf(hand.config, 0), where).toBe(node.position);
        const times = presets(hand).filter(({ kind }) => kind === 'times');
        const nearest = times.reduce((a, b) => (Math.abs(b.to - raise * 200) < Math.abs(a.to - raise * 200) ? b : a));
        expect(usual(stacks, played, { button }), where).toBe(nearest.label);
      }
    }
  });

  it('never proposes to go all-in as long as there is anything else', async () => {
    expect(usual([20_000, 700, 700], 'c c x | x')).not.toBe('All-in');
    await fc.assert(
      fc.property(fc.integer(), (seed) => {
        for (const hand of randomHand(seededRng(seed))) {
          const options = presets(hand);
          const to = usualSize(options, hand);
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
