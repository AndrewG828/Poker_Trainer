import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, OptionFacts, RangeClass } from '@/brain/types';
import { mixPercents } from '@/poker/percents';
import type { ActionKind } from '@/poker/types';
import { anyDecision, anyLevel, anyReadDecision } from './arbitrary';
import { chanceSpan } from './doubt';
import { applies, explain, numbersIn, wordings } from './explain';
import { withSoundCalls } from './facts';
import { BAD_BEAT, FIXTURES, MISSED_VALUE } from './fixtures';
import { verdict } from './grade';
import { READ_CASES } from './readCases';
import { asTheyPlay } from './reads';
import { reviewDecision } from './review';
import { readSpot } from './spot';
import { TEMPLATES } from './templates';
import { CASES } from './testCases';
import type { Explanation, Level, Verdict } from './types';

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];

describe('numbersIn', () => {
  it('reads amounts and percentages, not names', () => {
    expect(numbersIn('You needed 25%, and 2.5 bb went into 1,204 bb.')).toEqual([25, 2.5, 1204]);
    expect(numbersIn('A5s and K8 are 3-bet hands, 76s is not. T9 has 4.')).toEqual([4]);
    expect(numbersIn('An 80%-pot bet gets under 1% folds.')).toEqual([80, 1]);
  });
});

/* ------------------------------------------------------------------ */
/* Everything that can be worked out from the facts, from scratch       */
/* ------------------------------------------------------------------ */

const DRAWS: readonly RangeClass[] = ['flush-draw', 'straight-draw'];
const ONE_PAIR: readonly RangeClass[] = ['overpair', 'top-pair', 'middle-pair', 'weak-pair'];
const EMPTY: readonly RangeClass[] = ['ace-high', 'nothing'];

const sum = (values: readonly number[]): number => values.reduce((total, x) => total + x, 0);
const inScale = (x: number): number => Math.min(1, Math.max(0, x));

/** Every share of a mix and of each kind of play in it, in the whole percents of the bar. */
function shownShares(kinds: readonly (readonly OptionFacts[])[], shareOf: (o: OptionFacts) => number): readonly number[] {
  const mix = [...kinds].reverse().flatMap((group) => [...group].sort((a, b) => b.action.to - a.action.to));
  const percents = mixPercents(mix.map(shareOf));
  const shown = kinds.map((group) => group.map((o) => percents[mix.indexOf(o)] / 100));
  const exact = kinds.map((group) => group.map(shareOf));
  const uncertain = [...exact.flat(), ...exact.map(sum)].filter((share) => share < 0.01 || share > 0.99);
  return [...shown.flat(), ...shown.map(sum), ...uncertain];
}

interface Figures {
  /** 0..1 */
  readonly shares: readonly number[];
  /** Bets and stacks in pots. A text rounds them to a twentieth, or to a tenth from two pots on. */
  readonly sizes: readonly number[];
  /** Cents. */
  readonly amounts: readonly number[];
  readonly counts: readonly number[];
}

