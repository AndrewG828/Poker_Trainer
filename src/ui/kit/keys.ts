/* keys.ts : keys that work wherever the focus is, as long as nobody else needs them. */
import { useEffect } from 'react';
import type { RefObject } from 'react';
import { useLatest } from './hooks';
import { isPopoverOpen } from './overlays';

/** The parts of a press that say what it means. */
export type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat'>;

export interface KeysOptions {
  /** Keys can be switched off in the settings. */
  readonly enabled: boolean;
  /** For keys of a part that may itself lie in a sheet. Left out, they belong to the screen, which every sheet covers. */
  readonly within?: RefObject<HTMLElement | null>;
}

/** An open menu, a text field, and the control that was reached with Tab come first. So does whoever already took the key. */
function isTaken({ defaultPrevented, key, target }: KeyboardEvent): boolean {
  if (defaultPrevented || isPopoverOpen()) return true;
  if (!(target instanceof Element)) return false;
  return target.matches('input, textarea, select, [contenteditable]') || ((key === 'Enter' || key === ' ') && target.matches(':is(a, button):focus-visible'));
}

/** Listens for keys. `handle` says whether the press meant something; the next listener and the browser get it otherwise. */
export function useKeys(handle: (e: KeyboardEvent) => boolean, { enabled, within }: KeysOptions): void {
  const latest = useLatest(handle);
  useEffect(() => {
    if (!enabled) return;
    const isCovered = () => (within ? !within.current || within.current.closest('[inert]') !== null : document.getElementById('root')?.inert === true);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isTaken(e) && !isCovered() && latest.current(e)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, within, latest]);
}
