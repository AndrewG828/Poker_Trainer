/** Helpers for the tests of this folder. Not part of the app. */
import type { BotDecision, Brain, BrainStatus, BrainTable, ChartIndex, ChartNode, DecisionFacts, Equity, HandFacts, SeatProfile, Tendency } from '@/brain/types';
import { decision, option } from '@/coach/testing';
import { seededRng, type Rng } from '@/poker/cards';
import { HERO, legal } from '@/poker/rules';
import { scriptOf, stateAt } from '@/poker/script';
import { play } from '@/poker/testing';
import type { Action, Card, HandState, Hole } from '@/poker/types';
import { wallet } from '@/store/bankroll';
import { deleteAll } from '@/store/history';
import { clearMemory } from '@/store/memory';
import { DEFAULT_SETTINGS, settings } from '@/store/settings';
import type { TableSetup } from '@/store/types';
import { NEW_WALLET } from '@/store/wallet';
import type { Clock } from './clock';
import { decisionsIn } from './coaching';
import { createSession } from './session';
import type { Session, SessionPhase, SessionState } from './types';

/* ------------------------------------------------------------------ */
/* Time                                                                */
/* ------------------------------------------------------------------ */

/** Everything that waits for a promise gets its turn. */
export const settle = (): Promise<void> => new Promise((done) => setImmediate(done));

const START = 1_766_000_000_000;

/** A clock that stands still until somebody turns it. */
export class VirtualClock implements Clock {
  /** The page is gone. */
  isStopped = false;
  private time = 0;
  private readonly timers = new Set<{ readonly at: number; readonly call: () => void }>();

  constructor(private readonly start = START) {}

  now = (): number => (this.isStopped ? -Infinity : this.time);
  date = (): number => this.start + this.time;

  /** What it returns tells whether there was still something to stop. */
  after = (ms: number, call: () => void): (() => boolean) => {
    const timer = { at: this.time + ms, call };
    this.timers.add(timer);
    return () => this.timers.delete(timer);
  };

  /** From now on nothing is ever due. */
  stop(): void {
    this.isStopped = true;
    this.timers.clear();
  }

  /** Lets that much time pass, with everything that happens in it. */
  async pass(ms: number): Promise<void> {
    const until = this.time + ms;
    await settle();
    for (let next = this.next(); next && next.at <= until; next = this.next()) {
      this.timers.delete(next);
      this.time = Math.max(this.time, next.at);
      next.call();
      await settle();
    }
    this.time = until;
  }

  /** The device sleeps for that long. What was due in the meantime comes all at once, and late. */
  sleep(ms: number): void {
    this.time += ms;
    for (let next = this.next(); next && next.at <= this.time; next = this.next()) {
      this.timers.delete(next);
      next.call();
    }
  }

  /** Lets time pass until it is so. Fails when nothing is left to wait for, or after `most` ms. */
  async until(isSo: () => boolean, most = 300_000): Promise<void> {
    const limit = this.time + most;
    await settle();
    while (!isSo()) {
      const next = this.next();
      if (!next) throw new Error('Nothing is going to happen any more.');
      if (next.at > limit) throw new Error(`Still not so after ${most} ms.`);
      await this.pass(Math.max(0, next.at - this.time));
    }
  }

  private next(): { readonly at: number; readonly call: () => void } | undefined {
    return [...this.timers].reduce<{ readonly at: number; readonly call: () => void } | undefined>(
      (first, timer) => (first && first.at <= timer.at ? first : timer),
      undefined,
    );
  }
}

/* ------------------------------------------------------------------ */
/* The brain                                                           */
/* ------------------------------------------------------------------ */

export type Question = 'init' | 'decide' | 'equity' | 'hint' | 'review' | 'exportMemory' | 'importMemory';

interface Note {
  readonly what: Question | 'sync' | 'syncBots' | 'syncCoach';
  readonly at: number;
  readonly hand?: HandState;
  readonly board?: readonly Card[];
  readonly table?: BrainTable;
  readonly counts?: boolean;
}

/** "f" fold, "x" check, "c" call, "a" all-in, or the total to bet or raise to. */
export const actionFor = (state: HandState, word: string): Action => scriptOf(play(state, word)).actions.at(-1)!;

const checkOrCall = (state: HandState): Action => {
  const { check, call } = legal(state)!;
  return (check ?? call)!;
};

