/** What the facts mean: the same definitions as in `src/brain`, checked where a text would become wrong. */
import { describe, expect, it } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { fixture } from './fixtures';
import { gapTolerance, verdict } from './grade';
import { against } from './phrases';
import { reviewDecision } from './review';
import { anyTwoFolds, readSpot, type Spot } from './spot';
import { decision, hole, option, villain } from './testing';

const spotOf = (facts: DecisionFacts): Spot => readSpot(facts, verdict(facts, 'standard'), 'standard');
const textOf = (facts: DecisionFacts) => reviewDecision(facts, 'standard').text;

/** An offsuit hand that calls a raise to 2.5 bb although it should not. */
const coldCall = (extra: Partial<DecisionFacts>): DecisionFacts =>
  decision({
    street: 0,
    spot: 'vs-open',
    pot: 400,
    toCall: 250,
    hole: hole('KdTc'),
    equity: 0.42,
    options: [option('fold', { freq: 1 }), option('call', { to: 250, ev: -60 })],
    chosen: 1,
    ...extra,
  });

describe('the money left after a call', () => {
  /** A flush draw on the turn against a bet of 10 bb. `behind` is what the opponent still has. */
  const draw = (behind: number): DecisionFacts =>
    decision({
      street: 2,
      board: [...fixture('draw-call').board],
      hole: fixture('draw-call').hole,
      villains: fixture('draw-call').villains,
      pot: 2000,
      toCall: 1000,
      stack: 9000,
      effective: 1000 + behind,
      equity: 0.2,
      next: { outs: 9, hit: 9 / 46, danger: 0, volatility: 0.3 },
      options: [option('fold', { freq: 1 }), option('call', { to: 1000, ev: -250 })],
      chosen: 1,
    });

  it('is what the shorter of the two still has, without the call itself', () => {
    expect(spotOf(draw(8000)).leftAfterCall).toBe(8000);
    expect(spotOf(draw(500)).leftAfterCall).toBe(500);
    expect(spotOf(draw(0)).leftAfterCall).toBe(0);
  });

  it('decides what a draw can still win', () => {
    expect(textOf(draw(500))).toMatchObject({ id: 'DRAW_NOT_PAID' });
    expect(textOf(draw(500)).body).toMatch(/only 5\u00a0bb/i);
    expect(textOf(draw(0)).body).toMatch(/nothing/i);
  });
});

describe('the win chance before the flop', () => {
  const rivals = (beaten: number) => [
    villain({ beaten }),
    villain({ seat: 2, name: 'Mara', position: 'SB' }),
    villain({ seat: 3, name: 'Theo', position: 'BB' }),
  ];

  it('is against the raiser alone as long as nobody else is in by choice', () => {
    expect(against(spotOf(coldCall({ villains: rivals(0.42), behind: 2 })))).toBe('against the hands Kit raises here');
    expect(against(spotOf(coldCall({ villains: rivals(0.55), behind: 2 })))).toBe('against the players already in');
    expect(against(spotOf(fixture('cold-call')))).toBe('against the hands Nils raises here');
    expect(against(spotOf(fixture('squeeze-missed')))).toBe('against the players already in');
  });

  it('counts everybody after it', () => {
    const facts = coldCall({ street: 1, spot: 'vs-bet', villains: rivals(0.42) });
    expect(against(spotOf(facts))).toBe('against three opponents');
  });

  it('is good enough to raise limpers only against those who have limped', () => {
    const versusLimpers = (equity: number, behind: number): DecisionFacts =>
      coldCall({
        spot: 'vs-limp',
        villains: rivals(0.5),
        behind,
        equity,
        bettor: -1,
        options: [
          option('fold'),
          option('call', { to: 100, ev: 10 }),
          option('raise', { to: 450, freq: 1, ev: 60, response: { fold: 0.1, equityWhenCalled: 0.4 } }),
        ],
      });
    // One limper and both blinds to come: 45% is not ahead of anybody.
    expect(textOf(versusLimpers(0.45, 2)).id).not.toBe('RAISE_LIMPERS');
    expect(textOf(versusLimpers(0.6, 2))).toMatchObject({ id: 'RAISE_LIMPERS' });
    expect(textOf(versusLimpers(0.6, 2)).body).toMatch(/60% against one of them/);
    expect(textOf(versusLimpers(0.45, 0)).body).toMatch(/45% against three of them/);
  });
});

