/**
 * The dealer of a table with friends. It runs on the device of whoever opened the table, deals the cards, plays the bots
 * and takes what the players want to do, its own player no different from the others.
 *
 * As at the table for one, there is one loop: whatever happens changes something and calls `run`, which does everything
 * that is due, sets one timer and tells the others how things stand.
 */
import type { Brain, SeatProfile } from '@/brain/types';
import type { Clock } from '@/game/clock';
import { checkOrFold, isPossible } from '@/game/liveHand';
import { newDeck, shuffle, type Rng } from '@/poker/cards';
import { act, createHand } from '@/poker/rules';
import { replay, scriptOf } from '@/poker/script';
import type { Action, Card, Cents, HandState } from '@/poker/types';
import { pickBots, ROSTER } from '@/store/bots';
import type { HandScript } from '@/store/types';
import type { PeerId } from './link';
import { blindsOf, publicHand } from './masked';
import { actionFor, BIG_BLIND, readPlayerNews, SEAT_KEPT_MS, tableNews, type Dealt, type FriendsSetup, type PersonNews, type PlayerNews, type TableNews } from './protocol';

/** For somebody who is there. Their own device gives up a good deal earlier, so this is for one that has fallen asleep. */
export const PATIENCE_MS = 100_000;
/** For somebody who has lost the connection. */
export const LOST_MS = 15_000;
/** From the first player who wants the next hand until it is dealt for everybody. */
export const READING_MS = 45_000;
/** A timer that comes this late means that the device was asleep. */
const OVERSLEPT_MS = 2000;

/** A bot with less than this share of a full stack gets a new one, and one with more than this many starts again with one. */
const SHORT = 0.4;
const RICH = 2.5;

interface Chair {
  readonly id: string;
  readonly name: string;
  /** Index into the roster: who a bot is, and whose colours a person has. */
  readonly face: number;
  readonly isBot: boolean;
  readonly chips: Cents;
  readonly net: Cents;
}

interface DealtIn extends Pick<Chair, 'id' | 'face' | 'isBot'> {
  /** Index into the chairs. */
  readonly chair: number;
}

/** All there is to a table. It is kept, so that the table goes on after the page was loaded again. */
export interface Book {
  readonly setup: FriendsSetup;
  readonly openedAt: number;
  readonly chairs: readonly (Chair | null)[];
  /** The chair that had the button last. */
  readonly button: number;
  readonly handNumber: number;
  /** The hand that was dealt last, and who is in it: afterwards other people may sit on these chairs. */
  readonly hand: { readonly script: HandScript; readonly seats: readonly DealtIn[]; readonly forced?: readonly number[] } | null;
  /** People who may not come back. */
  readonly removed: readonly PeerId[];
}

/** What happens next in a hand. `isForced`: nobody has answered, so the table plays for them. */
interface Answer {
  readonly action: Action;
  readonly isForced: boolean;
}

export const newBook = (setup: FriendsSetup, openedAt: number): Book => ({
  setup,
  openedAt,
  chairs: Array.from({ length: setup.players }, () => null),
  button: setup.players - 1,
  handNumber: 0,
  hand: null,
  removed: [],
});

interface DealerOptions {
  readonly me: PeerId;
  readonly book: Book;
  readonly brain: Pick<Brain, 'syncBots' | 'decide'>;
  readonly clock: Clock;
  readonly rng: Rng;
  readonly tell: (news: TableNews, secrets: Readonly<Record<PeerId, Dealt>>) => void;
  readonly keep: (book: Book) => void;
}

export interface TableDealer {
  hear(from: PeerId, news: unknown): void;
  /** Who is connected right now, or null while this device has lost all of them. Then nobody's time runs. */
  see(present: readonly PeerId[] | null): void;
  /** Deals at once, the first hand or the next one. Only between hands. */
  deal(): void;
  /** Takes somebody off the table for good. */
  remove(id: PeerId): void;
  /** Sends everybody home. */
  close(): void;
}

