import type { ReactNode } from 'react';
import type { HandRecord } from '@/store/types';
import { Button, ProgressRing, Spinner } from '@/ui/kit';
import { analyse, useAnalysis } from './analysis';

function whyNothing({ leftOut, summary }: HandRecord): string {
  if (leftOut.length === 0) return 'The hand was over before it was your turn.';
  return summary.friends ? 'You did not answer in time, so the table played for you.' : 'You left the table before you decided anything.';
}

/** In the place of the review: nothing to say about this hand, or nobody has looked at it yet. */
export function NoReview({ record }: { readonly record: HandRecord }) {
  const { id, reviewed, decisions } = record.summary;
  const analysis = useAnalysis(id);
  if (record.review || (reviewed && decisions.length === 0)) {
    return <Note title="Nothing to decide">{whyNothing(record)}</Note>;
  }

  const start = () => void analyse(record);
  if (analysis?.step === 'failed') {
    return (
      <Note
        title="The analysis did not finish"
        action={
          <Button variant="primary" onClick={start}>
            Try again
          </Button>
        }
      >
        The solver did not start or was interrupted. The hand is safe.
      </Note>
    );
  }
  if (analysis) {
    const { title, value } =
      analysis.step === 'loading'
        ? { title: 'Getting the solver ready', value: analysis.progress }
        : { title: analysis.total === 1 ? 'Looking at your decision' : `Decision ${Math.min(analysis.done + 1, analysis.total)} of ${analysis.total}`, value: analysis.done / analysis.total };
    return (
      <Note title={title} action={<Working value={value} />}>
        You can leave this page. The review will be here when it is done.
      </Note>
    );
  }
  return (
    <Note
      title="Not reviewed yet"
      action={
        <Button variant="primary" onClick={start}>
          Analyse
        </Button>
      }
    >
      The coach has not looked at this hand yet. It takes a moment.
    </Note>
  );
}

/** One decision can take the solver ten seconds. The ring stands still in the meantime, so something in it has to move. */
const Working = ({ value }: { readonly value: number }) => (
  <ProgressRing value={value} size={44} stroke={4} label="Analysis">
    <Spinner size={18} />
  </ProgressRing>
);

/** Low, so that all of it is in view under the table on a phone. */
const Note = ({ title, action, children }: { readonly title: string; readonly action?: ReactNode; readonly children: ReactNode }) => (
  <div className="hr-note" role="status">
    <div>
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
    {action}
  </div>
);
