import { describe, expect, it } from 'vitest';
import type { BotStyle, DecisionFacts, HandFacts, OptionFacts, Tier } from '@/brain/types';
import { HERO } from '@/poker/rules';
import { playHand } from '@/poker/testing';
import type { HandState, Street } from '@/poker/types';
import { BAD_BEAT, MISSED_VALUE } from './fixtures';
import { steps, type Step } from './line';
import { against } from './readCases';
import { outcome } from './outcome';
import { reviewHand } from './review';
import { range } from './testCases';
import { decision, option, villain } from './testing';
import type { HandReview, Outcome, OutcomeTone } from './types';

const BB = 200;
/** What to change about one of the hero's decisions. Without it every decision is the only right one. */
interface Twist {
  /** Which action of the hero, counted from 0. */
  readonly at: number;
  /** What would have been better, and by how much, in big blinds. A call instead of a fold is worth what its price says. */
  readonly better?: 'fold' | 'quiet' | 'bet' | 'size';
  readonly loss?: number;
  readonly equity?: number;
  /** What the hand is worth after a call, as a share of the pot. */
  readonly likes?: number;
  /** Leaves out the gap that otherwise separates the best option from the rest. */
  readonly isClose?: boolean;
  /** Balanced play does now and then what the hero did. */
  readonly isRare?: boolean;
  readonly isRough?: boolean;
  readonly folds?: number;
  readonly rank?: number;
  readonly tier?: Tier;
  readonly noise?: number;
  readonly spot?: DecisionFacts['spot'];
  /** The opponent has a style of their own, and this is what changes with it. */
  readonly really?: Parameters<typeof against>[2] & { readonly style: BotStyle };
}

interface Tale {
  readonly stacks: readonly number[];
  readonly line: string;
  readonly holes?: readonly (string | undefined)[];
  readonly board?: string;
  readonly twists?: readonly Twist[];
  /** Win chances against the real cards at the start of each street. */
  readonly chances?: readonly number[];
  readonly allIn?: { readonly street: Street; readonly equity: number };
}

const FEW = range('AKs', 'AKo', 'KQs', '88', '76s', '54s', 'JTs').map((x) => x / 2);

/** The facts of one decision, as far as an outcome looks at them. */
function factsOf({ before, action, street, event }: Step, index: number, twist: Twist | undefined): DecisionFacts {
  const { pot, currentBet, players } = before;
  const me = players[HERO];
  const toCall = currentBet - me.bet;
  const likes = twist?.likes ?? twist?.equity ?? 0.6;
  const callEv = likes * (pot + toCall) - toCall;
  const response = { fold: twist?.folds ?? 0.5, equityWhenCalled: 0.3, equityWhenFolded: 0.7, raise: 0 };
  const kinds: OptionFacts[] =
    toCall > 0
      ? [option('fold', { to: me.bet }), option('call', { to: currentBet, ev: callEv }), option('raise', { to: 3 * currentBet, response })]
      : [option('check', { to: me.bet }), option(street === 0 ? 'raise' : 'bet', { to: currentBet + pot, response })];
  // The hero's own size, and the fold that no list offers when checking is free.
  const isListed = kinds.some((o) => o.action.kind === action.kind && (o.action.kind === 'fold' || o.action.kind === 'check' || o.action.to === action.to));
  const all = isListed ? kinds : [...kinds, option(action.kind, { to: action.to, response })];
  const chosen = all.findIndex((o) => o.action.kind === action.kind && (action.kind === 'fold' || action.kind === 'check' || o.action.to === action.to));

  const wanted = twist?.better
    ? { fold: ['fold'], quiet: ['check', 'call'], bet: ['bet', 'raise'], size: ['bet', 'raise'] }[twist.better]
    : [];
  const other = all.findIndex((o, i) => i !== chosen && wanted.includes(o.action.kind));
  const isWrong = other >= 0 && (twist?.better !== 'size' || all[chosen].response !== null);
  const best = isWrong ? other : chosen;
  const loss = isWrong ? (twist?.loss ?? 0) * BB : 0;
  const kindAt = (i: number): string => all[i].action.kind;
  /** A fold is worth nothing and a call what its price says. Around them the gap is as large as it was asked for. */
  const top =
    kindAt(best) === 'fold' ? 0 : kindAt(best) === 'call' ? callEv : kindAt(chosen) === 'fold' ? loss : kindAt(chosen) === 'call' ? callEv + loss : 3 * BB;
  const valueOf = (o: OptionFacts, i: number): number => {
    if (o.action.kind === 'fold') return 0;
    if (i === best) return top;
    return i === chosen ? top - loss : twist?.isClose ? o.ev : Math.min(o.ev, top - 0.3 * BB);
  };
  const rare = isWrong && twist?.isRare ? 0.05 : 0;
  const freqOf = (i: number): number => (i === best ? 1 - rare : i === chosen ? rare : 0);
  const options = all.map((o, i) => ({ ...o, freq: freqOf(i), rangeFreq: freqOf(i), ev: valueOf(o, i), noise: i === chosen ? (twist?.noise ?? 0) * BB : 0 }));
  const facts = decision({
    index,
    event,
    street,
    board: before.board,
    hole: before.config.seats[HERO].hole,
    bb: BB,
    pot,
    toCall,
    stack: me.stack,
    options,
    chosen,
    spot: twist?.spot ?? (street === 0 ? (currentBet > BB ? 'vs-open' : 'open') : toCall > 0 ? 'vs-bet' : 'checked-to'),
    equity: twist?.equity ?? 0.6,
    rank: twist?.rank ?? 0.3,
    tier: twist?.tier ?? 'solver',
    villains: [villain({ seat: 1, name: 'Bot 1', ...(twist?.isRough && { grid: FEW }) })],
  });
  return twist?.really ? against(twist.really.style, facts, twist.really) : facts;
}

