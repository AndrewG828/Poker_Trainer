import { beforeAll, describe, expect, it } from 'vitest';
import { chartNodeOf } from '@/brain/chartNode';
import type { Engine } from '@/brain/engine';
import { testEngine } from '@/brain/testing';
import { RANKS, classCells, seededRng, type ClassKind, type Rng } from '@/poker/cards';
import type { Position, Street } from '@/poker/types';
import { POOLS } from './leakPools';
import { isFreeLeak } from './leaks';
import { progress } from './progress';
import { sampleHands } from './sampleHands';
import { Count, deviation, rate, target } from './tally';
import type { DecisionSummary, Grade, HandFlags, HandSummary, Leak, ProgressReport, StatLine } from './types';

const flags: HandFlags = {
  vpip: false,
  pfr: false,
  threeBet: null,
  foldToThreeBet: null,
  cbet: null,
  foldToCbet: null,
  sawFlop: false,
  wentToShowdown: false,
  wonShowdown: false,
  aggressive: 0,
  calls: 0,
};

const FOLD = { fold: 1, passive: 0, aggressive: 0 };

const line = (patch: Partial<DecisionSummary>): DecisionSummary => ({
  street: 0,
  spot: 'open',
  position: 'CO',
  inPosition: false,
  initiative: false,
  betFaced: 0,
  did: 'fold',
  gto: FOLD,
  grade: 'best',
  lossBb: 0,
  trivial: false,
  templateId: 'OPEN_FOLD',
  ...patch,
});

const handWith = (decisions: readonly DecisionSummary[], patch: Partial<HandSummary> = {}): HandSummary => ({
  id: 'x',
  time: 0,
  players: 6,
  position: decisions[0]?.position ?? 'BB',
  bb: 100,
  net: 0,
  expectedNet: 0,
  lossBb: decisions.reduce((sum, d) => sum + d.lossBb, 0),
  hole: [0, 1],
  board: [],
  decisions,
  flags,
  practice: false,
  reviewed: true,
  ...patch,
});

const stat = (report: ProgressReport, key: string): StatLine => {
  const found = report.stats.find((s) => s.key === key);
  if (!found) throw new Error(`No statistic "${key}"`);
  return found;
};

