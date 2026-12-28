/**
 * All the play money, in one record and one storage entry, so that a crash can
 * never catch the bank and the table in disagreement.
 *
 *   worth = balance + moving + stake(table)
 *
 *   balance  money in the bank, never negative
 *   stake    the player's chips on the table as last saved: the stack between
 *            hands, or the stack a running hand started with, because its result
 *            is not known yet
 *   moving   chips on their way. Positive: taken out of the bank and not yet part
 *            of a saved table. Negative: already back in the bank while the saved
 *            table still shows them.
 *
 * The invariant: buying in, cashing out, saving during a hand, moving on to
 * another table and closing the browser at any moment all leave `worth`
 * unchanged, to the cent and in any order. It changes only by the result of a
 * finished hand, when the table is saved or closed after it, and by a free
 * top-up. Loading puts `moving` back where it came from, so a page that is closed
 * or crashes comes back with the `worth` of its last completed call. What became of
 * a running hand is only believed from the page that plays it.
 *
 * When the whole browser is killed, only what it had already written to the disk
 * comes back: just as consistent, but older. Measured: WebKit is about half a
 * second behind, Chromium up to a minute. The hand history does not lag, so it can
 * then be a few hands ahead of the money.
 *
 * Several pages of the app can be open at once. Each of them first takes in what
 * the others have stored and then adds only what happened at its own table, so
 * every result counts once. The same goes for a hand that is played on two pages,
 * because it was resumed while the first one was still open: it counts on the page
 * that finishes it first. Browsers offer no lock for this kind of storage: when two
 * pages write within the same few milliseconds, the later one replaces what the
 * other wrote, and a result can be lost. The table that was saved last is the one
 * that can be resumed; the chips of the others are in the bank.
 *
 * A table that is closed on one page is closed on all of them, and a hand that was
 * running at it elsewhere is void. The same goes for every table when a backup
 * replaces everything. `closedElsewhere` and `isOutdated` tell a page about it.
 *
 * `bankroll.ts`, `session.ts` and `otherTabs.ts` are the doors to this file.
 */
import { HERO } from '@/poker/rules';
import type { Cents } from '@/poker/types';
import { createStore, type Readable } from './createStore';
import { createSlot, type TextArea } from './storage';
import type { Bankroll, SavedSession } from './types';
import { isCount, isInteger, isRecord, isTime, readSession } from './validate';
import { addPoint, decodePoints, encodePoints, type WorthPoint } from './worth';

/** $10,000.00 */
export const START: Cents = 1_000_000;
/** A free top-up is offered below a quarter of the starting money. */
export const RELOAD_BELOW: Cents = START / 4;

export interface Wallet extends Bankroll {
  readonly table: SavedSession | null;
  readonly moving: Cents;
  /** The hand this page is in the middle of, or was when it closed the table. */
  readonly running: string | null;
  /** What the cash-out said this hand has won or lost, or null as long as only that can tell. It counts once the table is closed. */
  readonly result: Cents | null;
  /** Hands that were resumed, so that they can be on two pages, and whether one of these has finished them: only the first one counts. */
  readonly resumed: Readonly<Record<string, boolean>>;
  /** `startedAt` of the tables that were closed. Another page may still have one of them. */
  readonly left: readonly number[];
  /** How often everything was replaced on this device. A page from before that shows what is no longer there. */
  readonly era: number;
}

export const NEW_WALLET: Wallet = {
  balance: START,
  reloads: 0,
  reloaded: 0,
  table: null,
  moving: 0,
  running: null,
  result: null,
  resumed: {},
  left: [],
  era: 0,
};

/** The player's chips on a saved table. */
export function stake(table: SavedSession | null): Cents {
  if (!table) return 0;
  return table.script ? table.script.config.seats[HERO].stack : table.stacks[HERO];
}

export const worth = ({ balance, moving, table }: Wallet): Cents => balance + moving + stake(table);

/** The player's chips outside the bank. Never negative. */
const inPlay = ({ table, moving, result }: Wallet): Cents => stake(table) + moving + (result ?? 0);

