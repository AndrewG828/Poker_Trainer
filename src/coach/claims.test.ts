/** A text may only claim what the facts show. Every case here once read wrong. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, VillainFacts } from '@/brain/types';
import { anyDecision, anyLevel, anyReadDecision } from './arbitrary';
import { applies, wordings } from './explain';
import { optionClass } from './facts';
import { BAD_BEAT, FIXTURES, MISSED_VALUE } from './fixtures';
import { looksWorse, verdict } from './grade';
import { chanceText, priceBar } from './price';
import { reviewDecision } from './review';
import { firstPoints } from './points';
import { readSpot, stackOffPrice } from './spot';
import { TEMPLATES } from './templates';
import { board, CASES, change, facing, firstIn, made, next, open, range, three } from './testCases';
import { decision, hole, option, villain } from './testing';
import type { Explanation, Level } from './types';

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];
const SOLVED = [...FIXTURES.map((f) => f.facts), ...MISSED_VALUE.facts.decisions, ...BAD_BEAT.facts.decisions];

const textOf = (facts: DecisionFacts, level: Level = 'standard'): Explanation => reviewDecision(facts, level).text;
const idOf = (facts: DecisionFacts): string => textOf(facts).id;
const caseOf = (id: string): DecisionFacts => CASES.find((c) => c.id === id)!.facts;

/** Every way to give the reason the decision gets, at all levels: which one is shown depends on the cards. */
const bodies = (facts: DecisionFacts, levels: readonly Level[] = LEVELS): readonly string[] =>
  levels.flatMap((level) => {
    const s = readSpot(facts, verdict(facts, level), level);
    const template = TEMPLATES.find((t) => applies(t, s));
    return template ? wordings(template, s) : [];
  });
const allText = (facts: DecisionFacts): string =>
  [...LEVELS.flatMap((level) => [textOf(facts, level).headline, ...textOf(facts, level).points]), ...bodies(facts)].join(' ');

const pointsOf = (facts: DecisionFacts): string => textOf(facts).points.join(' ');
const withEv = (facts: DecisionFacts, index: number, ev: number, noise = 0): DecisionFacts =>
  change(facts, { options: facts.options.map((o, i) => ({ ...o, noise, ev: i === index ? ev : o.ev })) });

describe('a hint', () => {
  const PAST = /\b(?:you|and|but|call|price) needed\b|\b(?:you|still) had\b|\bit cost\b|\bwas\b|\basked\b/i;

  it('speaks about a decision that is still open', () => {
    for (const facts of [...SOLVED, ...CASES.map((c) => c.facts)]) {
      expect(allText(change(facts, { chosen: -1 }))).not.toMatch(PAST);
    }
    expect(bodies(caseOf('GOOD_CALL')).join(' ')).toMatch(PAST);
  });
});

describe('the price', () => {
  const call = (extra: Partial<Parameters<typeof facing>[0]>): DecisionFacts =>
    // Three quarters of the pot: 30% needed. A raise is right, so that the price is one of the points.
    facing({ pot: 1750, toCall: 750, had: 0.4, did: 'bet', bet: { to: 2500, fold: 0.6, called: 0.5 }, ...extra });

  it('stands next to a win chance on the other side of it only with the reason', () => {
    expect(pointsOf(call({ had: 0.39, likes: 0.24 }))).toMatch(/needed 30%, and this hand has 39%; with later streets in mind it is worth about 24%\./);
    expect(pointsOf(call({ had: 0.25, likes: 0.36 }))).toMatch(/needed 30%, and this hand has 25%; what it wins on later streets lifts that to about 36%\./);
    // The rest of the hand cannot be the reason once all the chips are in.
    expect(pointsOf(call({ had: 0.39, likes: 0.24, effective: 750 }))).not.toMatch(/this hand has/);
    expect(pointsOf(call({ had: 0.39, likes: 0.24, effective: 750, behind: 1 }))).toMatch(/with players still to act it is worth about 24%\./);
  });

  it('tells what makes a small gap expensive', () => {
    // 22% needed, 18% on paper, and still the call loses most of what it costs: the river brings another bet.
    const queenHigh = (likes: number): DecisionFacts => facing({ street: 2, pot: 2550, toCall: 730, had: 0.18, likes, did: 'quiet' });
    for (const body of bodies(queenHigh(0.05))) expect(body).toMatch(/18%(?: equity)?, most of which later bets would take away/);
    expect(bodies(queenHigh(0.17)).join(' ')).not.toMatch(/later bets/);
    expect(bodies(change(queenHigh(0.05), { effective: 730 })).join(' ')).not.toMatch(/later bets/);
  });

  it('is not embellished where it is good enough anyway', () => {
    expect(pointsOf(call({ had: 0.65, likes: 1 }))).toMatch(/needed 30%, and this hand has 65%\./);
  });

  it('is what the size of the bet says only if nobody called in between', () => {
    const bet = { pot: 1500, toCall: 500, had: 0.5, likes: 0.45, did: 'quiet', betFaced: 0.5 } as const;
    expect(bodies(facing(bet)).join(' ')).toMatch(/Kit bet half the pot, so you needed 25%/i);
    const between = bodies(facing({ ...bet, pot: 2000 })).join(' ');
    expect(between).toMatch(/it cost 5\u00a0bb to win 20\u00a0bb, so you needed 20%/i);
    expect(between).not.toMatch(/half the pot/);
  });

  it('of a call that ends the betting is measured against the win chance alone', () => {
    // Pocket tens on Q853 for the last chips: there is no rest of the hand to play well or badly.
    const last = facing({ ...board('3c8dQd5d'), hole: hole('TsTh'), pot: 3000, toCall: 1400, effective: 1400, had: 0.33, likes: 0.33, did: 'quiet' });
    expect(idOf(last)).toBe('PRICE');
    expect(allText(last)).not.toMatch(/rest of the hand|plays? like/);
    for (const text of bodies(last)) expect(text).toMatch(/\b(?:had|has) 33%/);
    expect(bodies(change(last, { effective: 9000 })).join(' ')).toMatch(/plays like 33%/);
  });

  it('that a hand meets on paper needs a reason for the fold, in every seat', () => {
    const [behind, first] = [true, false].map((inPosition) => facing({ pot: 600, toCall: 350, had: 0.4, likes: 0.29, did: 'quiet', inPosition }));
    for (const facts of [behind, first]) {
      expect(idOf(facts)).toBe('HARD_TO_PLAY');
      for (const text of bodies(facts)) expect(text).toMatch(/40%.*37%.*29%|40%.*29%.*37%/);
    }
    expect(bodies(behind).join(' ')).not.toMatch(/act first|out of position|last word/i);
  });

  it('of the big blind is no raise', () => {
    const limp = facing({ street: 0, spot: 'vs-limp', position: 'CO', hole: hole('9d4c'), pot: 250, toCall: 100, had: 0.25, likes: 0.12, did: 'quiet' });
    expect(idOf(limp)).toBe('OVERCALL');
    expect(bodies(limp).join(' ')).not.toMatch(/raise/);
  });
});