function tell({ stacks, line, holes, board, twists = [], chances = [], allIn }: Tale): { readonly state: HandState; readonly review: HandReview } {
  const state = playHand(stacks, line, { holes, board });
  const own = steps(state).filter((step) => step.seat === HERO);
  const facts: HandFacts = {
    handId: state.config.id,
    decisions: own.map((step, i) => factsOf(step, i, twists.find((t) => t.at === i))),
    luck: chances.map((vsCards, street) => ({ street: street as Street, board: [], vsRange: 0.5, vsCards, pot: 0 })),
    allInEv: allIn ? { ...allIn, net: 0 } : null,
  };
  return { state, review: reviewHand(state, facts, 'standard') };
}

const outcomeOf = (tale: Tale): Outcome => tell(tale).review.outcome;

const two = [20_000, 20_000];
/** The hero has the better hand and wins at the end. */
const winner = { holes: ['AhAd', '7c2s'], board: 'Ks9h4d3c8s' };
/** The hero has the worse one. */
const loser = { holes: ['7c2s', 'AhAd'], board: 'Ks9h4d3c8s' };

/** Nobody has the better one. */
const equal = { holes: ['AhKd', 'AdKh'], board: 'Ks9h4d3c8s' };

/** Raise, bet, bet, bet and a call every time. */
const bigPot = '600 c | x 800 c | x 1600 c | x 3200 c';
/** The opponent bets every street, the hero calls three times. */
const calledDown = '600 c | 800 c | 1600 c | 3200 c';

const looseRaise: Twist = { at: 0, better: 'fold', loss: 0.04 };

const check = (tale: Tale, tone: OutcomeTone, label: string, text: RegExp | string): void => {
  const told = outcomeOf(tale);
  expect([told.label, told.tone]).toEqual([label, tone]);
  if (typeof text === 'string') expect(told.text).toBe(text);
  else expect(told.text).toMatch(text);
};

