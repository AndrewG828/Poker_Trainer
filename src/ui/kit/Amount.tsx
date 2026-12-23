import { useLayoutEffect, useRef } from 'react';
import type { HTMLAttributes } from 'react';
import { formatBb, formatMoney } from '@/poker/format';
import type { AmountUnits, NumberStyle } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { countTo } from './counting';
import { cx } from './cx';
import { useLatest } from './hooks';
import { prefersStill } from './motion';

export interface AmountProps extends NumberStyle, Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  readonly value: Cents;
  /** What the player wants to read: big blinds or money. Default money. */
  readonly units?: AmountUnits;
  /** Prints a small "bb" after an amount in big blinds. Default false. */
  readonly unit?: boolean;
  /** Length of the count from the old to the new value, in ms. 0 turns it off. Default 400. */
  readonly countMs?: number;
}

/** An amount in tabular figures that counts to its new value when it changes. */
export function Amount({ value, units, sign = false, fixed = false, unit = false, countMs = 400, className, ...rest }: AmountProps) {
  const text = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const inBb = units?.units === 'bb';
  const write = (v: Cents) => (inBb ? formatBb(v, units.bb, { sign, fixed }) : formatMoney(v, { sign, fixed }));
  const latest = useLatest(write);
  const [whole, part] = inBb ? [units.bb, units.bb / 10] : [100, 1];

  /* Written straight into the text node: a render per frame for eight stacks would cost more than the animation. */
  useLayoutEffect(() => {
    const from = shown.current;
    const node = text.current?.firstChild;
    if (from === value || !node) return;
    if (!countMs || prefersStill()) {
      shown.current = value;
      return;
    }
    node.nodeValue = latest.current(from); // before the first frame, or the new value would flash
    // Whole dollars stay whole on their way, or cents would flicker behind them.
    const step = !fixed && from % whole === 0 && value % whole === 0 ? whole : part;
    const stop = countTo({ from, to: value, step, ms: countMs }, (v) => {
      shown.current = v;
      node.nodeValue = latest.current(v);
    });
    return () => {
      stop();
      node.nodeValue = latest.current(value);
    };
  }, [value, countMs, fixed, whole, part, latest]);

  return (
    <span className={cx('num', className)} {...rest}>
      <span ref={text}>{write(value)}</span>
      {unit && inBb && <span className="k-unit"> bb</span>}
    </span>
  );
}
