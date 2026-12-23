/** Preflop charts in the form the app shows them. */
import { classCombos } from '@/poker/cards';
import { MAX_PLAYERS, positions } from '@/poker/rules';
import type { Engine, RawChart } from './engine';
import { fromEngineSeat } from './seats';
import type { ChartIndex, ChartNode } from './types';

const ALL_IN = 'a';
const TOKENS = { fold: 'f', check: 'c', call: 'c', bet: 'r', raise: 'r' } as const;

/** Charts for two players are their own; all other tables use the last positions of the largest one. */
export function chartIndexOf(engine: Engine): ChartIndex {
  const charts = engine.charts();
  const isLoaded = (players: number): boolean => charts.some((c) => (players === 2 ? c.players === 2 : c.players > 2));
  const players = Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => i + 2).filter(isLoaded);
  const depths = [...new Set(charts.map((c) => c.depth))].sort((a, b) => a - b);
  return { players, depths };
}

export function chartNodeOf(engine: Engine, players: number, depth: number, line: string): ChartNode {
  const raw = engine.chart(players, depth, line);
  if (!raw) throw new Error(`There is no chart for the line "${line}" with ${players} players and ${depth} big blinds.`);
  const list = (values: ArrayLike<number>): number[] => Array.from(values);
  return {
    players,
    depth: raw.depth,
    line,
    position: raw.seat < 0 ? null : positions(players)[fromEngineSeat(raw.seat, 0, players)],
    actions: raw.options.map(({ kind, toBb, allIn }) => ({ kind, toBb, allIn, token: allIn && kind === 'raise' ? ALL_IN : TOKENS[kind] })),
    freq: raw.freq.map(list),
    ev: raw.ev.map(list),
    reach: list(raw.reach),
    total: raw.freq.map((freq) => shareOf(raw, freq)),
  };
}

/** How often the whole range does this. */
function shareOf({ reach }: RawChart, freq: Float32Array): number {
  let [taken, all] = [0, 0];
  reach.forEach((weight, cls) => {
    const mass = weight * classCombos(cls);
    taken += mass * freq[cls];
    all += mass;
  });
  return all > 0 ? taken / all : 0;
}
