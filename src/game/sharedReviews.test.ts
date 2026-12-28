import { describe, expect, it, vi } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import type { HandFacts } from '@/brain/types';
import { replay, scriptOf } from '@/poker/script';
import { play, playHand } from '@/poker/testing';
import { shareReviews } from './sharedReviews';

const start = playHand([20000, 20000], '');
const hand = play(start, '500 c | x 700 c | x 1500 c | x x');

describe('the review of a hand', () => {
  it('is worked out once for everybody who waits for it', async () => {
    const brain = createMockBrain({ delay: 1 });
    const ask = vi.spyOn(brain, 'review');
    const { review } = shareReviews(brain);
    const table: number[] = [];
    const page: number[] = [];
    let late: Promise<HandFacts> | undefined;
    const early = review(hand, ({ index }, done, total) => {
      table.push(index, done, total);
      if (late) return;
      // The page of the hand has it from the history.
      late = review(replay(scriptOf(hand)), (facts, ...progress) => page.push(facts.index, ...progress));
      // Whoever asks is still in the middle of something, and expects the first news later.
      expect(page).toEqual([]);
    });
    expect((await early).decisions.length).toBeGreaterThan(2);
    expect(await late).toBe(await early);
    expect(page).toEqual(table);
    expect(ask).toHaveBeenCalledTimes(1);

    // Whoever comes when it is over asks anew.
    expect(await review(hand)).toEqual(await early);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('hears who sat at the table', async () => {
    const brain = createMockBrain();
    const ask = vi.spyOn(brain, 'review');
    const seats = hand.config.seats.map(({ id }, i) => ({ id, style: i === 0 ? 'human' : 'nit' }) as const);
    const { decisions } = await shareReviews(brain).review(hand, undefined, seats);
    expect(ask).toHaveBeenCalledWith(hand, expect.any(Function), seats);
    expect(decisions[0].reads?.players).toEqual([{ seat: 1, style: 'nit' }]);
  });

  it('is asked for again when the hand has moved on, or was played differently', async () => {
    const { review } = shareReviews(createMockBrain({ delay: 1 }));
    const early = review(play(start, '500 c'));
    const late = review(play(start, '500 c | x x'));
    await expect(early).rejects.toThrow('Asked again.');
    const other = review(play(start, '500 c | x 700'));
    await expect(late).rejects.toThrow('Asked again.');
    expect((await other).decisions.length).toBeGreaterThan(0);
  });
});
