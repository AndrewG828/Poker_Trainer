/**
 * The coach's side of one hand: verdicts while it is being played and a review
 * once it is over. The hand goes into the history at once, so that it is safe,
 * and the review follows as soon as there is one, even if the player has long
 * moved on to the next hand.
 */
import { isSameAction } from '@/brain/hand';
import type { Brain, DecisionFacts, HandFacts } from '@/brain/types';
import { reviewDecision, reviewHand } from '@/coach/review';
import { summarize } from '@/coach/summary';
import type { HandReview, HandSummary } from '@/coach/types';
import { decisionsIn, scriptOf, stateAt } from '@/poker/script';
import type { HandState } from '@/poker/types';
import { saveHand, updateReview } from '@/store/history';
import { settings } from '@/store/settings';
import type { Bot, HandRecord, Settings } from '@/store/types';
import type { SessionState } from './types';

/** A hand that is over. */
interface Finished {
  readonly hand: HandState;
  readonly time: number;
}

/** How the player wants to read the coach. */
function wording(): readonly [Settings['level'], Settings['units']] {
  const { level, units } = settings.get();
  return [level, units];
}

/** A hand as far as the player has really played it. */
export function playedPart(hand: HandState, leftOut: readonly number[]): HandState {
  const all = decisionsIn(hand);
  let own = all;
  while (leftOut.includes(own - 1)) own -= 1;
  return own < all ? stateAt(scriptOf(hand), own) : hand;
}

export class Coaching {
  live: SessionState['live'] = [];
  reviewing: SessionState['reviewing'] = null;
  review: HandReview | null = null;
  private finished: Finished | null = null;
  /** What the review was made from. Null as long as the coach has not answered, and for good if that fails. */
  private facts: HandFacts | null = null;
  private isAmongFriends = false;
  /**
   * Decisions that were not the player's. Whoever leaves the table folds, and the table checks or folds for a player who
   * is not there, but that says nothing about their play.
   */
  private leftOut: readonly number[] = [];

  /**
   * `id` is the one the hand is stored under. `from` is the decision a practice
   * hand starts with: only what was decided from there on is judged. Null for a
   * hand that counts. `before` is what the coach has said about the decisions up to
   * that one.
   */
  constructor(
    private readonly id: string,
    private readonly from: number | null,
    private readonly before: readonly DecisionFacts[],
    private readonly brain: Brain,
    private readonly wake: () => void,
  ) {}

  upTo(decision: number): readonly DecisionFacts[] {
    const earlier = this.before.filter(({ index }) => index < (this.from ?? 0));
    return [...earlier, ...(this.facts?.decisions ?? [])].filter(({ index }) => index <= decision);
  }

  hint(hand: HandState): Promise<DecisionFacts> {
    const known = decisionsIn(hand) === this.from ? this.firstTry : undefined;
    return known ? Promise.resolve({ ...known, chosen: -1 }) : this.brain.hint(hand);
  }

  /** A verdict on what the player has just done, for those who want one during the hand. */
  judge(hand: HandState): void {
    if (settings.get().livePill === 'off') return;
    this.brain
      .review(hand, (facts) => this.add(facts))
      .catch(() => {
        // The next question about this hand has replaced this one, and its answer covers both.
      });
  }

  leaveOut(decisions: readonly number[]): void {
    this.leftOut = decisions;
  }

  /** The hand is over. Returns the part of it that the review is about. */
  finish(hand: HandState, time: number): HandState {
    this.finished = { hand, time };
    return playedPart(hand, this.leftOut);
  }

  /**
   * Puts the finished hand into the history, without a review first. If that never comes, because the page is closed or
   * the engine fails, the hand is marked there and analysed later.
   */
  keep(bots: readonly Bot[], friends = false): void {
    this.isAmongFriends = friends;
    const { finished } = this;
    if (!finished) return;
    const { hand } = finished;
    const summary = { ...this.summaryOf(finished, this.emptyReview(hand)), reviewed: this.decisionsToJudge(finished) === 0 };
    void saveHand({ summary, script: scriptOf(hand), bots, review: null, leftOut: this.leftOut });
  }

