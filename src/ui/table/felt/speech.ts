/** The table in words, for those who listen: a summary of every seat, and one short sentence for everything that happens. */
import { formatAmount, formatAmountWithUnit, formatBb, formatPercent, type AmountUnits } from '@/poker/format';
import type { Card, Cents, Position, TableView } from '@/poker/types';
import { spokenCard } from '@/ui/cards';
import { actionShown, chanceOf, holeOf, HERO, lastAction, type LookOptions } from './looks';
import type { Scene } from './scene';

const POSITIONS: Readonly<Record<Position, string>> = {
  BTN: 'button',
  SB: 'small blind',
  BB: 'big blind',
  UTG: 'under the gun',
  '+1': 'under the gun plus one',
  LJ: 'lojack',
  HJ: 'hijack',
  CO: 'cutoff',
};

const listed = (items: readonly string[]): string => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const cards = (list: readonly Card[]): string => listed(list.map(spokenCard));
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** "84.5 big blinds", "$42.25" */
function chips(amount: Cents, units: AmountUnits): string {
  if (units.units === 'money') return formatAmountWithUnit(amount, units);
  const count = formatBb(amount, units.bb);
  return `${count} big blind${count === '1' ? '' : 's'}`;
}

/** "raised to 6", or null when the player has not acted on this street. */
function done(view: TableView, seat: number, units: AmountUnits): string | null {
  const { last, folded } = view.seats[seat];
  const action = folded ? 'fold' : actionShown(view, seat);
  const to = last ? formatAmount(last.to, units) : '';
  return action && { fold: 'folded', check: 'checked', call: `called ${to}`, bet: `bet ${to}`, raise: `raised to ${to}` }[action];
}

/** "Dmitri, cutoff, 84.5 big blinds, raised to 6" */
export function seatSummary({ now, times }: Pick<Scene, 'now' | 'times'>, seat: number, units: AmountUnits, { open, chances }: LookOptions): string {
  const is = now.seats[seat];
  const hole = holeOf(now, seat, open);
  const chance = chanceOf(now, seat, chances);
  return [
    is.name,
    POSITIONS[is.position],
    is.allIn && now.winners.length === 0 ? 'all-in' : chips(is.stack, units),
    done(now, seat, units),
    hole && cards(hole),
    is.value && !is.folded && times === null && lower(is.value.long),
    chance !== null && `${formatPercent(chance)} to win`,
    is.won > 0 && `won ${chips(is.won, units)}`,
    !times && now.toAct === seat && (seat === HERO ? 'your turn' : 'thinking'),
  ]
    .filter(Boolean)
    .join(', ');
}

const STREETS = ['', 'Flop', 'Turn', 'River'] as const;

/** What led from the last view to this one: "Dmitri raises to 6.", "Turn: ace of spades.". Empty after a jump. */
export function sentence({ now, before }: Pick<Scene, 'now' | 'before'>, units: AmountUnits): string {
  const name = (seat: number): string => (seat === HERO ? 'You' : now.seats[seat].name);
  const verb = (seat: number, plain: string): string => `${name(seat)} ${seat === HERO ? plain : `${plain}s`}`;

  if (before?.config.id !== now.config.id) {
    const hero = now.seats[HERO];
    return lastAction(hero) || now.board.length > 0 || !hero.hole ? '' : `New hand. You are ${where(hero.position)} with ${cards(hero.hole)}.`;
  }
  if (now.cursor !== before.cursor + 1) return '';

  const isNew = now.board.slice(before.board.length);
  if (isNew.length > 0) return `${STREETS[now.street]}: ${cards(isNew)}.`;

  const winners = now.seats.filter(({ seat, won }) => won > before.seats[seat].won);
  if (winners.length > 0) {
    const parts = winners.map(({ seat, won, value }) => {
      const hand = now.winningCards.length > 0 && value ? ` with ${lower(value.long)}` : '';
      return `${verb(seat, 'win')} ${chips(won - before.seats[seat].won, units)}${hand}`;
    });
    return `${listed(parts)}.`;
  }

  for (const is of now.seats) {
    const was = before.seats[is.seat];
    if (!was.hole && is.hole) return `${verb(is.seat, 'show')} ${cards(is.hole)}.`;
    if (is.stack > was.stack) return `${chips(is.stack - was.stack, units)} ${is.stack - was.stack === units.bb ? 'goes' : 'go'} back to ${is.seat === HERO ? 'you' : is.name}.`;
    const action = lastAction(is);
    const hasActed = action && (is.stack !== was.stack || is.folded !== was.folded || action !== lastAction(was));
    if (!hasActed || !is.last) continue;
    const to = formatAmount(is.last.to, units);
    const did = { fold: 'fold', check: 'check', call: 'call', bet: 'bet', raise: 'raise' }[action];
    const size = { fold: '', check: '', call: ` ${formatAmount(was.stack - is.stack, units)}`, bet: ` ${to}`, raise: ` to ${to}` }[action];
    return `${verb(is.seat, did)}${size}${is.allIn ? ', all-in' : ''}.`;
  }
  return '';
}

const where = (position: Position): string => (position === 'UTG' || position === '+1' ? POSITIONS[position] : position === 'BTN' ? 'on the button' : `in the ${POSITIONS[position]}`);
