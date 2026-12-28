import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BAD_BEAT, FIXTURES, MISSED_VALUE } from '@/coach/fixtures';
import { reviewDecision } from '@/coach/review';
import type { DecisionSummary } from '@/coach/types';
import { createHand, legal } from '@/poker/rules';
import { playOn, sampleBot, sampleConfig, sampleReview, sampleScript, sampleSession, sampleSummary } from './testing';
import type { TableTotals } from './types';
import { isBot, isReview, isScript, isSession, isSummary, readSession, type Guard } from './validate';

const decision: DecisionSummary = {
  street: 2,
  spot: 'vs-raise',
  position: '+1',
  inPosition: false,
  initiative: true,
  betFaced: 1.25,
  did: 'aggressive',
  gto: { fold: 0.2, passive: 0.5, aggressive: 0.3 },
  grade: 'blunder',
  lossBb: 3.5,
  trivial: false,
  templateId: 'OVERFOLD',
};

const STACKS = [100_000, 90_000, 80_000];
const running = sampleSession({ stacks: STACKS, script: sampleScript('h', STACKS) });
const summary = sampleSummary(1, { decisions: [decision], board: [] });
const totals: TableTotals = { net: -300, seen: { bot1: { hands: 3, entered: 1, raised: 1, bets: 2, calls: 0 } } };

const valid: readonly [string, Guard<unknown>, unknown][] = [
  ['bot', isBot, sampleBot(1)],
  ['script', isScript, sampleScript('h', STACKS)],
  ['session between hands', isSession, sampleSession()],
  ['session during a hand', isSession, running],
  ['session with totals', isSession, sampleSession({ totals })],
  ['summary', isSummary, summary],
  ['review', isReview, sampleReview('h')],
];

type Path = readonly (string | number)[];

/** Every place inside a value where something could be damaged. Of a long list the first and the last entry will do. */
function paths(value: unknown, path: Path = []): Path[] {
  if (typeof value !== 'object' || value === null) return [path];
  const entries = Object.entries(value).filter((_, i, all) => all.length < 100 || i === 0 || i === all.length - 1);
  return [path, ...entries.flatMap(([key, inner]) => paths(inner, [...path, key]))].filter((p) => p.length > 0);
}

/** Any text is a fine name. */
const isFreeText = (path: Path): boolean =>
  ['id', 'name', 'blurb', 'templateId', 'handId', 'headline', 'body', 'label', 'text'].includes(String(path.at(-1))) || path.at(-2) === 'points';

function replaced(value: unknown, [key, ...rest]: Path, by: unknown): unknown {
  const copy = structuredClone(value) as Record<string, unknown>;
  copy[key] = rest.length > 0 ? replaced(copy[key], rest, by) : by;
  return copy;
}

