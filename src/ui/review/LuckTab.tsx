import type { HandReview } from '@/coach/types';
import { formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { Row, Section } from '@/ui/kit';
import { WinChart } from '@/ui/charts';
import { formatAverageWithUnit } from './words';

interface LuckTabProps {
  readonly review: HandReview;
  readonly units: AmountUnits;
}

/** What the cards did. Hindsight, and said so. */
export function LuckTab({ review: { decisions, outcome, luck, net, allInLuck, lossBb }, units }: LuckTabProps) {
  const cost = Math.round(lossBb * units.bb);
  return (
    <div className="rv-tab rv-columns">
      <div className="rv-column">
        <div className="rv-verdict">
          <h2 className="rv-headline">{outcome.label}</h2>
          <p className="rv-body">{outcome.text}</p>
        </div>
        {luck.length > 0 && (
          <Section title="Your chance to win, in hindsight" padded footer="Nobody can know the other cards while playing. This shows what the deck did, not how good a decision was.">
            <WinChart points={luck} />
          </Section>
        )}
      </div>
      <div className="rv-column">
        <Section title="The money">
          <Row title="Result" value={formatAmountWithUnit(net, units, { sign: true })} />
          {allInLuck !== null && (
            <Row
              title="Luck of the all-in"
              subtitle={allInLuck === 0 ? 'Exactly the average' : `${allInLuck > 0 ? 'Above' : 'Below'} what it brings on average`}
              value={formatAmountWithUnit(allInLuck, units, { sign: true })}
            />
          )}
          {decisions.length > 0 && (
            <Row title="Your decisions" subtitle={cost > 0 ? 'What they cost on average' : 'They gave nothing away'} value={formatAverageWithUnit(-cost, units)} />
          )}
        </Section>
      </div>
    </div>
  );
}
