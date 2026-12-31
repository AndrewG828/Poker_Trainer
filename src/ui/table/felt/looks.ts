/**
 * What a seat shows, as plain values: a seat is only drawn again when one of them
 * is different. Nothing here gives away a card that is still lying face down.
 */
import { evaluate } from '@/poker/evaluator';
import { mixPercents } from '@/poker/percents';
import { HERO } from '@/poker/rules';
import type { Card, HandCategory, HandValue, Hole, SeatView, TableView } from '@/poker/types';
import { actionColor } from '@/ui/charts';
import type { Scene } from './scene';

export type Chances = Readonly<Record<number, { readonly equity: number; readonly tie: number }>>;

/** The winning five stand out, the other cards step back. Null as long as nobody has won with his cards. */
export type Mark = 'winning' | 'dimmed' | null;

/** The first line of a plate. */
type CaptionTone =
  | 'name'
  /** What the player did, in the colour of the action. */
  | 'action'
  | 'hand'
  | 'won'
  | 'lost';

/** The second line of a plate. */
type Figure =
  | 'stack'
  | 'all-in'
  /** Share of the pot this hand wins on average. */
  | 'chance'
  | 'won';

export interface SeatLook {
  readonly caption: string;
  readonly tone: CaptionTone;
  /** Only for actions. */
  readonly color: string | undefined;
  readonly figure: Figure;
  /** Cents, or a share between 0 and 1. */
  readonly amount: number;
  readonly isTurn: boolean;
  readonly isFolded: boolean;
  readonly hand: 'none' | 'closed' | 'open';
  readonly first: Card | null;
  readonly second: Card | null;
  readonly firstMark: Mark;
  readonly secondMark: Mark;
}

const ACTIONS = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise' } as const;

/** Names that would not fit on a plate. */
const SHORTER: Partial<Readonly<Record<HandCategory, string>>> = { trips: '3 of a kind', quads: '4 of a kind', 'straight-flush': 'Str. flush' };
const handName = ({ category, short }: HandValue): string => (short === 'Royal flush' ? short : (SHORTER[category] ?? short));

/** The last action of this street. Blinds are not one: nobody chose to post them. */
export function lastAction({ last }: SeatView): keyof typeof ACTIONS | null {
  return last && last.kind !== 'sb' && last.kind !== 'bb' ? last.kind : null;
}

const isShowdown = ({ seats }: TableView): boolean => seats.some(({ seat, hole }) => seat !== HERO && hole !== null);

/** The last action, for as long as it says more than the cards. Once those are on the table it matters who holds what. */
export function actionShown(view: TableView, seat: number): keyof typeof ACTIONS | null {
  const isFaceUp = seat === HERO ? isShowdown(view) : view.seats[seat].hole !== null;
  return isFaceUp ? null : lastAction(view.seats[seat]);
}

/** The size of a player's bet as a share of the pot after calling the bet before it. Exact as long as nobody has acted since. */
export function shareOfPot({ seats, collected }: TableView, seat: number): number {
  const { last } = seats[seat];
  if (last?.kind !== 'bet' && last?.kind !== 'raise') return 0;
  const others = seats.filter((other) => other.seat !== seat && other.bet < last.to).map(({ bet }) => bet);
  const price = Math.max(0, ...others);
  const pot = others.reduce((sum, bet) => sum + bet, collected + price);
  return pot > 0 ? (last.to - price) / pot : 0;
}

/** How a card looks once a hand is decided. */
export const markIn = ({ winningCards }: Pick<TableView, 'winningCards'>, card: Card): Mark => (winningCards.length === 0 ? null : winningCards.includes(card) ? 'winning' : 'dimmed');

/** Cards that may be seen, or all that are known when somebody looks back at the hand. */
export const holeOf = ({ seats, config }: TableView, seat: number, open: boolean): Hole | null =>
  seats[seat].hole ?? (open && !config.hidden?.includes(seat) ? config.seats[seat].hole : null);

