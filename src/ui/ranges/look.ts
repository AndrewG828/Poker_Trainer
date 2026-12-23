/** One chart in the colours and words of the app. */
import type { ChartNode } from '@/brain/types';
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

export interface Look {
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
