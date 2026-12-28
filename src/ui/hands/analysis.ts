/** Lets the solver and the coach look at a stored hand. This goes on when the page is left, so its state lives here. */
import { isSameAction } from '@/brain/hand';
import { reviewHand } from '@/coach/review';
import { summarize } from '@/coach/summary';
import { brain } from '@/game/app';
import { decisionsIn } from '@/game/coaching';
import { profilesOf } from '@/game/table';
import { replay, stateAt } from '@/poker/script';
import { createStore, useStore } from '@/store/createStore';
import type { Readable } from '@/store/createStore';
import { getHand, summaries, updateReview } from '@/store/history';
import { settings } from '@/store/settings';
import type { HandRecord, HandScript } from '@/store/types';
import { isJudgedAsToday, rejudged } from './rewording';

export type Analysis =
  /** The solver is being fetched and started. `progress` 0..1. */
  | { readonly step: 'loading'; readonly progress: number }
  | { readonly step: 'solving'; readonly done: number; readonly total: number }
  | { readonly step: 'failed' };

const running = createStore<ReadonlyMap<string, Analysis>>(new Map());
export const analyses: Readable<ReadonlyMap<string, Analysis>> = running;

function put(id: string, analysis: Analysis | null): void {
  running.update((all) => {
    const next = new Map(all);
    if (analysis) next.set(id, analysis);
    else next.delete(id);
    return next;
  });
}

/** Null when nothing is going on, before as well as afterwards: then the review is in the record. */
export const useAnalysis = (id: string): Analysis | null => useStore(analyses, (all) => all.get(id) ?? null);

/** How many actions two hands have in common before they part. */
function sharedActions(a: HandScript, b: HandScript): number {
  const parting = a.actions.findIndex((action, i) => !b.actions[i] || !isSameAction(action, b.actions[i]));
  return parting < 0 ? a.actions.length : parting;
}

/**
 * The decision with which a hand becomes one of its own. A practice hand goes on from the middle of an earlier hand, and
 * what they have in common was judged there. The earlier hands are the original, whose id the cards of a practice hand
 * keep, and other tries at it. The last decision is new in any case: nobody practises less than that.
 */
async function firstOwnDecision({ summary, script }: HandRecord): Promise<number> {
  if (!summary.practice) return 0;
  const { id: original } = script.config;
  const earlier = (await summaries()).filter(({ id, time }) => time < summary.time && (id === original || id.startsWith(`${original}-`)));
  const records = await Promise.all(earlier.map(({ id }) => getHand(id)));
  const shared = Math.max(0, ...records.map((record) => (record ? sharedActions(script, record.script) : 0)));
  const beginning = replay({ ...script, actions: script.actions.slice(0, shared) });
  return Math.max(0, Math.min(decisionsIn(beginning), decisionsIn(replay(script)) - 1));
}

export async function analyse(record: HandRecord): Promise<void> {
  const { summary, script, bots, leftEarly } = record;
  const { id, time, practice } = summary;
  const now = running.get().get(id);
  if (now && now.step !== 'failed') return;
  try {
    put(id, { step: 'loading', progress: 0 });
    await brain.init(({ progress }) => put(id, { step: 'loading', progress }));
    const hand = replay(script);
    const decided = leftEarly ? stateAt(script, decisionsIn(hand) - 1) : hand;
    const first = await firstOwnDecision(record);
    const total = decisionsIn(decided) - first;
    const show = (done: number): void => put(id, { step: 'solving', done: Math.max(0, done), total });
    if (total > 0) show(0);
    const facts = await brain.review(decided, (_, done) => show(done - first), profilesOf(bots));
    const decisions = facts.decisions.filter(({ index }) => index >= first);
    const { level, units } = settings.get();
    const review = reviewHand(hand, { ...facts, handId: id, decisions }, level, units);
    // A practice hand is stored under an id of its own, next to the hand it started from.
    await updateReview(id, review, { ...summarize(hand, review, { time, practice }), id });
    put(id, null);
  } catch {
    put(id, { step: 'failed' });
  }
}

/** Stores what the coach of today says about a hand that an older version has judged, so that the lists say the same as the review. */
export async function broughtUpToDate(record: HandRecord): Promise<HandRecord> {
  const { summary: { id, time, practice }, script, review: stored } = record;
  if (!stored || isJudgedAsToday(stored)) return record;
  const { level, units } = settings.get();
  const hand = replay(script);
  const review = rejudged(hand, stored, level, units);
  const summary = { ...summarize(hand, review, { time, practice }), id };
  await updateReview(id, review, summary);
  return { ...record, review, summary };
}
