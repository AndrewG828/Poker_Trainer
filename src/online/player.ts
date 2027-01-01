/**
 * The table with friends as one player sees it: the same `Session` as at the table for one, so the interface and the
 * coach work the same. Only that everything that happens comes from the dealer, on this device or on another one, and
 * that cards nobody has turned over are not known here.
 */
import type { Brain } from '@/brain/types';
import type { Clock } from '@/game/clock';
import { Coaching } from '@/game/coaching';
import { checkOrFold, LiveHand, type Dealer } from '@/game/liveHand';
import { CLOSED, createPaces } from '@/game/session';
import { observed, profilesOf } from '@/game/table';
import type { Company, Friend, Session, SessionState } from '@/game/types';
import type { Rng } from '@/poker/cards';
import { HERO } from '@/poker/rules';
import { scriptOf } from '@/poker/script';
import type { Action, HandState } from '@/poker/types';
import { ROSTER } from '@/store/bots';
import { createStore, shallowEqual } from '@/store/createStore';
import { getHand } from '@/store/history';
import { settings } from '@/store/settings';
import type { Bot } from '@/store/types';
import type { PeerId } from './link';
import { handFor } from './masked';
import { BIG_BLIND, playerNews, readDealt, readTableNews, wordFor, type HandNews, type PlayerNews, type TableNews } from './protocol';

/** How long a decision may take, so that nobody has to wait for somebody who has put the phone away. */
export const TURN_MS = 60_000;
/** Whoever comes back to a hand this far on does not watch all of it again. */
const NEWS_TO_WATCH = 4;

interface PlayerOptions {
  readonly me: PeerId;
  /** The device that deals. */
  readonly host: PeerId;
  readonly code: string;
  readonly name: string;
  readonly brain: Brain;
  readonly clock: Clock;
  readonly rng: Rng;
  readonly send: (news: PlayerNews) => void;
}

export interface FriendsSession extends Session {
  /** What the dealer has told everybody, and this device alone. */
  hear(shared: unknown, secret: unknown): void;
  /** Whether the others and the dealer can be reached, and if not, whether that is only because nobody has done anything for long. */
  see(isUp: boolean, isHostHere: boolean, isAsleep: boolean): void;
  /** The player is there again after a turn has passed without them. */
  comeBack(): void;
  dispose(): void;
}

interface Game {
  readonly live: LiveHand;
  readonly coaching: Coaching;
  /** The bot or friend in seat 1 comes first. */
  readonly others: readonly Bot[];
  /** The hand as far as the dealer has told it, often ahead of what is on screen. */
  known: HandState;
  waiting: ((hand: HandState) => void) | null;
  /** True when the hand was over already when it came here. Then it may be in the history. */
  readonly isOld: boolean;
  /** The actions that the table says it has played for somebody. */
  forced: readonly number[];
  /** What the player has answered, by the index of the action. */
  readonly answers: Map<number, string>;
  /** The action their clock has answered with. */
  timedOut: number | null;
}

const botOf = ({ id, name, face, isBot }: HandNews['seats'][number]): Bot => {
  const { colors, style, blurb } = ROSTER[face % ROSTER.length];
  return isBot ? { id, name, colors, style, blurb } : { id, name, colors, style: 'gto', blurb: '', person: true };
};

const actionsOf = (hand: HandState): readonly Action[] => scriptOf(hand).actions;

/** True when `next` is `hand` with more actions, or as many. */
function goesOn(hand: HandState, next: HandState): boolean {
  const [before, after] = [actionsOf(hand).map(wordFor), actionsOf(next).map(wordFor)];
  return hand.config.id === next.config.id && before.length <= after.length && before.every((word, i) => word === after[i]);
}

