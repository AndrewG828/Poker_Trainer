/** Lets the solver and the coach look at a stored hand. This goes on when the page is left, so its state lives here. */
import { reviewHand } from '@/coach/review';
import { summarize } from '@/coach/summary';
import { brain } from '@/game/app';
import { replay } from '@/poker/script';
import { createStore, useStore } from '@/store/createStore';
import { updateReview } from '@/store/history';
import { settings } from '@/store/settings';
import type { HandRecord } from '@/store/types';

export type Analysis =
  /** The solver is being fetched and started. `progress` 0..1. */
  | { readonly step: 'loading'; readonly progress: number }
  | { readonly step: 'solving'; readonly done: number; readonly total: number }
  | { readonly step: 'failed' };

const running = createStore<ReadonlyMap<string, Analysis>>(new Map());

function put(id: string, analysis: Analysis | null): void {
  running.update((all) => {
    const next = new Map(all);
    if (analysis) next.set(id, analysis);
    else next.delete(id);
    return next;
  });
}

/** Null when nothing is going on, before as well as afterwards: then the review is in the record. */
export const useAnalysis = (id: string): Analysis | null => useStore(running, (all) => all.get(id) ?? null);

export async function analyse({ summary, script }: HandRecord): Promise<void> {
  const { id, time, practice } = summary;
  const now = running.get().get(id);
  if (now && now.step !== 'failed') return;
  try {
    put(id, { step: 'loading', progress: 0 });
    await brain.init(({ progress }) => put(id, { step: 'loading', progress }));
    const hand = replay(script);
    const total = hand.events.filter((e) => e.t === 'action' && e.seat === 0).length;
    put(id, { step: 'solving', done: 0, total });
    const facts = await brain.review(hand, (_, done, of) => put(id, { step: 'solving', done, total: of }));
    const review = reviewHand(hand, facts, settings.get().level);
    // A practice hand is stored under an id of its own, next to the hand it started from.
    await updateReview(id, review, { ...summarize(hand, review, { time, practice }), id });
    put(id, null);
  } catch {
    put(id, { step: 'failed' });
  }
}