describe('counting against balanced play', () => {
  /** Chances one after the other. Balanced play can be asked more than once about the same one. */
  function counted(chances: readonly { readonly did: boolean; readonly freqs: readonly number[] }[]): Count {
    const count = new Count();
    for (const { did, freqs } of chances) {
      count.add(did);
      freqs.forEach((freq) => count.expect(freq));
    }
    return count;
  }
  const chances = (count: number, did: number, freq: number): Count =>
    counted(Array.from({ length: count }, (_, i) => ({ did: i < did, freqs: [freq] })));

  it('adds up chances, deeds and expectations', () => {
    const t = counted([{ did: true, freqs: [0.5] }, { did: false, freqs: [0.2, 0.1] }]);
    expect(t).toMatchObject({ chances: 2, did: 1 });
    expect(t.expected).toBeCloseTo(0.8, 10);
    expect(t.variance).toBeCloseTo(0.25 + 0.16 + 0.09, 10);
    expect(rate(t)).toBe(0.5);
    expect(target(t)).toBeCloseTo(0.4, 10);
  });

  it('needs thirty chances, two standard deviations and a real gap', () => {
    // 20 of 30 instead of 12: (20 - 12) / sqrt(7.2 + 0.25) = 2.9.
    expect(deviation(chances(30, 20, 0.4), 0.1)).toBe(1);
    expect(deviation(chances(29, 20, 0.4), 0.1)).toBe(0);
    // 17 of 30: 5 / 2.73 = 1.8.
    expect(deviation(chances(30, 17, 0.4), 0.1)).toBe(0);
    // 1000 of 2000 instead of 900: clear, but only 5 points.
    expect(deviation(chances(2000, 1000, 0.45), 0.1)).toBe(0);
    expect(deviation(chances(2000, 1000, 0.45), 0.04)).toBe(1);
    expect(deviation(chances(100, 20, 0.5), 0.1)).toBe(-1);
    // 64 of 100 instead of 50: 2.8 standard deviations.
    expect(deviation(chances(100, 64, 0.5), 0.1)).toBe(1);
    expect(deviation(chances(100, 64, 0.5), 0.1, 3)).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* The report                                                          */
/* ------------------------------------------------------------------ */

describe('progress', () => {
  it('has a page for somebody who has not played yet', () => {
    const report = progress([]);
    expect(report).toMatchObject({ hands: 0, net: 0, winRate: 0, lossPer100: 0, decisions: 0, goodDecisions: 0, leaks: [], byPosition: [] });
    expect(report.byStreet.map((s) => [s.street, s.decisions, s.lossBb])).toEqual([0, 1, 2, 3].map((street) => [street, 0, 0]));
    expect(report.stats).toHaveLength(9);
    for (const s of report.stats) expect(s).toMatchObject({ you: null, target: null, chances: 0, signal: 'unknown' });
    expect(JSON.stringify(report)).not.toContain('NaN');
  });

  it('adds up money per hundred hands in big blinds, whatever the blinds were', () => {
    const hands = [
      handWith([line({ lossBb: 1.5, grade: 'mistake' })], { bb: 100, net: 500, expectedNet: 200 }),
      handWith([line({})], { bb: 200, net: -400, expectedNet: 200, position: 'SB' }),
    ];
    const report = progress(hands);
    expect(report).toMatchObject({ hands: 2, net: 100, expectedNet: 400, winRate: 150, expectedWinRate: 150, lossPer100: 75 });
    expect(report.byPosition).toEqual([
      { position: 'CO', hands: 1, net: 500, lossBb: 1.5 },
      { position: 'SB', hands: 1, net: -400, lossBb: 0 },
    ]);
  });

  it('counts decisions by grade and street, without the obvious ones', () => {
    const report = progress([
      handWith([line({ trivial: true }), line({ street: 1, grade: 'good' })]),
      handWith([line({}), line({ street: 1, grade: 'blunder', lossBb: 6 }), line({ street: 3, grade: 'inaccuracy', lossBb: 0.4 })]),
    ]);
    expect(report).toMatchObject({
      decisions: 4,
      goodDecisions: 2,
      byGrade: { best: 1, good: 1, inaccuracy: 1, mistake: 0, blunder: 1 },
    });
    expect(report.byStreet.map((s) => [s.decisions, s.lossBb])).toEqual([
      [1, 0],
      [2, 6],
      [0, 0],
      [1, 0.4],
    ]);
  });

  it('leaves practice hands out of everything', () => {
    const real = sampleHands(60, 5);
    const practice = sampleHands(200, 6, () => ({ slips: 1 })).map((hand) => ({ ...hand, practice: true }));
    expect(progress([...real, ...practice])).toEqual(progress(real));
  });

  it('does not take a hand that nobody has reviewed for a faultless one', () => {
    const real = sampleHands(60, 5, () => ({ slips: 0.5 }));
    const unreviewed = sampleHands(40, 6).map((hand) => ({ ...hand, lossBb: 0, decisions: [], reviewed: false }));
    const report = progress([...real, ...unreviewed]);
    expect(report).toEqual(progress(real));
    expect(report.lossPer100).toBeGreaterThan(0);
  });
});

describe('one look at every hand', () => {
  const SPOTS = [['open', 'vs-limp', 'vs-open', 'squeeze', 'vs-3bet', 'vs-4bet', 'vs-5bet'], ['first-to-act', 'checked-to', 'vs-bet', 'vs-raise']] as const;
  const SEATS = ['UTG', '+1', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const;
  const DEEDS = ['fold', 'passive', 'aggressive'] as const;
  const GRADES = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const;
  const REASONS = ['SIZE_ONLY', 'BLUFF_NO_FOLDS', 'VALUE_MISSED', 'OTHER'] as const;

  /** Hands without sense, in which anything stands next to anything. In a few kinds of spots the player leans one way. */
  function history(seed: number): readonly HandSummary[] {
    const rng = seededRng(seed);
    const pick = <T>(of: readonly T[]): T => of[rng.below(of.length)];
    const flag = (): boolean => rng.unit() < 0.5;
    const maybe = (): boolean | null => (rng.unit() < 0.3 ? null : flag());
    const habits = Array.from({ length: 1 + rng.below(3) }, () => {
      const street = rng.below(4) as Street;
      return { street, spot: pick(SPOTS[street === 0 ? 0 : 1]), position: pick(SEATS), did: pick(DEEDS), templateId: pick(REASONS), costs: flag() ? 0.5 : 0 };
    });
    const decision = (): DecisionSummary => {
      const { costs, ...habit } = pick(habits);
      const street = rng.below(4) as Street;
      const other = { street, spot: pick(SPOTS[street === 0 ? 0 : 1]), position: pick(SEATS), did: pick(DEEDS), templateId: pick(REASONS) };
      const [a, b] = [rng.unit(), rng.unit()].sort((x, y) => x - y);
      return line({ ...(rng.unit() < 0.7 ? habit : other), gto: { fold: a, passive: b - a, aggressive: 1 - b }, grade: pick(GRADES), trivial: rng.unit() < 0.2, lossBb: flag() ? costs * rng.unit() : 0 });
    };
    return Array.from({ length: 100 + rng.below(400) }, () =>
      handWith(Array.from({ length: rng.below(5) }, decision), {
        players: 2 + rng.below(7),
        position: pick(SEATS),
        bb: pick([100, 200, 500]),
        net: rng.below(20_000) - 10_000,
        expectedNet: rng.below(20_000) - 10_000,
        practice: rng.unit() < 0.1,
        flags: { ...flags, vpip: flag(), pfr: flag(), threeBet: maybe(), foldToThreeBet: maybe(), cbet: maybe(), foldToCbet: maybe(), sawFlop: flag(), wentToShowdown: flag(), wonShowdown: flag() },
      }),
    );
  }

  const sum = (values: readonly number[]): number => values.reduce((total, x) => total + x, 0);
  const share = (values: readonly number[], of: number): number | null => (of > 0 ? sum(values) / of : null);

  /** Every number of a report worked out by itself, in the plainest way. */
  function plainly(all: readonly HandSummary[]) {
    const hands = all.filter((hand) => !hand.practice);
    const decisions = hands.flatMap((hand) => hand.decisions);
    const real = decisions.filter((d) => !d.trivial);
    const perHundred = (of: (hand: HandSummary) => number): number => (100 * sum(hands.map(of))) / hands.length;

    interface Chance {
      readonly did: boolean;
      readonly freqs: readonly number[];
    }
    const stat = (key: string, chances: readonly Chance[], hasTarget = true) => ({
      key,
      chances: chances.length,
      you: share(chances.map(({ did }) => Number(did)), chances.length),
      target: hasTarget ? share(chances.flatMap(({ freqs }) => freqs), chances.length) : null,
    });
    /** One chance per hand before the flop, up to the decision that settles it. */
    const once = (flagOf: (hand: HandSummary) => boolean, did: (d: DecisionSummary) => boolean, freq: (d: DecisionSummary) => number): readonly Chance[] =>
      hands.flatMap((hand) => {
        const asked = hand.decisions.filter((d) => d.street === 0);
        const settled = asked.findIndex(did);
        const counted = settled < 0 ? asked : asked.slice(0, settled + 1);
        return asked.length > 0 ? [{ did: flagOf(hand), freqs: counted.map(freq) }] : [];
      });
    /** The flag of a hand, next to the decision where it was set. */
    const flagged = (key: 'threeBet' | 'foldToThreeBet' | 'cbet' | 'foldToCbet', isIt: (d: DecisionSummary) => boolean, freq: (d: DecisionSummary) => number): readonly Chance[] =>
      hands.flatMap((hand) => {
        const [first] = hand.decisions.filter(isIt);
        const did = hand.flags[key];
        return did !== null && first ? [{ did, freqs: [freq(first)] }] : [];
      });
    const isFree = (d: DecisionSummary): boolean => d.spot === 'vs-limp' && d.position === 'BB';
    const raises = (d: DecisionSummary): number => d.gto.aggressive;
    const folds = (d: DecisionSummary): number => d.gto.fold;

    return {
      hands: hands.length,
      net: sum(hands.map((h) => h.net)),
      expectedNet: sum(hands.map((h) => h.expectedNet)),
      winRate: perHundred((h) => h.net / h.bb),
      expectedWinRate: perHundred((h) => h.expectedNet / h.bb),
      lossPer100: perHundred((h) => h.lossBb),
      decisions: real.length,
      goodDecisions: real.filter((d) => d.grade === 'best' || d.grade === 'good').length,
      byGrade: Object.fromEntries(GRADES.map((grade) => [grade, real.filter((d) => d.grade === grade).length])) as Record<Grade, number>,
      byStreet: ([0, 1, 2, 3] as const).map((street) => ({
        street,
        decisions: real.filter((d) => d.street === street).length,
        lossBb: sum(decisions.filter((d) => d.street === street).map((d) => d.lossBb)),
      })),
      byPosition: SEATS.map((position) => {
        const there = hands.filter((h) => h.position === position);
        return { position, hands: there.length, net: sum(there.map((h) => h.net)), lossBb: sum(there.map((h) => h.lossBb)) };
      }).filter((seat) => seat.hands > 0),
      stats: [
        stat('vpip', once((h) => h.flags.vpip, (d) => d.did === 'aggressive' || (d.did === 'passive' && !isFree(d)), (d) => (isFree(d) ? raises(d) : raises(d) + d.gto.passive))),
        stat('pfr', once((h) => h.flags.pfr, (d) => d.did === 'aggressive', raises)),
        stat('threeBet', flagged('threeBet', (d) => d.street === 0 && ['vs-open', 'squeeze'].includes(d.spot), raises)),
        stat('foldToThreeBet', flagged('foldToThreeBet', (d) => d.street === 0 && d.spot === 'vs-3bet', folds)),
        stat('cbet', flagged('cbet', (d) => d.street === 1, raises)),
        stat('foldToCbet', flagged('foldToCbet', (d) => d.street === 1 && d.spot === 'vs-bet', folds)),
        stat('aggression', decisions.filter((d) => d.street > 0).map((d) => ({ did: d.did === 'aggressive', freqs: [raises(d)] }))),
        stat('wentToShowdown', hands.filter((h) => h.flags.sawFlop).map((h) => ({ did: h.flags.wentToShowdown, freqs: [] })), false),
        stat('wonShowdown', hands.filter((h) => h.flags.wentToShowdown).map((h) => ({ did: h.flags.wonShowdown, freqs: [] })), false),
      ],
    };
  }

  /** The kind of decisions a leak is about, asked of every single one. */
  function chancesOf({ id }: Leak, all: readonly HandSummary[]) {
    const pool = POOLS.find(({ tooOften = [], tooRarely = [] }) => [...tooOften, ...tooRarely].some((words) => words.id === id.replace('-free', '')))!;
    const chances = all.filter((hand) => !hand.practice).flatMap((hand) => hand.decisions.filter((d) => pool.spots.includes(d.spot) && pool.has(d, hand)));
    return {
      chances: chances.length,
      you: chances.filter((d) => pool.did(d)).length / chances.length,
      target: sum(chances.map((d) => pool.freq(d))) / chances.length,
    };
  }

  /** The same up to the last digits: the numbers are added in another order. */
  const near = (value: unknown): unknown =>
    typeof value === 'number' ? expect.closeTo(value, 6)
    : Array.isArray(value) ? value.map(near)
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, of]) => [key, near(of)]))
    : value;

  it('gives the numbers that come out one by one', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const hands = history(seed);
      const report = progress(hands);
      const { stats, ...rest } = plainly(hands);
      expect(report, `history ${seed}`).toMatchObject(near(rest) as object);
      expect(report.stats, `history ${seed}`).toMatchObject(near(stats) as object[]);
      for (const leak of report.leaks) {
        seen.add(leak.id);
        expect(leak, `history ${seed}, ${leak.id}`).toMatchObject(near(chancesOf(leak, hands)) as object);
      }
    }
    // Enough different leaks came up for the comparison to mean something.
    expect(seen.size).toBeGreaterThan(20);
  });
});

