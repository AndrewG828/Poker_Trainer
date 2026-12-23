import { useMemo } from 'react';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';

/** The units the player has chosen, as the format functions want them. */
export function useUnits(bb: Cents): AmountUnits {
  const units = useStore(settings, (s) => s.units);
  return useMemo(() => ({ units, bb }), [units, bb]);
}
