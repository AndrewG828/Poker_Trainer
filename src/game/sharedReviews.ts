/**
 * One review for everybody who asks. The brain only answers the last question about a hand. But the page of a hand
 * can ask about the very one the table is still waiting for, and then neither of them should come away empty-handed.
 */
import type { Brain, HandFacts } from '@/brain/types';
import type { HandState } from '@/poker/types';

type OnDecision = NonNullable<Parameters<Brain['review']>[1]>;

/** A question that is still open. */
interface Question {
  readonly answer: Promise<HandFacts>;
  readonly listeners: OnDecision[];
  /** What the listeners have heard so far. */
  readonly told: Parameters<OnDecision>[];
}

/** The same for two questions if nothing has happened in between. The cards are part of it, because two hands of the history may have the same id. */
const keyOf = ({ config: { id, runout }, events }: HandState): string =>
  [id, ...runout, ...events.flatMap((e) => (e.t === 'action' ? [e.action.kind, e.action.to] : []))].join(' ');

export function shareReviews(brain: Brain): Brain {
  const open = new Map<string, Question>();
  return {
    ...brain,
    review(state, onDecision = () => {}, seats) {
      const key = keyOf(state);
      const same = open.get(key);
      if (same) {
        // As with any other question, the first news come when the asking is done.
        const soFar = [...same.told];
        queueMicrotask(() => soFar.forEach((news) => onDecision(...news)));
        same.listeners.push(onDecision);
        return same.answer;
      }
      const listeners = [onDecision];
      const told: Parameters<OnDecision>[] = [];
      const tell: OnDecision = (...news) => {
        told.push(news);
        // Whoever joins right now has heard it already.
        for (const listener of [...listeners]) listener(...news);
      };
      const answer = brain.review(state, tell, seats);
      const close = (): void => {
        open.delete(key);
      };
      answer.then(close, close);
      open.set(key, { answer, listeners, told });
      return answer;
    },
  };
}