export function createDealer({ me, book: start, brain, clock, rng, tell, keep }: DealerOptions): TableDealer {
  let book = start;
  let hand: HandState | null = book.hand && replay(book.hand.script);
  let isClosed = false;
  const players = new Map<PeerId, PlayerNews>();
  let present: ReadonlySet<PeerId> = new Set([me]);
  let isCut = false;
  /** Since when somebody has been without a connection. Whoever has never been seen is missing since the table was opened here. */
  const lostAt = new Map<PeerId, number>();
  const openedAt = clock.now();
  /** By person: the `awake` they had when they let their turn pass. */
  const silent = new Map<PeerId, number>();
  let movedAt = openedAt;
  let nextAt: number | null = null;
  let isAskedToDeal = false;
  let thought: { readonly of: HandState; action: Action | null } | null = null;

  /* ---------------------------------------------------------------- */
  /* People                                                            */
  /* ---------------------------------------------------------------- */

  const isLeaving = (id: PeerId): boolean => book.removed.includes(id) || (players.get(id)?.isLeaving ?? false);
  const isAway = (id: PeerId): boolean => {
    const news = players.get(id);
    return news !== undefined && (news.isAway || silent.get(id) === news.awake);
  };
  const isHere = (id: PeerId): boolean => present.has(id) && players.has(id);
  const lostFor = (id: PeerId): number => (isHere(id) ? 0 : clock.now() - (lostAt.get(id) ?? openedAt));
  const isPlaying = ({ id, isBot }: Chair): boolean => isBot || (isHere(id) && !isLeaving(id) && !isAway(id));
  const isRunning = (): boolean => hand !== null && !hand.over;

  const chairsOf = (test: (chair: Chair) => boolean): readonly Chair[] => book.chairs.filter((chair) => chair !== null && test(chair)) as readonly Chair[];
  /** Those who are here and have no seat, in the order they came, after whoever has opened the table. */
  const newcomers = (): readonly PeerId[] =>
    [me, ...[...players.keys()].filter((id) => id !== me)].filter((id) => players.has(id) && present.has(id) && !isLeaving(id) && !book.chairs.some((chair) => chair?.id === id));

  function change(next: Partial<Book>): void {
    book = { ...book, ...next };
    keep(book);
  }

  const stack = (): Cents => book.setup.depth * BIG_BLIND;
  const isFaceFree = (face: number): boolean => !book.chairs.some((chair) => chair?.face === face);

  function nameFor(name: string): string {
    const taken = new Set(['You', ...chairsOf(() => true).map((chair) => chair.name)].map((other) => other.toLowerCase()));
    const names = [name, ...Array.from({ length: 30 }, (_, i) => `${[...name].slice(0, 13).join('').trim()} ${i + 2}`)];
    return names.find((one) => !taken.has(one.toLowerCase())) ?? name;
  }

  /** Between two hands seats become free and people sit down, if need be in the place of a bot. */
  function arrange(): void {
    if (!players.has(me)) return;
    const isOver = (chair: Chair | null): boolean => chair !== null && !chair.isBot && (isLeaving(chair.id) || lostFor(chair.id) > SEAT_KEPT_MS);
    if (book.chairs.some(isOver)) change({ chairs: book.chairs.map((chair) => (isOver(chair) ? null : chair)) });
    for (const id of newcomers()) {
      const free = book.chairs.indexOf(null);
      const seat = free >= 0 ? free : book.chairs.findLastIndex((chair) => chair?.isBot);
      if (seat < 0) return;
      const { name } = players.get(id)!;
      const face = ROSTER.findIndex((_, i) => isFaceFree(i));
      change({ chairs: book.chairs.with(seat, { id, name: nameFor(name), face, isBot: false, chips: stack(), net: 0 }) });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Dealing                                                           */
  /* ---------------------------------------------------------------- */

  function fillUp(): void {
    const { chairs, setup } = book;
    const free = chairs.flatMap((chair, i) => (chair ? [] : [i]));
    if (setup.bots === 'none' || free.length === 0) return;
    const names = new Set(chairsOf(() => true).map(({ name }) => name.toLowerCase()));
    const waiting = ROSTER.filter(({ name }, face) => isFaceFree(face) && !names.has(name.toLowerCase()));
    const bots = pickBots({ players: free.length + 1, opponents: setup.bots }, rng, waiting);
    const seated = chairs.map((chair, i): Chair | null => {
      const bot = bots[free.indexOf(i)];
      return chair ?? (bot && { id: bot.id, name: bot.name, face: ROSTER.indexOf(bot), isBot: true, chips: stack(), net: 0 });
    });
    change({ chairs: seated });
  }

  /** A full stack for everybody who has nothing left, and for bots that would play a different game with what they have. */
  const refill = (chair: Chair): Chair => {
    const full = stack();
    const isOdd = chair.isBot && (chair.chips < SHORT * full || chair.chips > RICH * full);
    return chair.chips === 0 || isOdd ? { ...chair, chips: full } : chair;
  };

  function deal(): boolean {
    fillUp();
    const chairs = book.chairs.map((chair) => chair && (isPlaying(chair) ? refill(chair) : chair));
    const seats = chairs.flatMap((chair, i) => (chair && isPlaying(chair) ? [{ ...chair, chair: i }] : []));
    if (seats.length < 2) return false;
    const next = Math.max(
      0,
      seats.findIndex(({ chair }) => chair > book.button),
    );
    const number = book.handNumber + 1;
    const deck = shuffle(newDeck(), rng);
    const card = (): Card => deck.pop()!;
    hand = createHand({
      id: [book.openedAt.toString(36), number, rng.below(36 ** 4).toString(36).padStart(4, '0')].join('-'),
      number,
      button: next,
      ...blindsOf(BIG_BLIND),
      seats: seats.map(({ id, name, chips }) => {
        const [a, b] = [card(), card()];
        return { id, name, stack: chips, hole: a > b ? [a, b] : [b, a] };
      }),
      runout: [card(), card(), card(), card(), card()],
    });
    change({ chairs, button: seats[next].chair, handNumber: number });
    follow(hand, seats.map(({ id, face, isBot, chair }) => ({ id, face, isBot, chair })), []);
    return true;
  }

  const dealtIn = (): readonly DealtIn[] => book.hand?.seats ?? [];

  function showBots(state: HandState): void {
    if (!dealtIn().some(({ isBot }) => isBot)) return;
    const profiles = dealtIn().map(({ id, face, isBot }): SeatProfile => ({ id, style: isBot ? ROSTER[face].style : 'human' }));
    brain.syncBots(state, profiles, false);
  }

  /** The hand has moved on, and with its last action the chips do too. */
  function follow(state: HandState, seats: readonly DealtIn[], forced: readonly number[]): void {
    hand = state;
    [movedAt, thought] = [clock.now(), null];
    const { result, players } = state;
    const after = book.chairs.map((chair, i) => {
      const seat = seats.findIndex((one) => one.chair === i);
      return chair && result && seat >= 0 ? { ...chair, chips: players[seat].stack, net: chair.net + result.net[seat] } : chair;
    });
    if (result) [nextAt, isAskedToDeal] = [null, false];
    change({ hand: { script: scriptOf(state), seats, forced }, chairs: after });
    showBots(state);
  }

  /* ---------------------------------------------------------------- */
  /* Playing                                                           */
  /* ---------------------------------------------------------------- */

  const actionsIn = ({ events }: HandState): number => events.filter(({ t }) => t === 'action').length;

  function think(of: HandState): Action | null {
    if (thought?.of === of) return thought.action;
    const own: NonNullable<typeof thought> = { of, action: null };
    thought = own;
    brain.decide(of).then(
      ({ action }) => {
        own.action = isPossible(of, action) ? action : checkOrFold(of);
        run();
      },
      () => {
        own.action = checkOrFold(of);
        run();
      },
    );
    return null;
  }

  /** What the one whose turn it is does, or how long to wait for it. Null when nothing but an answer can help. */
  function answerIn(state: HandState): Answer | number | null {
    const { id, isBot } = dealtIn()[state.toAct];
    const thoughtUp = isBot ? think(state) : null;
    if (isBot) return thoughtUp && { action: thoughtUp, isForced: false };
    const move = players.get(id)?.move;
    if (move?.hand === state.config.id && move.index === actionsIn(state)) {
      const action = actionFor(state, move.word);
      // Whoever is away has not answered. Their clock has.
      if (action) return { action, isForced: isAway(id) };
    }
    const forced: Answer = { action: checkOrFold(state), isForced: true };
    if (isLeaving(id) || isAway(id)) return forced;
    if (isCut) return null;
    const left = isHere(id) ? movedAt + PATIENCE_MS - clock.now() : LOST_MS - lostFor(id);
    if (left > 0) return left;
    if (isHere(id)) silent.set(id, players.get(id)?.awake ?? -1);
    return forced;
  }

  /** True when a hand was dealt, otherwise the time until one is, or null when somebody has to do something first. */
  function goOn(): true | number | null {
    if (isCut || !players.has(me)) return null;
    arrange();
    if (book.handNumber === 0 && !isAskedToDeal) return null;
    const people = chairsOf((chair) => !chair.isBot && isPlaying(chair));
    if (people.length === 0) return null;
    const last = hand?.config;
    const wasIn = ({ id }: Chair): boolean => last !== undefined && last.seats.some((seat) => seat.id === id);
    const wants = ({ id }: Chair): boolean => last !== undefined && players.get(id)?.ready === last.id;
    if (!people.some(wants)) nextAt = null;
    else nextAt ??= clock.now() + READING_MS;
    if (!isAskedToDeal) {
      const left = people.some((chair) => wasIn(chair) && !wants(chair)) ? nextAt && nextAt - clock.now() : 0;
      if (left === null || left > 0) return left;
      // Whoever has just lost the connection may be back in a moment.
      const lost = chairsOf((chair) => wasIn(chair) && !chair.isBot && !isHere(chair.id) && !isLeaving(chair.id) && !isAway(chair.id));
      const grace = lost.map(({ id }) => LOST_MS - lostFor(id)).filter((ms) => ms > 0);
      if (grace.length > 0) return Math.min(...grace);
    }
    if (deal()) return true;
    [nextAt, isAskedToDeal] = [null, false];
    return null;
  }

  let stopWaiting = (): void => {};
  let isDue = Infinity;
  /** Where the time was started again already. A page in the background is late every time, and must not wait for ever. */
  let startedAgain: HandState | null = null;

  /** Nobody could reach this device for a while, so nobody has let their time run out. */
  function startTimeAgain(): void {
    const now = clock.now();
    movedAt = now;
    if (nextAt !== null) nextAt = now + READING_MS;
    for (const id of [...players.keys(), ...lostAt.keys(), ...chairsOf(({ isBot }) => !isBot).map(({ id }) => id)]) lostAt.set(id, now);
  }

  function run(): void {
    if (isClosed) return;
    stopWaiting();
    const now = clock.now();
    if (now > isDue + OVERSLEPT_MS && startedAgain !== hand) {
      startedAgain = hand;
      startTimeAgain();
    }
    let wait: number | null;
    for (;;) {
      const next = hand && !hand.over ? answerIn(hand) : goOn();
      if (next === null || typeof next === 'number') {
        wait = next;
        break;
      }
      if (next === true) continue;
      const { seats, forced = [] } = book.hand!;
      follow(act(hand!, next.action), seats, next.isForced ? [...forced, actionsIn(hand!)] : forced);
    }
    isDue = wait === null ? Infinity : now + wait;
    if (wait !== null) stopWaiting = clock.after(wait, run);
    publish();
  }

  /* ---------------------------------------------------------------- */
  /* What the others hear                                              */
  /* ---------------------------------------------------------------- */

  function peopleNow(): readonly PersonNews[] {
    const inIt = new Set(isRunning() ? dealtIn().map(({ id }) => id) : []);
    const placeOf = (chair: Chair): PersonNews['place'] => {
      if (chair.isBot) return 'seated';
      if (!present.has(chair.id)) return 'gone';
      if (isAway(chair.id)) return 'away';
      return isRunning() && !inIt.has(chair.id) ? 'next' : 'seated';
    };
    const free = book.chairs.filter((chair) => chair === null || chair.isBot || isLeaving(chair.id)).length;
    const nobody = { isBot: false, chips: 0, net: 0 };
    return [
      ...chairsOf((chair) => !isLeaving(chair.id)).map((chair) => ({ ...chair, place: placeOf(chair) })),
      ...newcomers().map((id, i): PersonNews => ({ ...nobody, id, name: players.get(id)!.name, face: i, place: i < free ? 'next' : 'waiting' })),
    ];
  }

  let told = '';

  function publish(): void {
    const seats = dealtIn();
    const news = tableNews({
      setup: book.setup,
      people: peopleNow().slice(0, 24),
      hand: hand && publicHand(hand, (seat) => seats[seat], book.hand?.forced),
      ready: hand ? [...players].flatMap(([id, { ready }]) => (ready === hand!.config.id ? [id] : [])).slice(0, 24) : [],
      nextIn: nextAt === null ? null : Math.max(0, Math.round(nextAt - clock.now())),
      removed: book.removed.slice(-24),
      isClosed,
    });
    const text = JSON.stringify({ ...news, nextIn: nextAt });
    if (text === told) return;
    told = text;
    const own = hand?.config.seats.flatMap(({ id, hole }, seat): [PeerId, Dealt][] => (seats[seat].isBot ? [] : [[id, { hand: hand!.config.id, hole }]]));
    tell(news, Object.fromEntries(own ?? []));
  }

  if (hand && isRunning()) showBots(hand);

  return {
    hear(from, data) {
      const news = readPlayerNews(data);
      if (!news || book.removed.includes(from)) return;
      players.set(from, news);
      run();
    },

    see(ids) {
      if (isCut && ids) startTimeAgain();
      isCut = ids === null;
      if (ids) {
        for (const id of present) if (!ids.includes(id)) lostAt.set(id, clock.now());
        const asked = isRunning() && dealtIn()[hand!.toAct].id;
        if (asked && !present.has(asked) && ids.includes(asked)) movedAt = clock.now();
        present = new Set([me, ...ids]);
      }
      run();
    },

    deal() {
      if (isRunning() || isCut) return;
      isAskedToDeal = true;
      run();
    },

    remove(id) {
      if (id === me || book.removed.includes(id) || chairsOf(({ isBot }) => isBot).some((bot) => bot.id === id)) return;
      change({ removed: [...book.removed, id] });
      run();
    },

    close() {
      if (isClosed) return;
      stopWaiting();
      isClosed = true;
      publish();
    },
  };
}
