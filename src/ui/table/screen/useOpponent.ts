import { useState } from 'react';
import type { Bot } from '@/store/types';
import { useLast } from './useLast';

interface Opponent {
  readonly isOpen: boolean;
  /** Index in `bots`, also while the sheet slides out. -1: nobody, or somebody who is no longer there. */
  readonly at: number;
  readonly open: (at: number) => void;
  readonly close: () => void;
}

/** Whose sheet is open. With friends a seat belongs to somebody else from one hand to the next, so this keeps the person. */
export function useOpponent(bots: readonly Bot[]): Opponent {
  const [who, setWho] = useState<string | null>(null);
  const last = useLast(who);
  const at = bots.findIndex(({ id }) => id === last);
  if (who !== null && at < 0) setWho(null);
  return { isOpen: who !== null && at >= 0, at, open: (index) => setWho(bots[index].id), close: () => setWho(null) };
}