describe('a raise that works with any two cards', () => {
  const versusReraise = (raiser: 'BTN' | 'SB' | 'BB', to: number, blinds: number): number => {
    const facts = coldCall({
      spot: 'vs-3bet',
      pot: 250 + to + blinds,
      toCall: to - 250,
      options: [option('fold', { to: 250 }), option('call', { to })],
      villains: [villain({ position: raiser })],
    });
    return anyTwoFolds(facts, facts.villains[0]);
  };

  it('has to win back what it cost', () => {
    // Everybody else has folded, and the blind of the raiser was in the pot already.
    expect(versusReraise('BTN', 850, 150)).toBeCloseTo(850 / (850 + 400), 6);
    expect(versusReraise('SB', 1100, 100)).toBeCloseTo(1050 / (1050 + 400), 6);
    expect(versusReraise('BB', 1100, 50)).toBeCloseTo(1000 / (1000 + 400), 6);
  });
});

describe('a preflop chart', () => {
  const loose = (tier: DecisionFacts['tier'], loss: number): DecisionFacts => {
    const facts = fixture('open-loose');
    const options = facts.options.map((o, i) => ({ ...o, noise: 3, ev: i === facts.chosen ? -loss : o.ev }));
    return { ...facts, tier, options };
  };

  it('is trusted as far as its own noise says', () => {
    const chart = loose('multiway', 15);
    expect(gapTolerance(chart, chart.options[0], chart.options[1])).toBeCloseTo(2.33 * Math.hypot(0.03, 0.03), 6);
    const flop = { ...chart, street: 1 as const };
    expect(gapTolerance(flop, flop.options[0], flop.options[1])).toBeCloseTo(2 * 2.33 * Math.hypot(0.03, 0.03), 6);
  });

  it('does not excuse a loose open, and gets no warning of its own', () => {
    for (const loss of [15, 40]) {
      expect(verdict(loose('multiway', loss), 'standard')).toEqual(verdict(loose('solver', loss), 'standard'));
      expect(textOf(loose('multiway', loss))).toEqual(textOf(loose('solver', loss)));
    }
    expect(verdict(loose('multiway', 15), 'standard').grade).toBe('inaccuracy');
    expect(textOf(loose('estimate', 100)).points[0]).toMatch(/simplified model/);
  });

  it('keeps the harshest word for losses beyond its possible errors', () => {
    expect(verdict(loose('solver', 150), 'standard').grade).toBe('blunder');
    expect(verdict(loose('multiway', 150), 'standard').grade).toBe('mistake');
    expect(verdict(loose('multiway', 200), 'standard').grade).toBe('blunder');
  });
});

describe('several opponents', () => {
  const three = [villain({ beaten: 0.42 }), villain({ seat: 2, name: 'Mara', position: 'SB' })];

  it('make nobody the first to act on every street', () => {
    const points = (extra: Partial<DecisionFacts>): string => textOf(coldCall({ position: 'CO', inPosition: false, ...extra })).points.join(' ');
    expect(points({})).toMatch(/You act first on every later street/);
    expect(points({ villains: three })).toMatch(/You do not have the last word on later streets/);
    expect(points({ villains: three })).not.toMatch(/act first/);
  });

  it('are not compared by their strongest hands, because the facts know only one of them', () => {
    const facts = fixture('multiway-bluff');
    expect(textOf(facts).points.join(' ')).toMatch(/of it is a big favourite\./);
    expect(textOf(fixture('continuation-bet')).points.join(' ')).not.toMatch(/of it is a big favourite\./);
  });
});

describe('a call from the small blind', () => {
  const call = (behind: number): DecisionFacts =>
    coldCall({
      position: 'SB',
      inPosition: false,
      behind,
      pot: 400,
      toCall: 200,
      villains: behind > 0 ? [villain({ beaten: 0.42, position: 'BTN' }), villain({ seat: 2, name: 'Mara' })] : [villain()],
    });

  it('leaves the big blind behind, unless it was the big blind who raised', () => {
    expect(textOf(call(1))).toMatchObject({ id: 'COLD_CALL' });
    expect(textOf(call(0)).id).not.toBe('COLD_CALL');
  });
});

