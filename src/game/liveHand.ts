/**
 * One hand on its way across the table. The rules are always ahead: an action
 * changes `hand` at once, and the picture (`view`) follows event by event, at the
 * times that `timeline` gives.
 *
 * Nothing here runs by itself. `advance` does everything that is due and says how
 * long nothing will be. Whatever happens in between, a tap or an answer of the
 * brain, changes a field, and then `advance` is called again. An answer that comes
 * too late ends up in a hand nobody looks at any more, so it can do no harm.
 */
import type { Brain, DecisionFacts } from '@/brain/types';
import type { Rng } from '@/poker/cards';
import { act, HERO, legal } from '@/poker/rules';
import type { Action, HandState, Legal, TableView } from '@/poker/types';
import { viewAt } from '@/poker/view';
import type { Clock } from './clock';
import { thinkTime, type Pace } from './pacing';
import { answerWith, canBeAsked, fits, isForOneStreet } from './queue';
import { isBig } from './thinking';
import { timeline } from './timeline';
import type { Queued, SessionState } from './types';

/** Another device that deals. It alone decides what happens, so the player's own actions only count once it has taken them. */
export interface Dealer {
  /** What the one whose turn it is does, as soon as that is known. */
  next(hand: HandState): Promise<Action>;
  /** Tells the dealer what the player does. */
  answer(hand: HandState, action: Action): void;
  /** The same hand with all cards that are known by now. */
  informed(hand: HandState): HandState;
  isBot(seat: number): boolean;
}

interface TableServices {
  /** Missing when the cards are dealt right here. */
  readonly dealer?: Dealer;
  readonly brain: Pick<Brain, 'decide' | 'equity' | 'hint'>;
  readonly clock: Clock;
  readonly rng: Rng;
  readonly pace: (isSkipping: boolean) => Pace;
  /** The rules have moved on. Nothing of it is on screen yet. */
  readonly onAction: (hand: HandState, isByHero: boolean) => void;
  /** Something has arrived that `advance` may be waiting for. */
  readonly wake: () => void;
}

/** What the one whose turn it is will do. */
interface Thought {
  /** Null until the brain or the dealer has answered. */
  action: Action | null;
  /** How long a bot seems to think once the table is at rest, in ms at normal speed. */
  ms: number;
}

export class LiveHand {
  hand: HandState;
  view: TableView;
  phase: 'playing' | 'thinking' | 'your-turn' | 'over' = 'playing';
  legal: Legal | null = null;
  queued: Queued | null = null;
  runout: SessionState['runout'] = null;
  hint: SessionState['hint'] = null;
  /** The player has acted, and the dealer has not said so yet. */
  isAnswering = false;

  /** When the last movement ends, and when the next event may be shown. */
  private restAt = 0;
  private nextAt = 0;
  private thought: Thought | null = null;
  /** The player has tapped the bot's thinking away. */
  private isHurried = false;
  /** The player has folded and tapped the rest of the hand away. */
  private isRushed = false;
  /** The player's fold has been seen, and what follows is played fast. */
  private isFast = false;
  /** Number of board cards the win chances were asked for, or -1. */
  private asked = -1;
  /** Win chances for the board on screen, once they are known. `runout` waits with them until the last card is turned over. */
  private chances: SessionState['runout'] = null;

  /** At the start either all of the hand is on screen and at rest, or just the blinds, and the cards are being dealt. */
  constructor(
    hand: HandState,
    start: 'at-rest' | 'dealing',
    private readonly services: TableServices,
  ) {
    const { config, events } = hand;
    this.hand = hand;
    this.view = viewAt(config, events, start === 'dealing' ? events.filter(({ t }) => t === 'post').length : events.length);
    if (start === 'dealing') this.follow(null);
    else this.restAt = this.nextAt = services.clock.now();
    if (this.isSeen) this.phase = 'over';
  }

  /** The end of the hand is on screen. */
  get isSeen(): boolean {
    return this.hand.over && this.isShown;
  }

  /** The player has folded and the others play on. */
  get isSkipping(): boolean {
    return this.hand.players[HERO].folded && this.phase !== 'over';
  }

  /** The fold itself gets the time it needs. Only the rest is played fast. */
  get pace(): Pace {
    return this.services.pace(this.isFast && this.phase !== 'over');
  }

  /** Everything the rules know is on screen. */
  private get isShown(): boolean {
    return this.view.cursor === this.hand.events.length;
  }

  /** If a bot is next it starts to think now, while the last movement is still running. At a dealer's table everybody is asked like that. */
  askNext(): void {
    const { hand } = this;
    const { brain, dealer, rng, wake } = this.services;
    if (hand.toAct < 0 || (hand.toAct === HERO && !dealer)) return;
    const thought: Thought = { action: null, ms: 0 };
    this.thought = thought;
    const answer = dealer ? dealer.next(hand) : brain.decide(hand).then(({ action }) => action);
    void answer
      .then((action) => (isPossible(hand, action) ? action : checkOrFold(hand)))
      .catch(() => checkOrFold(hand))
      .then((action) => {
        // A person has already taken the time they wanted.
        thought.ms = dealer?.isBot(hand.toAct) === false ? 0 : thinkTime(action.kind, isBig(hand, action), rng);
        thought.action = action;
        wake();
      });
  }

