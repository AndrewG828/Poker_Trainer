import { useEffect, useRef } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import type { ChartNode, Line } from '@/brain/types';
import { capital } from '@/coach/words';
import { className } from '@/poker/cards';
import { SEAT_NAMES } from '@/poker/seatNames';
import type { Position } from '@/poker/types';
import { CloseIcon, prefersStill } from '@/ui/kit';
import type { Setup } from './address';
import type { Book } from './book';
import { betsAfter, hasChoice, lastOf, type Trail, waitingAfter } from './line';
import { type ActionLook, lookOf, percentsOf } from './look';
import { evText, size } from './words';

interface StripProps {
  readonly book: Book;
  readonly setup: Setup;
  readonly trail: Trail;
  /** Room for everything that every seat could have done. Otherwise only the player whose turn it is shows it. */
  readonly isRoomy: boolean;
  /** Without room for a panel beside the grid, the numbers of this hand stand here. */
  readonly hand: number | null;
  readonly onHand: (hand: number | null) => void;
  readonly onLine: (line: Line) => void;
}

/** px of the turn before that stay in sight, so that it is clear that there is one. Less when the current one needs the room. */
const PEEK = 60;
/** px between the current turn and the edge of the screen. */
const MARGIN = 16;

/** Everybody's turn in order. A tap on an action plays the hand on from there. */
export function Strip({ book, setup, trail, isRoomy, hand, onHand, onLine }: StripProps) {
  const node = lastOf(trail);
  const { line } = node;
  const later = waitingAfter(node.players, line)?.slice(1) ?? [];
  const bets = betsAfter(trail);
  const list = useRef<HTMLOListElement>(null);
  const isFirst = useRef(true);
  const byKeyboard = useRef(false);

  useEffect(() => {
    const now = showNow(list.current, isFirst.current ? 'instant' : 'smooth');
    // The button that was pressed is gone. Whoever uses the keys goes on with the next player.
    if (byKeyboard.current) now?.querySelector('button')?.focus({ preventScroll: true });
    isFirst.current = false;
    byKeyboard.current = false;
  }, [line, isRoomy]);

  useEffect(() => {
    // The numbers of the hand stand at the player whose turn it is, who may have been swiped away.
    if (hand !== null && isMostlyHidden(list.current)) showNow(list.current, 'smooth');
  }, [hand]);

  const follow = (next: Line) => (e: MouseEvent) => {
    byKeyboard.current = e.detail === 0;
    onLine(next);
  };
  // "Fold 100%" would sound like a result, but a seat without a choice was never asked.
  const optionsOf = (turn: ChartNode, taken: string | null) =>
    turn.actions.map(({ token, kind }, i) => {
      const next = turn.line + token;
      const isOpen = book.has(setup, next);
      return (
        <Option key={token} look={lookOf(turn).actions[i]} isTaken={taken === null ? undefined : token === taken} onPress={isOpen && token !== taken ? follow(next) : undefined}>
          {taken === null && hand !== null && !isRoomy ? handNumbers(turn, i, hand, kind === 'fold') : hasChoice(turn) && percentsOf(turn)[i]}
        </Option>
      );
    });

  return (
    <ol ref={list} className="r-strip k-bleed" data-roomy={isRoomy || undefined} aria-label="Everybody’s turn, in order">
      {trail.slice(0, -1).map((turn, i) => {
        const did = lookOf(turn).actions[turn.actions.findIndex(({ token }) => token === line[i])];
        const seat = turn.position ?? 'BB';
        const content = (
          <>
            <Seat seat={seat} />
            <span className="r-turn-did">
              <Swatch look={did} />
              {did.label}
            </span>
          </>
        );
        return (
          <li key={i} className="r-turn" data-state="past" data-many={isMany(turn)}>
            {isRoomy ? (
              <>
                <Seat seat={seat} />
                {optionsOf(turn, line[i])}
              </>
            ) : hasChoice(turn) ? (
              <button type="button" className="r-turn-back" onClick={follow(turn.line)} aria-label={`${capital(SEAT_NAMES[seat].spoken)}: ${did.label}. Change it`}>
                {content}
              </button>
            ) : (
              <span className="r-turn-back">{content}</span>
            )}
          </li>
        );
      })}
      <li key={line.length} className="r-turn" data-state="now" data-many={isMany(node)} aria-current="step">
        <span className="r-turn-who">
          <Seat seat={node.position ?? 'BB'} />
          {!isRoomy && hand !== null && (
            <button type="button" className="r-turn-hand" onClick={() => onHand(null)} aria-label={`${className(hand)}. Show all hands again`}>
              {className(hand)}
              <CloseIcon size={10} />
            </button>
          )}
        </span>
        {optionsOf(node, null)}
      </li>
      {later.map((seat, i) => {
        const next = line + 'f'.repeat(i + 1);
        const content = (
          <>
            <Seat seat={seat} />
            {isRoomy && bets[seat] !== undefined && <span className="r-turn-did">{size(bets[seat])} bb in</span>}
          </>
        );
        return (
          <li key={line.length + 1 + i} className="r-turn" data-state="later">
            {book.has(setup, next) ? (
              <button type="button" className="r-turn-skip" onClick={follow(next)} aria-label={`${capital(SEAT_NAMES[seat].spoken)}. Everybody before folds`}>
                {content}
              </button>
            ) : (
              <span className="r-turn-skip">{content}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** More rows than the strip is high. They move together, or the whole page would jump when such a seat comes up. */
const isMany = ({ actions }: ChartNode): true | undefined => actions.length > 3 || undefined;

const findNow = (list: HTMLElement | null) => list?.querySelector<HTMLElement>('[data-state="now"]') ?? null;

/** Scrolls to the player whose turn it is. */
function showNow(list: HTMLElement | null, behavior: ScrollBehavior): HTMLElement | null {
  const now = findNow(list);
  if (!list || !now) return null;
  const peek = Math.max(MARGIN, Math.min(PEEK, list.clientWidth - now.offsetWidth - MARGIN));
  list.scrollTo({ left: now.offsetLeft - peek, behavior: prefersStill() ? 'instant' : behavior });
  return now;
}

/** Less than half of what could be seen of the current turn is in sight. */
function isMostlyHidden(list: HTMLElement | null): boolean {
  const now = findNow(list)?.getBoundingClientRect();
  if (!list || !now) return false;
  const { left, right, width } = list.getBoundingClientRect();
  return Math.min(right, now.right) - Math.max(left, now.left) < Math.min(width, now.width) / 2;
}

function handNumbers(node: ChartNode, action: number, hand: number, isFold: boolean) {
  if (!(node.reach[hand] > 0)) return '–';
  return (
    <>
      {percentsOf(node, hand)[action]}
      {!isFold && <i>{evText(node.ev[action][hand])} bb</i>}
    </>
  );
}

const Seat = ({ seat }: { readonly seat: Position }) => (
  <abbr className="r-seat" title={capital(SEAT_NAMES[seat].spoken)}>
    {SEAT_NAMES[seat].short}
  </abbr>
);

const Swatch = ({ look }: { readonly look: ActionLook }) => <i className="r-swatch" data-allin={look.isAllIn || undefined} style={{ '--c': look.gridColor } as CSSProperties} />;

interface OptionProps {
  readonly look: ActionLook;
  /** Whether it is what the player did. Undefined while it is still open. */
  readonly isTaken?: boolean;
  /** Without it nobody has a decision after it, so there is nothing to show. */
  readonly onPress?: (e: MouseEvent) => void;
  readonly children: ReactNode;
}

function Option({ look, isTaken, onPress, children }: OptionProps) {
  const text = (
    <>
      <span className="r-option-name">
        <Swatch look={look} />
        {look.label}
      </span>
      <span className="r-option-number">{children}</span>
    </>
  );
  if (onPress) {
    return (
      <button type="button" className="r-option" data-taken={isTaken} onClick={onPress}>
        {text}
      </button>
    );
  }
  return (
    <span className="r-option" data-taken={isTaken} data-still="">
      {text}
    </span>
  );
}
