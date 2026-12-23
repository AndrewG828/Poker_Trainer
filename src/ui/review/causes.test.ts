import { describe, expect, it } from 'vitest';
import type { DecisionFacts, ReadOption } from '@/brain/types';
import { READ_CASES } from '@/coach/readCases';
import { reviewDecision } from '@/coach/review';
import { decision, option, villain } from '@/coach/testing';
import type { ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { asPlayed, causesOf } from './causes';
import { playsOf } from './plays';
import { realPlays } from './reads';
import { againstOtis, goodRead, missed } from './testing';

const BB: AmountUnits = { units: 'bb', bb: 100 };
const causes = (d: ReviewedDecision) => causesOf(d, realPlays(d, playsOf(d, BB)) ?? []);
const told = (d: ReviewedDecision) => causes(d).map((cause) => [cause.what, 'bet' in cause ? cause.bet.label : null, cause.was, cause.is]);
const kinds = (d: ReviewedDecision) => causes(d).map(({ what }) => what);

/** Words without a number. */
const SILENT = 'Otis changes something here.';
/** The decision with these words, and with this as the best play against Otis. */
const noted = (facts: DecisionFacts, best: number, body = SILENT): ReviewedDecision => ({
  ...reviewDecision(facts, 'standard'),
  reads: { best, gainBb: 0, who: 'Otis', headline: 'Same play', body },
});

const answers = (fold: number, equityWhenCalled: number): Pick<ReadOption, 'response'> => ({ response: { fold, equityWhenCalled, equityWhenFolded: 0.7, raise: 0.02 } });

describe('causesOf', () => {
  it('names what is behind the advice, about the bet that explains it', () => {
    expect(told(noted(againstOtis(1), 2))).toEqual([
      ['folds', 'Bet 9', 0.45, 0.12],
      ['called', 'Bet 9', 0.45, 0.62],
    ]);
    // All-in would lose 52 bb: that is why a check is better.
    expect(told(noted(againstOtis(3), 0))).toEqual([
      ['folds', 'All-in 97', 0.7, 0.55],
      ['chance', null, 0.6, 0.72],
    ]);
  });

  it('stays with the recommended bet where another one loses more', () => {
    const { reads, ...facts } = againstOtis(1);
    const worse = reads && { ...reads, options: reads.options.map((o, i) => (i === 1 ? { ...o, ev: 100 } : o)) };
    expect(told(noted({ ...facts, reads: worse }, 2))[0]).toEqual(['folds', 'Bet 9', 0.45, 0.12]);
  });

  it('follows the words, even to a smaller difference and to a bet that nobody recommends', () => {
    expect(told(noted(againstOtis(1), 2, 'Otis holds weaker hands here: you had 72% against them, not 60%.'))[1]).toEqual(['chance', null, 0.6, 0.72]);
    expect(told(noted(againstOtis(0), 0, 'Otis folds to an all-in 55% of the time, not 70%.'))[0]).toEqual(['folds', 'All-in 97', 0.7, 0.55]);
    // A good read has its reason in the text of the decision. The note only says what it is worth.
    const read = goodRead();
    expect(kinds({ ...read, text: { ...read.text, body: 'Balanced play bets 4 bb here, but Otis has less: you had 72% against them, not 60%.' } })).toContain('chance');
  });

  it('is about the best bet where everybody agrees on a check, if there is anything to say about it', () => {
    const { options, reads, ...facts } = againstOtis(0);
    const agreed = { ...facts, options: options.map((o) => (o.action.kind === 'check' ? { ...o, ev: 700 } : o)) };
    expect(reviewDecision(agreed, 'standard').verdict.best).toBe(0);
    expect(told(noted({ ...agreed, reads }, 0))).toEqual([
      ['folds', 'Bet 9', 0.45, 0.12],
      ['called', 'Bet 9', 0.45, 0.62],
    ]);
    const alike = reads && { ...reads, equity: 0.6, options: reads.options.map((o, i) => (i === 2 ? { ...o, ...answers(0.43, 0.46) } : o)) };
    expect(told(noted({ ...agreed, reads: alike }, 0))).toEqual([]);
  });

  describe('with a bet to call', () => {
    const facing = decision({
      street: 2,
      pot: 1000,
      toCall: 500,
      equity: 0.44,
      chosen: 1,
      villains: [villain({ name: 'Otis' })],
      options: [option('fold'), option('call', { ev: 160, freq: 1 }), option('raise', { to: 1500, ev: -90, response: { fold: 0.5, equityWhenCalled: 0.3 } })],
      reads: {
        players: [{ seat: 1, style: 'nit' }],
        equity: 0.36,
        options: [
          { freq: 1, ev: 0, noise: 0, response: null },
          { freq: 0, ev: 10, noise: 0, response: null },
          { freq: 0, ev: -320, noise: 0, ...answers(0.3, 0.2) },
        ],
      },
    });

    it('shows what the hand plays like instead of its win chance, but only where the words speak of that', () => {
      expect(told(noted(facing, 0, 'This hand plays like 34% against them, not 44%, and you needed 33%.'))).toEqual([['likes', null, 0.44, 0.34]]);
      expect(told(noted(facing, 0, 'You had 36% here, not 44%, and needed 33%.'))).toEqual([['chance', null, 0.44, 0.36]]);
    });

    it('says nothing about a raise that is not in question', () => {
      expect(kinds(noted(facing, 0))).toEqual(['chance']);
      // Where everybody agrees on the call, the fold is the better of the two others.
      expect(kinds(noted(facing, 1))).toEqual(['chance']);
    });
  });

  it('leaves out what hardly changes, but says so where nothing does', () => {
    const { reads, ...facts } = againstOtis(1);
    const about = (fold: number, equityWhenCalled: number, equity: number) =>
      kinds(noted({ ...facts, reads: reads && { ...reads, equity, options: reads.options.map((o, i) => (i === 1 ? { ...o, ...answers(fold, equityWhenCalled) } : o)) } }, 1));
    expect(about(0.1, 0.46, 0.63)).toEqual(['folds']);
    expect(about(0.42, 0.2, 0.8)).toEqual(['called', 'chance']);
    expect(about(0.4, 0.45, 0.6)).toEqual(['folds']);
  });

  it('does not set a lower win chance beside a play that earns more, unless the words explain it', () => {
    const { reads, ...facts } = againstOtis(1);
    const having = (equity: number) => ({ ...facts, reads: reads && { ...reads, equity, options: reads.options.map((o, i) => (i === 2 ? { ...o, ...answers(0.12, 0.47) } : o)) } });
    expect(kinds(noted(having(0.75), 2))).toEqual(['folds', 'chance']);
    expect(kinds(noted(having(0.45), 2))).toEqual(['folds']);
    expect(kinds(noted(having(0.45), 2, 'Otis has more here: you had 45% against them, not 60%.'))).toEqual(['folds', 'chance']);
  });

  it('keeps to itself what nobody can know: who folds to a first raise in a rough estimate', () => {
    const guess = missed();
    expect(kinds({ ...guess, facts: { ...guess.facts, spot: 'open', tier: 'estimate' } })).toEqual(['called', 'chance']);
  });

  it('shows both numbers of every comparison that the coach makes', () => {
    for (const { situation, facts } of READ_CASES) {
      const d = reviewDecision(facts, 'standard');
      const words = `${d.verdict.read ? d.text.body : ''} ${d.reads?.body ?? ''}`;
      const shown = causes(d).map(({ was, is }) => `${Math.round(100 * is)}, not ${Math.round(100 * was)}`);
      for (const [, is, was] of words.matchAll(/(\d+)%(?!-)[^%]*, not (\d+)%/g)) expect(shown, situation).toContain(`${is}, not ${was}`);
    }
  });
});

describe('asPlayed', () => {
  const played = (d: ReviewedDecision) => asPlayed(d, playsOf(d, BB));

  it('measures the price with the hands and folds of these players', () => {
    const { facts, price } = played(goodRead());
    expect(facts.equity).toBe(0.72);
    expect(price).toMatchObject({ kind: 'bet', folds: 0.12 });
    const balanced = reviewDecision(againstOtis(1, { reads: null }), 'standard');
    expect(played(balanced)).toBe(balanced);
  });

  it('gives the price of the bet that the words are about, not of the best one', () => {
    const check: ReviewedDecision = { ...goodRead(), facts: againstOtis(0) };
    const says = (body: string) => played({ ...check, text: { ...check.text, body }, reads: check.reads && { ...check.reads, body: '' } });
    expect(says('Balanced play bets here, but Otis calls far too much: they fold to that 5% of the time, not 40%.').price).toMatchObject({ folds: 0.05 });
    expect(says('Balanced play bets here, but Otis calls far too much.').price).toMatchObject({ folds: 0.12 });
    expect(says('Balanced play bets here, but Otis calls far too much: they fold to that 5% of the time, not 40%.').facts.chosen).toBe(0);
  });

  it('never contradicts what the coach says about a good read', () => {
    const reads = READ_CASES.map(({ situation, facts }) => ({ situation, d: reviewDecision(facts, 'standard') })).filter(({ d }) => d.verdict.read);
    const about = reads.flatMap(({ situation, d }) => {
      const { price } = played(d);
      const [, folds] = /folds? to [^%]*?(\d+)% of the time/.exec(d.text.body) ?? [];
      return price?.kind === 'bet' && folds ? [{ situation, folds, shown: String(Math.round(100 * price.folds)) }] : [];
    });
    expect(about.length).toBeGreaterThan(0);
    for (const { situation, folds, shown } of about) expect(shown, situation).toBe(folds);
  });
});
