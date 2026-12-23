import type { CSSProperties } from 'react';
import type { ChartNode } from '@/brain/types';
import { GLOSSARY } from '@/coach/glossary';
import { className } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import { StrategyBar } from '@/ui/charts';
import { CloseIcon, IconButton, Term } from '@/ui/kit';
import { NEARLY_ALL } from './hands';
import { lastOf, type Trail } from './line';
import { lookOf, percentsOf } from './look';
import { reasonFor } from './reason';
import { evText, habitsOf, handWords } from './words';

interface RangeCardProps {
  readonly node: ChartNode;
  /** The shares in words, where they do not stand somewhere else already. */
  readonly inWords: boolean;
  /** Says how to get at the numbers of one hand. Whoever has chosen one knows. */
  readonly withHint: boolean;
}

/** All hands together: how often each action is taken. */
export function RangeCard({ node, inWords, withHint }: RangeCardProps) {
  const { range } = lookOf(node);
  const habits = habitsOf(range.source.map((i) => node.actions[i]), range.shares);
  const text = [inWords && `${habits}.`, withHint && 'Choose a hand in the chart to see its own numbers.'].filter(Boolean).join(' ');
  return (
    <section className="r-card k-card k-surface">
      <h3 className="r-card-title">All hands</h3>
      <StrategyBar legend={false} mix={range.actions.map((action, i) => ({ ...action, share: range.shares[i] }))} />
      {text && <p className="r-card-text">{text}</p>}
    </section>
  );
}

interface HandCardProps {
  readonly trail: Trail;
  readonly hand: number;
  readonly onClose: () => void;
}

/** One hand: how often it takes each action, what that is worth, and why. */
export function HandCard({ trail, hand, onClose }: HandCardProps) {
  const node = lastOf(trail);
  const { range } = lookOf(node);
  const reach = node.reach[hand];
  const isHere = reach > 0;
  return (
    <section className="r-card k-card k-surface">
      <header className="r-card-head">
        <h3 className="r-card-hand">{className(hand)}</h3>
        <span className="t-foot t-2">{reach >= NEARLY_ALL ? handWords(hand) : isHere ? `gets here ${formatPercent(reach)} of the time` : 'never gets here'}</span>
        <IconButton label="Show all hands" surface="fill" size="sm" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </header>
      {isHere && (
        <>
          <StrategyBar legend={false} mix={range.actions.map((action, i) => ({ ...action, share: range.freq[i][hand] }))} />
          <Numbers node={node} hand={hand} />
          <p className="r-card-text">{reasonFor(trail, hand)}</p>
        </>
      )}
    </section>
  );
}

/** Every action of a hand with its share and its worth. */
export function Numbers({ node, hand }: { readonly node: ChartNode; readonly hand: number }) {
  const { range, actions } = lookOf(node);
  const percents = percentsOf(node, hand);
  return (
    <table className="r-table">
      <thead>
        <tr>
          <th scope="col">Action</th>
          <th scope="col">How often</th>
          <th scope="col">
            <Term title={GLOSSARY.ev.title} text={`${GLOSSARY.ev.text} Here it is measured in big blinds and compared with folding.`}>
              EV
            </Term>{' '}
            in bb
          </th>
        </tr>
      </thead>
      <tbody>
        {range.source.map((action, i) => (
          <tr key={action}>
            <th scope="row">
              <i className="r-swatch" data-allin={actions[action].isAllIn || undefined} style={{ '--c': range.actions[i].color } as CSSProperties} />
              {range.actions[i].label}
            </th>
            <td>{percents[action]}</td>
            <td>{evText(node.ev[action][hand])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
