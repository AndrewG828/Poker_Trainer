/** What the review shares with the table screen and the hand page. */
import type { DecisionFacts } from '@/brain/types';
import type { HandReview, ReviewedDecision } from '@/coach/types';
import type { HandConfig } from '@/poker/types';

/** `ReviewCard` (src/ui/review/ReviewCard.tsx): rises over the dock after a hand; the table stays readable. */
export interface ReviewCardProps {
  readonly review: HandReview;
  readonly bb: number;
  /** Opens the full review. The card starts at `review.focus` and moves through the decisions itself; this gets the one it shows, and whether the player asked about these opponents. */
  readonly onAll: (decision: number, aboutThem?: boolean) => void;
  /** Play again from this decision. Missing when that is not possible. */
  readonly onRetry?: (decision: number) => void;
  readonly onNext?: () => void;
  readonly onClose: () => void;
}

/** `ReviewSheet` (src/ui/review/ReviewSheet.tsx): the full story of a hand, decision by decision. */
export interface ReviewSheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly review: HandReview;
  readonly config: HandConfig;
  /** Decision to open with. */
  readonly start: number;
  /** Open where it says what works best against these players. */
  readonly aboutThem?: boolean;
  readonly onRetry?: (decision: number) => void;
}

/** `ReviewBody` (same file): the content of the sheet without the sheet, for the hand page. Controlled, so that a replayer can follow. */
export interface ReviewBodyProps {
  readonly review: HandReview;
  readonly config: HandConfig;
  readonly decision: number;
  readonly onDecision: (decision: number) => void;
  readonly onRetry?: (decision: number) => void;
}

/** `HintCard` (src/ui/review/HintCard.tsx): what balanced play thinks about the decision the player has to make now, or what earns more against these very players. */
export interface HintCardProps {
  /** Null while the solver is still working. */
  readonly facts: DecisionFacts | null;
  readonly onClose: () => void;
}

/** `VerdictPill` (src/ui/review/VerdictPill.tsx): grade, word and cost of one decision, small enough for the table. */
export interface VerdictPillProps {
  readonly decision: ReviewedDecision;
  readonly bb: number;
  readonly onClick?: () => void;
}
