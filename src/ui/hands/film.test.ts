import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { playHand } from '@/poker/testing';
import { decisionAt, eventInto, filmOf, frameBefore, lastFrame, viewOf } from './film';

const ALL_IN = playHand([20_000, 5_000, 10_000], 'a c c', { board: 'As 7d 2c Qd 3h' });
const FOLDED = playHand([20_000, 20_000, 20_000], '500 f c | x 600 f');

describe('filmOf', () => {
  it('starts with the blinds posted and ends with the whole hand', () => {
    for (const hand of [ALL_IN, FOLDED]) {
      const film = filmOf(hand);
      expect(film.frames[0]).toBe(2);
      expect(film.frames.at(-1)).toBe(hand.events.length);
      expect(viewOf(film, lastFrame(film)).over).toBe(true);
    }
  });

  it('has no frame that looks like the one before', () => {
    for (const hand of [ALL_IN, FOLDED]) {
      const film = filmOf(hand);
      const pictures = film.frames.map((_, frame) => JSON.stringify({ ...viewOf(film, frame), cursor: 0, over: false, toAct: 0 }));
      pictures.slice(1).forEach((picture, i) => expect(picture, `frame ${i + 1}`).not.toBe(pictures[i]));
    }
  });

  it('counts frames one by one, so that the felt moves from each to the next', () => {
    const film = filmOf(ALL_IN);
    expect(film.frames.map((_, frame) => viewOf(film, frame).cursor)).toEqual(film.frames.map((_, frame) => frame));
  });

  it('knows what led to a frame', () => {
    const film = filmOf(FOLDED);
    expect(eventInto(film, 0)).toBeNull();
    expect(eventInto(film, 1)).toMatchObject({ t: 'action', seat: 0, action: { kind: 'raise', to: 500 } });
    expect(eventInto(film, lastFrame(film))).toMatchObject({ t: 'award' });
  });
});

describe('decisions in the film', () => {
  it('stops with the decision still open', () => {
    const film = filmOf(FOLDED);
    const decisions = FOLDED.events.flatMap((e, i) => (e.t === 'action' && e.seat === 0 ? [i] : []));
    for (const event of decisions) expect(viewOf(film, frameBefore(film, event)).toAct).toBe(0);
  });

  it('selects the last decision that was reached', () => {
    expect([0, 1, 3, 4, 5, 9, 12].map((frame) => decisionAt([1, 5, 9], frame))).toEqual([0, 0, 0, 0, 1, 2, 2]);
    expect(decisionAt([], 4)).toBe(0);
  });

  it('comes back to the same decision after a jump to it', async () => {
    await fc.assert(
      fc.property(fc.uniqueArray(fc.nat(60), { minLength: 1, maxLength: 8 }), (frames) => {
        const sorted = frames.sort((a, b) => a - b);
        sorted.forEach((frame, i) => expect(decisionAt(sorted, frame)).toBe(i));
      }),
    );
  });
});
