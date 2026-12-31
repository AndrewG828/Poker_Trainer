import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { anyDecision, anyLevel, anyReadDecision } from '@/coach/arbitrary';
import { FIXTURES } from '@/coach/fixtures';
import { reviewDecision } from '@/coach/review';
import { decision, option } from '@/coach/testing';
import type { Level, ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { GRADE_ORDER } from '@/ui/charts';
import { gapTexts, movesOf, spokenMoves, tellsCost } from './moves';
import { byWorth, playsOf } from './plays';
import { goodRead, missed } from './testing';

const BB: AmountUnits = { units: 'bb', bb: 100 };
const MONEY: AmountUnits = { units: 'money', bb: 100 };

const rowsOf = (reviewed: ReviewedDecision, level: Level, units = BB): readonly string[] => {
  const moves = movesOf(reviewed, level, units);
  const gaps = gapTexts(moves, level, units);
  return moves.map(({ label, name, mine }, i) => [`${label}: ${name}`, mine && label !== 'You' && '(You)', gaps[i]].filter(Boolean).join(' '));
};
const rows = (facts: DecisionFacts, level: Level = 'standard', units = BB) => rowsOf(reviewDecision(facts, level), level, units);
const names = (facts: DecisionFacts) => movesOf(reviewDecision(facts, 'standard'), 'standard', BB).map(({ name }) => name);

/** A river that is checked to the hero, with a check, bets of these sizes and what each is worth. */
const river = (chosen: number, check: number, ...bets: readonly (readonly [to: number, ev: number])[]) => {
  const top = Math.max(check, ...bets.map(([, ev]) => ev));
  const freq = (ev: number): number => (ev === top ? 1 : 0);
  return decision({ street: 3, pot: 1200, chosen, options: [option('check', { ev: check, freq: freq(check) }), ...bets.map(([to, ev]) => option('bet', { to, ev, freq: freq(ev) }))] });
};
/** A bet to call, with a raise. */
const facing = (chosen: number, fold: number, call: number, raise: number, change: Partial<DecisionFacts> = {}) => {
  const top = Math.max(fold, call, raise);
  const freq = (ev: number): number => (ev === top ? 1 : 0);
  return decision({ street: 3, pot: 1200, toCall: 600, chosen, options: [option('fold', { ev: fold, freq: freq(fold) }), option('call', { to: 600, ev: call, freq: freq(call) }), option('raise', { to: 2400, ev: raise, freq: freq(raise) })], ...change });
};

describe('movesOf', () => {
  it('names the best move and the second best, and marks the one that the player made', () => {
    expect(rows(facing(1, 0, 300, 220))).toEqual(['Best move: Call (You)', 'Second best: Raise to 24 −0.8 bb']);
    expect(rows(facing(2, 0, 300, 220))).toEqual(['Best move: Call', 'Second best: Raise to 24 (You) −0.8 bb']);
  });

  it('adds what the player did where that was neither', () => {
    expect(rows(facing(0, 0, 300, 220))).toEqual(['Best move: Call', 'Second best: Raise to 24 −0.8 bb', 'You: Fold −3 bb']);
  });

  it('says it in words to beginners, and in the units of the player to the others', () => {
    expect(rows(facing(0, 0, 300, 220), 'beginner')).toEqual(['Best move: Call', 'Second best: Raise to 24 almost as good', 'You: Fold much worse']);
    expect(rows(facing(0, 0, 300, 220), 'expert', MONEY)).toEqual(['Best move: Call', 'Second best: Raise to $24 −$0.80', 'You: Fold −$3.00']);
  });

  it('has nobody in it while nothing is decided', () => {
    expect(rows(facing(-1, 0, 300, 220))).toEqual(['Best move: Call', 'Second best: Raise to 24 −0.8 bb']);
  });

  it('takes sizes that are worth the same for one move', () => {
    expect(names(river(0, 100, [800, 500], [1200, 500]))).toEqual(['Bet 8 or 12', 'Check']);
    expect(names(river(0, 100, [800, 500], [1200, 500], [1800, 500]))).toEqual(['Bet 8 to 18', 'Check']);
    expect(names(river(0, 500, [800, 100], [1200, 100]))).toEqual(['Check', 'Bet 8 or 12']);
  });

  it('keeps a size apart that is worse, and never hides it in a range', () => {
    expect(names(river(0, 100, [800, 500], [1200, 420]))).toEqual(['Bet 8', 'Bet 12', 'Check']);
    expect(names(river(0, 100, [600, 500], [800, 500], [1200, 300], [1800, 500]))).toEqual(['Bet 6, 8 or 18', 'Bet 12', 'Check']);
  });

  it('puts neither all chips nor another action together with a size', () => {
    const allIn = river(0, 100, [800, 500]);
    expect(names({ ...allIn, options: [...allIn.options, option('bet', { to: 9700, allIn: true, ev: 500 })] })).toEqual(['Bet 8', 'All-in', 'Check']);
    expect(names(river(0, 500, [800, 500]))).toHaveLength(2);
  });

  it('lists the sizes of a raise, which already has a "to"', () => {
    const raise = (to: number) => option('raise', { to, ev: 500, freq: 1 / 3 });
    expect(names(decision({ pot: 1200, toCall: 600, chosen: 1, options: [option('fold'), option('call', { to: 600, ev: 100 }), raise(2400), raise(3000), raise(3600)] }))).toEqual(['Raise to 24, 30 or 36', 'Call']);
  });

  it('is content with one move, and makes none up where nothing was to decide', () => {
    expect(rows(decision({ options: [option('check', { freq: 1 })] }))).toEqual(['Best move: Check (You)']);
    expect(rows(decision({ options: [] }))).toEqual([]);
    expect(rows(facing(0, 0, 300, 220, { tier: 'none' }))).toEqual([]);
  });

  it('never advises to fold where checking is free, but says so to whoever did', () => {
    const free = (chosen: number) => decision({ toCall: 0, chosen, options: [option('fold'), option('check', { ev: 200, freq: 1 })] });
    expect(rows(free(1))).toEqual(['Best move: Check (You)']);
    expect(rows(free(0))).toEqual(['Best move: Check', 'You: Fold −2 bb']);
  });

  it('claims no difference that the numbers do not show', () => {
    const close = (chosen: number) => decision({ street: 1, pot: 3500, toCall: 1500, chosen, options: [option('fold', { freq: 0.6 }), option('call', { to: 1500, ev: -90, freq: 0.4, noise: 100 })] });
    expect(rows(close(1))).toEqual(['Best move: Fold', 'Second best: Call (You) same']);
    expect(rows(close(1), 'beginner')).toEqual(['Best move: Fold', 'Second best: Call (You) just as good']);
  });

  it('says what a rough estimate can say at least', () => {
    const { facts } = FIXTURES.find(({ id }) => id === 'hero-call')!;
    expect(rows(facts)).toEqual(['Best move: Fold', expect.stringMatching(/^Second best: Call \(You\) at least −0\.\d bb$/)]);
  });

  it('goes by these very players after a good read, and by balanced play otherwise', () => {
    expect(rowsOf(goodRead(), 'standard')).toEqual(['Best move: Bet 9 (You)', 'Second best: Bet 4 −1.9 bb']);
    expect(rowsOf(missed(), 'standard')).toEqual(['Best move: Bet 4 (You)', 'Second best: Check −0.6 bb']);
  });

  it('is silent after a good read whose numbers are gone', () => {
    const { facts: { reads, ...facts }, ...rest } = goodRead();
    expect(reads).toBeDefined();
    expect(rowsOf({ ...rest, facts }, 'standard')).toEqual([]);
  });
});

describe('tellsCost', () => {
  const tells = (facts: DecisionFacts, level: Level) => tellsCost(movesOf(reviewDecision(facts, level), level, BB), level);

  it('is true where the row of the player has the number', () => {
    expect(tells(facing(0, 0, 300, 220), 'standard')).toBe(true);
    expect(tells(facing(0, 0, 300, 220), 'beginner')).toBe(false);
    expect(tells(facing(1, 0, 300, 220), 'standard')).toBe(false);
  });
});

describe('spokenMoves', () => {
  const spoken = (facts: DecisionFacts, level: Level = 'standard', units = BB) => spokenMoves(movesOf(reviewDecision(facts, level), level, units), level, units);

  it('makes sentences of the rows', () => {
    expect(spoken(facing(-1, 0, 300, 220))).toBe('Best move: call. Second best: raise to 24, 0.8 big blinds behind.');
    expect(spoken(facing(1, 0, 300, 200))).toBe('Best move: call, your play. Second best: raise to 24, 1 big blind behind.');
    expect(spoken(facing(0, 0, 300, 220), 'beginner')).toBe('Best move: call. Second best: raise to 24, almost as good. You: fold, much worse.');
    expect(spoken(facing(-1, 0, 300, 220), 'standard', MONEY)).toBe('Best move: call. Second best: raise to $24, $0.80 behind.');
  });
});

describe('the moves of any decision', () => {
  const anyFacts = fc.oneof(anyDecision, anyReadDecision, fc.constantFrom(...FIXTURES.map(({ facts }) => facts)));
  const always = (check: (reviewed: ReviewedDecision, level: Level, units: AmountUnits) => void) =>
    fc.assert(
      fc.property(anyFacts, anyLevel, fc.constantFrom('bb' as const, 'money' as const), (facts, level, units) => check(reviewDecision(facts, level), level, { units, bb: facts.bb })),
      { numRuns: 400 },
    );

  it('start with the best play of the coach, unless a good read did better', async () => {
    await always((reviewed, level, units) => {
      const { facts, verdict } = reviewed;
      const moves = movesOf(reviewed, level, units);
      if (verdict.read || facts.tier === 'none') return;
      expect(moves[0].label).toBe('Best move');
      expect(moves[0].plays.map(({ index }) => index)).toContain(verdict.best);
    });
  });

  it('show no play twice, and what the player did exactly once', async () => {
    await always((reviewed, level, units) => {
      const moves = movesOf(reviewed, level, units);
      const shown = moves.flatMap(({ plays }) => plays.map(({ index }) => index));
      expect(new Set(shown).size).toBe(shown.length);
      expect(new Set(moves.map(({ name }) => name)).size).toBe(moves.length);
      expect(moves.filter(({ mine }) => mine)).toHaveLength(moves.length > 0 && reviewed.facts.chosen in reviewed.facts.options ? 1 : 0);
    });
  });

  it('follow each other as in the table of all plays', async () => {
    await always((reviewed, level, units) => {
      if (reviewed.verdict.read) return;
      const order = byWorth(playsOf(reviewed, units)).map(({ index }) => index);
      const places = movesOf(reviewed, level, units).map(({ plays }) => Math.min(...plays.map(({ index }) => order.indexOf(index))));
      expect(places).toEqual([...places].sort((a, b) => a - b));
    });
  });

  it('never get better from one to the next, neither in words nor in numbers', async () => {
    await always((reviewed, level, units) => {
      const gaps = movesOf(reviewed, level, units).map(({ gap }) => gap);
      expect(gaps[0] ?? null).toBeNull();
      const [next, mine] = gaps.slice(1);
      if (next) expect(next.cost).toBeGreaterThanOrEqual(0);
      if (!next || !mine) return;
      expect(next.cost).toBeLessThanOrEqual(mine.cost);
      expect(GRADE_ORDER.indexOf(next.grade)).toBeLessThanOrEqual(GRADE_ORDER.indexOf(mine.grade));
    });
  });

  it('judge what the player did as the grade does', async () => {
    await always((reviewed, level, units) => {
      const { free, grade } = reviewed.verdict;
      const own = movesOf(reviewed, level, units).find(({ mine }) => mine);
      if (!own) return;
      if (!own.gap) expect(free).toBe(true);
      else if (free) expect(['best', 'good']).toContain(own.gap.grade);
      else expect(own.gap.grade).toBe(grade);
    });
  });
});
