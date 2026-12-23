import { describe, expect, it } from 'vitest';
import { localText } from '@/store/storage';
import { FakeStorage } from '@/store/testing';
import { createMemory, NEW_MEMORY, parseMemory, type RangesMemory } from './memory';

const memory: RangesMemory = {
  view: 'drill',
  chart: { players: 3, depth: 50, line: 'fr' },
  drill: {
    setup: { players: 8, depth: 20 },
    focus: 'blinds',
    count: 7,
    streak: 2,
    record: 5,
    results: [{ kind: 'blinds', ok: true }],
    lapses: [{ players: 8, depth: 20, line: 'fffff', hand: 12, due: 9, passed: 1 }],
  },
};

describe('parseMemory', () => {
  it('reads what was written', () => {
    expect(parseMemory(JSON.parse(JSON.stringify(memory)))).toEqual(memory);
  });

  it.each([null, 3, 'x', [], {}, { chart: 1, drill: 1 }])('starts afresh with %j', (junk) => {
    expect(parseMemory(junk)).toEqual(NEW_MEMORY);
  });

  it('keeps the parts that make sense', () => {
    const { drill } = parseMemory({
      ...memory,
      drill: { ...memory.drill, streak: -4, focus: 'everything', results: [{ kind: 'raise', ok: true }, { kind: 'nonsense', ok: true }, 5], lapses: [{ ...memory.drill.lapses[0], hand: 169 }, ...memory.drill.lapses] },
    });
    expect(drill).toEqual({ ...memory.drill, streak: 0, focus: 'all', results: [{ kind: 'raise', ok: true }] });
  });
});

it('is still there after a reload', () => {
  const previous = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new FakeStorage() });
  try {
    createMemory(localText).set(memory);
    expect(createMemory(localText).get()).toEqual(memory);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: previous });
  }
});
