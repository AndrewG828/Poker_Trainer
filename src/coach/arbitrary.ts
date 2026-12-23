/** Legal decisions with arbitrary numbers in them, for property tests. */
import * as fc from 'fast-check';
import type { BotStyle, DecisionFacts, OptionFacts, RangeClass, ReadOption, SpotKind, Tier, VillainFacts } from '@/brain/types';
import { classFromName, newDeck } from '@/poker/cards';
import type { Position, Street } from '@/poker/types';
import { clamp01, withSoundCalls } from './facts';
import { option } from './testing';
import type { Level } from './types';

const BB = 100;

const STEPS = 2 ** 20;
/** Evenly spread numbers. `fc.double` picks one of all the numbers a computer can write, and nearly all of those below 1 are next to nothing. */
export const between = (min: number, max: number): fc.Arbitrary<number> => fc.integer({ min: 0, max: STEPS }).map((step) => min + (step / STEPS) * (max - min));

const share = between(0, 1);
/** Zero is common in real strategies and the place where texts go wrong. */
const frequency = fc.oneof({ weight: 1, arbitrary: fc.constant(0) }, { weight: 2, arbitrary: share });
const several = <T>(arbitrary: fc.Arbitrary<T>, length: number): fc.Arbitrary<T[]> =>
  fc.array(arbitrary, { minLength: length, maxLength: length });

const CLASSES: readonly RangeClass[] = [
  'straight-flush',
  'full-house',
  'flush',
  'straight',
  'set',
  'two-pair',
  'overpair',
  'top-pair',
  'middle-pair',
  'weak-pair',
  'flush-draw',
  'straight-draw',
  'ace-high',
  'nothing',
];

const everyHand = Array<number>(169).fill(1);
const bigHands = Array<number>(169).fill(0);
for (const name of ['AA', 'KK', 'QQ', 'AKs', 'AKo', 'AQs', 'AJo', 'KQo']) bigHands[classFromName(name)] = 1;

const OPPONENTS: readonly { readonly name: string; readonly position: Position }[] = [
  { name: 'Kit', position: 'SB' },
  { name: 'Mara', position: 'BB' },
  { name: 'Theo', position: 'UTG' },
  { name: 'Ada', position: 'HJ' },
  { name: 'Nils', position: 'CO' },
];

const anyClasses: fc.Arbitrary<VillainFacts['classes']> = fc
  .record({
    keys: fc.subarray([...CLASSES], { minLength: 1 }),
    weights: several(between(0.01, 1), CLASSES.length),
    beaten: several(fc.oneof(fc.constant(0), fc.constant(1), share), CLASSES.length),
  })
  .map(({ keys, weights, beaten }) => {
    const total = keys.reduce((sum, _, i) => sum + weights[i], 0);
    return keys.map((key, i) => ({ key, share: weights[i] / total, beaten: beaten[i] }));
  });

const spotOf = (street: Street, isFacing: boolean, isMultiway: boolean, pick: number): SpotKind => {
  if (street > 0) return (isFacing ? ['vs-bet', 'vs-raise'] : ['first-to-act', 'checked-to'])[pick % 2] as SpotKind;
  if (!isFacing) return 'vs-limp';
  const spots: readonly SpotKind[] = ['open', 'vs-limp', 'vs-open', 'vs-3bet', 'vs-4bet', ...(isMultiway ? (['squeeze'] as const) : [])];
  return spots[pick % spots.length];
};

