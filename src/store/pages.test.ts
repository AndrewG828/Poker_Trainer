/** Several pages of the app open at the same time: tabs, windows, or one that slept in the back/forward cache. */
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import type { Key, TextArea } from './storage';
import { sampleScript, sampleSession } from './testing';
import type { SavedSession } from './types';
import { createWallet, NEW_WALLET, stake, START, worth } from './wallet';

/** One browser. What a page stores is there for all at once, but the others hear of it only when they get round to it. */
class Browser {
  readonly items = new Map<string, string>();
  readonly pages: Page[] = [];

  constructor() {
    for (let i = 0; i < 3; i++) this.pages.push(new Page(this));
  }
}

class Page {
  table: SavedSession | null = null;
  /** Chips the player has bought before there is a table for them. */
  bought = 0;
  /** What was taken along from the last table, for a second tap on "Leave". */
  taken = 0;
  /** A hand that was closed and not cashed out, with the chips it started with. */
  waiting: { readonly hand: string; readonly chips: number } | null = null;
  readonly wallet: ReturnType<typeof createWallet>;
  private readonly news: Key[] = [];
  private readonly listeners: { readonly key: Key; readonly listener: () => void }[] = [];

  constructor(browser: Browser) {
    const { items, pages } = browser;
    const change = (key: Key, text: string | null) => {
      // As in a browser, nobody hears of a value that stays the same.
      if ((items.get(key) ?? null) === text) return;
      if (text === null) items.delete(key);
      else items.set(key, text);
      for (const page of pages) if (page !== this) page.news.push(key);
    };
    const area: TextArea = {
      read: (key) => items.get(key) ?? null,
      write: change,
      remove: (key) => change(key, null),
      replace: change,
      watch: (key, listener) => {
        this.listeners.push({ key, listener });
        return () => {};
      },
    };
    this.wallet = createWallet(area);
  }

  hear(events: number) {
    for (const key of this.news.splice(0, events)) for (const entry of this.listeners) if (entry.key === key) entry.listener();
  }
}

/**
 * The hands win 4, 16, 64 … cents, so the money itself tells which of them are in
 * it: in base 4 every hand has its own digit, and a digit above 1 is a hand, or a
 * stack of chips, that was counted twice.
 */
const prize = (hand: number) => 4 ** hand;
const HANDS = 9;
const isCountedOnce = (won: number) => won >= 0 && !/[23]/.test(won.toString(4));
const handOn = (table: SavedSession | null) => table?.script?.config.id ?? '';

type Move =
  | 'hear'
  | 'reload'
  | 'resume'
  | 'buy'
  | 'sit down'
  | 'give back'
  | 'deal'
  | 'act'
  | 'win'
  | 'rebuy'
  | 'leave'
  | 'discard'
  | 'leave again'
  | 'change of mind';
const AT_THE_TABLE: readonly Move[] = ['hear', 'hear', 'reload', 'deal', 'deal', 'act', 'act', 'win', 'win', 'win', 'rebuy', 'sit down', 'leave', 'leave', 'discard', 'change of mind'];
const WITH_CHIPS: readonly Move[] = ['hear', 'reload', 'resume', 'sit down', 'sit down', 'give back', 'give back', 'discard'];
const IN_THE_LOBBY: readonly Move[] = ['hear', 'hear', 'reload', 'resume', 'resume', 'sit down', 'sit down', 'buy', 'buy', 'discard', 'leave again', 'leave again'];

const steps = fc.array(fc.record({ who: fc.nat({ max: 2 }), move: fc.nat(), size: fc.nat({ max: 6 }), isClosedFirst: fc.boolean() }), {
  minLength: 5,
  maxLength: 60,
  size: 'max',
});

