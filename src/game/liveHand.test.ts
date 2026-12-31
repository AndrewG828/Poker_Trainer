import { beforeEach, describe, expect, it } from 'vitest';
import { savedSession } from '@/store/session';
import { changeSettings } from '@/store/settings';
import { seededRng } from '@/poker/cards';
import { legal } from '@/poker/rules';
import type { HandState, TableView } from '@/poker/types';
import { LiveHand } from './liveHand';
import { pace } from './pacing';
import { forgetEverything, settle, sitDown, StandIn, VirtualClock, type Page } from './testing';
import { timeline } from './timeline';
import type { SessionState } from './types';

/* A table for two: the button posts the small blind and acts first before the flop, last on every later street. */
const heroFirst = ({ config }: HandState): boolean => config.button === 0;
const heroSecond = ({ config }: HandState): boolean => config.button === 1;

const NORMAL = pace({ speed: 'normal', motion: 'full' });

interface Shown {
  readonly at: number;
  readonly view: TableView;
  readonly state: SessionState;
}

/** Only the moments at which another view came on screen. */
const views = (seen: readonly { readonly at: number; readonly state: SessionState }[]): Shown[] =>
  seen.flatMap(({ at, state }, i) => {
    const before = seen[i - 1]?.state.view;
    return state.view && state.view !== before ? [{ at, view: state.view, state }] : [];
  });

const eventAt = (view: TableView, hand: HandState) => hand.events[view.cursor - 1];

beforeEach(forgetEverything);

describe('the picture', () => {
  it('starts after the blinds, then follows event by event at the times of the timeline', async () => {
    const page = await sitDown({ players: 5 });
    const seen = page.watch();
    while (page.state.phase !== 'over') {
      await page.rest();
      if (page.state.phase === 'your-turn') page.say(page.state.legal!.check ? 'x' : 'c');
    }
    const shown = views(seen);
    expect(shown[0].view.cursor).toBe(2);
    expect(shown.at(-1)!.view.over).toBe(true);
    let exact = 0;
    shown.slice(1).forEach(({ at, view }, i) => {
      const last = shown[i];
      expect(view.cursor).toBe(last.view.cursor + 1);
      // What the rules knew already comes exactly when the last movement and its pause are over.
      if (last.state.hand!.events.length <= last.view.cursor) return;
      const { end, pause } = timeline(shown[i - 1]?.view ?? null, last.view, last.state.pace);
      expect(at - last.at).toBe(end + pause);
      exact++;
    });
    expect(exact).toBeGreaterThan(8);
    // The result has its moment before anything else can happen.
    expect(seen.at(-1)!.at - shown.at(-1)!.at).toBe(NORMAL.resultHold);
  });

  it('is behind the rules, which are saved at once', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.say('c');
    expect(savedSession.get()!.script!.actions).toEqual([{ kind: 'call', to: 200 }]);
    await page.clock.until(() => page.state.phase === 'thinking');
    const { cursor } = page.state.view!;
    // The bot checks, which ends the street: the check comes on screen at once, the flop later.
    page.session.skip();
    expect(page.state.view!.cursor).toBe(cursor + 1);
    expect(page.state.hand!.street).toBe(1);
    expect(page.state.view!.street).toBe(0);
    expect(savedSession.get()!.script!.actions).toHaveLength(2);
  });

  it('shows the player’s own action without delay', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    const seen = page.watch();
    page.say('600');
    expect(page.state.view!.seats[0].bet).toBe(600);
    expect(seen.at(-1)!.at).toBe(page.clock.now());
  });
});

