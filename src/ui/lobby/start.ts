/** The ways to the table, and getting its engine ready in advance. */
import { sound } from '@/game/sound';
import { savedSession } from '@/store/session';
import type { TableSetup } from '@/store/types';
import { navigate, parseRoute } from '@/ui/kit';
import { sayMissing } from '@/whenLoaded';
import { FIRST_TABLE, lastSetup } from './setup';

/** The table, the coach and the engine are far bigger than the lobby. It is there before they are, and asks for them in its first quiet moment. */
async function loadGame() {
  const [{ session }] = await Promise.all([import('@/game/app'), import('@/ui/table/TableScreen')]);
  return session;
}

/** Where the player will most likely sit in a moment: at the open table, or at one like the last. */
const nextTable = (): TableSetup => savedSession.get()?.setup ?? lastSetup.read() ?? FIRST_TABLE;

/** Resolves when a hand can be played. The charts for the next table come first. */
export async function loadEngine(): Promise<void> {
  const { brain } = await import('@/game/app');
  await brain.init(undefined, nextTable());
}

/** What the button says while the table is loading. */
export const ON_THE_WAY = 'Getting your table ready';

/** On the way to another screen. The lobby stays visible until that one has loaded, and by then a fast finger has tapped again. */
export const isLeaving = (): boolean => parseRoute(location.hash).screen !== 'play';

/** To the table with this code, or to where a table is opened or joined. */
export function goToFriends(code: string | null): void {
  sound.unlock();
  navigate({ screen: 'friends', id: code });
}

/** Gets up from the table with friends, or gives up the seat that was left there. */
export function leaveFriends(): void {
  import('@/ui/friends/live').then(({ friends }) => friends.leave()).catch(() => sayMissing('The table'));
}

/**
 * Buys in and goes to the new table. An open one is cashed out by the session first.
 * Rejects, with a message for the player, when the money is not enough.
 */
export async function sitDown(setup: TableSetup): Promise<void> {
  lastSetup.write(setup);
  sound.unlock(); // phones allow sound only after a tap, and this one comes just before the first cards
  const session = await loadGame().catch(() => null);
  if (!session) return sayMissing('The table');
  await session.open(setup);
  navigate('table');
}

/** Goes back to the table that was left open. The table itself shows how loading goes on, and what went wrong, so nothing waits here. */
export function goOn(): void {
  sound.unlock();
  navigate('table');
  loadGame()
    .then((session) => session.resume())
    .catch(() => {});
}

/** Runs something once the page has a moment to spare. The function it returns calls it off. */
export function whenIdle(run: () => void, { after, latest }: { readonly after: number; readonly latest: number }): () => void {
  // Safari has no idle callback. After a while the first picture is on screen there too.
  if (!('requestIdleCallback' in window)) {
    const timer = setTimeout(run, after);
    return () => clearTimeout(timer);
  }
  const waiting = requestIdleCallback(run, { timeout: latest });
  return () => cancelIdleCallback(waiting);
}

/**
 * Loads the table, and after it the engine, while the player is still choosing: a slow line would give the table only a
 * small share next to the engine. If that fails the table tries again, and says what is wrong.
 */
export const warmUp = (): (() => void) =>
  whenIdle(() => void loadGame().then(loadEngine).catch(() => {}), { after: 500, latest: 2500 });