describe('statistics', () => {
  const plays = { fold: 0.2, passive: 0.1, aggressive: 0.7 };

  it('compares with what balanced play does with the same cards', () => {
    const hands = [
      handWith([line({ did: 'aggressive', gto: plays })], { flags: { ...flags, vpip: true, pfr: true } }),
      handWith([line({ gto: plays })]),
    ];
    const report = progress(hands);
    expect(stat(report, 'vpip')).toMatchObject({ you: 0.5, chances: 2 });
    expect(stat(report, 'vpip').target).toBeCloseTo(0.8, 10);
    expect(stat(report, 'pfr').target).toBeCloseTo(0.7, 10);
  });

  it('gives a hand that raises, meets a re-raise and calls one chance to play, not two', () => {
    const decisions = [
      line({ did: 'aggressive', gto: plays }),
      line({ spot: 'vs-3bet', did: 'passive', gto: { fold: 0.5, passive: 0.4, aggressive: 0.1 } }),
    ];
    const report = progress([handWith(decisions, { flags: { ...flags, vpip: true, pfr: true, foldToThreeBet: false } })]);
    expect(stat(report, 'vpip')).toMatchObject({ chances: 1, you: 1 });
    expect(stat(report, 'vpip').target).toBeCloseTo(0.8, 10);
    expect(stat(report, 'foldToThreeBet')).toMatchObject({ chances: 1, you: 0, target: 0.5 });
  });

  it('does not take a free check in the big blind for a hand that was played', () => {
    const free = line({ spot: 'vs-limp', position: 'BB', did: 'passive', gto: { fold: 0, passive: 0.8, aggressive: 0.2 } });
    const report = progress([handWith([free])]);
    expect(stat(report, 'vpip')).toMatchObject({ you: 0, target: 0.2 });
  });

  it('knows showdowns, which have no target', () => {
    const seen = { ...flags, sawFlop: true };
    const report = progress([
      handWith([], { flags: { ...seen, wentToShowdown: true, wonShowdown: true } }),
      handWith([], { flags: { ...seen, wentToShowdown: true } }),
      handWith([], { flags: seen }),
      handWith([]),
    ]);
    expect(stat(report, 'wentToShowdown')).toMatchObject({ you: 2 / 3, chances: 3, target: null, signal: 'unknown' });
    expect(stat(report, 'wonShowdown')).toMatchObject({ you: 1 / 2, chances: 2, target: null });
  });

  it('gives a signal only for clear differences', () => {
    const many = (count: number, did: number) =>
      progress(
        Array.from({ length: count }, (_, i) =>
          handWith([line({ did: i < did ? 'aggressive' : 'fold', gto: { fold: 0.7, passive: 0, aggressive: 0.3 } })], {
            flags: { ...flags, vpip: i < did, pfr: i < did },
          }),
        ),
      );
    expect(stat(many(100, 30), 'pfr').signal).toBe('fine');
    expect(stat(many(100, 34), 'pfr').signal).toBe('fine');
    // 2.8 standard deviations: with seven statistics on the page that is no rarity.
    expect(stat(many(100, 43), 'pfr').signal).toBe('fine');
    expect(stat(many(100, 45), 'pfr').signal).toBe('too-high');
    expect(stat(many(100, 12), 'pfr').signal).toBe('too-low');
    expect(stat(many(20, 20), 'pfr').signal).toBe('unknown');
  });
});

