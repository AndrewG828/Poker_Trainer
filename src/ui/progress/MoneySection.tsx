import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { isMeasured } from '@/coach/progress';
import type { HandSummary } from '@/coach/types';
import { bankroll, todayChange, totalWorth, worthSeries } from '@/store/bankroll';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { LineChart } from '@/ui/charts';
import { counted } from '@/ui/hands/listing';
import { Section, useWide } from '@/ui/kit';
import { resultsOf, worthFrom, written, writtenShort } from './money';
import type { WinRate } from './money';
import { bbs, luckWords, winRateWords } from './sentences';
import type { Study } from './study';
import { evenly, named } from './time';

interface Props {
  readonly study: Study;
  readonly now: number;
}

/** From here on there is a curve to look at, and all-ins have happened often enough to talk about luck. */
const ENOUGH_FOR_CURVES = 20;

/** Second, because the money of a few hundred hands is mostly luck. */
export function MoneySection({ study, now }: Props) {
  const { own, winRate } = study;
  const measured = useMemo(() => own.filter(isMeasured), [own]);
  return (
    <Section title="Money" card={false}>
      <div className="pg-cards">
        <Worth study={study} now={now} />
        {measured.length >= ENOUGH_FOR_CURVES && <Luck measured={measured} missing={own.length - measured.length} now={now} />}
        {winRate && <Rate hands={own.length} winRate={winRate} />}
      </div>
    </Section>
  );
}

const dollars = (cents: number, sign = false): string => written(cents, 'money', sign);

function Worth({ study: { own, range }, now }: Props) {
  const total = useStore(totalWorth);
  const { reloads, reloaded } = useStore(bankroll);
  const series = useStore(worthSeries);
  const points = useMemo(() => (range === 'all' ? series : worthFrom(series, own[0]?.time ?? now)), [series, range, own, now]);
  const today = todayChange(series, now);
  const change = points.length > 1 ? points[points.length - 1].worth - points[0].worth : 0;
  // Beside the all-ins, whose card has more to say, there is room for a taller curve.
  const height = useWide() && reloads === 0 ? 208 : 150;
  return (
    <div className="pg-card k-surface">
      <div className="pg-scrub">
        <div className="pg-top">
          <h3 className="pg-label">You have</h3>
          <p className="pg-figure">{dollars(total)}</p>
          <p className="pg-change">
            <b data-trend={today > 0 ? 'better' : today < 0 ? 'worse' : undefined}>{today === 0 ? 'No change' : dollars(today, true)}</b> today
            {points.length > 1 && own.length > 0 && `, ${dollars(change, true)} over these ${counted(own.length)}`}
          </p>
        </div>
        {points.length >= ENOUGH_FOR_CURVES && (
          <LineChart
            series={[{ label: reloads > 0 ? 'Without free top-ups' : 'You had', color: 'var(--data-1)', values: points.map(({ worth }) => worth), area: true }]}
            x={evenly(points)}
            height={height}
            formatX={named(points.map(({ time }) => time), now)}
            formatY={(cents) => dollars(cents)}
            formatTick={(cents) => dollars(cents)}
            zero={false}
            label="Your money over time"
          />
        )}
      </div>
      {reloads > 0 && (
        <p className="pg-foot">
          You have topped up {reloads === 1 ? 'once' : reloads === 2 ? 'twice' : `${reloads} times`}, {dollars(reloaded)} in all. The curve leaves that out, so that it shows what you have won or lost.
        </p>
      )}
    </div>
  );
}

interface LuckProps {
  readonly measured: readonly HandSummary[];
  /** How many hands are not reviewed yet. */
  readonly missing: number;
  readonly now: number;
}

function Luck({ measured, missing, now }: LuckProps) {
  const units = useStore(settings, (s) => s.units);
  const { net, expected, times } = useMemo(() => resultsOf(measured, units), [measured, units]);
  const luck = net[net.length - 1] - expected[expected.length - 1];
  const amount = written(Math.abs(luck), units, false);
  const isSmall = Math.abs(luck) < 50; // half a big blind, or half a dollar
  return (
    <div className="pg-card k-surface">
      <h3 className="pg-say">
        {isSmall ? 'All-ins have paid about what they were worth' : luck > 0 ? `All-ins went your way: ${amount} more than your share` : `All-ins went against you: ${amount} less than your share`}
      </h3>
      <LineChart
        series={[
          { label: 'Result', color: 'var(--data-1)', values: net },
          { label: 'Without all-in luck', color: 'var(--data-2)', values: expected },
        ]}
        x={evenly(net)}
        height={172}
        formatX={named(times, now)}
        formatY={(sum) => written(sum, units)}
        formatTick={(sum) => writtenShort(sum, units)}
        label="Result, and result without all-in luck"
      />
      <p className="pg-foot">{luckWords(missing)}</p>
    </div>
  );
}

function Rate({ hands, winRate }: { readonly hands: number; readonly winRate: WinRate }) {
  const { rate, margin } = winRate;
  return (
    <div className="pg-card k-surface pg-whole pg-rate">
      <div>
        <h3 className="pg-say">{winRateWords(winRate)}</h3>
        <p className="pg-figure">
          {bbs(rate, { sign: true })} <span>bb per 100 hands</span>
        </p>
      </div>
      <Whiskers rate={rate} margin={margin} />
      <p className="pg-foot">
        In {counted(hands)} luck alone moves this number by up to {Math.round(margin)} bb either way. It takes tens of thousands of hands to settle. What you give up, at the top of the page, tells you much sooner.
      </p>
    </div>
  );
}

const whole = (bb: number): string => `${bb < 0 ? '−' : bb > 0 ? '+' : ''}${Math.abs(Math.round(bb))}`;

/** The rate and everything it could just as well be, with zero in between. */
function Whiskers({ rate, margin }: WinRate) {
  const [low, high] = [rate - margin, rate + margin];
  const reach = Math.max(Math.abs(low), Math.abs(high)) * 1.08;
  const at = (bb: number): string => `${50 + (50 * bb) / reach}%`;
  // The names of the ends matter more than the one of zero, which the line shows anyway.
  const isCrowded = Math.min(Math.abs(low), Math.abs(high)) < reach / 5;
  return (
    <div className="pg-whiskers" role="img" aria-label={`Anything between ${whole(low)} and ${whole(high)} bb per 100 hands fits these results`} style={{ '--from': at(low), '--to': at(high), '--at': at(rate) } as CSSProperties}>
      <span className="pg-whiskers-track" />
      <span className="pg-whiskers-band" />
      <span className="pg-whiskers-zero" />
      <span className="pg-whiskers-dot" />
      <span className="pg-whiskers-word num" data-at="low">{whole(low)}</span>
      {!isCrowded && <span className="pg-whiskers-word num" data-at="zero">0</span>}
      <span className="pg-whiskers-word num" data-at="high">{whole(high)}</span>
    </div>
  );
}
