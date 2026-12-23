import { describe, expect, it } from 'vitest';
import { waitingAfter } from '../line';
import { KINDS, kindOf, plansFor } from './spots';

/** The smallest line that fits a pattern. */
const lineOf = (pattern: string) => pattern.replaceAll('R', 'r');

describe('kindOf', () => {
  it.each([
    [6, 'ff', 'first'],
    [6, 'ffrf'.slice(0, 3), 'raise'],
    [6, 'rfffff'.slice(0, 5), 'blinds'],
    [6, 'ffff', 'blinds'],
    [6, 'ffrfr', 'reraise'],
    [6, 'ffrffr', 'reraise'],
    [2, '', 'first'],
    [2, 'r', 'blinds'],
    [2, 'c', 'blinds'],
    [2, 'rr', 'reraise'],
  ] as const)('with %i players, "%s" is %s', (players, line, kind) => {
    expect(kindOf(players, line)).toBe(kind);
  });
});

describe('plansFor', () => {
  it('only plans what can be played and belongs to its kind, at every table', () => {
    for (let players = 2; players <= 8; players++) {
      for (const kind of KINDS) {
        const plans = plansFor(kind, players);
        expect(new Set(plans.map(({ pattern }) => pattern)).size, `${kind} with ${players}`).toBe(plans.length);
        for (const { pattern, weight } of plans) {
          const line = lineOf(pattern);
          expect(waitingAfter(players, line)?.length, `${pattern} with ${players}`).toBeGreaterThan(0);
          expect(kindOf(players, line), `${pattern} with ${players}`).toBe(kind);
          expect(weight).toBeGreaterThan(0);
        }
      }
    }
  });

  it('has nothing against a raise where only the blinds can meet one', () => {
    expect(plansFor('raise', 2)).toEqual([]);
    expect(plansFor('raise', 3)).toEqual([]);
    expect(plansFor('raise', 4).length).toBeGreaterThan(0);
  });
});
