import type { AmountUnits } from '@/poker/format';
import { ACTION_COLORS, StrategyBar } from '@/ui/charts';
import type { Play } from './plays';
import type { Side } from './reads';
import { averageStyle, formatAverageWithUnit } from './words';

/** The colour of a play, for lists. Several sizes that are one move share it. */
export function Swatch({ colors }: { readonly colors: readonly string[] }) {
  const stripes = colors.map((color, i) => `${color} ${(100 * i) / colors.length}% ${(100 * (i + 1)) / colors.length}%`);
  return (
    <i className="rv-swatch" data-outline={colors.includes(ACTION_COLORS.allin) || undefined} style={{ background: colors.length > 1 ? `linear-gradient(90deg, ${stripes.join(', ')})` : colors[0] }} aria-hidden="true" />
  );
}

/** How often balanced play does what, as one bar without a legend. */
export function Mix({ plays }: { readonly plays: readonly Play[] }) {
  return <StrategyBar mix={plays} chosen={plays.findIndex((p) => p.mine)} legend={false} />;
}

/** Two plays with what they are worth, one below the other. */
export function Versus({ sides, units }: { readonly sides: readonly Side[]; readonly units: AmountUnits }) {
  const style = { sign: true, ...averageStyle(sides.map(({ ev }) => ev), units) };
  return (
    <dl className="rv-versus">
      {sides.map(({ word, play, ev }) => (
        <div key={word}>
          <dt>{word}</dt>
          <dd>
            <Swatch colors={[play.color]} />
            <b>{play.short}</b>
            <span className="num">{formatAverageWithUnit(ev, units, style)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