describe('a mistake is named, whatever the cards did', () => {
  it.each<[string, Tale, string, RegExp | string]>([
    [
      'folding for free',
      { stacks: two, line: '600 c | x x | x f', twists: [{ at: 2, better: 'quiet', loss: 2 }] },
      'Given away',
      'Checking on the turn was free, so there was no reason to give the hand up.',
    ],
    [
      'folding a hand worth opening',
      { stacks: two, line: 'f', twists: [{ at: 0, better: 'bet', loss: 2 }] },
      'Too tight',
      'This hand was worth playing: folding it gives up about 2\u00a0bb on average.',
    ],
    [
      'folding with a good price',
      { stacks: two, line: '600 c | 800 f', twists: [{ at: 1, better: 'quiet', equity: 0.6 }] },
      'Too tight',
      // 60% of the 14 bb in the middle after a call, minus the 4 bb it costs.
      'On the flop you had 60% and needed only 29%, so folding gives up about 4.4\u00a0bb on average.',
    ],
    [
      'folding with a price that is only just right on paper',
      { stacks: two, line: '600 c | 800 f', twists: [{ at: 1, better: 'quiet', equity: 0.29, likes: 0.5 }] },
      'Too tight',
      // Needed: 4 of 14 bb, which is 29% as well.
      'A call on the flop was better, so folding gives up about 3\u00a0bb on average.',
    ],
    [
      'folding where a raise was the point',
      { stacks: two, line: '600 c | 800 f', twists: [{ at: 1, better: 'bet', loss: 3, equity: 0.2 }] },
      'Too tight',
      'A raise on the flop was better, so folding gives up about 3\u00a0bb on average.',
    ],
    [
      'the wrong size in a hand that was won',
      { stacks: two, line: bigPot, ...winner, twists: [{ at: 3, better: 'size', loss: 7 }] },
      'Wrong size',
      'You won, but the size on the river gives up about 7\u00a0bb on average.',
    ],
    [
      'the wrong size in a hand that was lost',
      { stacks: two, line: bigPot, ...loser, twists: [{ at: 3, better: 'size', loss: 7 }] },
      'Wrong size',
      'The idea was right, but the size on the river gives up about 7\u00a0bb on average.',
    ],
    [
      'a missed bet in a hand that was won',
      { stacks: two, line: '600 c | x 800 c | x 1600 c | x x', ...winner, twists: [{ at: 3, better: 'bet', loss: 10 }] },
      'Chance missed',
      'You won, but a bet on the river is worth about 10\u00a0bb more on average.',
    ],
    [
      'a missed bet in a hand with a split pot',
      { stacks: two, line: '600 c | x 800 c | x 1600 c | x x', ...equal, twists: [{ at: 3, better: 'bet', loss: 10 }] },
      'Chance missed',
      'The pot was split, but a bet on the river is worth about 10\u00a0bb more on average.',
    ],
    [
      'a missed bet in a hand that was lost',
      { stacks: two, line: '600 c | x 800 c | x 1600 c | x x', ...loser, twists: [{ at: 3, better: 'bet', loss: 10 }] },
      'Chance missed',
      'Whatever the cards did this time, a bet on the river is worth about 10\u00a0bb more on average.',
    ],
    [
      'a bad call that lost',
      { stacks: two, line: calledDown, ...loser, twists: [{ at: 3, better: 'fold', loss: 3.6, equity: 0.2 }] },
      'Avoidable',
      'Folding on the river saves about 3.6\u00a0bb on average, however the cards fall.',
    ],
    [
      'a bad call that got half of the pot',
      { stacks: two, line: calledDown, ...equal, twists: [{ at: 3, better: 'fold', loss: 3.6, equity: 0.2 }] },
      'Avoidable',
      'The pot was split this time, but folding on the river saves about 3.6\u00a0bb on average.',
    ],
    [
      'a bad call that won',
      { stacks: two, line: calledDown, ...winner, twists: [{ at: 3, better: 'fold', loss: 3.6, equity: 0.2 }] },
      'Got lucky',
      'The call on the river needed 26% and had 20%, so over time it loses about 3.6\u00a0bb.',
    ],
    [
      'a call with enough on paper that won',
      { stacks: two, line: calledDown, ...winner, twists: [{ at: 1, better: 'fold', loss: 4, equity: 0.5 }] },
      'Got lucky',
      'The call on the flop won this time, but over time it loses about 4\u00a0bb.',
    ],
    [
      'a bad bet that lost',
      { stacks: two, line: bigPot, ...loser, twists: [{ at: 3, better: 'quiet', loss: 4 }] },
      'Avoidable',
      'Checking on the river is better by about 4\u00a0bb on average, however the cards fall.',
    ],
    [
      'a bad bet that was called and won',
      { stacks: two, line: bigPot, ...winner, twists: [{ at: 3, better: 'quiet', loss: 4 }] },
      'Got lucky',
      'It won this time, but checking on the river is better by about 4\u00a0bb on average.',
    ],
    [
      'a bad bluff that worked',
      { stacks: two, line: '600 c | x x | x x | x 1200 f', twists: [{ at: 3, better: 'quiet', loss: 2, folds: 0.3, equity: 0.1 }] },
      'It worked',
      /^This time it worked, but Bot 1 folds only 30% of the time here, and you needed \d\d%\.$/,
    ],
  ])('%s', (_, tale, label, text) => check(tale, 'bad', label, text));

  it('gives a win chance that nobody can know exactly as a span, and leaves it out close to the price', () => {
    const call = (line: string, equity: number, loss: number): Tale => ({ stacks: two, line, ...winner, twists: [{ at: 3, better: 'fold', loss, equity, isRough: true }] });
    check(call(calledDown, 0.05, 12), 'bad', 'Got lucky', /^The call on the river needed 26% and had 0 to 15%, so over time it loses /);
    expect(outcomeOf(call('600 c | 800 c | 1600 c | 4000 c', 0.22, 5)).text).toMatch(/^The call on the river won this time, but over time it loses at least [\d.]+\u00a0bb\.$/);
    const right: Tale = { stacks: two, line: calledDown, ...loser, holes: ['QcQd', 'AhAd'], twists: [{ at: 3, equity: 0.5, isRough: true }] };
    check(right, 'neutral', 'Right call', /you had 40 to 60% against all the hands Bot 1 can have here and needed only 26%/);
    expect(outcomeOf({ ...right, twists: [{ at: 3, equity: 0.32, isRough: true }] }).label).toBe('Second best');
  });

  it('admits that a wrong fold would have lost once the winner has shown', () => {
    const tale: Tale = {
      stacks: [20_000, 20_000, 20_000],
      line: '600 c c | 800 c f | x x | x x',
      holes: ['7c2s', 'AhAd', 'QcQd'],
      board: 'Ks9h4d3c8s',
      twists: [{ at: 1, better: 'quiet', equity: 0.6 }],
    };
    check(tale, 'bad', 'Too tight', /^It saved chips this time, but on the flop you had 60%/);
  });

  it('takes the most expensive of several', () => {
    const outcome = outcomeOf({ stacks: two, line: bigPot, ...loser, twists: [{ at: 1, better: 'quiet', loss: 2 }, { at: 2, better: 'quiet', loss: 5 }] });
    expect(outcome.text).toBe('Checking on the turn is better by about 5\u00a0bb on average, however the cards fall.');
  });
});