/* ------------------------------------------------------------------ */
/* Leaks                                                               */
/* ------------------------------------------------------------------ */

const ids = (leaks: readonly Leak[]): string[] => leaks.map((leak) => leak.id);

/** Sixty hands with this decision: in forty of them it is played like `wrong`, which costs 1 bb each time. */
function habit(at: Partial<DecisionSummary>, wrong: Partial<DecisionSummary>, right: Partial<DecisionSummary>, inHand: Partial<HandFlags> = {}): HandSummary[] {
  return Array.from({ length: 60 }, (_, i) => {
    const decision = i % 3 < 2 ? { grade: 'mistake' as const, lossBb: 1, ...wrong } : right;
    return handWith([line({ ...at, ...decision })], { flags: { ...flags, ...inHand } });
  });
}

const open = (position: Position) => ({ spot: 'open', position }) as const;
const weak = { fold: 0.8, passive: 0, aggressive: 0.2 };
const strong = { fold: 0.1, passive: 0, aggressive: 0.9 };
const defends = { fold: 0.2, passive: 0.7, aggressive: 0.1 };
const gives = { fold: 0.85, passive: 0.15, aggressive: 0 };
const bets = { fold: 0, passive: 0.2, aggressive: 0.8 };
const checks = { fold: 0, passive: 0.8, aggressive: 0.2 };
const tooLoose = (position: Position) => habit({ ...open(position), gto: weak }, { did: 'aggressive', templateId: 'OPEN_LOOSE' }, { did: 'fold' });
const tooTight = (position: Position) => habit({ ...open(position), gto: strong }, { did: 'fold', templateId: 'OPEN_MISSED' }, { did: 'aggressive' });
const facing = (street: 1 | 2 | 3) => ({ street, spot: 'vs-bet', position: 'BB', betFaced: 0.5 }) as const;
const overfolds = (street: 1 | 2 | 3) => habit({ ...facing(street), gto: defends }, { did: 'fold', templateId: 'OVERFOLD' }, { did: 'passive' });
const overcalls = (street: 1 | 2 | 3) => habit({ ...facing(street), gto: gives }, { did: 'passive', templateId: 'OVERCALL' }, { did: 'fold' });
const canBet = (street: 1 | 2 | 3) => ({ street, spot: 'checked-to', position: 'BTN' }) as const;