function figures(raw: DecisionFacts, { loss }: Verdict): Figures {
  const facts = withSoundCalls(raw);
  const { options, pot, toCall, villains, next, nuts, blockers, street } = facts;
  const kind = (k: ActionKind): OptionFacts | undefined => options.find((o) => o.action.kind === k);
  const call = kind('call');
  const inFront = call ? call.action.to - toCall : (kind('check') ?? kind('fold'))!.action.to;
  const quiet = Math.max(0, ...options.filter((o) => !['bet', 'raise'].includes(o.action.kind)).map((o) => o.ev));
  const price = toCall / (pot + toCall);
  const likes = call ? inScale((call.ev + toCall) / (pot + toCall)) : facts.equity;
  const left = Math.max(0, facts.effective - toCall);
  const missing = next && next.hit > 0 ? ((1 - next.hit) / next.hit) * toCall - pot : 0;

  /** Folds that make a bet worth as much as no bet, if it is worth `called` whenever somebody stays. */
  const breakEven = (called: number): number => (called >= quiet ? 0 : called >= pot ? 1 : inScale((quiet - called) / (pot - called)));

  const kinds = [['fold'], ['check', 'call'], ['bet', 'raise']].map((names) => options.filter((o) => names.includes(o.action.kind)));
  const shares = [
    ...[facts.equity, facts.rangeEquity, price, likes, quiet / pot],
    ...(chanceSpan(facts) ?? []),
    // The best hand of a range is in its top 1%, not in its top 0%.
    ...[facts.rank, 1 - facts.rank].map((x) => Math.max(0.01, x)),
    ...[nuts.hero, nuts.villain, blockers.value, blockers.bluffs, next?.hit ?? 0, next?.danger ?? 0, next?.volatility ?? 0],
    // A flush draw on the next card; the price of a whole stack; what one player and what several have to defend.
    ...[9 / (50 - facts.board.length), facts.effective / (pot + 2 * facts.effective - toCall)],
    ...[1 / (1 + facts.betFaced), facts.betFaced / (1 + facts.betFaced)],
    1 - (facts.betFaced / (1 + facts.betFaced)) ** (1 / (facts.behind + 1)),
    ...shownShares(kinds, (o) => o.freq),
    ...shownShares(kinds, (o) => o.rangeFreq),
    1 - sum(kinds[0].map((o) => o.rangeFreq)),
    ...options.flatMap(({ action, ev, response }) => {
      if (!response) return [];
      const added = action.to - inFront;
      const size = added / pot;
      const { fold, raise, equityWhenCalled, equityWhenFolded } = response;
      return [
        ...[fold, 1 - fold, raise, equityWhenCalled, 1 - equityWhenFolded, size / (1 + size), size / (1 + 2 * size)],
        breakEven(equityWhenCalled * (pot + 2 * added - toCall) - added),
        ...(fold < 1 ? [breakEven((ev - fold * pot) / (1 - fold))] : []),
      ];
    }),
    ...villains.flatMap(({ width, classes, position }) => {
      const part = (keys: readonly RangeClass[]): number => sum(classes.filter((c) => keys.includes(c.key)).map((c) => c.share));
      // What a raise before the flop cost, blind not counted, against everything in the middle.
      const posted = position === 'BB' ? facts.bb : position === 'SB' ? facts.bb / 2 : 0;
      const bluff = inScale((inFront + toCall - posted) / pot);
      return [
        ...(street === 0 ? [bluff, 1 - bluff] : []),
        ...[width, part(ONE_PAIR), part(DRAWS), part(EMPTY), 1 - part([...ONE_PAIR, ...DRAWS, ...EMPTY])],
        ...classes.filter((c) => c.key === 'top-pair').map((c) => c.beaten),
      ];
    }),
  ];

  const sizes = [facts.betFaced, left / (pot + toCall), ...options.map((o) => (o.action.to - inFront) / pot)];

  const values = options.map((o) => o.ev);
  const amounts = [
    ...[loss, pot, toCall, facts.effective, left, missing, ...options.map((o) => o.action.to)],
    ...values.flatMap((a) => values.map((b) => a - b)),
    ...values.map((ev) => -ev),
    ...[quiet, ...options.map((o) => o.action.to - inFront)],
    likes * (pot + toCall) - toCall,
    ...options.flatMap(({ response }) => (response ? [response.fold * (1 - response.equityWhenFolded) * pot] : [])),
  ];

  const combos = villains.flatMap((v) => [v.combos * facts.equity, v.combos * (1 - facts.equity)]);
  const counts = [facts.opponents + 1, next?.outs ?? 0, facts.spr, ...sizes, ...(street === 0 && toCall > 0 ? [left / toCall] : []), ...combos];
  return { shares, sizes, amounts, counts };
}

interface Quantity {
  readonly value: number;
  readonly unit: string;
  readonly digits: number;
  /** "under 1%", "over 99%" */
  readonly bound: string;
}

/** Numbers of a text with their units, read apart from `numbersIn`. */
const quantities = (text: string): readonly Quantity[] =>
  [...text.replace(/\d(?= to \d+%)/g, '$&%').matchAll(/(under |over )?(?<![\w.])([\d,]*\d(?:\.\d+)?)(%|\u00a0bb)?(?![\w]|-bet)/gi)].map(([, bound = '', number, unit = '']) => ({
    value: Number(number.replaceAll(',', '')),
    unit: unit.trim(),
    digits: number.split('.')[1]?.length ?? 0,
    bound: bound.trim().toLowerCase(),
  }));

