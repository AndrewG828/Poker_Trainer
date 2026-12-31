import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { callOverSheets } from './useCallToTurn';

/** Until then nobody has to think about the time. */
const SHOWN_MS = 20_000;
/** Said aloud at these seconds, and not at all the others. */
const SPOKEN: readonly number[] = [20, 10, 5];

/** Whole seconds that are left, or null while there is no hurry. */
function useSecondsLeft(endsAt: number | null): number | null {
  const [now, setNow] = useState(() => performance.now());
  const left = endsAt === null ? null : endsAt - now;
  useEffect(() => {
    if (endsAt === null) return;
    const remaining = endsAt - performance.now();
    if (remaining <= 0) return;
    const wait = remaining > SHOWN_MS ? remaining - SHOWN_MS : remaining % 1000 || 1000;
    const timer = setTimeout(() => setNow(performance.now()), wait + 5);
    return () => clearTimeout(timer);
  }, [endsAt, now]);
  return left === null || left > SHOWN_MS ? null : Math.max(0, Math.ceil(left / 1000));
}

/** The end of the time for a decision, on the upper edge of the dock. It lies over everything there, so nothing makes room for it. */
export function TurnClock({ endsAt }: { readonly endsAt: number | null }) {
  const left = useSecondsLeft(endsAt);
  const isShown = left !== null;
  useEffect(() => {
    if (isShown) callOverSheets(`Your turn: ${left} seconds left`);
  }, [isShown]);
  return (
    <>
      {left !== null && (
        <div className="dock-clock" style={{ '--left': left / (SHOWN_MS / 1000) } as CSSProperties} aria-hidden="true">
          <span className="num">{left}</span>
        </div>
      )}
      <span className="sr-only" role="status">
        {left !== null && SPOKEN.includes(left) && `${left} seconds left`}
      </span>
    </>
  );
}
