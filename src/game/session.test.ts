import { beforeEach, describe, expect, it } from 'vitest';
import { reviewDecision } from '@/coach/review';
import { replay } from '@/poker/script';
import { play } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { bankroll, totalWorth, wallet } from '@/store/bankroll';
import { deleteAll, getHand, summaries } from '@/store/history';
import { loadMemory, saveMemory } from '@/store/memory';
import { savedSession } from '@/store/session';
import { changeSettings } from '@/store/settings';
import { NEW_WALLET, START } from '@/store/wallet';
import { forgetEverything, Page, settle, sitDown, type Question } from './testing';

const FULL = 20_000;
const BB = 200;

const heroFirst = ({ config }: HandState): boolean => config.button === 0;
/** The player acts first, and wins or loses everything if all the money goes in. */
const heroWins = (hand: HandState): boolean => heroFirst(hand) && play(hand, 'a c').result!.net[0] === FULL;
const heroLoses = (hand: HandState): boolean => heroFirst(hand) && play(hand, 'a c').result!.net[0] === -FULL;

const slow = (what: Question, ms: number) => (question: Question) => (question === what ? ms : 0);
const failing = (what: Question) => (question: Question) => question === what;

/** All the chips in the middle, down to the result. */
async function allIn(page: Page): Promise<void> {
  await page.rest();
  page.say('a');
  await page.rest();
}

/** Call, then check to the end. */
async function checkDown(page: Page): Promise<void> {
  await page.rest();
  while (page.state.phase === 'your-turn') {
    page.say(page.state.legal!.check ? 'x' : 'c');
    await page.rest();
  }
}

const lastId = (page: Page): string => page.state.hand!.config.id;

/** The history keeps four decimals. */
const asStored = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v))) as T;

beforeEach(forgetEverything);

describe('the end of a hand', () => {
  it('counts at once, and shows only when the picture has arrived', async () => {
    const page = await sitDown({}, heroWins);
    await page.rest();
    const seen = page.watch();
    page.say('a');
    await page.clock.until(() => page.state.hand!.over);
    expect(savedSession.get()).toMatchObject({ script: null, stacks: [2 * FULL, 0], hands: 1 });
    expect(totalWorth.get()).toBe(START + FULL);
    expect(page.state).toMatchObject({ phase: 'playing', hands: 0, net: 0, lossBb: 0, seen: {}, review: null, reviewing: null });
    await page.rest();
    expect(page.state).toMatchObject({ phase: 'over', hands: 1, net: FULL });
    expect(page.state.seen[page.state.bots[0].id]).toMatchObject({ hands: 1 });
    const first = seen.find(({ state }) => state.net !== 0 || state.hands !== 0 || Object.keys(state.seen).length > 0)!;
    expect(first.state.view!.over).toBe(true);
  });

  it('is in the history before anybody has reviewed it, and the review follows', async () => {
    const page = await sitDown({}, heroFirst);
    page.brain.lag = slow('review', 5_000);
    page.brain.costOf = (index) => (index === 1 ? 3 * BB : 0);
    await page.rest();
    page.say('c');
    await page.rest();
    page.say('f');
    // The fold is not even on its way yet.
    const id = lastId(page);
    await settle();
    const record = (await getHand(id))!;
    expect(record.script).toEqual({ config: page.state.hand!.config, actions: [{ kind: 'call', to: BB }, { kind: 'check', to: BB }, { kind: 'check', to: 0 }, { kind: 'fold', to: 0 }] });
    expect(record.bots).toEqual(page.state.bots);
    expect(record.review).toBeNull();
    expect(record.summary).toMatchObject({ id, practice: false, net: -BB, time: page.clock.date(), decisions: [], reviewed: false });

    await page.rest();
    expect(page.state).toMatchObject({ phase: 'over', review: null, reviewing: { done: 0, total: 2 } });
    await page.clock.until(() => page.state.reviewing?.done === 1);
    expect(page.state.review).toBeNull();
    await page.clock.until(() => page.state.reviewing === null);
    expect(page.state.review!.decisions.map(({ facts }) => facts.index)).toEqual([0, 1]);
    expect(page.state.review!.lossBb).toBe(3);
    expect(page.state.lossBb).toBe(3);
    const after = (await getHand(id))!;
    expect(after.review!.decisions).toHaveLength(2);
    expect(after.summary).toMatchObject({ lossBb: 3, time: record.summary.time, reviewed: true });
    expect(await summaries()).toHaveLength(1);
  });

  it('has no cost to show before the result is on screen', async () => {
    const page = await sitDown({}, heroWins);
    page.brain.costOf = () => 3 * BB;
    const seen = page.watch();
    await allIn(page);
    expect(page.state.lossBb).toBe(3);
    expect(seen.find(({ state }) => state.lossBb > 0)!.state.view!.over).toBe(true);
    expect(seen.find(({ state }) => state.review)!.state.phase).toBe('over');
  });

  it('is not held up by a coach who fails', async () => {
    const page = await sitDown({}, heroFirst);
    page.brain.fails = failing('review');
    await checkDown(page);
    const { review } = page.state;
    expect(review).toMatchObject({ handId: lastId(page), decisions: [], net: page.state.net });
    expect(page.state).toMatchObject({ phase: 'over', reviewing: null, lossBb: 0 });
    // In the history it has none, so that it can still be asked for there.
    expect(await getHand(lastId(page))).toMatchObject({ review: null, summary: { reviewed: false } });
    page.session.next();
    expect(page.state.hand!.config.number).toBe(2);
  });

  it('has a review also when there was nothing to decide', async () => {
    const page = await sitDown({}, (hand) => !heroFirst(hand), ['f']);
    await page.rest();
    expect(page.state).toMatchObject({ phase: 'over', reviewing: null });
    expect((await getHand(lastId(page)))!.review).toMatchObject({ decisions: [], net: BB / 2 });
  });

  it('is not missing when there was nothing to decide', async () => {
    const page = await sitDown({}, (hand) => !heroFirst(hand), ['f']);
    page.brain.review = () => Promise.reject(new Error('The engine failed.'));
    await page.rest();
    expect(await getHand(lastId(page))).toMatchObject({ review: null, summary: { reviewed: true, decisions: [] } });
  });

  it('is reviewed even when the next hand is already running', async () => {
    const page = await sitDown({}, heroFirst);
    page.brain.lag = slow('review', 9_000);
    page.brain.costOf = () => 2 * BB;
    await page.rest();
    page.say('f');
    const id = lastId(page);
    await page.rest();
    page.session.next();
    await page.clock.until(() => page.state.lossBb > 0);
    expect(page.state).toMatchObject({ lossBb: 2, review: null, reviewing: null, live: [] });
    expect(page.state.hand!.config.number).toBe(2);
    expect((await getHand(id))!.summary.lossBb).toBe(2);
  });

  it('is what the bots remember of it', async () => {
    saveMemory('from last week');
    const page = await sitDown({}, heroFirst);
    expect(page.brain.memory).toBe('from last week');
    page.brain.memory = 'from last week and this hand';
    await page.rest();
    page.say('f');
    await settle();
    expect(loadMemory()).toBe('from last week and this hand');
    // The end of the hand is part of it.
    const steps = page.brain.notes.map(({ what, hand }) => (what === 'sync' && hand!.over ? 'the end' : what));
    expect(steps.indexOf('the end')).toBeGreaterThan(0);
    expect(steps.indexOf('the end')).toBeLessThan(steps.indexOf('exportMemory'));
    await page.rest();
    page.session.next();
    expect(page.brain.asked('importMemory')).toHaveLength(1);
  });

  it('goes on without a memory that is damaged', async () => {
    saveMemory('???');
    const page = new Page();
    page.brain.fails = failing('importMemory');
    await page.session.open({ players: 3, bb: BB, depth: 100, opponents: 'mixed', freshStacks: false });
    await page.rest();
    expect(loadMemory()).toBeNull();
    expect(page.state.hand).not.toBeNull();
  });
});

