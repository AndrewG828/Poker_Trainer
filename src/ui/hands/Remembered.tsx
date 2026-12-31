import type { DecisionSummary, HandSummary } from '@/coach/types';
import { costOf, listed } from '@/coach/words';
import { columnStyle, formatAmount, formatAmountWithUnit } from '@/poker/format';
import { formatMix, mixPercents } from '@/poker/percents';
import { SEAT_NAMES } from '@/poker/seatNames';
import { useStore } from '@/store/createStore';
import { FULL_HANDS } from '@/store/history';
import { settings } from '@/store/settings';
import { CardRow } from '@/ui/cards';
import { GRADE_WORDS, GradeGlyph, Row, Section, StatTile } from '@/ui/kit';
import { ending, highFirst, STREET_NAMES } from './reading';

interface RememberedProps {
  readonly hand: HandSummary;
  /** False when the full hand should still be here but could not be read. */
  readonly isOld: boolean;
}

/** A hand of which only the summary is left. */
export function Remembered({ hand, isOld }: RememberedProps) {
  const units = useStore(settings, (s) => s.units);
  const money = { units, bb: hand.bb };
  const unit = units === 'bb' ? 'bb' : undefined;
  const givenUp = costOf(hand.lossBb, hand.bb);
  const costs = hand.decisions.map(({ lossBb }) => costOf(lossBb, hand.bb));
  const style = columnStyle(costs, units);
  return (
    <div className="hr-remembered">
      <div className="hr-cards">
        <CardRow cards={highFirst(hand.hole)} width={64} gap={6} label="Your cards" />
        {hand.board.length > 0 && <CardRow cards={hand.board} width={44} gap={5} label="Board" />}
        <p>
          {SEAT_NAMES[hand.position].title}, {hand.players} players{hand.friends && ', with friends'}. {ending(hand)}.
        </p>
        <p className="hr-facts">
          {isOld
            ? `Too old for a replay: every action is kept only for your newest ${FULL_HANDS.toLocaleString('en-US')} hands.`
            : 'The course of this hand could not be read. Its summary is all that is left.'}
        </p>
      </div>
      <div className="hr-tiles">
        <StatTile label="Result" value={formatAmount(hand.net, money, { sign: true })} unit={unit} />
        {hand.reviewed ? (
          <StatTile label="Given up" value={formatAmount(givenUp, money)} unit={unit} detail={givenUp > 0 ? undefined : 'Nothing to improve'} />
        ) : (
          <StatTile label="Given up" value="–" detail="Never reviewed" />
        )}
      </div>
      {hand.decisions.length > 0 && (
        <Section title="Your decisions">
          {hand.decisions.map((d, i) => (
            <Row
              key={i}
              leading={<GradeGlyph grade={d.grade} size={28} />}
              title={`${STREET_NAMES[d.street]}: ${played(d)}`}
              subtitle={`${GRADE_WORDS[d.grade]}. ${balanced(d)}`}
              value={costs[i] > 0 ? formatAmountWithUnit(-costs[i], money, style) : undefined}
            />
          ))}
        </Section>
      )}
    </div>
  );
}

/** What the three kinds of action are called where nobody has bet, and where somebody has. */
function names({ street, spot, position }: DecisionSummary): Readonly<Record<DecisionSummary['did'], string>> {
  const isFree = spot === 'first-to-act' || spot === 'checked-to' || (spot === 'vs-limp' && position === 'BB');
  return { fold: 'fold', passive: isFree ? 'check' : 'call', aggressive: isFree && street > 0 ? 'bet' : 'raise' };
}

const played = (d: DecisionSummary): string => names(d)[d.did];

/** "Balanced play: fold 62% and raise 38%" */
function balanced(d: DecisionSummary): string {
  const words = names(d);
  const kinds = (['aggressive', 'passive', 'fold'] as const).toSorted((a, b) => d.gto[b] - d.gto[a]);
  const shares = kinds.map((kind) => d.gto[kind]);
  const [texts, percents] = [formatMix(shares), mixPercents(shares)];
  return `Balanced play: ${listed(kinds.flatMap((kind, i) => (percents[i] > 0 ? [`${words[kind]} ${texts[i]}`] : [])))}`;
}
