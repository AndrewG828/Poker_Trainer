import type { SeenPlay } from '@/game/types';
import { formatAmountWithUnit, formatPercent, type AmountUnits } from '@/poker/format';
import type { SeatView } from '@/poker/types';
import { STYLES } from '@/store/bots';
import type { Bot } from '@/store/types';
import { Avatar, Sheet } from '@/ui/kit';
import { adviceAgainst, seenOf } from './opponent';

interface SeatSheetProps {
  readonly open: boolean;
  readonly bot: Bot;
  readonly seat: SeatView;
  readonly seen: SeenPlay | undefined;
  readonly players: number;
  readonly units: AmountUnits;
  readonly onClose: () => void;
}

const NOTHING_SEEN: SeenPlay = { hands: 0, entered: 0, raised: 0, bets: 0, calls: 0 };

/** Who sits there, how they play, and what they have shown so far. */
export function SeatSheet({ open, bot, seat, seen = NOTHING_SEEN, players, units, onClose }: SeatSheetProps) {
  const { label, description } = STYLES[bot.style];
  const { hands, enters, raises, betsPerCall } = seenOf(seen);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      detents={['fit']}
      className="ts-seat"
      title={
        <span className="ts-seat-head">
          <Avatar name={bot.name} colors={bot.colors} size={48} />
          <span className="ts-seat-name">
            <span>{bot.name}</span>
            <span className="ts-seat-style">
              {label} · <span className="num">{formatAmountWithUnit(seat.stack, units)}</span>
            </span>
          </span>
        </span>
      }
    >
      <div className="ts-seat-text">
        <p>{description}</p>
        <p className="ts-seat-blurb">{bot.blurb}</p>
      </div>
      {enters !== null && raises !== null && (
        <dl className="ts-seat-seen k-card">
          <Fact name={hands === 1 ? 'Hand seen' : 'Hands seen'} value={String(hands)} />
          <Fact name="Enters" value={formatPercent(enters)} />
          <Fact name="Raises" value={formatPercent(raises)} />
          <Fact name="Bets per call" value={betsPerCall === null ? '–' : betsPerCall.toFixed(1)} />
        </dl>
      )}
      <p className="ts-seat-advice">{adviceAgainst(seen, players)}</p>
    </Sheet>
  );
}

function Fact({ name, value }: { readonly name: string; readonly value: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}
