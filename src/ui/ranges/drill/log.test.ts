import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dueLapse, type DrillLog, NEW_LOG, recentScore, record, scoresByKind, type Spot, weakestKind } from './log';

const six = { players: 6, depth: 100 };
const spot = (line: string, hand = 5): Spot => ({ ...six, line, hand });
/** Answers in a row, other hands every time. */
const answers = (log: DrillLog, line: string, ...oks: readonly boolean[]) => oks.reduce((now, ok, i) => record(now, spot(line, 100 + i), ok), log);
const many = (count: number, ok: boolean) => Array<boolean>(count).fill(ok);

describe('record', () => {
  it('counts the streak and remembers the longest one', () => {
    const log = answers(NEW_LOG, 'ff', true, true, true, false, true);
    expect(log).toMatchObject({ count: 5, streak: 1, record: 3 });
    expect(recentScore(log)).toEqual({ right: 4, of: 5 });
  });

  it('scores the last fifty answers', () => {
    const log = answers(NEW_LOG, 'ff', ...many(30, false), ...many(40, true));
    expect(recentScore(log)).toEqual({ right: 40, of: 50 });
  });

  it('never grows without end', () => {
    const log = answers(NEW_LOG, 'ff', ...many(400, false));
    expect(log.results.length).toBeLessThanOrEqual(240);
    expect(log.lapses.length).toBeLessThanOrEqual(60);
    expect(log.count).toBe(400);
  });

  it('stays consistent whatever is answered', async () => {
    await fc.assert(
      fc.property(fc.array(fc.record({ hand: fc.nat({ max: 3 }), ok: fc.boolean() }), { maxLength: 80 }), (list) => {
        const log = list.reduce((now, { hand, ok }) => record(now, spot('ffr', hand), ok), NEW_LOG);
        expect(log.streak).toBeLessThanOrEqual(log.record);
        expect(log.count).toBe(list.length);
        // Every hand waits at most once, and one that was right all along does not wait at all.
        const waiting = log.lapses.map(({ hand }) => hand);
        expect(new Set(waiting).size).toBe(waiting.length);
        for (const hand of waiting) expect(list.some((entry) => entry.hand === hand && !entry.ok)).toBe(true);
      }),
    );
  });
});

describe('mistakes', () => {
  /** Answers `count` other hands, all of them right. */
  const pass = (log: DrillLog, count: number) => answers(log, 'f', ...many(count, true));

  it('come back soon, then later, then not at all', () => {
    let log = record(NEW_LOG, spot('ffr'), false);
    expect(dueLapse(log)).toBeNull();
    log = pass(log, 3);
    expect(dueLapse(log)).toMatchObject(spot('ffr'));
    log = record(log, spot('ffr'), true);
    expect(dueLapse(pass(log, 11))).toBeNull();
    log = pass(log, 12);
    expect(dueLapse(log)).toMatchObject(spot('ffr'));
    log = record(log, spot('ffr'), true);
    expect(dueLapse(pass(log, 39))).toBeNull();
    log = record(pass(log, 40), spot('ffr'), true);
    expect(log.lapses).toEqual([]);
  });

  it('start again when they happen again', () => {
    let log = pass(record(NEW_LOG, spot('ffr'), false), 3);
    log = pass(record(log, spot('ffr'), true), 12);
    log = record(log, spot('ffr'), false);
    expect(dueLapse(pass(log, 3))).toMatchObject({ ...spot('ffr'), passed: 0 });
  });

  it('only come back at the same table and for the same practice', () => {
    const log = pass(record(NEW_LOG, spot('ffr'), false), 3);
    expect(dueLapse({ ...log, focus: 'raise' })).not.toBeNull();
    expect(dueLapse({ ...log, focus: 'first' })).toBeNull();
    expect(dueLapse({ ...log, setup: { players: 6, depth: 20 } })).toBeNull();
  });
});

describe('weakestKind', () => {
  it('needs enough answers of two kinds', () => {
    const one = answers(NEW_LOG, 'ffr', ...many(12, false));
    expect(weakestKind(one)).toBeNull();
    expect(weakestKind(answers(one, 'ff', ...many(7, true)))).toBeNull();
    expect(weakestKind(answers(one, 'ff', ...many(8, true)))).toBe('raise');
  });

  it('finds nothing weak when all goes well', () => {
    const log = answers(answers(NEW_LOG, 'ff', ...many(30, true)), 'ffr', ...many(30, true));
    expect(weakestKind(log)).toBeNull();
    expect(scoresByKind(log).get('first')).toEqual({ right: 30, of: 30 });
    expect(scoresByKind(log).has('blinds')).toBe(false);
  });
});