describe('a tap to skip', () => {
  it('finishes one movement and no more', async () => {
    const page = await sitDown({}, heroSecond);
    await page.rest();
    page.say('x');
    // The check is on screen, and the flop is on its way.
    const { cursor } = page.state.view!;
    expect(page.state.phase).toBe('playing');
    page.session.skip();
    expect(page.state.view!.cursor).toBe(cursor + 1);
    expect(page.state.view!.street).toBe(1);
    expect(page.state.phase).toBe('playing');
    page.session.skip();
    expect(page.state.phase).toBe('your-turn');
    // Here it does nothing.
    const before = page.state;
    page.session.skip();
    expect(page.state).toBe(before);
  });

  it('ends the time a bot takes to think, but not before the brain has answered', async () => {
    const page = await sitDown({}, heroSecond);
    await page.clock.until(() => page.state.phase === 'thinking');
    const { cursor } = page.state.view!;
    page.session.skip();
    expect(page.state.view!.cursor).toBe(cursor + 1);

    page.brain.lag = (question) => (question === 'decide' ? 7_000 : 0);
    await page.rest();
    page.say('600');
    const asked = page.clock.now();
    page.session.skip();
    expect(page.state.phase).toBe('thinking');
    page.session.skip();
    page.session.skip();
    await page.clock.pass(6_999);
    expect(page.state.phase).toBe('thinking');
    await page.clock.pass(1);
    expect(page.state.phase).toBe('playing');
    expect(page.clock.now() - asked).toBe(7_000);
  });

  it('ends only the thinking of the bot whose turn it is', async () => {
    const page = await sitDown({ players: 3 }, heroFirst);
    await page.rest();
    page.say('c');
    await page.clock.until(() => page.state.phase === 'thinking');
    page.session.skip();
    expect(page.state.view!.seats[1].bet).toBe(200);
    await page.clock.until(() => page.state.phase === 'thinking');
    const from = page.clock.now();
    await page.clock.until(() => page.state.phase !== 'thinking');
    expect(page.clock.now() - from).toBeGreaterThanOrEqual(400);
  });

  it('shows the rest of the hand at once when the player has folded', async () => {
    const page = await sitDown({ players: 5 });
    await page.rest();
    page.say('f');
    const at = page.clock.now();
    page.session.skip();
    for (let i = 0; i < 40 && page.state.phase !== 'over'; i++) await settle();
    expect(page.state.phase).toBe('over');
    expect(page.state.view!.over).toBe(true);
    expect(page.clock.now()).toBe(at);
  });

  it('then only waits for the bots to decide', async () => {
    const page = await sitDown({ players: 3 });
    await page.rest();
    page.brain.lag = (question) => (question === 'decide' ? 100 : 0);
    const before = page.brain.asked('decide').length;
    page.say('f');
    const at = page.clock.now();
    page.session.skip();
    await page.rest();
    const decisions = page.brain.asked('decide').length - before;
    expect(decisions).toBeGreaterThan(3);
    expect(page.clock.now() - at).toBe(100 * decisions);
  });
});

describe('a bot', () => {
  /** How long the bot has been thinking once the table was at rest: from its phase to its action. */
  async function thinking(page: Page): Promise<number> {
    await page.clock.until(() => page.state.phase === 'thinking');
    const from = page.clock.now();
    const { view } = page.state;
    await page.clock.until(() => page.state.view !== view);
    return page.clock.now() - from;
  }

  it('is asked while the cards are still being dealt', async () => {
    const page = await sitDown({}, heroSecond);
    const [first] = page.brain.asked('decide');
    expect(first.at).toBe(0);
    expect(page.state.phase).toBe('playing');
    const dealing = timeline(null, page.state.view!, page.state.pace);
    await page.clock.pass(dealing.end - 1);
    expect(page.state.phase).toBe('playing');
    await page.clock.pass(1);
    expect(page.state.phase).toBe('thinking');
  });

  it('takes the time for its kind of decision, and the speed of the table counts', async () => {
    for (const [speed, factor] of [['normal', 1], ['turbo', 0.3]] as const) {
      changeSettings({ speed });
      const page = await sitDown({}, heroSecond);
      const ms = await thinking(page);
      expect(ms).toBeGreaterThanOrEqual(600 * factor);
      expect(ms).toBeLessThanOrEqual(1100 * factor);
      page.session.leave();
    }
  });

  it('takes longer over an all-in', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.say('a');
    const ms = await thinking(page);
    expect(ms).toBeGreaterThanOrEqual(1100);
    expect(ms).toBeLessThanOrEqual(2600);
  });

  it('does not act before the pause is over, however quick it is', async () => {
    const { hand } = (await sitDown({}, heroSecond)).state;
    const clock = new VirtualClock();
    const times = { ...NORMAL, afterAction: 5_000 };
    const live = new LiveHand(hand!, 'dealing', { brain: new StandIn(clock), clock, rng: seededRng(1), pace: () => times, onAction: () => {}, wake: () => {} });
    live.askNext();
    const { end } = timeline(null, live.view, times);
    expect(live.advance()).toBe(end);
    await clock.pass(end);
    expect(live.advance()).toBe(5_000);
  });

  it('is faster at once when the player changes the speed', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.say('a');
    await page.clock.until(() => page.state.phase === 'thinking');
    const from = page.clock.now();
    changeSettings({ speed: 'turbo' });
    await page.clock.until(() => page.state.phase !== 'thinking');
    expect(page.clock.now() - from).toBeLessThanOrEqual(2600 * 0.3);
  });

  it('checks or folds when the brain fails or says something impossible', async () => {
    for (const trouble of ['fails', 'nonsense'] as const) {
      const page = await sitDown({}, heroFirst);
      if (trouble === 'fails') page.brain.fails = (question) => question === 'decide';
      else page.brain.decideFor = () => ({ kind: 'raise', to: 1 });
      await page.rest();
      page.say('c');
      await page.rest();
      // It has checked its big blind, and then the flop.
      expect(page.state.hand!.street).toBe(1);
      page.say('600');
      await page.rest();
      expect(page.state.view!.seats[1].folded).toBe(true);
      page.session.leave();
    }
  });

  it('decides about a hand the brain has just been shown', async () => {
    const page = await sitDown({ players: 3 });
    for (let i = 0; i < 3; i++) {
      await page.rest();
      if (page.state.phase === 'your-turn') page.say(page.state.legal!.check ? 'x' : 'c');
    }
    const steps = page.brain.notes.filter(({ what }) => what === 'sync' || what === 'decide');
    const synced = steps.filter(({ what }) => what === 'sync').map(({ hand }) => hand!.events.length);
    expect(synced).toEqual([...synced].sort((a, b) => a - b));
    expect(new Set(synced).size).toBe(synced.length);
    steps.forEach(({ what, hand }, i) => {
      if (what === 'decide') expect(steps[i - 1]).toMatchObject({ what: 'sync', hand });
    });
    expect(page.brain.seats).toEqual([{ id: 'hero', style: 'human' }, ...page.state.bots.map(({ id, style }) => ({ id, style }))]);
  });
});