/** The numbers of a text that do not follow from the facts. */
function unexplained(text: string, facts: DecisionFacts, v: Verdict, known: Figures = figures(facts, v)): readonly string[] {
  const close = (candidates: readonly number[], value: number, step: number): boolean =>
    candidates.some((x) => Math.abs(x - value) <= step / 2 + 1e-6);
  return quantities(text)
    .filter(({ value, unit, digits, bound }) => {
      if (bound === 'under') {
        const [all, limit] = unit === '%' ? [known.shares, value / 100] : [known.amounts, value * facts.bb];
        return !all.some((x) => x > 0 && x < limit);
      }
      if (bound === 'over') return !known.shares.some((x) => x > value / 100 && x < 1);
      if (unit === '%') return !close(known.shares, value / 100, 0.01) && !(value % 5 === 0 && close(known.sizes, value / 100, 0.05));
      // The engine gives fractions of a cent. They are rounded to whole cents first, as the verdict has them.
      return unit === 'bb'
        ? !close(known.amounts.map((x) => x / facts.bb), value, 0.1 + 1 / facts.bb)
        : !close(known.counts, value, 10 ** -digits);
    })
    .map(({ value, unit }) => `${value}${unit} in "${text}"`);
}

const texts = ({ headline, body, points }: Explanation): readonly string[] => [headline, body, ...points];

const SOLVED = [...FIXTURES.map((f) => f.facts), ...MISSED_VALUE.facts.decisions, ...BAD_BEAT.facts.decisions];
const BUILT = CASES.flatMap(({ facts, without }) => [facts, without]);

describe('every number in a text follows from the facts', () => {
  it('is not satisfied by just any number', () => {
    const facts = SOLVED[0];
    const v = verdict(facts, 'standard');
    expect(unexplained('You needed 77% and lost 123.4\u00a0bb.', facts, v)).toHaveLength(2);
  });

  it('sees every number that numbersIn sees', () => {
    for (const facts of [...SOLVED, ...BUILT]) {
      for (const text of texts(explain(facts, verdict(facts, 'standard'), 'standard'))) {
        expect(quantities(text).map((q) => q.value)).toEqual(numbersIn(text));
      }
    }
  });

  it.each(LEVELS)('in the solved examples and in the cases of the tests (%s)', (level) => {
    for (const facts of [...SOLVED, ...BUILT]) {
      const v = verdict(facts, level);
      expect(texts(explain(facts, v, level)).flatMap((text) => unexplained(text, facts, v))).toEqual([]);
    }
  });

  it.each(LEVELS)('in every wording of every reason that applies there (%s)', (level) => {
    for (const facts of [...SOLVED, ...BUILT]) {
      const v = verdict(facts, level);
      const s = readSpot(facts, v, level);
      const all = TEMPLATES.filter((t) => applies(t, s)).flatMap((t) => wordings(t, s));
      expect(all.flatMap((text) => unexplained(text, facts, v))).toEqual([]);
    }
  });

  it('in decisions with arbitrary numbers', async () => {
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, level) => {
        const v = verdict(facts, level);
        expect(texts(explain(facts, v, level)).flatMap((text) => unexplained(text, facts, v))).toEqual([]);
      }),
      { numRuns: 3000 },
    );
  });
});

describe('every number next to players with a style of their own', () => {
  /** The figures of both, and what each option comes to with either. */
  function together(facts: DecisionFacts, real: DecisionFacts, v: Verdict): Figures {
    const [a, b] = [facts, real].map((d) => figures(d, v));
    return {
      shares: [...a.shares, ...b.shares],
      sizes: a.sizes,
      amounts: [...a.amounts, ...b.amounts, ...[withSoundCalls(facts), real].flatMap(({ options }) => options.map((o) => o.ev))],
      counts: a.counts,
    };
  }

  /** What is said about them compares their numbers with the balanced ones. Everything else must only know the balanced ones. */
  function strays(facts: DecisionFacts, level: Level): readonly string[] {
    const { verdict: v, text, reads } = reviewDecision(facts, level);
    const real = asTheyPlay(facts);
    const [balanced, about] = v.read ? [text.points, [text.headline, text.body]] : [texts(text), []];
    const note = reads ? [reads.headline, reads.body] : [];
    const both = real ? together(facts, real, v) : undefined;
    return [...balanced.flatMap((line) => unexplained(line, facts, v)), ...[...about, ...note].flatMap((line) => unexplained(line, facts, v, both))];
  }

  it('follows from the right facts in typical spots', () => {
    for (const { facts } of READ_CASES) {
      for (const level of LEVELS) {
        for (const chosen of [facts.chosen, -1]) expect(strays({ ...facts, chosen }, level)).toEqual([]);
      }
    }
  });

  it('follows from them whatever the numbers are', async () => {
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, level) => {
        expect(strays(facts, level)).toEqual([]);
      }),
      { numRuns: 3000 },
    );
  });
});

