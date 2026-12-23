import { memo, useLayoutEffect, useRef } from 'react';
import type { Stage } from '@/game/timeline';
import { countTo } from '@/ui/kit';

/** Counts to the number that is shown, from another one. */
export interface Counting extends Stage {
  readonly from: number;
}

interface CountProps {
  readonly value: number;
  /** Has to stay the same function as long as numbers are written the same way. */
  readonly format: (value: number) => string;
  /** The smallest difference that it writes. */
  readonly step: number;
  readonly counting: Counting | null;
}

/** `text` with as many decimals as `goal`: "3.4" on the way to "4" would be wider than the room there is, and run into the word before it. */
function inStepWith(goal: string, text: string): string {
  const decimals = goal.split('.')[1]?.length ?? 0;
  const [whole, fraction = ''] = text.split('.');
  return decimals === 0 ? whole : `${whole}.${fraction.slice(0, decimals).padEnd(decimals, '0')}`;
}

/**
 * A number that can count to its value at a given time. The space it takes is that
 * of the final text all along, or everything beside it would tremble.
 *
 * The kit's `Amount` cannot wait for its turn and cannot be finished early, and
 * numbers here have to keep up with chips that do both.
 */
export const Count = memo(function Count({ value, format, step, counting }: CountProps) {
  const shown = useRef<HTMLSpanElement>(null);
  const text = format(value);

  // Written straight into the text node: a render for every frame would cost more than all the chips together.
  useLayoutEffect(() => {
    const node = shown.current?.firstChild;
    if (!node) return;
    node.nodeValue = text; // also ends a count that was cut short
    if (!counting || counting.from === value) return;
    const { from, at, ms } = counting;
    node.nodeValue = at > 0 ? format(from) : inStepWith(text, format(from));
    return countTo({ from, to: value, step, delay: at, ms }, (number) => {
      node.nodeValue = inStepWith(text, format(number));
    });
  }, [value, text, format, step, counting]);

  return (
    <span className="num f-count" data-final={text}>
      <span ref={shown}>{text}</span>
    </span>
  );
});