describe('the player’s turn', () => {
  it('begins as soon as the table is at rest, with everything that is possible', async () => {
    const page = await sitDown({}, heroFirst);
    const { end } = timeline(null, page.state.view!, page.state.pace);
    await page.rest();
    expect(page.clock.now()).toBe(end);
    expect(page.state.legal).toEqual(legal(page.state.hand!));
  });

  it('ends with the first action: a second tap does nothing', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    const call = page.state.legal!.call!;
    page.session.act(call);
    const after = page.state;
    expect(after.legal).toBeNull();
    page.session.act(call);
    page.session.act({ kind: 'check', to: 200 });
    page.session.act({ kind: 'fold', to: 200 });
    expect(page.state).toBe(after);
    expect(after.hand!.events.filter((e) => e.t === 'action')).toHaveLength(1);
  });

  it('ignores what the rules do not allow', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    const before = page.state;
    page.session.act({ kind: 'check', to: 100 });
    page.session.act({ kind: 'raise', to: 250 });
    page.session.act({ kind: 'raise', to: 1_000_000 });
    page.session.act({ kind: 'call', to: 199 });
    expect(page.state).toBe(before);
  });
});

describe('a decision made ahead', () => {
  it('is carried out when the turn comes', async () => {
    for (const [bot, queued, kind] of [
      ['c', { kind: 'check' }, 'check'],
      ['c', { kind: 'check-fold' }, 'check'],
      ['600', { kind: 'check-fold' }, 'fold'],
      ['600', { kind: 'call-any' }, 'call'],
      // Everybody else is all-in then, and still it has to be answered.
      ['a', { kind: 'call-any' }, 'call'],
      ['c', { kind: 'call-any' }, 'check'],
    ] as const) {
      const page = await sitDown({}, heroSecond, [bot]);
      page.session.queue(queued);
      expect(page.state.queued).toEqual(queued);
      const seen = page.watch();
      await page.clock.until(() => page.state.hand!.events.some((e) => e.t === 'action' && e.seat === 0));
      const own = page.state.hand!.events.find((e) => e.t === 'action' && e.seat === 0);
      expect(own).toMatchObject({ action: { kind } });
      expect(page.state.queued).toBeNull();
      // Nobody had to be asked for it.
      expect(seen.some(({ state }) => state.phase === 'your-turn')).toBe(false);
      page.session.leave();
    }
  });

  it('is dropped as soon as the picture shows that it does not fit any more', async () => {
    // Seat 1 is on the button and acts first, then the small blind, then the player in the big blind.
    const page = await sitDown({ players: 3 }, ({ config }) => config.button === 1, ['600', '1400']);
    page.session.queue({ kind: 'check' });
    await page.clock.until(() => page.state.view!.seats[1].bet === 600);
    expect(page.state.queued).toBeNull();
    page.session.queue({ kind: 'call', price: 400 });
    expect(page.state.queued).toEqual({ kind: 'call', price: 400 });
    await page.clock.until(() => page.state.view!.seats[2].bet === 1400);
    expect(page.state.queued).toBeNull();
    await page.rest();
    expect(page.state.phase).toBe('your-turn');
  });

  it('about a price is only good for this street, the other two stay', async () => {
    for (const [queued, stays] of [
      [{ kind: 'check' }, false],
      [{ kind: 'check-fold' }, true],
      [{ kind: 'call-any' }, true],
    ] as const) {
      const page = await sitDown({ players: 3 }, ({ config }) => config.button === 0);
      // On the button before the flop, and last after it.
      await page.rest();
      page.say('c');
      await page.clock.until(() => page.state.view!.cursor === 4);
      page.session.queue(queued);
      expect(page.state.queued).toEqual(queued);
      await page.clock.until(() => page.state.view!.street === 1);
      expect(page.state.queued).toEqual(stays ? queued : null);
      page.session.leave();
    }
  });

  it('is carried out at once when the turn has just come', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.session.queue({ kind: 'call', price: 300 });
    expect(page.state.phase).toBe('your-turn');
    page.session.queue({ kind: 'call', price: 100 });
    expect(page.state.hand!.events.at(-1)).toMatchObject({ seat: 0, action: { kind: 'call', to: 200 } });
    expect(page.state.queued).toBeNull();
  });

  it('can be taken back, and makes no sense once the hand is decided', async () => {
    const page = await sitDown({}, heroSecond, ['600', 'c']);
    page.session.queue({ kind: 'check-fold' });
    page.session.queue(null);
    expect(page.state.queued).toBeNull();
    await page.rest();
    expect(page.state.phase).toBe('your-turn');
    page.say('a');
    page.session.queue({ kind: 'call-any' });
    expect(page.state.queued).toBeNull();
  });
});