/** For somebody who looks back the hands get their names when all is over. Until then the actions say more. */
function valueOf(view: TableView, seat: number, open: boolean): HandValue | null {
  const { value, folded } = view.seats[seat];
  const hole = holeOf(view, seat, open);
  if (value || folded || !open || !hole || !view.over || view.board.length < 3) return value;
  return evaluate([...hole, ...view.board]);
}

export interface LookOptions {
  /** Everybody's cards face up. */
  readonly open: boolean;
  readonly chances: Chances | null;
}

/** The chances as whole percents that add up to 100. One that would then read as 0% or 100% stays as it is: nothing is certain yet. */
export function evened(chances: Chances): Chances {
  const all = Object.entries(chances);
  const percents = mixPercents(all.map(([, { equity }]) => equity));
  return Object.fromEntries(all.map(([seat, chance], i) => [seat, percents[i] % 100 === 0 ? chance : { ...chance, equity: percents[i] / 100 }]));
}

/** Share of the pot a hand wins on average, as long as it is not decided. */
export function chanceOf({ seats, winners }: TableView, seat: number, chances: Chances | null): number | null {
  return seats[seat].folded || winners.length > 0 ? null : (chances?.[seat]?.equity ?? null);
}

export function seatLook({ now, before, times, shares }: Scene, seat: number, { open, chances }: LookOptions): SeatLook {
  const is = now.seats[seat];
  const isHero = seat === HERO;
  const isResting = times === null;
  const was = before?.config.id === now.config.id ? before : null;
  /** The pots are being given away, one after the other. */
  const isDecided = now.winners.length > 0;
  const hasWon = is.won > 0;
  /** The chips are still on their way. */
  const isPaid = !isResting && was !== null && is.won > was.seats[seat].won;

  // A new board card first has to be seen: until then a hand is called what it was called before.
  const value = isResting ? valueOf(now, seat, open) : was && valueOf(was, seat, open);
  const action = actionShown(now, seat);

  const caption = ((): Pick<SeatLook, 'caption' | 'tone' | 'color'> => {
    const plain = (text: string, tone: CaptionTone) => ({ caption: text, tone, color: undefined });
    if (hasWon) return value && (isShowdown(now) || open) ? plain(handName(value), 'won') : plain(is.name, 'won');
    if (value && !is.folded && !action) return plain(handName(value), isDecided ? 'lost' : 'hand');
    if (action) return { caption: ACTIONS[action], tone: 'action', color: actionColor({ kind: action, allIn: false, potShare: shares[seat] }) };
    return plain(is.name, 'name');
  })();

  const chance = chanceOf(now, seat, chances);
  const figure = ((): Pick<SeatLook, 'figure' | 'amount'> => {
    if (hasWon && !isPaid) return { figure: 'won', amount: is.won };
    if (chance !== null) return { figure: 'chance', amount: chance };
    if (is.allIn && !isDecided) return { figure: 'all-in', amount: 0 };
    return { figure: 'stack', amount: is.stack };
  })();

  const hole = isHero ? is.hole : holeOf(now, seat, open);
  const hand = isHero || (hole && (open || !is.folded)) ? 'open' : is.folded ? 'none' : 'closed';
  const plays = (card: Card): boolean => now.winningCards.includes(card);
  // A folded hand is faded as a whole already. And whoever has won another pot, or with the board alone, is no loser.
  const isPlain = is.folded || (hasWon && !hole?.some(plays));
  const markOf = (card: Card): Mark => (isPlain ? null : markIn(now, card));
  return {
    ...caption,
    ...figure,
    isTurn: isResting && now.toAct === seat,
    isFolded: is.folded,
    hand,
    first: hand === 'open' && hole ? hole[0] : null,
    second: hand === 'open' && hole ? hole[1] : null,
    firstMark: hand === 'open' && hole ? markOf(hole[0]) : null,
    secondMark: hand === 'open' && hole ? markOf(hole[1]) : null,
  };
}