it('every hand counts exactly once, whatever the pages do and however late they hear of each other', async () => {
  await fc.assert(
    fc.property(steps, (script) => {
      const browser = new Browser();
      const { pages } = browser;
      const over = new Set<string>();
      /** Tables that were closed. On other pages they can still be open, but nothing that happens there counts. */
      const gone = new Set<number>();
      let tables = 0;
      let deals = 0;
      let hands = 0;
      let won = 0;

      for (const { who, move, size, isClosedFirst } of script) {
        const page = pages[who];
        const { wallet, table } = page;
        const moves = table ? AT_THE_TABLE : page.bought > 0 ? WITH_CHIPS : IN_THE_LOBBY;
        const next = moves[move % moves.length];
        const isGone = table !== null && gone.has(table.startedAt);
        const save = (changed: SavedSession) => wallet.save((page.table = changed));
        const withStack = (from: SavedSession, stack: number) => ({ ...from, script: null, stacks: [stack, ...from.stacks.slice(1)] });
        const cashOutAndClose = (amount: number) => {
          const calls = [() => wallet.cashOut(amount), () => wallet.close()];
          for (const call of isClosedFirst ? calls.reverse() : calls) call();
        };
        const buy = () => {
          expect(wallet.buyIn(50_000)).toBe(true);
          Object.assign(page, { bought: 50_000, waiting: null });
        };
        const takeUp = () => {
          page.table = wallet.load();
          page.bought = 0;
          if (page.table) page.waiting = null;
        };
        /** What a hand brings. If another page has finished it before, or closed the table, it may be anything. */
        const finish = (hand: string) => {
          if (isGone || over.has(hand)) return (size - 3) * 1000;
          over.add(hand);
          if (hands === HANDS) return 0;
          won += prize(++hands);
          return prize(hands);
        };

        if (next === 'hear') page.hear(size);
        else if (next === 'reload') pages[who] = new Page(browser);
        else if (next === 'resume') takeUp();
        else if (next === 'buy') buy();
        else if (next === 'sit down') {
          // Whoever leaves the last table for it may forget to close that one.
          if (table && isClosedFirst) wallet.cashOut(stake(table) + (table.script ? finish(handOn(table)) : 0));
          if (page.bought === 0) buy();
          save(sampleSession({ startedAt: ++tables, stacks: [page.bought, 100_000, 100_000] }));
          page.bought = 0;
        } else if (next === 'give back') {
          // The table did not open. Whoever is careful closes it too, although there is none.
          if (size % 2) cashOutAndClose(page.bought);
          else expect(wallet.cashOut(page.bought)).toBe(true);
          page.bought = 0;
        } else if (next === 'discard') {
          wallet.close();
          if (table?.script && !isGone) page.waiting = { hand: handOn(table), chips: stake(table) };
          if (table) gone.add(table.startedAt);
          Object.assign(page, { table: null, bought: 0 });
        } else if (next === 'leave again') {
          // Late, but only now the hand has its result. Otherwise the chips are already in the bank.
          cashOutAndClose(page.waiting ? page.waiting.chips + finish(page.waiting.hand) : page.taken);
          page.waiting = null;
        } else if (table) {
          const chips = stake(table);
          // The next hand, or a save between hands: either way the one before is over, with these chips.
          if ((next === 'deal' || next === 'rebuy') && !isGone) over.add(handOn(table));
          if (next === 'deal') save(chips > 0 ? { ...table, script: sampleScript(`h${++deals}`, table.stacks) } : table);
          else if (next === 'act') save({ ...table });
          // Without a script it is a hand that was not saved before it was over.
          else if (next === 'win') save(withStack(table, Math.max(0, chips + finish(handOn(table) || `h${++deals}`))));
          else if (next === 'rebuy') save(withStack(table, chips + (wallet.buyIn(1000) ? 1000 : 0)));
          else if (next === 'change of mind') {
            wallet.cashOut(chips);
            takeUp();
          } else if (next === 'leave') {
            // In a running hand only the cash-out tells what was won.
            page.taken = chips + (table.script ? finish(handOn(table)) : 0);
            cashOutAndClose(page.taken);
            gone.add(table.startedAt);
            page.table = null;
          }
        }

        const stored = new Page(browser).wallet.state.get();
        expect(worth(stored)).toBe(START + won);
        expect(over).not.toContain(handOn(stored.table) || null);
        expect(gone).not.toContain(stored.table?.startedAt);
        for (const { wallet: seen } of pages) expect(isCountedOnce(worth(seen.state.get()) - START)).toBe(true);
      }
      // Once everybody has heard everything, everybody agrees.
      for (const page of pages) page.hear(Infinity);
      for (const { wallet, table } of pages) {
        expect(worth(wallet.state.get())).toBe(START + won);
        if (table && gone.has(table.startedAt)) expect(wallet.closedElsewhere.get()).toBe(table.startedAt);
      }
    }),
    { numRuns: 500 },
  );
});

