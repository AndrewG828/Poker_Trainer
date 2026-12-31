import { useMemo } from 'react';
import type { Level, ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { movesOf } from './moves';
import type { Move } from './moves';

export interface Moves {
  readonly moves: readonly Move[];
  /** The words that the player has asked for. */
  readonly level: Level;
}

/** The moves of a decision, in the words and units of the player. */
export function useMoves(decision: ReviewedDecision | undefined, units: AmountUnits): Moves {
  const level = useStore(settings, (s) => s.level);
  return useMemo(() => ({ moves: decision ? movesOf(decision, level, units) : [], level }), [decision, level, units]);
}
