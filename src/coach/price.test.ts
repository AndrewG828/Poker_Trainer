import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { between } from './arbitrary';
import { chanceText, foldMaths, isCloseToPrice, needed, playsLike, priceBar } from './price';
import { change, facing, range } from './testCases';
import { decision, option, villain } from './testing';

const BB = 100;

/** The hero faces half the pot: 15 bb in the middle after the bet, 5 bb to call. */
const facingBet = (callEv: number, chosen = 1, street: 2 | 3 = 2): DecisionFacts =>
  decision({
    street,
    pot: 15 * BB,
    toCall: 5 * BB,
    equity: 0.34,
    options: [
      option('fold'),
      option('call', { to: 5 * BB, ev: callEv * BB }),
      option('raise', { to: 20 * BB, ev: -BB, response: { fold: 0.5, equityWhenCalled: 0.1 } }),
    ],
    chosen,
  });

/** The hero can check or bet into 10 bb. `called` is what the bet is worth once it is called and shown down. */
function canBet({ street = 3 as 1 | 2 | 3, check = 3, to = 10, fold = 0.5, equityWhenCalled = 0.2, ev = NaN, chosen = 1 }): DecisionFacts {
  const called = equityWhenCalled * (10 + 2 * to) - to;
  return decision({
    street,
    pot: 10 * BB,
    equity: check / 10,
    options: [
      option('check', { ev: check * BB }),
      option('bet', {
        to: to * BB,
        ev: (Number.isNaN(ev) ? fold * 10 + (1 - fold) * called : ev) * BB,
        response: { fold, equityWhenCalled },
      }),
    ],
    chosen,
  });
}

describe('calls', () => {
  it('compares the price with the hand now and over the rest of the hand', () => {
    // (1.8 + 5) of the 20 bb that are in the middle after the call.
    expect(priceBar(facingBet(1.8))).toEqual({ kind: 'call', needed: 0.25, had: 0.34, playsLike: 0.34 });
    expect(priceBar(facingBet(-1))).toMatchObject({ needed: 0.25, playsLike: 0.2 });
  });

  it('gives a span on the river where nobody can know the win chance exactly', () => {
    const half = range('AKs', 'AKo', 'KQs', '88', '76s', '54s', 'JTs').map((x) => x / 2);
    const call = (had: number): DecisionFacts =>
      facing({ street: 3, pot: 15 * BB, toCall: 5 * BB, had, did: 'quiet', villains: [villain({ beaten: had, grid: half })] });
    expect(priceBar(call(0.32))).toMatchObject({ had: 0.32, span: [0.25, 0.4] });
    expect([chanceText(call(0.32)), isCloseToPrice(call(0.32))]).toEqual(['25 to 40%', true]);
    expect([chanceText(call(0.6)), isCloseToPrice(call(0.6))]).toEqual(['50 to 70%', false]);
    const known = change(call(0.32), { villains: [villain()] });
    expect(priceBar(known)).not.toHaveProperty('span');
    expect([chanceText(known), isCloseToPrice(known)]).toEqual(['32%', false]);
  });

  it('has nothing to say about the rest of the hand where that is no figure of its own', () => {
    const likes = (facts: DecisionFacts): unknown => {
      const bar = priceBar(facts);
      return bar?.kind === 'call' ? bar.playsLike : 'no price';
    };
    expect(likes(facingBet(1.8, 1, 3))).toBeNull();
    // All the chips are in after the call.
    const last = facingBet(1.8);
    expect(likes({ ...last, effective: last.toCall, options: last.options.slice(0, 2) })).toBeNull();
    // Worth more than the pot, which is no chance to win it.
    expect(likes(facingBet(15))).toBeNull();
    expect(likes(facingBet(14))).toBeCloseTo(0.95, 10);
    // 5% where the hand wins 34%: no later bets explain that.
    expect(likes(facingBet(-4))).toBeNull();
  });

  it('is no price at all when there was nothing to pay', () => {
    const free = canBet({});
    const folded = { ...free, options: [option('fold'), ...free.options], chosen: 0 };
    expect(priceBar(folded)).toBeNull();
    expect(priceBar({ ...folded, chosen: 1 })?.kind).toBe('bet');
  });

  it('is about the price for a fold and a hint too, and about folds for a raise', () => {
    expect(priceBar(facingBet(1.8, 0))?.kind).toBe('call');
    expect(priceBar(facingBet(1.8, -1))?.kind).toBe('call');
    expect(priceBar(facingBet(1.8, 2))?.kind).toBe('bet');
  });

  it('never leaves the scale', () => {
    expect(playsLike(facingBet(-9))).toBe(0);
    expect(playsLike(facingBet(40))).toBe(1);
  });

  it('puts the break-even point exactly where a call is worth nothing', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 100, max: 50_000 }), fc.integer({ min: 1, max: 50_000 }), (pot, toCall) => {
        const facts = { ...facingBet(0), pot, toCall };
        expect(playsLike(facts)).toBeCloseTo(needed(facts), 10);
        // Winning exactly that often pays back the call.
        expect(needed(facts) * (pot + toCall)).toBeCloseTo(toCall, 6);
      }),
    );
  });
});

