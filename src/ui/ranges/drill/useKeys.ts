import { useEffect } from 'react';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { useLatest } from '@/ui/kit';
import { type Command, commandOf } from './keys';

/** Somebody else needs the key: a sheet, an open menu, or a button that was reached with Tab. */
function isTaken({ defaultPrevented, key, target }: KeyboardEvent): boolean {
  if (defaultPrevented || document.getElementById('root')?.inert) return true;
  if (document.querySelector(':popover-open:not([popover=manual])')) return true;
  return target instanceof HTMLElement && (key === 'Enter' || key === ' ') && target.matches(':is(a, button):focus-visible');
}

/** The next key is for the drill, not for a button that was used before. */
export function freeKeys(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/** Listens for the keys of the drill, unless they are switched off in the settings. */
export function useKeys(handle: (command: Command) => void): void {
  const isOn = useStore(settings, ({ keyboard }) => keyboard);
  const latest = useLatest(handle);
  useEffect(() => {
    if (!isOn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const command = isTaken(e) ? null : commandOf(e);
      if (!command) return;
      // Space would scroll the page otherwise.
      e.preventDefault();
      freeKeys();
      latest.current(command);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOn, latest]);
}
