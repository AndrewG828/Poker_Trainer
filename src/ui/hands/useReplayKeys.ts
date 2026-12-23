import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { useKeys } from '@/ui/kit';

interface ReplayCommands {
  readonly step: (direction: 1 | -1) => void;
  readonly stepDecision: (direction: 1 | -1) => void;
  readonly toggle: () => void;
  readonly start: () => void;
  readonly end: () => void;
}

/** Arrows step, with Shift from decision to decision; Space plays, Home and End jump. Up and down still scroll the page. */
export function useReplayKeys({ step, stepDecision, toggle, start, end }: ReplayCommands): void {
  const enabled = useStore(settings, ({ keyboard }) => keyboard);
  useKeys(
    ({ key, shiftKey, ctrlKey, metaKey, altKey, repeat }) => {
      if (ctrlKey || metaKey || altKey) return false;
      switch (key) {
        case 'ArrowLeft':
        case 'ArrowRight':
          (shiftKey ? stepDecision : step)(key === 'ArrowRight' ? 1 : -1);
          return true;
        case ' ':
          // Held down it does nothing more, and it must not scroll the page either.
          if (!repeat) toggle();
          return true;
        case 'Home':
          start();
          return true;
        case 'End':
          end();
          return true;
        default:
          return false;
      }
    },
    { enabled },
  );
}
