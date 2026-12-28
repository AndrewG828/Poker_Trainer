/** Small readers over one chart and one hand, a cell of its grid. */
import type { ChartNode } from '@/brain/types';
import { chartNoise } from '@/coach/doubt';
import { IN_MIX, tolerance } from '@/coach/grade';
import { lastOf, potAfter, spotAfter, type Trail } from './line';

/** Hands that come to a decision less often than this do not count: nobody meets them, and their numbers are rough. */
export const SELDOM = 0.03;

/** From here on hardly anything of a hand was folded before, so there is nothing to say about it. */
export const NEARLY_ALL = 0.95;

/** The action a hand takes most often, as an index into the actions of the chart. */
export function usualAction({ freq }: Pick<ChartNode, 'freq'>, hand: number): number {
  return freq.reduce((best, row, action) => (row[hand] > freq[best][hand] ? action : best), 0);
}

/** The actions that are a regular part of the mix. */
export const regularActions = ({ freq }: Pick<ChartNode, 'freq'>, hand: number): readonly number[] =>
  freq.flatMap((row, action) => (row[hand] >= IN_MIX ? [action] : []));

/** The gap between two actions, in big blinds, that the errors of the chart can explain. The coach allows the same at the table. */
export function toleranceAt(trail: Trail, a: number, b: number): number {
  const { actions } = lastOf(trail);
  const spot = spotAfter(trail);
  return tolerance(potAfter(trail), Math.hypot(...[a, b].map((i) => chartNoise(actions[i].kind, spot))), 'solver');
}

/** How far the numbers of one hand may lie apart in big blinds, and still count as the same. */
export const roughness = (potBb: number): number => Math.max(0.15, 0.04 * potBb);

/**
 * Whether the numbers of a hand fit together. Everything balanced play does with a
 * hand is worth the same to it, and nothing else is worth more. Where a chart was
 * not computed for long enough that is not so, and a hand like that would teach
 * something wrong.
 */
export function isSound(node: ChartNode, hand: number, potBb: number): boolean {
  const regular = regularActions(node, hand).map((action) => node.ev[action][hand]);
  const top = Math.max(...node.ev.map((row) => row[hand]));
  return regular.length > 0 && top - Math.min(...regular) <= roughness(potBb);
}