describe('verdicts during the hand', () => {
  it('are only asked for when the player wants to see them', async () => {
    for (const [livePill, atMost] of [['off', 1], ['mistakes', Infinity]] as const) {
      changeSettings({ livePill });
      const page = await sitDown({}, heroFirst);
      const seen = page.watch();
      await checkDown(page);
      const asked = page.brain.asked('review').filter(({ hand }) => hand!.config.id === lastId(page));
      expect(asked.length).toBeGreaterThan(0);
      expect(asked.length).toBeLessThanOrEqual(atMost);
      const early = seen.filter(({ state }) => !state.hand!.over).at(-1)!.state.live;
      expect(early.map(({ facts }) => facts.index)).toEqual(livePill === 'off' ? [] : [0, 1, 2]);
      page.session.leave();
    }
  });

  it('all come in the end, however fast the player is', async () => {
    changeSettings({ livePill: 'every' });
    const page = await sitDown({}, heroFirst);
    page.brain.lag = slow('review', 4_000);
    await checkDown(page);
    await page.clock.until(() => page.state.review !== null);
    expect(page.state.live.map(({ facts }) => facts.index)).toEqual([0, 1, 2, 3]);
    expect(page.state.live).toEqual(page.state.review!.decisions);
  });

  it('are in order even if the coach is not', async () => {
    changeSettings({ livePill: 'every' });
    const page = await sitDown({}, heroFirst);
    const { brain } = page;
    const inOrder = brain.review.bind(brain);
    brain.review = async (hand, onDecision) => {
      const answer = await inOrder(hand);
      answer.decisions.toReversed().forEach((facts, i, { length }) => onDecision?.(facts, i + 1, length));
      return answer;
    };
    // The questions during the hand are replaced before there is an answer. In the end all verdicts come at once.
    brain.lag = slow('review', 9_000);
    await checkDown(page);
    expect(page.state.live).toEqual([]);
    await page.clock.until(() => page.state.review !== null);
    expect(page.state.live.map(({ facts }) => facts.index)).toEqual([0, 1, 2, 3]);
  });

  it('are put in other words when the player changes the level', async () => {
    changeSettings({ livePill: 'every', level: 'standard' });
    const page = await sitDown({}, heroFirst);
    // An inaccuracy for one player, and good enough for another.
    page.brain.costOf = () => 0.45 * BB;
    await checkDown(page);
    const { live, review } = page.state;
    changeSettings({ level: 'beginner' });
    expect(page.state.live).toEqual(live.map(({ facts }) => reviewDecision(facts, 'beginner')));
    expect(page.state.review!.decisions).toEqual(review!.decisions.map(({ facts }) => reviewDecision(facts, 'beginner')));
    expect(page.state.live[0].verdict.grade).not.toBe(live[0].verdict.grade);
    expect(page.state.review!.decisions[0].verdict.grade).not.toBe(review!.decisions[0].verdict.grade);
    // Nobody had to think about it again.
    expect(page.brain.asked('review').at(-1)!.at).toBeLessThan(page.clock.now());
  });

  it('name amounts in the unit of the player, also when that changes later or the hand is for practice', async () => {
    changeSettings({ livePill: 'every', level: 'standard', units: 'money' });
    const page = await sitDown({}, heroFirst);
    page.brain.costOf = () => 3 * BB;
    await checkDown(page);
    const inUnits = (units: 'bb' | 'money') => {
      const { live, review } = page.state;
      expect(live).toEqual(live.map(({ facts }) => reviewDecision(facts, 'standard', units)));
      expect(review!.decisions).toEqual(review!.decisions.map(({ facts }) => reviewDecision(facts, 'standard', units)));
      expect(review!.outcome.text.includes('$')).toBe(units === 'money');
      expect(live.some(({ text }) => JSON.stringify(text).includes('$'))).toBe(units === 'money');
      return review!.lossBb;
    };
    const loss = inUnits('money');
    changeSettings({ units: 'bb' });
    expect(inUnits('bb')).toBe(loss);
    page.session.retry(0);
    await checkDown(page);
    inUnits('bb');
    changeSettings({ units: 'money' });
    inUnits('money');
    page.session.endPractice();
    inUnits('money');
  });
});

