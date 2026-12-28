/** Typical spots against players with habits, for tests: the numbers of balanced play, and those of the players who are really there. */
import type { BotStyle, DecisionFacts, OptionFacts } from '@/brain/types';
import { optionClass } from './facts';
import { board, change, facing, firstIn, next, open } from './testCases';
import { decision, hole, option, villain } from './testing';

interface Answer {
  readonly fold: number;
  /** The hero's win chance against those who stay in. */
  readonly called: number;
  readonly raised?: number;
  /** Only when the bet is worth something else than a showdown after a call makes of it. */
  readonly ev?: number;
}

interface Real {
  /** Win chance against what they really hold. */
  readonly had?: number;
  /** What a call or a check is worth, as a share of the final pot. */
  readonly quiet?: number;
  /** How they answer each bet or raise, in the order of the options. */
  readonly answers?: readonly Answer[];
  /** One standard error of every result, in cents. */
  readonly noise?: number;
}

const NAMES: Partial<Record<BotStyle, readonly string[]>> = {
  station: ['Otis', 'Bruno', 'Ada'],
  nit: ['Gus', 'Ulla', 'Nils'],
  maniac: ['Jules', 'Wanda'],
  lag: ['Stella', 'Felix'],
  tag: ['Iris', 'Tess'],
};

/** The decision against players of these styles, one after the other. `gto` leaves an opponent as they are. */
export function against(styles: BotStyle | readonly BotStyle[], facts: DecisionFacts, real: Real): DecisionFacts {
  const all = typeof styles === 'string' ? [styles] : styles;
  const names = all.map((style, i) => NAMES[style]?.[all.slice(0, i).filter((x) => x === style).length]);
  const villains = facts.villains.map((v, i) => ({ ...v, name: names[i] ?? v.name }));
  const players = villains.flatMap(({ seat }, i) => (all[i] && all[i] !== 'gto' ? [{ seat, style: all[i] }] : []));
  const { pot, toCall } = facts;
  const equity = real.had ?? facts.equity;
  const answers = [...(real.answers ?? [])];
  const options = facts.options.map((o) => {
    const noise = real.noise ?? 0;
    if (o.action.kind === 'fold') return { freq: 0, ev: 0, noise: 0, response: null };
    if (optionClass(o) === 'passive') return { freq: 0, ev: Math.round((real.quiet ?? equity) * (pot + toCall)) - toCall, noise, response: null };
    const answer = answers.shift();
    if (!answer || !o.response) return { freq: 0, ev: o.ev, noise, response: o.response };
    const { fold, called, raised = o.response.raise } = answer;
    const ev = answer.ev ?? fold * pot + (1 - fold) * (called * (pot + 2 * o.action.to - toCall) - o.action.to);
    return { freq: 0, ev: Math.round(ev), noise, response: { ...o.response, fold, equityWhenCalled: called, raise: Math.min(raised, 1 - fold) } };
  });
  const isSensible = (o: OptionFacts): boolean => o.action.kind !== 'fold' || toCall > 0;
  const top = Math.max(...options.filter((_, i) => isSensible(facts.options[i])).map((o) => o.ev));
  const first = options.findIndex((o, i) => o.ev === top && isSensible(facts.options[i]));
  return {
    ...facts,
    villains,
    offPolicy: true,
    reads: { players, equity, options: options.map((o, i) => ({ ...o, freq: i === first ? 1 : 0 })) },
  };
}

/** Headline and body, with ordinary spaces in them. */
type Said = readonly [headline: string, body: string];

interface ReadCase {
  readonly situation: string;
  readonly facts: DecisionFacts;
  /** The text of an error in balanced play that these players make right. */
  readonly praise?: Said;
  /** What the coach says about these players. Null where nothing is worth a word. */
  readonly note: Said | null;
}

/** Several sizes to choose from, on the street that the board gives. */
function sizes(
  cards: string,
  on: string,
  { pot, had, quiet, chosen, best, bets }: { readonly pot: number; readonly had: number; readonly quiet: number; readonly chosen: number; readonly best: number; readonly bets: readonly (Answer & { readonly to: number })[] },
): DecisionFacts {
  const plain = [
    option('check', { ev: quiet * pot }),
    ...bets.map(({ to, fold, called, ev = fold * pot + (1 - fold) * (called * (pot + 2 * to) - to) }) =>
      option('bet', { to, ev: Math.round(ev), response: { fold, equityWhenCalled: called } }),
    ),
  ];
  return decision({ ...board(on), hole: hole(cards), pot, equity: had, chosen, options: plain.map((o, i) => ({ ...o, freq: i === best ? 1 : 0, rangeFreq: i === best ? 0.5 : 0.1 })) });
}

const DRY = 'Th8d3h2s2c';

