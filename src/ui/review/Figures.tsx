import type { ReactNode } from 'react';
import type { DecisionFacts } from '@/brain/types';
import { GLOSSARY } from '@/coach/glossary';
import { needed, shownLikes } from '@/coach/price';
import type { TermKey } from '@/coach/types';
import { formatAmountWithUnit, formatPercent } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { Term } from '@/ui/kit';
import { isChanceKnown } from './Chances';

interface Figure {
  readonly name: string;
  readonly value: ReactNode;
  /** Explains the name. */
  readonly term?: TermKey;
  /** What is special about the value here, as another sentence of the explanation. */
  readonly note?: string;
}

/** "5.6", and whole numbers from ten on. */
const ratio = (value: number): string => (value < 9.95 ? value.toFixed(1) : String(Math.round(value)));

function figuresOf(facts: DecisionFacts, units: AmountUnits): readonly Figure[] {
  const { pot, toCall, equity, effective, spr, street, opponents, inPosition } = facts;
  const isKnown = isChanceKnown(facts);
  const likes = shownLikes(facts);
  const figures: (Figure | false)[] = [
    { name: 'Pot', value: formatAmountWithUnit(pot, units) },
    toCall > 0 && { name: 'To call', value: formatAmountWithUnit(toCall, units) },
    toCall > 0 && { name: 'Needed', value: formatPercent(needed(facts)), term: 'pot-odds' },
    isKnown && { name: 'You had', value: formatPercent(equity), term: 'equity' },
    likes !== null && isKnown && { name: 'Plays like', value: formatPercent(likes), term: 'realised-equity' },
    { name: 'Stack left', value: formatAmountWithUnit(effective, units) },
    street > 0 && { name: 'Stack to pot', value: ratio(spr), term: 'spr', note: 'It is measured at the start of the street, before any bets.' },
    { name: 'Players', value: opponents + 1 },
    street > 0 && { name: 'You act', value: inPosition ? 'last' : 'first', term: 'position' },
  ];
  return figures.filter((f) => f !== false);
}

/** The numbers of the spot, each with its name. */
export function Figures({ facts, units }: { readonly facts: DecisionFacts; readonly units: AmountUnits }) {
  return (
    <dl className="rv-figures">
      {figuresOf(facts, units).map(({ name, value, term, note = '' }) => (
        <div key={name}>
          <dt>
            {term ? (
              <Term title={GLOSSARY[term].title} text={`${GLOSSARY[term].text} ${note}`.trim()}>
                {name}
              </Term>
            ) : (
              name
            )}
          </dt>
          <dd className="num">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