it('a table goes on when another page opens its own, and gives its chips to the bank there', () => {
  const [one, two] = new Browser().pages;
  const first = sampleSession({ startedAt: 1 });
  one.wallet.buyIn(100_000);
  one.wallet.save(first);
  two.wallet.buyIn(200_000);
  two.wallet.save(sampleSession({ startedAt: 2, stacks: [200_000, 1, 1] }));
  expect(two.wallet.state.get()).toMatchObject({ balance: 800_000, table: { startedAt: 2 } });
  one.hear(Infinity);
  expect(one.wallet.state.get()).toMatchObject({ balance: 900_000, table: first });
  one.wallet.save({ ...first, stacks: [130_000, 1, 1] });
  two.hear(Infinity);
  expect(two.wallet.state.get()).toMatchObject({ balance: 830_000, table: { startedAt: 2 } });
});

it('cuts off a table whose chips were lost on another page, and plays on with what is left', () => {
  const [one, two] = new Browser().pages;
  one.wallet.buyIn(START);
  one.wallet.save(sampleSession({ startedAt: 1, stacks: [START, 1, 1] }));
  two.table = two.wallet.load();
  two.wallet.save({ ...two.table!, stacks: [100_000, 1, 1] });
  two.wallet.cashOut(100_000);
  two.wallet.close();
  one.wallet.save(sampleSession({ startedAt: 1, stacks: [START + 5000, 1, 1] }));
  expect(one.wallet.cashOut(START + 5000)).toBe(false);
  expect(worth(one.wallet.state.get())).toBe(100_000);
  // From now on it only shows what the others do.
  two.wallet.buyIn(60_000);
  two.wallet.save(sampleSession({ startedAt: 3, stacks: [60_000, 1, 1] }));
  one.hear(Infinity);
  expect(one.wallet.state.get()).toMatchObject({ balance: 40_000, table: { startedAt: 3 } });
  two.wallet.cashOut(60_000);
  two.wallet.close();
  expect(one.wallet.buyIn(50_000)).toBe(true);
  one.wallet.save(sampleSession({ startedAt: 2, stacks: [50_000, 1, 1] }));
  expect(one.wallet.state.get()).toMatchObject({ balance: 50_000, table: { startedAt: 2 } });
});

it('chips on their way to a table stay on their way, whatever the others store', () => {
  const browser = new Browser();
  const [one, two] = browser.pages;
  one.wallet.buyIn(100_000);
  two.wallet.buyIn(200_000);
  for (const stack of [200_000, 250_000]) two.wallet.save(sampleSession({ startedAt: 2, stacks: [stack, 1, 1] }));
  one.hear(Infinity);
  expect(one.wallet.state.get()).toMatchObject({ balance: 700_000, moving: 100_000, table: { startedAt: 2 } });
  // They never reach a table, and the other one can still be resumed.
  expect(one.wallet.cashOut(100_000)).toBe(true);
  expect(new Page(browser).wallet.state.get()).toMatchObject({ balance: 800_000, table: { startedAt: 2, stacks: [250_000, 1, 1] } });
});

it('chips for a table that did not open come back, also after the table of another page was cashed out here', () => {
  // Once the bank can pay for both, and once everything is on the other table.
  for (const stack of [50_000, START]) {
    const browser = new Browser();
    const [one, two] = browser.pages;
    sitDown(two, 2, stack);
    expect(one.wallet.cashOut(stack)).toBe(true);
    expect(one.wallet.buyIn(50_000)).toBe(true);
    two.wallet.cashOut(stack);
    two.wallet.close();
    expect(one.wallet.cashOut(50_000)).toBe(true);
    for (const { wallet } of [one, new Page(browser)]) expect(wallet.state.get()).toMatchObject({ balance: START, moving: 0, table: null });
  }
});