const STATIONS: readonly ReadCase[] = [
  {
    situation: 'River, top pair checked to a calling station',
    facts: against(
      'station',
      open({ ...board(DRY), hole: hole('AsTd'), pot: 1200, had: 0.72, quiet: 0.7, did: 'quiet', bet: { to: 600, fold: 0.41, called: 0.62 } }),
      { had: 0.74, quiet: 0.71, answers: [{ fold: 0.12, called: 0.68 }] },
    ),
    note: ['Bet for value', 'Otis calls far too much: they fold to a half-pot bet 12% of the time, not 41%, and you win 68% when called. Betting 6 bb is worth about 2 bb more than checking.'],
  },
  {
    situation: 'River, a flush bets a third of the pot into a calling station',
    facts: against(
      'station',
      sizes('Ah6h', 'Kh9h4s2dJh', { pot: 1000, had: 0.98, quiet: 0.98, chosen: 1, best: 1, bets: [{ to: 330, fold: 0.42, called: 0.95 }, { to: 1000, fold: 0.7, called: 0.93 }] }),
      { had: 0.98, quiet: 0.98, answers: [{ fold: 0.1, called: 0.97 }, { fold: 0.31, called: 0.96 }] },
    ),
    note: ['Bet bigger', 'Otis calls far too much: they fold to a pot-sized bet 31% of the time, not 70%, and you win 96% when called. Betting 10 bb is worth about 3.6 bb more than betting 3.3 bb.'],
  },
  {
    situation: 'River, a missed draw bluffs a calling station',
    facts: against(
      'station',
      open({ ...board(DRY), hole: hole('Jh9h'), pot: 2000, had: 0.07, quiet: 0.07, did: 'bet', bet: { to: 1300, fold: 0.48, called: 0.02 } }),
      { had: 0.08, quiet: 0.08, answers: [{ fold: 0.14, called: 0.03 }] },
    ),
    note: ['Leave out the bluff', 'Otis hardly ever folds: they fold to this bet 14% of the time, not 48%, and it needs 42%. Checking is worth about 8.8 bb more.'],
  },
  {
    situation: 'Turn, a flush draw bets into a calling station',
    facts: against(
      'station',
      open({ ...board('Kh9h4s2d'), next: next(9, 0.1, 0.25), hole: hole('Ah6h'), pot: 1000, had: 0.36, quiet: 0.33, did: 'bet', bet: { to: 700, fold: 0.46, called: 0.27 } }),
      { had: 0.35, quiet: 0.34, answers: [{ fold: 0.15, called: 0.26 }] },
    ),
    note: ['Leave out the bluff', 'Otis calls far too much: they fold to this bet 15% of the time, not 46%, and it needs 39%. Checking is worth about 2.6 bb more.'],
  },
  {
    situation: 'River, a calling station bets and top pair calls',
    facts: against(
      'station',
      facing({ ...board(DRY), hole: hole('AsTd'), pot: 1800, toCall: 600, had: 0.36, did: 'quiet' }),
      { had: 0.12 },
    ),
    note: ['Fold: they have it', 'Otis rarely bets without a strong hand: you had 12% against them, not 36%, and needed 25%. Folding saves about 3.1 bb.'],
  },
  {
    situation: 'River, a thin value bet that only a calling station pays',
    facts: against(
      'station',
      open({ ...board(DRY), hole: hole('9s8s'), pot: 1000, had: 0.55, quiet: 0.55, did: 'bet', bet: { to: 500, fold: 0.36, called: 0.36 } }),
      { had: 0.62, quiet: 0.62, answers: [{ fold: 0.17, called: 0.59 }] },
    ),
    praise: ['Good read: bet', 'Balanced play checks here, but Otis calls with almost anything: you win 59% when called, not 36%.'],
    note: ['Bet for value', 'Against Otis, betting 5 bb beats checking by about 1.1 bb. Against balanced play it costs about 0.5 bb, so keep it for players like Otis.'],
  },
  {
    situation: 'Before the flop, a calling station limps and ace-queen only calls',
    facts: against(
      'station',
      facing({ street: 0, spot: 'vs-limp', position: 'BTN', hole: hole('AsQd'), pot: 250, toCall: 100, had: 0.6, likes: 0.62, did: 'quiet', bettor: -1, bet: { to: 500, fold: 0.35, called: 0.57, ev: 152 } }),
      { had: 0.64, quiet: 0.65, answers: [{ fold: 0.08, called: 0.63, ev: 260 }] },
    ),
    note: ['Raise for value', 'Otis hardly ever folds: they fold to a raise 8% of the time, not 35%, and you win 63% when called. Raising to 5 bb is worth about 1.3 bb more than calling.'],
  },
  {
    situation: 'Turn, a flush draw folds to the bet of a calling station',
    facts: against(
      'station',
      facing({ ...board('Kh9h4s2d'), next: next(9, 0, 0.25), hole: hole('Jh6h'), pot: 1500, toCall: 600, had: 0.2, likes: 0.26, did: 'fold', villains: [villain({ beaten: 0.05 })] }),
      { had: 0.19, quiet: 0.37 },
    ),
    note: ['Worth a call', 'Otis keeps paying once you hit: calling earns about 1.8 bb against them instead of losing about 0.5 bb.'],
  },
  {
    situation: 'River, top pair checks and a calling station never bets it for them',
    facts: against(
      'station',
      open({ ...board('Kh9d4s2d'), hole: hole('AsKd'), pot: 1000, had: 0.8, quiet: 0.86, did: 'quiet', behind: 1, bet: { to: 330, fold: 0.5, called: 0.7, ev: 850 } }),
      { had: 0.81, quiet: 0.74, answers: [{ fold: 0.49, called: 0.71, ev: 870 }] },
    ),
    note: ['Bet for value', 'Otis rarely bets on their own: checking earns about 7.4 bb against them, not 8.6 bb. Betting 3.3 bb is worth about 1.3 bb more.'],
  },
  {
    situation: 'Flop, a call that balanced play makes now and then, against the bet of a calling station',
    facts: against(
      'station',
      facing({ ...board('6s5c6d'), next: next(4, 0.1, 0.4), hole: hole('7s3s'), pot: 670, toCall: 170, had: 0.3, likes: 0.26, did: 'quiet', mix: 0.2, bet: { to: 670, fold: 0.33, called: 0.27, ev: 63 } }),
      { had: 0.25, quiet: 0.2, answers: [{ fold: 0.25, called: 0.25, ev: -7 }] },
    ),
    note: ['Still fine, but closer', 'Otis bets with stronger hands than balanced play: you had 25% against them, not 30%, and needed 20%. Calling and folding come out about the same.'],
  },
  {
    situation: 'River, nothing bets into a calling station that raises',
    facts: against(
      'station',
      open({ ...board('5cQhAd3s6h'), hole: hole('Js4d'), pot: 880, had: 0.02, quiet: 0.01, did: 'bet', bet: { to: 580, fold: 0.43, called: 0.01, raised: 0.13 } }),
      { had: 0.02, quiet: 0.01, answers: [{ fold: 0.28, called: 0.01, raised: 0.54 }] },
    ),
    note: ['Leave out the bluff', 'Otis raises more often here than balanced play: they fold to this bet 28% of the time, not 43%, and it needs 39%. Checking is worth about 1.7 bb more.'],
  },
  {
    situation: 'Turn, a set bets into a calling station who pays on the river as well',
    facts: against(
      'station',
      open({ ...board('Kh9d4s2d'), hole: hole('9s9c'), pot: 1000, had: 0.93, quiet: 1.2, did: 'bet', bet: { to: 500, fold: 0.42, called: 0.9, ev: 1310 } }),
      { had: 0.94, quiet: 1.5, answers: [{ fold: 0.3, called: 0.91, ev: 1390 }] },
    ),
    note: ['Just check', 'Otis puts more money in after a check: checking earns about 15 bb against them, not 12 bb. That is about 1.1 bb more than betting 5 bb.'],
  },
];

