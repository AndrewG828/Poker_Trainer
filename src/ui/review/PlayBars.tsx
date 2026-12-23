import type { AmountUnits } from '@/poker/format';
import { ACTION_COLORS, StrategyBar } from '@/ui/charts';
import { compare } from './plays';
import type { Play } from './plays';
import { formatAverageWithUnit } from './words';

/** The colour of a play, for lists. */
export function Swatch({ color }: { readonly color: string }) {
  return <i className="rv-swatch" data-outline={color === ACTION_COLORS.allin || undefined} style={{ background: color }} aria-hidden="true" />;
}

/** How often balanced play does what, as one bar without a legend. */
export function Mix({ plays }: { readonly plays: readonly Play[] }) {
  return <StrategyBar mix={plays} chosen={plays.findIndex((p) => p.mine)} legend={false} />;
}

/** The two plays that matter, side by side: the player's own and the best one, or the best two. */
export function Versus({ plays, units }: { readonly plays: readonly Play[]; readonly units: AmountUnits }) {
  const sides = compare(plays);
  return (
    <dl className="rv-versus" data-even={sides[1]?.word === 'As good' || undefined}>
      {sides.map(({ word, play }) => (
        <div key={word}>
          <dt>{word}</dt>
          <dd>
            <Swatch color={play.color} />
            <b>{play.short}</b>
            <span className="num">{formatAverageWithUnit(play.ev, units, { sign: true })}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
