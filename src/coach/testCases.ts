/**
 * One small decision for every reason the coach can give, for tests. `without`
 * is the same decision with the reason taken away: then another text has to come.
 */
import type { DecisionFacts, OptionFacts, RangeClass, VillainFacts } from '@/brain/types';
import { classFromName, parseCards } from '@/poker/cards';
import type { Street } from '@/poker/types';
import { decision, hole, option, villain } from './testing';

export interface Case {
  readonly id: string;
  readonly facts: DecisionFacts;
  readonly without: DecisionFacts;
}

type Did = 'fold' | 'quiet' | 'bet';

/** What a bet or raise leads to. The value follows from it as if a call ended the hand. */
interface Bet {
  readonly to: number;
  readonly fold: number;
  readonly called: number;
  readonly folders?: number;
  readonly raised?: number;
  /** Only when it is worth something else, because of later streets. */
  readonly ev?: number;
}

interface Input extends Partial<Omit<DecisionFacts, 'options' | 'chosen' | 'pot' | 'toCall' | 'equity'>> {
  readonly pot: number;
  readonly did: Did;
  readonly had: number;
  readonly bet?: Bet;
  /** Frequency of the hero's own kind of action. The rest goes to the best other one. */
  readonly mix?: number;
}

const betEv = (pot: number, toCall: number, { to, fold, called, ev }: Bet): number =>
  ev ?? fold * pot + (1 - fold) * (called * (pot + 2 * to - toCall) - to);

function withFrequencies(options: readonly OptionFacts[], did: Did, mix?: number): Pick<DecisionFacts, 'options' | 'chosen'> {
  const chosen = did === 'fold' ? 0 : did === 'bet' ? options.length - 1 : options.length === 3 || options[0].action.kind === 'fold' ? 1 : 0;
  const best = options.reduce((top, o, i) => (o.ev > options[top].ev ? i : top), 0);
  const other = options.reduce((top, o, i) => (i !== chosen && (top === chosen || o.ev > options[top].ev) ? i : top), chosen === 0 ? 1 : 0);
  const freq = (i: number): number => {
    if (mix === undefined) return i === best ? 1 : 0;
    return i === chosen ? mix : i === other ? 1 - mix : 0;
  };
  return { chosen, options: options.map((o, i) => ({ ...o, freq: freq(i), rangeFreq: o.rangeFreq || freq(i) })) };
}

interface Facing extends Input {
  readonly toCall: number;
  /** What the hand is worth after a call, as a share of the final pot. */
  readonly likes?: number;
  /** Chips the hero already has in front. */
  readonly front?: number;
}

/** Facing a bet or a raise. */
export function facing({ pot, toCall, front = 0, had, likes = had, did, bet, mix, ...rest }: Facing): DecisionFacts {
  const options = [
    option('fold', { to: front }),
    option('call', { to: front + toCall, ev: likes * (pot + toCall) - toCall }),
    ...(bet ? [option('raise', { to: bet.to, ev: betEv(pot, toCall, bet), response: response(bet) })] : []),
  ];
  return decision({ pot, toCall, equity: had, ...rest, ...withFrequencies(options, did, mix) });
}

/** Nobody has bet. `quiet` is what a check is worth, as a share of the pot. */
export function open({ pot, quiet, had, did, bet, mix, ...rest }: Input & { readonly quiet: number; readonly bet: Bet }): DecisionFacts {
  const options = [
    option('check', { ev: quiet * pot }),
    option('bet', { to: bet.to, ev: betEv(pot, 0, bet), response: response(bet) }),
  ];
  return decision({ pot, equity: had, ...rest, ...withFrequencies(options, did, mix) });
}

/** The same decision where no figure says how the others answer a bet, as when one of them is all-in. */
const silent = (facts: DecisionFacts): DecisionFacts =>
  change(facts, { options: facts.options.map((o) => ({ ...o, response: null })) });

const response = ({ fold, called, folders = 0.8, raised = 0.05 }: Bet) => ({
  fold,
  equityWhenCalled: called,
  equityWhenFolded: folders,
  raise: raised,
});

/** First one in. A raise is worth `raise`, folding nothing. */
export function firstIn(cards: string, did: Did, raise: number, extra: Partial<DecisionFacts> & { readonly fold?: number; readonly called?: number } = {}): DecisionFacts {
  const { fold = 0.5, called = 0.42, ...rest } = extra;
  const options = [
    option('fold'),
    option('raise', { to: 250, ev: raise, response: { fold, equityWhenCalled: called } }),
  ];
  return decision({
    street: 0,
    pot: 150,
    toCall: 100,
    spot: 'open',
    hole: hole(cards),
    position: 'HJ',
    behind: 4,
    opponents: 5,
    villains: [1, 2, 3, 4, 5].map((seat) => villain({ seat, grid: Array<number>(169).fill(1), width: 1 })),
    bettor: -1,
    betFaced: 0,
    equity: 0.25,
    inPosition: false,
    ...rest,
    ...withFrequencies(options, did),
  });
}

const roughCall = (frequency: number): DecisionFacts =>
  facing({
    street: 3,
    pot: 1800,
    toCall: 600,
    had: 0.3,
    did: 'quiet',
    villains: [villain({ beaten: 0.3, grid: range('AKs', 'AKo', 'KQs', '88', '76s', '54s', 'JTs').map((x) => x * frequency) })],
  });

export const range = (...names: string[]): readonly number[] => {
  const grid = Array<number>(169).fill(0);
  for (const name of names) grid[classFromName(name)] = 1;
  return grid;
};

