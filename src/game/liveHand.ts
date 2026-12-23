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
import { act, legal } from '@/poker/rules';
import type { Action, HandState, Legal, TableView } from '@/poker/types';
import { viewAt } from '@/poker/view';
import type { Clock } from './clock';
import { thinkTime, type Pace } from './pacing';
import { answerWith, canBeAsked, fits, isForOneStreet } from './queue';
import { HERO } from './table';
import { isBig } from './thinking';
import { timeline } from './timeline';
import type { Queued, SessionState } from './types';

interface TableServices {
  readonly brain: Brain;
  readonly clock: Clock;
  readonly rng: Rng;
  readonly pace: (isSkipping: boolean) => Pace;
  /** The rules have moved on. Nothing of it is on screen yet. */
  readonly onAction: (hand: HandState, isByHero: boolean) => void;
  /** Something has arrived that `advance` may be waiting for. */
  readonly wake: () => void;
}

/** What the bot whose turn it is will do. */
interface Thought {
  /** Null until the brain has answered. */
  action: Action | null;
  /** How long the bot seems to think once the table is at rest, in ms at normal speed. */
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

  /** If a bot is next it starts to think now, while the last movement is still running. */
  askBot(): void {
    const { hand } = this;
    if (hand.toAct < 0 || hand.toAct === HERO) return;
    const { brain, rng, wake } = this.services;
    const thought: Thought = { action: null, ms: 0 };
    this.thought = thought;
    void brain
      .decide(hand)
      .then(({ action }) => (isPossible(hand, action) ? action : checkOrFold(hand)))
      .catch(() => checkOrFold(hand))
      .then((action) => {
        thought.ms = thinkTime(action.kind, isBig(hand, action), rng);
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
      } else if (hand.toAct === HERO) {
        const options = legal(hand)!;
        const action = this.queued && answerWith(this.queued, options);
        if (!action) {
          if (now < this.restAt) return this.wait('playing', this.restAt);
          this.legal ??= options;
          return this.wait('your-turn');
        }
        if (now < this.nextAt) return this.wait('playing', this.nextAt);
        this.play(action);
      } else {
        if (now < this.restAt) return this.wait('playing', this.restAt);
        const { action, ms } = this.thought!;
        if (!action) return this.wait('thinking');
        const due = Math.max(this.nextAt, this.restAt + ms * this.pace.factor);
        if (now < due && !this.isHurried && !this.isRushed) return this.wait('thinking', due);
        this.play(action);
      }
    }
  }

  act(action: Action): void {
    if (this.phase === 'your-turn' && isPossible(this.hand, action)) this.play(action);
  }

  queue(queued: Queued | null): void {
    this.queued = queued && canBeAsked(this.view) && fits(queued, this.view) ? queued : null;
    // The turn came a moment before the tap, so "as soon as it is my turn" is now.
    const action = this.phase === 'your-turn' && this.queued && answerWith(this.queued, legal(this.hand)!);
    if (action) this.play(action);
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

  private play(action: Action): void {
    const isByHero = this.hand.toAct === HERO;
    this.hand = act(this.hand, action);
    this.nextAt = this.services.clock.now();
    this.thought = null;
    this.isHurried = false;
    if (isByHero) this.legal = this.queued = this.hint = null;
    this.services.onAction(this.hand, isByHero);
    this.askBot();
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
        this.chances = Object.fromEntries(live.map(({ seat }, i) => [seat, { equity: all[i].equity, tie: all[i].tie }]));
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

function isPossible(hand: HandState, action: Action): boolean {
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
