/** Several visits that have nothing in common but what the browser has stored. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakeIndexedDb, FakeStorage } from '@/store/testing';
import type { Page } from './testing';

beforeEach(() => {
  vi.stubGlobal('localStorage', new FakeStorage());
  vi.stubGlobal('indexedDB', new FakeIndexedDb().factory);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** Loads the whole app again, as the browser does, so many minutes after the first visit. */
async function visit(minutes: number) {
  vi.resetModules();
  const { Page, VirtualClock } = await import('./testing');
  const { totalWorth, wallet } = await import('@/store/bankroll');
  const { summaries } = await import('@/store/history');
  const { loadSession, saveSession } = await import('@/store/session');
  const { NEW_WALLET, START } = await import('@/store/wallet');
  const page = new Page(new VirtualClock(1_766_000_000_000 + minutes * 60_000));
  page.brain.costOf = (index) => (index + 1) * 100;
  return { page, totalWorth, wallet, summaries, loadSession, saveSession, NEW_WALLET, START };
}

/** The database takes real time. */
const isThere = (page: Page): Promise<void> => vi.waitFor(() => expect(page.state.loading).toBeNull());

async function checkDown(page: Page): Promise<void> {
  await page.rest();
  while (page.state.phase === 'your-turn') {
    page.say(page.state.legal!.check ? 'x' : 'c');
    await page.rest();
  }
}

/** Without what is only true for one visit. The history keeps four decimals. */
const lasting = ({ page }: { readonly page: Page }): unknown => {
  const { hand, view, bots, setup, seen, hands, net, lossBb, review } = page.state;
  return JSON.parse(
    JSON.stringify({ hand, view, bots, setup, seen, hands, net, lossBb: Math.round(lossBb * 1e4) / 1e4, review }, (_, v: unknown) =>
      typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v,
    ),
  );
};

it('a table comes back from the storage of the browser, in the middle of a hand and between two', async () => {
  const first = await visit(0);
  await first.page.session.open({ players: 3, bb: 200, depth: 80, opponents: 'mixed', freshStacks: false });
  await isThere(first.page);
  await checkDown(first.page);
  expect(first.page.state).toMatchObject({ phase: 'over', hands: 1 });
  expect(first.page.state.lossBb).toBeGreaterThan(0);
  first.page.session.next();
  await first.page.rest();
  expect(first.page.state.phase).toBe('your-turn');

  const second = await visit(5);
  expect(second.page.state.phase).toBe('closed');
  void second.page.session.resume();
  await isThere(second.page);
  expect(lasting(second)).toEqual(lasting(first));
  expect(second.page.state.legal).toEqual(first.page.state.legal);
  await checkDown(second.page);
  expect(second.page.state).toMatchObject({ phase: 'over', hands: 2 });
  await vi.waitFor(async () => expect((await second.summaries()).at(-1)!.decisions.length).toBeGreaterThan(0));
  // The disk is a step behind.
  await new Promise((done) => setTimeout(done, 50));

  const third = await visit(60);
  void third.page.session.resume();
  await isThere(third.page);
  expect(third.page.state.phase).toBe('over');
  expect(third.page.state.review!.decisions.length).toBeGreaterThan(0);
  expect(lasting(third)).toEqual(lasting(second));
  const { net } = third.page.state;
  third.page.session.leave();
  expect(third.totalWorth.get()).toBe(third.START + net);
  expect((await third.summaries()).map(({ practice }) => practice)).toEqual([false, false]);
});

it.each<[string, (page: Page) => unknown, { readonly after: 'the turn' | 'the hand'; readonly freshStacks: boolean }]>([
  ['the player acts', (page) => page.say('f'), { after: 'the turn', freshStacks: false }],
  ['the player leaves', (page) => page.session.leave(), { after: 'the turn', freshStacks: false }],
  ['the player buys chips', (page) => page.session.rebuy(), { after: 'the hand', freshStacks: false }],
  ['the next hand is dealt', (page) => page.session.next(), { after: 'the hand', freshStacks: false }],
  ['the next hand needs chips', (page) => page.session.next(), { after: 'the hand', freshStacks: true }],
])('a table whose money another page has just replaced closes without a fuss when %s', async (_, tap, { after, freshStacks }) => {
  const first = await visit(0);
  await first.page.session.open({ players: 2, bb: 3000, depth: 200, opponents: 'adaptive', freshStacks });
  await first.page.rest();
  if (after === 'the hand') {
    first.page.say('f');
    await first.page.rest();
  }
  const hands = await first.summaries();

  const second = await visit(1);
  second.wallet.restore({ ...second.NEW_WALLET, balance: 100_000 }, []);
  tap(first.page);
  expect(first.page.state.phase).toBe('closed');
  expect(first.totalWorth.get()).toBe(100_000);
  // What does not count is not part of the history either.
  expect(await first.summaries()).toEqual(hands);
});

const HEADS_UP = { players: 2, bb: 200, depth: 100, opponents: 'adaptive', freshStacks: false } as const;

/** A page in the middle of a hand that is over first on another one, where the player has folded it. */
async function outrun(money: number) {
  const first = await visit(0);
  first.wallet.restore({ ...first.NEW_WALLET, balance: money }, []);
  await first.page.session.open(HEADS_UP);
  await first.page.rest();
  const second = await visit(1);
  void second.page.session.resume();
  await isThere(second.page);
  second.page.say('f');
  await second.page.rest();
  return { ...first, worth: second.totalWorth.get() };
}

