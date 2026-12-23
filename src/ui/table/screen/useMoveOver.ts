import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { EASE, prefersStill } from '@/ui/kit';

const MOVE_MS = 420;
/** Half the width the side panel takes: that is how far the middle moves. table.css makes the room. */
const SHIFT = 216;

/** Lets the table glide to its new middle when the review takes its place beside it, and back. */
export function useMoveOver(table: RefObject<HTMLElement | null>, isBeside: boolean): void {
  const was = useRef(isBeside);
  useLayoutEffect(() => {
    if (was.current === isBeside) return;
    was.current = isBeside;
    if (prefersStill()) return;
    const from = `${isBeside ? SHIFT : -SHIFT}px 0`;
    for (const part of table.current?.querySelectorAll('.ts-stage, .dock') ?? []) {
      part.animate([{ translate: from }, { translate: '0 0' }], { duration: MOVE_MS, easing: EASE.move });
    }
  }, [table, isBeside]);
}
