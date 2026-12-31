import { useEffect, useRef } from 'react';
import { toast } from '@/ui/kit';

const NOTICE_MS = 10_000;
/** Every message tells the time anew, and never quite the same. */
const SAME_MS = 1500;
const TOLD_MS = 4000;

/** Whoever reads the review does not see the light in the dock that runs out until the next hand. */
export function useNextHandNotice(nextAt: number | null, isReading: boolean): void {
  const toldFor = useRef(-Infinity);
  useEffect(() => {
    if (nextAt === null || !isReading || nextAt - toldFor.current < NOTICE_MS) return;
    const wait = nextAt - NOTICE_MS - performance.now();
    if (wait < -SAME_MS) return;
    const timer = setTimeout(() => {
      toldFor.current = nextAt;
      toast('The next hand comes in 10 seconds', { ms: TOLD_MS });
    }, Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [nextAt, isReading]);
}