it.each([
  // Here the player wins something instead. It does not count.
  ['goes on when the bank can pay for it', 40_000, 'a', 'over'],
  ['goes on also when that news comes with the end of the hand', 40_000, 'f', 'over'],
  ['closes when the money for it is gone', 20_000, 'a', 'closed'],
])('after a hand that was over first on another page, the table %s', async (_, money, word, phase) => {
  const { page, totalWorth, worth } = await outrun(money);
  page.bots('f');
  page.say(word);
  await page.rest();
  expect(page.state.phase).toBe(phase);
  expect(totalWorth.get()).toBe(worth);
});

it('a hand that was over first on another page is in the history as it ended there, and counts nowhere else', async () => {
  const { page, totalWorth, summaries, worth } = await outrun(40_000);
  await page.clock.pass(5 * 60_000);
  page.bots('f');
  page.say('a');
  await page.rest();
  expect(page.state).toMatchObject({ phase: 'over', hand: { result: { net: [200, -200] } }, hands: 0, net: 0 });
  expect(page.state.review!.decisions).toHaveLength(1);
  expect((await summaries()).map(({ net }) => net)).toEqual([worth - 40_000]);

  // From the next one on everything counts again.
  page.session.next();
  await checkDown(page);
  const { hand, hands, net } = page.state;
  expect(net).toBe(hand!.result!.net[0]);
  expect(hands).toBe(1);
  expect(totalWorth.get()).toBe(worth + net);
  expect((await summaries()).map(({ net: won }) => won)).toEqual([worth - 40_000, net]);
});

it('a table that is left on another page is closed here too, and the hand counts as it ended there', async () => {
  const first = await visit(0);
  await first.page.session.open(HEADS_UP);
  await first.page.rest();
  const second = await visit(1);
  void second.page.session.resume();
  await isThere(second.page);
  second.page.session.leave();
  const hands = await second.summaries();
  expect(hands).toHaveLength(1);

  first.page.bots('f');
  first.page.say('a');
  expect(first.page.state.phase).toBe('closed');
  expect(first.totalWorth.get()).toBe(first.START + hands[0].net);
  expect(await first.summaries()).toEqual(hands);
});

it('two pages that go on from the same table keep their hands apart, and the next visit shows the one that belongs to the table', async () => {
  const first = await visit(0);
  await first.page.session.open(HEADS_UP);
  await first.page.rest();
  first.page.say('f');
  await first.page.rest();
  const second = await visit(1);
  void second.page.session.resume();
  await isThere(second.page);

  // The hand of the second page ends last. But then the coach answers on the first one, which saves its table once more.
  first.page.brain.lag = (question) => (question === 'review' ? 5000 : 0);
  const pages = [first.page, second.page];
  for (const page of pages) {
    page.session.next();
    await checkDown(page);
    expect(page.state.hand!.config.number).toBe(2);
  }
  await first.page.clock.pass(60_000);
  const ids = pages.map(({ state }) => state.hand!.config.id);
  // The disk is a step behind.
  await new Promise((done) => setTimeout(done, 50));

  const third = await visit(60);
  void third.page.session.resume();
  await isThere(third.page);
  expect(third.page.state.hand).toEqual(first.page.state.hand);
  expect(third.page.state.review!.decisions.length).toBeGreaterThan(0);
  const hands = await third.summaries();
  expect(hands.map(({ id }) => id).slice(1)).toEqual(ids);
  expect(hands.map(({ net }) => net).slice(1)).toEqual(pages.map(({ state }) => state.hand!.result!.net[0]));
});

it('a table that has lost its chips on another page is closed at once, even in the middle of a hand', async () => {
  const first = await visit(0);
  first.wallet.restore({ ...first.NEW_WALLET, balance: 25_000 }, []);
  await first.page.session.open(HEADS_UP);
  await first.page.rest();
  first.page.say('f');
  await first.page.rest();
  const second = await visit(1);
  const saved = second.loadSession()!;

  first.page.session.next();
  await first.page.rest();
  second.saveSession({ ...saved, stacks: [0, 40_000] });
  first.page.say(first.page.state.legal!.check ? 'x' : 'c');
  expect(first.page.state.phase).toBe('closed');
  expect(first.totalWorth.get()).toBe(5000);
});

it('whoever cannot pay for another table keeps this one, even if its hand was over first on another page', async () => {
  const { page } = await outrun(20_000);
  page.say(page.state.legal!.check ? 'x' : 'c');
  await page.rest();
  await expect(page.session.open({ ...HEADS_UP, bb: 300 })).rejects.toThrow('You need $300');
  expect(page.state.phase).toBe('your-turn');
});

it.each<[string, boolean, (page: Page) => unknown]>([
  ['the next hand needs some', true, (page) => page.session.next()],
  ['the player buys some', false, (page) => page.session.rebuy()],
])('chips that were lost on another page do not come back when %s', async (_, freshStacks, tap) => {
  const first = await visit(0);
  first.wallet.restore({ ...first.NEW_WALLET, balance: 25_000 }, []);
  await first.page.session.open({ ...HEADS_UP, freshStacks });
  await first.page.rest();
  first.page.say('f');
  await first.page.rest();

  // Over there the same table has gone on until everything on it was lost.
  const second = await visit(1);
  second.saveSession({ ...second.loadSession()!, stacks: [0, 40_000] });
  tap(first.page);
  expect(first.totalWorth.get()).toBe(5000);
  expect(first.wallet.state.get().balance).toBe(5000);
  expect(first.page.state.phase).toBe('closed');
});
