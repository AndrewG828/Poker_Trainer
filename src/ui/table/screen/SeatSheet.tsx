import type { Friend, SeenPlay } from '@/game/types';
import { formatAmountWithUnit, formatPercent, type AmountUnits } from '@/poker/format';
import type { SeatView } from '@/poker/types';
import { STYLES } from '@/store/bots';
import type { Bot } from '@/store/types';
import { placeOf } from '@/ui/friends/words';
import { Avatar, Sheet } from '@/ui/kit';
import { adviceAgainst, seenOf } from './opponent';

interface SeatSheetProps {
  readonly open: boolean;
  readonly bot: Bot;
  readonly seat: SeatView;
  readonly seen: SeenPlay | undefined;
  readonly players: number;
  readonly units: AmountUnits;
  /** At a table with friends: how they are doing. */
  readonly friend?: Friend;
  readonly onClose: () => void;
}

const NOTHING_SEEN: SeenPlay = { hands: 0, entered: 0, raised: 0, bets: 0, calls: 0 };

/** Who sits there, how they play, and what they have shown so far. */
export function SeatSheet({ open, bot, seat, seen = NOTHING_SEEN, players, units, friend, onClose }: SeatSheetProps) {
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
              {bot.person ? 'Friend' : label} · <span className="num">{formatAmountWithUnit(seat.stack, units)}</span>
            </span>
          </span>
        </span>
      }
    >
      {bot.person ? (
        friend && <p className="ts-seat-text">{standing(friend, units)}</p>
      ) : (
        <div className="ts-seat-text">
          <p>{description}</p>
          <p className="ts-seat-blurb">{bot.blurb}</p>
        </div>
      )}
      {enters !== null && raises !== null && (
        <dl className="ts-seat-seen k-card">
          <Fact name={hands === 1 ? 'Hand seen' : 'Hands seen'} value={String(hands)} />
          <Fact name="Enters" value={formatPercent(enters)} />
          <Fact name="Raises" value={formatPercent(raises)} />
          <Fact name="Bets per call" value={betsPerCall === null ? '–' : betsPerCall.toFixed(1)} />
        </dl>
      )}
      <p className="ts-seat-advice">{adviceAgainst(seen, players, bot.person)}</p>
    </Sheet>
  );
}

/** "Has won 12.5 bb so far. No connection." */
function standing(friend: Friend, units: AmountUnits): string {
  const { net } = friend;
  const result = net === 0 ? 'Even so far' : `Has ${net > 0 ? 'won' : 'lost'} ${formatAmountWithUnit(Math.abs(net), units)} so far`;
  const place = placeOf(friend);
  return `${result}.${place ? ` ${place}.` : ''}`;
}

function Fact({ name, value }: { readonly name: string; readonly value: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}
