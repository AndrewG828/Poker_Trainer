import { describe, expect, it } from 'vitest';
import { columnStyle, formatAmount, formatAmountWithUnit, formatBb, formatMoney, formatPercent } from './format';

describe('formatBb', () => {
  it.each([
    [2500, '12.5'],
    [100, '0.5'],
    [20_000, '100'],
    [2510, '12.6'],
    [2509, '12.5'],
    [250_000, '1,250'],
    [1_234_567_00, '617,283.5'],
    [0, '0'],
    [10, '0.1'],
    [9, '<0.1'],
    [0.4, '<0.1'],
    [1e-9, '0'],
    [19_999, '100'],
    [-740, '−3.7'],
    [-5, '−<0.1'],
  ])('%i cents at a big blind of 200 are %s', (cents, text) => {
    expect(formatBb(cents, 200)).toBe(text);
  });

  it('can show a sign or a fixed decimal', () => {
    expect(formatBb(2500, 200, { sign: true })).toBe('+12.5');
    expect(formatBb(-740, 200, { sign: true })).toBe('−3.7');
    expect(formatBb(0, 200, { sign: true })).toBe('0');
    expect(formatBb(5, 200, { sign: true })).toBe('+<0.1');
    expect(formatBb(20_000, 200, { fixed: true })).toBe('100.0');
    expect(formatBb(0, 200, { fixed: true })).toBe('0.0');
    expect(formatBb(5, 200, { fixed: true })).toBe('<0.1');
  });
});

describe('formatMoney', () => {
  it.each([
    [125_000, '$1,250'],
    [50, '$0.50'],
    [1240, '$12.40'],
    [5, '$0.05'],
    [0, '$0'],
    [123_456_789, '$1,234,567.89'],
    [-1240, '−$12.40'],
    [-100_000, '−$1,000'],
  ])('%i cents are %s', (cents, text) => {
    expect(formatMoney(cents)).toBe(text);
  });

  it('can show a sign or fixed cents', () => {
    expect(formatMoney(1240, { sign: true })).toBe('+$12.40');
    expect(formatMoney(0, { sign: true })).toBe('$0');
    expect(formatMoney(2500, { fixed: true })).toBe('$25.00');
  });
});

describe('columnStyle', () => {
  const column = (amounts: readonly number[], units: 'bb' | 'money') => amounts.map((amount) => formatAmount(amount, { units, bb: 200 }, { sign: true, ...columnStyle(amounts, units) }));

  it('gives every amount of a column its cents as soon as one has them', () => {
    expect(column([0, -180, -200], 'money')).toEqual(['$0.00', '−$1.80', '−$2.00']);
    expect(column([0, -400, -200], 'money')).toEqual(['$0', '−$4', '−$2']);
    expect(column([99.7, 200], 'money')).toEqual(['+$1', '+$2']);
  });

  it('leaves big blinds as they are', () => {
    expect(column([0, -180, -200], 'bb')).toEqual(['0', '−0.9', '−1']);
  });
});

describe('formatAmount', () => {
  it('follows the units of the player', () => {
    expect(formatAmount(2500, { units: 'bb', bb: 200 })).toBe('12.5');
    expect(formatAmount(2500, { units: 'money', bb: 200 })).toBe('$25');
    expect(formatAmount(-2500, { units: 'money', bb: 200 }, { sign: true })).toBe('−$25');
    expect(formatAmountWithUnit(2500, { units: 'bb', bb: 200 }, { sign: true })).toBe('+12.5 bb');
    expect(formatAmountWithUnit(2500, { units: 'money', bb: 200 })).toBe('$25');
  });
});

describe('formatPercent', () => {
  it.each([
    [0, '0%'],
    [0.001, '<1%'],
    [0.005, '1%'],
    [0.314, '31%'],
    [0.5, '50%'],
    [0.994, '99%'],
    [0.996, '>99%'],
    [1, '100%'],
    [1 - 1e-12, '100%'],
    [1e-12, '0%'],
    [-0.12, '−12%'],
    [-0.001, '0%'],
  ])('%f is %s', (share, text) => {
    expect(formatPercent(share)).toBe(text);
  });
});
