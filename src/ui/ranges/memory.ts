/** What this screen remembers between visits: what was open, and how the drill is going. */
import type { Line } from '@/brain/types';
import { createStore, type Store } from '@/store/createStore';
import { createSlot, localText, type TextArea } from '@/store/storage';
import { isCount, isFlag, isInteger, isNumber, isRecord, isText, oneOf } from '@/store/validate';
import { CLASS_COUNT } from '@/poker/cards';
import { FIRST_SETUP, type Setup, type View } from './address';
import { type DrillLog, type Focus, type Lapse, NEW_LOG, type Result } from './drill/log';
import type { Kind } from './drill/spots';

export interface RangesMemory {
  readonly view: View;
  readonly chart: Setup & { readonly line: Line };
  readonly drill: DrillLog;
}

export const NEW_MEMORY: RangesMemory = { view: 'charts', chart: { ...FIRST_SETUP, line: '' }, drill: NEW_LOG };

const isKind = oneOf<Kind>({ first: true, raise: true, blinds: true, reraise: true });
const isFocus = oneOf<Focus>({ all: true, first: true, raise: true, blinds: true, reraise: true });
const isLine = (value: unknown): value is Line => isText(value) && /^[fcra]*$/.test(value);

function readSetup(value: unknown): Setup | null {
  if (!isRecord(value)) return null;
  const { players, depth } = value;
  return isInteger(players) && players >= 2 && players <= 8 && isNumber(depth) && depth > 0 ? { players, depth } : null;
}

const listOf = <T>(value: unknown, read: (entry: unknown) => T | null): readonly T[] =>
  Array.isArray(value) ? value.map(read).filter((entry) => entry !== null) : [];

const readResult = (value: unknown): Result | null =>
  isRecord(value) && isKind(value.kind) && isFlag(value.ok) ? { kind: value.kind, ok: value.ok } : null;

function readLapse(value: unknown): Lapse | null {
  const setup = readSetup(value);
  if (!setup || !isRecord(value)) return null;
  const { line, hand, due, passed } = value;
  if (!isLine(line) || !isCount(hand) || hand >= CLASS_COUNT || !isCount(due) || !isCount(passed)) return null;
  return { ...setup, line, hand, due, passed };
}

/** Keeps every part that makes sense and starts the others afresh. */
export function parseMemory(data: unknown): RangesMemory {
  const { view, chart, drill } = isRecord(data) ? data : {};
  const log = isRecord(drill) ? drill : {};
  const place = readSetup(chart);
  const count = (value: unknown): number => (isCount(value) ? value : 0);
  return {
    view: view === 'drill' ? 'drill' : 'charts',
    chart: place ? { ...place, line: isRecord(chart) && isLine(chart.line) ? chart.line : '' } : NEW_MEMORY.chart,
    drill: {
      setup: readSetup(log.setup) ?? NEW_LOG.setup,
      focus: isFocus(log.focus) ? log.focus : NEW_LOG.focus,
      count: count(log.count),
      streak: count(log.streak),
      record: count(log.record),
      results: listOf(log.results, readResult),
      lapses: listOf(log.lapses, readLapse),
    },
  };
}

export function createMemory(text: TextArea): Store<RangesMemory> {
  const slot = createSlot(text, { key: 'ranges', version: 1, parse: parseMemory });
  const store = createStore(slot.read() ?? NEW_MEMORY);
  const set = (next: RangesMemory) => {
    if (next === store.get()) return;
    slot.write(next);
    store.set(next);
  };
  // Another tab may have gone on with the drill, or a backup has taken the place of everything.
  slot.watch(() => store.set(slot.read() ?? NEW_MEMORY));
  return { ...store, set, update: (change) => set(change(store.get())) };
}

export const memory: Store<RangesMemory> = createMemory(localText);
