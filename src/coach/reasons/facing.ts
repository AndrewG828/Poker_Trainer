/** Facing a bet or a raise after the flop. */
import { rankOf } from '@/poker/cards';
import {
  airShare,
  beatsOnlyBluffs,
  CLEAR,
  equityWhenCalled,
  fallsFarShort,
  fallsShort,
  getsEnoughFolds,
  getsManyFolds,
  getsSomeFolds,
  hasCardsToCome,
  hasToHit,
  isPreflop,
  isRiver,
  isShaky,
  lacksFolds,
  priceIsBad,
  priceIsGood,
  volatility,
} from '../conditions';
import { findKind, LIVE } from '../facts';
import { certainGap } from '../grade';
import {
  against,
  average,
  byLevel,
  chance,
  chips,
  cost,
  doing,
  folds,
  foldsGot,
  foldsNeeded,
  hadText,
  isVisible,
  lead,
  losesValue,
  made,
  move,
  opponent,
  priceSentence,
  stakes,
  theBet,
  toBeatCalling,
  topShare,
  winsWhenCalled,
} from '../phrases';
import { isCloseToPrice, isPlausible } from '../price';
import { minimumDefence, missingWinnings, stackOffPrice, type Spot } from '../spot';
import { betOfSize, capital, count, counted, countedFirst, higherFlushCards, isOnePair, percent } from '../words';
import type { Template } from './template';

const hit = (s: Spot): number => s.facts.next?.hit ?? 0;
/** What has to be won on later streets, per hit, before the draw pays. */
const missing = (s: Spot): number => missingWinnings(hit(s), s.facts.toCall, s.facts.pot);
/** A share of the pot this large is hard to win on average when a draw everybody sees comes in. */
const HARD_TO_WIN = 0.6;
/** The card after the next one can still come, and what the hero wins by then is what the price is measured against. */
const seesTwo = (s: Spot): boolean => s.facts.street === 1;
/** "the next card", and on the turn "the last card" */
const nextCard = (s: Spot): string => (seesTwo(s) ? 'the next card' : 'the last card');
/** "Nine cards help you" */
const outs = (s: Spot): string => `${countedFirst(s.facts.next?.outs ?? 0, 'card')} help${s.facts.next?.outs === 1 ? 's' : ''} you`;

/** Why a win chance that covers the price is not enough, where later bets take most of it. */
function whyItFallsShort(s: Spot): string {
  if (isPreflop(s) && s.facts.position === 'SB' && s.facts.behind > 0) {
    return 'from the small blind you act first on every later street, and the big blind can still raise';
  }
  if (s.facts.behind > 0) return `${counted(s.facts.behind, 'player')} behind you can still raise, and later bets would take most of that away`;
  return s.facts.inPosition ? 'later bets would take most of that away before the end' : 'acting first on every later street, you would have to give up most of that';
}

/** The text says to stay in, whether by calling or by raising. Not for a raise that was fine. */
const staysIn = (s: Spot): boolean => s.facing && !isPreflop(s) && s.should !== 'fold' && s.did !== 'aggressive';

const hasPairedBoard = ({ facts: { board } }: Spot): boolean => new Set(board.map(rankOf)).size < board.length;

/** Top pair against a range whose top pairs mostly have the better kicker. */
function outkicked(s: Spot): { readonly beaten: number } | null {
  if (!s.solo || s.holding?.made !== 'top-pair') return null;
  const same = s.rival?.classes.find((c) => c.key === 'top-pair');
  return same && same.share >= 0.15 && same.beaten <= 0.4 ? same : null;
}

/** "a half-pot bet" */
const theirBet = (s: Spot): string => betOfSize(s.facts.betFaced);

const shareKept = (s: Spot): number => 1 - s.range.fold;

/** What the hero has to call: "a half-pot bet", "this raise". Null for the big blind, which is no bet. */
function theirMove(s: Spot): string | null {
  if (s.facts.spot === 'vs-bet') return theirBet(s);
  return s.facts.spot === 'open' || s.facts.spot === 'vs-limp' ? null : 'this raise';
}

/** Even a bluff can hold the better high card. Only without those are the bluffs and the hands the hero beats the same. */
const beatsEveryBluff = (s: Spot): boolean => s.rival !== null && airShare(s.rival) - s.had <= 0.02;
const beatsNothing = (s: Spot): boolean => s.had < 0.005;
/** "bluffs", or "bluffs you beat" */
const bluffs = (s: Spot): string => (beatsEveryBluff(s) ? 'bluffs' : 'bluffs you beat');

