import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { useKeys } from '@/ui/kit';
import { commandOf, type Command } from './keys';

/**
 * Listens for the keys of the table. `handle` gets the time of the press and says
 * whether the key meant something; the next listener gets it otherwise.
 */
export function useCommands(handle: (command: Command, pressedAt: number) => boolean): void {
  const enabled = useStore(settings, ({ keyboard }) => keyboard);
  useKeys(
    (e) => {
      const command = commandOf(e);
      return command !== null && handle(command, e.timeStamp);
    },
    { enabled },
  );
}