/** The hand that is running on a table. Two pages that go on with the same table deal different hands with the same id, so the board is part of it. */
function handOf(table: SavedSession | null): string | null {
  if (!table?.script) return null;
  const { id, runout } = table.script.config;
  return `${id} ${runout.join()}`;
}

/** In the middle of a hand only the table knows what the chips have become. */
const isUnknown = ({ running, result }: Wallet): boolean => running !== null && result === null;

/* ---- what can happen to the money ---- */

/** Everything that was on its way is back where it came from. */
const settle = (w: Wallet): Wallet => ({ ...w, balance: w.balance + w.moving, moving: 0, result: null });

/** Null when the bank cannot pay. */
function withdraw(w: Wallet, amount: Cents): Wallet | null {
  // Without a table, chips that were still on their way go back first.
  const from: Wallet = w.table ? w : { ...settle(w), running: null };
  return amount > from.balance ? null : { ...from, balance: from.balance - amount, moving: from.moving + amount };
}

/** Chips for a table that is not there yet. The stored one is not played here, so if need be its chips help to pay. */
const withdrawForNext = (stored: Wallet, amount: Cents): Wallet | null => withdraw(stored, amount) ?? withdraw(closeTable(stored), amount);

/** Null when there are not that many chips. In the middle of a hand the first cash-out is believed. */
function deposit(w: Wallet, amount: Cents): Wallet | null {
  const chips = inPlay(w);
  if (!isUnknown(w) && amount > chips) return null;
  const result = isUnknown(w) ? amount - chips : w.result;
  const paid: Wallet = { ...w, balance: w.balance + amount, moving: w.moving - amount, result };
  return w.table ? paid : closeTable(paid);
}

/** Every other page that may still have this hand is told that it is over. */
const finish = (w: Wallet, hand: string | null): Wallet => (hand !== null && hand in w.resumed ? { ...w, resumed: { ...w.resumed, [hand]: true } } : w);

function saveTable(w: Wallet, table: SavedSession): Wallet {
  const hand = handOf(table);
  if (w.table?.startedAt === table.startedAt) {
    // All chips moved since the last save are part of the new stacks.
    const saved: Wallet = { ...w, table, moving: 0, running: hand, result: null };
    return hand === handOf(w.table) ? saved : finish(saved, handOf(w.table));
  }
  // Another table costs what is on it, and whatever was left on the one before goes back to the bank.
  const free = settle(closeTable(w));
  if (free.balance < stake(table)) throw new RangeError('The bankroll cannot pay for the chips on this table.');
  return { ...free, balance: free.balance - stake(table), table, running: hand };
}

function closeTable(w: Wallet): Wallet {
  // After a hand that was cut short the cash-out may still follow, and only it knows the result.
  if (isUnknown(w)) return { ...w, table: null, moving: inPlay(w) };
  return finish({ ...w, table: null, balance: w.balance + inPlay(w), moving: 0, running: null, result: null }, w.running);
}

/** The money another page stored, with the table that is open here in place of the one there. Null when that money cannot pay for it. */
function carryOver(stored: Wallet, { table, moving, running, result }: Wallet): Wallet | null {
  const balance = worth(stored) - moving - stake(table);
  // Not even if the chips that were taken off go back to the table, as they do on the next visit.
  return Math.min(balance, balance + moving) < 0 ? null : { ...stored, balance, table, moving, running, result };
}

/** Another page has finished the hand, and it counts there. As long as it goes on here the table is as good as empty: the bank has all the chips. */
const loseHand = ({ table, ...w }: Wallet): Wallet => ({
  ...w,
  table: table && { ...table, script: null, stacks: [0, ...table.stacks.slice(1)] },
  moving: 0,
  running: null,
  result: null,
});

function topUp(w: Wallet): Wallet {
  const missing = START - worth(w);
  return { ...w, balance: w.balance + missing, reloads: w.reloads + 1, reloaded: w.reloaded + missing };
}

/* ---- storage format ---- */

/** Resumed hands that are remembered. By the time one is forgotten, no other page is still in the middle of it. */
const RESUMED_KEPT = 50;
/** The same for the tables that were closed. */
const LEFT_KEPT = 20;

