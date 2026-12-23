import { describe, expect, it } from 'vitest';
import { seededRng } from '@/poker/cards';
import { legal } from '@/poker/rules';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { flagsOf, steps } from './line';
import type { HandFlags } from './types';

/** Six players with 100 big blinds. The button is in seat 0, so seat 3 acts first before the flop. */
const six = Array<number>(6).fill(20_000);
const [BTN, SB, BB, LJ, HJ, CO] = [0, 1, 2, 3, 4, 5];

const only = (flags: HandFlags, ...keys: readonly (keyof HandFlags)[]): Partial<HandFlags> =>
  Object.fromEntries(keys.map((key) => [key, flags[key]]));
const preflop = (state: HandState, seat: number) => only(flagsOf(state, seat), 'vpip', 'pfr', 'threeBet', 'foldToThreeBet');
const flop = (state: HandState, seat: number) => only(flagsOf(state, seat), 'cbet', 'foldToCbet');

describe('money before the flop', () => {
  it('is voluntary for a call, a raise and a completed small blind, not for a blind or a free check', () => {
    // Lojack folds, hijack limps, cutoff and button fold, small blind completes, big blind checks.
    const limped = playHand(six, 'f c f f c x | x x x | x x x | x x x');
    expect([LJ, HJ, CO, BTN, SB, BB].map((seat) => flagsOf(limped, seat).vpip)).toEqual([false, true, false, false, true, false]);
    expect([HJ, SB, BB].map((seat) => flagsOf(limped, seat).pfr)).toEqual([false, false, false]);
  });

  it('counts a raise as both, and a big blind that calls a raise as voluntary', () => {
    const raised = playHand(six, 'f f f 500 f c | x x | x x | x x');
    expect(preflop(raised, BTN)).toMatchObject({ vpip: true, pfr: true });
    expect(preflop(raised, BB)).toMatchObject({ vpip: true, pfr: false });
    expect(preflop(raised, SB)).toMatchObject({ vpip: false, pfr: false });
  });

  it('is not voluntary when everybody folds to the big blind', () => {
    expect(preflop(playHand(six, 'f f f f f'), BB)).toEqual({ vpip: false, pfr: false, threeBet: null, foldToThreeBet: null });
  });
});

describe('three-bets', () => {
  const line = playHand(six, 'f 500 c 1800 f f f f');

  it('are a chance for everybody who faces exactly one raise', () => {
    expect(flagsOf(line, CO).threeBet).toBe(false);
    expect(flagsOf(line, BTN).threeBet).toBe(true);
    // The raise had already been raised again when the blinds had to act.
    expect([SB, BB, HJ, LJ].map((seat) => flagsOf(line, seat).threeBet)).toEqual([null, null, null, null]);
  });

  it('are faced by the first raiser only', () => {
    expect(flagsOf(line, HJ).foldToThreeBet).toBe(true);
    expect(flagsOf(line, CO).foldToThreeBet).toBeNull();
    expect(flagsOf(playHand(six, 'f 500 c 1800 f f c f | x x | x x | x x'), HJ).foldToThreeBet).toBe(false);
  });

  it('are no fold when the raiser raises once more', () => {
    const fourBet = playHand(six, 'f f f 500 1800 f 4500 f');
    expect(flagsOf(fourBet, BTN)).toMatchObject({ threeBet: null, foldToThreeBet: false });
    // Folding to a 4-bet is something else than folding to a 3-bet.
    expect(flagsOf(fourBet, SB)).toMatchObject({ threeBet: true, foldToThreeBet: null });
  });

  it('are no chance for somebody whose stack only allows a call', () => {
    const short = [20_000, 20_000, 700, 20_000, 20_000, 20_000];
    expect(flagsOf(playHand(short, 'f f f 700 f c'), BB).threeBet).toBeNull();
  });

  it('count from the second raise on, whoever limped before', () => {
    const isolated = playHand(six, 'c f f 900 f f 3000 f');
    expect(flagsOf(isolated, BTN)).toMatchObject({ pfr: true, foldToThreeBet: true });
    expect(flagsOf(isolated, LJ)).toMatchObject({ vpip: true, pfr: true, threeBet: true });
  });
});