function bluffCatch(s: Spot, play: 'call' | 'fold'): readonly string[] {
  const praise = `Good ${play}`;
  const isEven = percent(s.had) === percent(s.need);
  const conclusion = isEven ? 'right on the line' : `so it is a ${play}, just`;
  const share = `about ${chance(s)} of the hands ${opponent(s)} ${move(s)} here`;
  return [
    lead(s, praise, `you only beat bluffs. You needed ${percent(s.need)}, and ${share} are ${bluffs(s)}, ${conclusion}.`),
    lead(s, praise, `this hand wins only against a bluff. It beats ${share}, with ${percent(s.need)} needed, ${conclusion}.`),
  ];
}

const unknown = (s: Spot): string => (s.solo ? `how often ${opponent(s)} has a better hand` : 'how often one of them has a better hand');

export const FACING: readonly Template[] = [
  {
    id: 'CLOSE_PRICE',
    play: null,
    fixes: ['fold', 'passive'],
    praises: true,
    when: (s) => s.facing && s.did !== 'aggressive' && s.should !== 'aggressive' && isCloseToPrice(s.facts),
    headline: () => 'Close to the price',
    body: (s) => {
      const praise = s.did === 'fold' ? 'Good fold' : 'Good call';
      const price = `you needed ${percent(s.need)}, and this hand wins ${chance(s)} of the time here.`;
      if (s.mode === 'correct') return [`${capital(price)}${stakes(s)}`];
      if (s.mode === 'advise') return [`${capital(price)} ${capital(doing(s, s.me))} looks a little better, but it is close.`];
      return [
        lead(s, praise, `${price} That is too close for one right answer.`),
        lead(s, praise, `you win ${chance(s)} of the time here and needed ${percent(s.need)}. Nobody can say exactly ${unknown(s)}, so it is close.`),
      ];
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price'],
  },
  {
    id: 'RAISE_FOLDS_WORSE',
    play: 'passive',
    fixes: ['aggressive'],
    praises: false,
    when: (s) =>
      s.facing &&
      !isPreflop(s) &&
      s.hand.aggressive < LIVE &&
      equityWhenCalled(s) < 0.45 &&
      (s.bet?.response?.equityWhenFolded ?? 0) >= 0.55,
    headline: () => 'Medium hand: just call',
    body: (s) => {
      const weaker = s.rival && airShare(s.rival) >= 0.05 ? `${opponent(s)}'s bluffs` : 'the weaker hands';
      return [
        `Raising folds the hands you beat and keeps the ones that beat you: you win ${winsWhenCalled(s)} when called. A call keeps ${weaker} in.`,
        `After a raise only good hands stay, and you win ${winsWhenCalled(s)} against them. A call keeps ${weaker} in too.${stakes(s)}`,
      ];
    },
    terms: ['bluff-catcher'],
    topics: ['folds', 'options'],
  },
  {
    id: 'RAISE_NO_FOLDS',
    play: null,
    fixes: ['aggressive'],
    praises: false,
    when: (s) => s.facing && !isPreflop(s) && s.should !== 'aggressive' && equityWhenCalled(s) < 0.5 && lacksFolds(s),
    headline: () => 'Too few folds to raise',
    body: (s) => [
      `This raise has to work ${foldsNeeded(s)} of the time${toBeatCalling(s)}. ${capital(folds(s))} only ${foldsGot(s)}.${stakes(s)}`,
      `${capital(folds(s))} ${foldsGot(s)} of the time and you needed ${foldsNeeded(s)}${toBeatCalling(s)}. When you are called, you win ${winsWhenCalled(s)}.`,
    ],
    terms: ['bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    // Nobody knows who folds, but the raise costs more than a call that was too expensive already.
    id: 'RAISE_TOO_WEAK',
    play: 'fold',
    fixes: ['aggressive'],
    praises: false,
    when: (s) => s.folds === null && priceIsBad(s) && s.me.ev <= (findKind(s.facts, 'call')?.ev ?? 0),
    headline: (s) => `Too weak to ${isPreflop(s) ? 're-raise' : 'raise'}: fold`,
    body: (s) => {
      const [had, need] = [chance(s), percent(s.need)];
      return [
        `Even a call needed ${need}, and you had ${had} ${against(s)}. A raise only puts more chips at risk${isVisible(s, s.verdict.loss) ? `, and folding saves ${cost(s)}` : ''}.`,
        `With ${had} ${against(s)} this hand was not worth a call for ${need}, and a raise costs more.${stakes(s)}`,
      ];
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price'],
  },
  {
    id: 'RAISE_MISSED',
    goodId: 'RAISE_VALUE',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) => s.facing && !isPreflop(s) && equityWhenCalled(s) >= 0.55,
    headline: () => 'Strong hand: raise',
    body: (s) => {
      const wins = winsWhenCalled(s);
      const reason =
        isShaky(s)
          ? `this board changes with ${percent(volatility(s))} of the next cards`
          : 'worse hands still call';
      return s.mode === 'correct'
        ? [
            `Raise with ${made(s)}: ${reason}, and you win ${wins} when ${s.solo ? opponent(s) : 'someone'} plays on.${stakes(s)}`,
            `You win ${wins} even against the hands that play on after a raise. Get the money in while they still like what they have.`,
          ]
        : [
            lead(s, 'Good raise', `worse hands still call, and you win ${wins} against everything that plays on.${stakes(s)}`),
            lead(s, 'Good raise', `with ${made(s)} you win ${wins} even against the hands that play on.${stakes(s)}`),
          ];
    },
    terms: ['value-bet', 'protection'],
    topics: ['folds', 'options'],
  },
  {
    // The better raise is news for later. First of all this call had no chance.
    id: 'CALL_TOO_WEAK',
    play: 'aggressive',
    fixes: ['passive'],
    praises: false,
    when: (s) => !isPreflop(s) && priceIsBad(s) && s.had <= s.need / 2 && s.folds !== null,
    headline: () => 'Raise or fold, never call',
    body: (s) => {
      const [had, need] = [chance(s), percent(s.need)];
      const folding = `${folds(s)} ${foldsGot(s)} of the time, ${getsEnoughFolds(s) ? `and ${foldsNeeded(s)} is enough` : 'just about what it takes'}`;
      return [
        `A call needed ${need} and you had ${had}, so it cannot pay. If you play on, raise: ${folding}.${stakes(s)}`,
        `You had ${had} and a call needed ${need}. Only a raise can win this pot often enough: ${folding}.${stakes(s)}`,
      ];
    },
    terms: ['pot-odds', 'fold-equity'],
    topics: ['price', 'folds'],
  },
  {
    id: 'RAISE_BLUFF',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) => s.facing && !isPreflop(s) && getsEnoughFolds(s) && getsSomeFolds(s),
    headline: (s) => (getsManyFolds(s) ? 'Enough folds: raise' : 'Good enough to raise'),
    body: (s) => {
      const [folding, wins] = [`${folds(s)} ${foldsGot(s)} of the time`, `you still win ${winsWhenCalled(s)} when called`];
      return (s.folds?.needed ?? 0) < 0.01
        ? [
            lead(s, 'Good raise', `${folding}, and ${wins}. Together that is worth more than a call.`),
            lead(s, 'Good raise', `there are two ways to win, because ${folding} and ${wins}.${stakes(s)}`),
          ]
        : [
            lead(s, 'Good raise', `${theBet(s, s.bet)} needs ${foldsNeeded(s)} folds${toBeatCalling(s)}, and ${folding}.${stakes(s)}`),
            lead(s, 'Good raise', `${folding} when ${foldsNeeded(s)} is enough${toBeatCalling(s)}, ${equityWhenCalled(s) < 0.03 ? 'so the raise pays although this hand hardly ever wins when called' : `and ${wins}`}.`),
          ];
    },
    terms: ['semi-bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'BLUFFCATCH_CLOSE',
    play: 'passive',
    fixes: ['fold'],
    praises: true,
    when: (s) => beatsOnlyBluffs(s) && s.had >= s.need && s.had - s.need <= CLEAR,
    headline: (s) => (s.level === 'beginner' ? 'Just enough bluffs: call' : 'Bluff-catcher: call'),
    body: (s) => bluffCatch(s, 'call'),
    terms: ['bluff-catcher', 'pot-odds'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'BLUFFCATCH_CLOSE',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => beatsOnlyBluffs(s) && s.had < s.need && s.need - s.had <= CLEAR,
    headline: (s) =>
      s.level !== 'beginner' ? 'Bluff-catcher: fold' : beatsEveryBluff(s) ? 'Not quite enough bluffs: fold' : 'You beat just too little: fold',
    body: (s) => bluffCatch(s, 'fold'),
    terms: ['bluff-catcher', 'pot-odds'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'BLUFFCATCH',
    play: 'passive',
    fixes: ['fold'],
    praises: true,
    when: (s) => beatsOnlyBluffs(s) && s.had > s.need + CLEAR,
    headline: (s) => (s.level === 'beginner' ? 'Enough bluffs: call' : 'Bluff-catcher: call'),
    body: (s) => [
      lead(s, 'Good call', `you only beat bluffs, but that is about ${chance(s)} of the hands ${opponent(s)} ${move(s)} here, and you needed ${percent(s.need)}.${stakes(s)}`),
      lead(s, 'Good call', `about ${chance(s)} of ${opponent(s)}'s ${move(s)} here are ${bluffs(s)}, and ${percent(s.need)} is enough to call.${stakes(s)}`),
    ],
    terms: ['bluff-catcher', 'pot-odds'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'UNDERBLUFFED',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => beatsOnlyBluffs(s) && s.had <= s.need - 0.05,
    headline: (s) =>
      beatsEveryBluff(s) ? 'Not enough bluffs: fold' : beatsNothing(s) ? 'You beat nothing here: fold' : 'You beat too little: fold',
    body: (s) => {
      const [had, need] = [chance(s), percent(s.need)];
      if (beatsNothing(s)) {
        return beatsEveryBluff(s)
          ? [
              lead(s, 'Good fold', `you only beat bluffs, and ${opponent(s)} almost never has one here. You needed ${need}.`),
              lead(s, 'Good fold', `${opponent(s)}'s ${move(s)} here are almost never bluffs, and a bluff is all you beat.${stakes(s)}`),
            ]
          : [
              lead(s, 'Good fold', `almost none of the hands ${opponent(s)} ${move(s)} here is worse than yours, and you needed ${need}.${stakes(s)}`),
              lead(s, 'Good fold', `even the bluffs among the hands ${opponent(s)} ${move(s)} here mostly beat this one. You needed ${need} and had next to nothing.`),
            ];
      }
      const combos = s.rival?.combos ?? 0;
      const weak = Math.round(combos * s.had);
      const strong = Math.round(combos * (1 - s.had));
      // Only count hands when the rounded numbers still give the same percentage.
      const isCountable = s.span === null && beatsEveryBluff(s) && weak > 0 && Math.abs(weak / (weak + strong) - s.had) < 0.006;
      const better = s.level === 'beginner' ? 'better hands' : 'value hands';
      return [
        isCountable
          ? lead(s, 'Good fold', `${opponent(s)} gets here with about ${strong} ${better} and ${weak} bluffs. That is ${had} bluffs when you needed ${need}.`)
          : lead(s, 'Good fold', `only about ${had} of ${opponent(s)}'s ${move(s)} here are ${bluffs(s)}, and you needed ${need}.${stakes(s)}`),
        lead(s, 'Good fold', `you only beat bluffs, and that is just ${had} of the hands ${opponent(s)} ${move(s)} here. The price asks for ${need}.`),
      ];
    },
    terms: ['bluff-catcher', 'pot-odds'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'DRAW_PRICE',
    play: null,
    fixes: ['fold'],
    praises: true,
    when: (s) => staysIn(s) && hasToHit(s) && hit(s) >= s.need,
    headline: () => 'Good price for the draw',
    body: (s) => [
      lead(s, 'Good call', `${outs(s)}, a ${percent(hit(s))} chance on ${nextCard(s)}${seesTwo(s) ? ' alone' : ''}. You needed only ${percent(s.need)}, so the call pays for itself.`),
      lead(s, 'Good call', `${nextCard(s)} helps ${percent(hit(s))} of the time, and the price is ${percent(s.need)}. That is enough even before you win anything extra.`),
    ],
    terms: ['pot-odds'],
    topics: ['price', 'next'],
  },
  {
    id: 'DRAW_IMPLIED',
    play: null,
    fixes: ['fold'],
    praises: true,
    when: (s) => staysIn(s) && hasToHit(s) && s.likes >= s.need && missing(s) > 0 && s.leftAfterCall >= 1.5 * missing(s),
    headline: () => 'Draw with money behind: call',
    body: (s) => {
      const extra = average(s, missing(s));
      const behind = chips(s, s.leftAfterCall);
      const [hits, need, had] = [percent(hit(s)), percent(s.need), chance(s)];
      // The price bar shows the chance by the river. A text about the next card alone has to agree with it.
      if (seesTwo(s) && s.had >= s.need) {
        return byLevel(s, {
          standard: [
            lead(s, 'Good call', `you win ${had} by the river and needed only ${need}. The next card alone helps ${hits} of the time, and there is another ${behind} to win when it does.`),
            lead(s, 'Good call', `the next card alone helps ${hits} of the time, less than the ${need} you needed. But two cards are still to come, and by the river you win ${had}.`),
          ],
          expert: [
            lead(s, 'Good call', `you have ${had} equity by the river against a price of ${need}. The next card alone brings ${hits}, and the implied odds of ${behind} behind cover the rest.`),
            lead(s, 'Good call', `direct odds on the next card alone fall short, ${hits} against ${need}, but you win ${had} by the river and have ${behind} behind.`),
          ],
        });
      }
      return byLevel(s, {
        standard: [
          lead(s, 'Good call', `${nextCard(s)} helps ${hits} of the time, and you needed ${need}. Winning about ${extra} more when it does closes the gap, and ${behind} is still behind.`),
          lead(s, 'Good call', `${nextCard(s)} helps ${hits} of the time, less than the ${need} you needed. The ${behind} behind make up for it: about ${extra} extra per hit is enough.`),
        ],
        expert: [
          lead(s, 'Good call', `you hit ${hits} and need ${need}, so the implied odds have to add about ${extra} per hit. With ${behind} behind they do.`),
          lead(s, 'Good call', `direct odds fall short, ${hits} against ${need}, but ${behind} behind cover the missing ${extra} per hit.`),
        ],
      });
    },
    terms: ['implied-odds', 'pot-odds'],
    topics: ['price', 'next', 'stack'],
  },
  {
    id: 'DRAW_NOT_PAID',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    // An all-in call on the flop sees two cards, so there the next one alone proves nothing.
    when: (s) =>
      s.facing &&
      hasToHit(s) &&
      hit(s) < s.need &&
      (s.facts.street === 2 || isVisible(s, s.leftAfterCall)) &&
      (s.leftAfterCall < missing(s) || missing(s) >= HARD_TO_WIN * (s.facts.pot + s.facts.toCall)),
    headline: () => 'Draw too expensive: fold',
    body: (s) => {
      const extra = average(s, missing(s));
      const behind = chips(s, s.leftAfterCall);
      const [hits, need, had] = [percent(hit(s)), percent(s.need), chance(s)];
      if (seesTwo(s) && s.had >= s.need) {
        return [
          lead(s, 'Good fold', `you win ${had} by the river, but a call now buys only one card. That one helps ${hits} of the time, and you needed ${need}.`),
          lead(s, 'Good fold', `a call buys only the next card, which helps ${hits} of the time when you needed ${need}. Your ${had} counts both cards to come, and the last one usually costs another bet.`),
        ];
      }
      const first = `${nextCard(s)} helps ${hits} of the time, but you needed ${need}`;
      const second = `the draw comes in ${hits} of the time on ${nextCard(s)}, and the price is ${need}`;
      if (!isVisible(s, s.leftAfterCall)) {
        return [
          lead(s, 'Good fold', `${first}. Nothing is left to win after that.`),
          lead(s, 'Good fold', `${second}. With nothing behind, a hit does not pay enough.`),
        ];
      }
      return s.leftAfterCall < missing(s)
        ? [
            lead(s, 'Good fold', `${first}. Only ${behind} is left to win after that, which is not enough.`),
            lead(s, 'Good fold', `${second}. With only ${behind} behind, a hit does not pay enough.`),
          ]
        : [
            lead(s, 'Good fold', `${first}. You would have to win about ${extra} more every time you hit, and that is too much to expect.`),
            lead(s, 'Good fold', `${second}. Later bets do not make up the missing ${extra} per hit.`),
          ];
    },
    terms: ['implied-odds', 'pot-odds'],
    topics: ['price', 'next', 'stack'],
  },
  {
    id: 'REVERSE_IMPLIED',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      !isPreflop(s) &&
      fallsShort(s) &&
      s.had - s.likes >= CLEAR &&
      ((higherFlushCards(s.facts.hole, s.facts.board)?.cards ?? 0) >= 2 || outkicked(s) !== null),
    headline: () => 'Hitting can still lose: fold',
    body: (s) => {
      const flush = higherFlushCards(s.facts.hole, s.facts.board);
      const pull = `That pulls ${chance(s)} down to about ${percent(s.likes)}, and you needed ${percent(s.need)}.`;
      if (flush) {
        const out = `${count(flush.cards)} higher ${flush.suit}`;
        return [
          lead(s, 'Good fold', `when you hit you can still be second best, because ${out} are out. ${pull}`),
          lead(s, 'Good fold', `your flush would not be the best one, because ${out} are still out. ${pull}`),
        ];
      }
      const beaten = percent(outkicked(s)?.beaten ?? 0);
      const [kicker, mine] = s.level === 'beginner' ? ['second card', 'your other card'] : ['kicker', 'the kicker'];
      return [
        lead(s, 'Good fold', `${opponent(s)}'s top pairs mostly have the better ${kicker}, and you beat only ${beaten} of them. ${pull}`),
        lead(s, 'Good fold', `top pair is good, but ${mine} is not, so you beat only ${beaten} of ${opponent(s)}'s top pairs. ${pull}`),
      ];
    },
    terms: ['reverse-implied-odds', 'realised-equity'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'ONE_PAIR_DEEP',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      s.facts.spr >= 4 &&
      s.holding !== null &&
      isOnePair(s.holding.made) &&
      // On the river a call ends the hand, so there only its own price counts.
      hasCardsToCome(s) &&
      s.facts.spot === 'vs-raise' &&
      s.had < stackOffPrice(s.facts) &&
      s.likes < s.need,
    // With a pair on the board the hero has two of them, and everybody else has one more too.
    headline: (s) => (hasPairedBoard(s) ? 'Not worth the whole stack: fold' : 'One pair, deep stacks: fold'),
    body: (s) => {
      const rest = chips(s, s.facts.effective);
      const price = percent(stackOffPrice(s.facts));
      const had = chance(s);
      return byLevel(s, {
        standard: [
          lead(s, 'Good fold', `playing for the last ${rest} needs ${price}. ${capital(made(s))} has ${had} ${against(s)}.`),
          lead(s, 'Good fold', `${made(s)} has ${had} ${against(s)}. That is short of the ${price} it takes to play for the other ${rest}.`),
        ],
        expert: [
          lead(s, 'Good fold', `with ${rest} still behind, stacking off needs ${price} equity. ${capital(made(s))} has ${had} ${against(s)}.`),
          lead(s, 'Good fold', `${made(s)} has ${had} equity ${against(s)}, and stacking off for another ${rest} asks for ${price}.`),
        ],
      });
    },
    terms: ['spr', 'equity'],
    topics: ['price', 'stack'],
  },
  {
    id: 'MULTIWAY_DEFENCE',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      s.facts.spot === 'vs-bet' &&
      s.facts.opponents >= 2 &&
      s.facts.behind >= 1 &&
      s.hand.fold >= 0.65 &&
      s.facts.betFaced > 0 &&
      s.likes < s.need &&
      // Far below the price the hand is too weak for anybody's job.
      s.had >= s.need - 0.05,
    headline: () => 'Not your job alone: fold',
    body: (s) => {
      const each = percent(minimumDefence(s.facts.betFaced, s.facts.behind + 1));
      const alone = percent(minimumDefence(s.facts.betFaced));
      return [
        lead(s, 'Good fold', `${count(s.facts.behind + 1)} of you share the job of stopping bluffs. Each needs to keep about ${each} of hands, not ${alone}, so this one can go.`),
        lead(s, 'Good fold', `with ${counted(s.facts.behind, 'player')} still behind you, you only have to keep about ${each} of your hands instead of ${alone}.${stakes(s)}`),
      ];
    },
    terms: ['mdf'],
    topics: ['rank'],
  },
  {
    id: 'HARD_TO_PLAY',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => fallsShort(s) && s.had - s.likes >= CLEAR && !isRiver(s),
    headline: () => 'Hard to play out: fold',
    body: (s) => {
      const [had, need, likes] = [chance(s), percent(s.need), percent(s.likes)];
      if (s.facts.inPosition) {
        return byLevel(s, {
          standard: [
            lead(s, 'Good fold', `you had ${had} and needed ${need}. But later bets often push this hand out before the end, so it only plays like ${likes}.`),
            lead(s, 'Good fold', `your ${had} looks like enough for a price of ${need}. But that counts only if you see all five cards, and against later bets it is worth ${likes}.`),
          ],
          expert: [
            lead(s, 'Good fold', `raw equity is ${had} against a price of ${need}, but even in position this hand realises only ${likes}.`),
            lead(s, 'Good fold', `you had the equity, ${had} against ${need}, but later bets keep this hand from realising it, so it plays like ${likes}.`),
          ],
        });
      }
      const acting = s.solo ? 'acting first on every later street' : 'without the last word on later streets';
      return byLevel(s, {
        standard: [
          lead(s, 'Good fold', `you had ${had} and needed ${need}. But ${acting}, this hand only plays like ${likes}.`),
          lead(s, 'Good fold', `your ${had} looks like enough for a price of ${need}. ${s.level === 'beginner' ? 'When you act first' : 'Out of position'} this hand often has to give up before the end, so it plays like ${likes}.`),
        ],
        expert: [
          lead(s, 'Good fold', `raw equity is ${had} against a price of ${need}, but out of position it realises only ${likes}.`),
          lead(s, 'Good fold', `you had the equity, ${had} against ${need}, but not the position to realise it, so it plays like ${likes}.`),
        ],
      });
    },
    terms: ['realised-equity', 'position'],
    topics: ['price', 'position'],
  },
  {
    id: 'HARD_TO_PLAY',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => fallsFarShort(s) && !isRiver(s),
    headline: () => 'Hard to play out: fold',
    body: (s) => {
      const [had, need] = [chance(s), percent(s.need)];
      const why = whyItFallsShort(s);
      return [
        lead(s, 'Good fold', `you had ${had} and needed ${need}. But ${why}.`),
        lead(s, 'Good fold', `your ${had} looks like enough for a price of ${need}. But ${why}.`),
      ];
    },
    terms: ['realised-equity', 'position'],
    topics: ['price', 'position'],
  },
  {
    id: 'COMMITTED',
    play: null,
    fixes: ['fold'],
    praises: true,
    when: (s) =>
      staysIn(s) &&
      // On the river a call ends the hand, and only its price counts.
      hasCardsToCome(s) &&
      s.facts.spr > 0 &&
      s.facts.spr <= 2 &&
      s.had >= stackOffPrice(s.facts) + CLEAR &&
      s.likes >= s.need,
    headline: () => 'Short stacks: play for it all',
    body: (s) => {
      const depth = s.facts.spr.toFixed(1);
      const [price, had] = [percent(stackOffPrice(s.facts)), chance(s)];
      const rest = chips(s, s.facts.effective);
      return byLevel(s, {
        standard: [
          lead(s, 'Good call', `only ${rest} more can go in, and playing for all of it needs ${price}. You had ${had} with ${made(s)}.`),
          lead(s, 'Good call', `with stacks this short, ${price} is enough to put the rest in. You had ${had} with ${made(s)}.${stakes(s)}`),
        ],
        expert: [
          lead(s, 'Good call', `the SPR was ${depth}, and stacking off from here needs ${price} equity. With ${made(s)} you had ${had}.`),
          lead(s, 'Good call', `an SPR of ${depth} makes this a decision for the whole stack, with ${price} needed and ${had} in hand.${stakes(s)}`),
        ],
      });
    },
    terms: ['spr', 'equity'],
    topics: ['price', 'stack'],
  },
  {
    id: 'MDF_TOP',
    play: null,
    fixes: ['fold'],
    praises: false,
    when: (s) =>
      s.facts.spot === 'vs-bet' &&
      s.solo &&
      !hasToHit(s) &&
      s.should !== 'fold' &&
      s.hand.fold <= 0.1 &&
      s.facts.betFaced > 0 &&
      s.facts.betFaced <= 0.55 &&
      s.facts.rank <= 0.85 * shareKept(s),
    headline: () => 'Too strong to fold',
    body: (s) => {
      const keep = percent(shareKept(s));
      const top = topShare(s.facts.rank);
      return byLevel(s, {
        standard: [
          `Against ${theirBet(s)} balanced play keeps about ${keep} of its hands here. This one is in your top ${top}.${stakes(s)}`,
          `This hand is in the best ${top} of what you hold here. Against ${theirBet(s)} about ${keep} should stay in.${stakes(s)}`,
        ],
        expert: [
          `Against ${theirBet(s)} balanced play defends ${keep} of this range, and your hand ranks in the top ${top}.${stakes(s)}`,
          `Balanced play continues with ${keep} of your range against ${theirBet(s)}, and this hand is in the top ${top}.${stakes(s)}`,
        ],
      });
    },
    terms: ['range'],
    topics: ['rank'],
  },
  {
    id: 'OVERFOLD',
    play: null,
    fixes: ['fold'],
    praises: false,
    when: (s) => priceIsGood(s) && s.should !== 'fold',
    headline: (s) => (s.should === 'aggressive' ? 'Good price: stay in' : 'Good price: call'),
    body: (s) => {
      const worth = average(s, findKind(s.facts, 'call')?.ev ?? 0);
      const gone = s.verdict.unsure ? `folding gave up ${cost(s)}` : `calling is worth about ${worth}`;
      const realised = s.span ? '' : ` and realise ${percent(s.likes)}`;
      const short = `You needed ${percent(s.need)} and had about ${hadText(s)}.${stakes(s)}`;
      const later = losesValue(s) ? ` on paper and ${percent(s.likes)} over the whole hand` : '';
      return byLevel(s, {
        standard: [`${capital(priceSentence(s))}. You had about ${chance(s)}${later}, so ${gone}.`, short],
        expert: [
          `Pot odds asked for ${percent(s.need)}. You had ${chance(s)} equity${realised}, so ${gone}.`,
          short,
        ],
      });
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price'],
  },
  {
    id: 'GOOD_CALL',
    play: 'passive',
    fixes: [],
    praises: true,
    when: priceIsGood,
    headline: () => 'Good price: call',
    body: (s) => [
      lead(s, 'Good call', `${priceSentence(s)} and had about ${hadText(s)}.${stakes(s)}`),
      lead(s, 'Good call', `you had about ${chance(s)} ${against(s)}, and the price asked for only ${percent(s.need)}.${stakes(s)}`),
    ],
    terms: ['pot-odds', 'equity'],
    topics: ['price'],
  },
  {
    id: 'OVERCALL',
    play: 'fold',
    fixes: ['passive'],
    praises: false,
    when: priceIsBad,
    headline: () => 'Too expensive: fold',
    body: (s) => {
      const size = theirMove(s);
      const need = percent(s.need);
      const price = size ? `To call ${size} you needed ${need}` : `Just calling needed ${need}`;
      const loss = cost(s);
      const short = `You needed ${need}, and ${against(s)} you had ${hadText(s)}.${stakes(s)}`;
      return byLevel(s, {
        standard: [`${price}. ${capital(against(s))} you had ${hadText(s)}, so it loses ${loss}.`, short],
        expert: [`Pot odds ask for ${need}. ${capital(against(s))} you had ${hadText(s, `${chance(s)} equity`)}, so the call loses ${loss}.`, short],
      });
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price'],
  },
  {
    id: 'GOOD_FOLD',
    play: 'fold',
    fixes: [],
    praises: true,
    when: priceIsBad,
    headline: () => 'Too expensive: fold',
    body: (s) => {
      const call = findKind(s.facts, 'call');
      const isCertain = call !== undefined && -call.ev > certainGap(s.facts, call, s.me) * s.facts.bb;
      const saved = isCertain && isPlausible(s.likes, s.had) ? ` Calling would lose about ${average(s, -call.ev)}.` : '';
      const [need, had, likes] = [percent(s.need), chance(s), percent(s.likes)];
      return losesValue(s)
        ? [
            lead(s, 'Good fold', `you needed ${need}, and ${against(s)} you had ${hadText(s)}.${saved}`),
            lead(s, 'Good fold', `your ${had} ${against(s)} only plays like ${likes}, and the price is ${need}.${saved}`),
          ]
        : [
            lead(s, 'Good fold', `you needed ${need} and had only ${had} ${against(s)}.${saved}`),
            lead(s, 'Good fold', `your ${had} ${against(s)} is not enough when the price is ${need}.${saved}`),
          ];
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price'],
  },
];
