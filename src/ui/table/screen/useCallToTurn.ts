import { useEffect, useState } from 'react';
import { toast } from '@/ui/kit';
import { isCovered } from './useCovered';

const TOLD_MS = 5000;

/** What the player hears of their turn only when a sheet hides the dock. */
export function callOverSheets(text: string): void {
  if (isCovered()) toast(text, { ms: TOLD_MS });
}

/** With friends the clock runs, so sheets that only show something give way. `giveWay` closes them; the others stay, and the turn is told over them. */
export function useCallToTurn(isCalled: boolean, giveWay: () => void): void {
  const [wasCalled, setCalled] = useState(false);
  if (isCalled !== wasCalled) {
    setCalled(isCalled);
    if (isCalled) giveWay();
  }
  useEffect(() => {
    if (isCalled) callOverSheets('Your turn');
  }, [isCalled]);
}
