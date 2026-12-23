import * as fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTextArea } from './storage';
import { FakeStorage, playOn, sampleScript, sampleSession } from './testing';
import type { SavedSession } from './types';
import { createWallet, NEW_WALLET, RELOAD_BELOW, stake, START, worth } from './wallet';

const KEY = 'poker-trainer.wallet';
const open = (storage: Storage) => createWallet(createTextArea(() => storage));
type Wallet = ReturnType<typeof open>;

/** Worth as anyone could add it up from the stored text, without using the code under test. */
function audit(storage: FakeStorage): number {
  const text = storage.items.get(KEY);
  if (!text) return START;
  const { data } = JSON.parse(text);
  const chips = data.table === null ? 0 : data.table.script ? data.table.script.config.seats[0].stack : data.table.stacks[0];
  return data.balance + data.moving + chips;
}

const withStack = (session: SavedSession, stack: number, changes: Partial<SavedSession> = {}): SavedSession => ({
  ...session,
  stacks: [stack, ...session.stacks.slice(1)],
  script: null,
  ...changes,
});

const inHand = (session: SavedSession, id = 'h'): SavedSession => ({ ...session, script: sampleScript(id, session.stacks) });

/** A table is known by the moment it was opened. */
const tableNo = (n: number, stack = 100_000): SavedSession => withStack(sampleSession({ startedAt: n, boughtIn: stack }), stack);

/** A wallet with nothing on the table, after these tables were closed. */
const without = (balance: number, ...tables: readonly SavedSession[]) => ({ ...NEW_WALLET, balance, left: tables.map(({ startedAt }) => startedAt) });