const LEAKS: readonly (readonly [id: string, hands: readonly HandSummary[]])[] = [
  ['open-loose-early', tooLoose('UTG')],
  ['open-loose-middle', tooLoose('CO')],
  ['open-loose-button', tooLoose('BTN')],
  ['open-loose-small-blind', tooLoose('SB')],
  ['open-loose', [...tooLoose('LJ'), ...tooLoose('BTN')]],
  ['open-tight-early', tooTight('LJ')],
  ['open-tight-middle', tooTight('HJ')],
  ['open-tight-button', tooTight('BTN')],
  ['open-tight-small-blind', tooTight('SB')],
  ['open-tight', [...tooTight('HJ'), ...tooTight('SB')]],
  ['limp', habit({ ...open('CO'), gto: { fold: 0.35, passive: 0, aggressive: 0.65 } }, { did: 'passive', templateId: 'LIMP' }, { did: 'fold' })],
  ['bb-overfold', habit({ spot: 'vs-open', position: 'BB', gto: defends }, { did: 'fold', templateId: 'BB_OVERFOLD' }, { did: 'passive' })],
  ['bb-loose', habit({ spot: 'squeeze', position: 'BB', gto: gives }, { did: 'passive', templateId: 'BB_TOO_LOOSE' }, { did: 'fold' })],
  ['cold-call', habit({ spot: 'vs-open', position: 'CO', gto: gives }, { did: 'passive', templateId: 'COLD_CALL' }, { did: 'fold' })],
  ['three-bet-rare', habit({ spot: 'vs-open', position: 'SB', gto: { fold: 0.4, passive: 0, aggressive: 0.6 } }, { did: 'fold' }, { did: 'fold' })],
  ['three-bet-often', habit({ spot: 'squeeze', position: 'SB', gto: gives }, { did: 'aggressive', templateId: '3BET_TOO_WIDE' }, { did: 'fold' })],
  ['three-bet-overfold', habit({ spot: 'vs-3bet', gto: { fold: 0.3, passive: 0.7, aggressive: 0 } }, { did: 'fold' }, { did: 'passive' }, { foldToThreeBet: true })],
  ['three-bet-loose', habit({ spot: 'vs-3bet', gto: gives }, { did: 'passive' }, { did: 'fold' }, { foldToThreeBet: false })],
  ['overfold-flop', overfolds(1)],
  ['overfold-turn', overfolds(2)],
  ['overfold-river', overfolds(3)],
  ['overfold', [...overfolds(1), ...overfolds(3)]],
  ['overcall-flop', overcalls(1)],
  ['overcall-turn', overcalls(2)],
  ['overcall-river', overcalls(3)],
  ['overcall', [...overcalls(2), ...overcalls(3)]],
  ['cbet-missed', habit({ ...canBet(1), gto: bets }, { did: 'passive', templateId: 'CBET_MISSED' }, { did: 'aggressive' }, { cbet: false })],
  ['bluff-often', habit({ ...canBet(2), gto: checks }, { did: 'aggressive', templateId: 'BLUFF_NO_FOLDS' }, { did: 'passive' })],
  ['bet-often', habit({ ...canBet(3), gto: checks }, { did: 'aggressive', templateId: 'TOO_THIN' }, { did: 'passive' })],
  ['raise-often', habit({ ...facing(1), gto: { fold: 0.3, passive: 0.6, aggressive: 0.1 } }, { did: 'aggressive', templateId: 'RAISE_NO_FOLDS' }, { did: 'fold' })],
  ['turn-passive', habit({ ...canBet(2), gto: bets }, { did: 'passive', templateId: 'VALUE_MISSED' }, { did: 'aggressive' })],
  ['river-value', habit({ ...canBet(3), gto: bets }, { did: 'passive', templateId: 'VALUE_MISSED' }, { did: 'aggressive' })],
  ['river-passive', habit({ ...canBet(3), gto: bets }, { did: 'passive', templateId: 'BLUFF_WORKS' }, { did: 'aggressive' })],
  ['sizes', habit({ ...canBet(3), gto: bets }, { did: 'aggressive', templateId: 'SIZE_ONLY' }, { did: 'passive' })],
];

/** The same hands at a table for two, where everybody who is not in the big blind has the button. */
const betweenTwo = (hands: readonly HandSummary[]): HandSummary[] =>
  hands.map((hand) => ({ ...hand, players: 2, decisions: hand.decisions.map((d) => ({ ...d, position: d.position === 'BB' ? 'BB' : 'BTN' })) }));
const tipOf = (hands: readonly HandSummary[]): string => progress(hands).leaks[0].tip;

describe('each leak', () => {
  it.each(LEAKS)('%s is found, and only that', (id, hands) => {
    const { leaks } = progress(hands);
    expect(ids(leaks)).toEqual([id]);
    const [leak] = leaks;
    // Two of three decisions cost 1 bb.
    expect(leak.cost).toBeCloseTo((100 * hands.reduce((sum, h) => sum + h.lossBb, 0)) / hands.length, 6);
    expect(leak.severity).toBe(3);
    expect(Math.abs(leak.you - leak.target)).toBeGreaterThanOrEqual(0.1);
  });

  // Calling the big blind is no leak between two players.
  const DUELS = LEAKS.filter(([id]) => id !== 'limp').map(([id, hands]) => [`${id}, two players,`, betweenTwo(hands)] as const);

  it.each([...LEAKS, ...DUELS])('%s is explained in plain words', (_, hands) => {
    const [{ title, detail, tip, you, target: balanced }] = progress(hands).leaks;
    expect(title.split(' ').length).toBeLessThanOrEqual(10);
    expect(detail).toContain(`${Math.round(100 * you)}%`);
    if (balanced > 0) expect(detail).toContain(`${Math.round(100 * balanced)}%`);
    for (const text of [detail, tip]) {
      expect(text).toMatch(/^[A-Z].*[.]$/);
      expect(text.split(/(?<=[.!?])\s+/).length).toBeLessThanOrEqual(2);
      expect(text).not.toMatch(/undefined|NaN|null/);
    }
    expect(`${title} ${detail} ${tip}`).not.toMatch(/\b([345]-bet|c-bet|equity|range|MDF|SPR|EV|solver|GTO)\b/i);
  });
});

describe('a tip', () => {
  it('is for two players where most of the decisions came up between two', () => {
    const others = tooTight('BTN');
    const duels = betweenTwo(others);
    expect(tipOf(duels)).toContain('With two players');
    expect(tipOf(others)).not.toContain('With two players');
    expect(tipOf([...duels, ...others.slice(0, 57)])).toBe(tipOf(duels));
    expect(tipOf([...duels.slice(0, 57), ...others])).toBe(tipOf(others));
    // Hands without such a decision do not count.
    expect(tipOf([...duels, ...Array.from({ length: 200 }, () => handWith([]))])).toBe(tipOf(duels));
  });

  it('names no seat that a table for two does not have', () => {
    const tips = LEAKS.flatMap(([, hands]) => progress(betweenTwo(hands)).leaks.map(({ tip }) => tip));
    expect(new Set(tips).size).toBeGreaterThan(20);
    for (const tip of tips) expect(tip).not.toMatch(/cutoff|hijack|early seat|small blind|players behind|act first/);
  });
});

