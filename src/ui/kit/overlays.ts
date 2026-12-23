/* overlays.ts : which sheets are open. A modal one makes everything beneath it inert: the app and lower sheets.
   Sheets, popovers and toasts are rendered next to #root, so they stay reachable while the app is not. */

interface Overlay {
  readonly el: HTMLElement;
  readonly modal: boolean;
}

const stack: Overlay[] = [];

/** Registers an open sheet. Returns the function that takes it away again. */
export function openOverlay(el: HTMLElement, modal: boolean): () => void {
  const entry = { el, modal };
  stack.push(entry);
  sync();
  return () => {
    stack.splice(stack.indexOf(entry), 1);
    el.inert = false;
    sync();
  };
}

/** True while a menu or another small panel is open that closes by itself, on Escape or on a press elsewhere. */
export const isPopoverOpen = (): boolean => document.querySelector(':popover-open:not([popover=manual])') !== null;

/** True for the sheet that Escape should close: the topmost one, unless a menu is open over it. */
export const isTopOverlay = (el: HTMLElement): boolean => stack.at(-1)?.el === el && !isPopoverOpen();

function sync(): void {
  const topModal = stack.findLastIndex((o) => o.modal);
  const app = document.getElementById('root');
  if (app) app.inert = topModal >= 0;
  stack.forEach((o, i) => {
    o.el.inert = i < topModal;
  });
}