type Part = readonly [RangeClass, share: number, beaten: number];
export const made = (...parts: readonly Part[]): Partial<VillainFacts> => {
  const classes = parts.map(([key, share, beaten]) => ({ key, share, beaten }));
  return { classes, beaten: classes.reduce((sum, c) => sum + c.share * c.beaten, 0) };
};

export const next = (outs: number, danger: number, volatility: number, unseen = 47) => ({ outs, hit: outs / unseen, danger, volatility });
export const board = (cards: string): Pick<DecisionFacts, 'board' | 'street'> => {
  const list = parseCards(cards);
  return { board: list, street: (list.length - 2) as Street };
};
/** Two opponents still in. */
export const three = { opponents: 2, villains: [villain({ seat: 1 }), villain({ seat: 2, name: 'Mara', position: 'SB' })], tier: 'multiway' } as const;

export const change = (facts: DecisionFacts, patch: Partial<DecisionFacts>): DecisionFacts => ({ ...facts, ...patch });
const pair = (id: string, facts: DecisionFacts, without: DecisionFacts): Case => ({ id, facts, without });
/** The reason explains the error, and under another id also the right play. */
const both = (error: string, good: string, make: (did: Did) => DecisionFacts, wrong: Did, right: Did, patch: (facts: DecisionFacts) => DecisionFacts): Case[] => [
  pair(error, make(wrong), patch(make(wrong))),
  pair(good, make(right), patch(make(right))),
];

/* ------------------------------------------------------------------ */

const rules: readonly Case[] = [
  (() => {
    const base = decision({ options: [option('fold'), option('check', { freq: 1, ev: 180 })], chosen: 0, equity: 0.4 });
    return pair('FREE_FOLD', base, change(base, { chosen: 1 }));
  })(),
  pair(
    'FOLD_NUTS',
    facing({ street: 3, pot: 3000, toCall: 1000, had: 1, did: 'fold' }),
    facing({ street: 3, pot: 3000, toCall: 1000, had: 0.7, did: 'fold' }),
  ),
  pair(
    'FOLD_STRONG',
    facing({ pot: 1200, toCall: 400, had: 0.6, likes: 0.62, did: 'fold', bet: { to: 1400, fold: 0.4, called: 0.58 } }),
    facing({ pot: 1200, toCall: 400, had: 0.6, likes: 0.62, did: 'fold' }),
  ),
  pair(
    'MIXED',
    facing({ pot: 1200, toCall: 400, had: 0.25, likes: 0.25, did: 'quiet', mix: 0.55 }),
    facing({ pot: 1200, toCall: 400, had: 0.25, likes: 0.25, did: 'quiet', mix: 0.25 }),
  ),
  pair(
    'PART_OF_MIX',
    open({ pot: 1200, had: 0.45, quiet: 0.4, did: 'quiet', mix: 0.2, bet: { to: 300, fold: 0.4, called: 0.35, ev: 540 } }),
    open({ pot: 1200, had: 0.45, quiet: 0.4, did: 'quiet', mix: 0.2, bet: { to: 300, fold: 0.4, called: 0.35, ev: 490 } }),
  ),
  ...(() => {
    const crowd = (call: number): DecisionFacts => {
      const facts = facing({ ...board('Ks7h4c'), hole: hole('Ah5h'), pot: 1600, toCall: 400, had: 0.41, did: 'bet', mix: 1, opponents: 2, tier: 'multiway', villains: [villain({ seat: 1 }), villain({ seat: 2 })], bet: { to: 1600, fold: 0.3, called: 0.3, ev: 170 } });
      return change(facts, { options: facts.options.map((o) => (o.action.kind === 'call' ? { ...o, ev: call } : o)) });
    };
    return [pair('ROUGH_NUMBERS', crowd(370), crowd(200))];
  })(),
  pair('CLOSE_PRICE', roughCall(0.5), roughCall(1)),
  (() => {
    const call = (ev: number, freq: number): DecisionFacts =>
      decision({
        street: 2,
        pot: 2180,
        toCall: 650,
        equity: 0.27,
        options: [option('fold', { freq: 1 - freq }), option('call', { to: 650, freq, ev, noise: 100 }), option('raise', { to: 2100, ev: -900 })],
        chosen: 1,
      });
    return pair('ROUGH_EDGE', call(-150, 0), call(-15, 0));
  })(),
  pair('OPEN_EDGE', firstIn('Kd9c', 'bet', -4), firstIn('Kd9c', 'bet', -40)),
  pair(
    'EDGE',
    open({ pot: 600, had: 0.4, quiet: 0.35, did: 'bet', bet: { to: 300, fold: 0.38, called: 0.3, ev: 207 } }),
    open({ pot: 600, had: 0.4, quiet: 0.35, did: 'bet', bet: { to: 300, fold: 0.38, called: 0.3, ev: 100 } }),
  ),
  ...(() => {
    const sizes = (small: number, share: number): DecisionFacts =>
      decision({
        street: 1,
        pot: 600,
        equity: 0.62,
        options: [
          option('check', { freq: 0.02, ev: 250 }),
          option('bet', { to: 200, freq: share, ev: small, response: { fold: 0.3, equityWhenCalled: 0.55 } }),
          option('bet', { to: 450, freq: 0.98 - share, ev: 400, response: { fold: 0.45, equityWhenCalled: 0.5 } }),
        ],
        chosen: 1,
      });
    return [pair('SIZE_EDGE', sizes(398, 0.01), sizes(398, 0.6)), pair('SIZE_ONLY', sizes(300, 0.01), sizes(398, 0.01))];
  })(),
  pair(
    'RARE_BUT_FINE',
    facing({ pot: 1200, toCall: 400, had: 0.25, likes: 0.25, did: 'quiet', mix: 0.2 }),
    facing({ pot: 1200, toCall: 400, had: 0.25, likes: 0.25, did: 'quiet', mix: 0.02 }),
  ),
];