const NITS: readonly ReadCase[] = [
  {
    situation: 'First in on the button, queen-eight folded with a nit in the big blind',
    facts: against(
      'nit',
      firstIn('Qs8d', 'fold', -12, { position: 'BTN', behind: 2, opponents: 1, villains: [villain({ position: 'BB' })], fold: 0.52, called: 0.4 }),
      { answers: [{ fold: 0.79, called: 0.31, ev: 58 }] },
    ),
    note: ['Steal the blinds', 'Gus folds far too often: they fold to a raise 79% of the time, not 52%, and it needs 66%. Raising to 2.5 bb is worth about 0.6 bb more than folding.'],
  },
  {
    situation: 'River, a nit bets and top pair folds',
    facts: against(
      'nit',
      facing({ ...board(DRY), hole: hole('AsTd'), pot: 1800, toCall: 600, had: 0.38, did: 'fold' }),
      { had: 0.14 },
    ),
    praise: ['Good read: fold', 'Balanced play calls here, but Gus only bets with strong hands: you had 14% against them, not 38%, and needed 25%.'],
    note: ['Fold: they have it', 'Against Gus, folding beats calling by about 2.6 bb. Against balanced play it costs about 3.1 bb, so keep it for players like Gus.'],
  },
  {
    situation: 'River, a nit bets and top pair calls',
    facts: against(
      'nit',
      facing({ ...board(DRY), hole: hole('KsTd'), pot: 1800, toCall: 600, had: 0.35, did: 'quiet' }),
      { had: 0.11 },
    ),
    note: ['Fold: they have it', 'Gus only bets with strong hands: you had 11% against them, not 35%, and needed 25%. Folding saves about 3.4 bb.'],
  },
  {
    situation: 'Turn, two pair raises the bet of a nit',
    facts: against(
      'nit',
      facing({ ...board('Kh9d4s2d'), hole: hole('Ks9s'), pot: 1600, toCall: 600, had: 0.78, likes: 0.84, did: 'bet', bet: { to: 2000, fold: 0.42, called: 0.64, ev: 1610 } }),
      { had: 0.6, quiet: 0.63, answers: [{ fold: 0.38, called: 0.39, ev: 420 }] },
    ),
    note: ['Just call', 'Gus only calls with strong hands: you win 39% when called, not 64%. Calling is worth about 3.7 bb more.'],
  },
  {
    situation: 'Before the flop, a nit raises under the gun and ace-jack calls',
    facts: against(
      'nit',
      facing({ street: 0, spot: 'vs-open', position: 'CO', hole: hole('AsJd'), pot: 400, toCall: 250, had: 0.44, likes: 0.41, did: 'quiet', villains: [villain({ position: 'UTG' })] }),
      { had: 0.33, quiet: 0.27, noise: 6 },
    ),
    note: ['Fold: they have it', 'Gus only raises with strong hands: you had 33% against them, not 44%, and needed 38%. Folding saves about 0.7 bb.'],
  },
  {
    situation: 'River, a missed draw checks to a nit',
    facts: against(
      'nit',
      open({ ...board(DRY), hole: hole('Qh9h'), pot: 1200, had: 0.08, quiet: 0.08, did: 'quiet', bet: { to: 800, fold: 0.4, called: 0.02 } }),
      { had: 0.06, quiet: 0.06, answers: [{ fold: 0.63, called: 0.01 }] },
    ),
    note: ['Bet: they fold too often', 'Gus gives up far too easily: they fold to a two-thirds-pot bet 63% of the time, not 40%, and it needs 43%. Betting 8 bb is worth about 4 bb more than checking.'],
  },
  {
    situation: 'River, a strong hand bets the pot into a nit',
    facts: against(
      'nit',
      sizes('Ts8s', DRY, { pot: 1000, had: 0.93, quiet: 0.93, chosen: 2, best: 2, bets: [{ to: 330, fold: 0.45, called: 0.88 }, { to: 1000, fold: 0.6, called: 0.84 }] }),
      { had: 0.92, quiet: 0.92, answers: [{ fold: 0.58, called: 0.85 }, { fold: 0.93, called: 0.6 }] },
    ),
    note: ['Bet smaller', 'Gus folds far too often: they fold to this bet 93% of the time, not 60%, so it rarely gets paid. Betting 3.3 bb is worth about 0.5 bb more.'],
  },
  {
    situation: 'River, second pair bets and only better hands of a nit call',
    facts: against(
      'nit',
      open({ ...board(DRY), hole: hole('Ks8s'), pot: 1000, had: 0.68, quiet: 0.66, did: 'bet', bet: { to: 400, fold: 0.45, called: 0.58 } }),
      { had: 0.66, quiet: 0.66, answers: [{ fold: 0.5, called: 0.24 }] },
    ),
    note: ['Check: better hands call', 'Gus only calls with strong hands: you win 24% when called, not 58%. Checking is worth about 1.4 bb more.'],
  },
];

