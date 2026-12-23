import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { useKeys } from '@/ui/kit';
import { commandOf, type Command } from './keys';

/** The next key is for the drill, not for a button that was used before. */
export function freeKeys(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/** Listens for the keys of the drill, unless they are switched off in the settings. */
export function useCommands(handle: (command: Command) => void): void {
  const enabled = useStore(settings, ({ keyboard }) => keyboard);
  useKeys(
    (e) => {
      const command = commandOf(e);
      if (!command) return false;
      freeKeys();
      handle(command);
      return true;
    },
    { enabled },
  );
}