  /**
   * A hand from the history. Its review is made again from the stored facts, in the
   * words for the level and the unit of today. Only what an all-in was worth is not stored: then,
   * or if the review was never finished, `examine` has to ask for it once more. Returns the same as `finish`.
   */
  recall(hand: HandState, { summary, review, leftOut }: HandRecord): HandState {
    const finished = { hand, time: summary.time };
    this.finished = finished;
    this.leftOut = leftOut;
    this.isAmongFriends = summary.friends ?? false;
    if (review && review.allInLuck === null && review.decisions.length >= this.decisionsToJudge(finished)) {
      this.conclude(finished, { handId: this.id, decisions: review.decisions.map(({ facts }) => facts), luck: review.luck, allInEv: null });
    }
    return playedPart(hand, leftOut);
  }

  /** Asks for the review of the finished hand, if there is such a hand and no review yet. */
  async examine(): Promise<void> {
    const { finished } = this;
    if (!finished || this.review) return;
    const total = this.decisionsToJudge(finished);
    const done = new Set<number>();
    this.reviewing = total > 0 ? { done: 0, total } : null;
    const note = (facts: DecisionFacts): void => {
      if (!this.isJudged(facts)) return;
      done.add(facts.index);
      this.reviewing = { done: done.size, total };
      if (settings.get().livePill !== 'off') this.add(facts);
      this.wake();
    };
    try {
      const facts = await this.brain.review(playedPart(finished.hand, this.leftOut), note);
      const decisions = facts.decisions.filter((d) => this.isJudged(d)).map((d) => this.withFirstNumbers(d));
      const review = this.conclude(finished, { ...facts, handId: this.id, decisions });
      void updateReview(this.id, review, this.summaryOf(finished, review));
    } catch {
      // The result is still worth showing, and the game goes on.
      this.review = this.emptyReview(finished.hand);
    }
    this.reviewing = null;
    this.wake();
  }

  /** The player has chosen another level or unit: the same facts in other words. */
  reword(): void {
    this.live = this.live.map(({ facts }) => reviewDecision(facts, ...wording()));
    if (this.finished && this.facts) this.conclude(this.finished, this.facts);
  }

  private conclude({ hand }: Finished, facts: HandFacts): HandReview {
    this.facts = facts;
    this.review = reviewHand(hand, facts, ...wording());
    return this.review;
  }

  private add(facts: DecisionFacts): void {
    if (!this.isJudged(facts) || this.live.some((d) => d.facts.index === facts.index)) return;
    this.live = [...this.live, reviewDecision(this.withFirstNumbers(facts), ...wording())].sort((a, b) => a.facts.index - b.facts.index);
    this.wake();
  }

  private get firstTry(): DecisionFacts | undefined {
    return this.before.find(({ index }) => index === this.from);
  }

  private withFirstNumbers(facts: DecisionFacts): DecisionFacts {
    const known = facts.index === this.from ? this.firstTry : undefined;
    const { action } = facts.options[facts.chosen];
    const chosen = known ? known.options.findIndex((o) => isSameAction(o.action, action)) : -1;
    return known && chosen >= 0 ? { ...known, chosen } : facts;
  }

  private decisionsToJudge({ hand }: Finished): number {
    return Array.from({ length: decisionsIn(hand) }, (_, index) => ({ index })).filter((decision) => this.isJudged(decision)).length;
  }

  private isJudged({ index }: Pick<DecisionFacts, 'index'>): boolean {
    return index >= (this.from ?? 0) && !this.leftOut.includes(index);
  }

  private emptyReview(hand: HandState): HandReview {
    return reviewHand(hand, { handId: this.id, decisions: [], luck: [], allInEv: null }, ...wording());
  }

  private summaryOf({ hand, time }: Finished, review: HandReview): HandSummary {
    return { ...summarize(hand, review, { time, practice: this.from !== null, friends: this.isAmongFriends }), id: this.id };
  }
}
