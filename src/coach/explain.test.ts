import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, SpotKind } from '@/brain/types';
import { anyDecision, anyLevel } from './arbitrary';
import { applies, wordings } from './explain';
import { LIVE } from './facts';
import { BAD_BEAT, fixture, FIXTURES, MISSED_VALUE } from './fixtures';
import { GLOSSARY } from './glossary';
import { verdict } from './grade';
import { reviewDecision } from './review';
import { readSpot } from './spot';
import { TEMPLATES } from './templates';
import { decision, hole, option } from './testing';
import { CASES } from './testCases';
import type { Explanation, Level } from './types';
import { amount } from './words';

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];
const SOLVED = [...FIXTURES.map((f) => f.facts), ...MISSED_VALUE.facts.decisions, ...BAD_BEAT.facts.decisions];
const BUILT = CASES.flatMap(({ facts, without }) => [facts, without]);
const EVERYTHING = [...SOLVED, ...BUILT];

const explained = (facts: DecisionFacts, level: Level = 'standard'): Explanation => reviewDecision(facts, level).text;
const idOf = (facts: DecisionFacts): string => explained(facts).id;

describe('reasons', () => {
  it.each(CASES)('$id fires where its reason holds, and not without it', ({ id, facts, without }) => {
    expect(idOf(facts)).toBe(id);
    expect(idOf(without)).not.toBe(id);
  });

  it('has a case for every reason', () => {
    const covered = new Set(CASES.map((c) => c.id));
    const all = TEMPLATES.flatMap((t) => (t.goodId ? [t.id, t.goodId] : [t.id]));
    expect(all.filter((id) => !covered.has(id))).toEqual([]);
  });

  it('gives a reason at every level, and the same one', () => {
    for (const facts of EVERYTHING) {
      const free = LEVELS.map((level) => verdict(facts, level).free);
      if (new Set(free).size > 1) continue;
      expect(new Set(LEVELS.map((level) => explained(facts, level).id)).size).toBe(1);
    }
  });
});

/* ------------------------------------------------------------------ */
/* How the texts read                                                  */
/* ------------------------------------------------------------------ */

const words = (text: string): number => text.split(/[ \u00a0]+/).filter(Boolean).length;
const sentences = (text: string): number => text.split(/(?<=[.!?])\s+/).length;

const EXPERT_WORDS = /\b(equity|spr|mdf|ev|fold equity)\b/i;
const JARGON =
  /\b(equity|spr|mdf|ev|ranges?|solver|[345]-bet\w*|c-bet\w*|semi-bluff|bluff-catcher|implied|pot odds|block\w*|overbet|nuts|combos|realis\w+|polar\w*|merged|thin|open(?:s|ing)?|limp\w*|squeez\w*|defen[cd]\w*|dominat\w*|kickers?|a set|trips|overpair|gutshot|checked down|out of position|lojack|hijack|cutoff|under the gun)\b/i;
const BLAME = /\b(unlucky|terrible|awful|horrible|stupid|obviously|you should have|your mistake)\b/i;

