/**
 * A hand as text to paste into a chat or a forum, in the layout that poker
 * players know from the hand histories of the large sites. Always in money.
 */
import { cardName } from '@/poker/cards';
import { evaluate } from '@/poker/evaluator';
import { formatMoney } from '@/poker/format';
import { positionOf } from '@/poker/rules';
import type { Card, Cents, HandConfig, HandEvent, HandState } from '@/poker/types';

const HERO = 0;

const money = (cents: Cents): string => formatMoney(cents).replaceAll(',', '');
const inBrackets = (cards: readonly Card[]): string => `[${cards.map(cardName).join(' ')}]`;
const two = (n: number): string => String(n).padStart(2, '0');

function stamp(time: number): string {
  const d = new Date(time);
  return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** "two pair, kings and nines" */
function valueOf(cards: readonly Card[]): string {
  const { long } = evaluate(cards);
  return long.charAt(0).toLowerCase() + long.slice(1);
}

const nameOf = ({ seats }: HandConfig, seat: number): string => (seat === HERO ? 'Hero' : seats[seat].name);

type ActionEvent = Extract<HandEvent, { t: 'action' }>;

/** `toMatch`: the highest bet before this action. */
function actionText({ action, added, allIn }: ActionEvent, toMatch: Cents): string {
  const end = allIn ? ' and is all-in' : '';
  switch (action.kind) {
    case 'fold':
      return 'folds';
    case 'check':
      return 'checks';
    case 'call':
      return `calls ${money(added)}${end}`;
    case 'bet':
      return `bets ${money(action.to)}${end}`;
    case 'raise':
      return `raises ${money(action.to - toMatch)} to ${money(action.to)}${end}`;
  }
}

const STREETS = { 1: 'FLOP', 2: 'TURN', 3: 'RIVER' } as const;

/** Everything from the blinds to the last bet, and the streets of a run-out. */
function story(config: HandConfig, events: readonly HandEvent[]): readonly string[] {
  const lines: string[] = [];
  const board: Card[] = [];
  let toMatch = 0;
  events.forEach((e, i) => {
    if (e.t === 'post') {
      lines.push(`${nameOf(config, e.seat)}: posts ${e.blind === 'sb' ? 'small' : 'big'} blind ${money(e.amount)}`);
      toMatch = Math.max(toMatch, e.amount);
      if (events[i + 1]?.t !== 'post') lines.push('*** HOLE CARDS ***', `Dealt to Hero ${inBrackets(config.seats[HERO].hole)}`);
    }
    if (e.t === 'action') {
      lines.push(`${nameOf(config, e.seat)}: ${actionText(e, toMatch)}`);
      toMatch = Math.max(toMatch, e.action.to);
    }
    if (e.t === 'street') {
      const before = board.length > 0 ? `${inBrackets(board)} ` : '';
      lines.push(`*** ${STREETS[e.street]} *** ${before}${inBrackets(e.cards)}`);
      board.push(...e.cards);
      toMatch = 0;
    }
    if (e.t === 'refund') lines.push(`Uncalled bet (${money(e.amount)}) returned to ${nameOf(config, e.seat)}`);
  });
  return lines;
}

/** Hands are shown after the last card, even when an all-in had turned them up long before. */
function ending(config: HandConfig, events: readonly HandEvent[], board: readonly Card[]): readonly string[] {
  const shown = events.filter((e) => e.t === 'reveal').map(({ seat, hole }) => `${nameOf(config, seat)}: shows ${inBrackets(hole)} (${valueOf([...hole, ...board])})`);
  const awards = events.filter((e) => e.t === 'award');
  const collected = awards.flatMap(({ pot }, i) => {
    const which = awards.length === 1 ? 'pot' : i === awards.length - 1 ? 'main pot' : awards.length === 2 ? 'side pot' : `side pot-${awards.length - 1 - i}`;
    return pot.shares.map(({ seat, amount }) => `${nameOf(config, seat)} collected ${money(amount)} from ${which}`);
  });
  return shown.length > 0 ? ['*** SHOW DOWN ***', ...shown, ...collected] : collected;
}

const STREET_NAMES = ['before Flop', 'on the Flop', 'on the Turn', 'on the River'] as const;

function summary({ config, events, board }: HandState): readonly string[] {
  const awards = events.filter((e) => e.t === 'award');
  const total = awards.reduce((sum, { pot }) => sum + pot.amount, 0);
  const seats = config.seats.map(({ hole }, seat) => {
    const position = positionOf(config, seat);
    const isSmallBlind = position === 'SB' || (config.seats.length === 2 && position === 'BTN');
    const roles = [position === 'BTN' && ' (button)', isSmallBlind && ' (small blind)', position === 'BB' && ' (big blind)'].filter(Boolean).join('');
    const won = awards.flatMap(({ pot }) => pot.shares).reduce((sum, share) => sum + (share.seat === seat ? share.amount : 0), 0);
    const fold = events.find((e) => e.t === 'action' && e.seat === seat && e.action.kind === 'fold');
    const isShown = events.some((e) => e.t === 'reveal' && e.seat === seat);
    const fate =
      fold?.t === 'action'
        ? `folded ${STREET_NAMES[fold.street]}`
        : isShown
          ? `showed ${inBrackets(hole)} and ${won > 0 ? `won (${money(won)})` : 'lost'} with ${valueOf([...hole, ...board])}`
          : `collected (${money(won)})`;
    return `Seat ${seat + 1}: ${nameOf(config, seat)}${roles} ${fate}`;
  });
  return ['*** SUMMARY ***', `Total pot ${money(total)} | Rake $0`, ...(board.length > 0 ? [`Board ${inBrackets(board)}`] : []), ...seats];
}

/** `time`: when the hand was played, Unix time in ms. */
export function handText(state: HandState, time: number): string {
  const { config, events, board } = state;
  return [
    `Poker Trainer Hand #${config.number}: Hold'em No Limit (${money(config.sb)}/${money(config.bb)}) - ${stamp(time)}`,
    `Table 'Poker Trainer' ${config.seats.length}-max Seat #${config.button + 1} is the button`,
    ...config.seats.map(({ stack }, seat) => `Seat ${seat + 1}: ${nameOf(config, seat)} (${money(stack)} in chips)`),
    ...story(config, events),
    ...ending(config, events, board),
    ...summary(state),
  ].join('\n');
}
