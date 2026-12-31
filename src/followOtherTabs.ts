import { closedElsewhere, isOutdated } from '@/store/otherTabs';
import { navigate, parseRoute, toast } from '@/ui/kit';

const freshPage = () => location.reload();

/** News also reaches a page nobody looks at. What it says there has to wait. */
export function whenVisible(say: () => void): void {
  if (document.visibilityState === 'visible') return say();
  const onChange = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', onChange);
    say();
  };
  document.addEventListener('visibilitychange', onChange);
}

/** Lets go of what the player has closed or replaced in another tab. Returns the function that stops it. */
export function followOtherTabs(reload = freshPage): () => void {
  const stops = [
    isOutdated.subscribe(reload),
    closedElsewhere.subscribe(() => {
      const isAtTheTable = parseRoute(location.hash).screen === 'table';
      if (isAtTheTable) navigate('play', { replace: true });
      const news = isAtTheTable ? 'You went on in another tab, so this table is closed.' : 'Your table for one was closed in another tab.';
      whenVisible(() => toast(`${news} Your bankroll is up to date.`, { ms: 6000 }));
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
