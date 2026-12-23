import { useState } from 'react';
import type { CSSProperties } from 'react';
import { formatPercent } from '@/poker/format';
import type { Position } from '@/poker/types';
import type { TableFormats } from './amounts';
import { Count, type Counting } from './Count';
import type { Box } from './layout';
import type { SeatLook } from './looks';
import type { PlateSpot } from './parts';
import { fitted, hasRoomFor, widthOf, type TextSizes } from './text';

interface PlateProps extends Pick<SeatLook, 'caption' | 'tone' | 'color' | 'figure' | 'amount' | 'isTurn'> {
  readonly spot: PlateSpot;
  readonly text: TextSizes;
  readonly formats: TableFormats;
  readonly counting: Counting | null;
  /** How long win chances take to count to a new value. */
  readonly chanceMs: number;
  /** At the beginning of the plate, for a seat without an avatar. */
  readonly badge?: Position;
  /** Shown in the plate when open cards cover its place at the avatar. */
  readonly position?: Position | null;
  /** Printed small after a stack. */
  readonly unit?: string | null;
}

/** Two lines about a player: who or what, and how much. */
export function Plate({ spot: { plate, isRow, aside, room }, caption, tone, color, figure, amount, isTurn, text, formats, counting, chanceMs, badge, position = null, unit = null }: PlateProps) {
  const written = figure === 'won' ? formats.won(amount) : figure === 'stack' ? formats.stack(amount) : figure === 'chance' ? formatPercent(amount) : 'All-in';
  const size = isRow && !aside ? undefined : fitted(widthOf(written, figure === 'stack' && unit !== null), text.figure, room);
  const where = position && <span className="f-position">{position}</span>;
  const bar = figure === 'chance' && (
    <span className="f-bar">
      <span style={{ transform: `scaleX(${amount})` }} />
    </span>
  );
  const second = (
    <span className="f-figure" data-kind={figure} style={{ ...(aside && placed(aside)), fontSize: size }}>
      {!isRow && position && hasRoomFor(written, position, text, room) && where}
      {figure === 'all-in' && <span className="f-allin">{written}</span>}
      {figure === 'chance' && <Chance share={amount} ms={chanceMs} />}
      {figure === 'stack' && <Count value={amount} format={formats.stack} counting={counting} />}
      {figure === 'stack' && unit && <span className="f-unit">{unit}</span>}
      {figure === 'won' && <span className="num">{written}</span>}
      {aside && bar}
    </span>
  );
  return (
    <>
      <span className="f-plate" data-row={isRow || undefined} data-turn={isTurn || undefined} data-won={tone === 'won' || undefined} style={placed(plate)}>
        {badge && <span className="f-badge">{badge}</span>}
        <span className="f-caption" data-tone={tone} style={color ? ({ '--action': color } as CSSProperties) : undefined}>
          {caption}
        </span>
        {aside ? where : second}
        {!aside && bar}
      </span>
      {aside && second}
    </>
  );
}

export const placed = ({ x, y, w, h }: Box): CSSProperties => ({ left: x, top: y, width: w, height: h });

/** Win chances change when a card has been turned over, not when the view does. So they count by themselves. */
function Chance({ share, ms }: { readonly share: number; readonly ms: number }) {
  const [shown, setShown] = useState<{ readonly share: number; readonly counting: Counting | null }>({ share, counting: null });
  if (shown.share !== share) setShown({ share, counting: ms > 0 ? { from: shown.share, at: 0, ms } : null });
  return <Count value={share} format={formatPercent} counting={shown.counting} />;
}
