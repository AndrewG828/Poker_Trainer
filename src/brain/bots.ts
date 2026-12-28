/**
 * The bots' thinking: follows the hand, solves the current street ahead of time
 * while the player is thinking, and answers for a bot when it is its turn.
 */
import type { Hole } from '@/poker/types';
import type { Engine } from './engine';
import { continues, startHand, type Move, type PublicHand } from './hand';
import { Loop, Pace } from './loop';
import { playerNumber } from './seats';
import type { BotDecision, Tendency, TendencyKey } from './types';

/** In the engine's order (engine/src/tracker.rs). */
export const TENDENCY_KEYS: readonly TendencyKey[] = [
  'pre.enter', 'pre.raise', 'pre.threebet', 'pre.foldToThreebet',
  'flop.bet', 'flop.fold', 'flop.raise', 'turn.bet', 'turn.fold', 'turn.raise', 'river.bet', 'river.fold', 'river.raise',
];

/** The largest deviation from balanced play that the engine believes in. */
const LARGEST_SHIFT = 0.25;

/** A bot that has caught up with the hand has decided after this long, on however slow a device. */
const LONGEST_THOUGHT_MS = 1000;
/**
 * What an action says about a player's cards depends on how balanced play would
 * have acted there, so that has to be known before the hand moves on. This share
 * of the usual work is enough, or this much time.
 */
const LEAST_WORK = 0.4;
const LONGEST_WAIT_MS = 500;
/** With many moves to catch up on, as after a reload, each one gets less: about four seconds for twenty of them. */
const CATCHING_UP_MS = 1500;
/** Once the player has folded, the bots finish the hand among themselves with this share of work and time. */
const HURRY = 0.35;

/** Hands that are not to be counted twice when they are played again for practice. */
const REMEMBERED_HANDS = 50;

/** What a question is answered with once nobody needs the answer any more. */
export const OVERTAKEN = 'The table has moved on.';

interface Question {
  readonly hand: PublicHand;
  readonly hole: Hole;
  readonly asked: number;
  /** When the bot had caught up with the hand and could begin to think. */
  began: number | null;
  readonly resolve: (decision: BotDecision) => void;
  readonly reject: (error: unknown) => void;
}

export interface Clock {
  readonly now: () => number;
  /** 0 to 1. */
  readonly random: () => number;
}

export class Bots {
  private hand: PublicHand | null = null;
  /** How many of its moves the engine has seen, or -1 if it does not know the hand yet. */
  private seen = -1;
  private stepStarted = 0;
  private question: Question | null = null;
  /** Waiting until everything that has happened so far is taken into account. */
  private readonly followers: (() => void)[] = [];
  /** By hand: how many moves have been counted for the memory. */
  private readonly counted = new Map<string, number>();
  private readonly pace: Pace;
  private readonly loop = new Loop(
    () => this.step(),
    (error) => this.fail(error),
  );

  constructor(
    private readonly engine: Engine,
    private readonly clock: Clock,
  ) {
    this.pace = new Pace(clock.now);
  }

  /** The hand has changed. */
  see(hand: PublicHand): void {
    if (this.hand && this.seen >= 0 && !continues(hand, this.hand, this.seen)) this.seen = -1;
    if (this.question && this.question.hand.id !== hand.id) this.drop();
    if (!hand.counts) this.counted.set(hand.id, Infinity);
    this.hand = hand;
    this.loop.wake();
  }

  /** What the bot whose turn it is does with these cards. */
  decide(hand: PublicHand, hole: Hole): Promise<BotDecision> {
    this.drop();
    const answer = new Promise<BotDecision>((resolve, reject) => {
      this.question = { hand, hole, asked: this.clock.now(), began: null, resolve, reject };
    });
    this.see(hand);
    return answer;
  }

  /** Everything known about people after what has happened so far. */
  async save(): Promise<Uint8Array> {
    await new Promise<void>((done) => {
      this.followers.push(done);
      this.loop.wake();
    });
    return this.engine.saveMemory();
  }

