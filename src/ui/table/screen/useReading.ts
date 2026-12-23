/** What is open after a hand: the card over the dock, the full review, or nothing. */
import { useState } from 'react';
import type { SessionState } from '@/game/types';
import type { Settings } from '@/store/types';
import { opensItself } from './review';

interface Choice {
  /** Which hand it is about. */
  readonly about: string;
  /** Null: the player has not said anything, so the settings decide. */
  readonly card: boolean | null;
  /** The decision the full review was opened with. */
  readonly sheet: number | null;
  /** It was opened to read about these opponents. */
  readonly aboutThem: boolean;
}

export interface Reading {
  readonly isCardOpen: boolean;
  /** The player has asked for the card, and the review is not ready. */
  readonly isWaiting: boolean;
  readonly sheet: number | null;
  readonly aboutThem: boolean;
  /** The player has been reading, or still is: the next hand can wait. */
  readonly isBusy: boolean;
  readonly setCard: (open: boolean) => void;
  readonly setSheet: (decision: number | null, aboutThem?: boolean) => void;
}

export function useReading({ phase, hand, review, practice }: SessionState, autoReview: Settings['autoReview']): Reading {
  const isOver = phase === 'over' || phase === 'broke';
  const about = isOver && hand ? `${hand.config.id}/${practice?.decision ?? ''}` : '';
  const [choice, setChoice] = useState<Choice>({ about, card: null, sheet: null, aboutThem: false });
  const { card, sheet, aboutThem } = choice.about === about ? choice : { card: null, sheet: null, aboutThem: false };
  const isReady = isOver && review !== null && review.decisions.length > 0;
  return {
    isCardOpen: isReady && (card ?? (!practice && opensItself(review, autoReview))),
    isWaiting: isOver && card === true && review === null,
    sheet: isReady ? sheet : null,
    aboutThem,
    isBusy: card !== null || sheet !== null,
    setCard: (open) => setChoice({ about, card: open, sheet: null, aboutThem: false }),
    setSheet: (decision, them = false) => setChoice({ about, card, sheet: decision, aboutThem: them }),
  };
}
