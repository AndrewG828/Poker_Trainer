/** Amounts and percentages as text. */
import type { Cents } from './types';

export interface NumberStyle {
  /** Always show a sign, for wins and losses: "+12.5". A loss has its minus in any case. */
  readonly sign?: boolean;
  /** Keep the decimals of round amounts, for numbers that change in place: "100.0", "$25.00". */
  readonly fixed?: boolean;
}

export interface AmountUnits {
  readonly units: 'bb' | 'money';
  /** The big blind that amounts are measured in. */
  readonly bb: Cents;
}

/** A real minus sign, as wide as the plus. */
const MINUS = '\u2212';

const grouped = (digits: number): string => String(digits).replace(/\B(?=(\d{3})+$)/g, ',');

/** Text for a whole number of smallest units, `perUnit` of which make one unit. */
function decimal(count: number, perUnit: 10 | 100, fixed: boolean): string {
  const rest = count % perUnit;
  const whole = grouped(Math.floor(count / perUnit));
  return rest === 0 && !fixed ? whole : `${whole}.${String(rest).padStart(perUnit === 10 ? 1 : 2, '0')}`;
}

function signed(text: string, amount: number, isZero: boolean, sign: boolean): string {
  if (isZero) return text;
  if (amount < 0) return MINUS + text;
  return sign ? `+${text}` : text;
}

/** Less than this is not an amount but what the rounding of a calculation has left behind. */
const NOTHING: Cents = 1e-6;

/**
 * "12.5", "0.5", "100": tenths of a big blind, shown only when there are any. Fewer chips than that are still chips, so
 * they read "<0.1" and not like nothing.
 */
export function formatBb(amount: Cents, bb: Cents, { sign = false, fixed = false }: NumberStyle = {}): string {
  const isZero = Math.abs(amount) < NOTHING;
  const tenths = Math.round((Math.abs(amount) * 10) / bb);
  return signed(tenths === 0 && !isZero ? '<0.1' : decimal(tenths, 10, fixed), amount, isZero, sign);
}

/** "$1,250", "$0.50", "$12.40" */
export function formatMoney(amount: Cents, { sign = false, fixed = false }: NumberStyle = {}): string {
  const cents = Math.round(Math.abs(amount));
  return signed(`$${decimal(cents, 100, fixed)}`, amount, cents === 0, sign);
}

/** An amount in the units the player has chosen: "12.5" or "$25". */
export const formatAmount = (amount: Cents, { units, bb }: AmountUnits, style?: NumberStyle): string =>
  units === 'bb' ? formatBb(amount, bb, style) : formatMoney(amount, style);

export const columnStyle = (amounts: readonly Cents[], units: AmountUnits['units']): { readonly fixed: boolean } => ({
  fixed: units === 'money' && amounts.some((amount) => Math.round(Math.abs(amount)) % 100 > 0),
});

/** The same for running text, where big blinds need their unit: "12.5 bb" or "$25". */
export const formatAmountWithUnit = (amount: Cents, units: AmountUnits, style?: NumberStyle): string =>
  formatAmount(amount, units, style) + (units.units === 'bb' ? ' bb' : '');

/** Whole percents. What is not certain never reads as 0% or 100%. */
export function formatPercent(share: number): string {
  const percent = Math.round(share * 100);
  if (percent === 0 && share > 1e-9) return '<1%';
  if (percent === 100 && share < 1 - 1e-9) return '>99%';
  return percent < 0 ? `${MINUS}${-percent}%` : `${percent}%`;
}
