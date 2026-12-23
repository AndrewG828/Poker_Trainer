import { useEffect } from 'react';
import { settings } from '@/store/settings';
import { useLatest } from '@/ui/kit';

interface ReplayCommands {
  readonly step: (direction: 1 | -1) => void;
  readonly stepDecision: (direction: 1 | -1) => void;
  readonly toggle: () => void;
  readonly start: () => void;
  readonly end: () => void;
}

const TEXT = 'input, textarea, select, [contenteditable]';

/** Arrows step, with Shift from decision to decision; Space plays, Home and End jump. Up and down still scroll the page. */
export function useReplayKeys(commands: ReplayCommands): void {
  const latest = useLatest(commands);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A slider or an open menu has first call on its keys.
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !settings.get().keyboard) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest(TEXT) || document.querySelector(':popover-open, dialog[open]')) return;
      const { step, stepDecision, toggle, start, end } = latest.current;
      switch (e.key) {
        case 'ArrowLeft':
        case 'ArrowRight':
          (e.shiftKey ? stepDecision : step)(e.key === 'ArrowRight' ? 1 : -1);
          break;
        case ' ':
          // Space presses the control that was reached with the keyboard.
          if (el?.closest('a, button')?.matches(':focus-visible')) return;
          if (!e.repeat) toggle();
          break;
        case 'Home':
          start();
          break;
        case 'End':
          end();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [latest]);
}