describe('numbers of an unfinished solution', () => {
  it('never let a call lose more than it takes', () => {
    const facts = coldCall({ equity: 0.28, options: [option('fold', { freq: 1 }), option('call', { to: 250, ev: -300 }), option('raise', { to: 750, ev: -400 })] });
    expect(verdict(facts, 'standard')).toMatchObject({ loss: 250, lossBb: 2.5 });
    // The facts themselves stay as they are.
    expect(reviewDecision(facts, 'standard').facts).toBe(facts);
  });

  it('are quoted only where they can be true', () => {
    /** Folding a hand that wins this often, when a call is worth this share of the pot. */
    const folding = (equity: number, likes: number): DecisionFacts =>
      coldCall({
        equity,
        options: [option('fold', { freq: 1 }), option('call', { to: 250, ev: likes * 650 - 250 }), option('raise', { to: 1100, ev: -400 })],
        chosen: 0,
      });
    const allText = (facts: DecisionFacts): string => {
      const { headline, body, points } = textOf(facts);
      return [headline, body, ...points].join(' ');
    };
    const later = /plays? like|with later streets in mind|is worth only|would lose/;
    // Short of the price already: the realistic value is a further reason, the impossible one is left out.
    expect(textOf(folding(0.28, 0.2))).toMatchObject({ id: 'GOOD_FOLD' });
    expect(allText(folding(0.28, 0.2))).toMatch(/28%.* like 20%/);
    expect(textOf(folding(0.28, 0.02))).toMatchObject({ id: 'GOOD_FOLD' });
    expect(allText(folding(0.28, 0.02))).toMatch(/28%/);
    expect(allText(folding(0.28, 0.02))).not.toMatch(later);
    // Enough on paper: the reason stays the same without a believable value, only the figure goes.
    expect(allText(folding(0.42, 0.25))).toMatch(/42%.* 25%/);
    expect(textOf(folding(0.42, 0.02))).toMatchObject({ id: 'HARD_TO_PLAY' });
    expect(allText(folding(0.42, 0.02))).not.toMatch(later);
  });

  it('are no reason to recommend what is hardly ever played', () => {
    const versusOpen = (call: number, raise: number): DecisionFacts =>
      coldCall({
        options: [
          option('fold', { freq: 1 - call - raise }),
          option('call', { to: 250, freq: call, ev: 4 }),
          option('raise', { to: 1100, freq: raise, ev: 16, response: { fold: 0.52, equityWhenCalled: 0.43 } }),
        ],
        chosen: 0,
      });
    expect(textOf(versusOpen(0.29, 0.1)).id).not.toBe('PART_OF_MIX');
    expect(textOf(versusOpen(0.05, 0.6))).toMatchObject({ id: 'PART_OF_MIX' });
  });

  it('name both plays where neither is the usual one', () => {
    const rare = (raise: number): DecisionFacts =>
      coldCall({
        options: [
          option('fold', { freq: 1 - raise }),
          option('call', { to: 250, ev: -3 }),
          option('raise', { to: 1100, freq: raise, ev: 1, response: { fold: 0.52, equityWhenCalled: 0.43 } }),
        ],
      });
    expect(textOf(rare(0.48))).toMatchObject({ id: 'EDGE' });
    expect(textOf(rare(0.48)).body).toMatch(/folding or raising to 11\u00a0bb/i);
    expect(textOf(rare(0.9)).body).toMatch(/raising to 11\u00a0bb/i);
    expect(textOf(rare(0.9)).body).not.toMatch(/folding/i);
  });

  it('do not say how often everybody folds to a first raise', () => {
    const options = [option('fold', { freq: 1 }), option('raise', { to: 250, ev: -60, response: { fold: 0.01, equityWhenCalled: 0.4 } })];
    // Which wording is taken depends on the cards, so look at several.
    const texts = (tier: DecisionFacts['tier']): string =>
      ['Jc7d', 'Jd7c', 'Jh7s', 'Js7h', 'Jc7h', 'Jd7s']
        .flatMap((cards) => {
          const { id, body, points } = textOf({ ...fixture('open-loose'), options, tier, hole: hole(cards) });
          return [id, body, ...points];
        })
        .join(' ');
    expect(texts('multiway')).toMatch(/plays on \d+% of the time/);
    expect(texts('estimate')).toMatch(/OPEN_LOOSE/);
    expect(texts('estimate')).not.toMatch(/folds|plays on/);
  });
});

