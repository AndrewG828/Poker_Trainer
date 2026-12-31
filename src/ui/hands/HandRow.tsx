import { memo } from 'react';
import type { Grade, HandSummary } from '@/coach/types';
import { capital, costOf } from '@/coach/words';
import { formatAmount, formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { SEAT_NAMES } from '@/poker/seatNames';
import { CardRow, spokenCard } from '@/ui/cards';
import { GRADE_WORDS, GradeGlyph, PeopleIcon } from '@/ui/kit';
import { ending, highFirst, isQuiet, nameWithoutGrade, worstGrade } from './reading';
import { timeOfDay } from './when';

interface HandRowProps {
  readonly hand: HandSummary;
  readonly href: string;
  readonly units: AmountUnits['units'];
  readonly fixed?: boolean;
}

/** One hand of the list. Hands without anything to learn are lower and quieter, so the others stand out. */
export const HandRow = memo(function HandRow({ hand, href, units, fixed }: HandRowProps) {
  const quiet = isQuiet(hand);
  const grade = quiet ? null : worstGrade(hand);
  const money = { units, bb: hand.bb };
  const net = formatAmount(hand.net, money, { sign: true, fixed });
  const cost = costOf(hand.lossBb, hand.bb);
  return (
    <a className="hh-row" href={href} data-quiet={quiet || undefined} aria-label={spoken(hand, grade, units)}>
      <span className="hh-mark">{grade && <GradeGlyph grade={grade} size={24} />}</span>
      <span className="hh-cards">
        <CardRow className="hh-hole" cards={highFirst(hand.hole)} width={quiet ? 18 : 22} gap={2} />
        {hand.board.length > 0 && <CardRow className="hh-board" cards={hand.board} width={18} gap={2} />}
      </span>
      <span className="hh-words">
        <span className="hh-verdict">
          <b>{grade ? GRADE_WORDS[grade] : nameWithoutGrade(hand)}</b>
          {cost > 0 && <span className="num"> {formatAmountWithUnit(-cost, money)}</span>}
        </span>
        <span className="hh-seat">
          {hand.friends && <PeopleIcon size={14} className="hh-friends" />}
          {SEAT_NAMES[hand.position].short}
          {hand.friends && <span className="hh-with">, friends</span>}
          <span className="hh-players">, {hand.players} players</span>
        </span>
        <span className="hh-ending">{quiet ? '' : ending(hand)}</span>
        <span className="hh-time num">{timeOfDay(hand.time)}</span>
      </span>
      <span className="hh-net num" data-won={hand.net > 0 || undefined}>
        {net}
      </span>
    </a>
  );
});

/** The whole row as one sentence for screen readers. */
function spoken(hand: HandSummary, grade: Grade | null, units: AmountUnits['units']): string {
  const money = { units, bb: hand.bb };
  const amount = (cents: number) => formatAmountWithUnit(Math.abs(cents), money).replace(' bb', ' big blinds');
  const cards = (list: readonly number[]) => list.map(spokenCard).join(', ');
  const cost = costOf(hand.lossBb, hand.bb);
  const verdict = grade ? `${GRADE_WORDS[grade]}${cost > 0 ? `, about ${amount(cost)} given up` : ''}` : nameWithoutGrade(hand);
  const result = hand.net === 0 ? 'Broke even' : `${hand.net > 0 ? 'Won' : 'Lost'} ${amount(hand.net)}`;
  return [
    cards(highFirst(hand.hole)),
    `${capital(SEAT_NAMES[hand.position].spoken)}, ${hand.players} players${hand.friends ? ', with friends' : ''}`,
    hand.board.length > 0 && `Board: ${cards(hand.board)}`,
    verdict,
    result,
    timeOfDay(hand.time),
  ]
    .filter(Boolean)
    .join('. ');
}
