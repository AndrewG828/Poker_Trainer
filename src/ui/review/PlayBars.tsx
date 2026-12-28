import type { AmountUnits } from '@/poker/format';
import { ACTION_COLORS, StrategyBar } from '@/ui/charts';
import type { Play, Side } from './plays';
import { averageStyle, formatAverageWithUnit } from './words';

/** The colour of a play, for lists. */
export function Swatch({ color }: { readonly color: string }) {
  return <i className="rv-swatch" data-outline={color === ACTION_COLORS.allin || undefined} style={{ background: color }} aria-hidden="true" />;
}

/** How often balanced play does what, as one bar without a legend. */
export function Mix({ plays }: { readonly plays: readonly Play[] }) {
  return <StrategyBar mix={plays} chosen={plays.findIndex((p) => p.mine)} legend={false} />;
}

/** The two plays that matter, side by side. */
export function Versus({ sides, units }: { readonly sides: readonly Side[]; readonly units: AmountUnits }) {
  const style = { sign: true, ...averageStyle(sides.map(({ ev }) => ev), units) };
  return (
    <dl className="rv-versus" data-stacked={sides.some(({ word }) => word.length > 5) || undefined}>
      {sides.map(({ word, play, ev }) => (
        <div key={word}>
          <dt>{word}</dt>
          <dd>
            <Swatch color={play.color} />
            <b>{play.short}</b>
            <span className="num">{formatAverageWithUnit(ev, units, style)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
