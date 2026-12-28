/** What is printed on the buttons of the dock. */
import type { Level } from '@/coach/types';
import { formatAmount, formatAmountWithUnit, formatBb, formatPercent, type AmountUnits } from '@/poker/format';
import { potFraction, type Preset } from '@/poker/sizing';
import type { Cents } from '@/poker/types';
import type { Choice } from './decide';
import type { ActDock } from './dockModel';
import { isAllIn } from './sizes';

export interface Label {
  readonly words: string;
  /** After the words. It is never cut off. */
  readonly amount?: string;
  /** Second, smaller line. Where there is no room, only the last part stays. */
  readonly detail?: string | readonly string[];
}

const inBb = (amount: Cents, { bb }: AmountUnits): string => `${formatBb(amount, bb)} bb`;

export function foldLabel({ legal }: ActDock, { asking }: Choice): Label {
  return legal.check && asking === 'fold' ? { words: 'Fold?', detail: 'Checking is free' } : { words: 'Fold' };
}

/**
 * The price, and how often the hand has to win to be worth it. Experts know that
 * by heart. In big blinds the price is on the button already.
 */
export function callLabel({ legal, price }: ActDock, { asking }: Choice, units: AmountUnits, level: Level): Label {
  if (!price) return { words: 'Check' };
  if (asking === 'call') return { words: 'Confirm call', detail: `All-in ${formatAmountWithUnit(legal.toCall, units)}` };
  const label = { words: 'Call', amount: formatAmount(legal.toCall, units) };
  if (level === 'expert') return price.allIn ? { ...label, detail: 'All-in' } : label;
  const cost = price.allIn ? ['All-in'] : units.units === 'money' ? [inBb(legal.toCall, units)] : [];
  return { ...label, detail: [...cost, `need ${formatPercent(price.need)}`] };
}

export function spokenQuestion({ legal, sizes }: ActDock, { asking, to }: Choice, units: AmountUnits): string {
  if (asking === 'fold') return 'Checking is free. Press again to fold.';
  if (asking === 'call') return `Press again to call ${formatAmountWithUnit(legal.toCall, units)} all-in.`;
  if (asking !== 'bet' || !legal.raise || !sizes || to === null) return '';
  const does = isAllIn(sizes.facts, to) ? 'go all-in with' : legal.raise.kind === 'bet' ? 'bet' : 'raise to';
  return `Press again to ${does} ${formatAmountWithUnit(to, units)}.`;
}

/** Above this many times the last bet nobody thinks in multiples any more. */
const MANY_TIMES = 10;

/**
 * What a size means: "75% pot" after the flop, "3.2x" for a re-raise. A first
 * raise is measured in big blinds anyway, so it needs a second number only when
 * amounts are shown as money.
 */
function sizeNote({ state, sizes }: ActDock, to: Cents, units: AmountUnits): string | undefined {
  const { street, currentBet, config } = state;
  if (street > 0) return sizes ? `${Math.round(100 * potFraction(sizes.facts, to))}% pot` : undefined;
  const times = to / currentBet;
  if (currentBet > config.bb && times < MANY_TIMES) return `${Number(times.toFixed(1))}x`;
  return units.units === 'money' ? inBb(to, units) : undefined;
}

/** Null when the player may only call or fold. */
export function betLabel(dock: ActDock, { to, asking }: Choice, units: AmountUnits): Label | null {
  const { legal, sizes } = dock;
  if (!legal.raise || !sizes || to === null) return null;
  const amount = formatAmount(to, units);
  if (isAllIn(sizes.facts, to)) {
    return asking === 'bet' ? { words: 'Confirm all-in', detail: formatAmountWithUnit(to, units) } : { words: 'All-in', amount, detail: sizeNote(dock, to, units) };
  }
  const words = asking === 'bet' ? 'Confirm' : legal.raise.kind === 'bet' ? 'Bet' : 'Raise to';
  return { words, amount, detail: sizeNote(dock, to, units) };
}

/**
 * Amounts for the smallest print, never longer than "$18.5k": "$7.50", "$47", "$9.7k", or "12.3", "1,235".
 * They are there to compare. The button and the review say them exactly.
 */
export function shortAmount(amount: Cents, units: AmountUnits): string {
  const inMoney = units.units === 'money';
  const unit = inMoney ? 100 : units.bb;
  const size = Math.abs(amount) / unit;
  if (size < (inMoney ? 10 : 1000)) return formatAmount(amount, units);
  const whole = Math.round(size);
  if (whole < (inMoney ? 1000 : 10_000)) return formatAmount(Math.sign(amount) * whole * unit, units);
  return `${amount < 0 ? '\u2212' : ''}${inMoney ? '$' : ''}${Number((size / 1000).toFixed(1))}k`;
}

/** The size, and what it comes to. A size in big blinds says both. */
export const presetLabel = ({ kind, label, to }: Preset, units: AmountUnits): Label => ({
  words: label,
  detail: kind === 'bb' && units.units === 'bb' ? undefined : shortAmount(to, units),
});

/** What there is to win, for the place of the sizes when there are none to choose from. */
export function potLine({ legal: { toCall }, price, state }: ActDock, units: AmountUnits): string {
  return price ? `Call ${formatAmountWithUnit(toCall, units)} to win ${formatAmountWithUnit(price.prize, units)}` : `${formatAmountWithUnit(state.pot, units)} in the pot`;
}
