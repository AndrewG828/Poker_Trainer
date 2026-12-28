import type { ReactNode } from 'react';
import type { DecisionFacts } from '@/brain/types';
import { GLOSSARY } from '@/coach/glossary';
import { chanceText, needed, shownLikes } from '@/coach/price';
import type { TermKey } from '@/coach/types';
import { formatAmountWithUnit, formatPercent } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { Term } from '@/ui/kit';
import { isChanceKnown } from './Chances';

interface Figure {
  readonly name: string;
  readonly value: ReactNode;
  readonly meaning?: Meaning;
}

type Meaning = (typeof GLOSSARY)[TermKey];

const STACK_IN_PLAY: Meaning = {
  title: 'Stack in play',
  text: 'The most you can still put at risk: your own stack or, if that is less, what the deepest opponent can match.',
};
const STACK_TO_POT: Meaning = { ...GLOSSARY.spr, text: `${GLOSSARY.spr.text} It is measured at the start of the street, before any bets.` };

/** "5.6", and whole numbers from ten on. */
const ratio = (value: number): string => (value < 9.95 ? value.toFixed(1) : String(Math.round(value)));

function figuresOf(facts: DecisionFacts, units: AmountUnits): readonly Figure[] {
  const { pot, toCall, effective, spr, street, opponents, inPosition } = facts;
  const isKnown = isChanceKnown(facts);
  const likes = shownLikes(facts);
  const figures: (Figure | false)[] = [
    { name: 'Pot', value: formatAmountWithUnit(pot, units) },
    toCall > 0 && { name: 'To call', value: formatAmountWithUnit(toCall, units) },
    toCall > 0 && { name: 'Needed', value: formatPercent(needed(facts)), meaning: GLOSSARY['pot-odds'] },
    isKnown && { name: 'You had', value: chanceText(facts), meaning: GLOSSARY.equity },
    likes !== null && isKnown && { name: 'Plays like', value: formatPercent(likes), meaning: GLOSSARY['realised-equity'] },
    { name: STACK_IN_PLAY.title, value: formatAmountWithUnit(effective, units), meaning: STACK_IN_PLAY },
    street > 0 && { name: 'Stack to pot', value: ratio(spr), meaning: STACK_TO_POT },
    { name: 'Players', value: opponents + 1 },
    street > 0 && { name: 'You act', value: inPosition ? 'last' : 'first', meaning: GLOSSARY.position },
  ];
  return figures.filter((f) => f !== false);
}

/** The numbers of the spot, each with its name. */
export function Figures({ facts, units }: { readonly facts: DecisionFacts; readonly units: AmountUnits }) {
  return (
    <dl className="rv-figures">
      {figuresOf(facts, units).map(({ name, value, meaning }) => (
        <div key={name}>
          <dt>{meaning ? <Term {...meaning}>{name}</Term> : name}</dt>
          <dd className="num">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