describe('wallet', () => {
  let storage: FakeStorage;
  beforeEach(() => {
    storage = new FakeStorage();
  });

  it('starts with $10,000 and nothing on the table', () => {
    const wallet = open(storage);
    expect(wallet.state.get()).toEqual(NEW_WALLET);
    expect(wallet.points.get()).toMatchObject([{ worth: 1_000_000 }]);
    expect(wallet.load()).toBeNull();
  });

  it('plays an ordinary visit', () => {
    const wallet = open(storage);
    expect(wallet.buyIn(100_000)).toBe(true);
    expect(wallet.state.get().balance).toBe(900_000);
    const table = sampleSession();
    wallet.save(table);
    wallet.save(inHand(table));
    wallet.save(withStack(table, 143_000, { hands: 1 }));
    expect(worth(wallet.state.get())).toBe(START + 43_000);
    expect(wallet.cashOut(143_000)).toBe(true);
    wallet.close();
    expect(open(storage).state.get()).toEqual(without(START + 43_000, table));
    expect(wallet.points.get().map((p) => p.worth)).toEqual([START, START + 43_000]);
  });

  it('gives the chips back when the page dies between buying in and the first save', () => {
    open(storage).buyIn(100_000);
    const next = open(storage);
    expect(next.state.get().balance).toBe(START);
    expect(next.load()).toBeNull();
  });

  it('keeps the table when the page dies between cashing out and closing it', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    wallet.cashOut(100_000);
    const next = open(storage);
    expect(next.state.get().balance).toBe(900_000);
    expect(next.load()).toEqual(sampleSession());
  });

  it('returns the chips at once when the table is given up before it was saved', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.close();
    expect(wallet.state.get()).toEqual(NEW_WALLET);
    wallet.save(tableNo(1));
    expect(wallet.state.get()).toMatchObject({ balance: 900_000, table: tableNo(1) });
  });

  it('waits for the cash-out of a hand, however often the table is closed', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(inHand(tableNo(1)));
    wallet.close();
    wallet.close();
    expect(worth(wallet.state.get())).toBe(START);
    expect(wallet.cashOut(20_000)).toBe(true);
    wallet.close();
    expect(wallet.state.get()).toEqual(without(START - 80_000, tableNo(1)));
  });

  it('returns the chips when the table was closed and the page dies before they are cashed out', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    wallet.close();
    expect(open(storage).state.get()).toEqual(without(START, sampleSession()));
  });

  it('takes the cash-out as the result when the last hand was never saved', () => {
    for (const order of ['cash first', 'close first']) {
      storage = new FakeStorage();
      const wallet = open(storage);
      wallet.buyIn(100_000);
      wallet.save(inHand(sampleSession()));
      if (order === 'close first') wallet.close();
      wallet.cashOut(30_000);
      if (order === 'cash first') wallet.close();
      expect(worth(wallet.state.get())).toBe(START - 70_000);
      expect(open(storage).state.get().balance).toBe(START - 70_000);
    }
  });

  it('values a running hand at the stack it started with, whatever the list of stacks says', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save({ ...sampleSession({ stacks: [12_345, 100_000, 100_000] }), script: sampleScript('h', [100_000, 100_000, 100_000]) });
    expect(wallet.state.get().balance).toBe(900_000);
    expect(worth(wallet.state.get())).toBe(START);
    expect(open(storage).state.get().balance).toBe(900_000);
  });

  it('counts a loss of the whole stack, also with an empty cash-out', () => {
    for (const cashFirst of [true, false]) {
      storage = new FakeStorage();
      const wallet = open(storage);
      wallet.buyIn(100_000);
      wallet.save(inHand(sampleSession()));
      if (cashFirst) wallet.cashOut(0);
      wallet.close();
      if (!cashFirst) wallet.cashOut(0);
      expect(open(storage).state.get().balance).toBe(900_000);
    }
  });

  it('cannot buy in for more than the bank holds', () => {
    const wallet = open(storage);
    expect(wallet.buyIn(START + 1)).toBe(false);
    expect(wallet.state.get()).toEqual(NEW_WALLET);
    expect(wallet.buyIn(START)).toBe(true);
    expect(wallet.state.get().balance).toBe(0);
  });

  it('refuses amounts that are not whole cents', () => {
    const wallet = open(storage);
    for (const amount of [-1, 0.5, NaN, Infinity, '5' as unknown as number]) {
      expect(() => wallet.buyIn(amount)).toThrow(RangeError);
      expect(() => wallet.cashOut(amount)).toThrow(RangeError);
    }
    expect(wallet.state.get()).toEqual(NEW_WALLET);
  });

  it('does not pay out without a table, so a second tap on "Leave" is harmless', () => {
    const wallet = open(storage);
    expect(wallet.cashOut(5000)).toBe(false);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    wallet.cashOut(100_000);
    wallet.close();
    expect(wallet.cashOut(100_000)).toBe(false);
    wallet.close();
    expect(wallet.state.get()).toEqual(without(START, sampleSession()));
  });

  it('does not take a cash-out for the result of a saved hand that this page does not play', () => {
    /** A hand is left from the last visit, and another table did not open after all. */
    const visit = () => {
      storage = new FakeStorage();
      const before = open(storage);
      before.buyIn(100_000);
      before.save(inHand(sampleSession()));
      const wallet = open(storage);
      wallet.buyIn(50_000);
      expect(wallet.cashOut(50_000)).toBe(true);
      expect(wallet.cashOut(250_000)).toBe(false);
      return wallet;
    };
    const resumed = visit();
    expect(resumed.load()).toEqual(inHand(sampleSession()));
    expect(resumed.cashOut(120_000)).toBe(true);
    resumed.close();
    expect(resumed.state.get().balance).toBe(START + 20_000);

    // Another page may be in the middle of it, so it is not for this one to close it.
    const lobby = visit();
    lobby.close();
    expect(lobby.state.get()).toMatchObject({ balance: 900_000, moving: 0, table: inHand(sampleSession()), left: [] });
  });

  it('a table that is resumed has all its chips, so the bank has none of them', () => {
    const LED_TO_NOTHING: readonly ((wallet: Wallet) => void)[] = [
      (wallet) => wallet.cashOut(100_000),
      (wallet) => wallet.cashOut(0),
      (wallet) => wallet.buyIn(50_000),
    ];
    const NEXT: readonly ((wallet: Wallet, table: SavedSession) => void)[] = [
      (wallet, table) => wallet.save(table),
      (wallet) => wallet.save(tableNo(2, 30_000)),
      (wallet) => wallet.close(),
    ];
    for (const table of [sampleSession(), inHand(sampleSession())]) {
      for (const meanwhile of LED_TO_NOTHING) {
        for (const next of NEXT) {
          const wallet = open(new FakeStorage());
          wallet.buyIn(100_000);
          wallet.save(table);
          meanwhile(wallet);
          expect(wallet.load()).toBe(table);
          expect(wallet.state.get()).toMatchObject({ balance: 900_000, moving: 0, table });
          next(wallet, table);
          expect(worth(wallet.state.get())).toBe(START);
        }
      }
    }
  });

  it('a resumed hand still has its result to come, whatever was cashed out before', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(inHand(sampleSession()));
    wallet.cashOut(170_000);
    wallet.load();
    expect(wallet.cashOut(130_000)).toBe(true);
    wallet.close();
    expect(wallet.state.get()).toEqual({ ...without(START + 30_000, sampleSession()), resumed: expect.any(Object) });
  });

  it('asking for a table does not disturb a hand that waits for its cash-out', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(inHand(sampleSession()));
    wallet.close();
    expect(wallet.load()).toBeNull();
    expect(wallet.cashOut(130_000)).toBe(true);
    expect(wallet.state.get()).toEqual(without(START + 30_000, sampleSession()));
  });

  it('pays out what is on the table and not a cent more, however often it is asked', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(tableNo(1));
    expect(wallet.cashOut(100_001)).toBe(false);
    expect(wallet.cashOut(40_000)).toBe(true);
    expect(wallet.cashOut(60_001)).toBe(false);
    expect(wallet.cashOut(60_000)).toBe(true);
    // The second tap on "Leave", before the table is closed.
    expect(wallet.cashOut(60_000)).toBe(false);
    wallet.close();
    expect(wallet.state.get()).toEqual(without(START, tableNo(1)));

    // After a hand that was not saved the first answer counts, once.
    wallet.buyIn(100_000);
    wallet.save(inHand(tableNo(2)));
    expect(wallet.cashOut(150_000)).toBe(true);
    expect(wallet.cashOut(150_000)).toBe(false);
    wallet.close();
    expect(wallet.cashOut(150_000)).toBe(false);
    expect(wallet.state.get()).toEqual(without(START + 50_000, tableNo(1), tableNo(2)));
  });

  it('returns the chips of a table when another one is opened in its place', () => {
    const chips = (wallet: ReturnType<typeof open>) => ({ balance: wallet.state.get().balance, table: wallet.state.get().table?.startedAt });
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(tableNo(1));
    // On the same visit, without leaving the first one.
    wallet.buyIn(200_000);
    wallet.save(tableNo(2, 200_000));
    expect(chips(wallet)).toEqual({ balance: 800_000, table: 2 });
    // On the next visit, without resuming the second one.
    const next = open(storage);
    next.buyIn(50_000);
    next.save(tableNo(3, 50_000));
    expect(chips(next)).toEqual({ balance: 950_000, table: 3 });
    // In the middle of a hand: it counts as not played.
    next.save(inHand(tableNo(3, 50_000)));
    next.buyIn(100_000);
    next.save(tableNo(4));
    expect(chips(next)).toEqual({ balance: 900_000, table: 4 });
    expect(chips(open(storage))).toEqual({ balance: 900_000, table: 4 });
  });

  it('a save that comes too late does not bring a closed table back', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(tableNo(1));
    wallet.cashOut(100_000);
    wallet.close();
    wallet.save(tableNo(1));
    expect(wallet.state.get()).toEqual(without(START, tableNo(1)));
    expect(open(storage).load()).toBeNull();
    // Not even while the chips for the next one are on their way.
    wallet.buyIn(100_000);
    wallet.save(tableNo(1));
    expect(wallet.load()).toBeNull();
    wallet.save(tableNo(2));
    expect(wallet.load()).toEqual(tableNo(2));
  });

  it('remembers the last 20 tables that were closed', () => {
    const wallet = open(storage);
    for (let n = 1; n <= 23; n++) {
      wallet.buyIn(100_000);
      wallet.save(tableNo(n));
      wallet.close();
    }
    expect(open(storage).state.get()).toEqual(without(START, ...Array.from({ length: 20 }, (_, i) => tableNo(i + 4))));
  });

  it('chips that wait for the cash-out of a hand go back with the next buy-in, and help to pay for it', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(inHand(tableNo(1)));
    wallet.close();
    expect(wallet.buyIn(950_000)).toBe(true);
    // That hand is over now: only what was bought can be cashed out.
    expect(wallet.cashOut(950_001)).toBe(false);
    expect(wallet.cashOut(950_000)).toBe(true);
    expect(wallet.state.get()).toEqual(without(START, tableNo(1)));
  });

  it('refuses more money than can be counted to the cent, and changes nothing', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(inHand(tableNo(1)));
    const before = wallet.state.get();
    const most = Number.MAX_SAFE_INTEGER;
    expect(() => wallet.cashOut(most)).toThrow(RangeError);
    expect(() => wallet.save(tableNo(1, most))).toThrow(RangeError);
    expect(wallet.state.get()).toBe(before);
    expect(worth(open(storage).state.get())).toBe(START);
    // Two amounts that are fine alone, but not together.
    const data = { balance: most, reloads: 0, reloaded: 0, moving: 0, stake: 100_000, table: tableNo(1) };
    storage.items.set(KEY, JSON.stringify({ v: 1, data }));
    expect(open(storage).state.get()).toEqual(NEW_WALLET);
    storage.items.set(KEY, JSON.stringify({ v: 1, data: { ...data, table: null } }));
    expect(open(storage).state.get()).toEqual(NEW_WALLET);
  });

  it('leaves the money of a newer version of the app alone, and plays on in memory', () => {
    const newer = JSON.stringify({ v: 2, data: { accounts: [{ cents: 5_000_000 }] } });
    const curve = JSON.stringify({ v: 2, data: { points: 'packed' } });
    storage.items.set(KEY, newer);
    storage.items.set('poker-trainer.worth', curve);
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(tableNo(1));
    wallet.save(tableNo(1, 130_000));
    wallet.cashOut(130_000);
    wallet.close();
    expect(wallet.state.get().balance).toBe(START + 30_000);
    expect(wallet.points.get()).toHaveLength(2);
    expect([storage.items.get(KEY), storage.items.get('poker-trainer.worth')]).toEqual([newer, curve]);
  });

  it('returns chips of an earlier attempt that never reached a table', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    expect(wallet.state.get().balance).toBe(900_000);
  });

  it('charges the bank for a table nobody bought in for, and refuses when it cannot pay', () => {
    const wallet = open(storage);
    wallet.save(sampleSession());
    expect(wallet.state.get().balance).toBe(900_000);
    const other = open(new FakeStorage());
    expect(() => other.save(withStack(sampleSession(), START + 1))).toThrow(new RangeError('The bankroll cannot pay for the chips on this table.'));
    expect(other.state.get()).toEqual(NEW_WALLET);
  });

  it('refuses a session that could not be resumed, and keeps the last good one', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    expect(() => wallet.save(sampleSession({ stacks: [NaN, 1, 1] }))).toThrow(TypeError);
    expect(() => wallet.save(sampleSession({ bots: [] }))).toThrow(TypeError);
    expect(open(storage).load()).toEqual(sampleSession());
  });

  it('tops up to $10,000 only below the limit, and keeps the gift apart', () => {
    const wallet = open(storage);
    expect(wallet.reload()).toBe(false);
    wallet.buyIn(START);
    wallet.save(withStack(sampleSession(), START));
    wallet.save(withStack(sampleSession(), RELOAD_BELOW));
    expect(wallet.reload()).toBe(false);
    wallet.save(withStack(sampleSession(), 40_000));
    expect(wallet.reload()).toBe(true);
    expect(wallet.state.get()).toMatchObject({ balance: 960_000, reloads: 1, reloaded: 960_000 });
    expect(worth(wallet.state.get())).toBe(START);
    // The graph shows the losses, not the gift.
    expect(wallet.points.get().at(-1)?.worth).toBe(40_000);
    expect(wallet.reload()).toBe(false);
  });

  it('pays back the chips of a stored table it can no longer read', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    const stored = JSON.parse(storage.items.get(KEY)!);
    stored.data.table.stacks = 'from another version';
    storage.items.set(KEY, JSON.stringify(stored));
    const next = open(storage);
    expect(next.load()).toBeNull();
    expect(next.state.get()).toEqual(NEW_WALLET);
  });

  it('remembers which hands were resumed, the last 50 of them', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    const hands = Array.from({ length: 53 }, (_, i) => `h${i}`);
    for (const id of hands) {
      wallet.save(inHand(tableNo(1), id));
      wallet.load();
    }
    const resumed = Object.entries(open(storage).state.get().resumed);
    expect(resumed.map(([hand]) => hand.split(' ')[0])).toEqual(hands.slice(-50));
    // Only the last one is still running.
    expect(resumed.map(([, isOver]) => isOver)).toEqual([...Array(49).fill(true), false]);
  });

  it('reads a wallet that knows nothing about other pages, or nonsense', () => {
    const { resumed: _, left: __, era: ___, ...before } = { ...NEW_WALLET, stake: 0 };
    const read = (changes: object) => {
      storage.items.set(KEY, JSON.stringify({ v: 1, data: { ...before, balance: 5, ...changes } }));
      return open(storage).state.get();
    };
    expect(read({})).toEqual({ ...NEW_WALLET, balance: 5 });
    for (const junk of [null, 'h', -1, 0.5, [null, 'h'], { b: 'no' }]) expect(read({ resumed: junk, left: junk, era: junk })).toMatchObject({ balance: 5, resumed: {}, era: 0 });
    expect(read({ resumed: { a: true, b: 'no', c: false }, left: [1, 'no', 2], era: 3 })).toMatchObject({ resumed: { a: true, c: false }, left: [1, 2], era: 3 });
  });

  it('starts over when the stored wallet is damaged', async () => {
    for (const text of ['', '{', '{"v":1,"data":{}}', '{"v":1,"data":{"balance":-5,"reloads":0,"reloaded":0,"moving":0,"stake":0,"table":null}}']) {
      storage.items.set(KEY, text);
      expect(open(storage).state.get()).toEqual(NEW_WALLET);
    }
    await fc.assert(
      fc.property(fc.jsonValue(), (data) => {
        storage.items.set(KEY, JSON.stringify({ v: 1, data }));
        storage.items.set('poker-trainer.worth', JSON.stringify({ v: 1, data }));
        const { balance } = open(storage).state.get();
        expect(Number.isSafeInteger(balance) && balance >= 0).toBe(true);
      }),
    );
  });

  it('goes on in memory when the storage is full, and a reload finds the last state that fitted', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    storage.capacity = 0;
    wallet.save(withStack(sampleSession(), 150_000));
    wallet.cashOut(150_000);
    wallet.close();
    expect(wallet.state.get().balance).toBe(START + 50_000);
    const next = open(storage);
    expect(worth(next.state.get())).toBe(START);
    expect(next.load()).toEqual(sampleSession());
  });

  it('does not tell anyone when a read finds nothing new', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    const next = open(storage);
    let calls = 0;
    next.state.subscribe(() => calls++);
    next.points.subscribe(() => calls++);
    expect(next.load()).toBe(next.load());
    expect(calls).toBe(0);
  });

  it('cuts off the table that is still open when everything is replaced', () => {
    const wallet = open(storage);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    const imported = { ...NEW_WALLET, balance: 700_000, table: withStack(sampleSession(), 300_000) };
    for (const restored of [NEW_WALLET, imported]) {
      wallet.restore(restored, []);
      wallet.save(withStack(sampleSession(), 500_000));
      for (const amount of [500_000, 100_000]) expect(wallet.cashOut(amount)).toBe(false);
      wallet.close();
      const now = { ...restored, era: expect.any(Number) };
      expect(wallet.state.get()).toEqual(now);
      expect(open(storage).state.get()).toEqual(now);
    }
    expect(wallet.state.get().era).toBe(2);
    expect(wallet.points.get().map((point) => point.worth)).toEqual([START]);
    expect(wallet.load()).toEqual(imported.table);
    wallet.save(withStack(sampleSession(), 310_000));
    expect(worth(wallet.state.get())).toBe(START + 10_000);
    wallet.restore(NEW_WALLET, []);
    wallet.buyIn(100_000);
    wallet.save(sampleSession());
    expect(wallet.state.get()).toMatchObject({ balance: 900_000, table: sampleSession() });
  });

  it('a page without the table follows the page that plays', () => {
    const playing = open(storage);
    const lobby = open(storage);
    playing.buyIn(100_000);
    playing.save(sampleSession());
    playing.save(withStack(sampleSession(), 160_000));
    expect(lobby.load()).toEqual(withStack(sampleSession(), 160_000));
    expect(lobby.state.get().balance).toBe(900_000);
    playing.cashOut(160_000);
    playing.close();
    // Without following, this would bring the old balance back.
    lobby.buyIn(100_000);
    lobby.save(tableNo(2));
    expect(worth(lobby.state.get())).toBe(START + 60_000);
    expect(worth(open(storage).state.get())).toBe(START + 60_000);
  });
});