export const anyDecision: fc.Arbitrary<DecisionFacts> = fc
  .record({
    street: fc.constantFrom<Street>(0, 1, 2, 3),
    cards: fc.shuffledSubarray(newDeck(), { minLength: 7, maxLength: 7 }),
    opponents: fc.constantFrom(1, 1, 1, 2, 3, 5),
    behind: fc.nat(5),
    pot: fc.integer({ min: 150, max: 40_000 }),
    price: fc.oneof(fc.constant(0), between(0.02, 0.5)),
    inFront: fc.constantFrom(0, 0, 250),
    stack: fc.integer({ min: 100, max: 60_000 }),
    covered: share,
    isRaiserAlone: fc.boolean(),
    sizes: fc.uniqueArray(fc.integer({ min: 20, max: 250 }), { maxLength: 3 }),
    isLastAllIn: fc.boolean(),
    canFoldForFree: fc.boolean(),
    frequencies: several(frequency, 6),
    values: several(share, 6),
    noises: several(between(0, 0.2), 6),
    folds: several(share, 6),
    chances: several(share, 24),
    outs: fc.nat(21),
    classes: several(anyClasses, 5),
    position: fc.constantFrom<Position>('BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'),
    range: fc.constantFrom(everyHand, bigHands),
    inPosition: fc.boolean(),
    initiative: fc.boolean(),
    tier: fc.constantFrom<Tier>('solver', 'solver', 'multiway', 'estimate'),
    pick: fc.nat(100),
    chosen: fc.integer({ min: -1, max: 5 }),
  })
  .filter(({ frequencies }) => frequencies.slice(0, 2).some((f) => f > 0))
  .map((r) => {
    const { street, pot, inFront, chances, folds, values } = r;
    const toCall = r.price === 0 ? 0 : Math.max(1, Math.round(r.price * pot));
    const stack = Math.max(r.stack, toCall);
    const isFacing = toCall > 0;
    const spot = spotOf(street, isFacing, r.opponents > 1, r.pick);
    const raiseKind = isFacing || street === 0 ? ('raise' as const) : ('bet' as const);
    const called = inFront + toCall;
    const bets = [...r.sizes]
      .sort((a, b) => a - b)
      .map((size, i, all) => {
        const to = called + Math.round((size / 100) * (pot + toCall));
        const fold = folds[i];
        return option(raiseKind, {
          to,
          ev: values[i + 2] * 1.5 * pot - 0.5 * to,
          allIn: r.isLastAllIn && i === all.length - 1,
          response: { fold, raise: (1 - fold) * chances[i], equityWhenCalled: chances[3 + i], equityWhenFolded: chances[6 + i] },
        });
      });
    const quiet: OptionFacts[] = isFacing
      ? [option('fold', { to: inFront }), option('call', { to: called, ev: values[0] * (pot + toCall) - toCall })]
      : [...(r.canFoldForFree ? [option('fold', { to: inFront })] : []), option('check', { to: inFront, ev: values[1] * pot })];
    const plain = [...quiet, ...bets];
    // A fold that is not necessary is only there because the player did it. No solution ever takes it.
    const isSensible = plain.map((o) => o.action.kind !== 'fold' || isFacing);
    const weights = plain.map((_, i) => (isSensible[i] ? r.frequencies[i] : 0));
    const total = weights.reduce((a, b) => a + b, 0);
    const first = isSensible.indexOf(true);
    const options = plain.map((o, i) => ({
      ...o,
      freq: total > 0 ? weights[i] / total : i === first ? 1 : 0,
      rangeFreq: total > 0 ? weights[plain.length - 1 - i] / total : 0,
      noise: r.noises[i] * BB,
    }));
    const board = street === 0 ? [] : r.cards.slice(2, 4 + street);
    const villains = OPPONENTS.slice(0, r.opponents).map(({ name, position }, i): VillainFacts => {
      const classes = street === 0 ? [] : r.classes[i];
      return {
        seat: i + 1,
        name,
        position,
        grid: r.range,
        combos: Math.round(chances[9] * 400) + 1,
        width: chances[10],
        // Before the flop the win chance often leaves out everybody but the raiser.
        beaten: street > 0 ? classes.reduce((sum, c) => sum + c.share * c.beaten, 0) : chances[i === 0 && r.isRaiserAlone ? 13 : 11],
        classes,
      };
    });
    // Win chance, price and value of a call have to belong together, as in real decisions.
    return withSoundCalls({
      index: 0,
      event: 5,
      street,
      board,
      hole: [r.cards[0], r.cards[1]],
      position: r.position,
      spot,
      bb: BB,
      pot,
      toCall,
      stack,
      // A shorter opponent can still have anything from nothing to the hero's stack behind.
      effective: toCall + Math.round((stack - toCall) * r.covered),
      invested: inFront,
      spr: street === 0 ? 0 : 0.2 + 25 * chances[12],
      opponents: r.opponents,
      behind: Math.min(r.behind, r.opponents),
      inPosition: r.inPosition,
      initiative: r.initiative,
      betFaced: isFacing ? toCall / (pot - toCall) : 0,
      bettor: isFacing && spot !== 'open' ? 1 : -1,
      tier: r.tier,
      options,
      chosen: Math.min(r.chosen, options.length - 1),
      equity: chances[13],
      rangeEquity: chances[14],
      nuts: { hero: chances[15], villain: chances[16] },
      rank: chances[17],
      next: street === 1 || street === 2 ? { outs: r.outs, hit: r.outs / (50 - board.length), danger: chances[18], volatility: chances[19] } : null,
      blockers: { value: chances[20] / 2, bluffs: chances[21] / 2 },
      rangeGrid: everyHand,
      strategyGrid: options.map((o) => Array<number>(169).fill(o.freq)),
      villains,
      offPolicy: false,
    });
  });