describe('after the player has folded', () => {
  it('the rest is played fast, the fold itself is not', async () => {
    const page = await sitDown({ players: 4 });
    await page.rest();
    const seen = page.watch();
    page.say('f');
    expect(page.state.skipping).toBe(true);
    await page.rest();
    expect(page.state).toMatchObject({ phase: 'over', skipping: false, pace: NORMAL });
    const [, fold, ...others] = views(seen);
    expect(fold.state.pace).toEqual(NORMAL);
    expect(others.length).toBeGreaterThan(8);
    expect(others.every(({ state }) => state.pace.factor < 0.31)).toBe(true);
    // Shown at the speed at which it is timed.
    others.slice(1).forEach(({ at }, i) => {
      const { end, pause } = timeline((others[i - 1] ?? fold).view, others[i].view, others[i].state.pace);
      expect(at - others[i].at).toBeGreaterThanOrEqual(end + pause);
    });
  });
});

describe('everybody all-in', () => {
  async function shove(setup?: Parameters<typeof sitDown>[0]): Promise<Page> {
    const page = await sitDown(setup, ({ config, toAct }) => toAct === 0 && config.seats.length > 1);
    await page.rest();
    return page;
  }

  it('the chances follow the cards on screen, never the ones still to come', async () => {
    const page = await shove();
    page.say('a');
    const seen = page.watch();
    await page.rest();
    expect(page.brain.asked('equity').map(({ board }) => board!.length)).toEqual([0, 3, 4, 5]);
    const hand = page.state.hand!;
    const shown = views(seen);
    for (const { at, board } of page.brain.asked('equity')) {
      const { view } = shown.findLast((s) => s.at <= at)!;
      expect(view.board).toEqual(board);
    }
    // They come when the last card has turned over, and go when the pot does.
    const changes = seen.filter(({ state }, i) => state.runout !== seen[i - 1]?.state.runout);
    expect(changes).toHaveLength(6);
    changes.slice(1, 5).forEach(({ at, state }) => {
      const i = shown.findLastIndex((s) => s.at <= at);
      const { end } = timeline(shown[i - 1].view, shown[i].view, shown[i].state.pace);
      expect(at - shown[i].at).toBe(end);
      expect(Object.keys(state.runout!)).toEqual(['0', '1']);
      expect(Object.values(state.runout!).reduce((sum, { equity }) => sum + equity, 0)).toBeCloseTo(1);
    });
    expect(eventAt(changes[5].state.view!, hand).t).toBe('award');
    expect(page.state.runout).toBeNull();
  });

  it('the chances are worked out once per board, also when the player is the last to show', async () => {
    const page = await sitDown({}, heroSecond, ['a']);
    await page.rest();
    page.say('c');
    await page.rest();
    expect(page.state.hand!.events.filter(({ t }) => t === 'reveal').at(-1)).toMatchObject({ seat: 0 });
    expect(page.brain.asked('equity').map(({ board }) => board!.length)).toEqual([0, 3, 4, 5]);
  });

  it('a pot that three may split keeps apart who wins it and who shares it', async () => {
    const page = await sitDown({ players: 3 }, heroFirst, ['c', 'c']);
    page.brain.equity = async (holes) => holes.map(() => ({ equity: 1 / 3, win: 0, tie: 1 }));
    await page.rest();
    const seen = page.watch();
    page.say('a');
    await page.rest();
    expect(seen.find(({ state }) => state.runout)?.state.runout?.[0]).toMatchObject({ win: 0, tie: 1 });
  });

  it('the player also sees the chances of two others', async () => {
    const page = await sitDown({ players: 3 }, heroFirst, ['a', 'c']);
    await page.rest();
    const seen = page.watch();
    page.say('f');
    await page.rest();
    expect(page.brain.asked('equity').map(({ board }) => board!.length)).toEqual([0, 3, 4, 5]);
    expect(seen.some(({ state }) => state.runout !== null && Object.keys(state.runout).join() === '1,2')).toBe(true);
  });

  it('nobody works them out for a hand that is tapped away', async () => {
    const page = await sitDown({ players: 3 }, heroFirst, ['a', 'c']);
    await page.rest();
    page.say('f');
    page.session.skip();
    await page.rest();
    expect(page.state.view!.board).toHaveLength(5);
    expect(page.brain.asked('equity')).toEqual([]);
  });

  it('chances that come too late are not shown for another board', async () => {
    const page = await shove();
    page.brain.lag = (question) => (question === 'equity' ? 10_000 : 0);
    page.say('a');
    const seen = page.watch();
    await page.rest();
    await page.clock.pass(20_000);
    expect(seen.every(({ state }) => state.runout === null)).toBe(true);
  });

  it('the chances for the board before are gone once the next card lies there', async () => {
    const page = await shove();
    page.brain.fails = (question) => question === 'equity' && page.brain.asked('equity').at(-1)!.board!.length === 4;
    page.say('a');
    const seen = page.watch();
    await page.rest();
    const isKnown = (cards: number): boolean =>
      seen.findLast(({ state: { view } }) => view!.board.length === cards && view!.winners.length === 0)!.state.runout !== null;
    expect([0, 3, 4, 5].map(isKnown)).toEqual([true, true, false, true]);
  });

  it('the cards come all the same when nobody can work out the chances', async () => {
    const page = await shove();
    page.brain.fails = (question) => question === 'equity';
    page.say('a');
    await page.rest();
    expect(page.state.view!.board).toHaveLength(5);
    expect(page.state.runout).toBeNull();
  });

  it('there are none when the last bet was called on the river', async () => {
    const page = await shove();
    page.say('c');
    for (let street = 1; street <= 3; street++) {
      await page.clock.until(() => page.state.phase === 'your-turn' && page.state.hand!.street === street);
      page.say(street < 3 ? 'x' : 'a');
    }
    await page.rest();
    expect(page.state.hand!.result!.showdown).toBe(true);
    expect(page.brain.asked('equity')).toEqual([]);
  });
});