describe('the next hand', () => {
  it('comes only after the last one, with the button one seat further', async () => {
    const page = await sitDown({ players: 4 });
    page.session.next();
    await page.rest();
    page.session.next();
    expect(page.state.hand!.config.number).toBe(1);
    const { button } = page.state.hand!.config;
    page.say('f');
    page.session.next();
    await page.rest();
    page.session.next();
    expect(page.state.hand!.config).toMatchObject({ number: 2, button: (button + 1) % 4 });
    expect(page.state.view!.cursor).toBe(2);
    expect(savedSession.get()).toMatchObject({ handNumber: 2, hands: 1, script: { actions: [] } });
  });

  it('has full stacks when the player wants that, and the bank takes or pays the difference', async () => {
    for (const [isWanted, net] of [[heroWins, FULL], [heroLoses, -FULL]] as const) {
      const page = await sitDown({ freshStacks: true }, isWanted);
      const before = totalWorth.get();
      await allIn(page);
      expect(page.state).toMatchObject({ phase: 'over', net });
      page.session.next();
      expect(page.state.hand!.config.seats.map(({ stack }) => stack)).toEqual([FULL, FULL]);
      expect(totalWorth.get()).toBe(before + net);
      expect(bankroll.get().balance).toBe(before + net - FULL);
      page.session.leave();
    }
  });

  it('gives a bot without chips a new stack, and leaves the player’s alone', async () => {
    const page = await sitDown({}, heroWins);
    await allIn(page);
    page.session.next();
    expect(page.state.hand!.config.seats.map(({ stack }) => stack)).toEqual([2 * FULL, FULL]);
    expect(totalWorth.get()).toBe(START + FULL);
  });
});

describe('a player without chips', () => {
  it('has to buy in again', async () => {
    const page = await sitDown({}, heroLoses);
    await allIn(page);
    expect(page.state.phase).toBe('broke');
    page.session.next();
    expect(page.state).toMatchObject({ phase: 'broke', hand: { config: { number: 1 } } });
    expect(page.session.rebuy()).toBe(true);
    expect(page.state.phase).toBe('over');
    expect(savedSession.get()).toMatchObject({ stacks: [FULL, 2 * FULL], boughtIn: 2 * FULL });
    expect(totalWorth.get()).toBe(START - FULL);
    page.session.next();
    expect(page.state.hand!.config.seats[0].stack).toBe(FULL);
    // The result of the table does not depend on it.
    expect(page.state.net).toBe(-FULL);
  });

  it('cannot when the bank is empty', async () => {
    wallet.restore({ ...NEW_WALLET, balance: FULL + 500 }, []);
    const page = await sitDown({}, heroLoses);
    await allIn(page);
    expect(page.session.rebuy()).toBe(false);
    expect(page.state.phase).toBe('broke');
    expect(bankroll.get().balance).toBe(500);
  });

  it('gets what the bank still has when every hand starts with full stacks', async () => {
    wallet.restore({ ...NEW_WALLET, balance: FULL + 500 }, []);
    const page = await sitDown({ freshStacks: true }, heroLoses);
    await allIn(page);
    expect(page.state.phase).toBe('over');
    page.session.next();
    expect(page.state.hand!.config.seats.map(({ stack }) => stack)).toEqual([500, FULL]);
    expect(bankroll.get().balance).toBe(0);
  });
});

describe('buying chips between hands', () => {
  it('fills the stack up, and is not possible during a hand', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    expect(page.session.rebuy()).toBe(false);
    page.say('f');
    await page.rest();
    expect(page.session.rebuy()).toBe(true);
    expect(savedSession.get()!.stacks[0]).toBe(FULL);
    expect(totalWorth.get()).toBe(START - BB / 2);
    const { balance } = bankroll.get();
    expect(page.session.rebuy()).toBe(true);
    expect(bankroll.get().balance).toBe(balance);
  });
});