describe('a small slip', () => {
  it('is a neutral remark', () => {
    const twist: Twist = { at: 3, better: 'quiet', loss: 1.7 };
    check({ stacks: two, line: bigPot, ...loser, twists: [twist] }, 'neutral', 'Small slip', 'Checking on the river is better by at least 0.4\u00a0bb on average, however the cards fall.');
  });

  it('is small for the pot, and the only kind of error in the hand', () => {
    /** Balanced play checks here now and then, so the grade stops at an inaccuracy. */
    const rare = (at: number, loss: number): Twist => ({ at, better: 'quiet', loss, isRare: true });
    const told = (...twists: Twist[]): [Outcome, readonly string[]] => {
      const { review } = tell({ stacks: two, line: bigPot, ...loser, twists });
      return [review.outcome, review.decisions.filter((d) => !d.verdict.free).map((d) => d.verdict.grade)];
    };
    expect(told(rare(3, 2.5))).toEqual([expect.objectContaining({ tone: 'neutral', label: 'Small slip' }), ['inaccuracy']]);
    expect(told(rare(3, 15))).toEqual([expect.objectContaining({ tone: 'bad', label: 'Avoidable', text: expect.stringMatching(/15\u00a0bb/) }), ['inaccuracy']]);
    // The slip cost more, but it was not all that went wrong.
    expect(told(rare(3, 2.5), { at: 1, better: 'quiet', loss: 0.9 })).toEqual([
      expect.objectContaining({ tone: 'bad', label: 'Avoidable', text: expect.stringMatching(/on the river/) }),
      ['mistake', 'inaccuracy'],
    ]);
  });

  it('does not explain a pot that the cards decided later', () => {
    const tale: Tale = { stacks: two, line: '600 c | x 800 c | x 3200 c | x x', ...loser, twists: [{ at: 1, better: 'quiet', loss: 0.2 }] };
    // Nobody should play a hand with a slip in it the same way again.
    check({ ...tale, chances: [0.85, 0.9, 0.92, 0] }, 'neutral', 'Bad beat', 'You were 92% to win when the money went in, and only the cards decided the rest.');
    // Only a hand without any error is all good.
    check({ ...tale, ...winner, chances: [0.85, 0.9, 0.84, 1] }, 'neutral', 'Held up', 'You were an 84% favourite when the money went in, and it held.');
    // The last money went in with a slip, so that is what the hand has to teach.
    const twice: Twist[] = [...(tale.twists ?? []), { at: 2, better: 'quiet', loss: 0.6 }];
    check({ ...tale, twists: twice, chances: [0.85, 0.9, 0.92, 0] }, 'neutral', 'Small slip', /on the flop/);
    check(tale, 'neutral', 'Small slip', /on the flop/);
  });
});