it('two tables that open at the same moment are both paid, although the bank alone could only pay for one', () => {
  const [one, two] = new Browser().pages;
  for (const { wallet } of [one, two]) expect(wallet.buyIn(600_000)).toBe(true);
  for (const [startedAt, page] of [two, one].entries()) {
    page.hear(Infinity);
    for (const stack of [600_000, 610_000]) page.wallet.save(sampleSession({ startedAt, stacks: [stack, 1, 1] }));
  }
  two.hear(Infinity);
  for (const [stack, { wallet }] of [[610_000, one], [610_000, two]] as const) {
    expect(wallet.state.get()).toMatchObject({ balance: 410_000, table: { stacks: [stack, 1, 1] } });
  }
});

/** Buys in, sits down and plays to the last of these stacks. */
function sitDown({ wallet }: Page, startedAt: number, ...stacks: readonly number[]) {
  wallet.buyIn(stacks[0]);
  for (const stack of stacks) wallet.save(sampleSession({ startedAt, stacks: [stack, 1, 1] }));
}

const between = (stack: number, startedAt = 1) => sampleSession({ startedAt, stacks: [stack, 1, 1] });
const inHand = (id: string, stack: number) => sampleSession({ startedAt: 1, script: sampleScript(id, [stack, 100_000, 100_000]) });

/** A hand that was resumed on a second page while the first one was still open. */
function playedTwice(stack = 100_000) {
  const browser = new Browser();
  const [first, second] = browser.pages;
  sitDown(first, 1, stack);
  first.wallet.save(inHand('h', stack));
  second.wallet.load();
  const everywhere = () => {
    for (const page of browser.pages) page.hear(Infinity);
    return [...browser.pages, new Page(browser)].map(({ wallet }) => worth(wallet.state.get()));
  };
  return { browser, first, second, everywhere };
}

it('a hand that is played on two pages counts on the one that finishes it first', () => {
  let tables = 1;
  const ENDS: readonly ((page: Page, stack: number) => void)[] = [
    ({ wallet }, stack) => wallet.save(between(stack)),
    ({ wallet }, stack) => wallet.save(inHand('next', stack)),
    ({ wallet }, stack) => {
      wallet.cashOut(stack);
      wallet.close();
    },
    ({ wallet }, stack) => {
      wallet.close();
      wallet.cashOut(stack);
    },
    // On to another table, without closing this one.
    (page, stack) => {
      page.wallet.cashOut(stack);
      sitDown(page, ++tables, 50_000);
    },
  ];
  for (const isFirstFaster of [true, false]) {
    for (const end of ENDS) {
      for (const endAgain of ENDS) {
        for (const again of [1000, 90_000, 130_000]) {
          const { first, second, everywhere } = playedTwice();
          end(isFirstFaster ? first : second, 107_000);
          endAgain(isFirstFaster ? second : first, again);
          expect(everywhere()).toEqual(Array(4).fill(START + 7000));
        }
      }
    }
  }
});

it('a second page that only looks at a hand, or acts in it, takes nothing away from the first', () => {
  for (const acts of [0, 1, 2]) {
    // With everything on the table there is nothing in the bank.
    for (const stack of [100_000, START]) {
      const { first, second, everywhere } = playedTwice(stack);
      for (let i = 0; i < acts; i++) second.wallet.save(inHand('h', stack));
      first.wallet.save(inHand('h', stack));
      first.wallet.save(between(stack + 7000));
      expect(everywhere()).toEqual(Array(4).fill(START + 7000));
    }
  }
});

it('a hand that another page has finished is not stored again, and the table goes on after it', () => {
  const { browser, first, second, everywhere } = playedTwice();
  second.wallet.save(between(120_000));
  first.wallet.save(inHand('h', 100_000));
  expect(new Page(browser).wallet.state.get().table).toEqual(between(120_000));
  // The bank pays for the chips this page believes to have won.
  first.wallet.save(between(150_000));
  expect(first.wallet.state.get()).toMatchObject({ balance: START - 130_000, table: between(150_000) });
  first.wallet.save(inHand('next', 150_000));
  first.wallet.save(between(153_000));
  second.wallet.save(between(121_000));
  expect(everywhere()).toEqual(Array(4).fill(START + 24_000));
});

