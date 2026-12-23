import { createContext, use } from 'react';
import { IconButton } from './IconButton';
import { GearIcon } from './icons';

export interface Shell {
  readonly openSettings: () => void;
}

/** What the app frame offers to every screen. Provided by App.tsx. */
export const ShellContext = createContext<Shell>({ openSettings: () => {} });

export function useShell(): Shell {
  return use(ShellContext);
}

/** The gear button in the top corner of every main screen. */
export function SettingsButton() {
  const { openSettings } = useShell();
  return (
    <IconButton label="Settings" onClick={openSettings}>
      <GearIcon />
    </IconButton>
  );
}