describe('luck, when nothing went wrong', () => {
  /** Everything goes in on the flop. */
  const shove = 'c x | x a c';
  const lost: Tale = { stacks: [4000, 4000], line: shove, ...loser };
  const won: Tale = { stacks: [4000, 4000], line: shove, ...winner };

  it.each<[string, number, OutcomeTone, string | null, RegExp]>([
    ['lost with', 0.92, 'neutral', 'Bad beat', /^You were 92% to win .*: play it the same way next time\.$/],
    ['lost with', 0.8, 'neutral', 'Bad beat', /80%/],
    ['lost with', 0.79, 'neutral', 'Outdrawn', /^You were ahead with 79%/],
    ['lost with', 0.55, 'neutral', 'Outdrawn', /55%/],
    ['lost with', 0.54, 'neutral', 'Coin flip', /^It was 54% .* landed wrong\.$/],
    ['lost with', 0.45, 'neutral', 'Coin flip', /45%/],
    ['won with', 0.96, 'good', 'Held up', /^You were a 96% favourite when the money went in, and it held\.$/],
    ['won with', 0.8, 'good', 'Held up', /an 80% favourite/],
    ['won with', 0.5, 'neutral', 'Coin flip', /^It was 50% .* landed right\.$/],
    ['won with', 0.44, 'neutral', 'Got there', /^You had 44% .* the cards came\.$/],
    ['won with', 0.2, 'neutral', 'Got there', /20%/],
    ['won with', 0.19, 'neutral', 'Very lucky', /^You had only 19% .* this win was luck\.$/],
  ])('%s %d', (result, equity, tone, label, text) => {
    const tale = result === 'won with' ? won : lost;
    check({ ...tale, allIn: { street: 1, equity } }, tone, label!, text);
  });

  it('has no part in a win that was certain, or in a pot that was lost from behind', () => {
    expect(outcomeOf({ ...won, allIn: { street: 1, equity: 0.98 } }).label).toBe('Well played');
    expect(outcomeOf({ ...lost, allIn: { street: 1, equity: 0.3 } }).label).toBe('Second best');
  });

  it('is not needed after the river', () => {
    expect(outcomeOf({ stacks: [4000, 4000], line: 'c x | x x | x x | x a c', ...loser, allIn: { street: 3, equity: 0 } }).label).toBe('Second best');
  });

  it('is measured on the street where most of the money went in', () => {
    // 600 before the flop, then 800, 1600 and 3200: half of the 6200 is in on the river.
    const tale = { stacks: two, line: bigPot, ...loser };
    expect(outcomeOf({ ...tale, chances: [0.9, 0.9, 0.9, 0] }).label).toBe('Second best');
    const flop = { stacks: two, line: '600 c | x 3000 c | x x | x x', ...loser };
    check({ ...flop, chances: [0.6, 0.83, 0.2, 0] }, 'neutral', 'Bad beat', /^You were 83% to win/);
  });

  it('gets no word in a small pot', () => {
    const chances = [0.9, 0.9, 0.9, 0];
    expect(outcomeOf({ stacks: two, line: 'c x | x x | x x | x x', ...loser, chances }).label).toBe('Clean');
    // 7 bb are more than nothing, but no bad beat.
    expect(outcomeOf({ stacks: two, line: '600 c | x 800 c | x x | x x', ...loser, chances }).label).toBe('Second best');
    expect(outcomeOf({ stacks: two, line: '600 c | x 1400 c | x x | x x', ...loser, chances }).label).toBe('Bad beat');
  });

  it('says nothing about cards that were not shown', () => {
    // Bot 2 folds on the river and never shows, so nobody can know the real chances on the flop.
    const tale: Tale = {
      stacks: [20_000, 20_000, 20_000],
      line: '600 c c | x x 3000 c c | x x x | 200 f c',
      holes: ['7c2s', 'AhAd', 'QcQd'],
      board: 'Ks9h4d3c8s',
    };
    const chances = [0.7, 0.85, 0.2, 0];
    expect(outcomeOf({ ...tale, chances }).text).not.toContain('85%');
    check({ ...tale, line: '600 c c | x x 3000 c c | x x x | 200 c c', chances }, 'neutral', 'Bad beat', /85%/);
  });

  it('knows a split pot', () => {
    const cheap: Tale = { stacks: two, line: '600 c | x 600 c | x x | x x', ...equal };
    check(cheap, 'neutral', 'Split pot', 'Every decision was right, and the pot was shared.');
    const flop: Tale = { stacks: [4000, 4000], line: 'c x | x a c', ...equal };
    check(flop, 'neutral', 'Split pot', 'Nobody had the better hand, so the pot was shared.');
    check(
      { ...flop, allIn: { street: 1, equity: 0.62 } },
      'neutral',
      'Split pot',
      'You had 62% when the money went in, and then nobody had the better hand, so the pot was shared.',
    );
  });
});

describe('a cooler', () => {
  const kings = { holes: ['KhKd', 'AhAd'], board: '9s7h4d3c2s' };

  it('is a very strong hand that loses most of the stack to a better one', () => {
    check(
      { stacks: two, line: '600 1800 5000 a c', ...kings, twists: [{ at: 2, rank: 0.03 }] },
      'neutral',
      'Cooler',
      'Pocket kings into pocket aces: almost everyone loses this pot.',
    );
    check(
      { stacks: two, line: '600 c | 800 3000 9000 a c', holes: ['4h4s', '9h9d'], board: '9s7h4d3c2s', twists: [{ at: 2, rank: 0.02 }] },
      'neutral',
      'Cooler',
      'A set into a better one: almost everyone loses this pot.',
    );
  });

  it('is none with one pair on the board, however high it ranks among the hands the hero can have', () => {
    const pairs = (holes: readonly string[], board: string): Tale => ({ stacks: two, line: '600 c | 800 3000 9000 a c', holes, board, twists: [{ at: 2, rank: 0.01 }] });
    // A middle pair that bluffs all-in into two pair.
    expect(outcomeOf(pairs(['9h8h', 'KdQd'], 'KsQh9c4d2s')).label).not.toBe('Cooler');
    expect(outcomeOf(pairs(['AhKd', '9h9d'], 'Ks9s7h4d2c')).label).not.toBe('Cooler');
    check(pairs(['AhAd', '9h9d'], 'Ks9s7h4d2c'), 'neutral', 'Cooler', 'An overpair into a set: almost everyone loses this pot.');
  });

  it('is none with a medium hand, or for a small part of the stack', () => {
    const tale = { stacks: two, line: '600 1800 5000 a c', ...kings };
    expect(outcomeOf({ ...tale, twists: [{ at: 2, rank: 0.4 }] }).label).not.toBe('Cooler');
    expect(outcomeOf({ stacks: two, line: '600 1800 c | 2000 c | x x | x x', ...kings, twists: [{ at: 2, rank: 0.03 }] }).label).not.toBe('Cooler');
  });
});