const MANIACS: readonly ReadCase[] = [
  {
    situation: 'River, a maniac bets and second pair folds',
    facts: against(
      'maniac',
      facing({ ...board(DRY), hole: hole('Ks8s'), pot: 2000, toCall: 1000, had: 0.24, did: 'fold' }),
      { had: 0.47 },
    ),
    note: ['Call: they bet too often', 'Jules bets with almost anything: you had 47% against them, not 24%, and needed 33%. Calling is worth about 4.1 bb more than folding.'],
  },
  {
    situation: 'River, a maniac bets and second pair calls',
    facts: against(
      'maniac',
      facing({ ...board(DRY), hole: hole('As8s'), pot: 2000, toCall: 1000, had: 0.23, did: 'quiet' }),
      { had: 0.45 },
    ),
    praise: ['Good read: call', 'Balanced play folds here, but Jules bets with almost anything: you had 45% against them, not 23%, and needed 33%.'],
    note: ['Call: they bet too often', 'Against Jules, calling beats folding by about 3.5 bb. Against balanced play it costs about 3.1 bb, so keep it for players like Jules.'],
  },
  {
    situation: 'Turn, a set bets into a maniac who would have bet',
    facts: against(
      'maniac',
      open({ ...board('Kh9d4s2d'), hole: hole('9s9c'), pot: 1000, had: 0.93, quiet: 1.2, did: 'bet', behind: 1, inPosition: false, bet: { to: 500, fold: 0.42, called: 0.9, ev: 1310 } }),
      { had: 0.94, quiet: 1.72, answers: [{ fold: 0.41, called: 0.91, ev: 1420 }] },
    ),
    note: ['Let them bet', 'Jules rarely lets a check go by: checking earns about 17.2 bb against them, not 12 bb. That is about 3 bb more than betting 5 bb.'],
  },
  {
    situation: 'River, a missed draw bluffs a maniac',
    facts: against(
      'maniac',
      open({ ...board(DRY), hole: hole('Jh9h'), pot: 1600, had: 0.07, quiet: 0.07, did: 'bet', bet: { to: 1100, fold: 0.47, called: 0.02 } }),
      { had: 0.1, quiet: 0.1, answers: [{ fold: 0.29, called: 0.04, raised: 0.31 }] },
    ),
    note: ['Leave out the bluff', 'Jules raises too often: they fold to this bet 29% of the time, not 47%, and it needs 43%. Checking is worth about 3.7 bb more.'],
  },
  {
    situation: 'Before the flop, a maniac re-raises and ace-jack suited folds',
    facts: against(
      'maniac',
      facing({ street: 0, spot: 'vs-3bet', position: 'BTN', hole: hole('AsJs'), pot: 1100, toCall: 600, front: 250, had: 0.42, likes: 0.34, did: 'fold', initiative: false }),
      { had: 0.56, quiet: 0.52, noise: 6 },
    ),
    note: ['Call: they re-raise too often', 'Jules re-raises with almost anything: you had 56% against them, not 42%, and needed 35%. Calling is worth about 2.8 bb more than folding.'],
  },
  {
    situation: 'Before the flop, a maniac goes all-in and tens fold',
    facts: against(
      'maniac',
      facing({ street: 0, spot: 'vs-3bet', position: 'BTN', hole: hole('TsTd'), pot: 5400, toCall: 4750, front: 250, stack: 4750, effective: 4750, had: 0.44, did: 'fold' }),
      { had: 0.58, noise: 6 },
    ),
    note: ['Call: they go all-in too often', 'Jules goes all-in with almost anything: you had 58% against them, not 44%, and needed 47%. Calling is worth about 11.4 bb more than folding.'],
  },
  {
    situation: 'River, bluff-catcher that was right anyway calls a maniac',
    facts: against(
      'maniac',
      facing({ ...board(DRY), hole: hole('AsTd'), pot: 1800, toCall: 600, had: 0.31, did: 'quiet' }),
      { had: 0.52 },
    ),
    note: ['Same play, even better', 'Jules bets with almost anything: you had 52% against them, not 31%, and needed 25%. Calling is worth about 6.5 bb more than folding.'],
  },
  {
    situation: 'Turn, a check that balanced play makes now and then, against a maniac',
    facts: against(
      'maniac',
      open({ ...board('Qd7h2cJs'), next: next(5, 0.1, 0.2), behind: 1, hole: hole('AcQh'), pot: 1370, had: 0.78, quiet: 0.8, did: 'quiet', mix: 0.25, bet: { to: 700, fold: 0.5, called: 0.62, ev: 1130 } }),
      { had: 0.82, quiet: 1.02, answers: [{ fold: 0.31, called: 0.7, ev: 1430 }], noise: 30 },
    ),
    note: ['Even better here', 'Jules likes to bet when you check: checking earns about 14 bb against them, not 11 bb. Checking stays fine.'],
  },
];

