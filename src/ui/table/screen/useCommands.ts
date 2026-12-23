import { useEffect } from 'react';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { useLatest } from '@/ui/kit';
import { commandOf, type Command } from './keys';

/** Somebody else needs the key: a sheet, an open menu, a text field, or the button that was reached with Tab. */
function isTaken({ defaultPrevented, key, target }: KeyboardEvent): boolean {
  if (defaultPrevented || document.getElementById('root')?.inert) return true;
  if (document.querySelector(':popover-open:not([popover=manual])')) return true;
  if (!(target instanceof HTMLElement)) return false;
  if (target.matches('input, textarea, select, [contenteditable]')) return true;
  return (key === 'Enter' || key === ' ') && target.matches(':is(a, button):focus-visible');
}

/**
 * Listens for the keys of the table. `handle` gets the time of the press and says
 * whether the key meant something; the next listener gets it otherwise.
 */
export function useCommands(handle: (command: Command, pressedAt: number) => boolean): void {
  const enabled = useStore(settings, ({ keyboard }) => keyboard);
  const latest = useLatest(handle);
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const command = isTaken(e) ? null : commandOf(e);
      if (command && latest.current(command, e.timeStamp)) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, latest]);
}
