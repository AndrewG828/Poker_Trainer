/* samples.ts : made-up numbers that look like the real ones, for the gallery only. */
import type { LuckPoint } from '@/brain/types';
import { classCells, parseCards, seededRng } from '@/poker/cards';
import { ACTION_COLORS } from '@/ui/charts';
import type { ChartAction } from '@/ui/charts';

/** Roughly how good a starting hand is, 0..1. */
const strength = classCells.map(({ row, col, kind }) => {
  const [high, low] = [Math.min(row, col), Math.max(row, col)];
  if (kind === 'pair') return 1 - high * 0.055;
  return 1 - high * 0.052 - (low - high) * 0.034 - (kind === 'offsuit' ? 0.13 : 0) - low * 0.012;
});

const step = (value: number, from: number, to: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Defending against a raise: 3-bet, call or fold. */
export const defence = {
  actions: [
    { label: 'All-in', color: ACTION_COLORS.allin },
    { label: 'Raise 11', color: ACTION_COLORS.betL },
    { label: 'Call', color: ACTION_COLORS.check },
    { label: 'Fold', color: ACTION_COLORS.fold, quiet: true },
  ] satisfies ChartAction[],
  reach: strength.map(() => 1),
  freq: ((): number[][] => {
    const jam = strength.map((s) => step(s, 0.93, 1) * 0.3);
    const raise = strength.map((s, i) => Math.max(step(s, 0.78, 0.9), s > 0.5 && s < 0.58 ? 0.35 : 0) * (1 - jam[i]));
    const call = strength.map((s, i) => step(s, 0.5, 0.62) * (1 - jam[i] - raise[i]));
    return [jam, raise, call, strength.map((_, i) => 1 - jam[i] - raise[i] - call[i])];
  })(),
};

/** What is left of a calling range on the turn: cells are filled only in part. */
export const turnRange = {
  actions: [
    { label: 'Bet 75%', color: ACTION_COLORS.betM },
    { label: 'Bet 33%', color: ACTION_COLORS.betS },
    { label: 'Check', color: ACTION_COLORS.check },
  ] satisfies ChartAction[],
  reach: strength.map((s) => (s > 0.94 ? 0.15 : step(s, 0.46, 0.7))),
  freq: ((): number[][] => {
    const big = strength.map((s) => step(s, 0.72, 0.95) * 0.8);
    const small = strength.map((s, i) => (s > 0.6 ? 0.3 : 0.12) * (1 - big[i]));
    return [big, small, strength.map((_, i) => 1 - big[i] - small[i])];
  })(),
};

const rng = seededRng(7);
const walk = (n: number, drift: number, swing: number): number[] => {
  let at = 0;
  return Array.from({ length: n }, () => (at += drift + (rng.unit() - 0.5) * swing));
};

const luck = walk(640, 0.02, 9);
const skill = walk(640, 0.06, 2.4);
export const expected = skill;
export const won = skill.map((v, i) => v + luck[i] * 0.75);
export const lossPer100 = Array.from({ length: 24 }, (_, i) => 14 - i * 0.32 + Math.sin(i * 1.7) * 1.3);

const board = parseCards('Ts 7h 2c Jd 7s');
export const luckPoints: readonly LuckPoint[] = [
  { street: 0, board: [], vsRange: 0.63, vsCards: 0.82, pot: 150 },
  { street: 1, board: board.slice(0, 3), vsRange: 0.58, vsCards: 0.79, pot: 600 },
  { street: 2, board: board.slice(0, 4), vsRange: 0.49, vsCards: 0.86, pot: 1900 },
  { street: 3, board, vsRange: 0.41, vsCards: 0, pot: 4700 },
];
