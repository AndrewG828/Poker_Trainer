/** The table with friends that this device sits at: opening one, joining one, coming back to it, and leaving. */
import type { Brain } from '@/brain/types';
import { systemClock, type Clock } from '@/game/clock';
import type { Session } from '@/game/types';
import { secureRng, type Rng } from '@/poker/cards';
import { createStore, shallowEqual, type Readable } from '@/store/createStore';
import { createDealer, newBook, type Book, type TableDealer } from './dealer';
import { KEY_IN_USE, type Lines, type Link, type PeerId } from './link';
import { createPlayer, type FriendsSession } from './player';
import { cleanName, closedNews, playerNews, readTableNews, type FriendsSetup } from './protocol';
import { findLines } from './relayLines';
import { loadFriends, newCode, saveFriends, type SavedTable } from './saved';

/** How long to wait for the one who deals. */
const DEALER_MS = 8000;
/** How long to try to tell the others that this device has left, while there is no connection. */
const FAREWELL_MS = 60_000;
/** Between two attempts to do that. */
const FAREWELL_PAUSE_MS = 5000;
/** How often a guest notes that they are still at the table. */
const NOTE_MS = 60_000;

export type Trouble =
  /** This page has no way to connect devices. */
  | 'no-lines'
  /** The connection could not be made. */
  | 'no-way'
  /** Nobody has opened a table with this code, or whoever did is gone. */
  | 'nobody'
  /** The table is open in another tab. */
  | 'in-use'
  /** The table was closed by the one who opened it. */
  | 'closed'
  /** The player was taken off the table. */
  | 'removed';

export interface FriendsState {
  /** Whether this page can connect devices at all. Null until somebody has asked with `look`. */
  readonly canConnect: boolean | null;
  readonly stage: 'none' | 'connecting' | 'open';
  /** The table that is open or being opened. */
  readonly code: string | null;
  readonly isHost: boolean;
  /** The address that leads others straight to the table. Null where they have to type the code. */
  readonly invitation: string | null;
  /** Why there is no table, after something went wrong. */
  readonly trouble: Trouble | null;
  /** The table to play at while the stage is 'open'. */
  readonly session: FriendsSession | null;
  /** The code of a table this device can go back to with `resume`. */
  readonly left: string | null;
  /** The tables this page has left. Their address alone does not lead back there. */
  readonly parted: readonly { readonly code: string; readonly isHost: boolean }[];
}

export interface Friends extends Readable<FriendsState> {
  /** Finds out whether this page can connect devices. */
  look(): Promise<void>;
  open(name: string, setup: FriendsSetup): Promise<void>;
  join(name: string, code: string): Promise<void>;
  /** Goes back to the table that was open before the page was loaded again. */
  resume(): Promise<void>;
  /** Gives up the seat. For whoever has opened the table this ends it for everybody. */
  leave(): void;
  /** Stops looking for the way to a table. The seat there stays. */
  cancel(): void;
  /** What went wrong has been read. */
  forgetTrouble(): void;
  /** Only for whoever has opened the table: deals at once, or takes somebody off the table. */
  deal(): void;
  remove(id: PeerId): void;
}

interface FriendsOptions {
  readonly brain: Brain;
  /** The table for one. Both need the same brain, so it is put away while friends are playing. */
  readonly solo: Pick<Session, 'park'>;
  readonly find?: () => Promise<Lines | null>;
  readonly clock?: Clock;
  readonly rng?: Rng;
}

interface Seat {
  readonly player: FriendsSession;
  readonly dealer: TableDealer | null;
  readonly leave: () => void;
}

class Refusal extends Error {
  constructor(readonly trouble: Trouble) {
    super(trouble);
  }
}

const NONE = { stage: 'none', code: null, isHost: false, invitation: null, trouble: null, session: null } as const;

