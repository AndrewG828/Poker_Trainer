/**
 * The coach's thinking: follows every hand from the player's side, always
 * against balanced opponents, and works out what each option was worth.
 *
 * It starts while the hand is still being played, so most of the work is done
 * when the player wants to see it. Before the flop, and with more than two
 * players after it, every decision is looked at when it comes up. With two
 * players the solver keeps the whole street, and all decisions on it are read
 * off once the street is over and the solution is at its best.
 */
import { act, createHand } from '@/poker/rules';
import type { Action, Card, HandState, Hole, Street } from '@/poker/types';
import { viewAt } from '@/poker/view';
import type { Engine, RawFacts } from './engine';
import { allInValue, decisionFacts } from './facts';
import { continues, isSameAction, publicPart, startHand, type PublicHand } from './hand';
import { Loop, Pace } from './loop';
import { fromEngineSeat, isOffPolicy, playerNumber, toEngineSeat } from './seats';
import type { DecisionFacts, Equity, HandFacts, LuckPoint, SeatProfile, Tier } from './types';

const HERO = 0;

/** Somebody else's action needs this share of the usual work before the hand can move on (see `bots.ts`). */
const LEAST_WORK = 0.4;
/** After this long a hint shows what is known so far, if this share of the work is done. */
export const LONGEST_HINT_MS = 1800;
const LEAST_HINT_WORK = 0.2;

/** What the engine is told about, in the order of `PublicHand.moves`. */
type Move =
  | { readonly event: number; readonly action: Action; readonly before: HandState }
  | { readonly event: number; readonly cards: readonly Card[]; readonly street: Street };

/** One decision of the player. */
interface Decision {
  readonly before: HandState;
  readonly event: number;
  readonly action: Action;
  /** How many actions of the same street came before it. */
  readonly upto: number;
  facts: DecisionFacts | null;
}

interface Answer<T> {
  readonly resolve: (value: T) => void;
  readonly reject: (error: unknown) => void;
}

/** A hand and how far it has been worked through. */
interface Case {
  state: HandState;
  hand: PublicHand;
  moves: readonly Move[];
  /** Moves the engine has seen, or -1 before it starts. */
  seen: number;
  /** Actions on the current street. */
  inStreet: number;
  readonly decisions: Decision[];
  /** The player's chances against the ranges at the start of each street. */
  readonly luck: { readonly street: Street; readonly rivals: readonly number[]; readonly vsRange: number }[];
  /** The player has folded, or everybody else has. */
  isDecided: boolean;
  review: (Answer<HandFacts> & { readonly onDecision: OnDecision }) | null;
  hint: (Answer<DecisionFacts> & { readonly asked: number }) | null;
}

type OnDecision = (facts: DecisionFacts, done: number, total: number) => void;

export class Analyst {
  /** The first one is being worked on. */
  private cases: Case[] = [];
  private readonly styles = new Map<string, SeatProfile['style']>();
  private readonly pace: Pace;
  private readonly loop = new Loop(
    () => this.step(),
    (error) => this.fail(error),
  );

  constructor(
    private readonly engine: Engine,
    private readonly now: () => number,
  ) {
    this.pace = new Pace(now);
  }

  see(state: HandState, seats: readonly SeatProfile[]): void {
    for (const { id, style } of seats) this.styles.set(id, style);
    this.caseOf(state);
    this.loop.wake();
  }

  /** The player's decision right now. */
  hint(state: HandState): Promise<DecisionFacts> {
    const one = this.caseOf(state);
    one.hint?.reject(new Error('Asked again.'));
    const answer = new Promise<DecisionFacts>((resolve, reject) => {
      one.hint = { resolve, reject, asked: this.now() };
    });
    this.loop.wake();
    return answer;
  }

  /** All decisions of the player so far, usually of a finished hand. */
  review(state: HandState, onDecision: OnDecision): Promise<HandFacts> {
    const one = this.caseOf(state);
    one.review?.reject(new Error('Asked again.'));
    const answer = new Promise<HandFacts>((resolve, reject) => {
      one.review = { resolve, reject, onDecision };
    });
    const ready = one.decisions.flatMap((d) => (d.facts ? [d.facts] : []));
    ready.forEach((facts, i) => onDecision(facts, i + 1, decisionsIn(state)));
    this.loop.wake();
    return answer;
  }

  odds(holes: readonly Hole[], board: readonly Card[]): Equity[] {
    return this.engine.odds(holes, board);
  }

