/**
 * The coach's second opinion: what is best against the people at this very
 * table. It follows a hand next to the `Analyst`, with an engine that knows how
 * everybody with a style of their own plays, and looks at each decision of the
 * player when it comes up. Hands without such opponents cost it nothing.
 */
import { HERO } from '@/poker/rules';
import type { Action, HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import type { Engine, RawFacts } from './engine';
import { Follower, LEAST_WORK, type Case as BaseCase } from './follower';
import { isSameAction, publicPart } from './hand';
import { isOffPolicy } from './seats';
import type { BotStyle, DecisionFacts, ReadFacts, ReadOption, SeatProfile } from './types';

interface Question {
  readonly event: number;
  readonly asked: number;
  /** After this many milliseconds an answer from unfinished work will do. */
  readonly patience: number;
  readonly resolve: (facts: RawFacts | null) => void;
}

interface Case extends BaseCase {
  /** What was found out about the player's decisions, by the event that is their answer. */
  readonly found: Map<number, RawFacts>;
  readonly questions: Question[];
}

/** The opponents after the first `cursor` events who play in a style of their own. None once the player has folded. */
export function strangersAt({ config, events }: HandState, seats: readonly SeatProfile[], cursor: number): ReadFacts['players'] {
  const now = viewAt(config, events, cursor).seats;
  if (now[HERO].folded) return [];
  return config.seats.flatMap(({ id }, seat) => {
    const style = seats.find((s) => s.id === id)?.style ?? 'gto';
    return isOffPolicy(style) && !now[seat].folded ? [{ seat, style: style as BotStyle }] : [];
  });
}

/**
 * Error of each value as a share of the pot, by street. The solver only knows how
 * well it has converged. Here it also matters which hands these players have got
 * here with. That comes from earlier solves, so it gets less certain from street
 * to street. Advice needs a gap of about three times this. River tips with a
 * smaller one were wrong as often as right when played out against the bots.
 */
const ROUGH = [0.015, 0.015, 0.02, 0.03];

/** From the turn on nobody can say well how often several opponents fold. Then it is this many times as much. */
const CROWD = 2;

const roughness = ({ street, opponents, pot }: DecisionFacts): number => ROUGH[street] * (street > 1 && opponents > 1 ? CROWD : 1) * pot;

const isRaise = ({ kind }: Action): boolean => kind === 'bet' || kind === 'raise';

/**
 * The same options as in `facts`, against these players. Now and then the list
 * of bet sizes is another one, because it depends on how many hands everybody
 * can have. A size in between is then worth something in between. Null if there
 * is nothing to compare an option with.
 */
export function readFacts(facts: DecisionFacts, raw: RawFacts, players: ReadFacts['players']): ReadFacts | null {
  const wanted = facts.options.map((o) => o.action);
  const apart = (a: Action, b: Action): number => Math.abs(Math.log(a.to / b.to));
  const near = <T extends { readonly action: Action }>(list: readonly T[], action: Action): T[] =>
    isRaise(action) ? list.filter((o) => isRaise(o.action)).sort((a, b) => apart(a.action, action) - apart(b.action, action)) : [];

  // How often: every option of the scout counts for the one that is most like it.
  const freq = wanted.map(() => 0);
  for (const { action, freq: often } of raw.options) {
    const same = wanted.findIndex((a) => isSameAction(a, action));
    const [closest] = near(wanted.map((a, i) => ({ action: a, i })), action);
    const i = same >= 0 ? same : (closest?.i ?? -1);
    if (i >= 0) freq[i] += often;
  }
  const all = freq.reduce((a, b) => a + b, 0);

  const options = facts.options.flatMap(({ action, response }, i): ReadOption[] => {
    const same = raw.options.find((o) => isSameAction(o.action, action));
    const [first, second] = same ? [same] : near(raw.options, action);
    if (!first) return [];
    const option = { freq: all > 0 ? freq[i] / all : 0, response: response && first.response };
    const noise = action.kind === 'fold' ? 0 : Math.max(first.noise, roughness(facts));
    if (same || !second) return [{ ...option, ev: first.ev, noise }];
    const [a, b] = [apart(first.action, action), apart(second.action, action)];
    const isBetween = (first.action.to - action.to) * (second.action.to - action.to) < 0;
    const ev = isBetween ? (b * first.ev + a * second.ev) / (a + b) : first.ev;
    return [{ ...option, ev, noise: Math.max(noise, Math.abs(first.ev - second.ev) / 4) }];
  });
  return options.length === facts.options.length ? { players, options, equity: raw.equity } : null;
}

export class Scout extends Follower<Case> {
  constructor(engine: Engine, now: () => number) {
    super(engine, now);
    engine.setWatching(false);
  }

  see(state: HandState, seats: readonly SeatProfile[]): void {
    this.putOnTable(this.caseOf(state, seats));
  }

  /** What is best at the player's decision after the first `event` events of the hand. Null if that cannot be found out. */
  read(state: HandState, seats: readonly SeatProfile[], event: number, patience = Infinity): Promise<RawFacts | null> {
    const one = this.caseOf(state, seats);
    const known = one.found.get(event);
    if (known) return Promise.resolve(known);
    return new Promise((resolve) => {
      one.questions.push({ event, asked: this.now(), patience, resolve });
      const isOnTable = patience < Infinity;
      if (isOnTable) this.putOnTable(one);
      else this.wake();
    });
  }

  /** The case for this hand, brought up to date. */
  private caseOf(state: HandState, seats: readonly SeatProfile[]): Case {
    // The player makes the most of how the others play, just as adaptive bots do.
    const hand = publicPart(state, seats.map(({ id, style }) => ({ id, style: style === 'human' ? 'adaptive' : style })));
    const known = this.find(hand);
    return known ? Object.assign(known, { state, hand }) : this.add({ state, hand, seen: -1, found: new Map(), questions: [] });
  }

  protected isWanted({ questions }: Case): boolean {
    return questions.length > 0;
  }

  protected close({ found, questions }: Case): void {
    for (const { event, resolve } of questions.splice(0)) resolve(found.get(event) ?? null);
  }

  protected work(one: Case): boolean {
    const { engine } = this;
    const { state, hand, seen, questions } = one;
    if (Math.max(seen, 0) >= lastMove(one)) {
      if (questions.length === 0) return false;
      this.close(one);
      return true;
    }
    if (seen < 0) this.begin(one);
    else if (seen < hand.moves.length) this.follow(one);
    else {
      // Somebody is thinking.
      const spent = Math.max(0, ...questions.map(({ asked, patience }) => (this.now() - asked) / patience));
      if (engine.toAct < 0 || engine.isReady() || spent >= 1) {
        if (questions.length === 0) return false;
        const facts = state.toAct === HERO ? engine.facts(state.config.seats[HERO].hole, null, null) : null;
        for (const { event, resolve } of questions.splice(0)) resolve(one.found.get(event) ?? (event === state.events.length ? facts : null));
        return true;
      }
      this.pace.slice(engine, engine.enough(), spent);
    }
    // Whoever cannot wait any longer goes without.
    for (const question of questions.splice(0)) {
      const facts = one.found.get(question.event);
      if (facts || this.now() - question.asked > question.patience) question.resolve(facts ?? null);
      else questions.push(question);
    }
    return true;
  }

  private follow(one: Case): void {
    const { engine } = this;
    const { state, hand, seen, found } = one;
    const move = hand.moves[seen];
    if ('cards' in move) engine.deal(move.cards);
    else {
      const event = eventOf(state, seen);
      const isHero = isHeroAt(state, event);
      if (!engine.isReady(isHero ? move.action : null) && (isHero || engine.done < LEAST_WORK)) {
        this.pace.slice(engine, engine.enough(isHero ? 1 : LEAST_WORK));
        return;
      }
      const facts = isHero && !found.has(event) ? engine.facts(state.config.seats[HERO].hole, null, move.action) : null;
      if (facts) found.set(event, facts);
      engine.act(move.action);
    }
    one.seen++;
  }
}

/** Which event is move number `index` of the hand. */
function eventOf({ events }: HandState, index: number): number {
  let left = index;
  return events.findIndex((e) => (e.t === 'action' || e.t === 'street') && left-- === 0);
}

function isHeroAt({ events }: HandState, event: number): boolean {
  const e = events[event];
  return e.t === 'action' && e.seat === HERO;
}

/** How many moves are worth following: all of them while somebody with a style plays on, or else up to the player's last decision against one. */
function lastMove({ state, hand }: Case): number {
  const isWorth = (event: number): boolean => strangersAt(state, hand.seats, event).length > 0;
  if (!state.over && isWorth(state.events.length)) return Infinity;
  return (
    hand.moves.findLastIndex((move, i) => {
      const event = eventOf(state, i);
      return !('cards' in move) && isHeroAt(state, event) && isWorth(event);
    }) + 1
  );
}