const sizes: readonly Case[] = (() => {
  const strong = (draws: number): DecisionFacts =>
    decision({
      ...board('Qh8h3c'),
      hole: hole('AsQd'),
      pot: 1000,
      equity: 0.82,
      villains: [villain(made(['top-pair', 0.4, 0.8], ['flush-draw', draws, 1], ['straight-draw', 0.08, 1], ['nothing', 0.52 - draws, 1]))],
      options: [
        option('check', { ev: 700 }),
        option('bet', { to: 200, ev: 780, response: { fold: 0.2, equityWhenCalled: 0.76 } }),
        option('bet', { to: 750, freq: 1, ev: 960, response: { fold: 0.45, equityWhenCalled: 0.7 } }),
      ],
      chosen: 1,
    });
  const medium = (called: number): DecisionFacts =>
    decision({
      street: 3,
      pot: 1000,
      equity: 0.62,
      options: [
        option('check', { ev: 600 }),
        option('bet', { to: 330, freq: 1, ev: 660, response: { fold: 0.4, equityWhenCalled: 0.56 } }),
        option('bet', { to: 1000, ev: 480, response: { fold: 0.6, equityWhenCalled: called } }),
      ],
      chosen: 2,
    });
  return [pair('TOO_SMALL_WET', strong(0.14), strong(0.02)), pair('TOO_BIG_MERGED', medium(0.38), medium(0.52))];
})();