/** Facts about one decision of the hero, which cost this many cents. */
function factsAbout(state: HandState, index: number, cost: number): DecisionFacts {
  const before = stateAt(scriptOf(state), index);
  const { toCall, fold } = legal(before)!;
  const { bb, seats } = before.config;
  const event = state.events.flatMap((e, i) => (e.t === 'action' && e.seat === HERO ? [i] : []))[index];
  const made = event === undefined ? undefined : state.events[event];
  const action = made?.t === 'action' ? made.action : checkOrCall(before);
  const isFold = action.kind === 'fold';
  const isFine = cost === 0;
  const other = isFold ? checkOrCall(before) : fold!;
  return decision({
    index,
    event: event ?? state.events.length,
    street: before.street,
    board: before.board,
    hole: seats[HERO].hole,
    bb,
    pot: before.pot,
    toCall,
    options: [
      option(action.kind, { to: action.to, freq: isFine ? 1 : 0, ev: isFold ? 0 : isFine ? bb : -cost }),
      option(other.kind, { to: other.to, freq: isFine ? 0 : 1, ev: isFold ? (isFine ? -bb : cost) : 0 }),
    ],
    chosen: event === undefined ? -1 : 0,
  });
}

/**
 * A brain that does what the test says. Like the real one it answers late, answers
 * a question about a hand only once, and may fail.
 */
export class StandIn implements Brain {
  /** Everything it was told and asked. */
  readonly notes: Note[] = [];
  seats: readonly SeatProfile[] = [];
  exploit = 1;
  memory = 'nothing';

  /** What a bot does. */
  decideFor: (state: HandState) => Action = checkOrCall;
  /** ms until the answer comes. */
  lag: (question: Question) => number = () => 0;
  fails: (question: Question) => boolean = () => false;
  /** What a decision of the hero cost, in cents. */
  costOf: (index: number, state: HandState) => number = () => 0;
  /** What the coach says an all-in was worth. */
  allInEv: HandFacts['allInEv'] = null;

  private readonly reviews = new Map<string, symbol>();
  private isReady = false;

  constructor(private readonly clock: VirtualClock) {}

  asked(what: Note['what']): readonly Note[] {
    return this.notes.filter((note) => note.what === what);
  }

  private note(what: Note['what'], about: Omit<Note, 'what' | 'at'> = {}): void {
    this.notes.push({ what, at: this.clock.now(), ...about });
  }

  private async answer(question: Question): Promise<void> {
    // Like the real one, it starts by itself when somebody asks too early.
    if (question !== 'init' && !this.isReady) await this.init();
    const ms = this.lag(question);
    if (ms > 0) await new Promise<void>((done) => this.clock.after(ms, done));
    // Whoever is gone hears nothing any more. Otherwise that page would play on, for the money of the next one.
    if (this.clock.isStopped) await new Promise<never>(() => {});
    if (this.fails(question)) throw new Error(`The engine failed at "${question}".`);
  }

  async init(onStatus?: (s: BrainStatus) => void, table?: BrainTable): Promise<void> {
    this.note('init', { table });
    onStatus?.({ ready: false, progress: 0.5, error: null });
    await this.answer('init');
    this.isReady = true;
    onStatus?.({ ready: true, progress: 1, error: null });
  }

  sync(hand: HandState, seats: readonly SeatProfile[], counts = true): void {
    this.note('sync', { hand, counts });
    this.seats = seats;
  }

  syncBots(hand: HandState, _seats: readonly SeatProfile[], counts = true): void {
    this.note('syncBots', { hand, counts });
  }

  syncCoach(hand: HandState, seats: readonly SeatProfile[]): void {
    this.note('syncCoach', { hand });
    this.seats = seats;
  }

  async decide(hand: HandState): Promise<BotDecision> {
    this.note('decide', { hand });
    await this.answer('decide');
    const action = this.decideFor(hand);
    return { action, mix: [{ action, freq: 1 }], source: 'solver', ms: 0, lean: null };
  }

  async equity(holes: readonly Hole[], board: readonly Card[]): Promise<readonly Equity[]> {
    this.note('equity', { board });
    await this.answer('equity');
    return holes.map(() => ({ equity: 1 / holes.length, win: 1 / holes.length, tie: 0 }));
  }

  async hint(hand: HandState): Promise<DecisionFacts> {
    this.note('hint', { hand });
    await this.answer('hint');
    return factsAbout(hand, decisionsIn(hand), 0);
  }

  async review(hand: HandState, onDecision?: (d: DecisionFacts, done: number, total: number) => void): Promise<HandFacts> {
    this.note('review', { hand });
    const { id } = hand.config;
    const mine = Symbol();
    this.reviews.set(id, mine);
    const total = decisionsIn(hand);
    const decisions: DecisionFacts[] = [];
    for (let index = 0; index < total; index++) {
      await this.answer('review');
      if (this.reviews.get(id) !== mine) throw new Error('Asked again.');
      const facts = factsAbout(hand, index, this.costOf(index, hand));
      decisions.push(facts);
      onDecision?.(facts, index + 1, total);
    }
    return { handId: id, decisions, luck: [], allInEv: this.allInEv };
  }