/** What is wrong with the language of an explanation. */
function faults({ headline, body, points }: Pick<Explanation, 'headline' | 'body' | 'points'>, level: Level): readonly string[] {
  const all = [headline, body, ...points];
  const fault = (name: string, texts: readonly string[], isWrong: (text: string) => boolean): string[] =>
    texts.filter(isWrong).map((text) => `${name}: ${text}`);
  /** The first words behind "Good call: " or "Bluff-catcher: ", without the reason in front. */
  const start = (text: string): string => text.replace(/^(?:Good|Well|Easy) [a-z-]+: /, '').toLowerCase().split(/[ ,:]+/).slice(0, 3).join(' ');
  return [
    ...fault('more than six words', [headline], (text) => words(text) > 6),
    ...fault('more than 40 words', [body], (text) => words(text) > 40),
    ...fault('more than two sentences', [body], (text) => sentences(text) > 2),
    ...fault('more than one sentence', points, (text) => sentences(text) > 1),
    ...fault('no full stop', [body, ...points], (text) => !text.endsWith('.')),
    ...fault('no capital', all, (text) => !/^[A-Z\d]/.test(text)),
    ...fault('small letter after a full stop', all, (text) => /[.?] [a-z]/.test(text)),
    ...fault('broken', all, (text) => /undefined|NaN|Infinity|null|[ ]{2}| [.,:;]|\.\.|[^\x20-\x7e\u00a0]|!|-\d|\b0\u00a0bb/.test(text)),
    ...fault('wrong article', all, (text) => /\ba (?:[aei]|o(?!ne)|8|11%|18%)|\ban (?!8|11|18|SPR)[^aeiou]/i.test(text)),
    ...fault('said twice', all, (text) => /\b(?:about|only|just) (?:(?:under|over) \d|0%)|\b(\w+) \1\b/i.test(text)),
    ...fault('two colons in a sentence', all, (text) => text.split(/(?<=[.!?])\s+/).some((sentence) => sentence.split(':').length > 2)),
    // A price is exact ("it costs 2 bb to win 6 bb"), a result is not.
    ...fault('exact average', all, (text) => /\b(?:worth|gives? up|gave up|saves?|loses?|earns?|better by|costs|threw away) \d[\d.]*\u00a0bb(?! to win)/.test(text)),
    ...fault('blames', all, (text) => BLAME.test(text)),
    ...fault('says the headline again', [body], (text) => start(text) === start(headline)),
    ...(level === 'beginner' ? fault('jargon', all, (text) => JARGON.test(text)) : []),
    ...(level === 'standard' ? fault('expert word', all, (text) => EXPERT_WORDS.test(text)) : []),
    ...(points.length > 4 ? ['more than four points'] : []),
    ...(new Set(points).size < points.length ? ['the same point twice'] : []),
  ];
}

const isPraise = (body: string): boolean => /^(Good|Well|Easy) [a-z-]+: /.test(body);

describe('the language', () => {
  it.each(LEVELS)('is right in the solved examples and in the cases of the tests (%s)', (level) => {
    for (const facts of EVERYTHING) expect(faults(explained(facts, level), level)).toEqual([]);
  });

  it.each(LEVELS)('is right in every wording of every reason that applies there (%s)', (level) => {
    for (const facts of EVERYTHING) {
      const s = readSpot(facts, verdict(facts, level), level);
      for (const t of TEMPLATES.filter((template) => applies(template, s))) {
        for (const body of wordings(t, s)) {
          expect(faults({ headline: t.headline(s), body, points: [] }, level)).toEqual([]);
          expect(isPraise(body) && s.mode !== 'praise').toBe(false);
        }
      }
    }
  });

  it('is right for arbitrary numbers', async () => {
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, level) => {
        const text = explained(facts, level);
        expect(faults(text, level)).toEqual([]);
        expect(isPraise(text.body) && (facts.chosen < 0 || !verdict(facts, level).free)).toBe(false);
      }),
      { numRuns: 3000 },
    );
  });

  it('has two or three ways to give most reasons', () => {
    const counts = new Map<string, number>();
    for (const facts of BUILT) {
      const s = readSpot(facts, verdict(facts, 'standard'), 'standard');
      for (const t of TEMPLATES.filter((template) => applies(template, s))) {
        counts.set(t.id, Math.max(counts.get(t.id) ?? 0, new Set(wordings(t, s)).size));
      }
    }
    expect([...counts].filter(([, n]) => n < 2).map(([id]) => id)).toEqual([]);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(3);
  });

  it('says once what a mistake costs, or what another play would have cost', async () => {
    let [inText, inPoints] = [0, 0];
    const about = (text: string): readonly string[] => [...text.matchAll(/about ([\d.]+\u00a0bb)/g)].map(([, cost]) => cost ?? '');
    const check = (facts: DecisionFacts, level: Level): void => {
      const { verdict: v, text } = reviewDecision(facts, level);
      const comparison = text.points.find((point) => point.startsWith('Compared with'));
      const costs = about(text.body);
      if (v.free) {
        for (const cost of comparison ? about(comparison) : []) expect(costs).not.toContain(cost);
      } else if (costs.includes(amount(v.lossBb * facts.bb, facts.bb))) {
        inText += 1;
        expect(comparison).toBeUndefined();
      } else if (comparison) {
        inPoints += 1;
      }
    };
    for (const facts of EVERYTHING) for (const level of LEVELS) check(facts, level);
    await fc.assert(fc.property(anyDecision, anyLevel, check), { numRuns: 2000 });
    // Both happen: a text that has something better to say leaves the cost to the points.
    expect(Math.min(inText, inPoints)).toBeGreaterThan(20);
  });

  it('links only terms that are explained', () => {
    for (const t of TEMPLATES) expect(t.terms.filter((term) => !GLOSSARY[term])).toEqual([]);
  });
});

