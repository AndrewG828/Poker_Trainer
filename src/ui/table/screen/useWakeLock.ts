import { useEffect } from 'react';

/** After this long without a touch the player has left, and the screen may go dark. */
const AWAY_MS = 5 * 60_000;

/** Keeps the screen on while the player only thinks or watches. */
export function useWakeLock(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let isAsking = false;
    let away: ReturnType<typeof setTimeout>;
    const stop = new AbortController();
    const release = () => {
      void lock?.release();
      lock = null;
    };
    const hold = async () => {
      if (isAsking || document.hidden || (lock && !lock.released)) return;
      isAsking = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (stop.signal.aborted) release();
      } catch {
        // Low battery, or not allowed. The screen then goes dark as usual.
      }
      isAsking = false;
    };
    const awake = () => {
      clearTimeout(away);
      away = setTimeout(release, AWAY_MS);
      void hold();
    };
    awake();
    for (const event of ['pointerdown', 'keydown']) window.addEventListener(event, awake, { passive: true, signal: stop.signal });
    // The browser takes the lock away whenever the page is hidden.
    document.addEventListener('visibilitychange', awake, { signal: stop.signal });
    return () => {
      stop.abort();
      clearTimeout(away);
      release();
    };
  }, []);
}