describe('continuation bets', () => {
  it('are made by the last raiser before the flop', () => {
    const bet = playHand(six, 'f f f 500 f c | x 400 f');
    expect(flop(bet, BTN)).toEqual({ cbet: true, foldToCbet: null });
    expect(flop(bet, BB)).toEqual({ cbet: null, foldToCbet: true });
  });

  it('are missed by a check, which leaves nobody to fold', () => {
    const checked = playHand(six, 'f f f 500 f c | x x | 400 f');
    expect(flop(checked, BTN)).toEqual({ cbet: false, foldToCbet: null });
    expect(flop(checked, BB)).toEqual({ cbet: null, foldToCbet: null });
  });

  it('are no chance after somebody else has bet first', () => {
    expect(flop(playHand(six, 'f f f 500 f c | 400 c | x x | x x'), BTN)).toEqual({ cbet: null, foldToCbet: null });
  });

  it('are faced by everybody behind, until somebody raises', () => {
    const calls = playHand(six, 'f f f 500 c c | x x 400 1500 f f');
    expect(flop(calls, SB)).toEqual({ cbet: null, foldToCbet: false });
    // The big blind faces a raise, not the continuation bet.
    expect(flop(calls, BB)).toEqual({ cbet: null, foldToCbet: null });
  });

  it('belong to the player who raised last, not first', () => {
    const threeBet = playHand(six, 'f f f 500 f 2000 c | 1500 f');
    expect(flop(threeBet, BB)).toEqual({ cbet: true, foldToCbet: null });
    expect(flop(threeBet, BTN)).toEqual({ cbet: null, foldToCbet: true });
  });

  it('do not exist without a raise before the flop', () => {
    expect(flop(playHand(six, 'f f f f c x | 200 c | x x | x x'), SB)).toEqual({ cbet: null, foldToCbet: null });
  });
});

describe('the end of a hand', () => {
  const options = { holes: ['AhAd', undefined, '7c2s'], board: 'Ks9h4d3c8s' };

  it('knows who saw the flop, who showed down and who won', () => {
    const state = playHand(six, 'f f f 500 f c | x 400 c | x x | 800 c', options);
    expect(flagsOf(state, BTN)).toMatchObject({ sawFlop: true, wentToShowdown: true, wonShowdown: true, aggressive: 1, calls: 1 });
    expect(flagsOf(state, BB)).toMatchObject({ sawFlop: true, wentToShowdown: true, wonShowdown: false, aggressive: 1, calls: 1 });
    expect(flagsOf(state, SB)).toMatchObject({ sawFlop: false, wentToShowdown: false, aggressive: 0, calls: 0 });
  });

  it('is no showdown when the last bet gets no call', () => {
    const state = playHand(six, 'f f f 500 f c | x 400 c | x x | 800 f', options);
    expect(flagsOf(state, BB)).toMatchObject({ sawFlop: true, wentToShowdown: false, wonShowdown: false });
    expect(flagsOf(state, BTN)).toMatchObject({ sawFlop: true, wentToShowdown: false, wonShowdown: false });
  });

  it('counts an all-in before the flop as a flop seen and a showdown', () => {
    const state = playHand([4000, 4000], 'a c', { holes: ['AhAd', '7c2s'], board: 'Ks9h4d3c8s' });
    expect(flagsOf(state, 0)).toMatchObject({ sawFlop: true, wentToShowdown: true, wonShowdown: true, cbet: null });
  });
});

describe('with two players', () => {
  it('treats the button as the small blind', () => {
    const limped = playHand([20_000, 20_000], 'c x | x x | x x | x x');
    expect(preflop(limped, 0)).toMatchObject({ vpip: true, pfr: false });
    expect(preflop(limped, 1)).toMatchObject({ vpip: false, threeBet: null });
    expect(flagsOf(playHand([20_000, 20_000], '500 1800 f'), 1).threeBet).toBe(true);
    expect(flagsOf(playHand([20_000, 20_000], '500 1800 f'), 0).foldToThreeBet).toBe(true);
  });
});

describe('any hand', () => {
  it('replays to the same tables the players saw', () => {
    const rng = seededRng(7);
    for (let n = 0; n < 200; n++) {
      const states = randomHand(rng);
      const end = states[states.length - 1];
      const all = steps(end);
      expect(all).toHaveLength(states.length - 1);
      all.forEach(({ seat, before, action, event }, i) => {
        const real = states[i];
        expect(seat).toBe(real.toAct);
        expect(before.pot).toBe(real.pot);
        expect(before.currentBet).toBe(real.currentBet);
        expect(before.players).toEqual(real.players);
        expect(before.board).toEqual(real.board);
        expect(legal(before)).toEqual(legal(real));
        expect(end.events[event]).toMatchObject({ t: 'action', action });
      });
    }
  });

  it('has flags that fit together', () => {
    const rng = seededRng(8);
    for (let n = 0; n < 400; n++) {
      const end = randomHand(rng).at(-1)!;
      end.config.seats.forEach((_, seat) => {
        const f = flagsOf(end, seat);
        if (f.pfr) expect(f.vpip).toBe(true);
        if (f.threeBet) expect(f.pfr).toBe(true);
        if (f.foldToThreeBet !== null) expect(f.pfr).toBe(true);
        if (f.cbet !== null) expect(f.sawFlop && f.foldToCbet === null).toBe(true);
        if (f.wonShowdown) expect(f.wentToShowdown).toBe(true);
        if (f.wentToShowdown) expect(f.sawFlop).toBe(true);
      });
    }
  });
});
