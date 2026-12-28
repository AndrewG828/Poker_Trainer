import { persistence, persistenceStatus } from '@/store/storage';
import { toast } from '@/ui/kit';
import { whenVisible } from './followOtherTabs';

export function warnIfNotKept(openSettings: () => void): () => void {
  const check = () => {
    if (persistence() === 'durable') return;
    stop();
    whenVisible(() =>
      toast('This browser is not storing what you play. Make a backup before you close the page.', { action: { label: 'Settings', onPress: openSettings }, ms: 10_000 }),
    );
  };
  const stop = persistenceStatus.subscribe(check);
  check();
  return stop;
}