describe('practice', () => {
  /** A hand of four decisions, reviewed. */
  async function played(): Promise<Page> {
    const page = await sitDown({}, heroFirst);
    page.brain.costOf = (index) => index * BB;
    await checkDown(page);
    expect(page.state.review!.decisions).toHaveLength(4);
    return page;
  }

  it('goes back to a decision at once, with the same cards, and changes nothing that counts', async () => {
    const page = await played();
    const before = page.state;
    const saved = savedSession.get();
    const worth = totalWorth.get();
    page.session.retry(2);
    expect(page.state).toMatchObject({ phase: 'your-turn', practice: { decision: 2 }, review: null, live: [] });
    expect(page.state.hand!.config).toBe(before.hand!.config);
    expect(page.state.hand!.street).toBe(2);
    expect(page.state.view!.cursor).toBe(page.state.hand!.events.length);
    expect(page.brain.asked('sync').at(-1)!.hand).toBe(page.state.hand);
    page.say('a');
    await page.rest();
    expect(page.state).toMatchObject({ phase: 'over', practice: { decision: 2 }, hands: before.hands, net: before.net, lossBb: before.lossBb });
    expect(page.state.seen).toBe(before.seen);
    expect(savedSession.get()).toBe(saved);
    expect(totalWorth.get()).toBe(worth);
  });

  it('has a review of its own, from the first new decision on', async () => {
    const page = await played();
    page.session.retry(2);
    page.say('x');
    await page.rest();
    page.say('f');
    await page.rest();
    const { review } = page.state;
    expect(review!.decisions.map(({ facts }) => facts.index)).toEqual([2, 3]);
    expect(review!.handId).not.toBe(lastId(page));
    const record = (await getHand(review!.handId))!;
    expect(record.summary).toMatchObject({ id: review!.handId, practice: true, lossBb: 5 });
    expect(record.script.config.id).toBe(lastId(page));
    expect((await summaries()).map(({ practice }) => practice).sort()).toEqual([false, true]);
  });

  it.each(['right after the hand', 'on a later visit'])('judges the same decision by the same numbers, %s', async (when) => {
    changeSettings({ livePill: 'every' });
    let page = await played();
    if (when === 'on a later visit') {
      page = await page.reload();
      await page.session.resume();
      await settle();
    }
    page.brain.costOf = () => 5 * BB;
    const { facts, verdict } = page.state.review!.decisions[2];
    expect(verdict.lossBb).toBe(2);
    expect(facts.options.map(({ action }) => action.kind)).toEqual(['check', 'fold']);

    page.session.retry(2);
    page.session.hint();
    await settle();
    expect(page.state.hint!.facts).toEqual({ ...facts, chosen: -1 });
    page.say('f');
    await page.rest();
    expect(page.state.live[0].facts).toEqual({ ...facts, chosen: 1 });
    expect(page.state.review!.decisions).toMatchObject([{ facts: { ...facts, chosen: 1 }, verdict: { lossBb: 0 } }]);

    page.session.retry(2);
    await checkDown(page);
    const [again, next] = page.state.review!.decisions;
    expect(again).toMatchObject({ facts, verdict });
    expect(next.verdict.lossBb).toBe(5);
    page.brain.costOf = () => 0;
    page.session.retry(3);
    page.say('x');
    await page.rest();
    expect(page.state.review!.decisions).toMatchObject([{ facts: next.facts, verdict: next.verdict }]);
    page.session.retry(2);
    await checkDown(page);
    expect(page.state.review!.decisions[0]).toMatchObject({ facts, verdict });
  });

  it('has new numbers for a bet that was not looked at before', async () => {
    const page = await played();
    page.brain.costOf = () => 5 * BB;
    page.session.retry(2);
    page.say('400');
    await page.rest();
    page.say('f');
    await page.rest();
    const [{ facts, verdict }] = page.state.review!.decisions;
    expect(facts.options[facts.chosen].action).toEqual({ kind: 'bet', to: 400 });
    expect(verdict.lossBb).toBe(5);
  });

  it('is nothing the bots learn from', async () => {
    const page = await played();
    expect(page.brain.asked('sync').every(({ counts }) => counts)).toBe(true);
    const before = page.brain.notes.length;
    page.session.retry(0);
    await checkDown(page);
    const practice = page.brain.notes.slice(before).filter(({ what }) => what === 'sync');
    expect(practice.length).toBeGreaterThan(5);
    expect(practice.some(({ counts }) => counts)).toBe(false);
    page.session.next();
    expect(page.brain.asked('sync').at(-1)!.counts).toBe(true);
  });

  it('follows the level of the player like everything else', async () => {
    const page = await played();
    page.brain.costOf = () => 0.45 * BB;
    page.session.retry(2);
    await checkDown(page);
    const { review } = page.state;
    changeSettings({ level: 'beginner' });
    expect(page.state.review!.decisions).toEqual(review!.decisions.map(({ facts }) => reviewDecision(facts, 'beginner')));
    expect(page.state.review!.decisions).not.toEqual(review!.decisions);
    page.session.endPractice();
    expect(page.state.review!.decisions).toEqual(page.state.review!.decisions.map(({ facts }) => reviewDecision(facts, 'beginner')));
  });

  it('ends with the hand as it really was', async () => {
    const page = await played();
    const before = page.state;
    page.session.retry(0);
    page.say('600');
    await page.rest();
    page.session.endPractice();
    expect(page.state).toEqual(before);
    expect(page.state.review).toBe(before.review);
    // Also in the middle of the practice hand, while a bot is thinking.
    page.brain.lag = slow('decide', 3_000);
    page.session.retry(1);
    page.say('400');
    await page.clock.pass(1_000);
    page.session.endPractice();
    await page.clock.pass(10_000);
    expect(page.state).toEqual(before);
    page.session.endPractice();
    expect(page.state).toEqual(before);
  });

  it('can go back further from there, or on to the next hand', async () => {
    const page = await played();
    page.session.retry(3);
    page.say('f');
    await page.rest();
    page.session.retry(1);
    expect(page.state).toMatchObject({ phase: 'your-turn', practice: { decision: 1 }, hand: { street: 1 } });
    page.say('f');
    await page.rest();
    expect(await summaries()).toHaveLength(3);
    page.session.next();
    expect(page.state).toMatchObject({ practice: null, hand: { config: { number: 2 } } });
    await page.rest();
    page.say(page.state.legal!.check ? 'x' : 'c');
    expect(savedSession.get()!.script!.config.number).toBe(2);
  });

  it('is only for finished hands, reviewed ones, and decisions there were', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.session.retry(0);
    expect(page.state.practice).toBeNull();
    page.brain.lag = slow('review', 30_000);
    page.say('c');
    await page.rest();
    page.say('f');
    await page.rest();
    const before = page.state;
    page.session.retry(0);
    expect(page.state).toBe(before);
    await page.clock.until(() => page.state.review !== null);
    for (const wrong of [-1, 2, 0.5, NaN]) page.session.retry(wrong);
    expect(page.state.practice).toBeNull();
    page.session.retry(1);
    expect(page.state.practice).toEqual({ decision: 1 });
  });

  it('is possible for a player without chips, who is still without them afterwards', async () => {
    const page = await sitDown({}, heroLoses);
    await allIn(page);
    page.session.retry(0);
    expect(page.session.rebuy()).toBe(false);
    page.say('f');
    await page.rest();
    expect(page.state.phase).toBe('over');
    page.session.next();
    expect(page.state).toMatchObject({ phase: 'broke', practice: null, hand: { config: { number: 1 } } });
  });
});