/** The money itself. The rest is only of use to the other pages on this device. */
export const encodeMoney = ({ balance, reloads, reloaded, moving, table }: Wallet) => ({
  balance,
  reloads,
  reloaded,
  moving,
  // Kept next to the table, so that its chips survive even if a later version cannot read the table.
  stake: stake(table),
  table,
});

const encodeWallet = (w: Wallet) => ({
  ...encodeMoney(w),
  resumed: Object.fromEntries(Object.entries(w.resumed).slice(-RESUMED_KEPT)),
  left: w.left.slice(-LEFT_KEPT),
  era: w.era,
});

const decodeResumed = (data: unknown): Wallet['resumed'] =>
  isRecord(data) ? Object.fromEntries(Object.entries(data).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean')) : {};

/** Beyond this the cents would no longer be exact, and what is stored could not be read again. */
const isCountable = (w: Wallet): boolean => isCount(w.balance) && isCount(worth(w));

export function decodeWallet(data: unknown): Wallet | null {
  if (!isRecord(data)) return null;
  const { balance, reloads, reloaded, moving, stake: chips } = data;
  if (!isCount(balance) || !isCount(reloads) || !isCount(reloaded) || !isInteger(moving) || !isCount(chips)) return null;
  const table = readSession(data.table);
  const wallet: Wallet = {
    balance: balance + moving + (table ? 0 : chips),
    reloads,
    reloaded,
    table,
    moving: 0,
    running: null,
    result: null,
    resumed: decodeResumed(data.resumed),
    left: Array.isArray(data.left) ? data.left.filter(isTime) : [],
    era: isCount(data.era) ? data.era : 0,
  };
  return isCountable(wallet) ? wallet : null;
}

/* ---- the wallet of one page ---- */

function checked(amount: Cents): Cents {
  if (!isCount(amount)) throw new RangeError(`${amount} is not an amount of money: whole cents from 0 up are.`);
  return amount;
}

export function createWallet(text: TextArea, now: () => number = Date.now) {
  const slot = createSlot(text, { key: 'wallet', version: 1, parse: decodeWallet, encode: encodeWallet });
  const graph = createSlot(text, { key: 'worth', version: 1, parse: decodePoints, encode: encodePoints });
  /** What is stored, as far as this page knows. Anything else comes from another page. */
  let known = slot.read();
  const state = createStore<Wallet>(known ?? NEW_WALLET);
  const points = createStore<readonly WorthPoint[]>(graph.read() ?? []);
  /** The table in `state` is played on this page, or a hand of it still waits for its cash-out. Otherwise it is only the one that could be resumed. */
  let mine = false;
  /** The table on screen no longer reaches the money: it was closed on another page, its chips were lost there, or everything was replaced. */
  let cutOff = false;
  const closedElsewhere = createStore<number | null>(null);
  const isOutdated = createStore(false);
  /** The last hand that another page finished first. It may still go on here, but what comes of it does not count. */
  let lost: string | null = null;

  /** From now on this page only shows what is stored. */
  const cut = (stored: Wallet) => {
    const { table, era } = state.get();
    const wasOpen = mine;
    cutOff = true;
    mine = false;
    state.set(stored);
    if (stored.era !== era) isOutdated.set(true);
    else if (wasOpen && table) closedElsewhere.set(table.startedAt);
  };

  const track = () => {
    const wallet = state.get();
    const next = addPoint(points.get(), { worth: worth(wallet) - wallet.reloaded, time: now() });
    if (next === points.get()) return;
    graph.write(next);
    points.set(next);
  };

  /** Takes in what other pages have stored since. */
  const follow = () => {
    const series = graph.read();
    if (series) points.set(series);
    const stored = slot.read();
    if (!stored || stored === known) return;
    known = stored;
    let here = state.get();
    if (stored.era !== here.era || (mine && here.table && stored.left.includes(here.table.startedAt))) return cut(stored);
    if (mine && here.running !== null && stored.resumed[here.running]) {
      lost = here.running;
      here = loseHand(here);
      mine = here.table !== null;
    }
    // Without a table of its own, a page can still have bought chips for one.
    const own = mine ? carryOver(stored, here) : withdrawForNext(stored, Math.max(0, here.moving));
    if (own) state.set(own);
    else cut(stored);
  };

  const store = (wallet: Wallet) => {
    if (!isCountable(wallet)) throw new RangeError('That is more money than can be counted to the cent.');
    slot.write(wallet);
    known = wallet;
    state.set(wallet);
    mine &&= wallet.table !== null || wallet.running !== null;
    track();
  };

  track();
  slot.watch(follow);
  graph.watch(follow);

  return {
    state: { get: state.get, subscribe: state.subscribe } as Readable<Wallet>,
    points: { get: points.get, subscribe: points.subscribe } as Readable<readonly WorthPoint[]>,
    /** `startedAt` of the last table that was open on this page until another one closed it, or lost its chips. */
    closedElsewhere: { get: closedElsewhere.get, subscribe: closedElsewhere.subscribe } as Readable<number | null>,
    /** Another page has replaced everything. This one has to be loaded again: its hands and its bots are from before. */
    isOutdated: { get: isOutdated.get, subscribe: isOutdated.subscribe } as Readable<boolean>,

    buyIn(amount: Cents): boolean {
      checked(amount);
      follow();
      const wallet = state.get();
      // Chips this page has taken off a table it does not play go back there first. This is no rebuy at that table, and the two would cancel each other out.
      const next = !mine && wallet.moving < 0 ? withdrawForNext(settle(wallet), amount) : withdraw(wallet, amount);
      if (!next) return false;
      store(next);
      cutOff = false;
      return true;
    },

    cashOut(amount: Cents): boolean {
      checked(amount);
      follow();
      const next = cutOff ? null : deposit(state.get(), amount);
      if (!next) return false;
      store(next);
      return true;
    },

    save(table: SavedSession): void {
      if (!readSession(table)) throw new TypeError('Not saved, because this table could not be continued: every seat needs a stack, every opponent a bot, and the rules must accept the hand.');
      follow();
      // A save that comes too late must not open a table again.
      if (cutOff || state.get().left.includes(table.startedAt) || (lost !== null && handOf(table) === lost)) return;
      // After a lost hand the bank pays for the chips on the table, as if it was a new one, so nothing changes.
      const before = lost === null ? state.get() : closeTable(state.get());
      if (lost !== null && before.balance < stake(table)) return cut(known ?? before);
      store(saveTable(before, table));
      mine = true;
      lost = null;
    },

    /** For the page that continues the table. To show it, read `state`. */
    load(): SavedSession | null {
      follow();
      const { table, moving, running, resumed } = state.get();
      if (!table) return null;
      const hand = handOf(table);
      // It comes back with all its chips, so what was on its way goes back too, as on a new visit.
      const back: Wallet = { ...settle(state.get()), running: hand };
      if (hand !== null && !(hand in resumed)) store({ ...back, resumed: { ...resumed, [hand]: false } });
      else if (moving !== 0 || running !== hand) state.set(back);
      mine = true;
      cutOff = false;
      lost = null;
      return table;
    },

    /** Only for the table that is open on this page. One that is only stored may be in the middle of a hand on another page. */
    close(): void {
      follow();
      const wallet = state.get();
      if (cutOff) return;
      if (mine && wallet.table) store({ ...closeTable(wallet), left: [...wallet.left, wallet.table.startedAt] });
      // There can still be chips of a buy-in that never got a table. Those of a hand go on waiting for its cash-out:
      // storing them again would only write over the table another page may have saved in the meantime.
      else if (wallet.running === null && wallet.moving !== 0) store(settle(wallet));
    },

    reload(): boolean {
      follow();
      if (worth(state.get()) >= RELOAD_BELOW) return false;
      store(topUp(state.get()));
      return true;
    },

    /** Replaces everything, for backups and "start over". A table that is still on screen is void: only a new or a loaded one counts. */
    restore(wallet: Wallet, series: readonly WorthPoint[]): void {
      cutOff = true;
      mine = false;
      graph.write(series);
      points.set(series);
      store({ ...wallet, resumed: {}, left: [], era: state.get().era + 1 });
    },
  };
}