describe('the list of leaks', () => {
  /** Folds this many of a hundred hands that balanced play folds half of the time; the first `errors` cost 0.5 bb. */
  const folds = (did: number, errors: number, street: 1 | 2 | 3 = 1): HandSummary[] =>
    Array.from({ length: 100 }, (_, i) =>
      handWith([line({ ...facing(street), gto: { fold: 0.5, passive: 0.5, aggressive: 0 }, did: i < did ? 'fold' : 'passive', lossBb: i < errors ? 0.5 : 0 })]),
    );

  it('needs money as well as numbers when the difference is small', () => {
    // 64 instead of 50: (64 - 50) / sqrt(25 + 0.25) = 2.8.
    expect(progress(folds(64, 0)).leaks).toEqual([]);
    expect(ids(progress(folds(64, 5)).leaks)).toEqual(['overfold-flop']);
    // Three or four small errors in one direction happen to everybody.
    expect(progress(folds(64, 4)).leaks).toEqual([]);
    // One expensive fold among many normal ones is an accident, not a habit.
    expect(progress(folds(50, 1).map((h, i) => (i ? h : handWith([{ ...h.decisions[0], lossBb: 30 }])))).leaks).toEqual([]);
  });

  it('believes a large difference without any cost, and says what is wrong with it', () => {
    // 71 instead of 50: 4.2 standard deviations. Every single fold was part of the mix.
    const [leak] = progress(folds(71, 0)).leaks;
    expect(leak).toMatchObject({ id: 'overfold-flop-free', cost: 0, severity: 1, you: 0.71, target: 0.5 });
    expect(isFreeLeak(leak.id)).toBe(true);
    expect(leak.detail).toBe(
      'You folded 71% of the time to bets on the flop, balanced play 50% with the same cards. Opponents who notice the habit can use it against you.',
    );
    const [dear] = progress(folds(71, 71)).leaks;
    expect(dear.id).toBe('overfold-flop');
    expect(isFreeLeak(dear.id)).toBe(false);
    expect(dear.title).toBe(leak.title);
    expect(dear.detail).toBe('You folded 71% of the time to bets on the flop. Balanced play does that 50% of the time with the same cards.');
  });

  it('names the whole when no part of it is certain alone', () => {
    // 3.0 standard deviations on each street, 5.1 together.
    const all = [...folds(65, 0, 1), ...folds(65, 0, 2), ...folds(65, 0, 3)];
    expect(progress(folds(65, 0, 1)).leaks).toEqual([]);
    expect(ids(progress(all).leaks)).toEqual(['overfold-free']);
  });

  it('does not tell the same decisions twice', () => {
    // Always folds the big blind. Then it never re-raises there either, which is no second leak.
    const always = [0, 0.3, 0.6, 1].flatMap((aggressive) =>
      Array.from({ length: 40 }, () =>
        handWith([line({ spot: 'vs-open', position: 'BB', gto: { fold: 0, passive: 1 - aggressive, aggressive }, did: 'fold', lossBb: 0.4, templateId: 'BB_OVERFOLD' })]),
      ),
    );
    expect(ids(progress(always).leaks)).toEqual(['bb-overfold']);
  });

  it('does not call bets bluffs without knowing one', () => {
    const always = Array.from({ length: 60 }, () => handWith([line({ ...canBet(3), gto: { fold: 0, passive: 0.6, aggressive: 0.4 }, did: 'aggressive', templateId: 'VALUE_BET' })]));
    expect(ids(progress(always).leaks)).toEqual(['bet-often-free']);
  });

  it('needs thirty chances', () => {
    expect(progress(overfolds(1).slice(0, 29)).leaks).toEqual([]);
    expect(progress(overfolds(1).slice(0, 30)).leaks).toHaveLength(1);
  });

  it('has the three most expensive ones, the most expensive first', () => {
    const scaled = (hands: readonly HandSummary[], factor: number): HandSummary[] =>
      hands.map((hand) => ({ ...hand, decisions: hand.decisions.map((d) => ({ ...d, lossBb: d.lossBb * factor })) }));
    const { leaks } = progress([
      ...scaled(tooLoose('CO'), 0.02),
      ...scaled(overcalls(3), 0.5),
      ...scaled(LEAKS.find(([id]) => id === 'bb-overfold')![1], 0.04),
      ...scaled(LEAKS.find(([id]) => id === 'turn-passive')![1], 0.1),
    ]);
    expect(ids(leaks)).toEqual(['overcall-river', 'turn-passive', 'bb-overfold']);
    expect(leaks.map((leak) => leak.severity)).toEqual([3, 2, 1]);
  });
});