  /** Does everything that is due. Returns the time until something is due again, or null if only a tap or an answer can help. */
  advance(): number | null {
    for (;;) {
      const { hand } = this;
      const now = this.services.clock.now();
      if (this.isRushed) this.restAt = this.nextAt = now;
      if (now >= this.restAt) {
        this.isFast = this.view.seats[HERO].folded;
        // From here on the numbers for the board before are wrong, even if there are no new ones yet.
        this.runout = this.chances;
      }

      if (!this.isShown || hand.over) {
        // First the movement, then its pause.
        if (now < this.nextAt) return this.wait('playing', now < this.restAt ? this.restAt : this.nextAt);
        if (this.isShown) return this.wait('over');
        // In a hand that is tapped away, nobody has to work out the chances of boards nobody sees.
        this.show(this.isRushed ? hand.events.length : this.view.cursor + 1);
      } else if (hand.toAct === HERO && !this.isAnswering && !this.thought?.action) {
        const options = legal(hand)!;
        const action = this.queued && answerWith(this.queued, options);
        if (!action) {
          if (now < this.restAt) return this.wait('playing', this.restAt);
          this.legal ??= options;
          return this.wait('your-turn');
        }
        if (now < this.nextAt) return this.wait('playing', this.nextAt);
        this.answer(action);
      } else {
        if (now < this.restAt) return this.wait('playing', this.restAt);
        const { action, ms } = this.thought!;
        if (!action) return this.wait(hand.toAct === HERO ? 'playing' : 'thinking');
        const due = Math.max(this.nextAt, this.restAt + ms * this.pace.factor);
        if (now < due && !this.isHurried && !this.isRushed) return this.wait('thinking', due);
        this.play(action);
      }
    }
  }

  act(action: Action): void {
    if (this.phase === 'your-turn' && isPossible(this.hand, action)) this.answer(action);
  }

  queue(queued: Queued | null): void {
    if (this.isAnswering) return;
    this.queued = queued && canBeAsked(this.view) && fits(queued, this.view) ? queued : null;
    // The turn came a moment before the tap, so "as soon as it is my turn" is now.
    const action = this.phase === 'your-turn' && this.queued && answerWith(this.queued, legal(this.hand)!);
    if (action) this.answer(action);
  }

  skip(): void {
    if (this.isSkipping) this.isRushed = true;
    else if (this.phase === 'thinking') this.isHurried = true;
    else this.restAt = this.nextAt = this.services.clock.now();
  }

  askHint(): void {
    if (this.phase !== 'your-turn' || this.hint) return;
    const asked = { loading: true, facts: null };
    this.hint = asked;
    const answer = (facts: DecisionFacts | null): void => {
      // By now the player may have acted.
      if (this.hint !== asked) return;
      this.hint = facts && { loading: false, facts };
      this.services.wake();
    };
    this.services.brain.hint(this.hand).then(answer, () => answer(null));
  }

  private answer(action: Action): void {
    const { dealer } = this.services;
    if (!dealer) return this.play(action);
    this.isAnswering = true;
    this.legal = this.queued = this.hint = null;
    dealer.answer(this.hand, action);
  }

  private play(action: Action): void {
    const isByHero = this.hand.toAct === HERO;
    this.hand = act(this.services.dealer?.informed(this.hand) ?? this.hand, action);
    this.nextAt = this.services.clock.now();
    this.thought = null;
    this.isHurried = this.isAnswering = false;
    if (isByHero) this.legal = this.queued = this.hint = null;
    this.services.onAction(this.hand, isByHero);
    this.askNext();
  }

  private show(cursor: number): void {
    const before = this.view;
    this.view = viewAt(this.hand.config, this.hand.events, cursor);
    this.follow(before);
  }

  /** Everything that follows from a new view. */
  private follow(before: TableView | null): void {
    const { view, queued } = this;
    const { end, pause } = timeline(before, view, this.pace);
    this.restAt = this.services.clock.now() + end;
    this.nextAt = this.restAt + pause;
    const isNewStreet = before !== null && before.street !== view.street;
    if (queued && (!canBeAsked(view) || !fits(queued, view) || (isNewStreet && isForOneStreet(queued)))) this.queued = null;
    this.askChances();
  }

  /** When all cards are face up and more board cards come, everybody can see the chances. */
  private askChances(): void {
    const { hand, view } = this;
    const firstReveal = hand.events.findIndex(({ t }) => t === 'reveal');
    const isRunout = firstReveal >= 0 && firstReveal < hand.events.findLastIndex(({ t }) => t === 'street');
    if (!isRunout || view.winners.length > 0) {
      this.runout = this.chances = null;
      return;
    }
    const live = view.seats.filter(({ folded }) => !folded);
    const holes = live.flatMap(({ hole }) => (hole ? [hole] : []));
    const cards = view.board.length;
    // The player's own cards are known before they are turned over, and then the same board comes twice.
    if (holes.length < live.length || this.asked === cards) return;
    this.asked = cards;
    this.chances = null;
    this.services.brain.equity(holes, view.board).then(
      (all) => {
        if (this.view.board.length !== cards || this.view.winners.length > 0) return;
        this.chances = Object.fromEntries(live.map(({ seat }, i) => [seat, all[i]]));
        this.services.wake();
      },
      () => {
        // The board is run out all the same, just without numbers.
      },
    );
  }

  private wait(phase: LiveHand['phase'], until?: number): number | null {
    this.phase = phase;
    return until === undefined ? null : until - this.services.clock.now();
  }
}

export function isPossible(hand: HandState, action: Action): boolean {
  try {
    act(hand, action);
    return true;
  } catch {
    return false;
  }
}

/** For somebody who has no answer: a free card if there is one, otherwise a fold. */
export function checkOrFold(hand: HandState): Action {
  const { check, fold } = legal(hand)!;
  return check ?? fold!;
}
