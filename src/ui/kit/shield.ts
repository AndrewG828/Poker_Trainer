/* shield.ts : a press beside an open menu closes the menu and does nothing else, as everywhere on an iPhone.
   The browser closes it by itself, but would also hand the press on to what lies underneath. */
import { isPopoverOpen } from './overlays';

let holders = 0;
let isBeside = false;

function onDown(e: PointerEvent): void {
  // The menu is still open at this moment: the browser waits until the finger is lifted. Its button closes it too.
  isBeside = isPopoverOpen() && e.target instanceof Element && !e.target.closest('[popover], [popovertarget]');
  stop(e);
}

function stop(e: Event): void {
  if (isBeside) e.stopPropagation();
}

function onClick(e: MouseEvent): void {
  // Without a pointer it is a key on a button, long after that press.
  if (!isBeside || e.detail === 0) return;
  e.stopPropagation();
  e.preventDefault();
}

/**
 * Every popover holds the shield for as long as it is mounted, open or not: the click that has to be caught comes
 * after it has closed. Returns the function that lets go.
 */
export function holdShield(): () => void {
  if (holders++ === 0) {
    document.addEventListener('pointerdown', onDown, { capture: true });
    document.addEventListener('touchstart', stop, { capture: true, passive: true });
    document.addEventListener('click', onClick, { capture: true });
  }
  return () => {
    if (--holders > 0) return;
    document.removeEventListener('pointerdown', onDown, { capture: true });
    document.removeEventListener('touchstart', stop, { capture: true });
    document.removeEventListener('click', onClick, { capture: true });
  };
}