describe('the hands a tip names', () => {
  /** "T" and "9" as numbers, so that a tip can say "nine or higher". */
  const rank = (letter: string): number => RANKS.indexOf(letter) + 2;
  const [T, J, Q, K, A] = [...'TJQKA'].map(rank);
  type Names = (high: number, low: number, kind: ClassKind) => boolean;

  interface Claim {
    readonly leak: string;
    /** The words of the tip that name these hands. */
    readonly says: string;
    readonly act: 'play' | 'raise' | 'fold';
    readonly names: Names;
    /** The tip for two players is meant. */
    readonly headsUp?: true;
    /** Players at the table, and what happened before it is the hero's turn. */
    readonly at: readonly (readonly [players: number, line: string])[];
  }

  const early = [[6, ''], [8, ''], [8, 'f'], [8, 'ff']] as const;
  const middle = [[6, 'f'], [6, 'ff']] as const;
  const button = [[6, 'fff']] as const;

  const CLAIMS: readonly Claim[] = [
    {
      leak: 'open-loose-early',
      says: 'pairs from sixes up, suited ace-nine or better, two suited cards of ten or higher, and offsuit ace-jack or better',
      act: 'play',
      at: early,
      names: (high, low, kind) =>
        kind === 'pair' ? low >= 6 : kind === 'suited' ? low >= T || (high === A && low >= 9) : high === A && low >= J,
    },
    {
      leak: 'open-tight-early',
      says: 'pairs from sevens up, suited ace-ten or better, two big suited cards and ace-queen',
      act: 'raise',
      at: early,
      names: (high, low, kind) => (kind === 'pair' ? low >= 7 : kind === 'suited' ? low >= J || (high === A && low >= T) : high === A && low >= Q),
    },
    {
      leak: 'open-loose-middle',
      says: 'Without a pair and without a shared suit, play a hand from here only if both cards are ten or higher',
      act: 'fold',
      at: middle,
      names: (_, low, kind) => kind === 'offsuit' && low < T,
    },
    {
      leak: 'open-tight-middle',
      says: 'pairs from fours up, every suited ace and every two cards of jack or higher',
      act: 'raise',
      at: middle,
      names: (high, low, kind) => (kind === 'pair' ? low >= 4 : low >= J || (kind === 'suited' && high === A)),
    },
    {
      leak: 'open-loose-button',
      says: 'without an ace or a king, offsuit hands with one small card, like ten-five, are folds',
      act: 'fold',
      at: button,
      names: (high, low, kind) => kind === 'offsuit' && high < K && low <= 5,
    },
    {
      leak: 'open-tight-button',
      says: 'every pair, every suited ace and king, and every two cards of nine or higher',
      act: 'raise',
      at: button,
      names: (high, low, kind) => kind === 'pair' || low >= 9 || (kind === 'suited' && high >= K),
    },
    {
      leak: 'open-tight-small-blind',
      says: 'every pair, most aces and most suited hands',
      act: 'play',
      at: [[6, 'ffff']],
      names: (high, _, kind) => kind !== 'offsuit' || high === A,
    },
    { leak: 'open-loose', says: 'Offsuit hands without an ace need two big cards', act: 'fold', at: [...early, ...middle], names: (high, low, kind) => kind === 'offsuit' && high < A && low < T },
    {
      leak: 'open-tight',
      says: 'From the cutoff on, raise every pair, every suited ace and every two cards of ten or higher',
      act: 'raise',
      at: [[6, 'ff'], [6, 'fff']],
      names: (high, low, kind) => kind === 'pair' || low >= T || (kind === 'suited' && high === A),
    },
    { leak: 'bb-overfold', says: 'Every pair has that', act: 'play', at: [[6, 'rffff'], [6, 'ffrff'], [6, 'fffrf'], [8, 'rffffff'], [2, 'r']], names: (_high, _low, kind) => kind === 'pair' },
    { leak: 'bb-overfold', says: 'against the button nearly every suited hand', act: 'play', at: [[6, 'fffrf'], [2, 'r']], names: (_high, _low, kind) => kind === 'suited' },
    {
      leak: 'bb-loose',
      says: 'Offsuit hands with a small card and a gap, like jack-four or nine-five, are folds',
      act: 'fold',
      at: [[6, 'rffff'], [6, 'ffrff'], [6, 'fffrf'], [2, 'r']],
      names: (high, low, kind) => kind === 'offsuit' && high < Q && low <= 5 && high - low > 1,
    },
    {
      leak: 'three-bet-rare',
      says: 'Re-raise queens or better and ace-king, above all when the raise comes from a late seat',
      act: 'raise',
      at: [[6, 'ffr'], [6, 'fffr'], [6, 'fffrf'], [2, 'r']],
      names: (high, low, kind) => (kind === 'pair' ? low >= Q : high === A && low === K),
    },
    {
      leak: 'three-bet-rare',
      says: 'In the blinds, add tens, jacks and ace-queen against the button',
      act: 'raise',
      at: [[6, 'fffr'], [6, 'fffrf'], [2, 'r']],
      names: (high, low, kind) => (kind === 'pair' ? low === T || low === J : high === A && low === Q),
    },
    {
      leak: 'three-bet-overfold',
      says: 'On the button that means every pair, suited aces, two suited cards of nine or higher, and offsuit ace-jack or better',
      act: 'play',
      at: [[6, 'fffrrf'], [6, 'fffrfr'], [2, 'rr']],
      names: (high, low, kind) => kind === 'pair' || (kind === 'suited' ? high === A || low >= 9 : high === A && low >= J),
    },
    {
      leak: 'three-bet-loose',
      says: 'offsuit hands like king-ten and ace-ten are folds',
      act: 'fold',
      at: [[6, 'rrffff'], [6, 'frrfff'], [6, 'ffrrff']],
      names: (high, low, kind) => kind === 'offsuit' && high >= K && low === T,
    },
    {
      leak: 'open-loose-button',
      headsUp: true,
      says: 'The folds are offsuit hands of a two and a card up to nine, plus eight-three and seven-three',
      act: 'fold',
      at: [[2, '']],
      names: (high, low, kind) => kind === 'offsuit' && high <= 9 && (low === 2 || (low === 3 && (high === 8 || high === 7))),
    },
    {
      leak: 'open-tight-button',
      headsUp: true,
      says: 'every pair, every two suited cards, and every hand with a jack or higher',
      act: 'play',
      at: [[2, '']],
      names: (high, _low, kind) => kind !== 'offsuit' || high >= J,
    },
    {
      leak: 'cold-call',
      headsUp: true,
      says: 'Offsuit hands with a four or lower are folds, unless the other card is an ace',
      act: 'fold',
      at: [[2, 'cr']],
      names: (high, low, kind) => kind === 'offsuit' && high < A && low <= 4,
    },
    {
      leak: 'three-bet-loose',
      headsUp: true,
      says: 'with a card below ten they are folds, unless the other card is an ace',
      act: 'fold',
      at: [[2, 'rr']],
      names: (high, low, kind) => kind === 'offsuit' && high < A && low < T,
    },
  ];

  let engine: Engine;
  beforeAll(async () => {
    engine = await testEngine('bots');
  });

  /** How often the chart does this with the hands, and what doing it always would cost, in big blinds. */
  function ask({ act, names }: Claim, players: number, before: string): { readonly share: number; readonly loss: number } {
    const { actions, freq, ev, reach } = chartNodeOf(engine, players, 100, before);
    const options = actions.flatMap(({ kind }, i) => ((act === 'play' ? kind !== 'fold' : kind === act) ? [i] : []));
    let [all, done, lost] = [0, 0, 0];
    for (const { index, name, kind, combos } of classCells) {
      const weight = combos * reach[index];
      if (!names(rank(name[0]), rank(name[1]), kind)) continue;
      all += weight;
      done += weight * options.reduce((sum, i) => sum + freq[i][index], 0);
      lost += weight * (Math.max(...ev.map((of) => of[index])) - Math.max(...options.map((i) => ev[i][index])));
    }
    return { share: done / all, loss: lost / all };
  }

  it.each(CLAIMS.map((claim) => [claim.leak, claim.says, claim] as const))('fit the charts: %s, "%s"', (leak, says, claim) => {
    const [, hands] = LEAKS.find(([id]) => id === leak)!;
    expect(tipOf(claim.headsUp ? betweenTwo(hands) : hands)).toContain(says);
    for (const [players, before] of claim.at) {
      const { share, loss } = ask(claim, players, before);
      const where = `${players} players, line "${before}"`;
      expect(share, `share of the chart, ${where}`).toBeGreaterThan(claim.act === 'fold' ? 0.7 : 0.6);
      expect(loss, `cost of the tip, ${where}`).toBeLessThan(0.05);
    }
  });

  it('are nine in ten where two play', () => {
    expect(1 - chartNodeOf(engine, 2, 100, '').total[0]).toBeCloseTo(0.9, 1);
  });

  it.each([[6, 'fffrrf'], [2, 'rr']] as const)('are about half of the hands the button raised when it says so: %i players', (players, before) => {
    const { total } = chartNodeOf(engine, players, 100, before);
    expect(1 - total[0]).toBeGreaterThan(0.4);
    expect(1 - total[0]).toBeLessThan(0.5);
  });

  it('are few before a raise is called without a re-raise', () => {
    // "If not, it is usually a fold, except on the button and in the big blind."
    for (const before of ['r', 'rf', 'fr', 'rfff', 'fffr']) {
      const { actions, total } = chartNodeOf(engine, 6, 100, before);
      const share = (kind: string): number => actions.reduce((sum, a, i) => sum + (a.kind === kind ? total[i] : 0), 0);
      expect(share('fold') / (share('fold') + share('call')), before).toBeGreaterThan(0.85);
    }
  });
});

