import { useMemo } from 'react';
import { GLOSSARY } from '@/coach/glossary';
import type { ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { Button, EyeIcon, Section, Term } from '@/ui/kit';
import { Chances, shownPrice } from './Chances';
import { Figures } from './Figures';
import { Balanced, MoveRows } from './MoveRows';
import { tellsCost } from './moves';
import { playsOf } from './plays';
import { Mix } from './PlayBars';
import { PlayTable } from './PlayTable';
import { isRightAgainstThem } from './reads';
import { ReadSection } from './ReadSection';
import { useMoves } from './useMoves';
import { VerdictHead } from './Verdict';
import { habitNote, situation, solutionNote } from './words';

interface DecisionTabProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
  readonly onRetry?: () => void;
}

/** After a good read the moves hold against these players, and not in balanced play. */
const WhoFor = ({ who }: { readonly who: string }) => (
  <p className="rv-moves-who">
    <EyeIcon size={18} />
    Against {who}
  </p>
);

/** One decision in full: verdict, reason, chances, every option with its price, and the numbers of the spot. */
export function DecisionTab({ decision, units, onRetry }: DecisionTabProps) {
  const { facts, text, reads } = decision;
  const plays = useMemo(() => playsOf(decision, units), [decision, units]);
  const { moves, level } = useMoves(decision, units);
  const habits = habitNote(decision);
  const whoFor = reads && decision.verdict.read ? <WhoFor who={reads.who} /> : isRightAgainstThem(decision) && <Balanced />;
  return (
    <div className="rv-tab rv-columns">
      <div className="rv-column">
        <div className="rv-verdict">
          <h2>
            <VerdictHead decision={decision} units={units} cost={!tellsCost(moves, level)} />
          </h2>
          <MoveRows moves={moves} level={level} units={units} caption={whoFor} />
          <p className="rv-situation">{situation(facts, units)}</p>
          <p className="rv-body">{text.body}</p>
        </div>
        {shownPrice(decision) && (
          <Section title={reads ? 'Your chances against balanced play' : 'Your chances'} padded>
            <Chances decision={decision} />
          </Section>
        )}
        {plays.length > 1 && (
          <Section
            className="rv-worth"
            title="What each play is worth"
            footer={
              <>
                How often balanced play does it with this hand, and what it <Term {...GLOSSARY.ev}>earns on average</Term>, in {units.units === 'bb' ? 'big blinds' : 'dollars'}, compared with folding.
              </>
            }
          >
            <div className="rv-mix">
              <Mix plays={plays} />
            </div>
            <PlayTable plays={plays} units={units} />
          </Section>
        )}
        <ReadSection decision={decision} plays={plays} units={units} />
      </div>
      <div className="rv-column">
        {(text.points.length > 0 || text.terms.length > 0) && (
          <Section title="More on this spot" padded>
            <div className="rv-more">
              {text.points.length > 0 && (
                <ul className="rv-points">
                  {text.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
              {text.terms.length > 0 && (
                <p className="rv-terms">
                  {text.terms.map((key) => (
                    <Term key={key} {...GLOSSARY[key]} />
                  ))}
                </p>
              )}
            </div>
          </Section>
        )}
        <Section title="The numbers">
          <Figures facts={facts} units={units} />
        </Section>
        {onRetry && (
          <Button block onClick={onRetry}>
            Play on from here
          </Button>
        )}
        <p className="rv-note">
          {solutionNote(facts)} {habits}
        </p>
      </div>
    </div>
  );
}
