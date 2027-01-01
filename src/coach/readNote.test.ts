/** What is said about the players who are really there: the right play, for a true reason, in words that fit. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, OptionFacts } from '@/brain/types';
import { anyLevel, anyReadDecision } from './arbitrary';
import { played } from './facts';
import { gapTolerance, isBeyondNoise, verdict } from './grade';
import { faults } from './language';
import { against, READ_CASES } from './readCases';
import { asTheyPlay } from './reads';
import { reviewDecision } from './review';
import { change, facing } from './testCases';
import { decision, option, villain } from './testing';
import type { Level, ReadNote, ReviewedDecision } from './types';
import { percent, type Units } from './words';

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];
const UNITS: readonly Units[] = ['bb', 'money'];

const asHint = (facts: DecisionFacts): DecisionFacts => ({ ...facts, chosen: -1 });
const noteOn = (facts: DecisionFacts): ReadNote | null | undefined => reviewDecision(facts, 'standard').reads;
const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

/** A half-pot bet on the river with a hand that has `had` in balanced play. */
const river = (had: number, did: 'fold' | 'quiet'): DecisionFacts => facing({ street: 3, pot: 1800, toCall: 600, had, did });

/* ------------------------------------------------------------------ */

describe('the words', () => {
  it.each(READ_CASES)('$situation', ({ facts, praise, note }) => {
    const { verdict: v, text, reads } = reviewDecision(facts, 'standard');
    expect(reads && [plain(reads.headline), plain(reads.body)]).toEqual(note);
    expect(v.read ?? false).toBe(praise !== undefined);
    if (praise) expect([plain(text.headline), plain(text.body)]).toEqual(praise);
  });

  it('say how a play that looks worse in balanced play stands here, and never that it is fine', () => {
    const call = decision({
      street: 2,
      pot: 2180,
      toCall: 650,
      equity: 0.2,
      villains: [villain({ seat: 1 })],
      options: [option('fold', { freq: 1 }), option('call', { to: 650, ev: -150, noise: 100 })],
      chosen: 1,
    });
    const noteAt = (quiet: number, noise = 150): readonly string[] => {
      const reads = noteOn(against('station', call, { had: 0.2, quiet, noise }));
      return [plain(reads!.headline), plain(reads!.body)];
    };
    expect(noteAt(0.33)).toEqual(['Better here', expect.stringMatching(/looks better than folding here\.$/)]);
    expect(noteAt(0.26)).toEqual(['Looks better here', expect.not.stringMatching(/fine|right|mistake/)]);
    expect(noteAt(0.23)).toEqual(['No clear mistake here either', expect.not.stringMatching(/fine|right|better/)]);
    expect(noteAt(0.1, 250)).toEqual(['Looks worse here', expect.stringMatching(/The numbers are too rough to put folding ahead of calling\.$/)]);
  });

  const faultsIn = ({ text, reads }: ReviewedDecision, level: Level): readonly string[] => [...faults(text, level), ...(reads ? faults({ ...reads, points: [] }, level) : [])];

  it('keep the rules of the language at every level, in both units, before and after the decision', () => {
    for (const { facts } of READ_CASES) {
      for (const level of LEVELS) {
        for (const units of UNITS) {
          for (const d of [facts, asHint(facts)]) expect(faultsIn(reviewDecision(d, level, units), level)).toEqual([]);
        }
      }
    }
  });

  it('keep them for arbitrary numbers', async () => {
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, fc.constantFrom(...UNITS), (facts, level, units) => {
        expect(faultsIn(reviewDecision(facts, level, units), level)).toEqual([]);
      }),
      { numRuns: 3000 },
    );
  });

  it('are the same in money, except for the amounts', () => {
    const AMOUNT = /\$[\d,]+(?:\.\d\d)?|[\d,]+(?:\.\d)?\u00a0bb/g;
    for (const { facts } of READ_CASES) {
      const [inBb, inMoney] = UNITS.map((units) => reviewDecision(facts, 'standard', units).reads?.body ?? '');
      expect(inMoney.replace(AMOUNT, '#')).toBe(inBb.replace(AMOUNT, '#'));
      expect(inMoney).not.toMatch(/\bbb\b/);
    }
  });

  it('speak of what is still open in the present', () => {
    for (const { facts } of READ_CASES) {
      expect(noteOn(asHint(facts))?.body ?? '').not.toMatch(/\byou had\b|\bneeded\b|\bthis (?:bet|raise|re-raise|all-in)\b/i);
    }
  });

  it('name two players, and speak of "these players" from three on', () => {
    const crowd = (count: number): DecisionFacts => {
      const villains = Array.from({ length: count }, (_, i) => villain({ seat: i + 1 }));
      return against(Array<'nit'>(count).fill('nit'), change(river(0.35, 'quiet'), { opponents: count, villains }), { had: 0.11 });
    };
    expect([1, 2, 3].map((count) => noteOn(crowd(count))?.who)).toEqual(['Gus', 'Gus and Ulla', 'these players']);
    // The one who bet is still the one to beware of.
    expect(noteOn(crowd(3))?.body).toMatch(/^Gus (?:only bets with strong hands|waits for a strong hand before they bet): you had 11% here/);
  });
});

