import { useState } from 'react';
import type { ReviewedDecision } from '@/coach/types';
import { GRADE_WORDS } from '@/ui/kit';

interface SpokenProps {
  readonly frame: number;
  /** What happens in this frame. */
  readonly text: string;
  /** The decision that is open in it. */
  readonly judged: ReviewedDecision | undefined;
}

/**
 * What a screen reader does not hear from the felt: the verdict on a decision, and where a jump or a step back has
 * led. The felt tells of every single step forward.
 */
export function Spoken({ frame, text, judged }: SpokenProps) {
  const [way, setWay] = useState({ from: frame, to: frame });
  if (frame !== way.to) setWay({ from: way.to, to: frame });
  const isTold = way.to === way.from + 1;
  return (
    <p className="sr-only" role="status">
      {!isTold && `${text}. `}
      {judged && `${GRADE_WORDS[judged.verdict.grade]}. ${judged.text.headline}.`}
    </p>
  );
}