describe('fairness', () => {
  /** Folding frequencies like those of a solver: a third of the hands never stays, some always do, the rest is mixed. */
  const solverLike = (rng: Rng): number => {
    const roll = rng.unit();
    return roll < 0.35 ? 1 : roll < 0.75 ? 0 : rng.unit();
  };
  const alwaysMixed = (): number => 0.5;

  /** Decisions against bets, one in every eighth hand. `extra` is added to the share of folds; folding part of a mix is free. */
  function career(seed: number, frequency: (rng: Rng) => number, extra: number): readonly HandSummary[] {
    const rng = seededRng(seed);
    const frequencies = Array.from({ length: 300 }, () => frequency(rng));
    const stays = frequencies.reduce((sum, f) => sum + 1 - f, 0) / frequencies.length;
    return frequencies.flatMap((fold) => {
      const folded = rng.unit() < fold || rng.unit() < extra / stays;
      const lossBb = folded && fold < 0.1 ? 0.1 + rng.unit() : 0;
      const decision = line({ ...facing(1), gto: { fold, passive: 1 - fold, aggressive: 0 }, did: folded ? 'fold' : 'passive', lossBb });
      return [handWith([decision]), ...Array.from({ length: 7 }, () => handWith([]))];
    });
  }
  const accused = (frequency: (rng: Rng) => number, extra: number): number =>
    Array.from({ length: 100 }, (_, seed) => progress(career(seed, frequency, extra)).leaks).filter((leaks) => leaks.some(({ id }) => id.startsWith('overfold-flop'))).length;

  it('finds fifteen points too many folds within 300 chances', () => {
    expect(accused(solverLike, 0.15)).toBeGreaterThanOrEqual(98);
    // Here no single fold costs anything, so only the number of them can tell.
    expect(accused(alwaysMixed, 0.15)).toBeGreaterThanOrEqual(85);
  });

  it('never accuses anybody who follows the mix, however often it looks', () => {
    for (const frequency of [solverLike, alwaysMixed]) {
      for (let seed = 0; seed < 60; seed++) {
        const hands = career(seed, frequency, 0);
        for (const n of [300, 600, 1200, 2400]) expect(progress(hands.slice(0, n)).leaks).toEqual([]);
      }
    }
  });
});

describe('the leak finder on whole careers', () => {
  it.each([11, 12, 13, 14])('accuses nobody who plays balanced for 2000 hands (seed %d)', (seed) => {
    const report = progress(sampleHands(2000, seed));
    expect(ids(report.leaks)).toEqual([]);
    expect(report.stats.filter((s) => s.signal === 'too-high' || s.signal === 'too-low')).toEqual([]);
    expect(report.goodDecisions / report.decisions).toBeGreaterThan(0.98);
  });

  it.each([21, 22, 23, 24])('finds two planted leaks in 2000 hands and nothing else (seed %d)', (seed) => {
    const hands = sampleHands(2000, seed, () => ({ foldsBigBlind: 0.5, missesCbets: 0.5 }));
    const { leaks, stats } = progress(hands);
    expect(ids(leaks).sort()).toEqual(['bb-overfold', 'cbet-missed']);
    expect(stats.find((s) => s.key === 'cbet')?.signal).toBe('too-low');
    for (const leak of leaks) expect(leak.cost).toBeGreaterThan(0.1);
  });
});
