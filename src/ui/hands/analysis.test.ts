import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import { brain } from '@/game/app';
import { reviewHand } from '@/coach/review';
import { summarize } from '@/coach/summary';
import { scriptOf } from '@/poker/script';
import { playHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { deleteAll, getHand, saveHand } from '@/store/history';
import { changeSettings, settings } from '@/store/settings';
import { sampleBot } from '@/store/testing';
import type { HandRecord } from '@/store/types';
import { analyse } from './analysis';

vi.mock('@/game/app', () => ({ brain: createMockBrain() }));

/** Heads-up with these cards. The hero has the button and acts first before the flop, afterwards last. */
const played = (line: string): HandState =>
  playHand([20_000, 20_000], line, { holes: ['Ah Kh', '9c 9d'], board: 'Kd 8s 3c 6h Qd' });

const OPPONENT = sampleBot(1);

/** Stored without a review, as when the page was closed too early. */
async function store(hand: HandState, id: string, time: number, practice: boolean, leftEarly = false): Promise<HandRecord> {
  const review = reviewHand(hand, { handId: id, decisions: [], luck: [], allInEv: null }, 'standard');
  const record = { summary: { ...summarize(hand, review, { time, practice }), id, reviewed: false }, script: scriptOf(hand), bots: [OPPONENT], review: null, leftEarly };
  await saveHand(record);
  return record;
}

/** The numbers of the decisions that have been judged. */
async function judged(id: string): Promise<readonly number[] | undefined> {
  return (await getHand(id))?.review?.decisions.map(({ facts }) => facts.index);
}

const ORIGINAL = played('500 c | x 600 c | x 1000 c | x x');

describe('the analysis of a stored hand', () => {
  beforeEach(async () => {
    await deleteAll();
    changeSettings({ level: 'standard', units: 'bb' });
  });

  it('judges every decision of a hand that counts', async () => {
    await analyse(await store(ORIGINAL, 'test', 1000, false));
    expect(await judged('test')).toEqual([0, 1, 2, 3]);
    expect((await getHand('test'))!.summary).toMatchObject({ reviewed: true, time: 1000 });
  });

  it('tells the coach who sat at the table', async () => {
    const asked = vi.spyOn(brain, 'review');
    await analyse(await store(ORIGINAL, 'test', 1000, false));
    expect(asked.mock.lastCall![2]).toEqual([{ id: 'hero', style: 'human' }, { id: OPPONENT.id, style: OPPONENT.style }]);
  });

  it('does not judge the fold with which the player left the table', async () => {
    const hand = played('500 c | x 600 c | x f');
    await analyse(await store(hand, 'fold', 1000, false));
    expect(await judged('fold')).toEqual([0, 1, 2]);
    await analyse(await store(hand, 'left', 2000, false, true));
    expect(await judged('left')).toEqual([0, 1]);
    expect((await getHand('left'))!.summary).toMatchObject({ reviewed: true, net: hand.result!.net[0] });
  });

  it('judges a practice hand from the decision on that was played again', async () => {
    await store(ORIGINAL, 'test', 1000, false);
    // Back to the turn, where the player checks this time.
    const again = await store(played('500 c | x 600 c | x x | 400 c'), 'test-a', 2000, true);
    await analyse(again);
    expect(await judged('test-a')).toEqual([2, 3]);
    const { summary, review } = (await getHand('test-a'))!;
    expect(summary).toMatchObject({ id: 'test-a', practice: true, time: 2000 });
    expect(summary.decisions).toHaveLength(2);
    expect(review!.handId).toBe('test-a');
    // The original stays as it was.
    expect(await getHand('test')).toMatchObject({ summary: { practice: false }, review: null });
  });

  it('knows what was tried before, too', async () => {
    await store(ORIGINAL, 'test', 1000, false);
    await store(played('500 c | x 600 c | x x | 400 c'), 'test-a', 2000, true);
    // Practised from the first practice hand: only the end is new.
    await analyse(await store(played('500 c | x 600 c | x x | 400 f'), 'test-b', 3000, true));
    expect(await judged('test-b')).toEqual([3]);
  });

  it('judges the last decision even if nothing was done differently', async () => {
    await store(ORIGINAL, 'test', 1000, false);
    await analyse(await store(ORIGINAL, 'test-a', 2000, true));
    expect(await judged('test-a')).toEqual([3]);
  });

  it('judges everything when the original is gone, and does not mistake another hand for it', async () => {
    await store(ORIGINAL, 'test2', 1000, false);
    await analyse(await store(ORIGINAL, 'test-a', 2000, true));
    expect(await judged('test-a')).toEqual([0, 1, 2, 3]);
  });

  it('speaks in the units of the player', async () => {
    const textsIn = async (units: 'bb' | 'money'): Promise<string> => {
      changeSettings({ units });
      await deleteAll();
      await analyse(await store(played('500 c | x 600 c | x f'), 'test', 1000, false));
      const { decisions, outcome } = (await getHand('test'))!.review!;
      return [...decisions.map(({ text }) => [text.body, ...text.points].join(' ')), outcome.text].join(' ');
    };
    expect(settings.get().units).toBe('bb');
    expect(await textsIn('bb')).toMatch(/\d\u00a0bb/);
    expect(await textsIn('money')).toMatch(/\$\d/);
    expect(await textsIn('money')).not.toMatch(/\d\u00a0bb/);
  });
});
