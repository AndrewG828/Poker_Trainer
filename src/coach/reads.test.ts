import { describe, expect, it } from 'vitest';
import type { BotStyle, DecisionFacts } from '@/brain/types';
import { against } from './readCases';
import { asTheyPlay } from './reads';
import { reviewDecision } from './review';
import { change, facing, open } from './testCases';
import { villain } from './testing';

/** A bet of half the pot on the river that balanced play folds to and calls with some hand or other. */
const betting = (fold: number, called: number, did: 'quiet' | 'bet' = 'quiet'): DecisionFacts =>
  open({ street: 3, pot: 1200, had: 0.5, quiet: 0.5, did, bet: { to: 600, fold, called } });
const calling = (had: number, did: 'quiet' | 'fold' = 'fold'): DecisionFacts => facing({ street: 3, pot: 1800, toCall: 600, had, did });

describe('asTheyPlay', () => {
  it('puts the numbers of these players in the place of the balanced ones, and leaves all else', () => {
    const facts = against('nit', calling(0.38), { had: 0.14 });
    const real = asTheyPlay(facts)!;
    expect(real.equity).toBe(0.14);
    expect(real.options.map((o) => o.ev)).toEqual(facts.reads!.options.map((o) => o.ev));
    expect({ ...real, equity: 0, options: [] }).toEqual({ ...facts, equity: 0, options: [] });
  });

  it('is nothing without them', () => {
    const facts = against('nit', calling(0.38), { had: 0.14 });
    expect(asTheyPlay(calling(0.38))).toBeNull();
    expect(asTheyPlay({ ...facts, tier: 'none' })).toBeNull();
    expect(asTheyPlay({ ...facts, reads: { ...facts.reads!, options: [] } })).toBeNull();
  });
});

describe('numbers that no habit explains', () => {
  const isBelieved = (styles: BotStyle | readonly BotStyle[], facts: DecisionFacts, real: Parameters<typeof against>[2]): boolean => asTheyPlay(against(styles, facts, real)) !== null;
  const answer = (fold: number, called: number): Parameters<typeof against>[2] => ({ answers: [{ fold, called }] });

  it('are folds and good calls of people who play on with too many hands', () => {
    for (const style of ['station', 'maniac', 'lag'] as const) {
      expect(isBelieved(style, betting(0.22, 0.5), answer(0.62, 0.5))).toBe(false);
      expect(isBelieved(style, betting(0.4, 0.8), answer(0.4, 0.3))).toBe(false);
      // The other way there is no limit, and somewhat against it is possible.
      expect(isBelieved(style, betting(0.7, 0.2), answer(0.05, 0.9))).toBe(true);
      expect(isBelieved(style, betting(0.4, 0.6), answer(0.6, 0.45))).toBe(true);
    }
  });

  it('are bad calls of people who wait for good hands', () => {
    for (const style of ['nit', 'tag'] as const) {
      expect(isBelieved(style, betting(0.4, 0.13), answer(0.5, 0.71))).toBe(false);
      expect(isBelieved(style, betting(0.4, 0.8), answer(0.95, 0.2))).toBe(true);
      // Once they have shown strength they fold less than anybody else.
      expect(isBelieved(style, betting(0.52, 0.1), answer(0.03, 0.08))).toBe(true);
    }
  });

  it('are bluffs of a nit, and a maniac who waits for a good hand', () => {
    expect(isBelieved('nit', calling(0.2), { had: 0.5 })).toBe(false);
    expect(isBelieved('nit', calling(0.4), { had: 0.05 })).toBe(true);
    expect(isBelieved('maniac', calling(0.5), { had: 0.2 })).toBe(false);
    expect(isBelieved('maniac', calling(0.3), { had: 0.62 })).toBe(true);
    // A station gets to the end with anything, and then some of it is bet.
    expect(isBelieved('station', calling(0.2), { had: 0.5 })).toBe(true);
    // What others do says nothing about somebody else's bet.
    expect(isBelieved(['gto', 'nit'], calling(0.2), { had: 0.5 })).toBe(true);
  });

  it('are win chances that turn round, whoever it is', () => {
    for (const style of ['station', 'maniac', 'lag', 'nit', 'tag'] as const) {
      expect(isBelieved(style, betting(0.4, 0.5), { had: 0.95 })).toBe(false);
      expect(isBelieved(style, betting(0.4, 0.5), { had: 0.05 })).toBe(false);
    }
  });

  it('are none where both kinds of players answer, or hardly anybody ever calls', () => {
    const both = (fold: number, called: number): DecisionFacts => change(betting(fold, called), { opponents: 2, villains: [villain({ seat: 1 }), villain({ seat: 2 })] });
    expect(isBelieved(['station', 'nit'], both(0.22, 0.8), answer(0.62, 0.3))).toBe(true);
    expect(isBelieved(['station', 'nit'], both(0.4, 0.13), answer(0.5, 0.71))).toBe(true);
    expect(isBelieved(['station', 'maniac'], both(0.22, 0.8), answer(0.62, 0.8))).toBe(false);
    expect(isBelieved('station', betting(0.98, 0.9), answer(0.9, 0.2))).toBe(true);
    expect(isBelieved('nit', betting(0.9, 0.1), answer(0.98, 0.9))).toBe(true);
  });

  it('are raises before the flop that suddenly win many times the pot', () => {
    // Ace-jack suited behind a raise and a call at 100 bb. Someone who calls too much does not make a raise worth 43 bb.
    const squeeze = (ev: number): boolean =>
      isBelieved(
        'station',
        facing({ street: 0, spot: 'squeeze', pot: 650, toCall: 250, had: 0.45, did: 'quiet', opponents: 2, villains: [villain({ seat: 1 }), villain({ seat: 2 })], bet: { to: 1000, fold: 0.56, called: 0.45, ev: 120 } }),
        { answers: [{ fold: 0.02, called: 0.59, ev }] },
      );
    expect(squeeze(4290)).toBe(false);
    expect(squeeze(900)).toBe(true);
    // In a large pot as many big blinds are nothing special.
    const fourBet = facing({ street: 0, spot: 'vs-3bet', pot: 2000, toCall: 1000, had: 0.6, did: 'quiet', bet: { to: 3000, fold: 0.5, called: 0.6, ev: 1700 } });
    expect(isBelieved('station', fourBet, { answers: [{ fold: 0.05, called: 0.7, ev: 2900 }] })).toBe(true);
    // After the flop everything hangs on what they call with.
    expect(isBelieved('station', betting(0.4, 0.5), { answers: [{ fold: 0.4, called: 0.6, ev: 1900 }] })).toBe(true);
  });

  it('excuse nothing, advise nothing and are not told', () => {
    // Three kings are checked: they say that a maniac would call with better hands only.
    const checked = against('maniac', betting(0.3, 0.97), { ...answer(0.7, 0.4), had: 0.6 });
    expect(reviewDecision(checked, 'standard')).toMatchObject({ verdict: { free: false }, reads: null });
    expect(reviewDecision(checked, 'standard').verdict.read).toBeUndefined();
    // And that a station would give up a pot that nobody else gives up.
    const bluff = against('station', betting(0.22, 0.05), answer(0.95, 0.05));
    expect(reviewDecision(bluff, 'standard').reads).toBeNull();
    expect(reviewDecision(change(bluff, { chosen: -1 }), 'standard').reads).toBeNull();
  });
});
