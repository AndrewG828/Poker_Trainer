/**
 * The table session: the open table, the hand on it and, in front of that, a
 * practice hand. `types.ts` describes what the interface gets to see of it.
 *
 * There is one loop. `run` does everything that is due, sets one timer for the
 * next thing and publishes the result. Every tap and every answer changes
 * something and then calls `run`, so it does not matter in which order they come.
 */
import type { Brain, BrainStatus, DecisionFacts } from '@/brain/types';
import { secureRng, type Rng } from '@/poker/cards';
import { formatMoney } from '@/poker/format';
import { act, createHand, legal } from '@/poker/rules';
import { replay, scriptOf, stateAt } from '@/poker/script';
import type { Cents, HandState } from '@/poker/types';
import { bankroll, buyIn, cashOut } from '@/store/bankroll';
import { createStore, shallowEqual } from '@/store/createStore';
import { getHand } from '@/store/history';
import { clearMemory, loadMemory, saveMemory } from '@/store/memory';
import { closedElsewhere } from '@/store/otherTabs';
import { clearSession, loadSession, savedSession, saveSession } from '@/store/session';
import { settings } from '@/store/settings';
import { systemClock, type Clock } from './clock';
import { Coaching, decisionsIn } from './coaching';
import { checkOrFold, LiveHand } from './liveHand';
import { pace, type Pace } from './pacing';
import { buyInOf, chipsOf, deal, HERO, newTable, nextStacks, profilesOf, rated, readTable, settled, withStacks, type Table } from './table';
import type { Session, SessionState } from './types';

interface SessionOptions {
  readonly brain: Brain;
  readonly clock?: Clock;
  readonly rng?: Rng;
}

/** A hand on the table, with what the coach says about it. */
interface Played {
  readonly live: LiveHand;
  readonly coaching: Coaching;
  /** Null for a hand that counts. */
  readonly practice: SessionState['practice'];
}

const CLOSED: Omit<SessionState, 'pace'> = {
  phase: 'closed',
  loading: null,
  setup: null,
  bots: [],
  seen: {},
  hand: null,
  view: null,
  legal: null,
  queued: null,
  runout: null,
  hint: null,
  live: [],
  review: null,
  reviewing: null,
  practice: null,
  skipping: false,
  hands: 0,
  net: 0,
  lossBb: 0,
};

const nothing = (): void => {};