describe('what may be read from storage', () => {
  it.each(valid)('accepts a valid %s, also after a round trip through JSON', (_, guard, value) => {
    expect(guard(value)).toBe(true);
    expect(guard(JSON.parse(JSON.stringify(value)))).toBe(true);
  });

  it.each(valid)('notices any single damaged or missing field of a %s', (_, guard, value) => {
    for (const path of paths(value)) {
      for (const damage of [undefined, { x: 1 }, 'constructor?', NaN]) {
        if (typeof damage === 'string' && isFreeText(path)) continue;
        if (damage === undefined && path.join() === 'totals') continue; // older versions did not have them
        expect(guard(replaced(value, path, damage)), `${path.join('.')} = ${String(damage)}`).toBe(false);
      }
    }
  });

  it('accepts what the coach really writes', () => {
    for (const { review } of [MISSED_VALUE, BAD_BEAT]) expect(isReview(review)).toBe(true);
    for (const level of ['beginner', 'standard', 'expert'] as const) {
      for (const { id, facts } of FIXTURES) {
        const review = { ...sampleReview('h'), decisions: [reviewDecision(facts, level)] };
        expect(isReview(JSON.parse(JSON.stringify(review))), id).toBe(true);
      }
    }
  });

  it('refuses a review that points at something it does not have', () => {
    const review = sampleReview('h');
    const [decision] = review.decisions;
    const withDecision = (changed: object) => ({ ...review, decisions: [{ ...decision, ...changed }] });
    expect(isReview({ ...review, focus: -1 })).toBe(true);
    expect(isReview({ ...review, focus: 2 })).toBe(false);
    expect(isReview({ ...review, focus: -2 })).toBe(false);
    expect(isReview(withDecision({ facts: { ...decision.facts, chosen: 3 } }))).toBe(false);
    expect(isReview(withDecision({ facts: { ...decision.facts, options: [] } }))).toBe(false);
    expect(isReview(withDecision({ verdict: { ...decision.verdict, best: 3 } }))).toBe(false);
  });

  it('never throws', async () => {
    const guards = valid.map(([, guard]) => guard);
    await fc.assert(
      fc.property(fc.anything(), (value) => {
        for (const guard of guards) expect(guard(value)).toBe(false);
      }),
    );
  });

  it('accepts new fields of a later version', () => {
    expect(isSession({ ...sampleSession(), theme: 'x' })).toBe(true);
  });

  it('refuses a session whose parts do not belong together', () => {
    const session = sampleSession();
    for (const broken of [
      { ...session, bots: [sampleBot(1)] },
      { ...session, stacks: [1, 2] },
      { ...session, stacks: [100_000, 100_000, -1] },
      { ...session, stacks: [100_000.5, 100_000, 100_000] },
      { ...session, button: 3 },
      { ...session, script: sampleScript('h', [1000, 1000]) },
      { ...session, setup: { ...session.setup, players: 9 } },
    ]) {
      expect(isSession(broken)).toBe(false);
    }
  });

  it('rather loses the totals of a table than the table', () => {
    const table = sampleSession({ totals });
    expect(readSession(table)).toBe(table);
    expect(readSession(sampleSession())).toEqual(sampleSession());
    for (const damaged of [5, null, { ...totals, net: NaN }, { ...totals, seen: { bot1: { hands: 'many' } } }]) {
      expect(readSession({ ...table, totals: damaged })).toEqual(sampleSession());
    }
    for (const gone of [null, 'table', { ...table, stacks: [1] }]) expect(readSession(gone)).toBeNull();
  });

  it('takes a table with the totals of an older version, which also counted what the play had cost', () => {
    const table = sampleSession({ totals: { ...totals, lossBb: 2.5, rated: 7 } as TableTotals });
    expect(readSession(JSON.parse(JSON.stringify(table)))?.totals).toMatchObject(totals);
  });

  it('accepts only hands the rules can play through', () => {
    const { config } = sampleScript('h', STACKS);
    const all = playOn({ config, actions: [] }, 100);
    expect(isScript(all)).toBe(true);
    // One action too many, a raise nobody may make, a card dealt twice, a seat without chips.
    expect(isScript({ config, actions: [...all.actions, { kind: 'check', to: 0 }] })).toBe(false);
    expect(isScript({ config, actions: [{ kind: 'raise', to: 1001 }] })).toBe(false);
    expect(isScript({ config: { ...config, runout: [0, 48, 49, 50, 51] }, actions: [] })).toBe(false);
    expect(isScript({ config: sampleConfig('h', [100_000, 0, 100_000]), actions: [] })).toBe(false);
  });

  it('refuses moments that no calendar can show', () => {
    const format = new Intl.DateTimeFormat('en');
    for (const [time, isFine] of [[0, true], [8.64e15, true], [8.64e15 + 1, false], [1e300, false], [-1e300, false]] as const) {
      expect(isSummary(sampleSummary(1, { time }))).toBe(isFine);
      expect(isSession(sampleSession({ startedAt: time }))).toBe(isFine);
      if (isFine) expect(() => format.format(time)).not.toThrow();
      else expect(() => format.format(time)).toThrow(RangeError);
    }
  });

  it('refuses colours that are not plain colours', () => {
    expect(isBot({ ...sampleBot(1), colors: ['#aabbcc', 'url(https://example.com)'] })).toBe(false);
    expect(isBot({ ...sampleBot(1), colors: ['#aabbcc', 'red'] })).toBe(false);
    expect(isBot({ ...sampleBot(1), colors: ['#aabbcc'] })).toBe(false);
  });
});

it('sample hands are in progress', () => {
  expect(legal(createHand(sampleConfig('h', STACKS)))).not.toBeNull();
  expect(sampleScript('h', STACKS).actions).toHaveLength(2);
});
