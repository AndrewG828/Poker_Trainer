import { useMemo } from 'react';
import type { DecisionFacts } from '@/brain/types';
import { needed } from '@/coach/price';
import { reviewDecision } from '@/coach/review';
import { formatPercent } from '@/poker/format';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { CardRow } from '@/ui/cards';
import { HintIcon, Sheet, Spinner } from '@/ui/kit';
import { isChanceKnown } from './Chances';
import { Mix, Versus } from './PlayBars';
import { playsOf } from './plays';
import type { HintCardProps } from './types';
import { useUnits } from './useUnits';
import { Head } from './Verdict';
import { STREET_NAMES } from './words';
import './review.css';

/** Help before acting. It lies above the dock, so the player can read and act at once. */
export function HintCard({ facts, onClose }: HintCardProps) {
  const level = useStore(settings, (s) => s.level);
  const units = useStore(settings, (s) => s.units);
  const advice = useMemo(() => facts && reviewDecision(facts, level, units), [facts, level, units]);
  return (
    <Sheet
      open
      onClose={onClose}
      modal={false}
      detents={['fit']}
      wide="side"
      className="rv-hint"
      title={
        <Head
          eyebrow={
            <>
              <HintIcon size={20} />
              Hint
              {facts && <span className="rv-street">{STREET_NAMES[facts.street]}</span>}
            </>
          }
          headline={advice ? advice.text.headline : 'Thinking it through'}
        />
      }
      trailing={facts && <CardRow cards={facts.hole} width={22} label="Your cards" />}
    >
      <div className="rv-hint-body" data-loading={!facts || undefined} role="status">
        {facts && advice ? (
          <Advice facts={facts} body={advice.text.body} best={advice.verdict.best} />
        ) : (
          <>
            <Spinner />
            <span className="sr-only">The solver is working</span>
            <p className="rv-wait">This one takes a little longer.</p>
          </>
        )}
      </div>
    </Sheet>
  );
}

interface AdviceProps {
  readonly facts: DecisionFacts;
  readonly body: string;
  readonly best: number;
}

function Advice({ facts, body, best }: AdviceProps) {
  const units = useUnits(facts.bb);
  const plays = useMemo(() => playsOf({ facts, verdict: { best } }, units), [facts, best, units]);
  return (
    <>
      <p className="rv-text">{body}</p>
      <div className="rv-hint-numbers">
        {isChanceKnown(facts) && (
          <div className="rv-needs">
            <p className="rv-win">
              Win chance <b>{formatPercent(facts.equity)}</b>
            </p>
            {facts.toCall > 0 && (
              <p className="rv-win">
                Needed to call <b>{formatPercent(needed(facts))}</b>
              </p>
            )}
          </div>
        )}
        {plays.length > 1 && (
          <div className="rv-plays">
            <Mix plays={plays} />
            <Versus plays={plays} units={units} />
          </div>
        )}
      </div>
    </>
  );
}