/* ------------------------------------------------------------------ */
/* What the texts argue for                                            */
/* ------------------------------------------------------------------ */

describe('the advice', () => {
  /** Reasons that only ever argue for a fold. */
  const FOLDS = new Set(TEMPLATES.filter((t) => t.play === 'fold').flatMap((t) => [t.id, t.goodId ?? t.id]));
  const CALLS = new Set(TEMPLATES.filter((t) => t.play !== 'fold').flatMap((t) => [t.id, t.goodId ?? t.id]));

  it('is never a fold when the hand is worth more than the price', async () => {
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, level) => {
        const [fold, call] = (['fold', 'call'] as const).map((kind) => facts.options.find((o) => o.action.kind === kind));
        // A lead of less than 0.05 bb is what is left of the solver's error.
        if (!fold || !call || facts.spot === 'open' || call.ev < 0.05 * facts.bb) return;
        // Folding every time what earns something as a call: no solution does that.
        if (fold.freq >= LIVE && call.freq < LIVE) return;
        const { id, headline } = explained(facts, level);
        expect(FOLDS.has(id) && !CALLS.has(id)).toBe(false);
        expect(headline).not.toMatch(/: fold$|^Fold this|still a fold/);
      }),
      { numRuns: 3000 },
    );
  });

  it('agrees with the verdict: an error is never defended, a fine decision never criticised', async () => {
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, level) => {
        const v = verdict(facts, level);
        const s = readSpot(facts, v, level);
        const t = TEMPLATES.find((template) => applies(template, s));
        if (!t || t.play === null) return;
        expect(t.play).toBe(s.should);
        if (s.mode === 'correct') expect(t.fixes).toContain(s.did);
        else expect(t.praises).toBe(true);
      }),
      { numRuns: 3000 },
    );
  });
});

describe('a hint', () => {
  it('that is followed is never criticised afterwards, and neither is any half of a mix it calls fine', async () => {
    let mixes = 0;
    const check = (facts: DecisionFacts, level: Level): void => {
      const { verdict: advice, text } = reviewDecision({ ...facts, chosen: -1 }, level);
      const isFine = (chosen: number): boolean => reviewDecision({ ...facts, chosen }, level).verdict.free;
      expect(isFine(advice.best)).toBe(true);
      if (text.id !== 'MIXED') return;
      mixes += 1;
      facts.options.forEach((o, i) => {
        if (o.freq >= 0.35) expect(isFine(i)).toBe(true);
      });
    };
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, level) => {
        check(facts, level);
        // Values that differ by chance leave no real mixes.
        check({ ...facts, options: facts.options.map((o) => ({ ...o, ev: 0 })) }, level);
      }),
      { numRuns: 2000 },
    );
    // How many there are is chance, but without any the test would prove nothing.
    expect(mixes).toBeGreaterThan(5);
  });
});

describe('the wording', () => {
  it('depends on the cards only, not on their order', () => {
    for (const facts of SOLVED) {
      const [a, b] = facts.hole;
      expect(explained({ ...facts, hole: [b, a] })).toEqual(explained(facts));
      expect(explained(facts)).toEqual(explained(facts));
    }
  });

  it('varies from hand to hand', () => {
    const facts = fixture('flop-overfold');
    const bodies = ['8s7s', '8s6s', '9s8s', 'Js8s', 'Ts8s', '8s5s', '8c7c', '8c6c', '9c8c', 'Jc8c', 'Tc8c', '8c5c'].map(
      (cards) => explained({ ...facts, hole: hole(cards) }).body,
    );
    expect(new Set(bodies).size).toBe(2);
  });
});