  /** The case for this hand, brought up to date. */
  private caseOf(state: HandState): Case {
    // Everybody counts as balanced here, whatever their real style is.
    const hand = publicPart(state, state.config.seats.map(({ id }) => ({ id, style: 'gto' })));
    const known = this.cases.find((c) => (c.seen < 0 ? c.hand.id === hand.id : continues(hand, c.hand, c.seen)));
    const now = { state, hand, moves: movesOf(state) };
    if (known) return Object.assign(known, now);
    const fresh: Case = { ...now, seen: -1, inStreet: 0, decisions: [], luck: [], isDecided: false, review: null, hint: null };
    this.cases.push(fresh);
    return fresh;
  }

  private fail(error: unknown): void {
    const { cases } = this;
    this.cases = [];
    for (const { review, hint } of cases) {
      review?.reject(error);
      hint?.reject(error);
    }
  }

  /* ---------------------------------------------------------------- */
  /* One slice of work                                                 */
  /* ---------------------------------------------------------------- */

  private step(): boolean {
    const { engine } = this;
    // Hands nobody waits for any more make room for the next one.
    while (this.cases.length > 1 && !this.cases[0].review && !this.cases[0].hint) this.cases.shift();
    const [one] = this.cases;
    if (!one) return false;
    if (one.seen < 0) this.begin(one);
    else if (!one.isDecided && one.seen < one.moves.length) this.follow(one, one.moves[one.seen]);
    else if (one.hint) this.answerHint(one, one.hint);
    else if (one.review || one.isDecided || one.state.over) {
      if (!this.readStreet(one)) return true;
      if (one.review) this.finish(one, one.review);
      return this.cases.length > 1;
    } else {
      // The player is thinking: get ahead.
      if (engine.toAct < 0 || engine.isReady()) return false;
      this.pace.slice(engine, engine.enough());
    }
    return true;
  }

  private begin(one: Case): void {
    // The same hand always gets the same review.
    startHand(this.engine, one.hand, Number(BigInt.asUintN(32, playerNumber(one.hand.id))));
    this.engine.keep(holeOf(one));
    one.seen = 0;
  }

  private follow(one: Case, move: Move): void {
    const { engine } = this;
    if ('cards' in move) {
      if (!this.readStreet(one)) return;
      if (move.street === 1) this.noteLuck(one, 0, move.event);
      engine.deal(move.cards);
      one.inStreet = 0;
      one.seen++;
      this.noteLuck(one, move.street, move.event);
      return;
    }
    const { before, action, event } = move;
    const isHero = before.toAct === HERO;
    const isPreflop = before.street === 0;
    const isLastLook = isHero && (isPreflop || engine.focuses);
    const needsAll = isPreflop || isLastLook;
    if (!engine.isReady(isLastLook ? action : null) && (needsAll || engine.done < LEAST_WORK)) {
      this.pace.slice(engine, engine.enough(needsAll ? 1 : LEAST_WORK));
      return;
    }
    if (isHero) {
      const decision: Decision = { before, event, action, upto: one.inStreet, facts: null };
      one.decisions.push(decision);
      if (isLastLook) this.explain(one, decision, engine.facts(holeOf(one), null, action));
    }
    // From here on there is nothing left to win or lose for the player.
    one.isDecided = rivalsAt(one.state, event + 1).length === 0;
    if (one.isDecided && isPreflop) this.noteLuck(one, 0, event);
    engine.act(action);
    one.inStreet++;
    one.seen++;
  }

  /** Reads off the decisions of the current street. False if the solution needed more work first. */
  private readStreet(one: Case): boolean {
    const open = one.decisions.filter((d) => !d.facts);
    if (open.length === 0) return true;
    const { engine } = this;
    if (engine.done < 1) {
      this.pace.slice(engine, engine.enough());
      return false;
    }
    for (const decision of open) this.explain(one, decision, engine.facts(holeOf(one), decision.upto, null));
    return true;
  }

  private explain(one: Case, decision: Decision, raw: RawFacts | null): void {
    if (!raw) throw new Error('The engine does not know this decision.');
    const { before, event, action } = decision;
    decision.facts = this.translate(before, raw, { index: one.decisions.indexOf(decision), event, chosen: optionFor(raw, action) });
    one.review?.onDecision(decision.facts, one.decisions.filter((d) => d.facts).length, decisionsIn(one.state));
  }

