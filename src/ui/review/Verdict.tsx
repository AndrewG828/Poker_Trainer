import type { ReactNode } from 'react';
import { isGoodRead } from '@/coach/goodRead';
import type { ReviewedDecision } from '@/coach/types';
import { costOf } from '@/coach/words';
import { formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { EyeIcon, GradeBadge } from '@/ui/kit';
import { STREET_NAMES } from './words';

interface HeadProps {
  /** Small line on top: the verdict, or what kind of card this is. */
  readonly eyebrow: ReactNode;
  readonly headline: ReactNode;
  /** At the end of the headline. */
  readonly aside?: ReactNode;
}

/** Two lines that answer first: was it good, and what is the play here? */
export function Head({ eyebrow, headline, aside }: HeadProps) {
  return (
    <span className="rv-head">
      <span className="rv-eyebrow">{eyebrow}</span>
      <span className="rv-headline">{headline}</span>
      {aside}
    </span>
  );
}

interface VerdictProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
}

interface VerdictHeadProps extends VerdictProps {
  /** Off where the rows below tell what the decision cost. */
  readonly cost?: boolean;
}

export function VerdictHead({ decision, units, cost = true }: VerdictHeadProps) {
  const { facts, verdict, text } = decision;
  return (
    <Head
      eyebrow={
        <>
          <GradeBadge grade={verdict.grade} />
          {isGoodRead(decision) && (
            <span className="rv-read-mark">
              <EyeIcon size={18} />
              <span className="sr-only"> read</span>
            </span>
          )}
          <span className="rv-street">{STREET_NAMES[facts.street]}</span>
        </>
      }
      headline={text.headline}
      aside={cost && <Cost decision={decision} units={units} />}
    />
  );
}

/** What the decision cost on average. Nothing where that is too little to matter. */
export function Cost({ decision: { verdict }, units }: VerdictProps) {
  const cost = costOf(verdict.lossBb, units.bb);
  if (cost === 0) return null;
  return (
    <span className="rv-cost num">
      <span className="sr-only">costs {verdict.unsure ? 'at least' : 'about'} </span>
      <span aria-hidden="true">
        {verdict.unsure && <small>at least </small>}−
      </span>
      {formatAmountWithUnit(cost, units)}
    </span>
  );
}
