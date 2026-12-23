import { formatPercent } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { Badge } from '@/ui/kit';
import { Swatch } from './PlayBars';
import { byWorth } from './plays';
import type { Play } from './plays';
import { formatAverage } from './words';

interface PlayTableProps {
  readonly plays: readonly Play[];
  readonly units: AmountUnits;
}

/** Every option with what it is worth, the best one first. */
export function PlayTable({ plays, units }: PlayTableProps) {
  // The column says which unit it is in, so its numbers can do without.
  const worth = (amount: Cents) => formatAverage(amount, units, { sign: true }).replace('$', '');
  return (
    <table className="rv-table num">
      <thead>
        <tr>
          <th scope="col">Play</th>
          <th scope="col">Often</th>
          <th scope="col">
            Average<span className="rv-unit">, {units.units === 'bb' ? 'bb' : '$'}</span>
          </th>
          <th scope="col">vs best</th>
        </tr>
      </thead>
      <tbody>
        {byWorth(plays).map((play) => (
          <tr key={play.label} data-mine={play.mine || undefined}>
            <th scope="row">
              <span className="rv-play">
                <Swatch color={play.color} />
                <span>
                  {play.label}
                  {play.mine && <Badge tone="strong">You</Badge>}
                </span>
              </span>
              {play.folds !== null && <small>They fold {formatPercent(play.folds)}</small>}
            </th>
            <td>{formatPercent(play.share)}</td>
            <td>{worth(play.ev)}</td>
            <td>{play.best ? <b className="rv-best">best</b> : play.behind === 'same' ? 'same' : worth(-play.behind)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
