import { memo } from 'react';
import type { Cents } from '@/poker/types';
import { chipsFor, THICKNESS } from './chipStack';

/* A disc seen from the front and a little from above. All numbers are in units of the drawing, in which it is 28 wide. */
const RX = 13.4;
const RY = 5.8;
/** Room for the outline. */
const EDGE = 0.6;
const WIDTH = 2 * (RX + EDGE);
const THICK = THICKNESS * WIDTH;

/** The visible half of the side, from the left corner to the right one. */
const SIDE = `M${-RX} 0V${THICK}A${RX} ${RY} 0 0 0 ${RX} ${THICK}V0`;
/** Light inlays on the side. They get narrower towards the corners, as on anything round. */
const INLAYS = [-0.8, 0, 0.8]
  .map((angle) => {
    const [from, to] = [angle - 0.17, angle + 0.17].map((a) => [Math.sin(a) * RX, Math.cos(a) * RY]);
    return `M${from[0]} ${from[1]}V${from[1] + THICK}L${to[0]} ${to[1] + THICK}V${to[1]}Z`;
  })
  .join('');

interface ChipsProps {
  readonly amount: Cents;
  readonly bb: Cents;
  /** Width of a disc in px. */
  readonly size: number;
}

/** A small stack of chips. Decorative: the amount is always printed beside it. */
export const Chips = memo(function Chips({ amount, bb, size }: ChipsProps) {
  const discs = chipsFor(amount, bb);
  const height = 2 * (RY + EDGE) + discs.length * THICK;
  return (
    <svg className="f-chips" width={size} height={(size * height) / WIDTH} viewBox={`${-WIDTH / 2} ${-RY - EDGE} ${WIDTH} ${height}`} aria-hidden="true">
      {discs.map((color, i) => (
        <g key={i} data-chip={color} transform={`translate(0 ${(discs.length - 1 - i) * THICK})`}>
          <path className="f-chip-side" d={SIDE} />
          <path className="f-chip-inlay" d={INLAYS} />
          <ellipse className="f-chip-face" rx={RX} ry={RY} />
          {i === discs.length - 1 && <ellipse className="f-chip-ring" rx={RX * 0.62} ry={RY * 0.6} />}
        </g>
      ))}
    </svg>
  );
});