describe('a hand with decisions that were not the player’s', () => {
  /** `own`: how many of the decisions are left for the review. */
  const seen = (line: string, own: number): Outcome => {
    const { state, review } = tell({ stacks: two, line });
    const decisions = review.decisions.slice(0, own);
    return outcome(state, decisions, { handId: 'test', decisions: decisions.map(({ facts }) => facts), luck: review.luck.slice(0, own), allInEv: null });
  };

  it('does not claim that nobody wanted to see the cards after a fold that was made for them', () => {
    expect(seen('600 c | 800 c | 2000 f', 2)).toMatchObject({ label: 'Clean', text: 'No mistake in what you decided. The fold at the end was made for you.' });
  });

  it('says that nothing was decided, not that there was nothing to decide', () => {
    expect(seen('600 f', 0).text).toBe('You did not decide anything in this hand.');
  });
});

describe('a clean hand', () => {
  it('is praised for a fold before the flop, briefly', () => {
    check({ stacks: [20_000, 20_000, 20_000], line: 'f c x | x x | x x | x x' }, 'good', 'Clean', 'A clean fold, with nothing to improve.');
  });

  it('is not said to have nothing to improve where balanced play almost never does the same', () => {
    const nearlyWorthACall: Twist = { at: 0, better: 'quiet', likes: 0.416 };
    check({ stacks: [20_000, 20_000, 20_000], line: 'f c x | x x | x x | x x', twists: [nearlyWorthACall] }, 'good', 'Unusual, but fine', 'Balanced play almost never folds this hand, but it is too close to call that a mistake.');
    check({ stacks: two, line: '600 2400 f' }, 'good', 'Clean', 'A clean fold, with nothing to improve.');
    check({ stacks: two, line: '600 2400 f', twists: [looseRaise] }, 'good', 'Clean', 'A clean fold.');
  });

  it('claims no more than the numbers show where another play looks better', () => {
    const roughFold: Twist = { at: 0, better: 'quiet', likes: 0.6, tier: 'estimate', noise: 1 };
    check({ stacks: [20_000, 20_000, 20_000], line: 'f c x | x x | x x | x x', twists: [roughFold] }, 'good', 'Unusual fold', /^Balanced play almost never folds this hand\. Calling looks better by about 0\.5\u00a0bb, but the numbers are too rough to call that a mistake\.$/);
    const roughBet: Twist = { at: 1, better: 'quiet', loss: 0.8, tier: 'estimate', noise: 1 };
    const doubtful = (line: string, cards: Partial<Tale>): Outcome => outcomeOf({ stacks: two, line, ...cards, twists: [roughBet] });
    expect(doubtful(bigPot, winner)).toMatchObject({ label: 'Clean', text: 'No decision was a clear mistake, and your hand was the best one.' });
    expect(doubtful(bigPot, loser)).toMatchObject({ label: 'Second best', text: 'This time Bot 1 had the better hand, and no decision was a clear mistake.' });
    expect(doubtful('600 c | x 800 c | x 3200 c | x x', { ...loser, chances: [0.85, 0.9, 0.92, 0] })).toMatchObject({ label: 'Bad beat', text: expect.stringMatching(/only the cards decided the rest/) });
    expect(doubtful('600 c | x 800 c | x 1600 f', winner)).toMatchObject({ label: 'Clean', text: 'No decision was a clear mistake, and nobody wanted to see your cards.' });
  });

  it('gives the numbers of a good fold later on', () => {
    const fold = (equity: number, likes: number): Twist => ({ at: 1, equity, likes });
    check({ stacks: two, line: '600 c | 800 f', twists: [fold(0.2, 0.2)] }, 'good', 'Good fold', 'You had 20% against all the hands Bot 1 can have here and needed 29%.');
    // Numbers that do not speak for the fold are no praise for it.
    const close = { ...fold(0.29, 0.29), isClose: true };
    check({ stacks: two, line: '600 c | 800 f', twists: [close] }, 'good', 'Clean', 'A fold that gives nothing away.');
    // Later streets make up for the missing points: a call would have been as good, so half of the numbers is no reason.
    const worthACall = { ...fold(0.27, 0.31), isClose: true };
    check({ stacks: two, line: '600 c | 800 f', twists: [worthACall] }, 'good', 'Clean', 'A fold that gives nothing away.');
    check(
      { stacks: two, line: '600 c | 800 f', twists: [fold(0.33, 0.21)] },
      'good',
      'Good fold',
      'You had 33% on paper, but it plays like 21% and you needed 29%.',
    );
  });

  it('says what the fold would have led to only if the cards were shown', () => {
    const three: Tale = { stacks: [20_000, 20_000, 20_000], line: '600 c c | 800 c f | x x | x x', board: 'Ks9h4d3c8s', twists: [{ at: 1, equity: 0.2, likes: 0.2 }] };
    check({ ...three, holes: ['7c2s', 'AhAd', 'QcQd'] }, 'good', 'Good fold', /^It would have lost this time: you had 20%/);
    check({ ...three, holes: ['KhKd', 'AhAd', 'QcQd'] }, 'good', 'Good fold', /^Right, even though it would have won this time: you had 20%/);
  });

  it('praises a call by its price, won or lost', () => {
    const call: Twist = { at: 3, equity: 0.4, likes: 0.4 };
    check({ stacks: two, line: calledDown, ...winner, twists: [call] }, 'good', 'Good call', 'You had 40% against all the hands Bot 1 can have here and needed only 26%.');
    check(
      { stacks: two, line: calledDown, ...loser, twists: [call] },
      'neutral',
      'Right call',
      'It lost this time, but you had 40% against all the hands Bot 1 can have here and needed only 26%.',
    );
  });

  it('covers the rest', () => {
    check({ stacks: two, line: bigPot, ...winner }, 'good', 'Well played', 'Every decision was right, and your hand was the best one.');
    check({ stacks: two, line: bigPot, ...loser }, 'neutral', 'Second best', 'This time Bot 1 had the better hand, and the play was still right.');
    check({ stacks: two, line: '600 c | x 800 c | x 1600 f' }, 'good', 'Well played', 'Every decision was right, and nobody wanted to see your cards.');
    check({ stacks: two, line: '400 f' }, 'good', 'Clean', 'A small pot, played without a mistake.');
  });
});