describe('leaving', () => {
  it('between hands takes all chips to the bank', async () => {
    const page = await sitDown({}, heroWins);
    await allIn(page);
    page.session.leave();
    expect(page.state).toMatchObject({ phase: 'closed', setup: null, hand: null, view: null, bots: [], hands: 0, net: 0 });
    expect(savedSession.get()).toBeNull();
    expect(bankroll.get().balance).toBe(START + FULL);
    page.session.leave();
    expect(bankroll.get().balance).toBe(START + FULL);
  });

  it('on the player’s turn folds: what is in the pot stays there, and only real decisions are judged', async () => {
    const page = await sitDown({}, heroFirst);
    page.brain.costOf = () => 2 * BB;
    await page.rest();
    page.say('600');
    await page.rest();
    const id = lastId(page);
    page.session.leave();
    expect(bankroll.get().balance).toBe(START - 600);
    expect(savedSession.get()).toBeNull();
    await settle();
    await settle();
    const record = (await getHand(id))!;
    expect(record.leftEarly).toBe(true);
    expect(replay(record.script).players[0].folded).toBe(true);
    expect(record.summary).toMatchObject({ net: -600, lossBb: 2 });
    expect(record.review!.decisions.map(({ facts }) => facts.index)).toEqual([0]);
    // The bots do not take it for a decision either.
    expect(page.brain.asked('sync').at(-1)!.hand!.players[0].folded).toBe(false);
  });

  it('after a fold finishes the hand for the history', async () => {
    const page = await sitDown({ players: 4 });
    await page.rest();
    page.say('f');
    const id = lastId(page);
    expect(page.state.hand!.over).toBe(false);
    page.session.leave();
    await settle();
    await settle();
    const record = (await getHand(id))!;
    expect(replay(record.script).over).toBe(true);
    expect(record.leftEarly).toBe(false);
    expect(record.review!.decisions).toHaveLength(1);
    expect(totalWorth.get()).toBe(START + record.summary.net);
  });

  it('while a bot is thinking gives up what is in the pot', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.say('600');
    await page.clock.until(() => page.state.phase === 'thinking');
    page.session.leave();
    expect(bankroll.get().balance).toBe(START - 600);
    expect(savedSession.get()).toBeNull();
    expect(await summaries()).toEqual([]);
  });

  it('while the board of an all-in is still coming takes the result along', async () => {
    const page = await sitDown({}, heroWins);
    await page.rest();
    page.say('a');
    await page.clock.until(() => page.state.view!.street === 1);
    expect(page.state.net).toBe(0);
    page.session.leave();
    expect(bankroll.get().balance).toBe(START + FULL);
  });

  it('works for a table from an earlier visit that nobody went on with', async () => {
    const first = await sitDown({}, heroFirst);
    await first.rest();
    first.say('600');
    await first.rest();
    saveMemory('everything the bots know');
    const page = await first.reload();
    page.session.leave();
    expect(page.state.phase).toBe('closed');
    expect(bankroll.get().balance).toBe(START - 600);
    expect(savedSession.get()).toBeNull();
    await settle();
    expect(await summaries()).toHaveLength(1);
    // The notes were never loaded, so they must not be replaced.
    expect(loadMemory()).toBe('everything the bots know');
  });

  it('in the middle of practice leaves the money alone', async () => {
    const page = await sitDown({}, heroFirst);
    await checkDown(page);
    const worth = totalWorth.get();
    page.session.retry(0);
    page.say('600');
    page.session.leave();
    expect(bankroll.get().balance).toBe(worth);
    expect(await summaries()).toHaveLength(1);
  });
});