/* ------------------------------------------------------------------ */

/** Remembers what was stored after every single write: each of these is a moment the browser could be killed. */
class Disk extends FakeStorage {
  moments: Map<string, string>[] = [];
  override setItem(key: string, value: string) {
    super.setItem(key, value);
    this.moments.push(new Map(this.items));
  }
}

type Move = 'open' | 'deal' | 'act' | 'finish' | 'rebuy' | 'takeOff' | 'leave' | 'discard' | 'reload' | 'crash';

/** What can happen next, by situation. Repeated moves are likelier. */
const NO_TABLE: readonly Move[] = ['open', 'open', 'open', 'reload', 'crash'];
const WITHOUT_CHIPS: readonly Move[] = ['rebuy', 'rebuy', 'open', 'leave', 'discard', 'reload', 'crash'];
const BETWEEN_HANDS: readonly Move[] = ['deal', 'deal', 'deal', 'deal', 'rebuy', 'takeOff', 'open', 'leave', 'discard', 'reload', 'crash'];
const DURING_A_HAND: readonly Move[] = ['act', 'act', 'finish', 'finish', 'finish', 'open', 'leave', 'discard', 'reload', 'crash'];

interface Step {
  readonly move: number;
  readonly size: number;
  /** The browser dies in the middle of the move. */
  readonly dies: boolean;
  readonly other: boolean;
}