describe('against a player with a style of their own', () => {
  const nit = (had: number): NonNullable<Twist['really']> => ({ style: 'nit', had });
  const maniac = (had: number): NonNullable<Twist['really']> => ({ style: 'maniac', had });
  /** Balanced play calls with this hand on the flop, and has to pay 4 bb into 14 bb. */
  const honestBet: Twist = { at: 1, equity: 0.45, really: nit(0.12) };

  it('praises the last fold or call by what they really have', () => {
    check({ stacks: two, line: '600 c | 800 f', twists: [{ ...honestBet, better: 'quiet' }] }, 'good', 'Good read', 'You had 12% against the hands Gus really has here and needed 29%.');
    const call: Twist = { at: 3, better: 'fold', loss: 3.6, equity: 0.15, really: maniac(0.5) };
    check({ stacks: two, line: calledDown, ...winner, twists: [call] }, 'good', 'Good read', 'You had 50% against the hands Jules really has here and needed only 26%.');
    check({ stacks: two, line: calledDown, ...loser, twists: [call] }, 'neutral', 'Right call', 'It lost this time, but you had 50% against the hands Jules really has here and needed only 26%.');
  });

  it('calls nothing a good read that is worth no more than the usual play', () => {
    const call: Twist = { at: 1, better: 'fold', loss: 3.6, equity: 0.15, really: { ...maniac(0.4), quiet: 0.286 } };
    check({ stacks: two, line: '600 c | 800 c | x x | x x', ...winner, twists: [call] }, 'good', 'Good call', 'You had 40% against the hands Jules really has here and needed only 29%.');
  });

  it('calls no decision right that may still be worse against them', () => {
    const call: Twist = { at: 3, better: 'fold', loss: 5, equity: 0.15, really: { ...maniac(0.24), noise: 120 } };
    check({ stacks: two, line: calledDown, ...winner, twists: [call] }, 'good', 'Clean', 'No decision was a clear mistake, and your hand was the best one.');
    check({ stacks: two, line: calledDown, ...loser, twists: [call] }, 'neutral', 'Second best', /, and no decision was a clear mistake\.$/);
    const fold: Twist = { at: 1, better: 'quiet', loss: 3.6, equity: 0.45, really: { ...nit(0.31), noise: 60 } };
    check({ stacks: two, line: '600 c | 800 f', twists: [fold] }, 'good', 'Clean', 'The fold was no clear mistake.');
  });

  it('says what else was in a hand without errors', () => {
    const more = 'Balanced play has nothing to improve here, but against Gus there was about 2.3\u00a0bb more in it.';
    check({ stacks: two, line: '600 c | 800 c | x x | x x', ...winner, twists: [honestBet] }, 'good', 'Clean', more);
    check({ stacks: two, line: '600 c | 800 c | x x | x x', ...winner, twists: [looseRaise, honestBet] }, 'good', 'Clean', more.replace('has nothing to improve', 'finds no mistake'));
    // It is no model for the next time.
    const chances = [0.85, 0.9, 0.92, 0];
    const lost: Tale = { stacks: two, line: '600 c | 800 c | x 3200 c | x x', ...loser, chances };
    expect(outcomeOf(lost).text).toMatch(/: play it the same way next time\.$/);
    expect(outcomeOf({ ...lost, twists: [honestBet] }).text).toMatch(/, and only the cards decided the rest\.$/);
  });

  it('looks past a small slip to what was worth much more, and nothing else', () => {
    const slip: Twist = { at: 3, better: 'quiet', loss: 0.8 };
    const told = (...twists: Twist[]): readonly [Outcome, number] => {
      const { outcome, focus } = tell({ stacks: two, line: '600 c | 800 c | x x | x 1200 c', ...loser, twists }).review;
      return [outcome, focus];
    };
    const own = 'Checking on the river is better by at least 0.3\u00a0bb on average, however the cards fall.';
    expect(told(slip)).toEqual([{ tone: 'neutral', label: 'Small slip', text: own }, 3]);
    expect(told(honestBet, slip)).toEqual([
      { tone: 'neutral', label: 'Small slip', text: 'The slip on the river gives up at least 0.3\u00a0bb, but against Gus there was about 2.3\u00a0bb more in this hand.' },
      1,
    ]);
    // Not much more, or no small slip: then it is about the error.
    expect(told({ ...honestBet, really: nit(0.24) }, slip)).toEqual([{ tone: 'neutral', label: 'Small slip', text: own }, 3]);
    expect(told(honestBet, { ...slip, loss: 3 })).toEqual([expect.objectContaining({ tone: 'bad', label: 'Avoidable' }), 3]);
  });
});