  async exportMemory(): Promise<string> {
    this.note('exportMemory');
    await this.answer('exportMemory');
    return this.memory;
  }

  async importMemory(memory: string): Promise<void> {
    this.note('importMemory');
    await this.answer('importMemory');
    this.memory = memory;
  }

  setExploit(strength: number): void {
    this.exploit = strength;
  }

  chartIndex = (): Promise<ChartIndex> => Promise.reject(new Error('Not needed here.'));
  chart = (): Promise<ChartNode> => Promise.reject(new Error('Not needed here.'));
  tendencies = (): Promise<readonly Tendency[]> => Promise.resolve([]);
  dispose(): void {}
}

/* ------------------------------------------------------------------ */
/* A page with a table on it                                           */
/* ------------------------------------------------------------------ */

/** As on the very first visit. */
export async function forgetEverything(): Promise<void> {
  wallet.restore(NEW_WALLET, []);
  clearMemory();
  settings.set(DEFAULT_SETTINGS);
  await deleteAll();
}

const SETUP: TableSetup = { players: 2, bb: 200, depth: 100, opponents: 'adaptive', freshStacks: false };

const RESTING: readonly SessionPhase[] = ['your-turn', 'over', 'broke', 'closed'];

/** One visit: a session with a clock and luck of its own. */
export class Visit {
  readonly session: Session;
  /** How many calls the session has ordered from the clock and not had yet. */
  waiting = 0;

  constructor(
    brain: Brain,
    readonly clock: VirtualClock,
    rng: Rng,
  ) {
    const { now, date } = clock;
    const after: Clock['after'] = (ms, call) => {
      this.waiting++;
      const stop = clock.after(ms, () => {
        this.waiting--;
        call();
      });
      return () => {
        if (stop()) this.waiting--;
      };
    };
    this.session = createSession({ brain, clock: { now, date, after }, rng });
  }

  get state(): SessionState {
    return this.session.get();
  }

  /** Everything the interface gets to see from now on, with the time. */
  watch(): { readonly at: number; readonly state: SessionState }[] {
    const seen = [{ at: this.clock.now(), state: this.state }];
    this.session.subscribe(() => seen.push({ at: this.clock.now(), state: this.state }));
    return seen;
  }

  /** Lets the others play until the player has something to do. */
  async rest(): Promise<void> {
    await this.clock.until(() => RESTING.includes(this.state.phase) || this.state.loading?.error != null);
  }

  /** The player acts, see `actionFor`. */
  say(word: string): void {
    this.session.act(actionFor(this.state.hand!, word));
  }

  /** Closes the page without a word. Returns the clock of the next one, a minute later. */
  async close(): Promise<VirtualClock> {
    const later = new VirtualClock(this.clock.date() + 60_000);
    this.clock.stop();
    await settle();
    return later;
  }
}

/** A visit with a brain that does what the test says. */
export class Page extends Visit {
  readonly brain: StandIn;

  constructor(clock = new VirtualClock(), rng: Rng = seededRng(clock.date())) {
    const brain = new StandIn(clock);
    super(brain, clock, rng);
    this.brain = brain;
  }

  /** What the bots are going to say, one after the other. After that they check or call. */
  bots(...words: readonly string[]): void {
    const left = [...words];
    this.brain.decideFor = (hand) => {
      const word = left.shift();
      return word ? actionFor(hand, word) : checkOrCall(hand);
    };
  }

  async reload(): Promise<Page> {
    return new Page(await this.close());
  }
}

/** Opens tables until one has a first hand like this. The cards are being dealt, and the bots are going to say these words. */
export async function sitDown(
  setup: Partial<TableSetup> = {},
  isWanted: (hand: HandState) => boolean = () => true,
  words: readonly string[] = [],
): Promise<Page> {
  const money = wallet.state.get();
  for (let seed = 1; seed < 500; seed++) {
    // As if there had never been a table at this time: the store does not open one again that was closed.
    wallet.restore(money, []);
    const page = new Page(new VirtualClock(START + seed * 1000));
    page.bots(...words);
    await page.session.open({ ...SETUP, ...setup });
    await settle();
    if (isWanted(page.state.hand!)) return page;
  }
  throw new Error('No such hand in 500 tries.');
}