it('two pages that go on with the same table can deal different hands with the same number', () => {
  const browser = new Browser();
  const [one, two] = browser.pages;
  sitDown(one, 1, 100_000);
  two.wallet.load();
  const [here, there] = [inHand('6', 100_000), inHand('6', 100_000)];
  one.wallet.save(here);
  const { script } = there;
  two.wallet.save({ ...there, script: { ...script!, config: { ...script!.config, runout: [42, 43, 44, 45, 46] } } });
  const reloaded = new Page(browser).wallet;
  reloaded.load();
  one.wallet.save(between(107_000));
  reloaded.save(between(103_000));
  expect(worth(new Page(browser).wallet.state.get())).toBe(START + 10_000);
});

it('chips that were bought in a hand another page has finished are still there', () => {
  const { first, second, everywhere } = playedTwice();
  first.wallet.buyIn(10_000);
  second.wallet.save(between(107_000));
  first.hear(Infinity);
  // Until the hand is over here, too, they are in the bank with all the others. The table is still the same one.
  expect(first.wallet.state.get()).toMatchObject({ balance: START + 7000, moving: 0, table: { startedAt: 1, script: null } });
  first.wallet.save(between(115_000));
  expect(first.wallet.state.get()).toMatchObject({ balance: START - 108_000, moving: 0 });
  expect(everywhere()).toEqual(Array(4).fill(START + 7000));
});

it('a table that was left while its hand was finished elsewhere stays closed', () => {
  const { browser, first, second } = playedTwice();
  second.wallet.save(between(107_000));
  first.wallet.close();
  expect(new Page(browser).wallet.load()).toBeNull();
  first.wallet.save(between(130_000));
  expect(first.wallet.state.get()).toMatchObject({ balance: START + 7000, table: null });
  // Not even when the next table is on its way.
  first.wallet.buyIn(50_000);
  first.wallet.save(inHand('h', 100_000));
  expect(first.wallet.state.get()).toMatchObject({ balance: START - 43_000, moving: 50_000, table: null });
});

it('a table that is closed on one page is closed on all of them, and what goes on at it elsewhere is void', () => {
  for (const isRunning of [false, true]) {
    for (const isLate of [false, true]) {
      const browser = new Browser();
      const [one, two] = browser.pages;
      const told: (number | null)[] = [];
      two.wallet.closedElsewhere.subscribe(() => told.push(two.wallet.closedElsewhere.get()));
      sitDown(one, 1, 100_000);
      two.wallet.load();
      if (isRunning) two.wallet.save(inHand('h', 100_000));
      one.wallet.cashOut(100_000);
      one.wallet.close();
      // Late means that the page only hears of it when it wants to store something itself.
      if (!isLate) two.hear(Infinity);
      two.wallet.save(between(104_000));
      expect(two.wallet.cashOut(104_000)).toBe(false);
      two.wallet.close();
      two.hear(Infinity);
      expect(told).toEqual([1]);
      expect(two.wallet.isOutdated.get()).toBe(false);
      for (const { wallet } of [one, two, new Page(browser)]) expect(wallet.state.get()).toMatchObject({ balance: START, moving: 0, table: null });
      sitDown(two, 2, 100_000, 107_000);
      expect(new Page(browser).wallet.state.get()).toMatchObject({ balance: START - 100_000, table: between(107_000, 2) });
      expect(told).toEqual([1]);
    }
  }
});

it('tells a page when everything was replaced on another one', () => {
  const browser = new Browser();
  const [one, two] = browser.pages;
  sitDown(two, 1, 100_000);
  one.wallet.restore({ ...NEW_WALLET, balance: 700_000 }, []);
  // Its table belongs to a past that is gone.
  two.wallet.save(between(150_000));
  expect(two.wallet.cashOut(150_000)).toBe(false);
  expect(two.wallet.isOutdated.get()).toBe(true);
  expect(two.wallet.closedElsewhere.get()).toBeNull();
  for (const { wallet } of [one, two, new Page(browser)]) expect(worth(wallet.state.get())).toBe(700_000);
  expect(new Page(browser).wallet.isOutdated.get()).toBe(false);
});

it('cuts off a table that has won more in such a hand than the bank can pay', () => {
  const { first, second, everywhere } = playedTwice(START);
  second.wallet.save(between(30_000));
  first.wallet.save(between(2 * START));
  expect(first.wallet.cashOut(2 * START)).toBe(false);
  expect(everywhere()).toEqual(Array(4).fill(30_000));
  // A table that is resumed here counts again.
  first.wallet.load();
  first.wallet.save(between(35_000));
  expect(everywhere()).toEqual(Array(4).fill(35_000));
});