describe('folds', () => {
  it('that a raise needs are measured against a call, where a call is better than giving up', () => {
    const raise = (likes: number, called = 0.56): DecisionFacts =>
      facing({ street: 0, spot: 'vs-open', position: 'BB', hole: hole('TsTd'), pot: 400, toCall: 150, front: 100, had: 0.55, likes, did: 'quiet', inPosition: false, bet: { to: 1100, fold: 0.6, called, ev: 171 } });
    const foldPoint = (facts: DecisionFacts) => firstPoints(readSpot(facts, verdict(facts, 'standard'), 'standard'), ['price', 'makeup', 'position']).join(' ');
    expect(foldPoint(raise(0.5))).toMatch(/A raise to 11\u00a0bb needs 52% folds to beat calling and gets 60%; this hand wins 56% when called\./);
    expect(foldPoint(raise(0.27))).toMatch(/A raise to 11\u00a0bb needs 30% folds and gets 60%;/);
    for (const body of bodies(raise(0.5, 0.4))) expect(body).toMatch(/52% (?:is enough|of the time) to beat calling/);
  });

  it('that a bet needs are measured against a check, where a check is worth something', () => {
    expect(pointsOf(caseOf('FREE_FLOP'))).toMatch(/ needs 41% folds to beat checking and gets 30%;/);
    expect(pointsOf(caseOf('EV_ONLY'))).toMatch(/ needs 58% folds to beat checking and gets 30%; this hand wins 58% when called\./);
  });

  it('say nothing about an all-in whose value does not follow from them, but the win chance when called still does', () => {
    for (const [id, by] of [['TOO_BIG_MERGED', -0.6], ['RAISE_FOLDS_WORSE', -0.6], ['OPEN_LOOSE', -0.6], ['VALUE_BET', 0.6]] as const) {
      const { facts } = CASES.find((c) => c.id === id)!;
      const mine = facts.options[facts.chosen];
      const jam = change(facts, { options: facts.options.map((o) => (o === mine ? { ...o, allIn: true, ev: o.ev + by * facts.pot } : o)) });
      expect(priceBar(jam)).toBeNull();
      expect(bodies(jam).join(' ')).toContain(`${Math.round(100 * mine.response!.equityWhenCalled)}%`);
    }
  });

  it('are no goal for a hand that is worth more than the pot', () => {
    const strong = (had: number): DecisionFacts =>
      open({ street: 2, pot: 1000, had, quiet: 1.3, did: 'quiet', next: next(0, 0.05, 0.3, 46), bet: { to: 500, fold: 0.3, called: 0.8, ev: 1150 } });
    expect(idOf(strong(0.9))).toBe('NO_HURRY');
    for (const text of bodies(strong(0.9))) expect(text).toMatch(/check is (?:already )?worth about 13\u00a0bb(?: here)?, more than the/);
    expect(allText(strong(0.9))).not.toMatch(/needs (?:no|\d+%) folds/);
    // For a weak hand such a value can only be a flaw of the solution.
    expect(pointsOf(strong(0.4))).not.toMatch(/more than the pot|folds/);
  });

  it('win next to nothing for a hand that is worth nearly all of the pot', () => {
    // A set of nines on the river: a check wins the pot anyway. "Needs 57% folds" would be nonsense.
    const set = open({ ...board('2s7c8h9d7s'), hole: hole('9s9h'), pot: 600, had: 1, quiet: 1, did: 'bet', next: null, bet: { to: 450, fold: 0.6, called: 1 } });
    expect(allText(set)).not.toMatch(/more than the pot|needs? \d+% folds/);
    expect(pointsOf(change(set, { chosen: 1, tier: 'multiway' }))).not.toMatch(/more than the pot/);
    // Small suited cards that flopped a pair and two draws: a call was already worth 6.2 of the 6.7 bb.
    const pair = facing({ ...board('9s7s5c'), hole: hole('Qs5s'), pot: 670, toCall: 170, had: 0.66, likes: 0.94, did: 'bet', bet: { to: 670, fold: 0.44, called: 0.55, ev: 561 } });
    expect(idOf(pair)).toBe('NO_HURRY');
    for (const text of bodies(pair)) expect(text).toMatch(/about 6\.2\u00a0bb of the 6\.7\u00a0bb in the middle/);
  });

  it('are no reason to raise such a hand', () => {
    const raise = (street: 0 | 1, likes: number, ev: number): DecisionFacts =>
      facing({
        ...(street === 0 ? { street, spot: 'vs-open' } : { street }),
        pot: 1000,
        toCall: 250,
        had: 0.5,
        likes,
        did: 'bet',
        bet: { to: 1000, fold: 0.4, called: 0.5, ev },
      });
    for (const street of [0, 1] as const) {
      expect(textOf(raise(street, 0.5, 700)).headline).toMatch(/^Enough folds: /);
      expect(idOf(raise(street, 1.1, 1300))).toBe('EV_ONLY');
    }
  });

  it('are a reason to raise only if there are enough of them to speak of', () => {
    const raise = (street: 0 | 1, fold: number): DecisionFacts =>
      facing({
        ...(street === 0 ? { street, spot: 'vs-open', hole: hole('KdJc') } : { street }),
        pot: 1500,
        toCall: 500,
        had: 0.45,
        likes: 0.3,
        did: 'bet',
        bet: { to: 1500, fold, called: 0.45, ev: 400 },
      });
    for (const street of [0, 1] as const) {
      expect(textOf(raise(street, 0.5)).headline).toMatch(/^Enough folds: /);
      expect(textOf(raise(street, 0.15)).headline).toMatch(/^Good enough to /);
      expect(allText(raise(street, 0.04))).not.toMatch(/folds \d+% of the time/);
    }
  });

  it('are counted for two players as both, for more as all of them', () => {
    const squeeze = caseOf('SQUEEZE_LIGHT');
    expect(bodies(squeeze).join(' ')).toMatch(/\. Both fold only/);
    const crowd = change(squeeze, { opponents: 3, villains: [...squeeze.villains, villain({ seat: 3, name: 'Theo', position: 'CO' })] });
    expect(bodies(crowd).join(' ')).toMatch(/\. All of them fold only/);
  });

  it('that are missing speak for a call where a call is best, and the text says so', () => {
    const light = (likes: number): DecisionFacts =>
      facing({ street: 0, spot: 'vs-open', hole: hole('Ts8s'), pot: 400, toCall: 250, had: 0.42, likes, did: 'bet', bet: { to: 900, fold: 0.3, called: 0.33 } });
    expect(textOf(light(0.45))).toMatchObject({ id: '3BET_TOO_WIDE', headline: 'Too weak to re-raise: call' });
    for (const text of bodies(light(0.45))) expect(text).toMatch(/Just calling is better by about/);
    expect(textOf(light(0.3)).headline).toBe('Too weak to re-raise');
    expect(bodies(light(0.3)).join(' ')).not.toMatch(/calling/i);
  });

  it('are extra for a draw that needs none', () => {
    const facts = caseOf('SEMIBLUFF');
    const easy = change(facts, {
      options: facts.options.map((o) => (o.response ? { ...o, ev: 420, response: { ...o.response, fold: 0.3, equityWhenCalled: 0.45 } } : o)),
    });
    expect(idOf(easy)).toBe('SEMIBLUFF');
    expect(bodies(easy).join(' ')).toMatch(/no folds to beat checking/);
    expect(bodies(easy).join(' ')).not.toMatch(/\b0%/);
  });
});

describe('the next card', () => {
  const ahead = (danger: number): DecisionFacts =>
    change(caseOf('POT_CONTROL'), { next: next(0, danger, 0.6), villains: [villain({ beaten: 0.7 })] });
  const behind = (outs: number): DecisionFacts =>
    change(caseOf('GOOD_FOLD'), { next: next(outs, 0, 0.6), villains: [villain({ beaten: 0.2 })] });

  it('lets a weaker hand past, which is a chance and no number of cards', () => {
    expect(pointsOf(ahead(0.14))).toMatch(/14% of the time the next card lets a weaker hand get past you\./);
  });

  it('starts no sentence with a digit', () => {
    expect(pointsOf(behind(9))).toMatch(/Nine cards would put you ahead: a 19% chance on the next card\./);
    expect(pointsOf(behind(14))).toMatch(/As many as 14 cards would put you ahead: a 30% chance on the next card\./);
    for (const facts of [...SOLVED, ...CASES.map((c) => c.facts)]) expect(allText(facts)).not.toMatch(/[.] \d/);
  });

  it('changes a board, but does not spoil every hand it changes', () => {
    expect(allText(caseOf('FAST_PLAY'))).not.toMatch(/spoil/);
  });

  it('makes a board shaky only if worse hands can catch up', () => {
    const SHAKY = /shaky|this board changes/i;
    // On a wet board more than half of the deck changes something.
    const strong = (cards: string, on: string, danger: number, had: number, draws = 0, changes = 0.55): DecisionFacts => {
      const rest: Partial<VillainFacts> = made(['flush-draw', draws, 1], ['top-pair', 0.4, 0.9], ['nothing', 0.6 - draws, 1]);
      return change(caseOf('FAST_PLAY'), { ...board(on), hole: hole(cards), equity: had, next: next(0, danger, changes), villains: [villain(rest)] });
    };
    expect(allText(strong('TsTd', 'Th9h7c', 0.09, 0.86))).toMatch(SHAKY);
    expect(allText(strong('8s8c', 'KhTh8d2h', 0.02, 0.84, 0.24))).toMatch(SHAKY);
    // Aces on queen-seven-four in three suits, a full house, and ace-king that has not hit anything.
    expect(allText(strong('AdAs', '4sQd7h', 0.04, 0.88))).not.toMatch(SHAKY);
    expect(allText(strong('9h8d', '3c8s8c3s', 0, 1, 0.14))).not.toMatch(SHAKY);
    expect(allText(strong('KcAd', '5d2h5h', 0.09, 0.85))).not.toMatch(SHAKY);
    // Hands that can catch up, but on a board that hardly any card changes.
    expect(allText(strong('8s8c', 'KhTh8d2h', 0.09, 0.84, 0.24, 0.2))).not.toMatch(SHAKY);
    // The same words as the reason for a raise.
    const raise = caseOf('RAISE_MISSED');
    expect(allText(change(raise, { next: next(0, 0.12, 0.55) }))).toMatch(SHAKY);
    expect(allText(change(raise, { next: next(0, 0.02, 0.55) }))).not.toMatch(SHAKY);
  });
});