  private answerHint(one: Case, hint: NonNullable<Case['hint']>): void {
    const { engine } = this;
    const { state } = one;
    if (state.toAct !== HERO) {
      one.hint = null;
      hint.reject(new Error('It is not the player who has to act.'));
      return;
    }
    const isLate = this.now() - hint.asked > LONGEST_HINT_MS && engine.done >= LEAST_HINT_WORK;
    if (!engine.isReady() && !isLate) {
      this.pace.slice(engine, engine.enough());
      return;
    }
    const raw = engine.facts(holeOf(one), null, null);
    if (!raw) throw new Error('The engine does not know this decision.');
    one.hint = null;
    hint.resolve(this.translate(state, raw, { index: one.decisions.length, event: state.events.length, chosen: -1 }));
  }

  private finish(one: Case, review: NonNullable<Case['review']>): void {
    const { config, events } = one.state;
    one.review = null;
    review.resolve({
      handId: config.id,
      decisions: one.decisions.flatMap((d) => (d.facts ? [d.facts] : [])),
      luck: one.luck.map(({ street, rivals, vsRange }): LuckPoint => {
        const board = config.runout.slice(0, street === 0 ? 0 : street + 2);
        const holes = [HERO, ...rivals].map((seat) => config.seats[seat].hole);
        const start = events.findLastIndex((e) => (street === 0 ? e.t === 'post' : e.t === 'street' && e.street === street));
        return { street, board, vsRange, vsCards: this.odds(holes, board)[0].equity, pot: viewAt(config, events, start + 1).pot };
      }),
      allInEv: allInValue(one.state, (holes, board) => this.odds(holes, board)),
    });
  }

  /** Remembers the player's chances against everybody who is in the hand after the first `cursor` events. */
  private noteLuck(one: Case, street: Street, cursor: number): void {
    const { config } = one.state;
    const rivals = rivalsAt(one.state, cursor);
    if (rivals.length === 0) return;
    const seat = toEngineSeat(HERO, config.button, config.seats.length);
    one.luck.push({ street, rivals, vsRange: this.engine.handEquity(seat, holeOf(one)) });
  }

  private translate(state: HandState, raw: RawFacts, place: { index: number; event: number; chosen: number }): DecisionFacts {
    const { config, street } = state;
    const players = config.seats.length;
    const bySeat = <T>(list: readonly T[]): T[] => config.seats.map((_, seat) => list[toEngineSeat(seat, config.button, players)]);
    if (fromEngineSeat(raw.seat, config.button, players) !== HERO) throw new Error('The engine is at somebody else’s decision.');
    // Even two-handed charts rest on a model of what happens after the flop.
    const tier: Tier =
      street > 0 ? (raw.players === 2 ? 'solver' : 'multiway') : raw.source === 'chart' ? 'multiway' : 'estimate';
    return decisionFacts(
      state,
      {
        tier,
        options: raw.options.map((option, i) => ({ ...option, strategy: raw.strategy[i] })),
        equity: raw.equity,
        rangeEquity: raw.rangeEquity,
        ranges: bySeat(raw.reach),
        equitiesOf: (seat) => raw.equities[toEngineSeat(seat, config.button, players)],
        versus: bySeat(raw.versus),
      },
      place,
      (seat) => isOffPolicy(this.styles.get(config.seats[seat].id) ?? 'gto'),
    );
  }
}

const holeOf = ({ state }: Case): Hole => state.config.seats[HERO].hole;

const decisionsIn = ({ events }: HandState): number => events.filter((e) => e.t === 'action' && e.seat === HERO).length;

/** Opponents still in the hand after the first `cursor` events. None once the player has folded. */
function rivalsAt({ config, events }: HandState, cursor: number): number[] {
  const { seats } = viewAt(config, events, cursor);
  return seats[HERO].folded ? [] : seats.filter((s) => s.seat !== HERO && !s.folded).map((s) => s.seat);
}

function movesOf({ config, events }: HandState): Move[] {
  let before = createHand(config);
  return events.flatMap((e, event): Move[] => {
    if (e.t === 'street') return [{ event, cards: e.cards, street: e.street }];
    if (e.t !== 'action') return [];
    const move = { event, action: e.action, before };
    before = act(before, e.action);
    return [move];
  });
}

/** The option the player took. The engine adds unusual sizes to its options, so there is always one. */
function optionFor({ options }: RawFacts, action: Action): number {
  const index = options.findIndex((o) => isSameAction(o.action, action));
  if (index < 0) throw new Error(`The engine does not know the option to ${action.kind} to ${action.to}.`);
  return index;
}