/* ------------------------------------------------------------------ */
/* The right number in the right place                                  */
/* ------------------------------------------------------------------ */

describe('a number means what the sentence says', () => {
  const percentOf = (x: number): number => Math.round(100 * x);

  /** For each phrase, what its number has to be. */
  const PHRASES: readonly [phrase: RegExp, of: (facts: DecisionFacts) => readonly number[]][] = [
    [/you had (?:about |only )?(\d+)%/gi, (f) => [f.equity]],
    [/you win (\d+)% by the river/gi, (f) => [f.equity]],
    [/your (\d+)% counts both cards/gi, (f) => [f.equity]],
    [/the (?:next|last) card(?: alone|, which)? helps (\d+)% of the time/gi, (f) => [f.next?.hit ?? NaN]],
    [/plays? like (\d+)%/gi, (f) => [((f.options.find((o) => o.action.kind === 'call')?.ev ?? NaN) + f.toCall) / (f.pot + f.toCall)]],
    [/price (?:asked for|asks for|is)(?: only)? (\d+)%/gi, (f) => [f.toCall / (f.pot + f.toCall)]],
    [/(?<!to )folds?(?: only| just)? (\d+)% of the time/gi, (f) => f.options.flatMap((o) => (o.response ? [o.response.fold] : []))],
    [/wins? (?:about |only )?(\d+)% (?:even )?(?:when called|against the hands that keep going)/gi, (f) => f.options.flatMap((o) => (o.response ? [o.response.equityWhenCalled] : []))],
    [/balanced play bets (\d+)%/gi, (f) => [sum(f.options.filter((o) => o.response).map((o) => o.rangeFreq))]],
    [/this board changes with (\d+)% of the next cards/gi, (f) => [f.next?.volatility ?? NaN]],
    [/(\d+)% of the time the next card lets a weaker hand get past you/gi, (f) => [f.next?.danger ?? NaN]],
    [/would put you ahead: an? (\d+)% chance/gi, (f) => [f.next?.hit ?? NaN]],
    [/range wins (\d+)%/gi, (f) => [f.rangeEquity]],
    [/The call needed (\d+)%/g, (f) => [f.toCall / (f.pot + f.toCall)]],
  ];

  it('in the solved examples and in the cases of the tests', () => {
    const seen = new Set<RegExp>();
    for (const facts of [...SOLVED, ...BUILT]) {
      for (const level of LEVELS) {
        const v = verdict(facts, level);
        const s = readSpot(facts, v, level);
        const all = [...TEMPLATES.filter((t) => applies(t, s)).flatMap((t) => wordings(t, s)), ...explain(facts, v, level).points];
        for (const [phrase, of] of PHRASES) {
          for (const text of all) {
            for (const [, digits] of text.matchAll(phrase)) {
              seen.add(phrase);
              expect(of(facts).map(percentOf), text).toContain(Number(digits));
            }
          }
        }
      }
    }
    expect(PHRASES.filter(([phrase]) => !seen.has(phrase))).toEqual([]);
  });

  it('charges the loss of the verdict and nothing else', () => {
    for (const facts of [...SOLVED, ...BUILT]) {
      const v = verdict(facts, 'standard');
      if (v.free) continue;
      const s = readSpot(facts, v, 'standard');
      for (const text of TEMPLATES.filter((t) => applies(t, s)).flatMap((t) => wordings(t, s))) {
        for (const [, digits] of text.matchAll(/(?:gives up|gave up|saves|costs|loses|better by|threw away) about (\d[\d,.]*\d|\d)/g)) {
          expect(Math.abs(Number(digits.replaceAll(',', '')) - v.lossBb), text).toBeLessThanOrEqual(0.0505 + 0.5 / facts.bb + 1e-6);
        }
      }
    }
  });
});