describe('bets', () => {
  it('needs size / (1 + size) folds for a pure bluff', () => {
    const bluff = canBet({ check: 0, to: 10, equityWhenCalled: 0 });
    expect(priceBar(bluff)).toEqual({ kind: 'bet', foldsNeeded: 0.5, folds: 0.5, equityWhenCalled: 0 });
    expect(priceBar(canBet({ check: 0, to: 5, equityWhenCalled: 0 }))).toMatchObject({ foldsNeeded: 1 / 3 });
  });

  it('counts what a check would have won', () => {
    // Called: 20% of 30 bb minus the 10 bb bet = -4 bb. A check is worth 3 bb: (3 + 4) / (10 + 4).
    expect(foldMaths(canBet({}), canBet({}).options[1])).toMatchObject({ needed: 0.5 });
  });

  it('needs no folds when it wins enough when called', () => {
    expect(priceBar(canBet({ equityWhenCalled: 0.8 }))).toMatchObject({ foldsNeeded: 0 });
  });

  it('reads the value of a call from the solver while cards are still to come', () => {
    // 6 bb on average although the plain sum says 3: called hands are worth 2 bb, not -4.
    expect(priceBar(canBet({ street: 1, ev: 6 }))).toMatchObject({ foldsNeeded: 1 / 8 });
  });

  it('accounts for what the solver says a bet costs, also where a call ends the hand', () => {
    // By the equity alone this all-in is one point short of its folds, but it loses 2.6 bb: the raises behind it cost the rest.
    const shove = canBet({ check: 0, to: 11, fold: 0.48, equityWhenCalled: 0.03, ev: -2.6 });
    const called = (-2.6 - 0.48 * 10) / 0.52;
    expect(foldMaths(shove, shove.options[1])?.needed).toBeCloseTo(-called / (10 - called), 10);
    // A difference of a few points is no reason to leave the plain sum.
    const close = canBet({ check: 0, to: 10, fold: 0.5, equityWhenCalled: 0, ev: -0.3 });
    expect(foldMaths(close, { ...close.options[1], ev: 20 })?.needed).toBe(0.5);
  });

  it('makes up no folds for an all-in whose result does not follow from them', () => {
    const allIn = (stack: number, ev: number, fold: number, equityWhenCalled: number): DecisionFacts =>
      decision({
        street: 0,
        pot: 1.5 * BB,
        toCall: BB,
        invested: 0,
        behind: 2,
        opponents: 2,
        bb: BB,
        options: [option('fold', { freq: 1 }), option('raise', { to: stack * BB, allIn: true, ev: ev * BB, response: { fold, equityWhenCalled, raise: 0 } })],
        chosen: 1,
      });
    const [short, deep] = [allIn(20, 0, 0.961, 0.121), allIn(100, -0.4, 0.97, 0.197)];
    expect(foldMaths(short, short.options[1])).toBeNull();
    expect(priceBar(short)).toBeNull();
    // Called: 19.7% of 200.5 bb minus the 100 bb put in = -60.5 bb.
    expect(foldMaths(deep, deep.options[1])?.needed).toBeCloseTo(60.5 / 62, 3);
  });

  it('says how often a bet would have worked when the hero checked', () => {
    expect(priceBar(canBet({ chosen: 0 }))).toMatchObject({ kind: 'bet', foldsNeeded: 0.5, folds: 0.5 });
  });

  it('is about the raise for whoever could have opened, and about the price for a limp', () => {
    const first = (chosen: number, tier: DecisionFacts['tier'] = 'multiway'): DecisionFacts =>
      decision({
        street: 0,
        spot: 'open',
        tier,
        pot: 150,
        toCall: 100,
        equity: 0.35,
        options: [
          option('fold', { freq: 1 }),
          option('call', { to: 100, ev: -40 }),
          option('raise', { to: 250, ev: -20, response: { fold: 0.3, equityWhenCalled: 0.4 } }),
        ],
        chosen,
      });
    for (const chosen of [0, 2, -1]) expect(priceBar(first(chosen))).toMatchObject({ kind: 'bet', folds: 0.3, equityWhenCalled: 0.4 });
    expect(priceBar(first(1))).toMatchObject({ kind: 'call', needed: 0.4, had: 0.35 });
    // An estimate does not know how often everybody folds.
    for (const chosen of [0, 2]) expect(priceBar(first(chosen, 'estimate'))).toBeNull();
    expect(priceBar({ ...first(2, 'estimate'), spot: 'vs-limp' })).toMatchObject({ kind: 'bet', folds: 0.3 });
  });

  it('is about the price where the best way to play first is a call', () => {
    // Pocket sevens in the small blind, which mostly calls: 0.5 bb to win 1.5 bb.
    const sevens = (chosen: number): DecisionFacts =>
      decision({
        street: 0,
        spot: 'open',
        position: 'SB',
        tier: 'multiway',
        pot: 150,
        toCall: 50,
        equity: 0.66,
        options: [
          option('fold'),
          option('call', { to: 100, freq: 0.8, ev: 95 }),
          option('raise', { to: 300, freq: 0.2, ev: 88, response: { fold: 0.3, equityWhenCalled: 0.55 } }),
        ],
        chosen,
      });
    for (const chosen of [0, 1, -1]) expect(priceBar(sevens(chosen))).toMatchObject({ kind: 'call', needed: 0.25, had: 0.66 });
    expect(priceBar(sevens(2))?.kind).toBe('bet');
  });

  it('is about the best bet where balanced play never bets, not about the one that is a hair more frequent', () => {
    const checked = decision({
      street: 3,
      pot: 1000,
      options: [
        option('check', { freq: 0.9997, ev: 110 }),
        option('bet', { to: 330, freq: 0.0002, ev: 0, response: { fold: 0.25, equityWhenCalled: 0.04 } }),
        option('bet', { to: 660, freq: 0.0001, ev: 30, response: { fold: 0.41, equityWhenCalled: 0.04 } }),
      ],
    });
    expect(priceBar(checked)).toMatchObject({ kind: 'bet', folds: 0.41 });
  });

  it('has nothing to show where no bet was possible', () => {
    const only = decision({ street: 3, options: [option('check', { freq: 1 })] });
    expect(priceBar(only)).toBeNull();
  });

  it('has no mark for a bet with a hand that is worth more than the pot without it', () => {
    // A check is worth 13 bb with 10 bb in the middle. Every fold costs 3 bb, so "0% needed, 45% got" would be a lie.
    const slow = canBet({ street: 1, check: 13, fold: 0.45, equityWhenCalled: 0.9, ev: 12 });
    expect(foldMaths(slow, slow.options[1])).toMatchObject({ foldsHelp: false });
    expect(priceBar(slow)).toBeNull();
    expect(priceBar({ ...slow, chosen: 0 })).toBeNull();
    // Where the bet is the better play, the bar still says how often it wins when called.
    expect(priceBar(canBet({ street: 1, check: 13, fold: 0.1, equityWhenCalled: 0.9, ev: 15 }))).toMatchObject({ foldsNeeded: 0, equityWhenCalled: 0.9 });
  });

  it('has none where folds win hardly anything', () => {
    // A bet is worth 9.8 bb and a check 9.9 bb of the 10 bb in the middle. "Needs 57% folds" would say nothing.
    for (const ev of [9.8, 9.95]) {
      const bet = canBet({ street: 1, check: 9.9, fold: 0.28, equityWhenCalled: 0.6, ev });
      expect(foldMaths(bet, bet.options[1])).toMatchObject({ foldsHelp: false });
      expect(priceBar(bet) === null).toBe(ev < 9.9);
    }
  });

  it('never contradicts the values: enough folds exactly where the bet is better than not betting', async () => {
    const share = between(0, 0.99);
    await fc.assert(
      fc.property(
        fc.constantFrom(1 as const, 2 as const, 3 as const),
        between(0, 16),
        between(1, 30),
        share,
        share,
        between(-30, 40),
        (street, check, to, fold, equityWhenCalled, ev) => {
          const facts = canBet({ street, check, to, fold, equityWhenCalled, ev });
          const bar = priceBar(facts);
          const gap = facts.options[1].ev - facts.options[0].ev;
          if (bar === null) {
            // Next to nothing is left to win from folds.
            expect(check).toBeGreaterThanOrEqual(9);
            return;
          }
          if (bar.kind !== 'bet') throw new Error('A bet has a bar of its own');
          expect(bar.foldsNeeded).toBeGreaterThanOrEqual(0);
          expect(bar.foldsNeeded).toBeLessThanOrEqual(1);
          if (Math.abs(gap) > 1e-6) expect(bar.folds >= bar.foldsNeeded).toBe(gap > 0);
        },
      ),
      { numRuns: 2000 },
    );
  });
});
