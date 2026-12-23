import { describe, expect, it } from 'vitest';
import { playHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { NO_STATS, observe, seatRates, type SeatStats } from './observe';

const six = Array<number>(6).fill(20_000);
const [BTN, SB, BB] = [0, 1, 2];

const watch = (hands: readonly HandState[], seat: number): SeatStats =>
  hands.reduce<SeatStats>((stats, hand) => observe(stats, hand, seat), NO_STATS);

describe('observe', () => {
  const showdown = playHand(six, 'f f f 500 f c | x 400 c | x x | 800 c', { holes: ['AhAd', undefined, '7c2s'], board: 'Ks9h4d3c8s' });
  const walk = playHand(six, 'f f f f f');
  const threeBet = playHand(six, 'f f f 500 1800 f f');

  it('starts from nothing', () => {
    expect(observe(undefined, showdown, BTN)).toEqual({
      hands: 1,
      entries: 1,
      vpip: 1,
      pfr: 1,
      threeBets: 0,
      threeBetChances: 0,
      aggressive: 1,
      calls: 1,
      flops: 1,
      showdowns: 1,
      showdownsWon: 1,
    });
  });

  it('adds hand after hand and never changes what it was given', () => {
    const before = observe(undefined, showdown, BB);
    const copy = { ...before };
    const after = observe(before, threeBet, BB);
    expect(before).toEqual(copy);
    expect(after).toMatchObject({ hands: 2, vpip: 1, pfr: 0, flops: 1, showdowns: 1, showdownsWon: 0 });
  });

  it('counts a walk as a hand but not as a chance to play', () => {
    expect(watch([walk], BB)).toMatchObject({ hands: 1, entries: 0, vpip: 0 });
    expect(seatRates(watch([walk], BB)).vpip).toBeNull();
    expect(seatRates(watch([walk], BTN)).vpip).toBe(0);
  });

  it('turns counters into shares', () => {
    const rates = seatRates(watch([showdown, walk, threeBet, threeBet], SB));
    expect(rates).toEqual({ vpip: 2 / 4, pfr: 2 / 4, threeBet: 2 / 3, aggression: null, showdown: null, showdownWon: null });
    expect(seatRates(watch([showdown, walk], BTN))).toEqual({
      vpip: 1 / 2,
      pfr: 1 / 2,
      threeBet: null,
      aggression: 1 / 2,
      showdown: 1,
      showdownWon: 1,
    });
  });

  it('survives storage', () => {
    const stats = watch([showdown, walk, threeBet], SB);
    expect(JSON.parse(JSON.stringify(stats))).toEqual(stats);
  });

  it('has no numbers without hands', () => {
    expect(Object.values(seatRates(NO_STATS)).every((rate) => rate === null)).toBe(true);
  });
});
