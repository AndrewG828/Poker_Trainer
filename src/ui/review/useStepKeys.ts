import { useEffect } from 'react';
import type { RefObject } from 'react';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { useLatest } from '@/ui/kit';

/** Controls that have a use for the arrow keys themselves. */
const TAKES_ARROWS = 'input, textarea, select, [role=slider], [role=radiogroup], [popover]';

/** Left and right arrow keys, wherever the focus is, as long as nothing covers `inside` and nothing else wants them. */
export function useStepKeys(inside: RefObject<HTMLElement | null>, onStep: (step: -1 | 1) => void): void {
  const isOn = useStore(settings, (s) => s.keyboard);
  const latest = useLatest(onStep);
  useEffect(() => {
    if (!isOn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : null;
      if (step === null || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (!inside.current || inside.current.closest('[inert]')) return;
      if (e.target instanceof Element && e.target.closest(TAKES_ARROWS)) return;
      e.preventDefault();
      latest.current(step);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOn, inside, latest]);
}
