import { describe, expect, it } from 'vitest';
import type { BotStyle } from '@/brain/types';
import { seededRng } from '@/poker/cards';
import { contrast, inkOn, INK_LIGHT } from '@/ui/kit/color';
import { pickBots, ROSTER, STYLES } from './bots';
import type { Bot, OpponentMix } from './types';
import { isBot } from './validate';

const SEEDS = Array.from({ length: 300 }, (_, seed) => seed);
const count = (bots: readonly Bot[], ...styles: BotStyle[]) => bots.filter((bot) => styles.includes(bot.style)).length;
const tables = (opponents: OpponentMix, players: number) => SEEDS.map((seed) => pickBots({ players, opponents }, seededRng(seed)));

describe('roster', () => {
  it('has 24 different people who are easy to tell apart', () => {
    expect(ROSTER).toHaveLength(24);
    expect(new Set(ROSTER.map((bot) => bot.id)).size).toBe(24);
    expect(new Set(ROSTER.map((bot) => bot.name[0])).size).toBe(24);
    expect(new Set(ROSTER.map((bot) => bot.blurb)).size).toBe(24);
    expect(new Set(ROSTER.flatMap((bot) => bot.colors[0])).size).toBe(24);
    for (const bot of ROSTER) {
      expect(isBot(bot)).toBe(true);
      expect(bot.name).toMatch(/^[A-Z][a-z]{2,5}$/);
      expect(bot.id).not.toBe('hero');
      expect(bot.blurb).toMatch(/^[A-Z].{10,68}\.$/);
    }
  });

  it('has white initials that read well on every colour', () => {
    for (const { colors } of ROSTER) {
      expect(inkOn(colors[0])).toBe(INK_LIGHT);
      expect(contrast(colors[0], INK_LIGHT)).toBeGreaterThan(3.3);
      expect(contrast(colors[1], INK_LIGHT)).toBeGreaterThan(7);
    }
  });

  it('describes every style', () => {
    for (const { style } of ROSTER) expect(STYLES[style].description).toMatch(/\.$/);
    expect(Object.keys(STYLES)).toHaveLength(7);
  });
});

describe('pickBots', () => {
  const MIXES: readonly OpponentMix[] = ['gto', 'adaptive', 'mixed', 'friendly'];

  it('fills every seat with a different bot, the same ones for the same seed', () => {
    for (const opponents of MIXES) {
      for (let players = 2; players <= 8; players++) {
        for (const bots of tables(opponents, players)) {
          expect(bots).toHaveLength(players - 1);
          expect(new Set(bots).size).toBe(players - 1);
          expect(bots.every((bot) => ROSTER.includes(bot))).toBe(true);
        }
        expect(tables(opponents, players)).toEqual(tables(opponents, players));
      }
    }
  });

  it('gives only balanced or only adaptive players when asked', () => {
    for (let players = 2; players <= 8; players++) {
      for (const bots of tables('gto', players)) expect(count(bots, 'gto')).toBe(players - 1);
      for (const bots of tables('adaptive', players)) expect(count(bots, 'adaptive')).toBe(players - 1);
    }
  });

  it('mixes half adaptive players with different habits', () => {
    for (let players = 2; players <= 8; players++) {
      const half = (players - 1) / 2;
      const seen = new Set<number>();
      for (const bots of tables('mixed', players)) {
        const adaptive = count(bots, 'adaptive');
        seen.add(adaptive);
        expect(Math.abs(adaptive - half)).toBeLessThanOrEqual(0.5);
        expect(count(bots, 'gto')).toBe(0);
        const habits = bots.filter((bot) => bot.style !== 'adaptive').map((bot) => bot.style);
        expect(new Set(habits).size).toBe(habits.length);
      }
      expect(seen.size).toBe(Number.isInteger(half) ? 1 : 2);
    }
  });

  it('keeps a friendly table soft', () => {
    const solid: Record<number, readonly number[]> = { 2: [0], 3: [0], 4: [1], 5: [1], 6: [1, 2], 7: [1, 2], 8: [1, 2] };
    for (let players = 2; players <= 8; players++) {
      const seen = new Set<number>();
      for (const bots of tables('friendly', players)) {
        seen.add(count(bots, 'tag'));
        expect(count(bots, 'tag') + count(bots, 'station', 'nit', 'maniac')).toBe(players - 1);
        const soft = (['station', 'nit', 'maniac'] as const).map((style) => count(bots, style));
        expect(Math.max(...soft) - Math.min(...soft)).toBeLessThanOrEqual(1);
      }
      expect([...seen].sort()).toEqual(solid[players]);
    }
  });

  it('seats everybody somewhere, and no style always in the same place', () => {
    const all = MIXES.flatMap((mix) => tables(mix, 8));
    expect(new Set(all.flat()).size).toBe(24);
    for (let seat = 0; seat < 7; seat++) {
      const adaptive = tables('mixed', 8).filter((bots) => bots[seat].style === 'adaptive').length;
      expect(adaptive / SEEDS.length).toBeGreaterThan(0.38);
      expect(adaptive / SEEDS.length).toBeLessThan(0.62);
    }
  });
});