it('plays on after such a hand when the bank can just pay for the table', () => {
  const { first, second, everywhere } = playedTwice(START);
  second.wallet.save(between(30_000));
  for (const stack of [30_000, 33_000]) first.wallet.save(between(stack));
  expect(everywhere()).toEqual(Array(4).fill(33_000));
});

it('tells the page once that a hand was resumed', () => {
  const { browser } = playedTwice();
  const { wallet } = new Page(browser);
  let calls = 0;
  wallet.state.subscribe(() => calls++);
  wallet.load();
  wallet.load();
  expect(calls).toBe(1);
});

it('a page that has left its table, or replaced everything, shows the one of another page', () => {
  const inHand = sampleSession({ startedAt: 1, script: sampleScript('h', [100_000, 100_000, 100_000]) });
  const ways: readonly ((page: Page) => void)[] = [
    ({ wallet }) => {
      wallet.cashOut(100_000);
      wallet.close();
    },
    ({ wallet }) => {
      wallet.save(inHand);
      wallet.close();
      wallet.cashOut(100_000);
    },
    ({ wallet }) => wallet.restore(NEW_WALLET, []),
    // The table in a backup is not played here either, until somebody goes on with it.
    ({ wallet }) => wallet.restore({ ...NEW_WALLET, balance: 900_000, table: sampleSession({ startedAt: 3 }) }, []),
  ];
  for (const leave of ways) {
    const [one, two] = new Browser().pages;
    sitDown(one, 1, 100_000);
    leave(one);
    sitDown(two, 2, 200_000);
    one.hear(Infinity);
    expect(one.wallet.state.get()).toMatchObject({ balance: START - 200_000, table: { startedAt: 2 } });
  }
});

it('a second tap on "Leave" says nothing about the hand of another page', () => {
  for (const isClosedFirst of [false, true]) {
    for (const chips of [0, 30_000, 130_000]) {
      const browser = new Browser();
      const [one, two] = browser.pages;
      const leave = () => {
        if (isClosedFirst) one.wallet.close();
        one.wallet.cashOut(chips);
        one.wallet.close();
      };
      sitDown(one, 1, 100_000, chips);
      leave();
      sitDown(two, 2, 50_000);
      two.wallet.save(sampleSession({ startedAt: 2, script: sampleScript('h', [50_000, 100_000, 100_000]) }));
      leave();
      // Something that was still under way for the table that was left.
      one.wallet.save(sampleSession({ startedAt: 1, stacks: [chips, 1, 1] }));
      expect(one.wallet.state.get().table?.startedAt).not.toBe(1);
      two.wallet.save(sampleSession({ startedAt: 2, stacks: [57_000, 1, 1] }));
      one.hear(Infinity);
      for (const { wallet } of [one, two, new Page(browser)]) expect(worth(wallet.state.get())).toBe(START - 100_000 + chips + 7000);
    }
  }
});

it('stores nothing that the next visit could not read, also when the money was lost elsewhere in between', () => {
  const browser = new Browser();
  const [one, two] = browser.pages;
  sitDown(one, 1, 100_000);
  one.wallet.cashOut(100_000);
  sitDown(two, 2, START - 50_000, 0);
  two.wallet.close();
  expect(one.wallet.buyIn(10_000)).toBe(true);
  expect(new Page(browser).wallet.state.get()).toMatchObject({ balance: 50_000, table: null });
});

it('closing once more while a hand waits for its cash-out leaves the table of another page where it is', () => {
  const browser = new Browser();
  const [one, two] = browser.pages;
  sitDown(one, 1, 100_000);
  one.wallet.save(sampleSession({ startedAt: 1, script: sampleScript('h', [100_000, 100_000, 100_000]) }));
  one.wallet.close();
  sitDown(two, 2, 200_000);
  one.wallet.close();
  expect(new Page(browser).wallet.state.get()).toMatchObject({ balance: START - 200_000, table: { startedAt: 2 } });
});

