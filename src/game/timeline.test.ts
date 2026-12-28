import { describe, expect, it } from 'vitest';
import { seededRng } from '@/poker/cards';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { pace, type Pace } from './pacing';
import { timeline, type Stage, type Timeline } from './timeline';

const NORMAL = pace({ speed: 'normal', motion: 'full' });

/** The blinds are shown together with the deal. */
const firstCursor = ({ events }: HandState): number => events.findIndex((e) => e.t !== 'post');

function timelinesOf(state: HandState, at: Pace = NORMAL): readonly { readonly event: string; readonly time: Timeline }[] {
  const { config, events } = state;
  const first = firstCursor(state) < 0 ? events.length : firstCursor(state);
  const views = Array.from({ length: events.length - first + 1 }, (_, i) => viewAt(config, events, first + i));
  return views.map((view, i) => ({
    event: i === 0 ? 'deal' : events[first + i - 1].t,
    time: timeline(i === 0 ? null : views[i - 1], view, at),
  }));
}

const stagesOf = ({ deal: dealt, look, chips, fold, collect, slide, flips, reveal, lift, award }: Timeline): Stage[] =>
  [...(dealt ?? []).flat(), look, chips, fold, collect, slide, ...flips, reveal, lift, award].filter((s) => s !== null);

describe('timeline', () => {
  it('deals one card at a time, starting left of the button, and turns the player’s cards over at the end', () => {
    const [{ time }] = timelinesOf(playHand([10000, 10000, 10000], '', { button: 1 }));
    const starts = time.deal?.map((cards) => cards.map((c) => (c.at - NORMAL.bet) / NORMAL.dealGap));
    expect(starts).toEqual([
      [1, 4],
      [2, 5],
      [0, 3],
    ]);
    expect(time.chips).toEqual({ at: 0, ms: NORMAL.bet });
    expect(time.look?.at).toBe(NORMAL.bet + 5 * NORMAL.dealGap + NORMAL.deal);
    expect(time.end).toBe((time.look?.at ?? 0) + NORMAL.heroFlip);
  });

  it('puts the bets into the pot before the flop comes out, and then turns three cards', () => {
    const state = playHand([10000, 10000], 'c x');
    const time = timelinesOf(state).at(-1)?.time;
    expect(time?.collect).toEqual({ at: 0, ms: NORMAL.collect });
    expect(time?.slide?.at).toBe(NORMAL.collect + NORMAL.beforeStreet);
    expect(time?.flips).toHaveLength(3);
    expect(time?.pause).toBe(NORMAL.afterAction);
  });

  it('has no chips to collect on a street that was checked through', () => {
    const state = playHand([10000, 10000], 'c x | x x');
    const time = timelinesOf(state).at(-1)?.time;
    expect(time?.collect).toBeNull();
    expect(time?.slide?.at).toBe(NORMAL.beforeStreet);
    expect(time?.flips).toHaveLength(1);
  });

  it('gives chips nobody could call back before anything else, and takes its time in an all-in run-out', () => {
    const state = playHand([10000, 10000, 4000], 'a f c');
    const steps = timelinesOf(state);
    const refund = steps.find((s) => s.event === 'refund')?.time;
    expect(refund?.chips).toEqual({ at: 0, ms: NORMAL.bet });
    expect(refund?.collect).toBeNull();
    const streets = steps.filter((s) => s.event === 'street');
    expect(streets).toHaveLength(3);
    for (const { time } of streets) expect(time.pause).toBe(NORMAL.runout);
    const reveals = steps.filter((s) => s.event === 'reveal');
    expect(reveals.map(({ time }) => time.collect !== null)).toEqual([true, ...reveals.slice(1).map(() => false)]);
  });

  it('collects the last bets before an uncontested pot is paid', () => {
    const time = timelinesOf(playHand([10000, 10000], '500 f')).find((s) => s.event === 'award')?.time;
    expect(time?.lift).toBeNull();
    expect(time?.award?.at).toBe(time?.collect ? NORMAL.collect : 0);
  });

  it('moves nothing when going back, when skipping ahead and when a hand is resumed', () => {
    const { config, events } = playHand([10000, 10000], 'c x | x 200 c | x x');
    const still = { end: 0, pause: 0, chips: null, slide: null, flips: [] };
    expect(timeline(viewAt(config, events, 9), viewAt(config, events, 4), NORMAL)).toMatchObject(still);
    expect(timeline(viewAt(config, events, 4), viewAt(config, events, 9), NORMAL)).toMatchObject(still);
    expect(timeline(null, viewAt(config, events, 6), NORMAL)).toMatchObject({ ...still, deal: null });
  });

  it('moves nothing when practice gives way to the real hand, which had one event more', () => {
    const [practice, real] = ['x 200 f', 'x 200 c'].map((river) => playHand([10000, 10000], `c x | x x | x x | ${river}`));
    const [before, now] = [practice, real].map(({ config, events }, i) => viewAt(config, events, real.events.length - 1 + i));
    expect([before.over, now.cursor]).toEqual([true, before.cursor + 1]);
    expect(timeline(before, now, NORMAL)).toMatchObject({ end: 0, award: null, reveal: null });
  });

  it('loses no time over the player’s own cards at showdown, but still collects the bets', () => {
    const state = playHand([10000, 10000], 'c x | x x | x x | x 400 c', { button: 0 });
    const own = state.events.findIndex((e) => e.t === 'reveal' && e.seat === 0);
    const [before, now] = [viewAt(state.config, state.events, own), viewAt(state.config, state.events, own + 1)];
    const time = timeline(before, now, NORMAL);
    expect(time.reveal).toBeNull();
    expect(time.pause).toBe(NORMAL.revealGap);
    expect(time.collect !== null).toBe(before.seats.some((s) => s.bet > 0));
  });

  it('accounts for every moment of any hand', () => {
    const rng = seededRng(7);
    for (const speed of ['normal', 'turbo'] as const) {
      const times = pace({ speed, motion: 'full' });
      for (let i = 0; i < 300; i++) {
        for (const { event, time } of timelinesOf(randomHand(rng).at(-1)!, times)) {
          const stages = stagesOf(time);
          expect(Math.max(0, ...stages.map((s) => s.at + s.ms)), event).toBe(time.end);
          for (const { at, ms } of stages) expect(at >= 0 && ms > 0, event).toBe(true);
          expect(time.pause, event).toBeGreaterThan(0);
          const expected = { deal: 'deal', street: 'slide', award: 'award', refund: 'chips' }[event];
          if (expected) expect(time[expected as keyof Timeline], event).not.toBeNull();
        }
      }
    }
  });
});