describe('coming back', () => {
  it('finds the hand exactly as it was left, without any movement', async () => {
    const first = await sitDown({ players: 6 });
    await first.rest();
    first.say(first.state.legal!.check ? 'x' : 'c');
    await first.rest();
    const { hand, bots, setup, legal } = first.state;
    const page = await first.reload();
    const seen = page.watch();
    await page.session.resume();
    page.session.queue({ kind: 'check-fold' });
    expect(page.state).toMatchObject({ phase: 'loading', hand, bots, setup, queued: null });
    await settle();
    expect(page.state).toMatchObject({ phase: 'your-turn', hand, legal });
    expect(page.state.view!.cursor).toBe(hand!.events.length);
    expect(new Set(seen.map(({ state }) => state.view?.cursor))).toEqual(new Set([undefined, hand!.events.length]));
    expect(page.clock.now()).toBe(0);
    page.say(page.state.legal!.check ? 'x' : 'c');
    await checkDown(page);
    expect(page.state).toMatchObject({ phase: 'over', hands: 1 });
  });

  it('lets a bot go on whose turn it was', async () => {
    const first = await sitDown({}, heroFirst);
    await first.rest();
    first.say('600');
    const page = await first.reload();
    await page.session.resume();
    await settle();
    expect(page.state.phase).toBe('thinking');
    await page.rest();
    expect(page.state).toMatchObject({ phase: 'your-turn', hand: { street: 1 } });
  });

  it('shows the last hand between two hands, with its review, and counts nothing twice', async () => {
    const first = await sitDown({}, heroFirst);
    first.brain.costOf = () => BB;
    await checkDown(first);
    const before = first.state;
    expect(before.lossBb).toBeGreaterThan(2);
    const page = await first.reload();
    await page.session.resume();
    await settle();
    expect(asStored(page.state)).toEqual(asStored(before));
    expect(await summaries()).toHaveLength(1);
    // Nobody has to look at it again, and the bots must not learn from it again.
    expect(page.brain.asked('review')).toHaveLength(0);
    for (const { hand, counts } of page.brain.asked('sync')) {
      expect(hand!.events.filter((e) => e.t === 'action')).toEqual([]);
      expect(counts).toBe(false);
    }
    const { decisions } = page.state.review!;
    changeSettings({ level: 'beginner' });
    expect(page.state.review!.decisions).toEqual(decisions.map(({ facts }) => reviewDecision(facts, 'beginner')));
    page.session.retry(0);
    expect(page.state.practice).toEqual({ decision: 0 });
    page.session.endPractice();
    page.session.next();
    expect(page.state.hand!.config.number).toBe(2);
  });

  it('asks the coach again what an all-in was worth, because that is not stored', async () => {
    const first = await sitDown({}, heroWins);
    first.brain.allInEv = { street: 0, equity: 0.5, net: 0 };
    first.brain.costOf = () => BB;
    await allIn(first);
    const before = first.state;
    expect(before.review!.allInLuck).toBe(FULL);
    const page = await first.reload();
    page.brain.allInEv = first.brain.allInEv;
    page.brain.costOf = first.brain.costOf;
    page.brain.lag = slow('review', 1_000);
    await page.session.resume();
    await settle();
    expect(page.state).toMatchObject({ phase: 'over', review: null, reviewing: { done: 0, total: 1 } });
    await page.clock.pass(1_000);
    expect(page.state).toEqual(before);
    expect(await summaries()).toHaveLength(1);
  });

  it('makes up for a review that was not ready in time', async () => {
    const first = await sitDown({}, heroFirst);
    first.brain.lag = slow('review', 60_000);
    await checkDown(first);
    expect(first.state.lossBb).toBe(0);
    const page = await first.reload();
    page.brain.costOf = () => BB;
    await page.session.resume();
    await settle();
    await settle();
    const { phase, lossBb, review } = page.state;
    expect(phase).toBe('over');
    expect(lossBb).toBeGreaterThan(2);
    expect(lossBb).toBe(review!.lossBb);
    const again = await page.reload();
    await again.session.resume();
    await settle();
    await settle();
    expect(again.state.lossBb).toBe(lossBb);
  });

  it('counts what a hand has cost even if the page was closed before its end was on screen', async () => {
    const first = await sitDown({}, heroWins);
    first.brain.costOf = () => 3 * BB;
    await first.rest();
    first.say('a');
    await first.clock.until(() => first.state.hand!.over);
    await settle();
    expect(first.state).toMatchObject({ phase: 'playing', lossBb: 0 });
    const page = await first.reload();
    page.brain.fails = failing('init');
    await page.session.resume();
    await settle();
    // Even without the engine: the coach had finished in time.
    expect(page.state).toMatchObject({ phase: 'loading', lossBb: 3, hands: 1, net: FULL });
    page.brain.fails = () => false;
    await page.session.resume();
    await settle();
    expect(page.state).toMatchObject({ phase: 'over', lossBb: 3, review: { lossBb: 3 } });
  });

  it('deals the next hand when the last one is no longer in the history', async () => {
    const first = await sitDown({}, heroFirst);
    await checkDown(first);
    await deleteAll();
    const page = await first.reload();
    await page.session.resume();
    await settle();
    expect(page.state).toMatchObject({ phase: 'playing', hands: 1, hand: { config: { number: 2 } } });
  });

  it('ends in the lobby when there is no hand to show and nothing to play the next one with', async () => {
    const page = await sitDown({}, heroLoses);
    await allIn(page);
    expect(page.state.phase).toBe('broke');
    await deleteAll();
    const again = await page.reload();
    await again.session.resume();
    await again.rest();
    expect(again.state.phase).toBe('closed');
    expect(savedSession.get()).toBeNull();
    expect(totalWorth.get()).toBe(START - FULL);
  });

  it('needs a table, and does nothing at an open one', async () => {
    const page = new Page();
    await page.session.resume();
    expect(page.state.phase).toBe('closed');
    expect(page.brain.asked('init')).toHaveLength(0);
    const other = await sitDown({}, heroFirst);
    await other.rest();
    const before = other.state;
    await other.session.resume();
    await settle();
    expect(other.state).toBe(before);
    expect(other.brain.asked('init')).toHaveLength(1);
  });

  it('twice at the same time is once', async () => {
    const first = await sitDown({}, heroFirst);
    await first.rest();
    const page = await first.reload();
    await Promise.all([page.session.resume(), page.session.resume()]);
    await page.rest();
    expect(page.brain.asked('init')).toHaveLength(1);
    expect(page.state.phase).toBe('your-turn');
  });
});