const OTHERS: readonly ReadCase[] = [
  {
    situation: 'Before the flop, a loose raiser on the button and ace-five suited calls',
    facts: against(
      'lag',
      facing({ street: 0, spot: 'vs-open', position: 'BB', hole: hole('As5s'), pot: 400, toCall: 150, front: 100, had: 0.47, likes: 0.42, did: 'quiet', inPosition: false, bet: { to: 1100, fold: 0.52, called: 0.38, ev: 76 } }),
      { had: 0.52, quiet: 0.45, noise: 6, answers: [{ fold: 0.68, called: 0.4, ev: 168 }] },
    ),
    note: ['Re-raise: they fold too often', 'Stella raises with far too many weak hands: they fold to a re-raise 68% of the time, not 52%, and here it needs 58% to beat calling. Raising to 11 bb is worth about 0.7 bb more than calling.'],
  },
  {
    situation: 'Turn, a loose player keeps betting and middle pair folds',
    facts: against(
      'lag',
      facing({ ...board('Kh9d4s2d'), hole: hole('As9s'), pot: 1800, toCall: 800, had: 0.33, likes: 0.29, did: 'fold' }),
      { had: 0.44, quiet: 0.42 },
    ),
    note: ['Call: they bet too often', 'Stella bets with far too many weak hands: you had 44% against them, not 33%, and needed 31%. Calling is worth about 2.9 bb more than folding.'],
  },
  {
    situation: 'River, a tight player bets and top pair calls',
    facts: against(
      'tag',
      facing({ ...board(DRY), hole: hole('QsTd'), pot: 1800, toCall: 600, had: 0.27, did: 'quiet' }),
      { had: 0.2 },
    ),
    note: ['Fold: they have it', 'Iris bets with stronger hands than balanced play: you had 20% against them, not 27%, and needed 25%. Folding saves about 1.2 bb.'],
  },
  {
    situation: 'First in on the button, a hand on the edge folded with a tight player in the big blind',
    facts: against(
      'tag',
      firstIn('Js7d', 'fold', -9, { position: 'BTN', behind: 2, opponents: 1, villains: [villain({ position: 'BB' })], fold: 0.52, called: 0.38 }),
      { answers: [{ fold: 0.61, called: 0.36, ev: 21 }], noise: 2 },
    ),
    note: ['Steal the blinds', 'Iris folds too often: they fold to a raise 61% of the time, not 52%, and it needs 55%. Raising to 2.5 bb is worth about 0.2 bb more than folding.'],
  },
  {
    situation: 'River, a nit bets small and top pair still calls',
    facts: against(
      'nit',
      facing({ ...board(DRY), hole: hole('AsTd'), pot: 1500, toCall: 300, had: 0.25, did: 'quiet' }),
      { had: 0.19 },
    ),
    note: null,
  },
  {
    situation: 'Turn, a tight player hardly differs from balanced play',
    facts: against(
      'tag',
      open({ ...board('Kh9d4s2d'), hole: hole('AsKd'), pot: 1000, had: 0.8, quiet: 0.78, did: 'bet', mix: 0.9, bet: { to: 700, fold: 0.48, called: 0.72, ev: 960 } }),
      { had: 0.79, quiet: 0.77, answers: [{ fold: 0.5, called: 0.71, ev: 955 }] },
    ),
    note: ['Same play', 'Iris folds to this bet 50% of the time, about as often as balanced play.'],
  },
  {
    situation: 'River, a mixed fold against a nit',
    facts: against(
      'nit',
      facing({ ...board(DRY), hole: hole('Ks8s'), pot: 1800, toCall: 600, had: 0.25, did: 'fold', mix: 0.5 }),
      { had: 0.09 },
    ),
    note: ['Fold: they have it', 'Gus only bets with strong hands: you had 9% against them, not 25%, and needed 25%. Folding saves about 3.8 bb.'],
  },
];