describe('blockers', () => {
  const price = caseOf('PRICE');
  const facts = change(price, { blockers: { value: 0, bluffs: 0.12 }, bettor: -1, options: price.options.map((o) => ({ ...o, freq: 0.5 })) });
  const range = (air: number) => [villain(made(['top-pair', 1 - air, 0.3], ['nothing', air, 1]))];
  const HOLDS = /You hold cards/;

  it('matter only for a close call against hands that could be bluffs', () => {
    const close = change(facts, { villains: range(0.3) });
    expect(pointsOf(close)).toMatch(/You hold cards that Kit's weak hands need/);
    expect(textOf(close, 'expert').points.join(' ')).toMatch(/Your cards block 12% more of Kit's weak hands than of the others/);
    expect(pointsOf(change(close, { villains: range(0.02) }))).not.toMatch(HOLDS);
    expect(pointsOf(change(close, { equity: 0.8 }))).not.toMatch(HOLDS);
  });

  it('are no argument against the advice', () => {
    const river = (fold: number, value: number, bluffs: number, mix?: number): string =>
      pointsOf(
        open({
          street: 3,
          pot: 1000,
          had: 0.12,
          quiet: 0.1,
          did: 'quiet',
          villains: range(0.3),
          blockers: { value, bluffs },
          bet: { to: 660, fold, called: 0.05, ...(mix === undefined ? {} : { ev: 100 }) },
          ...(mix === undefined ? {} : { mix }),
        }),
      );
    const [ENOUGH, FEW] = [0.56, 0.2];
    expect(river(ENOUGH, 0.3, 0)).toMatch(/helps bluffs/);
    expect(river(ENOUGH, 0, 0.3)).not.toMatch(HOLDS);
    expect(river(FEW, 0.3, 0)).not.toMatch(HOLDS);
    expect(river(FEW, 0, 0.3)).toMatch(/speaks against bluffs/);
    // In a mix they speak for one of the halves.
    expect(river(0.4, 0.3, 0, 0.5)).toMatch(/helps bluffs/);
    expect(river(0.4, 0, 0.3, 0.5)).toMatch(/speaks against bluffs/);
  });
});

describe('advice to bet', () => {
  const ADVISES = new Set(TEMPLATES.filter((t) => t.play === 'aggressive').flatMap((t) => [t.id, t.goodId]));
  const hint = (facts: DecisionFacts, options: DecisionFacts['options']): Explanation => textOf(change(facts, { chosen: -1, options }));

  it('says so when it is about all the chips', () => {
    let checked = 0;
    for (const { facts } of CASES) {
      const text = hint(facts, facts.options.map((o) => ({ ...o, allIn: optionClass(o) === 'aggressive' })));
      if (!ADVISES.has(text.id)) continue;
      checked += 1;
      expect(text.headline).toMatch(/all-in|bigger/);
      expect(text.headline.split(' ').length).toBeLessThanOrEqual(6);
      expect(hint(facts, facts.options).headline).not.toMatch(/all-in/);
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('keeps to the usual size when the all-in is the rare one', () => {
    const facts = caseOf('VALUE_BET');
    const [check, bet] = facts.options;
    const sizes = (small: number): string =>
      hint(facts, [check!, { ...bet!, freq: small }, { ...bet!, action: { kind: 'bet', to: 3000 }, allIn: true, freq: 1 - small, ev: bet!.ev + 1 }]).headline;
    expect(sizes(0.3)).toBe('Strong hand: go all-in');
    expect(sizes(0.7)).toBe('Strong hand: bet');
  });
});

describe('a bet the hero did not make', () => {
  const NAMELESS = /\bthis (?:bluff|bet|raise)\b|\bof this size\b/i;
  /** What a bet needs depends on its size. */
  const UNSIZED = /\ba (?:bet|raise) (?:needs|has to work|only has to|does better)\b/i;

  it('is named with its size', () => {
    for (const facts of [...SOLVED, ...CASES.map((c) => c.facts)]) {
      const did = facts.options[facts.chosen]?.action.kind;
      const texts = [...(did === 'bet' || did === 'raise' ? [] : bodies(facts)), ...bodies(change(facts, { chosen: -1 }))].join(' ');
      expect(texts).not.toMatch(NAMELESS);
      expect(`${texts} ${bodies(facts).join(' ')}`).not.toMatch(UNSIZED);
    }
    const checked = open({ street: 2, pot: 1000, had: 0.3, quiet: 0.05, did: 'quiet', next: next(3, 0, 0.2, 46), bet: { to: 330, fold: 0.1, called: 0.1 } });
    expect(idOf(checked)).toBe('BLUFF_NO_FOLDS');
    for (const text of bodies(checked)) expect(text).toMatch(/one-third-pot bet/i);
    expect(bodies(checked).join(' ')).not.toMatch(NAMELESS);
  });

  it('is one and the same in every sentence', () => {
    const river = (frequencies: readonly [number, number, number]): DecisionFacts =>
      decision({
        street: 3,
        pot: 1000,
        equity: 0.11,
        options: [
          option('check', { freq: frequencies[0], ev: 110 }),
          option('bet', { to: 330, freq: frequencies[1], ev: -50, response: { fold: 0.25, equityWhenCalled: 0.04 } }),
          option('bet', { to: 660, freq: frequencies[2], ev: -30, response: { fold: 0.41, equityWhenCalled: 0.04 } }),
        ],
        chosen: 0,
      });
    // Balanced play bets neither way: the better bet is the one to talk about, whatever noise says about the frequencies.
    const never = bodies(river([0.9997, 0.0002, 0.0001]), ['standard']).join(' ');
    expect(never).toMatch(/two-thirds-pot bet/i);
    expect(never).toMatch(/than betting 6\.6\u00a0bb/);
    expect(never).not.toMatch(/one-third-pot|3\.3\u00a0bb/);
    // It does bet one of the sizes now and then: then that is the one.
    const small = bodies(river([0.9, 0.1, 0]), ['standard']).join(' ');
    expect(small).toMatch(/one-third-pot bet/i);
    expect(small).toMatch(/than betting 3\.3\u00a0bb/);
    expect(small).not.toMatch(/two-thirds-pot|6\.6\u00a0bb/);
  });

  it('is not told as if every bet chased the others away', () => {
    const facts = caseOf('TRAP');
    const [check, bet] = facts.options;
    const small = { ...bet!, action: { kind: 'bet' as const, to: 200 }, freq: 0, ev: bet!.ev - 50, response: { ...bet!.response!, fold: 0.25 } };
    const large = { ...bet!, action: { kind: 'bet' as const, to: 900 }, freq: 0, response: { ...bet!.response!, fold: 0.64 } };
    const all = bodies(change(facts, { options: [check!, small, large] }));
    expect(idOf(change(facts, { options: [check!, small, large] }))).toBe('TRAP');
    for (const text of all) expect(text).toMatch(/one-and-a-half-pot bet makes .* fold 64%/i);
  });

  it('is no bluff with two pair or better, however far behind that is', () => {
    const turn = (cards: string, on: string): string =>
      allText(open({ ...board(on), hole: hole(cards), pot: 3000, had: 0.33, quiet: 0.17, did: 'quiet', next: next(1, 0, 0.4, 46), bet: { to: 2400, fold: 0.4, called: 0.08 } }));
    expect(turn('Kd6h', '6c6sAsAh')).toMatch(/Too few folds to bet/);
    expect(turn('Kd6h', '6c6sAsAh')).not.toMatch(/bluff/i);
    expect(turn('5d5c', '6sTsAhQc')).toMatch(/Too few folds to bluff/);
  });
});

describe('a mix', () => {
  const SAME = /worth the same|earn the same|gives anything away/;

  it('has halves of the same worth only if the values say so', () => {
    const facts = caseOf('MIXED');
    expect(bodies(facts).join(' ')).toMatch(SAME);
    // Six tenths of a big blind apart, and the error of the numbers is larger.
    const rough = withEv(facts, 1, -60, 30);
    expect(idOf(rough)).toBe('MIXED');
    expect(bodies(rough).join(' ')).not.toMatch(SAME);
    for (const text of bodies(rough)) expect(text).toMatch(/too close to tell apart/);
  });

  it('is one for whoever asks before the decision, too', () => {
    // The two halves are far apart, but their values are rough. The raise nobody makes is known much better.
    const rough = (chosen: number): DecisionFacts =>
      decision({
        street: 2,
        pot: 5500,
        toCall: 2400,
        equity: 0.38,
        options: [
          option('fold', { freq: 0.51, noise: 80 }),
          option('call', { to: 2400, freq: 0.49, ev: -340, noise: 170 }),
          option('raise', { to: 8500, allIn: true, ev: -300, noise: 80, response: { fold: 0.58, equityWhenCalled: 0.02 } }),
        ],
        chosen,
      });
    for (const chosen of [0, 1, -1]) expect(idOf(rough(chosen))).toBe('MIXED');
  });

  it('says so where the bets of balanced play have another size', () => {
    const turn = (chosen: number, [check, small, large, middle = 0]: readonly number[]): string => {
      const facts = decision({
        street: 2,
        pot: 3800,
        equity: 0.85,
        options: [
          option('check', { freq: check, ev: 4699 }),
          option('bet', { to: 1250, freq: small, ev: 4695, response: { fold: 0.3, equityWhenCalled: 0.8 } }),
          option('bet', { to: 5320, freq: large, ev: 4670, response: { fold: 0.6, equityWhenCalled: 0.7 } }),
          option('bet', { to: 2500, freq: middle, ev: 4680, response: { fold: 0.45, equityWhenCalled: 0.75 } }),
        ],
        chosen,
      });
      expect(idOf(facts)).toBe(chosen === 2 && large === 0 ? 'ROUGH_EDGE' : 'RARE_BUT_FINE');
      expect(bodies(facts).join(' ')).not.toMatch(/(?:smaller|larger)\. That/);
      return bodies(facts).join(' ');
    };
    const never = turn(2, [0.69, 0.31, 0]);
    expect(never).toMatch(/bets 31% of the time, but smaller\./);
    expect(never).toMatch(/a bet is usually smaller\./);
    expect(never).not.toMatch(/does (?:it|this) 31%/);
    expect(turn(1, [0.69, 0, 0.31])).toMatch(/bets 31% of the time, but larger\./);
    expect(turn(3, [0.7, 0.18, 0.12])).toMatch(/bets 30% of the time, but smaller or larger\./);
    expect(turn(3, [0.7, 0.29, 0.01])).toMatch(/but smaller\./);
    expect(turn(1, [0.69, 0.31, 0])).not.toMatch(/smaller|larger/);
    expect(turn(2, [0.69, 0.2, 0.11])).not.toMatch(/smaller|larger/);
  });

  it('that is mostly a check is no right idea for a bet', () => {
    const facts = caseOf('SIZE_EDGE');
    const with84Checks = change(facts, {
      options: facts.options.map((o, i) => ({ ...o, freq: [0.84, 0.02, 0.14][i] ?? 0, ev: [400, 398, 400][i] ?? 0 })),
    });
    expect(idOf(with84Checks)).toBe('RARE_BUT_FINE');
    expect(bodies(with84Checks).join(' ')).toMatch(/prefers checking/);
  });

  it('of three plays names both others where neither reaches half', () => {
    const facts = facing({ pot: 1200, toCall: 400, had: 0.31, likes: 0.31, did: 'quiet' });
    const [fold, call] = facts.options;
    const mixed = (folds: number, calls: number): string => {
      const raise = option('raise', { to: 1500, freq: 1 - folds - calls, ev: call.ev, response: { fold: 0.4, equityWhenCalled: 0.3 } });
      const three = change(facts, { options: [{ ...fold, freq: folds, ev: call.ev }, { ...call, freq: calls }, raise] });
      expect(idOf(three)).toBe('RARE_BUT_FINE');
      return bodies(three).join(' ');
    };
    const even = mixed(0.39, 0.22);
    expect(even).toMatch(/prefers folding or raising/);
    expect(even).toMatch(/The usual play is folding or raising/);
    expect(even).not.toMatch(/\bboth\b/i);
    expect(mixed(0.7, 0.2)).not.toMatch(/folding or raising/);
  });
});

describe('a note on the numbers', () => {
  it('counts the players at the start of the street, not those who are left', () => {
    const facts = change(caseOf('GOOD_FOLD'), { tier: 'multiway' });
    expect(pointsOf(facts)).toMatch(/This street began with more than two players, so these numbers are close, not exact\./);
    expect(pointsOf(change(facts, three))).toMatch(/With three players in the pot these numbers are close, not exact\./);
  });
});

describe('the stacks', () => {
  const behind = (chips: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
    change(caseOf('POT_CONTROL'), { pot: 600, stack: chips, effective: chips, spr: chips / 600, next: null, villains: [villain({ beaten: 0.9 })], ...extra });

  it('are measured in pots', () => {
    expect(pointsOf(behind(300))).toMatch(/Only half the pot is behind: one more bet/);
    expect(pointsOf(behind(610))).toMatch(/Only as much as the pot is behind/);
    expect(pointsOf(behind(1020))).toMatch(/Only 1\.7 times the pot is behind/);
    expect(pointsOf(behind(1190))).toMatch(/Only twice the pot is behind/);
    expect(pointsOf(behind(2400))).not.toMatch(/behind/);
  });

  it('are deep for the pair the hero holds, whatever it is called', () => {
    expect(pointsOf(behind(6000))).toMatch(/With ten times the pot behind, middle pair rarely wants to play for everything\./);
    expect(pointsOf(behind(6000, { hole: hole('AsAc'), board: board('Kh9d4c').board }))).toMatch(/behind, an overpair rarely wants/);
  });

  it('do not matter on the river, where a call ends the hand', () => {
    const short = caseOf('COMMITTED');
    expect(idOf(short)).toBe('COMMITTED');
    expect(idOf(change(short, { ...board('Kh9d4c2s7h'), next: null }))).not.toBe('COMMITTED');
    const facts = caseOf('ONE_PAIR_DEEP');
    expect(idOf(change(facts, { ...board('Kh9d4c2s7h'), next: null }))).not.toBe('ONE_PAIR_DEEP');
    expect(idOf(change(facts, { spot: 'vs-bet' }))).not.toBe('ONE_PAIR_DEEP');
  });

  it('are in only with clearly more than the price of everything', () => {
    const facts = caseOf('COMMITTED');
    const price = stackOffPrice(facts);
    expect(idOf(change(facts, { equity: price + 0.04 }))).toBe('COMMITTED');
    expect(idOf(change(facts, { equity: price + 0.01 }))).not.toBe('COMMITTED');
  });

  it('are not risked with one pair where the board makes it two', () => {
    const paired = change(caseOf('ONE_PAIR_DEEP'), { board: board('Kh9d9c').board });
    expect(textOf(paired).headline).toBe('Not worth the whole stack: fold');
  });
});

describe('a close call', () => {
  const TINY = /too small to matter|worth about the same|costs? nothing|gives nothing away|just as well|nothing is lost/i;
  const CLOSE = /too close to tell apart/;
  const ROUGH = /looks better by about [\d.]+\u00a0bb, but the numbers are too rough to call this a mistake\.$/;

  it('is no nothing when everybody can see the gap', () => {
    // 0.15 bb in a pot of 6, forgiven only because the numbers are not exact.
    const edge = (gap: number, noise: number): DecisionFacts => withEv(caseOf('EDGE'), 1, 210 - gap, noise);
    expect(bodies(edge(3, 0)).join(' ')).toMatch(TINY);
    expect(idOf(edge(15, 50))).toBe('EDGE');
    for (const text of bodies(edge(15, 50))) {
      expect(text).toMatch(CLOSE);
      expect(text).not.toMatch(TINY);
    }
    const rare = withEv(caseOf('RARE_BUT_FINE'), 1, -60, 30);
    expect(idOf(rare)).toBe('RARE_BUT_FINE');
    expect(bodies(rare).join(' ')).not.toMatch(TINY);
  });

  it('is none where the table of options shows a loss, although the numbers are too rough for a mistake', () => {
    const call = decision({
      street: 2,
      pot: 2700,
      toCall: 650,
      equity: 0.2,
      options: [option('fold', { freq: 1 }), option('call', { to: 650, ev: -200, noise: 100 }), option('raise', { to: 2100, ev: -900 })],
      chosen: 1,
    });
    expect(verdict(call, 'standard')).toMatchObject({ grade: 'good', lossBb: 0, edge: true });
    expect(textOf(call).headline).toBe('Unusual, and folding looks better');
    for (const facts of [call, withEv(caseOf('EDGE'), 1, 165, 50)]) {
      expect(LEVELS.map((level) => textOf(facts, level).headline).join()).not.toMatch(/fine/i);
      for (const text of bodies(facts)) {
        expect(text).toMatch(ROUGH);
        expect(text).not.toMatch(CLOSE);
        expect(text).not.toMatch(TINY);
      }
    }
  });

  it('is never made of a play that looks worse, whatever else is said about it', async () => {
    let seen = 0;
    await fc.assert(
      fc.property(fc.oneof(anyDecision, anyReadDecision), anyLevel, (facts, level) => {
        const { verdict: v, text, reads } = reviewDecision(facts, level);
        if (!looksWorse(facts, v)) return;
        seen += 1;
        const said = [text.headline, text.body, ...text.points, reads?.headline, reads?.body].join(' ');
        expect(said).not.toMatch(/\bfine\b|too close|too small|well played/i);
      }),
      { numRuns: 6000 },
    );
    expect(seen).toBeGreaterThan(20);
  });

  it('is not called close where one play looks far better and only the numbers are rough', () => {
    const set = facing({ ...board('Kd9s4d'), hole: hole('4h4c'), pot: 1600, toCall: 400, had: 0.8, did: 'quiet', mix: 0, opponents: 2, tier: 'multiway', villains: [villain({ seat: 1 }), villain({ seat: 2 })], bet: { to: 1600, fold: 0.3, called: 0.7, ev: 4260 } });
    const justCalls = change(set, { options: set.options.map((o) => (o.action.kind === 'call' ? { ...o, ev: 3260 } : o)) });
    expect(verdict(justCalls, 'standard')).toMatchObject({ grade: 'good', loss: 0 });
    for (const text of bodies(justCalls)) {
      expect(text).toMatch(ROUGH);
      expect(text).not.toMatch(CLOSE);
    }
  });

  it('between sizes is measured against the usual size, not against a check', () => {
    const facts = caseOf('SIZE_EDGE');
    const better = withEv(facts, 0, 520, 60);
    expect(idOf(better)).toBe('SIZE_EDGE');
    for (const text of bodies(better)) expect(text).toMatch(TINY);
    const weaker = withEv(facts, 1, 355, 60);
    expect(textOf(weaker)).toMatchObject({ id: 'ROUGH_EDGE', headline: 'Right idea, unusual size' });
    for (const text of bodies(weaker)) expect(text).toMatch(/betting 4\.5\u00a0bb.*\. That looks better by about 0\.5\u00a0bb/);
    // The check that is part of the mix looks better than both sizes.
    const mixed = withEv(facts, 0, 460, 60);
    const both = change(mixed, { options: mixed.options.map((o, i) => ({ ...o, freq: [0.3, 0, 0.7][i] })) });
    expect(textOf(both)).toMatchObject({ id: 'ROUGH_EDGE', headline: 'Unusual, and checking looks better' });
    for (const text of bodies(both)) expect(text).toMatch(/betting 4\.5\u00a0bb.*\. Checking looks better by about 0\.6\u00a0bb/);
  });

  it('is on the edge of the range only when the question is whether to play', () => {
    const facts = decision({
      street: 0,
      spot: 'open',
      pot: 150,
      toCall: 50,
      position: 'SB',
      hole: hole('Qs9s'),
      equity: 0.55,
      options: [option('fold'), option('call', { to: 100, ev: 58 }), option('raise', { to: 250, freq: 1, ev: 60 })],
      chosen: 1,
    });
    expect(idOf(facts)).toBe('EDGE');
    expect(idOf(withEv(change(facts, { chosen: 0 }), 2, 3))).toBe('OPEN_EDGE');
  });

  it('is not decided by a price that prints the same number on both sides', () => {
    // Out of position in the blind: 25% needed. The value of the hand is what the call is worth.
    const plays = (likes: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
      facing({ pot: 1500, toCall: 500, had: 0.37, likes, did: 'fold', inPosition: false, position: 'BB', ...extra });
    const shown = (facts: DecisionFacts): string => {
      const { headline, body } = textOf(facts, 'beginner');
      return `${headline} | ${body}`;
    };
    expect(shown(plays(0.22))).toMatch(/^Hard to play out: fold \| .*25%.*22%\.$/);
    // 24.8% is less than 25%, but nobody can see it.
    expect(shown(plays(0.248))).toMatch(/^Right at the price \| Good fold: .*25%.*25%\./);
    expect(shown(change(plays(0.248), { chosen: -1 }))).toMatch(/^Right at the price \| /);
    // In a huge pot 0.9 points cost 4.7 bb. Then that is the reason, not a price of 40% for a hand worth 40%.
    const huge = facing({ street: 0, pot: 30_000, toCall: 20_400, had: 0.3955, did: 'quiet' });
    expect(verdict(huge, 'beginner').lossBb).toBeGreaterThan(4);
    expect(textOf(huge, 'beginner').body).toMatch(/4\.7\u00a0bb/);
    expect(textOf(huge, 'beginner').body).not.toMatch(/40%/);
  });

  it('is no second best for a play the verdict calls the best', () => {
    const half = (freq: number, likes = 0.255): DecisionFacts =>
      facing({ pot: 1200, toCall: 400, had: 0.3, likes, did: 'fold', mix: freq });
    expect(verdict(half(0.45), 'standard').grade).toBe('best');
    expect(verdict(half(0.45, 0.29), 'standard').grade).toBe('good');
    expect(['PART_OF_MIX', 'RARE_BUT_FINE']).not.toContain(idOf(half(0.45)));
    expect(['PART_OF_MIX', 'RARE_BUT_FINE']).toContain(idOf(half(0.2)));
    const third = half(0.33);
    const threeWays = change(third, {
      options: [...third.options.map((o) => ({ ...o, freq: 0.33 })), option('raise', { to: 1200, freq: 0.34, ev: third.options[1].ev })],
    });
    expect(verdict(threeWays, 'standard').grade).toBe('best');
    expect(idOf(threeWays)).not.toBe('RARE_BUT_FINE');
  });
});

describe('a win chance that nobody can know exactly', () => {
  const rough = (had: number, did: 'fold' | 'quiet' | 'bet'): DecisionFacts =>
    facing({
      street: 3,
      pot: 1800,
      toCall: 600,
      had,
      did,
      villains: caseOf('CLOSE_PRICE').villains.map((v) => ({ ...v, beaten: had })),
      ...(did === 'bet' ? { bet: { to: 1800, fold: 0.3, called: 0.1 } } : {}),
    });

  it('is said as a span in every sentence', () => {
    for (const had of [0.05, 0.13, 0.17, 0.33, 0.45, 0.6, 0.8]) {
      for (const did of ['fold', 'quiet', 'bet'] as const) {
        const facts = rough(had, did);
        const span = chanceText(facts);
        expect(span).toMatch(/^\d+ to \d+%$/);
        for (const level of LEVELS) {
          const s = readSpot(facts, verdict(facts, level), level);
          const texts = [...TEMPLATES.filter((t) => applies(t, s)).flatMap((t) => wordings(t, s)), ...textOf(facts, level).points];
          expect(texts.join(' ')).toContain(span);
          for (const text of texts) expect(text).not.toMatch(new RegExp(`(?<!to )\\b${Math.round(100 * had)}%`));
        }
      }
    }
  });

  it('is close to the price where the price is among what it can be', () => {
    for (const did of ['fold', 'quiet'] as const) {
      expect(textOf(rough(0.33, did))).toMatchObject({ id: 'CLOSE_PRICE', headline: 'Close to the price' });
      for (const text of bodies(rough(0.33, did))) expect(text).toMatch(/needed 25%/);
      expect(idOf(rough(0.6, did))).not.toBe('CLOSE_PRICE');
    }
    expect(bodies(rough(0.17, 'quiet')).join(' ')).toMatch(/Folding saves at least \d/);
  });

  it('leaves a sentence no larger amount than the verdict counts', () => {
    const fold = rough(0.37, 'fold');
    const sentences = (level: Level): readonly string[] => {
      const s = readSpot(fold, verdict(fold, level), level);
      return TEMPLATES.filter((t) => t.id === 'OVERFOLD' && applies(t, s)).flatMap((t) => wordings(t, s));
    };
    expect(LEVELS.flatMap(sentences).length).toBeGreaterThan(3);
    expect(verdict(fold, 'standard')).toMatchObject({ grade: 'inaccuracy', unsure: true });
    const { lossBb } = verdict(fold, 'standard');
    for (const text of LEVELS.flatMap(sentences)) {
      expect(text).toMatch(/ives? up at least|gave up at least/);
      for (const [, amount] of text.matchAll(/about ([\d.]+)\sbb/g)) expect(Number(amount)).toBeLessThanOrEqual(lossBb + 0.05);
    }
    expect(bodies(rough(0.17, 'fold')).join(' ')).not.toMatch(/Calling would lose/);
    const known = facing({ street: 3, pot: 1800, toCall: 600, had: 0.05, did: 'fold' });
    expect(bodies(known).join(' ')).toMatch(/Calling would lose about 4\.8\sbb/);
  });

  it('is no reason to say what another play would have gained', () => {
    const call = rough(0.2, 'quiet');
    expect(verdict(call, 'standard').free).toBe(true);
    for (const text of bodies(call)) {
      expect(text).toMatch(/looks better by about [\d.]+\u00a0bb, but the numbers are too rough/);
      expect(text).not.toMatch(/saves|gives up|is better/);
    }
  });
});

describe('a fold that was too tight', () => {
  it('says what the call is worth, not what the hand could win of this pot', () => {
    const nuts = facing({ street: 2, pot: 1650, toCall: 700, had: 0.98, likes: 0.98, did: 'fold', rank: 0.6 });
    const facts = change(nuts, { options: nuts.options.map((o) => (o.action.kind === 'call' ? { ...o, ev: 2630 } : o)) });
    expect(idOf(facts)).toBe('OVERFOLD');
    const said = bodies(facts).join(' ');
    expect(said).toMatch(/calling is worth about 26\.3\sbb/);
    expect(said).not.toMatch(/16\.\d/);
  });

  it('counts the hands that balanced play keeps here, not what a formula asks for', () => {
    const facts = caseOf('MDF_TOP');
    expect(facts.betFaced).toBe(0.5);
    for (const text of bodies(facts)) {
      expect(text).toMatch(/53%/);
      expect(text).not.toMatch(/67%|any bluff|\bMDF\b/);
    }
  });

  const folded = (raise: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
    facing({ street: 0, spot: 'vs-open', hole: hole('AhTs'), pot: 400, toCall: 200, had: 0.58, likes: 0.5, did: 'fold', behind: 0, bet: { to: 700, fold: 0.05, called: 0.45, ev: raise }, ...extra });

  it('says what a raise adds, and that a call is as good where it adds nothing', () => {
    expect(bodies(folded(160)).join(' ')).toMatch(/it is worth about 0\.6\sbb more than a call/);
    for (const text of bodies(folded(102))) expect(text).toMatch(/Calling and raising to 7\sbb are both right\.$/);
  });

  it('says whom the win chance counts while others can still act', () => {
    expect(bodies(folded(160)).join(' ')).not.toMatch(/against/);
    for (const text of bodies(folded(160, { behind: 2, opponents: 3 }))) expect(text).toMatch(/had 58% against the players already in/);
  });
});

describe('a fold for nothing', () => {
  it('is named even where there was nothing else to think about', () => {
    const facts = decision({ tier: 'none', options: [option('fold'), option('check', { freq: 1, ev: 90 })], chosen: 0 });
    expect(idOf(facts)).toBe('FREE_FOLD');
    expect(idOf(change(facts, { chosen: 1 }))).toBe('NO_CHOICE');
  });

  it('promises a card only while one is to come', () => {
    const worthless = (street: 0 | 1 | 2 | 3): string =>
      bodies(decision({ street, pot: 1000, equity: 0, options: [option('fold'), option('check', { freq: 1, ev: 0 })], chosen: 0 })).join(' ');
    for (const street of [0, 1, 2] as const) expect(worthless(street)).toMatch(/the next card can always help/);
    expect(worthless(3)).toMatch(/Staying in was free\./);
    expect(worthless(3)).not.toMatch(/next card/);
  });
});

describe('before the flop', () => {
  it('an all-in with players behind is not judged by the win chance against all of them', () => {
    const allIn = (had: number, likes: number, did: 'fold' | 'quiet'): DecisionFacts => {
      const villains = [villain({ width: 0.1 }), villain({ seat: 2, name: 'Mara', position: 'BB' })];
      const facts = facing({ street: 0, spot: 'vs-4bet', hole: hole('Kc5h'), pot: 7000, toCall: 3000, stack: 3000, effective: 3000, had, likes, did, behind: 1, opponents: 2, villains });
      return change(facts, { options: facts.options.map((o) => ({ ...o, allIn: o.action.kind === 'call' })) });
    };
    expect(textOf(allIn(0.17, 0.35, 'quiet'))).toMatchObject({ id: 'STACKOFF', headline: 'All-in: call' });
    for (const text of bodies(allIn(0.17, 0.35, 'quiet'))) expect(text).toMatch(/has 17% .*, and more as soon as one of them folds\. All in all that is worth 35%, and you needed 30%\./);
    expect(textOf(allIn(0.34, 0.25, 'fold'))).toMatchObject({ id: 'STACKOFF', headline: 'All-in: fold' });
    for (const text of bodies(allIn(0.34, 0.25, 'fold'))) expect(text).toMatch(/has 34% .*, and less as soon as somebody else joins in\. All in all that is worth 25%/);
    // Where both say the same, the plain comparison is enough.
    for (const text of bodies(allIn(0.4, 0.42, 'quiet'))) expect(text).toMatch(/40% against the players already in/);
    // The card shows both, too.
    expect(priceBar(allIn(0.17, 0.35, 'quiet'))).toMatchObject({ had: 0.17, playsLike: expect.closeTo(0.35, 6) });
  });

  const blind = (cards: string, had: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
    decision({
      street: 0,
      spot: 'open',
      pot: 150,
      toCall: 50,
      position: 'SB',
      behind: 1,
      hole: hole(cards),
      equity: had,
      options: [
        option('fold', { rangeFreq: 0.2 }),
        option('call', { to: 100, ev: 20, rangeFreq: 0.4 }),
        option('raise', { to: 300, freq: 1, ev: 90, rangeFreq: 0.4, response: { fold: 0.4, equityWhenCalled: had - 0.05 } }),
      ],
      chosen: 1,
      ...extra,
    });

  it('a limp is wrong on principle only where balanced play never limps', () => {
    expect(idOf(blind('Ts8c', 0.48))).not.toBe('LIMP');
    expect(textOf(blind('9s9c', 0.72))).toMatchObject({ id: 'LIMP', headline: 'Strong hand: raise' });
    expect(textOf(caseOf('LIMP')).headline).toBe('Good enough to play? Raise');
  });

  it('nobody has shown anything yet, so the other hand is a random one', () => {
    const limp = blind('Ts8c', 0.48, {
      options: [option('fold', { freq: 0 }), option('call', { to: 100, freq: 1, ev: 40 })],
      chosen: 1,
    });
    expect(idOf(limp)).toBe('GOOD_CALL');
    expect(bodies(limp).join(' ')).toMatch(/against a random hand/);
  });

  it('a hand that is folded four times in five is too loose to open', () => {
    const facts = caseOf('OPEN_LOOSE');
    const often = (fold: number): DecisionFacts =>
      change(facts, { options: facts.options.map((o) => ({ ...o, freq: o.action.kind === 'fold' ? fold : (1 - fold) / 8 })) });
    expect(idOf(often(0.85))).toBe('OPEN_LOOSE');
    expect(idOf(often(0.6))).not.toBe('OPEN_LOOSE');
  });

  it('a fold is explained without figures for the raise, and pairs are more than one', () => {
    // Threes are raised, so twos are a close fold and not one without a thought.
    const raised = range('33');
    const strategyGrid = [raised.map((share) => 1 - share), raised];
    const facts = firstIn('2s2d', 'fold', -20, { strategyGrid });
    const unknown = change(facts, { options: facts.options.map((o) => ({ ...o, response: null })) });
    expect(idOf(unknown)).toBe('OPEN_FOLD');
    expect(bodies(unknown).join(' ')).toMatch(/pocket twos are just too weak .* Raising them would lose about 0\.2\u00a0bb/i);
    expect(bodies(unknown).join(' ')).not.toMatch(/when called/);
    const alone = change(facts, { options: [option('fold', { freq: 1 }), option('call', { to: 100, ev: -20 })] });
    expect(idOf(alone)).toBe('OPEN_FOLD');
    expect(bodies(alone).join(' ')).not.toMatch(/Raising/);
  });

  it('a free look with aces is a trap, not a weak hand', () => {
    const facts = caseOf('FREE_FLOP');
    const aces = change(facts, { hole: hole('AsAd'), equity: 0.85, options: facts.options.map((o) => ({ ...o, response: o.response && { ...o.response, equityWhenCalled: 0.5 } })) });
    expect(idOf(aces)).toBe('FREE_FLOP');
    expect(bodies(aces).join(' ')).toMatch(/pocket aces/);
    expect(bodies(aces).join(' ')).not.toMatch(/not strong enough|no reason to put/);
  });

  it('a small pair has something or hardly anything to win, but never zero times the call', () => {
    const facts = caseOf('SET_MINE');
    const short = change(facts, { stack: 1200, effective: 1200 });
    expect(bodies(short).join(' ')).toMatch(/hardly anything is left behind after the call/);
    expect(bodies(short).join(' ')).not.toMatch(/times the call/);
  });

  it('the big blind is a discount against the first raise only', () => {
    for (const id of ['BB_OVERFOLD', 'BB_DEFEND', 'BB_TOO_LOOSE', 'BB_FOLD']) {
      expect(idOf(change(caseOf(id), { spot: 'vs-3bet' }))).not.toMatch(/^BB_/);
    }
  });

  it('ace-king is no bluff, whatever it blocks', () => {
    expect(idOf(change(caseOf('3BET_BLOCKER'), { hole: hole('AsKs') }))).not.toBe('3BET_BLOCKER');
  });
});

describe('a draw', () => {
  it('is not too expensive when a small bet more pays for it', () => {
    // 20% to hit and 25% needed: a tenth of the pot more per hit is enough, and there are 80 bb behind.
    const cheap = facing({
      ...board('Kh7h2c5s'),
      hole: hole('9h8h'),
      pot: 3000,
      toCall: 830,
      had: 0.2,
      likes: 0.15,
      did: 'quiet',
      next: next(9, 0, 0.4, 46),
      villains: [villain({ beaten: 0.02 })],
    });
    expect(idOf(cheap)).not.toBe('DRAW_NOT_PAID');
    expect(idOf(change(cheap, { stack: 900, effective: 900 }))).toBe('DRAW_NOT_PAID');
  });

  it('is strong from eight cards on, and its card is free only when nobody can bet any more', () => {
    const facts = caseOf('DRAW_CHECK');
    const turn = (outs: number): DecisionFacts => change(facts, { ...board('Th9h3c2s'), next: next(outs, 0, 0.5, 46) });
    expect(idOf(turn(8))).toBe('DRAW_CHECK');
    expect(idOf(turn(7))).not.toBe('DRAW_CHECK');
    expect(bodies(facts).join(' ')).toMatch(/for free/);
    const early = change(facts, { behind: 1, inPosition: false, spot: 'first-to-act' });
    expect(idOf(early)).toBe('DRAW_CHECK');
    expect(textOf(early).headline).toBe('Strong draw: check');
    expect(bodies(early).join(' ')).not.toMatch(/for free/);
    for (const text of [...bodies(facts), ...bodies(early)]) expect(text).not.toMatch(/push/);
  });

  it('is still a draw when it is a pair as well', () => {
    // KhTh on TsJhQs4h: a pair, an open straight draw and a flush draw, ahead of a little more than half.
    const pairAndDraw = change(caseOf('POT_CONTROL'), { ...board('TsJhQs4h'), hole: hole('KhTh'), next: next(17, 0, 0.78, 46), villains: [villain({ beaten: 0.55 })] });
    expect(bodies(pairAndDraw).join(' ')).not.toMatch(/medium|small pot/i);
    const answered = (allIn: boolean, raise: number): DecisionFacts =>
      change(pairAndDraw, { options: pairAndDraw.options.map((o) => ({ ...o, allIn: allIn && o.response !== null, response: o.response && { ...o.response, raise } })) });
    expect(idOf(answered(false, 0.17))).toBe('DRAW_CHECK');
    // An all-in cannot be raised, so its folds are what counts.
    expect(idOf(answered(true, 0))).toBe('DRAW_CHECK');
    expect(textOf(answered(true, 0)).body).toMatch(/^An all-in needs \d\d% folds and gets \d\d%, and when called this draw wins only 36%\./);
  });
});

describe('on the river', () => {
  it('half is not more than half', () => {
    const thin = caseOf('THIN_VALUE');
    const called = (equityWhenCalled: number): DecisionFacts =>
      change(thin, { options: thin.options.map((o) => ({ ...o, response: o.response && { ...o.response, equityWhenCalled } })) });
    expect(idOf(called(0.51))).toBe('THIN_VALUE');
    expect(idOf(called(0.502))).not.toBe('THIN_VALUE');
  });

  it('a showdown is free only for whoever acts last', () => {
    const facts = caseOf('TOO_THIN');
    expect(bodies(facts).join(' ')).toMatch(/free showdown/);
    const early = change(facts, { behind: 1, inPosition: false, spot: 'first-to-act' });
    expect(idOf(early)).toBe('TOO_THIN');
    expect(bodies(early).join(' ')).not.toMatch(/free showdown/);
  });

  it('there is no next card to wait for', () => {
    const trap = (inPosition: boolean): DecisionFacts =>
      change(caseOf('TRAP'), { ...board('AhAd7c4s2d'), next: null, inPosition, behind: inPosition ? 0 : 1 });
    expect(textOf(trap(false))).toMatchObject({ id: 'TRAP', headline: 'Far ahead: let them bet' });
    expect(allText(trap(false))).not.toMatch(/next card|catch up/);
    // Last to act, a check wins nothing any more.
    expect(idOf(trap(true))).not.toBe('TRAP');
  });

  it('a bluff-catcher beats next to nothing but bluffs', () => {
    const catcher = (pairs: number): DecisionFacts =>
      change(caseOf('BLUFFCATCH'), {
        villains: [villain(made(['two-pair', 0.4, 0], ['weak-pair', pairs, 1], ['top-pair', 0.18 - pairs, 0], ['nothing', 0.42, 1]))],
      });
    expect(idOf(catcher(0.02))).toBe('BLUFFCATCH');
    expect(idOf(catcher(0.08))).not.toBe('BLUFFCATCH');
  });

  it('bluffs that beat the hero are bluffs all the same', () => {
    // Queen-high on T3225: three in ten hands are nothing, and a third of those have a king.
    const queenHigh = (beaten: number): DecisionFacts =>
      facing({
        ...board('Ts3d2d2s5h'),
        hole: hole('9dQs'),
        pot: 1000,
        toCall: 380,
        had: 0.3 * beaten,
        did: 'quiet',
        villains: [villain(made(['trips', 0.1, 0], ['top-pair', 0.6, 0], ['nothing', 0.3, beaten]))],
      });
    expect(idOf(queenHigh(0.66))).toBe('UNDERBLUFFED');
    expect(allText(queenHigh(0.66))).not.toMatch(/20% (?:bluffs|of the hands Kit bets here are bluffs)|bets here are bluffs,|Not enough bluffs/);
    expect(allText(queenHigh(0.66))).toMatch(/bluffs you beat|that is just 20% of the hands/);
    // Whoever beats none of them is not looking for a bluff any more.
    const nothing = queenHigh(0.01);
    expect(textOf(nothing).headline).toBe('You beat nothing here: fold');
    expect(allText(nothing)).not.toMatch(/only beat bluffs|almost never/);
    // With every bluff beaten both are the same number.
    expect(textOf(queenHigh(0.68)).headline).toBe('You beat too little: fold');
    expect(textOf(caseOf('UNDERBLUFFED')).headline).toBe('Not enough bluffs: fold');
  });

  it('a hand that wins now and then does not almost never win', () => {
    const bluff = (equity: number): DecisionFacts => change(caseOf('GOOD_BLUFF'), { equity });
    expect(bodies(bluff(0.05)).join(' ')).toMatch(/almost never wins a showdown/);
    expect(bodies(bluff(0.2)).join(' ')).not.toMatch(/almost never/);
  });
});

describe('a board', () => {
  it('makes hands strong only in comparison with the other side, and the words say so', () => {
    // A range that is nearly all air: against it even one pair wins four times in five.
    const off = change(caseOf('VALUE_BET'), { rangeEquity: 0.08, nuts: { hero: 0.01, villain: 0.78 }, villains: [villain(made(['top-pair', 0.6, 1], ['nothing', 0.4, 1]))] });
    expect(pointsOf(off)).toMatch(/1% of it is a big favourite, against 78% of Kit's\./);
    expect(pointsOf(off)).not.toMatch(/very strong/);
    const weak = change(off, { nuts: { hero: 0, villain: 0 } });
    expect(pointsOf(weak)).toMatch(/none of it is a big favourite, against none of Kit's\./);
    expect(textOf(weak, 'beginner').points.join(' ')).toMatch(/none of them are big favourites/);
  });

  it('that is nearly even favours nobody', () => {
    const poor = caseOf('CBET_BAD_BOARD');
    expect(idOf(change(poor, { rangeEquity: 0.49, nuts: { hero: 0.05, villain: 0.06 } }))).not.toBe('CBET_BAD_BOARD');
    expect(idOf(change(poor, { rangeEquity: 0.45, nuts: { hero: 0.05, villain: 0.06 } }))).toBe('CBET_BAD_BOARD');
    expect(idOf(change(caseOf('DONK'), { rangeEquity: 0.49 }))).not.toBe('DONK');
  });

  it('favours the hands of one opponent, not of three compared by one', () => {
    const crowd = change(caseOf('CBET_BAD_BOARD'), { ...three, rangeEquity: 0.33 });
    expect(allText(crowd)).not.toMatch(/big favourites?, against/);
    expect(pointsOf(caseOf('VALUE_BET'))).toMatch(/big favourite, against/);
  });
});

describe('an unusual play', () => {
  it('is compared with everything the solver does instead', () => {
    const called = (raises: number): DecisionFacts =>
      decision({
        street: 0,
        spot: 'vs-limp',
        hole: hole('Qs7s'),
        pot: 250,
        toCall: 100,
        tier: 'estimate',
        options: [
          option('fold', { freq: 1 - raises, noise: 6 }),
          option('call', { to: 100, ev: -11, noise: 6 }),
          option('raise', { to: 300, freq: raises, noise: 6 }),
        ],
        chosen: 1,
      });
    expect(idOf(called(0.36))).toBe('EDGE');
    for (const text of bodies(called(0.36))) expect(text).toMatch(/ or .*all three are too close/);
    for (const text of bodies(called(0.2))) expect(text).toMatch(/the two are too close/);
  });
});

describe('a size', () => {
  it('has its own grammar when it is all of the stack', () => {
    const facts = caseOf('TOO_BIG_MERGED');
    const allIn = change(facts, { options: facts.options.map((o, i) => (i === facts.chosen ? { ...o, allIn: true } : o)) });
    expect(bodies(allIn).join(' ')).toMatch(/All-in, mostly better hands call/);
    expect(bodies(allIn).join(' ')).not.toMatch(/at all-in/i);
    expect(bodies(facts).join(' ')).toMatch(/At the size of the pot, mostly better hands call|At [a-z0-9% -]+, mostly better hands call/);
  });

  it('before the flop is about what it risks, not about who calls', () => {
    const eights = (to: number): DecisionFacts =>
      decision({
        street: 0,
        spot: 'open',
        hole: hole('8c8h'),
        pot: 150,
        toCall: 100,
        equity: 0.5,
        options: [
          option('fold'),
          option('raise', { to: 220, freq: 1, ev: 110, response: { fold: 0.4, equityWhenCalled: 0.55 } }),
          option('raise', { to, ev: -230, response: { fold: 0.85, equityWhenCalled: 0.4 } }),
        ],
        chosen: 2,
      });
    expect(idOf(eights(8470))).toBe('SIZE_ONLY');
    for (const text of bodies(eights(8470))) expect(text).toMatch(/84\.7\u00a0bb .*1\.5\u00a0bb/);
    expect(allText(eights(8470))).not.toMatch(/medium hand|better hands/i);
  });

  it('that better hands mostly call is one that wins clearly less than half', () => {
    const called = (equityWhenCalled: number): DecisionFacts => {
      const facts = caseOf('TOO_BIG_MERGED');
      return change(facts, { options: facts.options.map((o, i) => (i === facts.chosen && o.response ? { ...o, response: { ...o.response, equityWhenCalled } } : o)) });
    };
    expect(idOf(called(0.4))).toBe('TOO_BIG_MERGED');
    expect(idOf(called(0.49))).toBe('SIZE_ONLY');
  });
});

describe('a limped pot', () => {
  const button = (behind: number): DecisionFacts => change(caseOf('TOO_WEAK_TO_LIMP'), { behind });

  it('is not won with a chance that counts only half of the players', () => {
    expect(bodies(button(1)).join(' ')).toMatch(/Your 40% counts only the player who called, and one player can still come in behind you/);
    expect(bodies(button(0)).join(' ')).not.toMatch(/behind you/);
  });

  it('is entered against the players who are in it', () => {
    const facts = caseOf('CHEAP_CALL');
    expect(bodies(facts).join(' ')).toMatch(/54% against the player already in/);
    const crowd = change(facts, { opponents: 3, villains: [...facts.villains, villain({ seat: 3, name: 'Theo', position: 'CO' })] });
    expect(bodies(crowd).join(' ')).toMatch(/54% against the players already in/);
  });
});

describe('a seat', () => {
  it('has its name, or words a beginner knows', () => {
    const at = (position: DecisionFacts['position']): DecisionFacts => change(caseOf('OPEN_LOOSE'), { position });
    expect(bodies(at('LJ'), ['standard']).join(' ')).toMatch(/is a fold from the lojack/);
    expect(bodies(at('LJ'), ['beginner']).join(' ')).toMatch(/is a fold from this seat/);
    expect(bodies(at('SB'), ['beginner']).join(' ')).toMatch(/is a fold from the small blind/);
    const raised = (position: DecisionFacts['position']): DecisionFacts =>
      change(caseOf('BB_FOLD'), { villains: [{ ...caseOf('BB_FOLD').villains[0], position }] });
    expect(bodies(raised('CO'), ['standard']).join(' ')).toMatch(/raise from the cutoff/);
    expect(bodies(raised('CO'), ['beginner']).join(' ')).toMatch(/raise from a late seat/);
    expect(bodies(raised('UTG'), ['beginner']).join(' ')).toMatch(/raise from an early seat/);
    expect(bodies(raised('BTN'), ['beginner']).join(' ')).toMatch(/raise from the button/);
  });
});

describe('a first raise', () => {
  it('is measured against a fold, whatever else the hand could do', () => {
    // Ace-four suited, heads-up with 14 bb: all-in and just calling are both worth 1 bb.
    const facts = (raise: number, call: number): DecisionFacts =>
      decision({
        street: 0,
        spot: 'open',
        hole: hole('Ah4h'),
        pot: 150,
        toCall: 50,
        behind: 1,
        equity: 0.59,
        options: [
          option('fold'),
          option('call', { to: 100, ev: call }),
          option('raise', { to: 1480, freq: 1, ev: raise, response: { fold: 0.71, equityWhenCalled: 0.47 } }),
        ],
        chosen: 2,
      });
    expect(idOf(facts(99, 98))).toBe('OPEN_RAISE');
    expect(bodies(facts(99, 98)).join(' ')).toMatch(/is strong enough .* worth about 1\u00a0bb more than folding/);
    expect(bodies(facts(99, 98)).join(' ')).not.toMatch(/just strong enough/);
    expect(bodies(facts(4, 3)).join(' ')).toMatch(/is just strong enough/);
  });

  it('against one player left names that player', () => {
    const facts = change(firstIn('AsJd', 'fold', 45), { opponents: 1, behind: 1, villains: [villain()], position: 'SB' });
    expect(bodies(facts).join(' ')).toMatch(/Kit folds 50% of the time/);
    expect(bodies(facts).join(' ')).not.toMatch(/everyone/i);
  });
});