const preflop: readonly Case[] = [
  ...(() => {
    const allIn = (had: number, did: Did): DecisionFacts => {
      const facts = facing({
        street: 0,
        spot: 'vs-5bet',
        hole: hole('JsJd'),
        pot: 12500,
        toCall: 7500,
        stack: 7500,
        effective: 7500,
        had,
        did,
        villains: [villain({ grid: range('AA', 'KK', 'QQ', 'AKs', 'AKo'), combos: 34, width: 0.028 })],
      });
      return change(facts, { options: facts.options.map((o) => (o.action.kind === 'call' ? { ...o, allIn: true } : o)) });
    };
    const afterTheFlop = { street: 1, board: parseCards('Td7c2s'), spot: 'vs-bet' } as const;
    return [0.36, 0.45].map((had) => pair('STACKOFF', allIn(had, 'quiet'), change(allIn(had, 'quiet'), afterTheFlop)));
  })(),
  pair('OPEN_LOOSE', firstIn('Qd6c', 'bet', -42, { fold: 0.44, called: 0.31 }), firstIn('Qd6c', 'fold', -42)),
  pair('OPEN_FOLD', firstIn('Qd6c', 'fold', -42), firstIn('Qd6c', 'fold', 42)),
  pair('OPEN_MISSED', firstIn('AsJd', 'fold', 45), firstIn('AsJd', 'bet', 45)),
  ...(() => {
    const limp = (aggressive: number): DecisionFacts =>
      decision({
        street: 0,
        pot: 150,
        toCall: 100,
        spot: 'open',
        hole: hole('AsJd'),
        position: 'CO',
        behind: 3,
        opponents: 5,
        equity: 0.3,
        villains: [villain(), villain({ seat: 2 })],
        bettor: -1,
        options: [
          option('fold', { rangeFreq: 0.7 }),
          option('call', { to: 100, ev: 20, rangeFreq: 0.3 - aggressive }),
          option('raise', { to: 250, freq: 1, ev: 60, rangeFreq: aggressive }),
        ],
        chosen: 1,
      });
    return [pair('LIMP', limp(0.29), limp(0.1))];
  })(),
  pair('OPEN_RAISE', firstIn('AsJd', 'bet', 45), change(firstIn('AsJd', 'bet', 45), { spot: 'vs-limp' })),
  ...(() => {
    const versusLimp = (had: number, check: number, raise: number, did: Did, cards: string): DecisionFacts =>
      open({
        street: 0,
        spot: 'vs-limp',
        position: 'BB',
        hole: hole(cards),
        pot: 200,
        had,
        quiet: check,
        did,
        inPosition: false,
        bet: { to: 350, fold: 0.3, called: had - 0.04, ev: raise },
      });
    return [
      pair('RAISE_LIMPERS', versusLimp(0.66, 0.7, 180, 'quiet', 'AcQd'), versusLimp(0.5, 0.7, 180, 'quiet', 'AcQd')),
      pair('FREE_FLOP', versusLimp(0.37, 0.33, 40, 'bet', '5d3c'), change(versusLimp(0.37, 0.33, 40, 'bet', '5d3c'), board('Kh8d3c'))),
    ];
  })(),
  ...(() => {
    const versusLimp = (called: number): DecisionFacts =>
      facing({
        street: 0,
        spot: 'vs-limp',
        position: 'SB',
        hole: hole('Jh2c'),
        pot: 250,
        toCall: 50,
        front: 50,
        had: 0.43,
        likes: 0.18,
        did: 'bet',
        inPosition: false,
        bet: { to: 400, fold: 0.09, called, ev: -64 },
      });
    return [pair('RAISE_LIMPERS_LOOSE', versusLimp(0.37), versusLimp(0.55))];
  })(),
  ...(() => {
    const smallBlind = (had: number): DecisionFacts =>
      facing({
        ...three,
        street: 0,
        spot: 'vs-limp',
        position: 'SB',
        hole: hole('Kh6s'),
        pot: 250,
        toCall: 50,
        front: 50,
        behind: 1,
        bettor: -1,
        had,
        likes: 0.19,
        did: 'quiet',
        inPosition: false,
      });
    const button = (likes: number, behind: number): DecisionFacts =>
      facing({ ...three, street: 0, spot: 'vs-limp', position: 'BTN', hole: hole('Ts2d'), pot: 250, toCall: 100, behind, bettor: -1, had: 0.4, likes, did: 'fold' });
    return [
      pair('CHEAP_CALL', smallBlind(0.54), smallBlind(0.15)),
      pair('TOO_WEAK_TO_LIMP', button(0.11, 1), button(0.4, 1)),
      pair('TOO_WEAK_TO_LIMP', button(0.11, 0), button(0.4, 0)),
    ];
  })(),
  ...(() => {
    const small = (toCall: number, likes: number, did: Did): DecisionFacts =>
      facing({ street: 0, spot: 'vs-open', position: 'CO', hole: hole('4s4d'), pot: toCall + 150, toCall, had: 0.44, likes, did, behind: 3 });
    return [
      pair('SET_MINE', small(900, 0.3, 'quiet'), change(small(900, 0.3, 'quiet'), { hole: hole('Ts9s') })),
      pair('SET_MINE_DEEP', small(250, 0.68, 'fold'), change(small(250, 0.68, 'fold'), { stack: 2000, effective: 2000 })),
    ];
  })(),
  ...both(
    'BB_OVERFOLD',
    'BB_DEFEND',
    (did) => facing({ street: 0, spot: 'vs-open', position: 'BB', hole: hole('Qs8s'), pot: 400, toCall: 150, had: 0.46, likes: 0.38, did, inPosition: false }),
    'fold',
    'quiet',
    (facts) => change(facts, { position: 'SB' }),
  ),
  ...both(
    'BB_TOO_LOOSE',
    'BB_FOLD',
    (did) => facing({ street: 0, spot: 'vs-open', position: 'BB', hole: hole('Tc5d'), pot: 400, toCall: 150, had: 0.31, likes: 0.14, did, inPosition: false }),
    'quiet',
    'fold',
    (facts) => change(facts, { position: 'BTN' }),
  ),
  ...(() => {
    const threeBet = (cards: string, called: number, fold: number, did: Did, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
      facing({
        street: 0,
        spot: 'vs-open',
        position: 'BTN',
        hole: hole(cards),
        pot: 400,
        toCall: 250,
        had: called + 0.1,
        likes: 0.385,
        did,
        bet: { to: 800, fold, called },
        blockers: { value: 0.09, bluffs: 0 },
        ...extra,
      });
    const squeeze = (fold: number, did: Did): DecisionFacts =>
      facing({
        ...three,
        tier: 'solver',
        street: 0,
        spot: 'squeeze',
        position: 'BB',
        hole: hole('QsJs'),
        pot: 650,
        toCall: 150,
        had: 0.38,
        likes: 0.31,
        did,
        bet: { to: 1350, fold, called: 0.36 },
      });
    return [
      pair('3BET_BLOCKER', threeBet('As5s', 0.33, 0.7, 'bet'), threeBet('9s8s', 0.33, 0.7, 'bet')),
      ...both('3BET_VALUE_MISSED', '3BET_VALUE', (did) => threeBet('QsQd', 0.66, 0.5, did), 'quiet', 'bet', (facts) =>
        change(facts, { street: 1, board: parseCards('Jh7c2s'), spot: 'vs-bet' }),
      ),
      pair('SQUEEZE_LIGHT', squeeze(0.3, 'bet'), change(squeeze(0.3, 'bet'), { spot: 'vs-open' })),
      ...both('SQUEEZE_MISSED', 'SQUEEZE', (did) => squeeze(0.68, did), 'quiet', 'bet', (facts) => change(facts, { spot: 'vs-open' })),
      pair('PREFLOP_PRESSURE', threeBet('KdJc', 0.41, 0.66, 'bet'), threeBet('KdJc', 0.41, 0.1, 'bet')),
      pair('3BET_TOO_WIDE', threeBet('8d5c', 0.31, 0.3, 'bet'), threeBet('8d5c', 0.31, 0.6, 'bet')),
    ];
  })(),
  ...(() => {
    const cold = (behind: number): DecisionFacts =>
      facing({
        street: 0,
        spot: 'vs-open',
        position: 'HJ',
        hole: hole('AsJd'),
        pot: 400,
        toCall: 250,
        had: 0.45,
        likes: 0.3,
        did: 'quiet',
        behind,
        inPosition: true,
        opponents: behind + 1,
        villains: Array.from({ length: behind + 1 }, (_, i) => villain({ seat: i + 1, name: ['Kit', 'Mara', 'Theo', 'Ada'][i] })),
        bet: { to: 750, fold: 0.6, called: 0.4 },
      });
    return [pair('COLD_CALL', cold(3), cold(1))];
  })(),
  ...(() => {
    const versus3Bet = (rank: number): DecisionFacts =>
      facing({ street: 0, spot: 'vs-3bet', position: 'CO', hole: hole('AsQs'), pot: 1400, toCall: 850, front: 250, had: 0.42, likes: 0.42, did: 'fold', rank });
    return [pair('VS3BET_OVERFOLD', versus3Bet(0.12), versus3Bet(0.8))];
  })(),
  pair(
    'VS3BET_DOMINATED',
    facing({
      street: 0,
      spot: 'vs-3bet',
      position: 'CO',
      hole: hole('KdJc'),
      pot: 1400,
      toCall: 850,
      front: 250,
      had: 0.38,
      likes: 0.27,
      did: 'quiet',
      villains: [villain({ grid: range('AA', 'KK', 'QQ', 'JJ', 'AKs', 'AKo', 'KQs', 'KQo', 'AJs', 'AJo') })],
    }),
    facing({
      street: 0,
      spot: 'vs-3bet',
      position: 'CO',
      hole: hole('KdJc'),
      pot: 1400,
      toCall: 850,
      front: 250,
      had: 0.38,
      likes: 0.27,
      did: 'quiet',
      villains: [villain({ grid: range('AA', 'QQ', 'TT', '99', 'A5s') })],
    }),
  ),
];

const RIVER_BLUFFS = (bluffs: number) => villain(made(['two-pair', 0.4, 0], ['top-pair', 0.6 - bluffs, 0], ['nothing', bluffs, 1]));

const facingBets: readonly Case[] = [
  pair(
    'RAISE_FOLDS_WORSE',
    facing({ street: 3, pot: 1500, toCall: 500, had: 0.4, did: 'bet', bet: { to: 1500, fold: 0.35, called: 0.2, folders: 0.77 } }),
    facing({ street: 3, pot: 1500, toCall: 500, had: 0.4, did: 'bet', bet: { to: 1500, fold: 0.35, called: 0.2, folders: 0.5 } }),
  ),
  pair(
    'RAISE_NO_FOLDS',
    facing({ pot: 1500, toCall: 500, had: 0.2, likes: 0.15, did: 'bet', bet: { to: 1500, fold: 0.3, called: 0.12, folders: 0.3 } }),
    facing({ pot: 1500, toCall: 500, had: 0.2, likes: 0.15, did: 'fold', bet: { to: 1500, fold: 0.3, called: 0.12, folders: 0.3 } }),
  ),
  ...(() => {
    const shortStack = (had: number): DecisionFacts =>
      silent(facing({ street: 0, spot: 'vs-open', hole: hole('Ks7c'), pot: 1620, toCall: 1420, had, did: 'bet', tier: 'estimate', bet: { to: 2840, fold: 0, called: 0.38 } }));
    return [pair('RAISE_TOO_WEAK', shortStack(0.4), shortStack(0.46))];
  })(),
  ...both(
    'RAISE_MISSED',
    'RAISE_VALUE',
    (did) => facing({ pot: 1500, toCall: 500, had: 0.85, likes: 0.9, did, bet: { to: 1500, fold: 0.4, called: 0.74 } }),
    'quiet',
    'bet',
    () => facing({ pot: 1500, toCall: 500, had: 0.6, likes: 0.62, did: 'quiet', bet: { to: 1500, fold: 0.4, called: 0.3 } }),
  ),
  ...(() => {
    const hopeless = (had: number): DecisionFacts =>
      facing({ street: 3, pot: 2000, toCall: 800, had, did: 'quiet', bet: { to: 2500, fold: 0.6, called: 0.1 } });
    return [pair('CALL_TOO_WEAK', hopeless(0.03), hopeless(0.26))];
  })(),
  pair(
    'RAISE_BLUFF',
    facing({ pot: 1500, toCall: 500, had: 0.35, likes: 0.24, did: 'bet', bet: { to: 1500, fold: 0.6, called: 0.32 } }),
    facing({ pot: 1500, toCall: 500, had: 0.35, likes: 0.24, did: 'bet', bet: { to: 1500, fold: 0.1, called: 0.32 } }),
  ),
  ...(() => {
    const catcher = (bluffs: number, did: Did, villains = [RIVER_BLUFFS(bluffs)]): DecisionFacts =>
      facing({ street: 3, pot: 2000, toCall: 1000, had: bluffs, did, villains });
    const beatsPairs = [villain(made(['two-pair', 0.4, 0], ['top-pair', 0.3, 0.9], ['nothing', 0.3, 1]))];
    return [
      pair('BLUFFCATCH_CLOSE', catcher(0.35, 'quiet'), catcher(0.35, 'quiet', beatsPairs)),
      pair('BLUFFCATCH_CLOSE', catcher(0.32, 'quiet'), catcher(0.32, 'quiet', beatsPairs)),
      pair('BLUFFCATCH', catcher(0.42, 'fold'), catcher(0.42, 'fold', beatsPairs)),
      pair('UNDERBLUFFED', catcher(0.2, 'quiet'), catcher(0.2, 'quiet', beatsPairs)),
    ];
  })(),
  ...(() => {
    const draw = (toCall: number, likes: number, did: Did, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
      facing({
        ...board('Kh7h2c'),
        hole: hole('9h8h'),
        pot: 1000,
        toCall,
        had: 0.36,
        likes,
        did,
        next: next(9, 0, 0.4),
        villains: [villain({ beaten: 0.08 })],
        ...extra,
      });
    return [
      pair('DRAW_PRICE', draw(200, 0.36, 'fold'), draw(200, 0.36, 'fold', { next: next(4, 0, 0.4) })),
      pair('DRAW_IMPLIED', draw(450, 0.37, 'fold'), draw(450, 0.37, 'fold', { stack: 900, effective: 900 })),
      pair('DRAW_NOT_PAID', draw(800, 0.3, 'quiet'), draw(800, 0.3, 'quiet', { villains: [villain({ beaten: 0.45 })] })),
      // Enough by the river, but not for a call that buys one card.
      pair('DRAW_NOT_PAID', draw(430, 0.25, 'quiet', { next: next(8, 0, 0.4) }), draw(200, 0.25, 'quiet', { next: next(8, 0, 0.4) })),
    ];
  })(),
  ...(() => {
    const topPair = (beaten: number): DecisionFacts =>
      facing({
        ...board('Kh7d2c'),
        hole: hole('Kc9s'),
        pot: 2000,
        toCall: 900,
        had: 0.38,
        likes: 0.24,
        did: 'quiet',
        villains: [villain(made(['set', 0.1, 0], ['top-pair', 0.5, beaten], ['flush-draw', 0.4, 0.6]))],
      });
    return [pair('REVERSE_IMPLIED', topPair(0.2), topPair(0.7))];
  })(),
  ...(() => {
    const onePair = (spr: number): DecisionFacts =>
      facing({
        ...board('Kh9d4c'),
        hole: hole('AcKs'),
        spot: 'vs-raise',
        pot: 3000,
        toCall: 1200,
        had: 0.33,
        likes: 0.2,
        did: 'quiet',
        spr,
        inPosition: true,
        villains: [villain(made(['set', 0.4, 0], ['two-pair', 0.3, 0], ['flush-draw', 0.3, 1]))],
      });
    return [pair('ONE_PAIR_DEEP', onePair(9), onePair(3))];
  })(),
  ...(() => {
    const shared = (behind: number): DecisionFacts =>
      facing({ ...three, pot: 1800, toCall: 600, had: 0.23, likes: 0.12, did: 'fold', behind, betFaced: 0.5 });
    return [pair('MULTIWAY_DEFENCE', shared(1), shared(0))];
  })(),
  ...(() => {
    const awkward = (likes: number, inPosition: boolean): DecisionFacts =>
      facing({ pot: 1800, toCall: 700, had: 0.4, likes, did: 'quiet', inPosition });
    // At 5% nobody believes the figure, only that the call is bad.
    return [0.2, 0.05].flatMap((likes) =>
      [true, false].map((inPosition) => pair('HARD_TO_PLAY', awkward(likes, inPosition), awkward(0.38, inPosition))),
    );
  })(),
  ...(() => {
    const short = (spr: number): DecisionFacts =>
      facing({ ...board('Kh9d4c'), hole: hole('KsQd'), pot: 3000, toCall: 1000, had: 0.45, likes: 0.45, did: 'fold', spr, stack: 2000, effective: 2000 });
    return [pair('COMMITTED', short(1), short(5))];
  })(),
  ...(() => {
    const top = (rank: number, kept = 0.53): DecisionFacts => {
      const facts = facing({ pot: 1500, toCall: 500, had: 0.5, likes: 0.45, did: 'fold', rank, betFaced: 0.5 });
      return change(facts, { options: facts.options.map((o) => ({ ...o, rangeFreq: o.action.kind === 'fold' ? 1 - kept : kept })) });
    };
    return [pair('MDF_TOP', top(0.3), top(0.3, 0.34)), pair('OVERFOLD', top(0.6), change(top(0.6), { chosen: 1 }))];
  })(),
  pair(
    'GOOD_CALL',
    facing({ pot: 1500, toCall: 500, had: 0.5, likes: 0.45, did: 'quiet' }),
    facing({ pot: 1500, toCall: 500, had: 0.5, likes: 0.26, did: 'quiet' }),
  ),
  pair(
    'OVERCALL',
    facing({ pot: 1500, toCall: 750, had: 0.2, likes: 0.12, did: 'quiet' }),
    facing({ pot: 1500, toCall: 750, had: 0.4, likes: 0.12, did: 'quiet' }),
  ),
  pair(
    'GOOD_FOLD',
    facing({ pot: 1500, toCall: 750, had: 0.2, likes: 0.12, did: 'fold' }),
    facing({ pot: 1500, toCall: 750, had: 0.4, likes: 0.12, did: 'fold' }),
  ),
];

const betting: readonly Case[] = [
  ...both(
    'SLOWPLAY_BAD',
    'FAST_PLAY',
    (did) => open({ ...board('Th9h7c'), hole: hole('TsTd'), pot: 600, had: 0.86, quiet: 1.1, did, next: next(0, 0.2, 0.55), bet: { to: 450, fold: 0.4, called: 0.78, ev: 780 } }),
    'quiet',
    'bet',
    (facts) => change(facts, { next: next(0, 0.05, 0.1) }),
  ),
  ...both(
    'VALUE_MISSED',
    'VALUE_BET',
    (did) => open({ street: 3, pot: 1000, had: 0.8, quiet: 0.8, did, bet: { to: 750, fold: 0.45, called: 0.68 } }),
    'quiet',
    'bet',
    () => open({ street: 3, pot: 1000, had: 0.8, quiet: 0.8, did: 'quiet', bet: { to: 750, fold: 0.45, called: 0.4 } }),
  ),
  pair(
    'THIN_VALUE',
    open({ street: 3, pot: 1000, had: 0.66, quiet: 0.6, did: 'quiet', bet: { to: 330, fold: 0.4, called: 0.55, ev: 690 } }),
    open({ street: 3, pot: 1000, had: 0.66, quiet: 0.6, did: 'quiet', bet: { to: 330, fold: 0.4, called: 0.45, ev: 690 } }),
  ),
  ...(() => {
    const vulnerable = (danger: number): DecisionFacts =>
      open({
        ...board('9d8c4s'),
        hole: hole('TcTs'),
        pot: 600,
        had: 0.68,
        quiet: 0.6,
        did: 'quiet',
        villains: [villain({ beaten: 0.8 })],
        next: next(0, danger, 0.35),
        bet: { to: 450, fold: 0.5, called: 0.52, folders: danger > 0.1 ? 0.72 : 0.95, ev: 430 },
      });
    return [pair('PROTECTION', vulnerable(0.3), vulnerable(0.05))];
  })(),
  ...both(
    'SEMIBLUFF_MISSED',
    'SEMIBLUFF',
    (did) =>
      open({
        ...board('Kh7h2c'),
        hole: hole('9h8h'),
        pot: 600,
        had: 0.4,
        quiet: 0.35,
        did,
        next: next(9, 0, 0.4),
        villains: [villain({ beaten: 0.1 })],
        bet: { to: 400, fold: 0.5, called: 0.3 },
      }),
    'quiet',
    'bet',
    (facts) => change(facts, { hole: hole('Ts8d') }),
  ),
  ...both(
    'CBET_MISSED',
    'CBET',
    (did) => {
      const facts = open({
        ...board('AhKd4s'),
        hole: hole('7s6s'),
        pot: 550,
        had: 0.24,
        quiet: 0.15,
        did,
        initiative: true,
        rangeEquity: 0.61,
        nuts: { hero: 0.16, villain: 0.05 },
        bet: { to: 180, fold: 0.42, called: 0.16 },
      });
      return change(facts, { options: facts.options.map((o) => ({ ...o, rangeFreq: o.action.kind === 'bet' ? 0.82 : 0.18 })) });
    },
    'quiet',
    'bet',
    (facts) => change(facts, { rangeEquity: 0.5, nuts: { hero: 0.05, villain: 0.05 } }),
  ),
  ...(() => {
    const bluff = (value: number): DecisionFacts =>
      open({
        ...board('KsTs6s4h2d'),
        hole: hole('AsJd'),
        pot: 1200,
        had: 0.08,
        quiet: 0.05,
        did: 'bet',
        blockers: { value, bluffs: 0 },
        bet: { to: 900, fold: 0.47, called: 0.04 },
      });
    return [pair('GOOD_BLUFF', bluff(0.14), bluff(0.01))];
  })(),
  ...(() => {
    const weak = (villainNuts: number): DecisionFacts =>
      open({
        ...board('Qd7c3s8h'),
        hole: hole('8s6s'),
        position: 'BB',
        spot: 'first-to-act',
        pot: 550,
        had: 0.5,
        quiet: 0.4,
        did: 'bet',
        inPosition: false,
        nuts: { hero: 0.14, villain: villainNuts },
        bet: { to: 360, fold: 0.58, called: 0.34 },
      });
    return [pair('PROBE', weak(0.03), weak(0.12))];
  })(),
  ...(() => {
    // Sevens on a paired board: ahead, but not a hand that wants every call.
    const sevens = (fold: number): DecisionFacts =>
      open({ ...board('4d2d4h3c'), hole: hole('7h7s'), pot: 3600, had: 0.7, quiet: 0.8, did: 'quiet', next: next(0, 0.2, 0.3), bet: { to: 3800, fold, called: 0.56, folders: 0.85, ev: 3150 } });
    return [pair('BET_BOTH_WAYS', sevens(0.45), sevens(0.05))];
  })(),
  pair(
    'BLUFF_WORKS',
    open({ street: 3, pot: 1000, had: 0.12, quiet: 0.1, did: 'bet', bet: { to: 660, fold: 0.56, called: 0.05 } }),
    open({ street: 3, pot: 1000, had: 0.12, quiet: 0.1, did: 'bet', bet: { to: 660, fold: 0.2, called: 0.05 } }),
  ),
  ...(() => {
    const crowd = (extra: Partial<DecisionFacts>): DecisionFacts =>
      open({ pot: 800, had: 0.14, quiet: 0.06, did: 'bet', bet: { to: 400, fold: 0.2, called: 0.12 }, ...extra });
    return [pair('MULTIWAY_BLUFF', crowd(three), crowd({}))];
  })(),
  ...(() => {
    const thin = (had: number): DecisionFacts =>
      open({ street: 3, pot: 1000, had, quiet: had, did: 'bet', bet: { to: 660, fold: 0.35, called: 0.3 } });
    return [pair('TOO_THIN', thin(0.6), thin(0.25))];
  })(),
  ...(() => {
    const weak = (quiet: number, fold: number): DecisionFacts =>
      open({ street: 2, pot: 1000, had: 0.3, quiet, did: 'bet', next: next(3, 0, 0.2, 46), bet: { to: 660, fold, called: 0.1 } });
    return [pair('BLUFF_WITH_SHOWDOWN', weak(0.3, 0.38), weak(0.05, 0.38)), pair('BLUFF_NO_FOLDS', weak(0.05, 0.2), weak(0.05, 0.45))];
  })(),
  pair(
    'TRAP',
    open({ ...board('AhAd7c'), hole: hole('As7s'), pot: 600, had: 0.97, quiet: 1.4, did: 'quiet', next: next(0, 0, 0.1), bet: { to: 300, fold: 0.6, called: 0.9, ev: 760 } }),
    open({ ...board('AhAd7c'), hole: hole('As7s'), pot: 600, had: 0.97, quiet: 1.4, did: 'quiet', next: next(0, 0, 0.1), bet: { to: 300, fold: 0.1, called: 0.9, ev: 760 } }),
  ),
  ...(() => {
    const strongDraw = (raised: number): DecisionFacts =>
      open({
        ...board('Th9h3c'),
        hole: hole('QhJh'),
        pot: 600,
        had: 0.55,
        quiet: 0.65,
        did: 'quiet',
        next: next(15, 0, 0.5),
        villains: [villain({ beaten: 0.1 })],
        bet: { to: 400, fold: 0.3, called: 0.5, raised, ev: 330 },
      });
    return [pair('DRAW_CHECK', strongDraw(0.2), strongDraw(0.02))];
  })(),
  ...(() => {
    const medium = (called: number): DecisionFacts =>
      open({ ...board('Ah9d4c'), hole: hole('9s8s'), pot: 600, had: 0.6, quiet: 0.6, did: 'bet', next: next(0, 0.1, 0.2), bet: { to: 450, fold: 0.45, called, ev: 280 } });
    return [pair('POT_CONTROL', medium(0.36), medium(0.59))];
  })(),
  ...(() => {
    const poor = (villainNuts: number, rangeEquity: number): DecisionFacts => {
      const facts = open({
        ...board('7h6d5c'),
        hole: hole('AsKd'),
        pot: 550,
        had: 0.5,
        quiet: 0.4,
        did: 'bet',
        initiative: true,
        rangeEquity,
        nuts: { hero: 0.04, villain: villainNuts },
        next: next(6, 0, 0.3),
        bet: { to: 400, fold: 0.4, called: 0.44, ev: 160 },
      });
      return change(facts, { options: facts.options.map((o) => ({ ...o, rangeFreq: o.action.kind === 'check' ? 0.75 : 0.25 })) });
    };
    return [pair('CBET_BAD_BOARD', poor(0.12, 0.48), poor(0.04, 0.53))];
  })(),
  ...(() => {
    const donk = (checks: number): DecisionFacts => {
      const facts = open({
        ...board('Ah9d4c'),
        hole: hole('9s8s'),
        position: 'BB',
        spot: 'first-to-act',
        pot: 550,
        had: 0.44,
        quiet: 0.4,
        did: 'bet',
        inPosition: false,
        rangeEquity: 0.43,
        next: next(5, 0.1, 0.2),
        bet: { to: 180, fold: 0.3, called: 0.4, ev: 150 },
      });
      return change(facts, { options: facts.options.map((o) => ({ ...o, rangeFreq: o.action.kind === 'check' ? checks : 1 - checks })) });
    };
    return [pair('DONK', donk(0.96), donk(0.6))];
  })(),
  ...(() => {
    const nearly = (fold: number): DecisionFacts =>
      open({ ...board('6c4h2d'), hole: hole('Ac3c'), pot: 200, had: 0.51, quiet: 0.5, did: 'quiet', bet: { to: 100, fold, called: 0.45 } });
    return [pair('BLUFF_NO_FOLDS', nearly(0.1), nearly(0.5))];
  })(),
  pair(
    'BREAK_EVEN',
    open({ street: 3, pot: 1000, had: 0.2, quiet: 0.2, did: 'quiet', mix: 0.8, bet: { to: 500, fold: 0.4654, called: 0, ev: 199 } }),
    open({ street: 3, pot: 1000, had: 0.2, quiet: 0.2, did: 'quiet', mix: 0.8, bet: { to: 500, fold: 0.3, called: 0, ev: 0 } }),
  ),
];

const plain: readonly Case[] = [
  ...(() => {
    const checked = (quiet: number): DecisionFacts =>
      open({ ...board('8dJd3h'), hole: hole('ThJs'), pot: 440, had: 0.77, quiet, did: 'quiet', bet: { to: 150, fold: 0.27, called: 0.62, ev: 300 } });
    const raised = (likes: number): DecisionFacts =>
      facing({ pot: 670, toCall: 170, had: 0.66, likes, did: 'bet', bet: { to: 670, fold: 0.44, called: 0.5, ev: 400 } });
    return [
      pair('NO_HURRY', checked(1.12), checked(0.75)),
      pair('NO_HURRY', checked(0.95), checked(0.75)),
      pair('NO_HURRY', raised(0.95), raised(0.7)),
    ];
  })(),
  ...both(
    'VALUE_MISSED',
    'VALUE_BET',
    (did) => silent(open({ ...board('3hKhJsJd9h'), hole: hole('8h2h'), ...three, pot: 15_700, had: 0.73, quiet: 0.7, did, bet: { to: 10_900, fold: 0, called: 0.7 } })),
    'quiet',
    'bet',
    (facts) => change(facts, { equity: 0.55 }),
  ),
  (() => {
    const rough = (tier: 'estimate' | 'solver'): DecisionFacts =>
      facing({ pot: 1500, toCall: 500, had: 0.24, likes: 0.1, did: 'bet', tier, bet: { to: 1500, fold: 0.6, called: 0.6, ev: -400 } });
    return pair('APPROX', rough('estimate'), rough('solver'));
  })(),
  pair(
    'PRICE',
    facing({ pot: 1500, toCall: 750, had: 0.3, likes: 0.35, did: 'quiet' }),
    facing({ pot: 1500, toCall: 750, had: 0.35, likes: 0.4, did: 'quiet' }),
  ),
  pair(
    'EV_ONLY',
    open({ pot: 600, had: 0.62, quiet: 0.6, did: 'quiet', bet: { to: 400, fold: 0.3, called: 0.58, ev: 200 } }),
    open({ pot: 600, had: 0.62, quiet: 0.6, did: 'quiet', bet: { to: 400, fold: 0.3, called: 0.4, ev: 200 } }),
  ),
  (() => {
    const find = (rangeFreq: number): DecisionFacts => {
      const facts = facing({ pot: 1500, toCall: 750, had: 0.5, likes: 0.39, did: 'quiet' });
      return change(facts, { options: facts.options.map((o) => ({ ...o, rangeFreq: o.action.kind === 'call' ? rangeFreq : 1 - rangeFreq })) });
    };
    return pair('GREAT_FIND', find(0.25), find(0.7));
  })(),
  (() => {
    const forced = decision({ tier: 'none', options: [option('check', { freq: 1 })] });
    return pair('NO_CHOICE', forced, open({ pot: 600, had: 0.4, quiet: 0.35, did: 'quiet', bet: { to: 300, fold: 0.38, called: 0.3, ev: 100 } }));
  })(),
];

export const CASES: readonly Case[] = [...rules, ...sizes, ...preflop, ...facingBets, ...betting, ...plain];
