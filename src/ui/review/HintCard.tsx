import { useMemo } from 'react';
import type { DecisionFacts } from '@/brain/types';
import { chanceText, needed } from '@/coach/price';
import { asTheyPlay } from '@/coach/reads';
import { reviewDecision } from '@/coach/review';
import type { ReadNote, ReviewedDecision } from '@/coach/types';
import { formatPercent } from '@/poker/format';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { CardRow } from '@/ui/cards';
import { EyeIcon, HintIcon, Sheet, Spinner } from '@/ui/kit';
import { isChanceKnown } from './Chances';
import { MoveRows } from './MoveRows';
import { Mix, Versus } from './PlayBars';
import { playsOf } from './plays';
import { compareReal, realPlays } from './reads';
import type { HintCardProps } from './types';
import { useMoves } from './useMoves';
import { useUnits } from './useUnits';
import { Head } from './Verdict';
import { formatAverageWithUnit, habitNote, inSentence, STREET_NAMES } from './words';
import './review.css';

/** Help before acting. It lies above the dock, so the player can read and act at once. */
export function HintCard({ facts, onClose }: HintCardProps) {
  const level = useStore(settings, (s) => s.level);
  const units = useStore(settings, (s) => s.units);
  const decision = useMemo(() => facts && reviewDecision(facts, level, units), [facts, level, units]);
  /** What earns clearly more against these very players leads: right now it helps most. */
  const read = decision?.reads && decision.reads.gainBb > 0 ? decision.reads : null;
  return (
    <Sheet
      open
      onClose={onClose}
      modal={false}
      detents={['fit']}
      wide="side"
      className="rv-hint"
      title={decision && read ? <ReadHead decision={decision} note={read} /> : <HintHead facts={facts} headline={decision ? decision.text.headline : 'Thinking it through'} />}
      trailing={facts && <CardRow cards={facts.hole} width={22} label="Your cards" />}
    >
      <div className="rv-hint-body" data-loading={!decision || undefined} role="status">
        {decision ? (
          read ? (
            <ReadAdvice decision={decision} note={read} />
          ) : (
            <Advice decision={decision} />
          )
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

function HintHead({ facts, headline }: { readonly facts: DecisionFacts | null; readonly headline: string }) {
  return (
    <Head
      eyebrow={
        <>
          <HintIcon size={20} />
          Hint
          {facts && <span className="rv-street">{STREET_NAMES[facts.street]}</span>}
        </>
      }
      headline={headline}
    />
  );
}

interface ReadAdviceProps {
  readonly decision: ReviewedDecision;
  readonly note: ReadNote;
}

function ReadHead({ decision: { facts }, note }: ReadAdviceProps) {
  const units = useUnits(facts.bb);
  return (
    <Head
      eyebrow={
        <>
          <EyeIcon size={20} />
          <span className="rv-hint-who">Hint against {note.who}</span>
          <span className="rv-street">{STREET_NAMES[facts.street]}</span>
        </>
      }
      headline={note.headline}
      aside={<span className="rv-cost num">{formatAverageWithUnit(note.gainBb * facts.bb, units, { sign: true })}</span>}
    />
  );
}

/** What balanced play does here, why, and what it is worth. */
function Advice({ decision }: { readonly decision: ReviewedDecision }) {
  const { facts, text } = decision;
  const units = useUnits(facts.bb);
  const plays = useMemo(() => playsOf(decision, units), [decision, units]);
  const { moves, level } = useMoves(decision, units);
  /** Said where nobody could find out what these players change. It takes the place of what is only good to know. */
  const habits = asTheyPlay(facts) ? null : habitNote(decision);
  return (
    <>
      <div className="rv-hint-words">
        <p className="rv-text">{text.body}</p>
        {habits && <p className="rv-win">{habits}</p>}
      </div>
      <div className="rv-hint-numbers">
        <Needs facts={facts} />
        <MoveRows moves={moves} level={level} units={units} />
        {!habits && level !== 'beginner' && plays.length > 1 && <Mix plays={plays} />}
      </div>
    </>
  );
}

/** The same with the numbers of these very players. Balanced play stands beside them, with what it would bring here. */
function ReadAdvice({ decision, note }: ReadAdviceProps) {
  const units = useUnits(decision.facts.bb);
  const sides = useMemo(() => compareReal(realPlays(decision, playsOf(decision, units)) ?? []), [decision, units]);
  return (
    <>
      <div className="rv-hint-words">
        <p className="rv-text">{note.body}</p>
        <p className="rv-win">Balanced play: {inSentence(decision.text.headline)}.</p>
      </div>
      <div className="rv-hint-numbers" data-beside>
        <Needs facts={asTheyPlay(decision.facts) ?? decision.facts} />
        <Versus sides={sides} units={units} />
      </div>
    </>
  );
}

/** The win chance and, where there is a price, what it asks for. */
function Needs({ facts }: { readonly facts: DecisionFacts }) {
  if (!isChanceKnown(facts)) return null;
  return (
    <div className="rv-needs">
      <p className="rv-win">
        Win chance <b>{chanceText(facts)}</b>
      </p>
      {facts.toCall > 0 && (
        <p className="rv-win">
          Needed to call <b>{formatPercent(needed(facts))}</b>
        </p>
      )}
    </div>
  );
}
