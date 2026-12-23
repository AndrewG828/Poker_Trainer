/** Charts for tests, written down by hand. */
import type { Brain, ChartNode } from '@/brain/types';
import { CLASS_COUNT, className } from '@/poker/cards';
import type { Trail } from './line';

const ACTIONS: Readonly<Record<string, ChartNode['actions'][number]>> = {
  f: { kind: 'fold', toBb: 0, allIn: false, token: 'f' },
  k: { kind: 'check', toBb: 1, allIn: false, token: 'c' },
  c: { kind: 'call', toBb: 2.5, allIn: false, token: 'c' },
  r: { kind: 'raise', toBb: 7.5, allIn: false, token: 'r' },
  a: { kind: 'raise', toBb: 100, allIn: true, token: 'a' },
};

export interface HandPlan {
  /** Share of every action, in the order of the actions. */
  readonly mix: readonly number[];
  /** Big blinds compared with folding. */
  readonly ev?: readonly number[];
  readonly reach?: number;
}

type Place = Partial<Pick<ChartNode, 'players' | 'line' | 'position'>>;

/** `actions` are letters: f(old), k for a check, c(all), r(aise), a(ll-in). Hands that are not named take the first one. */
export function chartOf(actions: string, hands: Readonly<Record<string, HandPlan>>, { players = 6, line = 'ffr', position = 'BTN' }: Place = {}): ChartNode {
  const letters = [...actions];
  const plans = Array.from({ length: CLASS_COUNT }, (_, hand) => hands[className(hand)]);
  const freq = letters.map((_, action) => plans.map((plan) => (plan ? plan.mix[action] : action === 0 ? 1 : 0)));
  return {
    players,
    depth: 100,
    line,
    position,
    actions: letters.map((letter) => ACTIONS[letter]),
    freq,
    ev: letters.map((_, action) => plans.map((plan) => plan?.ev?.[action] ?? (action === 0 ? 0 : -1))),
    reach: plans.map((plan) => plan?.reach ?? 1),
    total: freq.map((row) => row.reduce((sum, share) => sum + share, 0) / CLASS_COUNT),
  };
}

const SHORT_LINES: Readonly<Record<string, string>> = { '': 'fra', r: 'fca', a: 'fc', ra: 'fc' };

/**
 * Two players with short stacks. The button mostly goes all-in, and nobody can raise
 * after that. Only thirteen hands raise less and then hear an all-in themselves.
 */
export const SHORT_STACKS: Pick<Brain, 'chart'> = {
  async chart(players, depth, line) {
    if (!(line in SHORT_LINES)) throw new Error('There is no chart for the line.');
    const node = chartOf(SHORT_LINES[line], {}, { players, line, position: line.length === 1 ? 'BB' : 'BTN' });
    const total = node.actions.map(({ kind, allIn }) => (kind !== 'raise' ? 0.35 : allIn ? 0.25 : 0.02));
    return { ...node, depth, total, reach: node.reach.map((share, hand) => (line === 'ra' && hand >= 13 ? 0 : share)) };
  },
};

/** The cutoff raises to 2.5 and the button has this chart. */
export function afterRaise(node: ChartNode): Trail {
  const open = (line: string, position: ChartNode['position']) => ({ ...chartOf('fr', {}, { line, position }), actions: [ACTIONS.f, { ...ACTIONS.r, toBb: 2.5 }] });
  return [open('', 'LJ'), open('f', 'HJ'), open('ff', 'CO'), node];
}
