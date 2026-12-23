/**
 * When what happens at the table after one more event of the hand. The session
 * asks how long to wait before it shows the next event, the felt when to start
 * each movement. Because both ask here, picture and game never drift apart.
 *
 * Everything is found by comparing two views, so the felt needs to know nothing
 * about events. Going back, or forward by more than one event, moves nothing:
 * the new view is simply there.
 */
import { seatsAfter } from '@/poker/rules';
import type { TableView } from '@/poker/types';
import type { Pace } from './pacing';

/** In ms, counted from the moment the new view is on screen. */
export interface Stage {
  readonly at: number;
  readonly ms: number;
}

export interface Timeline {
  /** A new hand: when the two cards of each seat fly in, by seat. The blinds go in just before (`chips`). */
  readonly deal: readonly (readonly [Stage, Stage])[] | null;
  /** The player's own cards turn over. */
  readonly look: Stage | null;
  /** Chips move between a stack and the spot in front of it: blinds, calls, bets, raises, or a refund on its way back. */
  readonly chips: Stage | null;
  /** A hand is thrown away. */
  readonly fold: Stage | null;
  /** All bets in front of the players go into the pot. */
  readonly collect: Stage | null;
  /** New board cards slide out face down, the flop as one packet. */
  readonly slide: Stage | null;
  /** They turn over, one stage for each new card. */
  readonly flips: readonly Stage[];
  /** An opponent's cards are turned up. */
  readonly reveal: Stage | null;
  /** The five winning cards rise and all others dim. */
  readonly lift: Stage | null;
  /** A pot goes to its winners while their stacks count up. */
  readonly award: Stage | null;
  /** From here on everything is at rest. */
  readonly end: number;
  /** How long the table stays at rest before the next event is shown. A thinking bot thinks during this time. */
  readonly pause: number;
}

const NOTHING: Omit<Timeline, 'end' | 'pause'> = {
  deal: null,
  look: null,
  chips: null,
  fold: null,
  collect: null,
  slide: null,
  flips: [],
  reveal: null,
  lift: null,
  award: null,
};

const endOf = (stage: Stage | null | undefined): number => (stage ? stage.at + stage.ms : 0);

const hasBets = ({ seats }: TableView): boolean => seats.some(({ bet }) => bet > 0);
/** Blinds do not count. */
const hasAction = ({ seats, board }: TableView): boolean =>
  board.length > 0 || seats.some(({ last }) => last !== null && last.kind !== 'sb' && last.kind !== 'bb');

function dealing({ config }: TableView, pace: Pace): Timeline {
  const count = config.seats.length;
  const chips = { at: 0, ms: pace.bet };
  const card = (position: number): Stage => ({ at: pace.bet + position * pace.dealGap, ms: pace.deal });
  const order = seatsAfter(config, config.button);
  const deal = config.seats.map((_, seat): readonly [Stage, Stage] => {
    const place = order.indexOf(seat);
    return [card(place), card(place + count)];
  });
  const look = { at: endOf(card(2 * count - 1)), ms: pace.heroFlip };
  return { ...NOTHING, deal, look, chips, end: endOf(look), pause: pace.afterAction };
}

/** `before` is null when nothing was on screen. */
export function timeline(before: TableView | null, now: TableView, pace: Pace): Timeline {
  if (before?.config.id !== now.config.id) {
    return hasAction(now) ? { ...NOTHING, end: 0, pause: 0 } : dealing(now, pace);
  }
  if (now.cursor !== before.cursor + 1) return { ...NOTHING, end: 0, pause: 0 };

  const changed = (isIt: (was: TableView['seats'][number], is: TableView['seats'][number]) => boolean): boolean =>
    now.seats.some((is, seat) => isIt(before.seats[seat], is));
  /** Nobody has anything left to decide. */
  const isRunout = now.toAct < 0 && !now.over;

  const isRefund = changed((was, is) => is.stack > was.stack && is.won === was.won);
  const collect = hasBets(before) && !hasBets(now) && !isRefund ? { at: 0, ms: pace.collect } : null;
  const start = endOf(collect);

  const cards = now.board.length - before.board.length;
  if (cards > 0) {
    const slide = { at: start + pace.beforeStreet, ms: cards === 3 ? pace.flopSlide : pace.cardSlide };
    const flips = Array.from({ length: cards }, (_, i) => ({
      at: endOf(slide) + i * pace.flopFlipGap,
      ms: cards === 3 ? pace.flopFlip : pace.cardFlip,
    }));
    return { ...NOTHING, collect, slide, flips, end: endOf(flips.at(-1)), pause: isRunout ? pace.runout : pace.afterAction };
  }
  if (changed((was, is) => is.won > was.won)) {
    const lift = now.winningCards.length > 0 ? { at: start, ms: pace.lift } : null;
    const award = { at: Math.max(start, endOf(lift)), ms: pace.award };
    return { ...NOTHING, collect, lift, award, end: endOf(award), pause: pace.beforeStreet };
  }
  if (changed((was, is) => !was.hole && is.hole !== null)) {
    const reveal = { at: start, ms: pace.reveal };
    const isLast = now.seats.every(({ folded, hole }) => folded || hole);
    // After the last one there has to be time to read the hands.
    return { ...NOTHING, collect, reveal, end: endOf(reveal), pause: isLast ? 2 * pace.beforeStreet : pace.revealGap };
  }
  const pause = isRunout ? pace.beforeCollect : pace.afterAction;
  if (changed((was, is) => !was.folded && is.folded)) {
    const fold = { at: 0, ms: pace.fold };
    return { ...NOTHING, fold, end: endOf(fold), pause };
  }
  if (changed((was, is) => was.stack !== is.stack)) {
    const chips = { at: 0, ms: pace.bet };
    return { ...NOTHING, chips, end: endOf(chips), pause };
  }
  if (now.over) return { ...NOTHING, end: 0, pause: pace.resultHold };
  const isCheck = changed((was, is) => was.last?.kind !== is.last?.kind);
  // Otherwise the player's own cards were turned up. They were face up on this screen all along.
  return { ...NOTHING, collect, end: endOf(collect), pause: isCheck ? pause : pace.revealGap };
}