describe('a hint', () => {
  it('is asked for once, and goes with the decision', async () => {
    const page = await sitDown({}, heroFirst);
    page.session.hint();
    expect(page.state.hint).toBeNull();
    await page.rest();
    page.brain.lag = (question) => (question === 'hint' ? 500 : 0);
    page.session.hint();
    page.session.hint();
    expect(page.state.hint).toEqual({ loading: true, facts: null });
    expect(page.brain.asked('hint')).toHaveLength(1);
    await page.clock.pass(500);
    expect(page.state.hint).toMatchObject({ loading: false, facts: { index: 0, chosen: -1 } });
    page.say('c');
    expect(page.state.hint).toBeNull();
  });

  it('that comes too late is not shown, and one that fails can be asked for again', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.brain.lag = (question) => (question === 'hint' ? 500 : 0);
    page.session.hint();
    page.say('c');
    await page.rest();
    await page.clock.pass(500);
    expect(page.state.phase).toBe('your-turn');
    expect(page.state.hint).toBeNull();

    page.brain.fails = (question) => question === 'hint';
    page.session.hint();
    await page.clock.pass(500);
    expect(page.state.hint).toBeNull();
    page.brain.fails = () => false;
    page.session.hint();
    await page.clock.pass(500);
    expect(page.state.hint).toMatchObject({ loading: false });
  });
});
