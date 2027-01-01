/** The session with the real engine, as the app runs it, only without workers and with a fast clock. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBrain, spawnHere } from '@/brain/client';
import { testAssets } from '@/brain/testing';
import type { Brain } from '@/brain/types';
import { seededRng } from '@/poker/cards';
import { decisionsIn } from '@/poker/script';
import { getHand, summaries } from '@/store/history';
import { loadMemory } from '@/store/memory';
import { savedSession } from '@/store/session';
import { changeSettings } from '@/store/settings';
import type { Clock } from './clock';
import { createSession } from './session';
import { actionFor, forgetEverything } from './testing';
import type { Session, SessionState } from './types';

/** The real time, but a minute at the table takes a second. The engine is as fast as it is. */
const SPEED = 60;
const fast: Clock = {
  now: () => performance.now() * SPEED,
  date: Date.now,
  after(ms, call) {
    const timer = setTimeout(call, ms / SPEED);
    return () => clearTimeout(timer);
  },
};

const until = (session: Session, isSo: (state: SessionState) => boolean): Promise<SessionState> =>
  new Promise((resolve) => {
    let stop = (): void => {};
    const look = (): void => {
      const state = session.get();
      if (!isSo(state)) return;
      stop();
      resolve(state);
    };
    stop = session.subscribe(look);
    look();
  });

const isOver = ({ phase }: SessionState): boolean => phase === 'over' || phase === 'broke';

let brain: Brain;
beforeEach(async () => {
  await forgetEverything();
  brain = createBrain({ load: testAssets, spawn: spawnHere });
});
afterEach(() => brain.dispose());

it('plays hands to the end with the real engine, and gets every decision reviewed', { timeout: 240_000 }, async () => {
  const errors = vi.spyOn(console, 'error');
  changeSettings({ livePill: 'every', speed: 'fast' });
  const session = createSession({ brain, clock: fast, rng: seededRng(2) });
  await session.open({ players: 3, bb: 200, depth: 25, opponents: 'mixed', freshStacks: false });
  for (let number = 1; number <= 2; number++) {
    let asked = false;
    for (;;) {
      const { phase, legal, hand } = await until(session, (state) => state.phase === 'your-turn' || isOver(state));
      if (phase !== 'your-turn') break;
      if (!asked) {
        session.hint();
        const { hint } = await until(session, (state) => state.hint?.facts != null);
        expect(hint!.facts).toMatchObject({ index: decisionsIn(hand!), chosen: -1 });
        asked = true;
      }
      session.act(actionFor(hand!, legal!.check ? 'x' : hand!.street < 2 ? 'c' : 'f'));
    }
    const { hand, review, live, runout } = await until(session, (state) => state.review !== null);
    expect(hand!.config.number).toBe(number);
    const all = Array.from({ length: decisionsIn(hand!) }, (_, index) => index);
    expect(review!.decisions.map(({ facts }) => facts.index)).toEqual(all);
    expect(live.map(({ facts }) => facts.index)).toEqual(all);
    expect(runout).toBeNull();
    const record = await getHand(hand!.config.id);
    expect(record!.review!.decisions).toHaveLength(all.length);
    expect(record!.summary.net).toBe(hand!.result!.net[0]);
    if (number < 2) session.next();
  }

  // The bots have seen something of the player, and it is kept.
  expect(loadMemory()).not.toBeNull();
  const [before] = await brain.tendencies('hero');
  expect(before.chances).toBeGreaterThan(0);

  // Another try with the same cards, from the first decision on. The bots do not learn from it.
  const saved = savedSession.get();
  session.retry(0);
  const again = await until(session, (state) => state.phase === 'your-turn');
  session.act(actionFor(again.hand!, 'a'));
  const { review, practice } = await until(session, (state) => isOver(state) && state.review !== null);
  expect(practice).toEqual({ decision: 0 });
  expect(review!.decisions.map(({ facts }) => facts.index)).toEqual([0]);
  expect((await brain.tendencies('hero'))[0].chances).toBe(before.chances);
  expect(savedSession.get()).toBe(saved);
  expect((await summaries()).map(({ practice }) => practice).sort()).toEqual([false, false, true]);

  session.leave();
  expect(session.get().phase).toBe('closed');
  // Nobody had to act without thinking, except for want of time: here bots and coach share one thread, and the machine may be busy.
  const reasons = errors.mock.calls.map(([, reason]) => String(reason));
  expect(reasons.filter((reason) => !reason.includes('No answer in time'))).toEqual([]);
});
