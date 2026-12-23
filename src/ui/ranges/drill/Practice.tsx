import { useId } from 'react';
import { formatPercent } from '@/poker/format';
import { BoltIcon, Row, TargetIcon, TrophyIcon } from '@/ui/kit';
import { type DrillLog, type Focus, recentScore, type Score, scoresByKind, weakestKind } from './log';
import { KINDS, plansFor } from './spots';
import { FOCUS_WORDS } from './words';

/** A share of fewer answers than this says nothing yet. */
const ENOUGH = 5;

const rate = ({ right, of }: Score): string | undefined => (of >= ENOUGH ? formatPercent(right / of) : undefined);

/** How it is going, in one line. In words where there is room for them. */
export function ScoreLine({ log, isRoomy }: { readonly log: DrillLog; readonly isRoomy: boolean }) {
  if (log.count === 0) return null;
  const recent = recentScore(log);
  const share = rate(recent);
  const ofRecent = recent.of < 50 ? `of ${recent.of}` : 'of the last 50';
  return (
    <p className="r-score">
      <span aria-label={`${log.streak} right in a row`} role="img">
        <BoltIcon />
        <b>{log.streak}</b>
        {isRoomy && ' in a row'}
      </span>
      {isRoomy && log.record > log.streak && (
        <span aria-label={`Longest row: ${log.record}`} role="img">
          <TrophyIcon />
          <b>{log.record}</b> at best
        </span>
      )}
      {share && (
        <span aria-label={`${share} right ${ofRecent}`} role="img">
          <TargetIcon />
          <b>{share}</b>
          {isRoomy && ` right ${ofRecent}`}
        </span>
      )}
    </p>
  );
}

const FOCUSES: readonly Focus[] = ['all', ...KINDS];

/** Which situations to practise, and how each of them is going. */
export function Situations({ log, onChoose }: { readonly log: DrillLog; readonly onChoose: (focus: Focus) => void }) {
  const scores = scoresByKind(log);
  const rates = new Map([...scores].map(([kind, score]) => [kind, rate(score)] as const));
  const weakest = weakestKind(log);
  const label = useId();
  return (
    <div className="r-choice r-situations" role="group" aria-labelledby={label}>
      <p className="r-choice-label">
        <span id={label}>Situations</span>
        {[...rates.values()].some((share) => share !== undefined) && <span>Right so far</span>}
      </p>
      <div className="k-card k-surface">
        {FOCUSES.map((focus) => (
          <Row
            key={focus}
            title={FOCUS_WORDS[focus].name}
            subtitle={focus === weakest ? 'The weakest so far' : undefined}
            value={focus === 'all' ? undefined : rates.get(focus)}
            selected={focus === log.focus}
            disabled={focus !== 'all' && plansFor(focus, log.setup.players).length === 0}
            onClick={() => onChoose(focus)}
          />
        ))}
      </div>
    </div>
  );
}