describe('every outcome', () => {
  const everyEnd = [winner, loser];
  const lines = [bigPot, calledDown, '600 c | x 800 f', '600 c | 800 f', '600 1800 5000 a c', 'c x | x a c', '600 c | x x | x x | x x'];
  const styles: readonly Twist['really'][] = [undefined, { style: 'nit', had: 0.1 }, { style: 'maniac', had: 0.6 }];
  const twists: readonly (readonly Twist[])[] = [
    [],
    ...[0, 1, 2, 3].flatMap((at) =>
      (['fold', 'quiet', 'bet', 'size'] as const).flatMap((better) => [0.2, 4].flatMap((loss) => styles.map((really) => [{ at, better, loss, equity: 0.3, really }]))),
    ),
  ];
  const LOSING_LUCK = ['Bad beat', 'Outdrawn', 'Coin flip', 'Cooler', 'Second best', 'Right call'];

  const all = everyEnd.flatMap((cards) =>
    lines.flatMap((line) =>
      twists.flatMap((list) => {
        const { state, review } = tell({ stacks: two, line, ...cards, twists: list, chances: [0.6, 0.85, 0.9, 0] });
        return [{ state, review, outcome: review.outcome }];
      }),
    ),
  );

  it('never blames the cards for a mistake and never hides one behind a win', () => {
    for (const { review, outcome } of all) {
      expect(outcome.text).not.toMatch(/unlucky/i);
      const isMistake = review.decisions.some((d) => ['mistake', 'blunder'].includes(d.verdict.grade));
      if (isMistake) {
        expect(outcome.tone).toBe('bad');
        expect(LOSING_LUCK).not.toContain(outcome.label);
        expect(outcome.text).toMatch(/\d/);
      } else {
        expect(outcome.tone).not.toBe('bad');
      }
    }
  });

  it('is one sentence that does not repeat its label', () => {
    for (const { outcome } of all) {
      expect(outcome.label.split(' ').length).toBeLessThanOrEqual(3);
      expect(outcome.text.split(/(?<=[.!?])\s+/)).toHaveLength(1);
      expect(outcome.text).toMatch(/^[A-Z].*\.$/);
      expect(outcome.text.toLowerCase().startsWith(outcome.label.toLowerCase())).toBe(false);
      expect(outcome.text).not.toMatch(/undefined|NaN|null|-\d/);
    }
  });

  it('never names cards that stayed face down', () => {
    for (const { state, outcome } of all) {
      const isShown = state.events.some((e) => e.t === 'reveal' && e.seat === 1);
      if (!isShown) expect(outcome.text).not.toMatch(/seven-two|aces/);
    }
  });

  it('fits the two whole hands of the examples', () => {
    const missed = MISSED_VALUE.review;
    const [, amount] = /^You won, but a bet on the river is worth (?:about|at least) ([\d.]+)\sbb more on average\.$/.exec(missed.outcome.text) ?? [];
    expect(Math.abs(Number(amount) - missed.lossBb)).toBeLessThanOrEqual(0.0555);
    expect(BAD_BEAT.review.outcome.text).toMatch(/^You were 9\d% to win when the money went in: play it the same way next time\.$/);
  });
});
