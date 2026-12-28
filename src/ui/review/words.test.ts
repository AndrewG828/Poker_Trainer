import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, SpotKind } from '@/brain/types';
import { anyDecision } from '@/coach/arbitrary';
import { READ_CASES } from '@/coach/readCases';
import { reviewDecision } from '@/coach/review';
import { decision, option, villain } from '@/coach/testing';
import type { Level } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { againstOtis, goodRead, missed } from './testing';
import { advice, briefAdvice, className, formatAverage, formatAverageWithUnit, gradeWord, habitNote, situation, solutionNote, spokenAdvice } from './words';

const BB: AmountUnits = { units: 'bb', bb: 100 };
const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];
const facing = (spot: SpotKind, change: Partial<DecisionFacts> = {}) =>
  decision({ street: spot === 'vs-bet' || spot === 'vs-raise' ? 1 : 0, spot, toCall: 600, options: [option('fold', { to: 200 }), option('call', { to: 800 })], ...change });

describe('situation', () => {
  it('says where the player sits, who acts against them and up to which amount', () => {
    expect(situation(facing('vs-bet', { options: [option('fold'), option('call', { to: 600 })] }), BB)).toBe('You are on the button. Kit bets 6 bb.');
    expect(situation(facing('vs-3bet'), BB)).toBe('You are on the button. Kit re-raises to 8 bb.');
    expect(situation(facing('vs-open', { position: 'BB' }), { units: 'money', bb: 100 })).toBe('You are in the big blind. Kit raises to $8.');
  });

  it('mentions the caller in a squeeze', () => {
    expect(situation(facing('squeeze'), BB)).toBe('You are on the button. Kit raises to 8 bb and gets called.');
  });

  it('names the player who bet, not the first one in the list', () => {
    const villains = [villain({ seat: 2, name: 'Mara' }), villain({ seat: 4, name: 'Theo' })];
    expect(situation(facing('vs-bet', { villains, bettor: 4 }), BB)).toContain('Theo bets');
  });

  it('is two whole sentences for every decision', async () => {
    await fc.assert(
      fc.property(anyDecision, (facts) => {
        expect(situation(facts, BB)).toMatch(/^You are (in|on|under) the [\w+ ]+\. [A-Z][^\n]*\w\.$/);
      }),
    );
  });
});

describe('solutionNote', () => {
  const note = (change: Partial<DecisionFacts>) => solutionNote(decision({ options: [option('check', { freq: 1 })], ...change }));

  it('is honest about where the numbers come from', () => {
    expect(note({ tier: 'solver' })).toMatch(/^Solved for two players/);
    expect(note({ tier: 'multiway', opponents: 2 })).toMatch(/approximation: with three players/);
    expect(note({ tier: 'estimate' })).toMatch(/rough estimate/);
    expect(note({ tier: 'none' })).toMatch(/nothing was solved/);
  });

  it('does not blame the two players who are left for a street that began with more', () => {
    expect(note({ tier: 'multiway', opponents: 1 })).toBe('A good approximation: this street began with more than two players.');
  });

  it('knows that charts before the flop are better than their mark', () => {
    expect(note({ tier: 'multiway', street: 0 })).toMatch(/solved charts/);
    expect(note({ tier: 'estimate', street: 0 })).toMatch(/rough estimate/);
  });
});

describe('habitNote', () => {
  const note = (change: Partial<DecisionFacts>) => habitNote({ facts: decision({ options: [option('check', { freq: 1 })], ...change }) });

  it('names the bot that plays its own way, as far as it is known which one', () => {
    expect(note({ offPolicy: false })).toBeNull();
    expect(note({ offPolicy: true })).toMatch(/^Kit has habits/);
    expect(note({ offPolicy: true, villains: [villain(), villain({ seat: 2 })] })).toMatch(/^At least one opponent/);
  });

  it('leaves out the numbers that are about these very players', () => {
    expect(habitNote(missed())).toBe('The numbers assume balanced play, except those under “Against Otis”.');
  });
});

describe('gradeWord', () => {
  it('praises what is only right against these players for the read, unless it is worth no more than balanced play', () => {
    expect(gradeWord(goodRead())).toBe('Good read');
    const facts = againstOtis(2);
    const reads = facts.reads && { ...facts.reads, options: facts.reads.options.map((o, i) => (i === 1 ? { ...o, ev: 978 } : o)) };
    expect(gradeWord({ ...goodRead(), facts: { ...facts, reads } })).toBe('Good');
    expect(gradeWord({ ...goodRead(), verdict: { ...goodRead().verdict, read: undefined } })).toBe('Good');
  });
});

describe('advice', () => {
  const note = (headline: string) => ({ who: 'Otis', headline });

  it('makes one sentence of the player and the headline', () => {
    expect(advice(note('Leave out the bluff'))).toBe('Against Otis: leave out the bluff');
    expect(advice(note('Fold: they have it'))).toBe('Against Otis: fold, they have it');
    expect(advice(note('AK is ahead: raise'))).toBe('Against Otis: AK is ahead, raise');
  });

  it('can lose the reason, never the play', () => {
    expect(briefAdvice(note('Leave out the bluff'))).toBe('Against Otis: leave out the bluff');
    expect(briefAdvice(note('Fold: they have it'))).toBe('Against Otis: fold');
    const headlines = READ_CASES.flatMap(({ facts }) => LEVELS.flatMap((level) => reviewDecision(facts, level).reads ?? []));
    for (const reads of headlines.filter(({ headline }) => headline.includes(':'))) {
      expect(briefAdvice(reads)).toMatch(/^Against [^:]+: (fold|check|call|bet|raise|re-raise)$/);
    }
  });

  it('is read aloud with what it is worth, unless that is nothing', () => {
    const { reads } = missed();
    expect(reads && spokenAdvice(reads, 190, BB)).toBe('Against Otis: bet bigger. Gains about 1.9 bb');
    expect(reads && spokenAdvice(reads, 0, BB)).toBe('Against Otis: bet bigger');
  });
});

describe('formatAverage', () => {
  it('promises no more than tenths of a big blind, in money as well', () => {
    expect(formatAverage(1976, { units: 'money', bb: 100 }, { sign: true })).toBe('+$19.80');
    expect(formatAverage(35_750, { units: 'money', bb: 1000 })).toBe('$358');
    expect(formatAverageWithUnit(1976, { units: 'bb', bb: 100 })).toBe('19.8 bb');
  });

  it('rounds a loss as it rounds the same win, so a row and its headline agree', () => {
    for (const units of ['bb', 'money'] as const) {
      expect(formatAverage(-6350, { units, bb: 1000 })).toBe(`−${formatAverage(6350, { units, bb: 1000 })}`);
    }
    expect(formatAverage(-4, BB, { sign: true })).toBe('0');
    // The engine's value of a play, and the cost that the verdict made of it.
    expect(formatAverage(-149.97, { units: 'bb', bb: 200 })).toBe(`−${formatAverage(150, { units: 'bb', bb: 200 })}`);
  });
});

it('promises no better hand once all cards are out', () => {
  expect([className('nothing', 2), className('nothing', 3), className('set', 3)]).toEqual(['Nothing yet', 'Nothing', 'Set']);
});
