import { describe, expect, it } from 'vitest';
import { addUp, resultsOf, winRateOf, worthFrom, written } from './money';
import { hand, hands } from './testHands';

describe('money and luck', () => {
  it('hands with different blinds add up in big blinds or in money', () => {
    const played = [hand({ bb: 200, net: 1000 }), hand({ bb: 1000, net: -2000 })];
    const net = (units: 'bb' | 'money') => addUp(played, units, (h) => h.net);
    expect(written(net('bb'), 'bb')).toBe('+3\u00a0bb');
    expect(written(net('money'), 'money')).toBe('−$10');
  });

  it('small sums are written to the cent, large ones to the dollar or big blind', () => {
    expect([1250, -99_999, 100_050, 3_189_512].map((cents) => written(cents, 'money'))).toEqual(['+$12.50', '−$999.99', '+$1,001', '+$31,895']);
    expect([2250, -99_950, 125_040].map((sum) => written(sum, 'bb'))).toEqual(['+22.5\u00a0bb', '−999.5\u00a0bb', '+1,250\u00a0bb']);
    expect(written(1_000_000, 'money', false)).toBe('$10,000');
  });

  it('both curves start at nothing and end with everything', () => {
    const played = hands(1234, (i) => ({ net: ((i * 7919) % 2001) - 1000, expectedNet: ((i * 104_729) % 1501) - 750 }));
    const { net, expected, times } = resultsOf(played, 'money');
    expect([net[0], expected[0]]).not.toContain(Number.NaN);
    expect(net.at(-1)).toBe(addUp(played, 'money', (h) => h.net));
    expect(expected.at(-1)).toBe(addUp(played, 'money', (h) => h.expectedNet));
    expect(times).toHaveLength(net.length);
    expect(resultsOf(played.slice(0, 30), 'money').net[0]).toBe(0);
  });

  it('the uncertainty of a win rate shrinks with the root of the number of hands', () => {
    const swings = (count: number) => winRateOf(hands(count, (i) => ({ net: i % 2 === 0 ? 1800 : -1800 })))!; // 9 bb up or down
    expect(swings(400).rate).toBeCloseTo(0);
    expect(swings(400).margin / swings(1600).margin).toBeCloseTo(2, 1);
    expect(swings(400).margin).toBeCloseTo(88.2, 0);
  });

  it('hands without a big pot do not pretend to be certain', () => {
    expect(winRateOf(hands(60, () => ({ net: 100 })))!.margin).toBeGreaterThan(150);
    expect(winRateOf(hands(49))).toBeNull();
  });

  it('worth from a moment on starts with what was there before', () => {
    const points = [10, 20, 30, 40].map((time) => ({ time, worth: time * 100 }));
    expect(worthFrom(points, 25).map(({ time }) => time)).toEqual([20, 30, 40]);
    expect(worthFrom(points, 5)).toEqual(points);
    expect(worthFrom(points, 99).map(({ time }) => time)).toEqual([40]);
  });
});
