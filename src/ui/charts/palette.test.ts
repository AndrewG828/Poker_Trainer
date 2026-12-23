import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ChartNode } from '@/brain/types';
import { contrast, INK_DARK, INK_LIGHT, inkOn, READABLE } from '@/ui/kit/color';
import { ACTION_COLORS, actionColor, GRADE_COLORS, GRADE_ORDER, gridColor, rangeFromChart } from './palette';

const css = readFileSync(new URL('../../styles/tokens.css', import.meta.url), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1]?.toUpperCase();

describe('chart colours', () => {
  it('are the ones of tokens.css', () => {
    const { fold, check, betS, betM, betL, allin } = ACTION_COLORS;
    expect({ fold, check, 'bet-s': betS, 'bet-m': betM, 'bet-l': betL, allin }).toEqual(
      Object.fromEntries(['fold', 'check', 'bet-s', 'bet-m', 'bet-l', 'allin'].map((name) => [name, token(name)])),
    );
    for (const grade of GRADE_ORDER) expect(GRADE_COLORS[grade]).toBe(token(grade));
    expect([INK_DARK, INK_LIGHT]).toEqual([token('ink-dark'), token('ink-light')]);
  });

  it('carry a readable label, in a grid as well', () => {
    for (const color of Object.values(ACTION_COLORS)) {
      const muted = gridColor({ label: '', color, quiet: true });
      for (const fill of [color, muted]) expect(contrast(fill, inkOn(fill, READABLE))).toBeGreaterThan(READABLE);
    }
  });
});

describe('actionColor', () => {
  const bet = (potShare: number, allIn = false) => actionColor({ kind: 'bet', allIn, potShare });

  it('gets darker with the size of the bet', () => {
    expect([0.33, 0.4, 0.41, 0.9, 0.91, 1.5].map((share) => bet(share))).toEqual(
      (['betS', 'betS', 'betM', 'betM', 'betL', 'betL'] as const).map((key) => ACTION_COLORS[key]),
    );
    expect(bet(0.2, true)).toBe(ACTION_COLORS.allin);
  });

  it('has one colour for call and check, all-in or not', () => {
    expect(actionColor({ kind: 'call', allIn: true })).toBe(ACTION_COLORS.check);
    expect(actionColor({ kind: 'check', allIn: false })).toBe(ACTION_COLORS.check);
    expect(actionColor({ kind: 'fold', allIn: false })).toBe(ACTION_COLORS.fold);
  });
});

describe('rangeFromChart', () => {
  const hands = (value: number) => Array.from({ length: 169 }, () => value);
  const node: ChartNode = {
    players: 6,
    depth: 100,
    line: '' as ChartNode['line'],
    position: 'BTN',
    actions: [
      { kind: 'fold', toBb: 0, allIn: false, token: 'f' },
      { kind: 'call', toBb: 2.5, allIn: false, token: 'c' },
      { kind: 'raise', toBb: 8.25, allIn: false, token: 'r' },
      { kind: 'raise', toBb: 100, allIn: true, token: 'a' },
    ],
    freq: [hands(0.4), hands(0.3), hands(0.2), hands(0.1)],
    ev: [hands(0), hands(1), hands(2), hands(3)],
    reach: hands(1),
    total: [0.4, 0.3, 0.2, 0.1],
  };
  const range = rangeFromChart(node);

  it('goes from aggressive to passive and keeps every number with its action', () => {
    expect(range.actions.map((a) => a.label)).toEqual(['All-in', 'Raise 8.3', 'Call', 'Fold']);
    expect(range.shares).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(range.freq.map((row) => row[0])).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(range.source).toEqual([3, 2, 1, 0]);
  });

  it('says "Call" for a call, even with the last chips', () => {
    const facingJam = rangeFromChart({
      ...node,
      actions: [
        { kind: 'fold', toBb: 0, allIn: false, token: 'f' },
        { kind: 'call', toBb: 10, allIn: true, token: 'c' },
      ],
      freq: node.freq.slice(0, 2),
      total: [0.6, 0.4],
    });
    expect(facingJam.actions.map(({ label, color }) => [label, color])).toEqual([
      ['Call', ACTION_COLORS.check],
      ['Fold', ACTION_COLORS.fold],
    ]);
  });

  it('gives every action its colour and mutes the folds', () => {
    expect(range.actions.map((a) => a.color)).toEqual([ACTION_COLORS.allin, ACTION_COLORS.betM, ACTION_COLORS.check, ACTION_COLORS.fold]);
    expect(range.actions.map((a) => a.quiet ?? false)).toEqual([false, false, false, true]);
  });
});