const ERRORS: readonly ReadCase[] = [
  {
    situation: 'River, top pair checked to a nit who folds even more',
    facts: against(
      'nit',
      open({ ...board(DRY), hole: hole('AsTd'), pot: 1200, had: 0.8, quiet: 0.8, did: 'quiet', bet: { to: 600, fold: 0.41, called: 0.72 } }),
      { had: 0.8, quiet: 0.8, answers: [{ fold: 0.7, called: 0.69 }] },
    ),
    note: ['Still a bet', 'Gus changes nothing here: betting 6 bb is worth about 2 bb more than checking.'],
  },
  {
    situation: 'River, top pair checked to a tight player who plays this like everybody',
    facts: against(
      'tag',
      open({ ...board(DRY), hole: hole('AsTd'), pot: 1200, had: 0.8, quiet: 0.8, did: 'quiet', bet: { to: 600, fold: 0.41, called: 0.72 } }),
      { had: 0.8, quiet: 0.8, answers: [{ fold: 0.43, called: 0.72 }] },
    ),
    note: ['Still a bet', 'Iris changes nothing here: betting 6 bb is worth about 2 bb more than checking.'],
  },
  {
    situation: 'River, a hand worth a bet checked to a calling station who has it',
    facts: against(
      'station',
      open({ ...board(DRY), hole: hole('AsTd'), pot: 1800, had: 0.7, quiet: 0.7, did: 'quiet', bet: { to: 900, fold: 0.45, called: 0.66 } }),
      { had: 0.55, quiet: 0.55, answers: [{ fold: 0.12, called: 0.46 }] },
    ),
    praise: ['Good read: check', 'Balanced play bets here, but Otis calls with stronger hands than balanced play: you win 46% when a half-pot bet is called, not 66%.'],
    note: ['Check: better hands call', 'Against Otis, checking beats betting 9 bb by about 1.1 bb. Against balanced play it costs about 3.6 bb, so keep it for players like Otis.'],
  },
  {
    situation: 'River, a missed draw gives up a bluff that a calling station would have called',
    facts: against(
      'station',
      open({ ...board(DRY), hole: hole('Jh9h'), pot: 2000, had: 0.07, quiet: 0.07, did: 'quiet', bet: { to: 1300, fold: 0.56, called: 0.02 } }),
      { had: 0.08, quiet: 0.08, answers: [{ fold: 0.16, called: 0.03 }] },
    ),
    praise: ['Good read: check', 'Balanced play bets here, but Otis gives up far too rarely: they fold to a two-thirds-pot bet 16% of the time, not 56%, and it needs 42%.'],
    note: ['Leave out the bluff', 'Against Otis, checking beats betting 13 bb by about 8.2 bb. Against balanced play it costs about 4.5 bb, so keep it for players like Otis.'],
  },
  {
    situation: 'Turn, a set only calls the bet of a maniac',
    facts: against(
      'maniac',
      facing({ ...board('Kh9d4s2d'), hole: hole('9s9c'), pot: 1500, toCall: 500, had: 0.82, likes: 0.9, did: 'quiet', bet: { to: 1700, fold: 0.4, called: 0.72, ev: 1450 } }),
      { had: 0.9, quiet: 1.1, answers: [{ fold: 0.62, called: 0.74, ev: 1370 }] },
    ),
    praise: ['Good read: just call', 'Balanced play raises here, but Jules keeps betting after you call: calling earns about 17 bb against them, not 13 bb.'],
    note: ['Just call', 'Against Jules, calling beats raising to 17 bb by about 3.3 bb. Against balanced play it costs about 1.5 bb, so keep it for players like Jules.'],
  },
  {
    situation: 'Before the flop, a hand too weak to re-raise anybody but a loose raiser',
    facts: against(
      'lag',
      facing({ street: 0, spot: 'vs-open', position: 'BB', hole: hole('Kd6d'), pot: 400, toCall: 150, front: 100, had: 0.41, likes: 0.24, did: 'bet', inPosition: false, bet: { to: 1100, fold: 0.5, called: 0.33, ev: -48 } }),
      { had: 0.44, quiet: 0.28, noise: 6, answers: [{ fold: 0.68, called: 0.35, ev: 72 }] },
    ),
    praise: ['Good read: re-raise', 'Balanced play folds here, but Stella raises with far too many weak hands: they fold to this re-raise 68% of the time, not 50%, and it needs 61%.'],
    note: ['Re-raise: they fold too often', 'Against Stella, raising to 11 bb beats folding by about 0.7 bb. Against balanced play it costs about 0.5 bb, so keep it for players like Stella.'],
  },
  {
    situation: 'Before the flop, a re-raise that is only about as good as folding against a nit',
    facts: against(
      'nit',
      facing({ street: 0, spot: 'vs-open', position: 'BTN', hole: hole('7d6c'), pot: 700, toCall: 400, front: 100, had: 0.32, likes: 0.24, did: 'bet', inPosition: true, bet: { to: 1500, fold: 0.39, called: 0.33, ev: -60 } }),
      { had: 0.27, quiet: 0.2, noise: 10, answers: [{ fold: 0.41, called: 0.33, ev: -14 }] },
    ),
    praise: ['About as good as folding', 'Balanced play folds here, but raising to 15 bb loses about 0.1 bb against Gus, not 0.6 bb.'],
    note: ['About as good as folding', 'Against Gus, raising to 15 bb is about as good as folding. Against balanced play raising to 15 bb costs about 0.6 bb, so keep it for players like Gus.'],
  },
  {
    situation: 'Before the flop, a re-raise that loses less against a nit, but may still be worse than folding',
    facts: against(
      'nit',
      facing({ street: 0, spot: 'vs-open', position: 'BTN', hole: hole('7d6c'), pot: 700, toCall: 400, front: 100, had: 0.32, likes: 0.24, did: 'bet', inPosition: true, bet: { to: 1500, fold: 0.39, called: 0.33, ev: -60 } }),
      { had: 0.27, quiet: 0.2, noise: 14, answers: [{ fold: 0.4, called: 0.33, ev: -28 }] },
    ),
    praise: ['No clear mistake here', 'Balanced play folds here, but raising to 15 bb loses about 0.3 bb against Gus, not 0.6 bb.'],
    note: ['No clear mistake here', 'Against Gus, folding looks better by about 0.3 bb, but the numbers are too rough to be sure. Against balanced play raising to 15 bb costs about 0.6 bb.'],
  },
  {
    situation: 'River, a small bet with a strong hand that a nit still pays',
    facts: against(
      'nit',
      sizes('Ts8s', DRY, { pot: 1000, had: 0.93, quiet: 0.93, chosen: 1, best: 2, bets: [{ to: 330, fold: 0.45, called: 0.88 }, { to: 1000, fold: 0.55, called: 0.86 }] }),
      { had: 0.92, quiet: 0.92, answers: [{ fold: 0.58, called: 0.85 }, { fold: 0.93, called: 0.6 }] },
    ),
    praise: ['Good read: bet smaller', 'Balanced play bets 10 bb here, but Gus folds far too often: they fold to that 93% of the time, not 55%, so it rarely gets paid.'],
    note: ['Bet smaller', 'Against Gus, betting 3.3 bb beats betting 10 bb by about 0.5 bb. Against balanced play it costs about 1.9 bb, so keep it for players like Gus.'],
  },
  {
    situation: 'River, a strong hand checks where a nit only pays the small bet',
    facts: against(
      'nit',
      sizes('Ts8s', DRY, { pot: 1000, had: 0.93, quiet: 0.93, chosen: 0, best: 2, bets: [{ to: 330, fold: 0.45, called: 0.88 }, { to: 1000, fold: 0.5, called: 0.86 }] }),
      { had: 0.92, quiet: 0.92, answers: [{ fold: 0.48, called: 0.87 }, { fold: 0.93, called: 0.6 }] },
    ),
    note: ['Bet for value', 'Gus folds far too often: they fold to a pot-sized bet 93% of the time, not 50%, so it rarely gets paid. Betting 3.3 bb is worth about 1.4 bb more than checking.'],
  },
  {
    situation: 'River, top pair folds to a tight player, who is honest but not that honest',
    facts: against(
      'tag',
      facing({ ...board(DRY), hole: hole('AsTd'), pot: 1800, toCall: 600, had: 0.45, did: 'fold' }),
      { had: 0.33 },
    ),
    note: ['Still a call', 'Iris rarely bets without a strong hand: you had 33% against them, not 45%, and needed 25%. Calling is still worth about 1.9 bb more than folding.'],
  },
  {
    situation: 'River, a bet of the wrong size, where a tight player leaves no reason to bet at all',
    facts: against(
      'tag',
      sizes('AsTd', DRY, { pot: 1000, had: 0.64, quiet: 0.62, chosen: 1, best: 2, bets: [{ to: 330, fold: 0.4, called: 0.5, ev: 480 }, { to: 1000, fold: 0.55, called: 0.45, ev: 650 }] }),
      { had: 0.64, quiet: 0.64, noise: 25, answers: [{ fold: 0.41, called: 0.5, ev: 500 }, { fold: 0.55, called: 0.41, ev: 580 }] },
    ),
    note: ['Just check', 'Against Iris, checking is worth about 1.4 bb more than betting 3.3 bb.'],
  },
  {
    situation: 'River, a hand good enough for balanced play folds, and the maniac has nothing',
    facts: against(
      'maniac',
      facing({ ...board(DRY), hole: hole('AsTd'), pot: 1800, toCall: 600, had: 0.36, did: 'fold' }),
      { had: 0.52 },
    ),
    note: ['Call: they bet too often', 'Jules bets with almost anything: you had 52% against them, not 36%, and needed 25%. Calling is worth about 6.5 bb more than folding.'],
  },
];