const steps = fc.array(
  fc.record<Step>({
    move: fc.nat(),
    size: fc.nat(),
    dies: fc.integer({ min: 0, max: 3 }).map((n) => n === 0),
    other: fc.boolean(),
  }),
  { minLength: 1, maxLength: 60, size: 'max' },
);

interface Truth {
  readonly worth: number;
  readonly curve: readonly number[];
}

/** A table session as the game layer runs it, with the browser dying at random moments. */
function play(disk: Disk, script: readonly Step[], check: (before: Truth, after: Truth) => void) {
  let wallet = open(disk);
  const page: { table: SavedSession | null } = { table: null };
  /** What the player should be worth: the start, every finished hand, every top-up. */
  let expected = START;
  let tables = 0;

  const crash = () => {
    wallet = open(disk);
    page.table = wallet.load();
  };
  const truth = (): Truth => ({ worth: expected, curve: wallet.points.get().map((point) => point.worth) });

  for (const { move, size, dies, other } of script) {
    const before = truth();
    const { table } = page;
    const bank = wallet.state.get().balance;
    const pick = (limit: number) => size % (limit + 1);
    /** Saves, or dies just before. */
    const save = (next: SavedSession) => {
      if (dies) crash();
      else wallet.save((page.table = next));
    };

    /** Also in place of a table nobody has left, or one that was only closed. */
    const openTable = () => {
      if (other) wallet.close();
      const chips = pick(bank);
      wallet.buyIn(chips);
      save(tableNo(++tables, chips));
    };

    if (!table) {
      const next = NO_TABLE[move % NO_TABLE.length];
      if (next === 'open') openTable();
      else if (next === 'reload') {
        if (wallet.reload()) expected = START;
      } else crash();
    } else {
      const chips = stake(table);
      const moves = table.script ? DURING_A_HAND : chips > 0 ? BETWEEN_HANDS : WITHOUT_CHIPS;
      const next = moves[move % moves.length];
      if (next === 'open') openTable();
      else if (next === 'deal') save(inHand(table));
      else if (next === 'act') {
        const acted: SavedSession = { ...table, script: playOn(table.script!, 1) };
        wallet.save((page.table = acted));
        if (dies) {
          crash();
          expect(page.table).toEqual(acted);
        }
      } else if (next === 'finish') {
        const result = other ? -pick(chips) : pick(500_000);
        save(withStack(table, chips + result, { hands: table.hands + 1 }));
        if (!dies) expected += result;
      } else if (next === 'rebuy') {
        const extra = pick(bank);
        wallet.buyIn(extra);
        save(withStack(table, chips + extra, { boughtIn: table.boughtIn + extra }));
      } else if (next === 'takeOff') {
        const part = pick(chips);
        wallet.cashOut(part);
        save(withStack(table, chips - part));
      } else if (next === 'leave') {
        // Leaving during a hand settles it on the spot: its result is only known from the cash-out.
        const result = table.script ? -pick(chips) : 0;
        const calls = [() => wallet.cashOut(chips + result), () => wallet.close()];
        const [first, second] = other ? calls : calls.reverse();
        first();
        if (dies) crash();
        else {
          second();
          page.table = null;
          expected += result;
        }
      } else if (next === 'discard') {
        wallet.close();
        page.table = null;
        if (dies) crash();
      } else if (next === 'reload') {
        if (wallet.reload()) expected = START;
      } else crash();
    }

    const { balance, reloaded } = wallet.state.get();
    expect(Number.isSafeInteger(balance) && balance >= 0).toBe(true);
    expect(worth(wallet.state.get())).toBe(expected);
    expect(wallet.points.get().at(-1)?.worth).toBe(expected - reloaded);
    check(before, truth());
  }
}