/* ------------------------------------------------------------------ */

describe('what is worth a word', () => {
  /** What the note compares with: the hero's play, or in a hint the one balanced play recommends. */
  const compared = (facts: DecisionFacts, level: Level): number => (facts.chosen < 0 ? verdict(facts, level).best : facts.chosen);

  it('is the play that earns the most, and only where that is beyond doubt', async () => {
    let advised = 0;
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, level) => {
        const { reads } = reviewDecision(facts, level);
        const real = asTheyPlay(facts);
        if (!reads || !real) return;
        const mine = compared(facts, level);
        expect(reads.gainBb > 0).toBe(reads.best !== mine);
        if (reads.gainBb === 0) return;
        advised += 1;
        const [best, me] = [real.options[reads.best], real.options[mine]];
        const gain = (best.ev - me.ev) / facts.bb;
        expect(reads.gainBb).toBeCloseTo(gain, 9);
        expect(gain).toBeGreaterThanOrEqual(0.1);
        expect(gain).toBeGreaterThan(gapTolerance(real, best, me));
        expect(isBeyondNoise(best, me)).toBe(true);
        // As good as the very best: that one may only be ahead by a sliver, and riskier.
        for (const o of played(real.options)) expect(best.ev).toBeGreaterThanOrEqual(o.ev - 0.05 * Math.max(facts.bb, facts.pot));
      }),
      { numRuns: 5000 },
    );
    expect(advised).toBeGreaterThan(1000);
  });

  it('is said about every approved play that they leave far behind', async () => {
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, level) => {
        const real = asTheyPlay(facts);
        const { verdict: v, reads } = reviewDecision(facts, level);
        const mine = compared(facts, level);
        if (!real || !v.free) return;
        const top = played(real.options).reduce((best, o) => (o.ev > best.ev ? o : best));
        // Two numbers can never be so rough that a third of the pot and 2 bb more mean nothing.
        const noise = 2.33 * Math.hypot(top.noise, real.options[mine].noise);
        if (top.ev - real.options[mine].ev > Math.max(noise + 1, facts.pot / 3, 2 * facts.bb)) expect(reads?.gainBb).toBeGreaterThan(0);
      }),
      { numRuns: 3000 },
    );
  });

  it('is nothing where nobody has a style, or where a review is older than that', () => {
    const { reads, ...old } = READ_CASES[0].facts;
    expect(reads).toBeDefined();
    expect(noteOn(old)).toBeNull();
    expect(noteOn({ ...old, reads: null })).toBeNull();
  });

  it('is nothing where the play is obvious and stays it', () => {
    const facts = river(0.02, 'fold');
    expect(reviewDecision(facts, 'standard').verdict.trivial).toBe(true);
    expect(noteOn(against('nit', facts, { had: 0.01 }))).toBeNull();
    // Unless they make another play of it.
    expect(noteOn(against('maniac', facts, { had: 0.4 }))).toMatchObject({ headline: 'Call: they bet too often' });
  });

  it('is nothing after a fold that saved nothing', () => {
    const facts = change(READ_CASES[0].facts, {});
    const reads = facts.reads!;
    const free = { ...facts, options: [option('fold'), ...facts.options], chosen: 0, reads: { ...reads, options: [{ freq: 0, ev: 0, noise: 0, response: null }, ...reads.options] } };
    expect(reviewDecision(free, 'standard').text.id).toBe('FREE_FOLD');
    expect(noteOn(free)).toBeNull();
  });

  it('is nothing about an error where the numbers are too rough to say more', () => {
    const fold = against('nit', river(0.38, 'fold'), { had: 0.34, noise: 95 });
    expect(reviewDecision(fold, 'standard').verdict).toMatchObject({ free: false });
    expect(noteOn(fold)).toBeNull();
    // Advice needs numbers that carry it as well.
    const call = noteOn(against('nit', river(0.32, 'quiet'), { had: 0.2, noise: 200 }));
    expect(call).toMatchObject({ gainBb: 0, headline: 'Same play, but closer' });
    expect(call?.body).toMatch(/The numbers are too rough to put folding ahead of calling\.$/);
  });

  it('gives the reason of the hint again after the play that it advised, wherever that is no error', async () => {
    let followed = 0;
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, level) => {
        const hint = reviewDecision(asHint(facts), level);
        if (!hint.reads?.gainBb) return;
        const { verdict: v, reads } = reviewDecision({ ...facts, chosen: hint.reads.best }, level);
        if (!v.free || v.read) return;
        followed += 1;
        const [verb, size] = hint.reads.headline.split(' ');
        const headline = /^(bigger|smaller)$/.test(size) ? `Right to ${verb.toLowerCase()} ${size}` : hint.reads.headline;
        expect(reads).toMatchObject({ best: hint.reads.best, gainBb: 0, headline });
      }),
      { numRuns: 3000 },
    );
    expect(followed).toBeGreaterThan(100);
  });

  it('measures a hint by what balanced play recommends', () => {
    const fold = READ_CASES.find(({ situation }) => situation === 'River, a nit bets and top pair folds')!.facts;
    expect(noteOn(fold)).toMatchObject({ best: 0, gainBb: 0 });
    expect(noteOn(asHint(fold))).toMatchObject({ best: 0, headline: 'Fold: they have it' });
    expect(noteOn(asHint(fold))?.gainBb).toBeCloseTo(2.64, 5);
  });
});

