/** Amounts as they are written at the table, where every pixel counts. */
import { formatAmount, formatMoney, type AmountUnits } from '@/poker/format';
import { apportion } from '@/poker/percents';
import type { Cents } from '@/poker/types';

export interface TableFormats {
  /** Bets and pots: "6", "12.5", "$24.50". */
  readonly bet: (amount: Cents) => string;
  /** Stacks keep their decimal, so that they do not change their width all the time: "100.0". */
  readonly stack: (amount: Cents) => string;
  /** "+45.5" */
  readonly won: (amount: Cents) => string;
  /** The parts of one pot, rounded so that they add up to what `bet` writes for all of it. */
  readonly parts: (amounts: readonly Cents[]) => readonly string[];
  /** Printed small after the amounts that stand alone. Dollars bring their sign with them. */
  readonly unit: 'bb' | null;
  /** The smallest difference that is written. */
  readonly step: Cents;
}

/** From here on nobody counts cents. */
const ROUNDED_FROM = 1000_00;

export function tableFormats(units: AmountUnits): TableFormats {
  /** `stepAt`: the smallest difference that is written in amounts of this size. */
  const partsIn = (stepAt: (sum: Cents) => Cents, write: (amount: Cents) => string) => (amounts: readonly Cents[]) => {
    const sum = amounts.reduce((all, amount) => all + amount, 0);
    return apportion(amounts, Math.round(sum / stepAt(sum))).map((steps) => write(steps * stepAt(sum)));
  };
  if (units.units === 'bb') {
    const blinds = (amount: Cents): string => formatAmount(amount, units);
    const step = units.bb / 10;
    return {
      bet: blinds,
      stack: (amount) => formatAmount(amount, units, { fixed: true }),
      won: (amount) => formatAmount(amount, units, { sign: true }),
      parts: partsIn(() => step, blinds),
      unit: 'bb',
      step,
    };
  }
  const stepAt = (amount: Cents): Cents => (amount >= ROUNDED_FROM ? 100 : 1);
  const rounded = (amount: Cents): Cents => Math.round(amount / stepAt(amount)) * stepAt(amount);
  const money = (amount: Cents): string => formatMoney(rounded(amount));
  return { bet: money, stack: money, won: (amount) => formatMoney(rounded(amount), { sign: true }), parts: partsIn(stepAt, money), unit: null, step: 1 };
}
