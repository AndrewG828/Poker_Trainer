import { useEffect } from 'react';

const find = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);

const placeToGoOn = (): HTMLElement | null => find('.dock:not([inert]) .dock-panel:not([data-leaving]) > [data-main]') ?? find('.dock:not([inert])') ?? find('.rv-card:not([inert])');

const isGone = (el: Element): boolean => !el.isConnected || el.closest('[inert]') !== null;

/** Enter belongs to the button that was reached with Tab. A question in the dock is answered with it, so the focus has to be there. */
export function bringFocusToDock(): void {
  const held = document.activeElement;
  if (held?.matches(':focus-visible') && !held.closest('.dock')) placeToGoOn()?.focus({ preventScroll: true });
}

export function useKeptFocus(): void {
  useEffect(() => {
    let held: Element | null = null;
    const note = ({ target }: FocusEvent) => {
      held = target instanceof Element && target.matches(':focus-visible') ? target : null;
    };
    const keep = () => {
      if (!held || !(isGone(held) || held.matches('.dock'))) return;
      const place = placeToGoOn();
      if (place !== held) place?.focus({ preventScroll: true });
    };
    const observer = new MutationObserver(keep);
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ['inert'] });
    document.addEventListener('focusin', note);
    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', note);
    };
  }, []);
}
