/** Builders for tests: complete facts from the few numbers a case is about. */
import type { DecisionFacts, OptionFacts, VillainFacts } from '@/brain/types';
import { parseCards } from '@/poker/cards';
import type { ActionKind, Card, Hole, Street } from '@/poker/types';

const BB = 100;

export const hole = (text: string): Hole => {
  const [a, b] = parseCards(text);
  if (a === undefined || b === undefined) throw new Error(`Two cards needed: "${text}"`);
  return [a, b];
};

type OptionInput = Partial<Omit<OptionFacts, 'action' | 'response'>> & {
  readonly to?: number;
  readonly response?: Partial<NonNullable<OptionFacts['response']>>;
};

export function option(kind: ActionKind, input: OptionInput = {}): OptionFacts {
  const { to = 0, response, ...rest } = input;
  const bets = kind === 'bet' || kind === 'raise';
  const freq = rest.freq ?? 0;
  return {
    action: { kind, to },
    allIn: false,
    freq,
    ev: 0,
    noise: 0,
    rangeFreq: freq,
    ...rest,
    response: bets ? { fold: 0.4, equityWhenCalled: 0.45, equityWhenFolded: 0.7, raise: 0.05, ...response } : null,
  };
}

const BOARDS: Readonly<Record<Street, readonly Card[]>> = {
  0: [],
  1: parseCards('Kh8d3c'),
  2: parseCards('Kh8d3c6s'),
  3: parseCards('Kh8d3c6sQc'),
};

export function villain(input: Partial<VillainFacts> = {}): VillainFacts {
  return {
    seat: 1,
    position: 'BB',
    name: 'Kit',
    grid: Array<number>(169).fill(0.5),
    combos: 400,
    width: 0.3,
    beaten: 0.5,
    classes: [],
    ...input,
  };
}

/** Facts with sensible values for everything that is not given. */
export function decision(input: Partial<DecisionFacts> & Pick<DecisionFacts, 'options'>): DecisionFacts {
  const street = input.street ?? 1;
  const pot = input.pot ?? 6 * BB;
  const toCall = input.toCall ?? 0;
  const villains = input.villains ?? [villain()];
  return {
    index: 0,
    event: 2,
    street,
    board: BOARDS[street],
    hole: hole('AsQd'),
    position: 'BTN',
    spot: street === 0 ? (toCall > BB ? 'vs-open' : 'open') : toCall > 0 ? 'vs-bet' : 'checked-to',
    bb: BB,
    pot,
    toCall,
    stack: 97 * BB,
    effective: 97 * BB,
    invested: 3 * BB,
    spr: street === 0 ? 0 : 97 / 6,
    opponents: villains.length,
    behind: 0,
    inPosition: true,
    initiative: false,
    betFaced: toCall > 0 ? toCall / (pot - toCall) : 0,
    bettor: toCall > 0 ? (villains[0]?.seat ?? 1) : -1,
    tier: 'solver',
    chosen: 0,
    equity: 0.5,
    rangeEquity: 0.5,
    nuts: { hero: 0.08, villain: 0.08 },
    rank: 0.5,
    next: street === 1 || street === 2 ? { outs: 4, hit: 0.08, danger: 0.12, volatility: 0.2 } : null,
    blockers: { value: 0, bluffs: 0 },
    rangeGrid: Array<number>(169).fill(1),
    strategyGrid: input.options.map((o) => Array<number>(169).fill(o.rangeFreq)),
    villains,
    offPolicy: false,
    ...input,
  };
}