/** Two or more opponents. */
const three = (facts: DecisionFacts): DecisionFacts =>
  change(facts, { opponents: 2, tier: 'multiway', villains: [facts.villains[0], villain({ seat: 2, position: 'SB', name: 'Mara' })] });

const CROWDS: readonly ReadCase[] = [
  {
    situation: 'River, a bluff into two calling stations',
    facts: against(
      ['station', 'station'],
      three(open({ ...board(DRY), hole: hole('Jh9h'), pot: 1500, had: 0.05, quiet: 0.05, did: 'bet', bet: { to: 750, fold: 0.38, called: 0.02 } })),
      { had: 0.05, quiet: 0.05, answers: [{ fold: 0.03, called: 0.03 }] },
    ),
    note: ['Leave out the bluff', 'Otis and Bruno give up far too rarely: everyone folds to this bet 3% of the time, not 38%, and it needs 34%. Checking is worth about 6.7 bb more.'],
  },
  {
    situation: 'First in, only nits are left to act',
    facts: against(
      ['nit', 'nit', 'nit'],
      firstIn('Ks9d', 'fold', -20, { position: 'CO', behind: 3, opponents: 3, villains: [1, 2, 3].map((seat) => villain({ seat })), fold: 0.44, called: 0.36 }),
      { answers: [{ fold: 0.71, called: 0.29, ev: 41 }] },
    ),
    note: ['Steal the blinds', 'These players fold far too often: everyone folds to a raise 71% of the time, not 44%, and it needs 60%. Raising to 2.5 bb is worth about 0.4 bb more than folding.'],
  },
  {
    situation: 'Before the flop, a call that a nit makes about as good as a re-raise',
    facts: against(
      ['station', 'nit'],
      three(facing({ street: 0, spot: 'vs-open', position: 'HJ', hole: hole('3d2c'), pot: 1600, toCall: 700, front: 200, bb: 200, had: 0.25, likes: 0.345, did: 'quiet', mix: 0.95, inPosition: false, bet: { to: 3960, fold: 0.52, called: 0.32, ev: 10 } })),
      { had: 0.25, quiet: 0.351, noise: 60, answers: [{ fold: 0.58, called: 0.31, ev: 166 }] },
    ),
    note: ['Same play, but closer', 'Gus gives up a little too easily: everyone folds to a re-raise 58% of the time, not 52%, and here it needs 56% to beat calling. The numbers are too rough to put raising to 19.8 bb ahead of calling.'],
  },
  {
    situation: 'River, a nit bets with a calling station still in',
    facts: against(
      ['nit', 'station'],
      three(facing({ ...board(DRY), hole: hole('AsTd'), pot: 2400, toCall: 600, had: 0.3, did: 'quiet' })),
      { had: 0.12 },
    ),
    note: ['Fold: they have it', 'Gus only bets with strong hands: you had 12% here, not 30%, and needed 20%. Folding saves about 2.4 bb.'],
  },
  {
    situation: 'River, value bet into a calling station and a balanced player',
    facts: against(
      ['station', 'gto'],
      three(open({ ...board(DRY), hole: hole('TsTd'), pot: 1500, had: 0.97, quiet: 0.97, did: 'quiet', bet: { to: 1000, fold: 0.46, called: 0.9 } })),
      { had: 0.97, quiet: 0.97, answers: [{ fold: 0.19, called: 0.93 }] },
    ),
    note: ['Bet for value', 'Otis calls far too much: everyone folds to a two-thirds-pot bet 19% of the time, not 46%, and you win 93% when called. Betting 10 bb is worth about 6.6 bb more than checking.'],
  },
  {
    situation: 'Flop, a check that balanced play rarely makes, against two who call a little too often',
    facts: against(
      ['maniac', 'station'],
      three(open({ ...board('Kh9c4s'), next: next(6, 0.2, 0.3), hole: hole('AsQd'), pot: 800, had: 0.28, quiet: 0.18, did: 'quiet', mix: 0.12, bet: { to: 260, fold: 0.29, called: 0.21, ev: 160 } })),
      { had: 0.26, quiet: 0.18, answers: [{ fold: 0.23, called: 0.2, ev: 138 }] },
    ),
    note: ['Fine here too', 'Jules and Otis call a little too much: everyone folds to a one-third-pot bet 23% of the time, not 29%, and it needs 24%. Checking stays fine.'],
  },
];

export const READ_CASES: readonly ReadCase[] = [...STATIONS, ...NITS, ...MANIACS, ...OTHERS, ...ERRORS, ...CROWDS];