export const anyLevel = fc.constantFrom<Level>('beginner', 'standard', 'expert');

/* ------------------------------------------------------------------ */
/* Against players with a style of their own                           */
/* ------------------------------------------------------------------ */

const STYLES: readonly BotStyle[] = ['tag', 'lag', 'nit', 'station', 'maniac'];

/** Close to the balanced number, as far off as habits go in any direction, or anywhere. */
const moved: fc.Arbitrary<(balanced: number) => number> = fc.oneof(
  ...[0.08, 0.25].map((most) => ({ weight: 3, arbitrary: between(-most, most).map((by) => (balanced: number) => clamp01(balanced + by)) })),
  { weight: 1, arbitrary: share.map((x) => () => x) },
);
/** The same for what an option is worth, in pots. */
const shifted: fc.Arbitrary<(balanced: number) => number> = fc.oneof(
  between(-0.1, 0.1).map((by) => (balanced: number) => balanced + by),
  between(-0.8, 1.8).map((x) => () => x),
);

/** Decisions in which at least one opponent plays their own way, with any numbers about that. */
export const anyReadDecision: fc.Arbitrary<DecisionFacts> = fc
  .record({
    facts: anyDecision,
    first: fc.nat(4),
    styles: several(fc.constantFrom<BotStyle>('gto', 'gto', ...STYLES), 5),
    style: fc.constantFrom(...STYLES),
    equity: moved,
    worth: several(shifted, 6),
    folds: several(moved, 6),
    called: several(moved, 6),
    raises: several(share, 6),
    knowsAnswers: fc.constantFrom(true, true, true, false),
    noises: several(fc.oneof(fc.constant(0), between(0, 0.2), between(0, 3)), 6),
    isSure: fc.boolean(),
    frequencies: several(frequency, 6),
  })
  .map((r) => {
    const { facts } = r;
    const players = facts.villains
      .map(({ seat }, i) => ({ seat, style: i === r.first % facts.villains.length ? r.style : r.styles[i] }))
      .filter(({ style }) => style !== 'gto');
    const answers = facts.options.map((o, i): ReadOption => {
      if (o.action.kind === 'fold') return { freq: 0, ev: 0, noise: 0, response: null };
      const fold = r.folds[i](o.response?.fold ?? 0);
      const response = r.knowsAnswers && o.response ? { ...o.response, fold, raise: (1 - fold) * r.raises[i], equityWhenCalled: r.called[i](o.response.equityWhenCalled) } : null;
      return { freq: 0, ev: r.worth[i](o.ev / facts.pot) * facts.pot, noise: r.noises[i] * BB, response };
    });
    // The best answer never gives up for nothing.
    const isSensible = facts.options.map((o) => o.action.kind !== 'fold' || facts.toCall > 0);
    const top = Math.max(...answers.filter((_, i) => isSensible[i]).map((o) => o.ev));
    const weights = answers.map((o, i) => (!isSensible[i] ? 0 : r.isSure ? (o.ev === top ? 1 : 0) : r.frequencies[i]));
    const total = weights.reduce((a, b) => a + b, 0);
    const first = isSensible.indexOf(true);
    const options = answers.map((o, i) => ({ ...o, freq: total > 0 ? weights[i] / total : i === first ? 1 : 0 }));
    return { ...facts, offPolicy: true, reads: { players, equity: r.equity(facts.equity), options } };
  });
