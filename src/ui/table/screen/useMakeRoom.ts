import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';
import { roomFor } from './room';

/**
 * While the coach speaks, the table draws together until the whole board stands free. `card` is the selector of
 * the open card. Everything is measured before any transform, so it does not matter whether something still moves.
 */
export function useMakeRoom(screen: RefObject<HTMLElement | null>, card: string | null): void {
  useLayoutEffect(() => {
    const coach = card === null ? null : document.querySelector<HTMLElement>(card);
    const table = screen.current?.querySelector<HTMLElement>('.ts-stage');
    if (!coach || !table) return;
    let board: HTMLElement | null = null;
    let [width, end, scale] = [0, 0, 1];
    const measure = () => {
      if (!board) {
        board = table.querySelector<HTMLElement>('.f-board');
        if (!board) return;
        observer.observe(board); // it follows a turned phone a moment later than the table around it
      }
      const now = lowerEdge(board, table);
      // Only a turned phone may let it grow again: a table that breathes with every new text would be restless.
      if (table.offsetWidth !== width || now !== end) scale = 1;
      width = table.offsetWidth;
      end = now;
      const room = roomFor(placeOf(coach), { ...placeOf(table), width, height: table.offsetHeight }, end, scale);
      scale = room.scale;
      table.style.scale = `${scale}`;
      table.style.translate = `${room.x}px ${room.y}px`;
    };
    // The felt draws its board only when it knows its own size. By the time this reports, it does.
    const observer = new ResizeObserver(measure);
    observer.observe(coach);
    observer.observe(table);
    return () => {
      observer.disconnect();
      table.style.scale = table.style.translate = '';
    };
  }, [screen, card]);
}

/** Screen and card both fill the window or stand in it, so they count from the same corner. */
const placeOf = (el: HTMLElement) => ({ x: el.offsetLeft, y: el.offsetTop });

/** How far down something reaches, from the upper edge of an element around it. */
function lowerEdge(inner: HTMLElement, outer: HTMLElement): number {
  let edge = inner.offsetHeight;
  for (let el: Element | null = inner; el instanceof HTMLElement && el !== outer; el = el.offsetParent) edge += el.offsetTop;
  return edge;
}
