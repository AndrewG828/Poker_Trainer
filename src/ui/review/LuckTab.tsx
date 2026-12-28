import type { HandReview } from '@/coach/types';
import { costOf } from '@/coach/words';
import { columnStyle, formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { Row, Section } from '@/ui/kit';
import { WinChart } from '@/ui/charts';

interface LuckTabProps {
  readonly review: HandReview;
  readonly units: AmountUnits;
}

/** What the cards did. Hindsight, and said so. */
export function LuckTab({ review: { decisions, outcome, luck, net, allInLuck, lossBb }, units }: LuckTabProps) {
  const cost = costOf(lossBb, units.bb);
  const style = { sign: true, ...columnStyle([net, allInLuck ?? 0, cost], units.units) };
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
          <Row title="Result" value={formatAmountWithUnit(net, units, style)} />
          {allInLuck !== null && (
            <Row
              title="Luck of the all-in"
              subtitle={allInLuck === 0 ? 'Exactly the average' : `${allInLuck > 0 ? 'Above' : 'Below'} what it brings on average`}
              value={formatAmountWithUnit(allInLuck, units, style)}
            />
          )}
          {decisions.length > 0 && (
            <Row title="Your decisions" subtitle={cost > 0 ? 'What they cost on average' : 'They gave nothing away'} value={formatAmountWithUnit(-cost, units, style)} />
          )}
        </Section>
      </div>
    </div>
  );
}
