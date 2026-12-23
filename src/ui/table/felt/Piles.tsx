import type { Cents } from '@/poker/types';
import { Chips } from './Chips';
import { useMotion } from './motion';
import type { Chipped } from './moves';
import { discSize } from './parts';

interface PilesProps {
  /** Overrides `amount` while chips are on their way. */
  readonly piles?: readonly Chipped[] | undefined;
  readonly amount?: Cents;
  readonly bb: Cents;
  /** px for the highest stack. */
  readonly height: number;
}

/** Stacks of chips that stand in the same place. */
export function Piles({ amount = 0, piles = [{ amount, motion: null }], bb, height }: PilesProps) {
  const size = discSize(height);
  // Chips that come or go need their room even before there are any.
  if (piles.every((pile) => pile.amount <= 0 && !pile.motion)) return null;
  return (
    <span className="f-piles" style={{ width: size, height }}>
      {piles.map((pile, i) => pile.amount > 0 && <Pile key={`${i} ${pile.amount}`} {...pile} bb={bb} size={size} />)}
    </span>
  );
}

function Pile({ amount, motion, bb, size }: Chipped & { readonly bb: Cents; readonly size: number }) {
  const pile = useMotion<HTMLSpanElement>(motion);
  return (
    <span ref={pile} className="f-pile">
      <Chips amount={amount} bb={bb} size={size} />
    </span>
  );
}