it('a hand that waits for its cash-out still counts when another page stores something in between', () => {
  const [one, two] = new Browser().pages;
  sitDown(one, 1, 100_000);
  one.wallet.save(sampleSession({ startedAt: 1, script: sampleScript('h', [100_000, 100_000, 100_000]) }));
  one.wallet.close();
  expect(one.wallet.load()).toBeNull();
  sitDown(two, 2, 200_000, 207_000);
  expect(one.wallet.cashOut(120_000)).toBe(true);
  two.hear(Infinity);
  for (const { wallet } of [one, two]) expect(worth(wallet.state.get())).toBe(START + 27_000);
});

it('what a cash-out said about a hand still counts when another page stores something before the table is closed', () => {
  const [one, two] = new Browser().pages;
  sitDown(one, 1, 100_000);
  one.wallet.save(inHand('h', 100_000));
  one.wallet.cashOut(120_000);
  sitDown(two, 2, 200_000, 207_000);
  one.hear(Infinity);
  one.wallet.close();
  two.hear(Infinity);
  for (const { wallet } of [one, two]) expect(worth(wallet.state.get())).toBe(START + 27_000);
});

it('a table is open on the page that saves it, also when it neither bought in nor loaded it', () => {
  const [one, two] = new Browser().pages;
  one.wallet.save(sampleSession({ startedAt: 1, stacks: [100_000, 1, 1] }));
  sitDown(two, 2, 200_000);
  one.hear(Infinity);
  expect(one.wallet.state.get()).toMatchObject({ balance: 900_000, table: { startedAt: 1 } });
});

it('a table that was cashed out but not closed goes on where somebody plays it', () => {
  const browser = new Browser();
  sitDown(browser.pages[0], 1, 100_000);
  // Nobody plays it here.
  const lobby = new Page(browser);
  browser.pages.push(lobby);
  expect(lobby.wallet.cashOut(100_000)).toBe(true);
  browser.pages[0].wallet.save(sampleSession({ startedAt: 1, stacks: [110_000, 1, 1] }));
  lobby.hear(Infinity);
  expect(lobby.wallet.state.get()).toMatchObject({ balance: 900_000, moving: 0, table: { stacks: [110_000, 1, 1] } });
});

it('tops up once, whichever page asks', () => {
  const [one, two] = new Browser().pages;
  sitDown(one, 1, START, 100_000);
  one.wallet.cashOut(100_000);
  one.wallet.close();
  two.hear(Infinity);
  expect(two.wallet.reload()).toBe(true);
  sitDown(two, 2, 200_000, 250_000);
  expect(one.wallet.reload()).toBe(false);
  expect(one.wallet.state.get()).toMatchObject({ reloads: 1, reloaded: 900_000 });
  expect(worth(one.wallet.state.get())).toBe(START + 50_000);
});

it('the graph has the hands of all pages, and nobody is told twice', () => {
  const browser = new Browser();
  const [one, two] = browser.pages;
  const play = ({ wallet }: Page, startedAt: number, stack: number) => wallet.save(sampleSession({ startedAt, stacks: [stack, 1, 1] }));
  for (const [i, { wallet }] of [one, two].entries()) wallet.buyIn(100_000 * (i + 1));
  play(one, 1, 100_000);
  play(two, 2, 200_000);
  play(one, 1, 107_000);
  two.hear(Infinity);
  play(two, 2, 190_000);
  one.hear(Infinity);
  for (const { wallet } of [one, two]) expect(wallet.points.get().map((point) => point.worth - START)).toEqual([0, 7000, -3000]);
  let calls = 0;
  one.wallet.state.subscribe(() => calls++);
  play(two, 2, 195_000);
  one.hear(Infinity);
  const heard = calls;
  one.wallet.load();
  one.wallet.load();
  expect([heard, calls]).toEqual([1, 1]);
  // The money is the same, so only the graph tells the others that a backup was read in.
  two.wallet.restore(two.wallet.state.get(), [{ time: 0, worth: START - 2000, n: 0 }]);
  one.hear(Infinity);
  expect(one.wallet.points.get()).toEqual(two.wallet.points.get());
  // It may just as well end with what the player has now, and then there is nothing to add.
  const series = [{ time: 0, worth: worth(two.wallet.state.get()), n: 0 }];
  two.wallet.restore(two.wallet.state.get(), series);
  expect(new Page(browser).wallet.points.get()).toEqual(series);
});
