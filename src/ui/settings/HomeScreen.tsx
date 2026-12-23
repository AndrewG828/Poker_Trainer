import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';

/** How the app gets onto an iPhone or iPad. Only Safari's own menu can do that, so all there is to do here is to explain it. */
export function HomeScreen() {
  const hasPlayed = (useStore(handHistory)?.length ?? 0) > 0;
  return (
    <>
      <p>In Safari open the Share menu and choose Add to Home Screen. The table then has the whole screen to itself.</p>
      <p>Safari may also delete what a page has stored when you have not opened it for a week. An app on the Home Screen keeps it.</p>
      {hasPlayed && <p>The new app starts empty, because it has a store of its own. So make a backup here first, and restore it there.</p>}
    </>
  );
}