describe('while the engine is loading', () => {
  it('says what kind of table has to be ready first', async () => {
    const first = await sitDown({ players: 3, depth: 40 }, heroFirst);
    await first.rest();
    const page = await first.reload();
    await page.session.resume();
    await page.rest();
    for (const { brain } of [first, page]) expect(brain.asked('init')).toMatchObject([{ table: { players: 3, depth: 40 } }]);
  });

  const setup = { players: 3, bb: BB, depth: 100, opponents: 'adaptive', freshStacks: false } as const;

  it('the table is there already, but nobody can play', async () => {
    const page = new Page();
    page.brain.lag = slow('init', 2_000);
    await page.session.open(setup);
    expect(page.state).toMatchObject({ phase: 'loading', setup, hand: null, loading: { ready: false, progress: 0.5, error: null } });
    expect(page.state.bots).toHaveLength(2);
    expect(savedSession.get()).toMatchObject({ setup, handNumber: 0 });
    expect(totalWorth.get()).toBe(START);
    page.session.next();
    page.session.skip();
    page.session.queue({ kind: 'check-fold' });
    expect(page.session.rebuy()).toBe(false);
    expect(page.state.hand).toBeNull();
    await page.clock.pass(2_000);
    expect(page.state).toMatchObject({ phase: 'playing', loading: null, hand: { config: { number: 1 } } });
  });

  it('an error costs nothing, and the next try goes on', async () => {
    const page = new Page();
    page.brain.fails = failing('init');
    await page.session.open(setup);
    await settle();
    expect(page.state).toMatchObject({ phase: 'loading', loading: { error: 'The engine failed at "init".' } });
    expect(totalWorth.get()).toBe(START);
    page.brain.fails = () => false;
    page.brain.lag = slow('init', 1_000);
    await page.session.resume();
    expect(page.state.loading!.error).toBeNull();
    await page.clock.pass(1_000);
    expect(page.state).toMatchObject({ phase: 'playing', loading: null });
  });

  it('the last hand still gets its review after a second try', async () => {
    const first = await sitDown({}, heroFirst);
    await checkDown(first);
    const page = await first.reload();
    page.brain.fails = failing('init');
    await page.session.resume();
    await settle();
    expect(page.state).toMatchObject({ phase: 'loading', view: { over: true } });
    page.brain.fails = () => false;
    await page.session.resume();
    await settle();
    await settle();
    expect(page.state.phase).toBe('over');
    expect(page.state.review!.decisions).toHaveLength(4);
  });

  it('each table waits for its own engine', async () => {
    const page = new Page();
    page.brain.lag = slow('init', 1_000);
    await page.session.open(setup);
    page.session.leave();
    page.brain.lag = slow('init', 3_000);
    await page.session.open(setup);
    await page.clock.pass(2_999);
    expect(page.state.phase).toBe('loading');
    await page.clock.pass(1);
    expect(page.state.phase).toBe('playing');
    expect(page.brain.asked('decide').length).toBeLessThanOrEqual(1);
  });

  it('the player can leave, and nothing comes after', async () => {
    const page = new Page();
    page.brain.lag = slow('init', 2_000);
    await page.session.open(setup);
    page.session.leave();
    const { state } = page;
    await page.clock.pass(5_000);
    expect(page.state).toBe(state);
    expect(bankroll.get().balance).toBe(START);
  });
});

describe('opening a table', () => {
  it('needs the money, and says so', async () => {
    wallet.restore({ ...NEW_WALLET, balance: 19_999 }, []);
    const page = new Page();
    await expect(page.session.open({ players: 2, bb: BB, depth: 100, opponents: 'gto', freshStacks: false })).rejects.toThrow('You need $200 to sit down here, and you have $199.99.');
    expect(page.state.phase).toBe('closed');
    expect(bankroll.get().balance).toBe(19_999);
  });

  it('closes the one before, whose chips help to pay', async () => {
    wallet.restore({ ...NEW_WALLET, balance: FULL + 5_000 }, []);
    const page = await sitDown({}, heroFirst);
    await page.rest();
    const setup = { players: 4, bb: BB, depth: 125, opponents: 'mixed', freshStacks: false } as const;
    await expect(page.session.open({ ...setup, depth: 126 })).rejects.toThrow('You need $252 to sit down here, and you have $249.');
    expect(page.state.phase).toBe('your-turn');
    // The small blind is in the pot and stays there.
    await expect(page.session.open(setup)).rejects.toThrow('You need $250 to sit down here, and you have $249.');
    await page.session.open({ ...setup, depth: 124 });
    expect(page.state).toMatchObject({ setup: { players: 4 }, hands: 0, net: 0 });
    expect(totalWorth.get()).toBe(FULL + 5_000 - BB / 2);
    await page.rest();
    expect(page.state.phase).toBe('your-turn');
  });
});

