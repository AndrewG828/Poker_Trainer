import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buyInOf } from '@/game/table';
import { sampleScript, sampleSession } from '@/store/testing';
import type { OpponentMix, TableSetup } from '@/store/types';
import { bestFit, buyInsIn, chipsInPot, comfort, DEPTHS, ENOUGH, FIRST_TABLE, MIXES, mixesFor, moneyFor, parseSetup, payable, PLAYERS, resultAt, STAKES, stakesName } from './setup';

const setups: fc.Arbitrary<TableSetup> = fc.record({
  players: fc.constantFrom(...PLAYERS),
  bb: fc.constantFrom(...STAKES),
  depth: fc.constantFrom(...DEPTHS),
  opponents: fc.constantFrom<OpponentMix>(...MIXES.map(({ value }) => value)),
  freshStacks: fc.boolean(),
});
const CHEAPEST = STAKES[0] * DEPTHS[0];
const money = fc.oneof(fc.integer({ min: 0, max: 3 * CHEAPEST }), fc.integer({ min: 0, max: 10_000_000 }));

describe('payable', () => {
  it('leaves a wish alone that the money can pay', async () => {
    await fc.assert(fc.property(setups, money, (wish, has) => {
      fc.pre(buyInOf(wish) <= has);
      expect(payable(wish, has)).toEqual(wish);
    }));
  });

  it('never costs more than there is, never raises the stakes, and changes nothing else', async () => {
    await fc.assert(fc.property(setups, money, (wish, has) => {
      const setup = payable(wish, has);
      if (!setup) {
        expect(has).toBeLessThan(CHEAPEST);
        return;
      }
      expect(buyInOf(setup)).toBeLessThanOrEqual(has);
      expect(setup.bb).toBeLessThanOrEqual(wish.bb);
      expect(setup.depth).toBeLessThanOrEqual(wish.depth);
      expect({ ...setup, bb: wish.bb, depth: wish.depth }).toEqual(wish);
    }));
  });

  it('goes down in stakes before it makes the stacks shorter', () => {
    const wish = { ...FIRST_TABLE, bb: 1000, depth: 200 };
    expect(payable(wish, 50_000)).toMatchObject({ bb: 200, depth: 200 });
    expect(payable(wish, 15_000)).toMatchObject({ bb: 100, depth: 100 });
    expect(payable(wish, 5_000)).toMatchObject({ bb: 100, depth: 50 });
    expect(payable(wish, 4_999)).toBeNull();
  });
});

describe('what the money allows', () => {
  it('recommends the highest stakes that leave enough buy-ins', async () => {
    await fc.assert(fc.property(money, fc.constantFrom(...DEPTHS), (has, depth) => {
      const best = bestFit(has, depth);
      if (best !== null) expect(buyInsIn(has, best * depth)).toBeGreaterThanOrEqual(ENOUGH);
      const next = STAKES[best === null ? 0 : STAKES.indexOf(best) + 1];
      if (next !== undefined) expect(comfort(has, next * depth)).not.toBe('fine');
    }));
  });

  it('knows a risk from what cannot be paid at all', () => {
    expect(comfort(20 * 20_000, 20_000)).toBe('fine');
    expect(comfort(20 * 20_000 - 1, 20_000)).toBe('risky');
    expect(comfort(20_000, 20_000)).toBe('risky');
    expect(comfort(19_999, 20_000)).toBe('too-much');
  });

  it('leaves out what a running hand would keep', () => {
    const stacks = [20_000, 20_000, 20_000];
    const between = sampleSession({ stacks });
    const running = sampleSession({ stacks, script: sampleScript('h', stacks) }); // the player has called the big blind
    expect(chipsInPot(between)).toBe(0);
    expect(chipsInPot(running)).toBe(1000);
    expect(moneyFor(100_000, null)).toBe(100_000);
    expect(moneyFor(100_000, between)).toBe(100_000);
    expect(moneyFor(100_000, running)).toBe(99_000);
  });

  it('counts what was won against everything that was bought', () => {
    expect(resultAt(sampleSession({ stacks: [31_200, 20_000, 20_000], boughtIn: 40_000 }))).toBe(-8800);
    // Whoever takes winnings off the table has still won them.
    const totals = { net: 45_000, seen: {} };
    expect(resultAt(sampleSession({ stacks: [20_000, 20_000, 20_000], boughtIn: 0, totals }))).toBe(45_000);
  });
});

describe('mixesFor', () => {
  it('changes nothing but what is said about adaptive bots, and only when they use no habits', () => {
    expect(mixesFor(0.05)).toEqual(MIXES);
    const [adaptive, ...others] = mixesFor(0);
    expect(others).toEqual(MIXES.slice(1));
    expect(adaptive).toMatchObject({ value: 'adaptive', label: 'Adaptive', text: 'Close to perfect play. Your habits are ignored.' });
  });
});

describe('parseSetup', () => {
  it('reads back every choice', async () => {
    await fc.assert(fc.property(setups, (setup) => {
      expect(parseSetup(JSON.parse(JSON.stringify(setup)))).toEqual(setup);
    }));
  });

  it('never gives a table that cannot be played, whatever was stored', async () => {
    await fc.assert(fc.property(fc.anything(), (data) => {
      const setup = parseSetup(data);
      if (!setup) return;
      expect(PLAYERS).toContain(setup.players);
      expect(STAKES).toContain(setup.bb);
      expect(DEPTHS).toContain(setup.depth);
    }));
  });

  it('keeps the parts that are fine', () => {
    expect(parseSetup({ players: 3, bb: 250, depth: 200, opponents: 'martians', freshStacks: 'yes' })).toEqual({ ...FIRST_TABLE, players: 3, depth: 200 });
    expect(parseSetup(null)).toBeNull();
    expect(parseSetup('6')).toBeNull();
  });
});

it('writes stakes like the client does', () => {
  expect(STAKES.map(stakesName)).toEqual(['$0.50/$1', '$1/$2', '$2/$4', '$5/$10', '$10/$20', '$25/$50', '$50/$100', '$100/$200']);
});
