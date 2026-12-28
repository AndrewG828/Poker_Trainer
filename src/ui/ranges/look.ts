/** One chart in the colours, words and numbers of the app. */
import type { ChartNode } from '@/brain/types';
import { formatMix } from '@/poker/percents';
import { type RangeData, rangeFromChart } from '@/ui/charts';
import { gridColor } from '@/ui/charts/palette';
import { SELDOM } from './hands';

/** An action of a chart as it is shown everywhere on this screen. */
export interface ActionLook {
  /** "Raise 2.5" */
  readonly label: string;
  /** Its colour in bars, and the quieter one it has in the grid. */
  readonly color: string;
  readonly gridColor: string;
  readonly isAllIn: boolean;
}

interface Look {
  /**
   * Feeds the grid and the bars, most aggressive action first. Hands that hardly ever
   * get here are left out of it, or their crumbs would hide the shape of the range.
   */
  readonly range: RangeData;
  /** In the order of the chart: fold, call, raise. */
  readonly actions: readonly ActionLook[];
}

const looks = new WeakMap<ChartNode, Look>();

/** Always the same object for the same chart: the grid paints itself again only when it gets another one. */
export function lookOf(node: ChartNode): Look {
  const known = looks.get(node);
  if (known) return known;
  const all = rangeFromChart(node);
  const range = { ...all, reach: all.reach.map((share) => (share < SELDOM ? 0 : share)) };
  const actions = node.actions.map(({ allIn, kind }, i): ActionLook => {
    const action = range.actions[range.source.indexOf(i)];
    return { label: action.label, color: action.color, gridColor: gridColor(action), isAllIn: allIn && kind === 'raise' };
  });
  const look = { range, actions };
  looks.set(node, look);
  return look;
}

/**
 * How often a hand takes each action, or all hands together: "27%", in the order of the chart. Together they make 100%,
 * and because they are rounded in the order of the bars, the same number stands wherever an action is shown.
 */
export function percentsOf(node: ChartNode, hand: number | null = null): readonly string[] {
  const { source } = lookOf(node).range;
  const texts = formatMix(source.map((i) => (hand === null ? node.total[i] : node.freq[i][hand])));
  return node.actions.map((_, i) => texts[source.indexOf(i)]);
}
