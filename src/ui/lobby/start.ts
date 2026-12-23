/** The ways to the table, and getting its engine ready in advance. */
import { brain, session } from '@/game/app';
import { sound } from '@/game/sound';
import type { TableSetup } from '@/store/types';
import { navigate, parseRoute } from '@/ui/kit';
import { lastSetup } from './setup';

/** On the way to another screen. The lobby stays visible until that one has loaded, and by then a fast finger has tapped again. */
export const isLeaving = (): boolean => parseRoute(location.hash).screen !== 'play';

/**
 * Buys in and goes to the new table. An open one is cashed out by the session first.
 * Rejects, with a message for the player, when the money is not enough.
 */
export async function sitDown(setup: TableSetup): Promise<void> {
  lastSetup.write(setup);
  sound.unlock(); // phones allow sound only after a tap, and this one comes just before the first cards
  await session.open(setup);
  navigate('table');
}

/** Goes back to the table that was left open. The table itself shows how loading goes on, so nothing waits here. */
export function goOn(): void {
  sound.unlock();
  void session.resume();
  navigate('table');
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

/** Loads the engine while the player is still choosing. If that fails the table tries again, and says what is wrong. */
export const warmUp = (): (() => void) => whenIdle(() => void brain.init().catch(() => {}), { after: 500, latest: 2500 });