  /** `strength` is how much of what they know the bots may use. */
  tendencies(id: string, strength = 1): Tendency[] {
    return this.engine.tendencies(playerNumber(id)).map(({ observed, expected, chances, shift, trust }, i) => ({
      key: TENDENCY_KEYS[i],
      observed,
      expected,
      chances: Math.round(chances),
      lean: strength * Math.min(1, (Math.abs(shift) / LARGEST_SHIFT) * trust),
    }));
  }

  private drop(): void {
    this.question?.reject(new Error(OVERTAKEN));
    this.question = null;
  }

  private fail(error: unknown): void {
    this.seen = -1;
    this.question?.reject(error);
    this.question = null;
    this.followers.splice(0).forEach((done) => done());
  }

  private step(): boolean {
    const { hand, engine, question } = this;
    if (hand && this.seen < 0) {
      this.begin(hand);
      return true;
    }
    if (hand && this.seen < hand.moves.length) {
      this.follow(hand, hand.moves[this.seen]);
      return true;
    }
    this.followers.splice(0).forEach((done) => done());
    if (!hand) return false;
    if (question) {
      this.answer(question);
      return true;
    }
    if (hand.over || engine.toAct < 0 || this.hasWorked(1)) return false;
    this.work(1);
    return true;
  }

  /** True once this share of the usual work is done, or if there is nothing to work out. */
  private hasWorked(share: number): boolean {
    const { engine } = this;
    return engine.isReady() || engine.done >= share * this.care;
  }

  /** `spent` is the share of the time for this decision that is gone. */
  private work(share: number, spent = 0): void {
    const { engine } = this;
    this.pace.slice(engine, engine.enough(share * this.care), Math.max(engine.done / this.care, spent));
  }

  private get care(): number {
    return this.hand?.isWatched ? 1 : HURRY;
  }

  private begin(hand: PublicHand): void {
    this.engine.setWatching(!this.counted.has(hand.id));
    if (!this.counted.has(hand.id)) this.counted.set(hand.id, 0);
    for (const old of [...this.counted.keys()].slice(0, -REMEMBERED_HANDS)) this.counted.delete(old);
    startHand(this.engine, hand, Math.floor(this.clock.random() * 2 ** 32));
    this.arrive(0, hand);
  }

  private arrive(seen: number, hand: PublicHand): void {
    this.seen = seen;
    this.stepStarted = this.clock.now();
    // Whatever is done in a finished hand is practice and says nothing.
    const isFinished = hand.over && seen === hand.moves.length;
    this.counted.set(hand.id, isFinished ? Infinity : Math.max(seen, this.counted.get(hand.id) ?? 0));
  }

  private follow(hand: PublicHand, move: Move): void {
    const { engine } = this;
    if ('cards' in move) engine.deal(move.cards);
    else {
      const wait = Math.min(LONGEST_WAIT_MS, CATCHING_UP_MS / (hand.moves.length - this.seen));
      if (!this.hasWorked(LEAST_WORK) && this.clock.now() - this.stepStarted < this.care * wait) {
        this.work(LEAST_WORK);
        return;
      }
      engine.setWatching(this.seen >= (this.counted.get(hand.id) ?? 0));
      engine.act(move.action);
    }
    this.arrive(this.seen + 1, hand);
  }

  private answer(question: Question): void {
    const { engine, clock } = this;
    if (engine.toAct < 0) throw new Error('Nobody has to act.');
    if (question.began === null) {
      engine.look(question.hole);
      question.began = clock.now();
    }
    const spent = (clock.now() - question.began) / (this.care * LONGEST_THOUGHT_MS);
    if (!this.hasWorked(1) && spent < 1) {
      this.work(1, spent);
      return;
    }
    const decision = engine.decide(question.hole, clock.random());
    if (!decision) throw new Error('The engine has no answer.');
    const { action, mix, source, lean } = decision;
    this.question = null;
    question.resolve({
      action,
      mix,
      source,
      ms: clock.now() - question.asked,
      lean: lean && { key: TENDENCY_KEYS[lean.key], strength: lean.strength },
    });
  }
}