export function createSession({ brain, clock = systemClock, rng = secureRng() }: SessionOptions): Session {
  /** Always exactly what is saved. */
  let table: Table | null = null;
  /** The hand that counts, running or over. */
  let game: Played | null = null;
  let practice: Played | null = null;
  let loading: BrainStatus | null = null;
  /** The totals as the player knows them: a hand counts once its end has been seen. */
  let known: Pick<SessionState, 'hands' | 'net' | 'seen'> = CLOSED;
  /** Hands of this table that are over, while what they have cost is not part of the totals yet. */
  const unrated = new Set<Played>();

  const current = (): Played | null => practice ?? game;

  /* ---------------------------------------------------------------- */
  /* What the interface sees                                           */
  /* ---------------------------------------------------------------- */

  const paces = new Map<boolean, Pace>();
  /** The same object for as long as the times are the same. */
  function paceFor(isSkipping: boolean): Pace {
    const before = paces.get(isSkipping);
    const now = pace(settings.get(), isSkipping);
    if (before && shallowEqual(before, now)) return before;
    paces.set(isSkipping, now);
    return now;
  }

  const isBroke = (of: Table): boolean => nextStacks(of, bankroll.get().balance)[HERO] === 0;

  function phaseOf(of: Table): SessionState['phase'] {
    if (loading) return 'loading';
    const phase = current()?.live.phase ?? 'over';
    return phase === 'over' && !practice && isBroke(of) ? 'broke' : phase;
  }

  function look(): SessionState {
    if (!table) return { ...CLOSED, pace: paceFor(false) };
    const played = current();
    const live = played?.live;
    const phase = phaseOf(table);
    // Any earlier, a review would tell how the hand ends.
    const coaching = phase === 'over' || phase === 'broke' ? played?.coaching : undefined;
    return {
      phase,
      loading,
      setup: table.setup,
      bots: table.bots,
      seen: known.seen,
      hand: live?.hand ?? null,
      view: live?.view ?? null,
      pace: live?.pace ?? paceFor(false),
      legal: phase === 'your-turn' ? (live?.legal ?? null) : null,
      queued: live?.queued ?? null,
      runout: live?.runout ?? null,
      hint: live?.hint ?? null,
      live: played?.coaching.live ?? CLOSED.live,
      review: coaching?.review ?? null,
      reviewing: coaching?.reviewing ?? null,
      practice: played?.practice ?? null,
      skipping: live?.isSkipping ?? false,
      hands: known.hands,
      net: known.net,
      lossBb: table.totals.lossBb,
    };
  }

  const state = createStore<SessionState>({ ...CLOSED, pace: paceFor(false) });

  function publish(): void {
    const next = look();
    if (!shallowEqual(next, state.get())) state.set(next);
  }

  /* ---------------------------------------------------------------- */
  /* The loop                                                          */
  /* ---------------------------------------------------------------- */

  let stopWaiting = nothing;

  function run(): void {
    stopWaiting();
    const wait = loading ? null : (current()?.live.advance() ?? null);
    stopWaiting = wait === null ? nothing : clock.after(wait, run);
    count();
    publish();
  }

  /** The totals follow the picture, and the coach. */
  function count(): void {
    if (!table) return;
    if (game?.live.isSeen) known = { hands: table.hands, net: table.totals.net, seen: table.totals.seen };
    for (const played of unrated) {
      const { live, coaching } = played;
      if (!live.isSeen || coaching.cost === null) continue;
      unrated.delete(played);
      save(rated(table, live.hand.config.number, coaching.cost));
    }
  }

  /** The table that is on its way to the store. News of other pages may come with it, and then the store changes twice. */
  let saving: Table | null = null;
  /** A hand that was over first on another page. It is played to its end here, but it does not count. */
  let outrun: Played | null = null;

  /**
   * With every step the store also takes in what other pages have done to the money. If one of them has closed this
   * table or replaced everything, or if there is not enough left for it, the store goes on without it. Then its chips
   * are worth nothing, and it closes right there, in the middle of what is going on.
   */
  function closeIfReplaced(): void {
    const saved = savedSession.get();
    if (!table || saved === table || (saving && saved === saving)) return;
    if (saved?.startedAt === table.startedAt && table.script) outrun = game;
    else close();
  }
  savedSession.subscribe(closeIfReplaced);
  // The player is told at once that this table is closed. Then no hand may go on there.
  closedElsewhere.subscribe(close);

  /** False when there is no table any more. */
  function save(next: Table): boolean {
    const wasOpen = table !== null;
    saving = next;
    saveSession(next);
    saving = null;
    if (wasOpen && !table) return false;
    table = next;
    closeIfReplaced();
    return table === next;
  }

  /** Brings chips from the bank, or takes some off the table. False when the bank cannot pay or there is no table any more. */
  function bring(chips: Cents): boolean {
    if (chips <= 0) return chips === 0 || cashOut(-chips);
    if (!buyIn(chips)) return false;
    if (table) return true;
    // Only on the way to the bank it has turned out that the table is closed.
    cashOut(chips);
    return false;
  }

  /* ---------------------------------------------------------------- */
  /* Hands                                                             */
  /* ---------------------------------------------------------------- */

  let lastStamp = 0;
  /** The time as a number that never comes twice, to tell tables and practice hands apart. */
  function stamp(): number {
    lastStamp = Math.max(clock.date(), lastStamp + 1);
    return lastStamp;
  }

  /** A hand for the table. With `from` it is for practice and starts at this decision, about which the coach has said something `before`. */
  function put(hand: HandState, start: 'at-rest' | 'dealing', from: number | null = null, before: readonly DecisionFacts[] = []): Played {
    const { id } = hand.config;
    const coaching = new Coaching(from === null ? id : `${id}-${stamp().toString(36)}`, from, before, brain, run);
    const played: Played = {
      live: new LiveHand(hand, start, {
        brain: {
          decide: (state) => brain.decide(state),
          equity: (holes, board) => brain.equity(holes, board),
          hint: (state) => coaching.hint(state),
        },
        clock,
        rng,
        pace: paceFor,
        onAction: (now, isByHero) => onAction(played, now, isByHero),
        wake: run,
      }),
      coaching,
      practice: from === null ? null : { decision: from },
    };
    return played;
  }

  /** The rules have moved on. The money and the brain know at once, long before it can be seen. */
  function onAction(played: Played, hand: HandState, isByHero: boolean): void {
    if (hand.over) return finish(played, hand);
    if (!table || (!played.practice && !save({ ...table, script: scriptOf(hand) }))) return;
    brain.sync(hand, profilesOf(table.bots), !played.practice);
    if (isByHero) played.coaching.judge(hand);
  }

  /** The hand is over. `decided` is how far the player has really played it. */
  function finish(played: Played, hand: HandState, decided = hand): void {
    const before = table;
    if (!before) return;
    const after = settled(before, hand);
    if (!played.practice && !save(after)) return;
    const isOutrun = played === outrun;
    // The money has the result of the other page, and so has the history.
    if (isOutrun && !save({ ...before, stacks: after.stacks, script: null, lastHand: null })) return;
    brain.sync(decided, profilesOf(before.bots), !played.practice);
    const { coaching } = played;
    coaching.finish(hand, clock.date(), decided);
    if (!isOutrun) coaching.keep(before.bots);
    void coaching.examine();
    if (played.practice || isOutrun) return;
    unrated.add(played);
    // Until the old notes are loaded, the new ones must not replace them.
    if (hasMemory) brain.exportMemory().then(saveMemory, nothing);
  }

  function dealNext(): void {
    if (!table || isBroke(table)) return;
    const stacks = nextStacks(table, bankroll.get().balance);
    if (!bring(stacks[HERO] - table.stacks[HERO])) return;
    const next = deal(withStacks(table, stacks), rng);
    const hand = createHand(next.config);
    const played = put(hand, 'dealing');
    table = next.table;
    game = played;
    onAction(played, hand, false);
    played.live.askBot();
  }

  /* ---------------------------------------------------------------- */
  /* Coming and going                                                  */
  /* ---------------------------------------------------------------- */

  /** Takes up the saved table. The brain is not needed for that. */
  function takeUp(): boolean {
    const saved = loadSession();
    if (!saved) return false;
    table = readTable(saved);
    lastStamp = Math.max(lastStamp, table.startedAt);
    known = { hands: table.hands, net: table.totals.net, seen: table.totals.seen };
    game = saved.script && put(replay(saved.script), 'at-rest');
    return true;
  }

  /** Between two hands, the last one is still on the table. */
  async function recall(): Promise<void> {
    const of = table;
    if (!of?.lastHand || game) return;
    const record = await getHand(of.lastHand);
    if (!record || table !== of) return;
    const hand = replay(record.script);
    game = put(hand, 'at-rest');
    game.coaching.recall(hand, record);
    if (of.totals.rated < of.handNumber) unrated.add(game);
    run();
  }

  let hasMemory = false;
  let remembering: Promise<void> | null = null;
  /** The bots hear once what they knew about the player on earlier visits. They have to be there already. */
  function remind(): Promise<void> {
    return (remembering ??= (async () => {
      const memory = loadMemory();
      if (memory !== null) await brain.importMemory(memory).catch(clearMemory);
      hasMemory = true;
    })());
  }

  /** The table whose brain is being loaded, as a token: whoever has waited looks whether it is still the same. */
  let starting: object | null = null;

  /** Loads the brain, then goes on where the table is. */
  async function start(): Promise<void> {
    const own = {};
    starting = own;
    const tell = (status: BrainStatus): void => {
      if (starting !== own) return;
      loading = status;
      publish();
    };
    tell({ ready: false, progress: 0, error: null });
    try {
      await Promise.all([recall(), brain.init(tell, table?.setup).then(remind)]);
    } catch (error) {
      tell({ ready: false, progress: 0, error: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (starting !== own || !table) return;
    starting = loading = null;
    if (game) {
      const { hand } = game.live;
      // Of a finished hand the bots only have to hear who is sitting here. They have learned from it before.
      brain.sync(hand.over ? createHand(hand.config) : hand, profilesOf(table.bots), !hand.over);
      game.live.askBot();
      void game.coaching.examine();
    } else {
      dealNext();
      // No chips for another hand, and the last one is no longer in the history: there is nothing to come back to.
      if (table && !game) return leave();
    }
    run();
  }

  /** Throws the player's cards away, and the bots finish the hand in the simplest way. */
  function foldUp(): void {
    if (!table || !game) return;
    const { hand } = game.live;
    const isHeroNext = hand.toAct === HERO;
    // Out of turn nobody can fold. Such a hand stays unfinished, so it is not part of the history.
    if (hand.over || (!isHeroNext && !hand.players[HERO].folded)) return;
    let end = isHeroNext ? act(hand, legal(hand)!.fold!) : hand;
    while (!end.over) end = act(end, checkOrFold(end));
    finish(game, end, hand);
  }

  function leave(): void {
    if (!table && !takeUp()) return;
    foldUp();
    if (table) cashOut(chipsOf(table));
    clearSession();
    close();
  }

  /** There is no table any more. Whatever is still on its way for it will find nobody. */
  function close(): void {
    table = game = practice = loading = starting = null;
    unrated.clear();
    known = CLOSED;
    run();
  }

  /* ---------------------------------------------------------------- */
  /* Settings                                                          */
  /* ---------------------------------------------------------------- */

  let { level, units } = settings.get();
  brain.setExploit(settings.get().exploit);
  settings.subscribe(() => {
    const now = settings.get();
    brain.setExploit(now.exploit);
    if (now.level !== level || now.units !== units) {
      ({ level, units } = now);
      game?.coaching.reword();
      practice?.coaching.reword();
    }
    run();
  });

  /* ---------------------------------------------------------------- */

  const isBetweenHands = (): boolean => state.get().phase === 'over' || state.get().phase === 'broke';

  /** Lets the player do something to the hand on the table. */
  const touch = (change: (live: LiveHand) => void): void => {
    const played = current();
    if (!played || loading) return;
    change(played.live);
    run();
  };

  return {
    get: state.get,
    subscribe: state.subscribe,

    /** Resolves as soon as the table is there. Loading goes on after that. */
    async open(setup) {
      const price = buyInOf(setup);
      // What is saved counts, not what lies here: the chips of a hand that was over first on another page are in the bank already.
      const saved = savedSession.get();
      const money = bankroll.get().balance + (saved ? chipsOf(saved) : 0);
      const refusal = new Error(`You need ${formatMoney(price)} to sit down here, and you have ${formatMoney(money)}.`);
      if (money < price) throw refusal;
      leave();
      if (!buyIn(price)) throw refusal;
      save(newTable(setup, stamp(), rng));
      void start();
    },

    async resume() {
      if (table ? loading?.error != null : takeUp()) void start();
    },

    leave,
    remember: () => brain.init().then(remind),

    act: (action) => touch((live) => live.act(action)),
    queue: (queued) => touch((live) => live.queue(queued)),
    skip: () => touch((live) => live.skip()),
    hint: () => touch((live) => live.askHint()),

    next() {
      if (state.get().phase !== 'over') return;
      practice = null;
      dealNext();
      run();
    },

    retry(decision) {
      const played = current();
      // To the brain both are the same hand, so it has to be done with the first one.
      if (!table || !played?.coaching.review || !isBetweenHands()) return;
      const { hand } = played.live;
      if (!Number.isInteger(decision) || decision < 0 || decision >= decisionsIn(hand)) return;
      const again = stateAt(scriptOf(hand), decision);
      practice = put(again, 'at-rest', decision, played.coaching.upTo(decision));
      brain.sync(again, profilesOf(table.bots), false);
      run();
    },

    endPractice() {
      practice = null;
      run();
    },

    rebuy() {
      if (!table || practice || !isBetweenHands()) return false;
      const full = buyInOf(table.setup);
      const missing = full - table.stacks[HERO];
      if (missing > 0) {
        if (!bring(missing)) return false;
        save(withStacks(table, table.stacks.with(HERO, full)));
      }
      run();
      return true;
    },
  };
}
