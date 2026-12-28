/** What the table shares with the rest of the app. */
import type { Pace } from '@/game/pacing';
import type { TableView } from '@/poker/types';
import type { Bot } from '@/store/types';

/**
 * `Felt` (src/ui/table/Felt.tsx) draws the table itself: felt, seats, cards,
 * chips, pot and dealer button. It fills its parent and knows nothing about
 * buttons, sheets or the session, so the replayer on the hand page uses it too.
 *
 * It speaks for itself: every movement has its sound, and a screen reader hears of
 * every event at the table ("Dmitri raises to 6.") from here and from nowhere else.
 * A screen around it only adds what the table cannot know, such as the price of a
 * call, in a live region of its own.
 */
export interface FeltProps {
  readonly view: TableView;
  /** Opponents: the bot in seat 1 comes first. */
  readonly bots: readonly Bot[];
  /**
   * Times for the movements that lead from the last view to this one, see
   * `timeline` in src/game/timeline.ts. Null: nothing moves and nothing sounds.
   */
  readonly pace: Pace | null;
  /** A finished hand is played back, and nobody has to decide any more: the player's turn neither sounds nor ticks. */
  readonly replay?: boolean;
  /** Everybody's cards face up, for looking back at a finished hand. */
  readonly open?: boolean;
  /** Win chances by seat, shown in the plates during an all-in run-out. */
  readonly chances?: Readonly<Record<number, { readonly equity: number; readonly tie: number }>> | null;
  /** An opponent was tapped. Without this, and for the player's own seat, there is nothing to press. */
  readonly onSeat?: (seat: number) => void;
  readonly isCovered?: boolean;
  readonly className?: string;
}