export function createFriends({ brain, solo, find = findLines, clock = systemClock, rng = secureRng() }: FriendsOptions): Friends {
  const state = createStore<FriendsState>({ ...NONE, canConnect: null, left: loadFriends().table?.code ?? null, parted: [] });
  const set = (next: Partial<FriendsState>): void => {
    const after = { ...state.get(), left: loadFriends().table?.code ?? null, ...next };
    if (!shallowEqual(after, state.get())) state.set(after);
  };

  let seat: Seat | null = null;
  /** The attempt that counts. */
  let attempt = new AbortController();
  /** By table: stops what is still being done to tell the others that this device has left. */
  const farewells = new Map<string, () => void>();
  let lines: Promise<Lines | null> | null = null;

  async function wayOut(): Promise<Lines> {
    const found = await (lines ??= find()).catch(() => undefined);
    // The next one may ask again: the relay may only have been away for a moment.
    if (!found) lines = null;
    if (found === undefined) throw new Refusal('no-way');
    set({ canConnect: found !== null });
    if (!found) throw new Refusal('no-lines');
    if (state.get().trouble === 'no-lines') set({ trouble: null });
    return found;
  }

  const connect = async (code: string): Promise<{ readonly link: Link; readonly invitation: string | null }> => {
    // It would take the place of the new connection.
    farewells.get(code)?.();
    const way = await wayOut();
    try {
      return { link: await way.connect(code, loadFriends().key), invitation: way.invitation(code) };
    } catch (error) {
      throw new Refusal(error instanceof Error && error.message === KEY_IN_USE ? 'in-use' : 'no-way');
    }
  };

  /** Who deals at the other end. With `known` only this one will do. */
  const findDealer = (link: Link, known: PeerId | null, ms: number, signal: AbortSignal): Promise<PeerId | null> =>
    new Promise((resolve) => {
      if (signal.aborted) return resolve(null);
      const done = (id: PeerId | null): void => {
        stopWaiting();
        signal.removeEventListener('abort', giveIn);
        queueMicrotask(() => stopHearing());
        resolve(id);
      };
      const giveIn = (): void => done(null);
      const stopWaiting = clock.after(ms, giveIn);
      signal.addEventListener('abort', giveIn);
      const stopHearing = link.hear(({ from, shared }) => {
        if ((known === null || from === known) && readTableNews(shared)) done(from);
      });
    });

  /** The others should hear that this one has left, so a connection that is down gets a while to come back. */
  function hangUp(link: Link, code: string): void {
    if (link.isTold.get()) return link.leave();
    const go = (): void => {
      stopLooking();
      stopWaiting();
      farewells.delete(code);
      link.leave();
    };
    const stopLooking = link.isTold.subscribe(() => link.isTold.get() && go());
    const stopWaiting = clock.after(FAREWELL_MS, go);
    farewells.set(code, go);
  }

  /** Gives up a table this page is not at: whoever is there has to hear that it is over, or that this one does not come back. */
  async function giveUp(table: SavedTable, until = clock.now() + FAREWELL_MS): Promise<void> {
    const { code, book } = table;
    try {
      const { link } = await connect(code);
      link.tell(book ? closedNews(book.setup) : playerNews({ name: loadFriends().name, move: null, ready: null, isAway: false, awake: clock.date(), isLeaving: true }));
      hangUp(link, code);
    } catch (error) {
      const why = error instanceof Refusal ? error.trouble : null;
      if (why === 'no-way' && clock.now() < until) return comeAgain(table, until);
      // It is open in another tab, and goes on there.
      if (why !== 'in-use' || loadFriends().table) return;
      saveFriends({ table });
      set(state.get().stage === 'none' ? { trouble: 'in-use' } : {});
    }
  }

  function comeAgain(table: SavedTable, until: number): void {
    const { code } = table;
    const stop = clock.after(FAREWELL_PAUSE_MS, () => {
      farewells.delete(code);
      void giveUp(table, until);
    });
    farewells.set(code, () => {
      farewells.delete(code);
      stop();
    });
  }

  /** Sits down at a table, at the one end or the other. */
  function sit(link: Link, code: string, host: PeerId, book: Book | null): Seat {
    let dealer: TableDealer | null = null;
    const stops: (() => void)[] = [];
    // Always a moment later, as if it came from another device, so that nobody is spoken to in the middle of a sentence.
    const later = (say: () => void): void => queueMicrotask(() => seat === own && say());
    const player = createPlayer({
      me: link.me,
      host,
      code,
      name: loadFriends().name,
      brain,
      clock,
      rng,
      send: (news) => (book ? later(() => dealer?.hear(link.me, news)) : link.tell(news)),
    });
    const own: Seat = {
      player,
      get dealer() {
        return dealer;
      },
      leave() {
        dealer?.close();
        stops.forEach((stop) => stop());
        hangUp(link, code);
      },
    };
    seat = own;
    if (book) {
      dealer = createDealer({
        me: link.me,
        book,
        brain,
        clock,
        rng,
        keep: (next) => note(code, host, next),
        tell(news, secrets) {
          const { [link.me]: _, ...others } = secrets;
          link.tell(news, others);
          later(() => player.hear(news, secrets[link.me]));
        },
      });
    }
    const look = (): void => {
      const [isUp, present] = [link.isUp.get(), link.present.get()];
      dealer?.see(isUp ? present : null);
      player.see(isUp, host === link.me || present.includes(host), link.isAsleep.get());
    };
    stops.push(link.isUp.subscribe(look), link.present.subscribe(look), link.isAsleep.subscribe(look));
    look();
    // What is heard right away can already be the end.
    const stopHearing = link.hear(({ from, shared, secret }) => {
      if (seat !== own) return;
      if (dealer) return dealer.hear(from, shared);
      if (from !== host) return;
      player.hear(shared, secret);
      const news = readTableNews(shared);
      if (news?.isClosed) finish('closed');
      else if (news?.removed.includes(link.me)) finish('removed');
    });
    if (seat === own) stops.push(stopHearing);
    else stopHearing();
    if (!book) stops.push(keepNoting(() => link.isUp.get() && link.present.get().includes(host) && note(code, host, null)));
    return own;
  }

  const note = (code: string, host: PeerId, book: Book | null): void => saveFriends({ table: { code, host, book, seenAt: Date.now() } });

  function keepNoting(write: () => void): () => void {
    let stop = (): void => {};
    const wait = (): void => {
      stop = clock.after(NOTE_MS, () => {
        write();
        wait();
      });
    };
    wait();
    return () => stop();
  }

  /** The table is gone, or this device is no longer at it. */
  function finish(trouble: Trouble | null): void {
    attempt.abort();
    const last = seat;
    seat = null;
    last?.player.leave();
    last?.leave();
    const { table } = loadFriends();
    const { stage, code, isHost } = state.get();
    saveFriends({ table: null });
    const gone = stage !== 'none' && code ? { code, isHost } : table && { code: table.code, isHost: table.book !== null };
    set({ ...NONE, trouble, parted: gone ? [...without(gone.code), gone] : state.get().parted });
    if (!last && table) void giveUp(table);
  }

  const without = (code: string): FriendsState['parted'] => state.get().parted.filter((table) => table.code !== code);

  async function enter(code: string, isHost: boolean, work: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (seat) finish(null);
    attempt.abort();
    const { signal } = (attempt = new AbortController());
    solo.park();
    set({ ...NONE, stage: 'connecting', code, isHost, parted: without(code) });
    try {
      await work(signal);
    } catch (error) {
      if (!signal.aborted) set({ ...NONE, trouble: error instanceof Refusal ? error.trouble : 'no-way' });
    }
  }

  function begin(link: Link, invitation: string | null, code: string, host: PeerId, book: Book | null): void {
    const { table } = loadFriends();
    note(code, host, book);
    if (table && table.code !== code) void giveUp(table);
    const { player } = sit(link, code, host, book);
    if (seat?.player !== player) return;
    const { players, depth } = book?.setup ?? loadFriends().setup;
    brain.init(undefined, { players, depth }).catch(() => {});
    set({ stage: 'open', code, isHost: book !== null, invitation, session: player });
  }

  async function takeSeat(code: string, host: PeerId | null, signal: AbortSignal): Promise<void> {
    const { link, invitation } = await connect(code);
    const dealer = await findDealer(link, host, DEALER_MS, signal);
    if (!dealer || signal.aborted) {
      link.leave();
      if (!signal.aborted) throw new Refusal('nobody');
      return;
    }
    begin(link, invitation, code, dealer, null);
  }

  return {
    get: state.get,
    subscribe: state.subscribe,

    async look() {
      await wayOut().catch(() => {});
    },

    open: (name, setup) =>
      enter('', true, async (signal) => {
        saveFriends({ name: cleanName(name), setup });
        const code = newCode();
        const { link, invitation } = await connect(code);
        if (signal.aborted) return link.leave();
        begin(link, invitation, code, link.me, newBook(setup, clock.date()));
      }),

    join: (name, code) =>
      enter(code, false, async (signal) => {
        saveFriends({ name: cleanName(name) });
        const { table } = loadFriends();
        // Whoever types the code of their own table goes on dealing there.
        if (table?.code === code && table.book) return goBack(code, table.book, signal);
        await takeSeat(code, null, signal);
      }),

    async resume() {
      const { stage, left } = state.get();
      // The seat of a guest is not kept for ever. The table may still be there, and has a new one.
      const { code, host, book } = loadFriends().table ?? { code: left, host: null, book: null };
      if (!code || stage !== 'none') return;
      await enter(code, book !== null, (signal) => (book ? goBack(code, book, signal) : takeSeat(code, host, signal)));
    },

    leave() {
      const { stage, code } = state.get();
      // On the way to another table only that one is given up, not the one that was there before.
      if (seat || stage === 'none' || loadFriends().table?.code === code) finish(null);
      else cancel();
    },

    cancel,

    forgetTrouble: () => state.get().stage === 'none' && set({ trouble: null }),
    deal: () => seat?.dealer?.deal(),
    remove: (id) => seat?.dealer?.remove(id),
  };

  function cancel(): void {
    if (state.get().stage !== 'connecting') return;
    attempt.abort();
    set(NONE);
  }

  async function goBack(code: string, book: Book, signal: AbortSignal): Promise<void> {
    const { link, invitation } = await connect(code);
    if (signal.aborted) return link.leave();
    begin(link, invitation, code, link.me, book);
  }
}
