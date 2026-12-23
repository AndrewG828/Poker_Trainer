import { describe, expect, it } from 'vitest';
import { rankOf, seededRng } from '@/poker/cards';
import { createHand } from '@/poker/rules';
import { scriptOf } from '@/poker/script';
import { play } from '@/poker/testing';
import type { SavedSession, TableSetup } from '@/store/types';
import { isSession } from '@/store/validate';
import { buyInOf, chipsOf, deal, nextStacks, newTable, profilesOf, rated, readTable, settled, withStacks, type Table } from './table';

const SETUP: TableSetup = { players: 4, bb: 200, depth: 100, opponents: 'mixed', freshStacks: false };
const FULL = 20_000;
const AT = 1_766_000_000_000;

const table = (changes: Partial<Table> = {}, setup: Partial<TableSetup> = {}): Table => ({
  ...newTable({ ...SETUP, ...setup }, AT, seededRng(1)),
  ...changes,
});

describe('a new table', () => {
  it('can be saved, and everybody has a full buy-in', () => {
    for (let players = 2; players <= 8; players++) {
      const fresh = newTable({ ...SETUP, players }, AT, seededRng(players));
      expect(isSession(fresh)).toBe(true);
      expect(fresh.stacks).toEqual(Array(players).fill(FULL));
      expect(new Set(fresh.bots.map(({ id }) => id)).size).toBe(players - 1);
    }
  });

  it('starts with the button in any seat', () => {
    const buttons = Array.from({ length: 60 }, (_, seed) => newTable(SETUP, AT, seededRng(seed)).button);
    expect(new Set(buttons)).toEqual(new Set([0, 1, 2, 3]));
  });

  it('costs whole cents, also at odd depths', () => {
    expect(buyInOf({ ...SETUP, bb: 5, depth: 33.3 })).toBe(167);
  });
});

describe('dealing', () => {
  it('moves the button by one seat and gives every hand another id', () => {
    const rng = seededRng(3);
    let now = table({ button: 2 });
    const configs = Array.from({ length: 6 }, () => {
      const next = deal(now, rng);
      now = next.table;
      return next.config;
    });
    expect(configs.map(({ button }) => button)).toEqual([3, 0, 1, 2, 3, 0]);
    expect(configs.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(configs.map(({ id }) => id)).size).toBe(6);
    expect(now.lastHand).toBe(configs[5].id);
    // Another page may go on with the same table, and a backup brings one back as it was.
    expect(new Set(Array.from({ length: 50 }, () => deal(now, rng).config.id)).size).toBe(50);
  });

  it('gives everybody two cards of one deck, with the player in front', () => {
    const { config } = deal(table({}, { players: 8 }), seededRng(4));
    const cards = [...config.seats.flatMap(({ hole }) => hole), ...config.runout];
    expect(new Set(cards).size).toBe(21);
    expect(cards.every((card) => Number.isInteger(card) && card >= 0 && card < 52)).toBe(true);
    // "King four", never "four king".
    expect(config.seats.filter(({ hole: [first, second] }) => rankOf(first) < rankOf(second))).toEqual([]);
    expect(config.seats[0]).toMatchObject({ id: 'hero', name: 'You', stack: FULL });
    expect(config).toMatchObject({ sb: 100, bb: 200, chip: 20 });
  });

  it('keeps blinds and chips in whole cents at the smallest table', () => {
    expect(deal(table({}, { bb: 5 }), seededRng(1)).config).toMatchObject({ sb: 3, bb: 5, chip: 1 });
  });
});

