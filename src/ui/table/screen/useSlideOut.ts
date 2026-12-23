import { useLayoutEffect } from 'react';
import { useLinger } from '@/ui/kit';

const EXIT_MS = 320;

/**
 * Review card and hint are open for as long as they exist, so only the table can let them slide out before they go:
 * when the next hand comes, or the player has acted. `card` is the selector of the one meant. True while it is to be seen.
 */
export function useSlideOut(isOpen: boolean, card: string): boolean {
  const isShown = useLinger(isOpen, EXIT_MS);
  useLayoutEffect(() => {
    const el = document.querySelector(card);
    el?.toggleAttribute('data-closed', !isOpen);
    el?.toggleAttribute('inert', !isOpen);
  }, [isOpen, card]);
  return isShown;
}