describe('whatever comes late or twice', () => {
  it('an answer for a table that was left is ignored', async () => {
    const page = await sitDown({}, heroFirst);
    page.brain.lag = (question) => (question === 'decide' || question === 'review' ? 5_000 : 0);
    await page.rest();
    page.say('c');
    page.session.leave();
    await page.session.open({ players: 2, bb: BB, depth: 50, opponents: 'gto', freshStacks: false });
    await page.clock.pass(1_000);
    const { hand, hands, net } = page.state;
    await page.clock.pass(3_999);
    expect(page.state).toMatchObject({ hands, net, lossBb: 0 });
    expect(page.state.hand!.config.id).toBe(hand!.config.id);
    expect(page.state.hand!.config.seats[0].stack).toBe(10_000);
  });

  it('a hand that is found after its table was left stays in the history', async () => {
    const first = await sitDown({}, heroFirst);
    await checkDown(first);
    const page = await first.reload();
    void page.session.resume();
    page.session.leave();
    await page.session.open({ players: 5, bb: BB, depth: 50, opponents: 'gto', freshStacks: false });
    await settle();
    expect(page.state.hand!.config).toMatchObject({ number: 1, seats: { length: 5 } });
    expect(page.state.hands).toBe(0);
  });

  it('tables and practice hands of the same moment are told apart', async () => {
    const page = new Page();
    const tables: string[] = [];
    for (let i = 0; i < 3; i++) {
      await page.session.open({ players: 2, bb: BB, depth: 50, opponents: 'gto', freshStacks: false });
      await settle();
      tables.push(lastId(page));
      if (i < 2) page.session.leave();
    }
    expect(new Set(tables).size).toBe(3);
    await page.rest();
    page.say('f');
    await page.rest();
    const at = page.clock.now();
    for (let i = 0; i < 3; i++) {
      page.session.retry(0);
      page.say('f');
      page.session.skip();
      await settle();
      expect(page.state).toMatchObject({ phase: 'over', practice: { decision: 0 } });
    }
    expect(page.clock.now()).toBe(at);
    expect((await summaries()).filter(({ practice }) => practice)).toHaveLength(3);
  });

  it('nothing changes as long as nothing happens', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    const { state } = page;
    page.session.skip();
    page.session.next();
    page.session.endPractice();
    page.session.queue(null);
    page.session.rebuy();
    page.session.retry(0);
    changeSettings({ felt: 'midnight' });
    await page.clock.pass(60_000);
    expect(page.state).toBe(state);
    expect(page.waiting).toBe(0);
  });

  it('no hand has the id or the cards of another, over several visits', async () => {
    let page = await sitDown({ players: 3 });
    const ids: string[] = [];
    const cards: string[] = [];
    for (let visit = 0; visit < 3; visit++) {
      for (let i = 0; i < 5; i++) {
        await page.rest();
        if (page.state.phase === 'your-turn') page.say('f');
        await page.rest();
        ids.push(lastId(page));
        cards.push(page.state.hand!.config.runout.join());
        page.session.next();
      }
      page = await page.reload();
      await page.session.resume();
    }
    expect(new Set(ids).size).toBe(15);
    expect(new Set(cards).size).toBe(15);
  });
});

describe('the bots', () => {
  it('adapt as much as the player wants, at once', async () => {
    changeSettings({ exploit: 0.4 });
    const page = await sitDown({}, heroFirst);
    expect(page.brain.exploit).toBe(0.4);
    changeSettings({ exploit: 0.9 });
    expect(page.brain.exploit).toBe(0.9);
  });

  const setup = { players: 3, bb: BB, depth: 100, opponents: 'adaptive', freshStacks: false } as const;

  it.each<[string, (page: Page) => Promise<unknown>]>([
    ['a page asks before the table', async ({ session }) => [await session.remember(), await session.open(setup)]],
    ['a page asks after it', async ({ session }) => [await session.open(setup), await session.remember()]],
    ['both ask at the same time', ({ session }) => Promise.all([session.remember(), session.open(setup), session.remember()])],
  ])('hear only once what they knew about the player when %s', async (_, ask) => {
    saveMemory('from last week');
    const page = new Page();
    await ask(page);
    await page.rest();
    expect(page.brain.memory).toBe('from last week');
    expect(page.brain.asked('importMemory')).toHaveLength(1);
    // They have learned more since. Asked again, they must not go back to the older notes.
    page.brain.memory = 'and a hand more';
    await page.session.remember();
    expect(page.brain.memory).toBe('and a hand more');
  });

  it('can be asked again when the engine could not be loaded', async () => {
    saveMemory('from last week');
    const page = new Page();
    page.brain.fails = failing('init');
    await expect(page.session.remember()).rejects.toThrow('The engine failed');
    expect(loadMemory()).toBe('from last week');
    page.brain.fails = () => false;
    await page.session.remember();
    expect(page.brain.memory).toBe('from last week');
  });
});

describe('when everything is replaced', () => {
  it('the table on screen is closed, because its chips are gone', async () => {
    const page = await sitDown({}, heroFirst);
    await page.rest();
    page.say('c');
    wallet.restore({ ...NEW_WALLET, balance: 777 }, []);
    expect(page.state.phase).toBe('closed');
    await page.clock.pass(10_000);
    expect(page.state.phase).toBe('closed');
    expect(totalWorth.get()).toBe(777);
  });
});
