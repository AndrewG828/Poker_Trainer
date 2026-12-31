import type { HandSummary } from '@/coach/types';
import { brain, friends, session } from '@/game/app';
import { getHand, handHistory, updateReview } from '@/store/history';
import { parseRoute } from '@/ui/kit';
import { analyse, analyses } from './analysis';

const PAUSE_MS = 1000;

function isIdle(): boolean {
  if (document.visibilityState !== 'visible' || parseRoute(location.hash).screen === 'table' || friends.get().stage !== 'none') return false;
  const { phase, reviewing } = session.get();
  if (reviewing || !(phase === 'closed' || phase === 'over' || phase === 'broke')) return false;
  return [...analyses.get().values()].every(({ step }) => step === 'failed');
}

async function review({ id }: HandSummary): Promise<void> {
  const record = await getHand(id);
  if (record?.review) await updateReview(id, record.review, { ...record.summary, reviewed: true });
  else if (record) await analyse(record);
}

export function catchUp(): () => void {
  const tried = new Set<string>();
  let timer: ReturnType<typeof setTimeout>;
  let isWorking = false;

  const wait = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void work(), PAUSE_MS);
  };

  const work = async (): Promise<void> => {
    const hand = isIdle() && !isWorking ? handHistory.unreviewed().find(({ id }) => !tried.has(id)) : undefined;
    if (!hand) return;
    isWorking = true;
    const isReady = await brain.init().then(() => true, () => false);
    if (isReady && isIdle()) {
      tried.add(hand.id);
      await review(hand).catch(() => undefined);
    }
    isWorking = false;
    if (isReady) wait();
  };

  const stops = [session, friends, handHistory, analyses].map((store) => store.subscribe(wait));
  document.addEventListener('visibilitychange', wait);
  addEventListener('hashchange', wait);
  wait();
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
    document.removeEventListener('visibilitychange', wait);
    removeEventListener('hashchange', wait);
  };
}