describe('what happened', () => {
  const caseOf = (id: string): DecisionFacts => CASES.find((c) => c.id === id)!.facts;
  /** Everything the reason with this id can say about these facts. */
  const said = (id: string, facts: DecisionFacts, level: Level = 'standard'): readonly string[] => {
    const s = readSpot(facts, verdict(facts, level), level);
    const template = TEMPLATES.find((t) => t.id === id && applies(t, s));
    return template ? wordings(template, s) : [];
  };

  it.each(['BLUFFCATCH', 'BLUFFCATCH_CLOSE', 'UNDERBLUFFED'])('is a raise when it was a raise (%s)', (id) => {
    const bet = said(id, caseOf(id));
    const raise = said(id, { ...caseOf(id), spot: 'vs-raise' });
    expect(raise).toHaveLength(bet.length);
    expect(raise.length).toBeGreaterThan(0);
    for (const text of raise) expect(text).not.toMatch(/\bbets?\b/);
  });

  it('is told in words when there are no bluffs at all', () => {
    const facts = caseOf('UNDERBLUFFED');
    const rival = facts.villains[0];
    const classes = rival.classes.map((c) => ({ ...c, share: c.key === 'nothing' ? 0.002 : c.share }));
    const none = { ...facts, equity: 0.002, villains: [{ ...rival, beaten: 0.002, classes }] };
    for (const text of said('UNDERBLUFFED', none)) expect(text).toMatch(/almost never/);
  });

  it('is not a raise that got called when the hero only limped', () => {
    const raised = caseOf('OPEN_LOOSE');
    const limped: DecisionFacts = {
      ...raised,
      options: [...raised.options.slice(0, 1), option('call', { to: 100, ev: -25 }), ...raised.options.slice(1)],
      chosen: 1,
    };
    expect(idOf(limped)).toBe('OPEN_LOOSE');
    for (const text of said('OPEN_LOOSE', limped)) expect(text).not.toMatch(/when called|after a raise|opening/i);
  });
});

/* ------------------------------------------------------------------ */
/* The two reasons outside the list                                    */
/* ------------------------------------------------------------------ */

describe('a great find', () => {
  /** A bluff raise with one of the weakest hands, where folding wins nothing and calling loses. */
  const raise = (gain: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
    decision({
      street: 3,
      pot: 1500,
      toCall: 500,
      equity: 0.04,
      rank: 0.95,
      options: [
        option('fold', { freq: 0, ev: 0, rangeFreq: 0.6 }),
        option('call', { to: 500, freq: 0, ev: -420, rangeFreq: 0.3 }),
        option('raise', { to: 2000, freq: 1, ev: gain, rangeFreq: 0.1, response: { fold: 0.7, equityWhenCalled: 0.02 } }),
      ],
      chosen: 2,
      ...extra,
    });

  it('is a play most hands do not make, that this hand does not suggest, and that nothing else comes close to', () => {
    const text = explained(raise(140));
    expect(text).toMatchObject({ id: 'GREAT_FIND', headline: 'Great find' });
    expect(text.body).toMatch(/Every other option gives up at least 1\.4\u00a0bb\.$/);
    expect(LEVELS.flatMap((level) => faults(explained(raise(140), level), level))).toEqual([]);
  });

  it.each([
    ['the margin is small', raise(60)],
    ['a strong hand raises', raise(140, { rank: 0.05 })],
    ['the numbers are only an estimate', raise(140, { tier: 'multiway' })],
    ['it is a hint', raise(140, { chosen: -1 })],
    ['it was not played', raise(140, { chosen: 0 })],
  ])('is nothing of the kind when %s', (_, facts) => {
    expect(explained(facts).id).not.toBe('GREAT_FIND');
  });
});

describe('nothing to decide', () => {
  it.each<[string, Partial<DecisionFacts>]>([
    ['one option', { options: [option('check', { freq: 1 })] }],
    ['a forced spot', { tier: 'none' }],
  ])('says so for %s', (_, patch) => {
    const facts = decision({ options: [option('check', { freq: 1 }), option('bet', { to: 200 })], ...patch });
    expect(explained(facts)).toMatchObject({ id: 'NO_CHOICE', points: [], terms: [] });
  });
});

describe('every kind of spot', () => {
  it('gets a text for every option, right or wrong', () => {
    const spots = new Set<SpotKind>();
    for (const facts of EVERYTHING) {
      spots.add(facts.spot);
      facts.options.forEach((_, chosen) => {
        for (const level of LEVELS) expect(faults(explained({ ...facts, chosen }, level), level)).toEqual([]);
      });
    }
    expect(spots.size).toBeGreaterThanOrEqual(10);
  });
});