describe('chips between two hands', () => {
  it('carry over, except for bots with too few or too many', () => {
    // 40% and 2.5 buy-ins are still fine, one cent beyond is not.
    expect(nextStacks(table({ stacks: [700, 8_000, 7_999, 50_000] }), 0)).toEqual([700, 8_000, FULL, 50_000]);
    expect(nextStacks(table({ stacks: [0, 50_001, 0, 30_000] }), 999_999)).toEqual([0, FULL, FULL, 30_000]);
  });

  it('are full again for everybody with fresh stacks, as far as the bank can pay', () => {
    const fresh = table({ stacks: [12_000, 41_000, 3_000, 24_000] }, { freshStacks: true });
    expect(nextStacks(fresh, 1_000_000)).toEqual(Array(4).fill(FULL));
    expect(nextStacks(fresh, 5_000)).toEqual([17_000, FULL, FULL, FULL]);
    expect(nextStacks({ ...fresh, stacks: [31_000, FULL, FULL, FULL] }, 0)[0]).toBe(FULL);
  });

  it('count as brought when they come from the bank, and no longer when they go back', () => {
    const now = table({ stacks: [5_000, FULL, FULL, FULL] });
    expect(withStacks(now, now.stacks.with(0, FULL)).boughtIn).toBe(FULL + 15_000);
    const rich = table({ stacks: [90_000, FULL, FULL, FULL] });
    expect(withStacks(rich, rich.stacks.with(0, FULL)).boughtIn).toBe(0);
  });
});

describe('after a hand', () => {
  const start = table({}, { players: 3 });
  const dealt = deal(start, seededRng(5));
  // The player is on the button or not, whatever the seed says: everybody but one folds to a raise.
  const hand = play(createHand(dealt.config), '600 f f');
  const after = settled(dealt.table, hand);

  it('the table has the new chips and no hand any more', () => {
    expect(after.stacks.reduce((a, b) => a + b)).toBe(3 * FULL);
    expect(after).toMatchObject({ hands: 1, script: null, handNumber: 1 });
    expect(after.totals.net).toBe(hand.result!.net[0]);
    expect(isSession(after)).toBe(true);
  });

  it('it is noted what the opponents have done', () => {
    const first = hand.events.findIndex((e) => e.t === 'action');
    const raise = hand.events[first];
    const raiser = raise.t === 'action' ? raise.seat : -1;
    after.bots.forEach(({ id }, i) => {
      const did = Number(raiser === i + 1);
      expect(after.totals.seen[id]).toEqual({ hands: 1, entered: did, raised: did, bets: 0, calls: 0 });
    });
    expect(settled(after, hand).totals.seen[after.bots[0].id].hands).toBe(2);
  });

  it('the coach adds what it has cost, later and in any order', () => {
    const later = rated(rated(after, 2, 1.5), 1, 0.25);
    expect(later.totals).toMatchObject({ lossBb: 1.75, rated: 2, net: after.totals.net });
  });
});

describe('the chips to take along', () => {
  const dealt = deal(table({}, { players: 3 }), seededRng(5));

  it('are the stack between hands, and what is not in the pot during one', () => {
    expect(chipsOf(table({ stacks: [12_345, 1, 2, 3] }))).toBe(12_345);
    const hand = play(createHand(dealt.config), '600 c c');
    expect(chipsOf({ ...dealt.table, script: scriptOf(hand) })).toBe(FULL - 600);
  });
});

describe('a table from the store', () => {
  const totals = { net: -300, lossBb: 2.5, rated: 7, seen: { gus: { hands: 3, entered: 1, raised: 1, bets: 2, calls: 0 } } };

  it('keeps its totals and the name of its last hand', () => {
    const kept = table({ totals, lastHand: 'k3-7-abcd' });
    expect(readTable(JSON.parse(JSON.stringify(kept)) as SavedSession)).toEqual(kept);
  });

  it('can do without them', () => {
    const { totals: _, lastHand: __, ...bare } = table({ stacks: [26_000, FULL, FULL, FULL] });
    expect(readTable(bare)).toEqual({ ...bare, totals: { net: 6_000, lossBb: 0, rated: 0, seen: {} }, lastHand: null });
  });

  it('knows the net result before a running hand', () => {
    const dealt = deal(table({ stacks: [26_000, FULL, FULL, FULL] }), seededRng(5));
    const { totals: _, ...bare } = { ...dealt.table, script: { config: dealt.config, actions: [] } };
    expect(readTable(bare).totals.net).toBe(6_000);
  });
});

describe('the names the brain gets', () => {
  it('are those of the seats', () => {
    const now = table();
    const { config } = deal(now, seededRng(1));
    expect(profilesOf(now.bots).map(({ id }) => id)).toEqual(config.seats.map(({ id }) => id));
    expect(profilesOf(now.bots)[0].style).toBe('human');
  });
});