/* ------------------------------------------------------------------ */

const SHARE = String.raw`((?:under |over )?\d+%)`;
const FOLDS = new RegExp(`folds? to .*? ${SHARE} of the time, not ${SHARE}`);
const WINS = new RegExp(`you win ${SHARE} when [^,]*called, not ${SHARE}`);
const HAD = new RegExp(`you (?:had|have) ${SHARE}[^,:.]*, not ${SHARE}(?:, and need(?:ed)? ${SHARE})?`);

const MORE_FOLDS = /folds? .*often|gives? up .*easily|weak|almost anything|without a hand/;
const FEWER_FOLDS = /calls? .*much|hardly ever|gives? up .*rarely|raises? .*often|strong/;
const WEAK = /weak|almost anything|without a hand/;
const STRONG = /strong|have it/;

describe('a reason', () => {
  /** Balanced and real numbers of every option, as the text prints them. */
  const pairs = (facts: DecisionFacts, real: DecisionFacts, of: (o: OptionFacts) => number | undefined): readonly (readonly [now: number, usual: number])[] =>
    facts.options.flatMap((o, i) => {
      const [now, usual] = [of(real.options[i]), of(o)];
      return now === undefined || usual === undefined ? [] : [[now, usual] as const];
    });

  it('has both of its numbers from the same play, and the habit it names goes the same way', async () => {
    const seen = { folds: 0, wins: 0, had: 0 };
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, level) => {
        const real = asTheyPlay(facts);
        const { verdict: v, text, reads } = reviewDecision(facts, level);
        if (!real) return;
        for (const said of [v.read ? text.body : '', reads?.body ?? '']) {
          const [habit, ...figures] = said.replace(/^Balanced play .*? here, but /, '').split(': ');
          const claim = figures.length > 0 ? habit : '';
          const check = (found: RegExpExecArray | null, known: readonly (readonly [number, number])[], [more, less]: readonly [RegExp, RegExp]): boolean => {
            if (!found) return false;
            const [now, usual] = known.find(([a, b]) => percent(a) === found[1] && percent(b) === found[2]) ?? [NaN, NaN];
            expect(now, said).not.toBeNaN();
            if (claim) expect(claim, said).toMatch(now > usual ? more : less);
            return true;
          };
          if (check(FOLDS.exec(said), pairs(facts, real, (o) => o.response?.fold), [MORE_FOLDS, FEWER_FOLDS])) seen.folds += 1;
          if (check(WINS.exec(said), pairs(facts, real, (o) => o.response?.equityWhenCalled), [WEAK, STRONG])) seen.wins += 1;
          const had = HAD.exec(said);
          if (check(had, [[real.equity, facts.equity]], [WEAK, STRONG])) seen.had += 1;
          if (had?.[3]) expect(had[3]).toBe(percent(facts.toCall / (facts.pot + facts.toCall)));
        }
      }),
      { numRuns: 5000 },
    );
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(100);
  });

  it('does not call a small difference a habit', () => {
    const nearly = against('nit', river(0.32, 'quiet'), { had: 0.27 });
    expect(noteOn(nearly)?.body).toMatch(/^Gus bets with stronger hands than balanced play: you had 27% against them, not 32%/);
    const plainly = against('nit', river(0.32, 'quiet'), { had: 0.2 });
    expect(noteOn(plainly)?.body).toMatch(/^Gus (?:only bets with strong hands|waits for a strong hand before they bet): you had 20% against them, not 32%/);
  });

  it('does not explain a play by a style that would do the opposite', () => {
    // A maniac who has it this time, and a nit who bets with nothing.
    expect(noteOn(against('maniac', river(0.35, 'quiet'), { had: 0.15 }))?.body).toMatch(/^Jules bets with stronger hands than balanced play: /);
    expect(noteOn(against('nit', river(0.2, 'fold'), { had: 0.4 }))?.body).toMatch(/^Gus bets with weaker hands than balanced play: /);
    expect(noteOn(against('nit', river(0.2, 'fold'), { had: 0.4 }))?.headline).toBe('Worth a call');
  });
});
