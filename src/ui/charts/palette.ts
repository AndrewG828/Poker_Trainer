/* palette.ts : chart colours for JavaScript. Same values as styles/tokens.css, kept equal by palette.test.ts. */
import type { ChartNode } from '@/brain/types';
import type { Grade } from '@/coach/types';
import type { ActionKind } from '@/poker/types';

/** One colour per action, on buttons, bars, grids and in the coach's text. */
export const ACTION_COLORS = {
  fold: '#3D6EE6',
  check: '#3CCB9F',
  betS: '#FFD166',
  betM: '#FF8C42',
  betL: '#DF3137',
  allin: '#8F1238',
} as const;

export const GRADE_COLORS: Readonly<Record<Grade, string>> = {
  best: '#2FBF9B',
  good: '#A7E3A1',
  inaccuracy: '#FFD166',
  mistake: '#FF8C42',
  blunder: '#DF3137',
};

export const GRADE_ORDER: readonly Grade[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];

export interface ActionLook {
  readonly kind: ActionKind;
  readonly allIn: boolean;
  /** Size as a share of the pot after calling. Ignored for fold, check and call. */
  readonly potShare?: number;
}

/** The colour of an action: small bets up to 40% of the pot, medium up to 90%, large above, all-in on its own. */
export function actionColor({ kind, allIn, potShare = 0 }: ActionLook): string {
  if (kind === 'fold') return ACTION_COLORS.fold;
  if (kind === 'check' || kind === 'call') return ACTION_COLORS.check;
  if (allIn) return ACTION_COLORS.allin;
  if (potShare <= 0.4) return ACTION_COLORS.betS;
  return potShare <= 0.9 ? ACTION_COLORS.betM : ACTION_COLORS.betL;
}

/** One action of a range or of a mixed strategy, as charts draw it. */
export interface ChartAction {
  /** "Raise 2.5", "Call", "Fold" */
  readonly label: string;
  /** "#RRGGBB" */
  readonly color: string;
  /** Range grids draw it as a muted tint. Folds fill most of a grid and would drown out what matters. */
  readonly quiet?: boolean;
}

/** The colour an action has in a range grid and in its legend. */
export const gridColor = ({ color, quiet }: ChartAction): string => (quiet ? mix(color, GRID_GROUND, 0.42) : color);

/** What muted tints are mixed with: a range cell without colour, on a panel. */
const GRID_GROUND = '#1A1E26';

function mix(a: string, b: string, share: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(channel(a, i) * share + channel(b, i) * (1 - share)).toString(16).padStart(2, '0')).join('')}`;
}

/** From aggressive to passive, the order in which every chart draws actions from left to right. */
const RANK: Readonly<Record<ActionKind, number>> = { raise: 0, bet: 0, call: 1, check: 1, fold: 2 };

export interface RangeData {
  readonly actions: readonly ChartAction[];
  /** [169] */
  readonly reach: readonly number[];
  /** [action][169] */
  readonly freq: readonly (readonly number[])[];
  /** Share of each action over the whole range. */
  readonly shares: readonly number[];
  /** Position of each drawn action in the source's own list. */
  readonly source: readonly number[];
}

/** A preflop chart in the shape and order RangeGrid, RangeLegend and StrategyBar expect. */
export function rangeFromChart(node: ChartNode): RangeData {
  const raises = node.actions.filter((a) => RANK[a.kind] === 0 && !a.allIn);
  const looks = node.actions.map((action, i) => {
    const place = raises.indexOf(action);
    // Pot shares say little before the flop, where one opening size is normal: raises are told apart by order.
    const color = place < 0 ? actionColor(action) : [ACTION_COLORS.betM, ACTION_COLORS.betL, ACTION_COLORS.betS][place % 3];
    return { i, rank: RANK[action.kind], toBb: action.toBb, look: { label: chartLabel(action), color, quiet: action.kind === 'fold' } };
  });
  looks.sort((a, b) => a.rank - b.rank || b.toBb - a.toBb);
  return {
    actions: looks.map(({ look }) => look),
    reach: node.reach,
    freq: looks.map(({ i }) => node.freq[i]),
    shares: looks.map(({ i }) => node.total[i]),
    source: looks.map(({ i }) => i),
  };
}

function chartLabel({ kind, toBb, allIn }: ChartNode['actions'][number]): string {
  if (kind === 'fold') return 'Fold';
  if (kind === 'check') return 'Check';
  if (kind === 'call') return 'Call'; // also with the last chips: "All-in" is the word for the most aggressive action
  if (allIn) return 'All-in';
  return `${kind === 'bet' ? 'Bet' : 'Raise'} ${Number(toBb.toFixed(1))}`;
}