describe('close calls', () => {
  /** A bet of half the pot loses 4 bb when it is called and has to beat a check worth 1.6 bb, so it needs 40% folds. */
  const check = (fold: number, bets: number): DecisionFacts =>
    decision({
      street: 3,
      spot: 'checked-to',
      board: [...fixture('blocker-bluff').board],
      hole: hole('Jd9h'),
      pot: 1000,
      equity: 0.16,
      options: [
        option('check', { freq: 1 - bets, ev: 160 }),
        option('bet', { to: 500, freq: bets, ev: fold * 1000 - (1 - fold) * 400, response: { fold, equityWhenCalled: 0.05 } }),
      ],
      chosen: 0,
    });

  it('are not decided by one or two points where balanced play does both', () => {
    expect(spotOf(check(0.39, 0)).folds?.needed).toBeCloseTo(0.4, 6);
    expect(textOf(check(0.39, 0))).toMatchObject({ id: 'BLUFF_NO_FOLDS' });
    expect(textOf(check(0.39, 0.3))).toMatchObject({ id: 'BREAK_EVEN' });
    expect(textOf(check(0.39, 0.3)).body).toMatch(/40% folds.* gets 39%/);
    expect(textOf(check(0.3, 0.3))).toMatchObject({ id: 'BLUFF_NO_FOLDS' });
  });
});

describe('a hand that is not only a draw', () => {
  const turn = (ahead: number, equity: number): DecisionFacts =>
    decision({
      street: 2,
      board: [...fixture('draw-call').board],
      hole: fixture('draw-call').hole,
      villains: [villain({ beaten: ahead, classes: [{ key: 'top-pair', share: 1, beaten: ahead }] })],
      pot: 2000,
      toCall: 1000,
      stack: 1000,
      effective: 1000,
      equity,
      next: { outs: 9, hit: 9 / 46, danger: 0, volatility: 0.3 },
      options: [option('fold', { freq: 1 }), option('call', { to: 1000, ev: equity * 3000 - 1000 })],
      chosen: 1,
    });

  it('is judged by its whole win chance', () => {
    expect(textOf(turn(0.02, 0.21))).toMatchObject({ id: 'DRAW_NOT_PAID' });
    expect(textOf(turn(0.12, 0.29))).toMatchObject({ id: 'OVERCALL' });
  });
});

describe('a call that costs more than the first look shows', () => {
  it('says what the hand is worth over the rest of the hand', () => {
    const facts = coldCall({ equity: 0.36, options: [option('fold', { freq: 1 }), option('call', { to: 250, ev: -120 })] });
    expect(textOf(facts)).toMatchObject({ id: 'OVERCALL' });
    // 36% instead of 38% would cost a twentieth of a big blind, not 1.2.
    expect(textOf(facts).body).toMatch(/36%, which plays like 20%/);
  });
});

describe('playing for the whole stack', () => {
  it('counts only the chips that are not in yet', () => {
    const allIn = decision({
      street: 2,
      spot: 'vs-raise',
      board: [...fixture('draw-call').board],
      hole: hole('AdJd'),
      pot: 6960,
      toCall: 1790,
      stack: 1790,
      effective: 1790,
      invested: 2600,
      spr: 1.6,
      equity: 0.49,
      options: [option('fold', { to: 1550 }), option('call', { to: 3340, freq: 1, ev: 2470 })],
      chosen: 0,
    });
    expect(textOf(allIn)).toMatchObject({ id: 'COMMITTED' });
    // 17.9 to win 69.6. With the bet that is already in it would have been 38%.
    expect(textOf(allIn).body).toMatch(/20%/);
    expect(textOf(allIn).body).not.toMatch(/38%/);
  });
});