describe('money invariant', () => {
  it('no sequence of play, crashes and top-ups loses or creates a cent', async () => {
    await fc.assert(
      fc.property(steps, (script) => {
        const disk = new Disk();
        play(disk, script, (_, now) => {
          expect(audit(disk)).toBe(now.worth);
          const reopened = open(disk).state.get();
          expect(worth(reopened)).toBe(now.worth);
          expect(reopened.moving).toBe(0);
          expect(reopened.balance).toBeGreaterThanOrEqual(0);
        });
      }),
      { numRuns: 600 },
    );
  });

  it('holds after every single write, not only between calls', async () => {
    await fc.assert(
      fc.property(steps, (script) => {
        const disk = new Disk();
        play(disk, script, (before, after) => {
          for (const items of disk.moments.splice(0)) {
            const copy = new FakeStorage();
            for (const [key, value] of items) copy.items.set(key, value);
            const reopened = open(copy);
            const curve = reopened.points.get().map((point) => point.worth);
            expect([before, after]).toContainEqual({ worth: worth(reopened.state.get()), curve });
          }
        });
      }),
      { numRuns: 300 },
    );
  });

  it('no order of calls creates or loses a cent as long as no hand is won or lost', async () => {
    const calls = fc.array(
      fc.record({ call: fc.constantFrom('buyIn', 'cashOut', 'cashOutAll', 'save', 'deal', 'saveAnother', 'close', 'load', 'crash'), size: fc.nat() }),
      { minLength: 1, maxLength: 40, size: 'max' },
    );
    await fc.assert(
      fc.property(calls, (script) => {
        const disk = new Disk();
        let wallet = open(disk);
        let tables = 0;
        let deals = 0;
        /** What the player sees, which the wallet is never asked about. In a hand, chips can also wait for their cash-out without a table. */
        const screen = { table: null as SavedSession | null, chips: 0, isInHand: false };
        const show = (table: SavedSession | null) => Object.assign(screen, { table, chips: stake(table), isInHand: Boolean(table?.script) });
        const save = (table: SavedSession) => {
          wallet.save(table);
          show(table);
        };

        for (const { call, size } of script) {
          const { table, chips, isInHand } = screen;
          const some = size % (START + 1);
          const current = table ? withStack(table, chips) : tableNo(++tables, chips);
          if (call === 'buyIn' && wallet.buyIn(some)) {
            // Without a table, whatever was still on its way goes back first.
            Object.assign(screen, table ? { chips: chips + some } : { chips: some, isInHand: false });
          } else if (call === 'cashOut' || call === 'cashOutAll') {
            // Any other amount would be the result of the hand.
            const amount = isInHand || call === 'cashOutAll' ? chips : some;
            if (wallet.cashOut(amount)) Object.assign(screen, { chips: Math.max(0, chips - amount), isInHand: false });
          } else if (call === 'save') save(current);
          else if (call === 'deal' && chips > 0) save(inHand(current, `h${++deals}`));
          else if (call === 'saveAnother') save(tableNo(++tables, some));
          else if (call === 'close') {
            wallet.close();
            if (isInHand) screen.table = null;
            else show(null);
          } else if (call === 'load') {
            const found = wallet.load();
            if (found) show(found);
          } else if (call === 'crash') {
            wallet = open(disk);
            show(null);
          }
          expect(worth(wallet.state.get())).toBe(START);
          expect(wallet.state.get().balance).toBeGreaterThanOrEqual(0);
          expect(audit(disk)).toBe(START);
          expect(worth(open(disk).state.get())).toBe(START);
        }
        const table = wallet.load();
        wallet.cashOut(table ? stake(table) : screen.chips);
        wallet.close();
        expect(wallet.state.get()).toEqual({ ...NEW_WALLET, resumed: expect.any(Object), left: expect.any(Array) });
      }),
      { numRuns: 1000 },
    );
  });

  it('a resumed table is exactly the one that was saved', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 10 ** 9 }), { minLength: 3, maxLength: 3 }), fc.boolean(), (stacks, hand) => {
        const disk = new Disk();
        const wallet = open(disk);
        const session = sampleSession({ stacks: [Math.min(stacks[0], START), stacks[1], stacks[2]] });
        const saved = hand ? inHand(session) : session;
        wallet.buyIn(stake(saved));
        wallet.save(saved);
        expect(open(disk).load()).toEqual(saved);
      }),
    );
  });
});
