import { DecisionSummary, GradeLegend, LineChart } from '@/ui/charts';
import { counted } from '@/ui/hands/listing';
import { ENOUGH_DECISIONS, ENOUGH_HANDS, MANY_HANDS } from './play';
import { bbs, changeWords, gradeWords, inBb } from './sentences';
import type { Study } from './study';
import { evenly, named } from './time';

interface Props {
  readonly study: Study;
  readonly now: number;
}

/** What the page is about: how well the hands were played, whatever the cards did. */
export const PlaySection = (props: Props) => (
  <section className="pg-cards">
    <Loss {...props} />
    <Decisions {...props} />
  </section>
);

function Loss({ study: { reviewed, report, change, curve, folding }, now }: Props) {
  if (reviewed.length === 0) {
    return (
      <div className="pg-card k-surface">
        <h2 className="pg-say">What you give up</h2>
        <p className="pg-text">You will see it here as soon as the coach has looked at your hands.</p>
      </div>
    );
  }
  if (reviewed.length < ENOUGH_HANDS) {
    const total = reviewed.reduce((sum, hand) => sum + hand.lossBb, 0);
    return (
      <div className="pg-card k-surface">
        <h2 className="pg-label">Given up so far</h2>
        <p className="pg-hero">
          {bbs(total)} <span>bb</span>
        </p>
        <p className="pg-text">
          In {counted(reviewed.length)}, balanced play would have made {total < 0.05 ? 'no more than you' : 'this much more'} with the same cards.
        </p>
      </div>
    );
  }
  const [bold, rest] = change ? changeWords(change) : ['', `Whether it gets better will show after ${MANY_HANDS} hands`];
  return (
    <div className="pg-card k-surface">
      <div className="pg-scrub">
        <div className="pg-top">
          <h2 className="pg-label">Given up per 100 hands</h2>
          <p className="pg-hero">
            {bbs(report.lossPer100)} <span>bb</span>
          </p>
          <p className="pg-change">
            <b data-trend={change?.trend}>{bold}</b>
            {rest}
          </p>
        </div>
        {curve && (
          <LineChart
            series={[{ label: `Average of ${curve.window} hands`, color: 'var(--data-1)', values: curve.values, area: true }]}
            x={evenly(curve.values)}
            height={150}
            formatX={named(curve.times, now)}
            formatY={inBb}
            formatTick={(bb) => bbs(bb)}
            label="Given up per 100 hands over time"
          />
        )}
      </div>
      <p className="pg-foot">
        {curve && `Each point is the average of ${curve.window.toLocaleString('en-US')} hands. `}
        Balanced play gives up nothing, folding every single hand about {Math.round(folding)}{'\u00a0'}bb.
      </p>
    </div>
  );
}

function Decisions({ study: { report, costliest } }: Props) {
  const { decisions, byGrade } = report;
  const isEnough = decisions >= ENOUGH_DECISIONS;
  return (
    <div className="pg-card k-surface">
      <h2 className="pg-say">{isEnough ? gradeWords(costliest) : 'Your decisions'}</h2>
      <div className="pg-middle">{isEnough ? <DecisionSummary byGrade={byGrade} /> : <GradeLegend byGrade={byGrade} />}</div>
      <p className="pg-foot">
        {isEnough
          ? `${decisions.toLocaleString('en-US')} decisions. Obvious ones, like folding seven\u2011two, are left out.`
          : `Obvious ones, like folding seven\u2011two, are left out. The share of good decisions means something from ${ENOUGH_DECISIONS} on.`}
      </p>
    </div>
  );
}