export function createPlayer({ me, host, code, name, brain, clock, rng, send }: PlayerOptions): FriendsSession {
  let table: TableNews | null = null;
  let heardAt = 0;
  let game: Game | null = null;
  let link: Pick<Company, 'isConnected' | 'isHostHere' | 'isAsleep'> = { isConnected: true, isHostHere: true, isAsleep: false };
  let mine: PlayerNews = playerNews({ name, move: null, ready: null, isAway: false, awake: clock.date(), isLeaving: false });
  let turnEndsAt: number | null = null;
  /** What is left of the time for this decision while the clock stands still. */
  let turnLeft = TURN_MS;
  /** A hand counts once its end has been seen. */
  let known: Pick<SessionState, 'hands' | 'seen'> = CLOSED;
  let counted: string | null = null;
  /** Chips and results of everybody, from before the hand that is still being shown. */
  let figures: ReadonlyMap<string, Pick<Friend, 'chips' | 'net'>> = new Map();
  const paceFor = createPaces();

  function say(news: Partial<PlayerNews>): void {
    mine = { ...mine, ...news };
    send(mine);
  }

  /* ---------------------------------------------------------------- */
  /* What the interface sees                                           */
  /* ---------------------------------------------------------------- */

  function peopleOf({ people }: TableNews): readonly Friend[] {
    return people.map(({ id, name, face, isBot, place }): Friend => {
      const { chips = 0, net = 0 } = figures.get(id) ?? {};
      return { id, name, colors: ROSTER[face % ROSTER.length].colors, isBot, isMe: id === me, isHost: id === host, place, chips, net };
    });
  }

  function companyAt(now: TableNews): Company {
    const isDone = now.hand !== null && mine.ready === now.hand.id;
    const isWaitedFor = ({ id, isBot, place }: TableNews['people'][number]): boolean =>
      !isBot && place === 'seated' && id !== me && !now.ready.includes(id) && (now.hand?.seats.some((seat) => seat.id === id) ?? false);
    // Whoever is not in a hand is only 'seated' once it is over.
    const isBetweenHands = game ? game.known.over : now.hand !== null && now.people.some(({ id, place }) => id === me && place === 'seated');
    const waitedFor = now.people.filter(isWaitedFor);
    const lost = now.people.filter(({ id, place }) => place === 'gone' && now.hand?.seats.some((seat) => seat.id === id));
    return {
      code,
      setup: now.setup,
      people: peopleOf(now),
      hasBegun: now.hand !== null,
      ...link,
      isAnswering: game?.live.isAnswering ?? false,
      isReady: isDone,
      waitingFor: isBetweenHands ? (waitedFor.length > 0 ? waitedFor : lost).map((person) => person.name) : [],
      nextAt: now.nextIn === null ? null : heardAt + now.nextIn,
      turnEndsAt,
      playedFor: game && playedFor(game, game.live.hand),
    };
  }

  function look(): SessionState {
    if (!table) return { ...CLOSED, pace: paceFor(false) };
    const { setup } = table;
    const live = game?.live;
    const isOver = live?.phase === 'over';
    return {
      ...CLOSED,
      phase: live?.phase ?? 'closed',
      setup: { players: setup.players, bb: BIG_BLIND, depth: setup.depth, opponents: setup.bots === 'none' ? 'gto' : setup.bots, freshStacks: false },
      bots: game?.others ?? [],
      seen: known.seen,
      hand: live?.hand ?? null,
      view: live?.view ?? null,
      pace: live?.pace ?? paceFor(false),
      legal: live?.phase === 'your-turn' ? live.legal : null,
      queued: live?.queued ?? null,
      runout: live?.runout ?? null,
      hint: live?.hint ?? null,
      live: game?.coaching.live ?? CLOSED.live,
      review: isOver ? game!.coaching.review : null,
      reviewing: isOver ? game!.coaching.reviewing : null,
      company: company(table),
      skipping: live?.isSkipping ?? false,
      hands: known.hands,
      net: figures.get(me)?.net ?? 0,
    };
  }

  let shown: { readonly text: string; readonly company: Company } | null = null;
  /** The same object for as long as nothing in it is different. */
  function company(now: TableNews): Company {
    const next = companyAt(now);
    const text = JSON.stringify(next);
    if (shown?.text !== text) shown = { text, company: next };
    return shown.company;
  }

  const state = createStore<SessionState>({ ...CLOSED, pace: paceFor(false) });

  function publish(): void {
    const next = look();
    if (!shallowEqual(next, state.get())) state.set(next);
  }

  /* ---------------------------------------------------------------- */
  /* The loop                                                          */
  /* ---------------------------------------------------------------- */

  let stopWaiting = (): void => {};
  let isOver = false;

  function run(): void {
    if (isOver) return;
    stopWaiting();
    const waits = [game?.live.advance() ?? null, watchTheClock()].filter((ms) => ms !== null);
    stopWaiting = waits.length > 0 ? clock.after(Math.max(0, Math.min(...waits)), run) : () => {};
    count();
    publish();
  }

  /** Time only runs while the answer can reach the dealer. Returns what is left. */
  function watchTheClock(): number | null {
    const isAsked = game?.live.phase === 'your-turn';
    if (!isAsked || !link.isConnected || !link.isHostHere) {
      turnLeft = !isAsked ? TURN_MS : turnEndsAt === null ? turnLeft : turnEndsAt - clock.now();
      turnEndsAt = null;
      return null;
    }
    turnEndsAt ??= clock.now() + turnLeft;
    const left = turnEndsAt - clock.now();
    if (left > 0) return left;
    say({ isAway: true });
    game!.timedOut = actionsOf(game!.live.hand).length;
    game!.live.act(checkOrFold(game!.live.hand));
    turnEndsAt = null;
    return 0;
  }

  function count(): void {
    if (!table) return;
    const isSpoiler = game !== null && game.known.over && !game.live.isSeen;
    if (!isSpoiler) figures = new Map(table.people.map(({ id, chips, net }) => [id, { chips, net }]));
    if (game?.live.isSeen) tally(game.live.hand);
  }

  function tally(hand: HandState): void {
    if (counted === hand.config.id) return;
    counted = hand.config.id;
    known = { hands: known.hands + 1, seen: observed(known.seen, hand) };
  }

  /** The hand leaves the table, maybe before its end has been shown. If the end is known, the hand counts like any other. */
  function letGo(): void {
    if (game?.known.over) {
      if (!game.live.hand.over) onAction(game, game.known, false);
      tally(game.known);
    }
    [game, turnEndsAt, turnLeft] = [null, null, TURN_MS];
  }

  /* ---------------------------------------------------------------- */
  /* Hands                                                             */
  /* ---------------------------------------------------------------- */

  /** Brings a hand to the table: from its start, or as far as it is when most of it has gone by. */
  function put(hand: HandState, news: HandNews, seat: number): void {
    const isFromStart = actionsOf(hand).length <= NEWS_TO_WATCH;
    const others = news.seats.map((_, i) => botOf(news.seats[(seat + i) % news.seats.length])).slice(1);
    const coaching = new Coaching(hand.config.id, null, [], brain, run);
    const begun = isFromStart ? (handFor({ ...news, actions: [], board: [], shown: [] }, seat, hand.config.seats[0].hole) ?? hand) : hand;
    const own: Game = { live: new LiveHand(begun, isFromStart ? 'dealing' : 'at-rest', services()), coaching, others, known: hand, waiting: null, isOld: hand.over, forced: news.forced ?? [], answers: new Map(), timedOut: null };

    function services(): ConstructorParameters<typeof LiveHand>[2] {
      const dealer: Dealer = {
        next: (at) =>
          new Promise((resolve) => {
            const index = actionsOf(at).length;
            const answer = (now: HandState): void => {
              const action = actionsOf(now)[index];
              if (!action) return;
              own.waiting = null;
              resolve(action);
            };
            // The hand is only asked for once it stands on the table.
            own.waiting = answer;
            answer(own.known);
          }),
        answer(at, action) {
          const index = actionsOf(at).length;
          const move = { hand: at.config.id, index, word: wordFor(action) };
          if (index === own.timedOut) return say({ move });
          own.answers.set(index, move.word);
          say({ move, ...nowAwake() });
        },
        informed: (at) => ({ ...at, config: own.known.config }),
        isBot: (seat) => !others[seat - 1]?.person && seat > 0,
      };
      return { dealer, brain, clock, rng, pace: paceFor, onAction: (now, isByHero) => onAction(own, now, isByHero), wake: run };
    }

    letGo();
    game = own;
    if (begun.over) return onAction(own, begun, false);
    brain.syncCoach(begun, profilesOf(others));
    own.live.askNext();
  }

  /** What the table has done in the player's place, if they have not decided anything since. */
  function playedFor(own: Game, hand: HandState): Company['playedFor'] {
    const last = playsOf(own, hand).at(-1);
    if (!last?.isForced || (mine.move?.hand === hand.config.id && mine.move.index > last.index)) return null;
    return last.kind === 'fold' || last.kind === 'check' ? last.kind : null;
  }

  /** The decisions of the player in a hand. The same answer can have been on its way when the table gave it for them. */
  function playsOf({ answers, forced }: Game, { events }: HandState) {
    const actions = events.filter((event) => event.t === 'action').map(({ seat, action }, index) => ({ seat, action, index }));
    return actions
      .filter(({ seat }) => seat === HERO)
      .map(({ action, index }) => ({ kind: action.kind, index, isForced: forced.includes(index) && answers.get(index) !== wordFor(action) }));
  }

  function onAction(own: Game, hand: HandState, isByHero: boolean): void {
    const { coaching, others } = own;
    coaching.leaveOut(playsOf(own, hand).flatMap(({ isForced }, decision) => (isForced ? [decision] : [])));
    if (hand.over) return own.isOld ? void recall(own, hand) : finish(own, hand);
    brain.syncCoach(hand, profilesOf(others));
    if (isByHero && table?.setup.hints && !playedFor(own, hand)) coaching.judge(hand);
  }

  function finish({ coaching, others }: Game, hand: HandState): void {
    brain.syncCoach(coaching.finish(hand, clock.date()), profilesOf(others));
    coaching.keep(others, true);
    void coaching.examine();
  }

  /** The page was loaded again after the hand was over, so it may be in the history already. */
  async function recall(own: Game, hand: HandState): Promise<void> {
    const { coaching, others } = own;
    const record = await getHand(hand.config.id).catch(() => null);
    if (!record) return finish(own, hand);
    brain.syncCoach(coaching.recall(hand, record), profilesOf(others));
    void coaching.examine();
    run();
  }

  function follow(news: HandNews, secret: unknown): void {
    const seat = news.seats.findIndex(({ id }) => id === me);
    const dealt = readDealt(secret);
    if (seat < 0 || dealt?.hand !== news.id) {
      // The player is not in this hand, and the one before cannot go on if its end has got lost.
      if (game && game.known.config.id !== news.id && !game.known.over) letGo();
      return;
    }
    const hand = handFor(news, seat, dealt.hole);
    if (!hand) return;
    if (!game || !goesOn(game.live.hand, hand)) return put(hand, news, seat);
    [game.known, game.forced] = [hand, news.forced ?? []];
    game.waiting?.(hand);
  }

  /* ---------------------------------------------------------------- */

  let { level, units } = settings.get();
  const stopWatching = settings.subscribe(() => {
    const now = settings.get();
    if (now.level !== level || now.units !== units) {
      ({ level, units } = now);
      game?.coaching.reword();
    }
    run();
  });

  const nowAwake = (): Pick<PlayerNews, 'isAway' | 'awake'> => ({ isAway: false, awake: Math.max(clock.date(), mine.awake + 1) });

  const touch = (change: (live: LiveHand) => void): void => {
    if (!game) return;
    change(game.live);
    run();
  };

  send(mine);

  return {
    get: state.get,
    subscribe: state.subscribe,

    hear(shared, secret) {
      const news = readTableNews(shared);
      if (!news || isOver) return;
      [table, heardAt] = [news, clock.now()];
      if (news.hand) follow(news.hand, secret);
      run();
    },

    see(isConnected, isHostHere, isAsleep) {
      link = { isConnected, isHostHere, isAsleep };
      run();
    },

    comeBack() {
      say(nowAwake());
      run();
    },

    leave() {
      if (isOver) return;
      say({ isLeaving: true });
      stopWaiting();
      stopWatching();
      isOver = true;
      letGo();
      table = null;
      publish();
    },

    dispose() {
      stopWaiting();
      stopWatching();
      isOver = true;
    },

    act: (action) => touch((live) => live.act(action)),
    queue: (queued) => touch((live) => live.queue(queued)),
    skip: () => touch((live) => live.skip()),
    hint: () => touch((live) => table?.setup.hints && live.askHint()),

    next() {
      if (state.get().phase !== 'over' || !table?.hand) return;
      say({ ready: table.hand.id, ...nowAwake() });
      run();
    },

    open: () => Promise.reject(new Error('This table is already open.')),
    resume: () => Promise.resolve(),
    remember: () => brain.init(),
    park: () => {},
    retry: () => {},
    endPractice: () => {},
    rebuy: () => false,
  };
}

