/** Before the flop. */
import { rankOf } from '@/poker/cards';
import {
  equityWhenCalled,
  facesAllIn,
  fallsShort,
  getsEnoughFolds,
  getsJustEnoughFolds,
  getsManyFolds,
  getsSomeFolds,
  isPreflop,
  isSmallPair,
  isSuited,
  lacksFolds,
  playsOn,
  priceIsGood,
  sparePoints,
} from '../conditions';
import { findKind, foldsAreKnown, highestEv, LIVE, ofClass } from '../facts';
import {
  against,
  average,
  byLevel,
  chips,
  doing,
  folds,
  foldsGot,
  foldsNeeded,
  fromHere,
  fromThere,
  hand,
  isVisible,
  lead,
  rivalName,
  stakes,
  staysInShare,
  theBet,
  verb,
  winsWhenCalled,
} from '../phrases';
import { anyTwoFolds, type Spot } from '../spot';
import { capital, count, counted, dominators, isPair, listed, narrowRange, percent } from '../words';
import type { Template } from './template';

const TEN = 8;
const QUEEN_HIGH = 10;

const facesRaise = (s: Spot): boolean => isPreflop(s) && s.facts.spot !== 'open' && s.facts.spot !== 'vs-limp';

/** The big blind against the first raise: all that is in already is the blind itself. */
const defendsBlind = (s: Spot): boolean =>
  s.facts.position === 'BB' && (s.facts.spot === 'vs-open' || s.facts.spot === 'squeeze');

/** To be the first to raise: what players call to open. */
const opening = (s: Spot): string => (s.level === 'beginner' ? 'raise first' : 'open');

/** "Five players are", "only the big blind is" */
const playersBehind = (s: Spot): string =>
  s.facts.behind === 1 ? 'the big blind is' : `${counted(s.facts.behind, 'player')} are`;

const raiseWord = (s: Spot): string => (facesRaise(s) ? 're-raise' : 'raise');

/** "against Kit's raise from the button", or whoever else the win chance is measured against */
const againstRaise = (s: Spot): string =>
  s.duel && s.rival ? `against ${s.rival.name}'s raise ${fromThere(s, s.rival.position)}` : against(s);

/** "kings or better and AK", or how many hands go in when the range is wider than that. */
function allInRange(s: Spot): string {
  if (!s.duel || !s.rival) return against(s);
  const words = narrowRange(s.rival.grid);
  return words ? `against ${words}` : `against the ${percent(s.rival.width)} of hands ${s.rival.name} goes in with`;
}

/**
 * With players behind, win chance and price can argue for the other play: the
 * chance counts everybody who is in, but some of them fold, or more come in.
 */
function countingTheRest(s: Spot): string | null {
  if (!playsOn(s) || (s.should === 'fold') === (s.had < s.need)) return null;
  const change = s.likes > s.had ? 'more as soon as one of them folds' : 'less as soon as somebody else joins in';
  const chance = `${hand(s)} ${verb(s, 'has', 'have')} ${percent(s.had)} ${allInRange(s)}, and ${change}`;
  return `${chance}. All in all that is worth ${percent(s.likes)}, and you needed ${percent(s.need)}.`;
}

/** Players who only called the big blind. Whoever still has to act does not count towards the win chance. */
const limpers = (s: Spot): number => Math.max(1, s.facts.opponents - s.facts.behind);
/** "the player who called", "the two players who called" */
const whoLimped = (s: Spot): string => (limpers(s) === 1 ? 'the player who called' : `the ${count(limpers(s))} players who called`);

/** What a call loses, in cents. Nothing where that is too small to print. */
function callCosts(s: Spot): number {
  const loss = -(findKind(s.facts, 'call')?.ev ?? 0);
  return isVisible(s, loss) ? loss : 0;
}

/** Clearly more than a fair share of the pot against everybody who is in. */
const isAheadOfAll = (s: Spot): boolean => s.had >= 1.2 / (s.facts.opponents + 1);

/** Money left after the call, in calls. */
const callsBehind = (s: Spot): number => s.leftAfterCall / s.facts.toCall;

/** What is left to win, for the end of a sentence: "the money behind is only nine times the call" */
const moneyBehind = (s: Spot): string =>
  callsBehind(s) < 1.5
    ? 'hardly anything is left behind after the call'
    : `the money behind is only ${count(Math.round(callsBehind(s)))} times the call`;

/** "a set", which a beginner knows as three of a kind */
const setWord = (s: Spot): string => (s.level === 'beginner' ? 'three of a kind' : 'a set');

/** In this seat balanced play raises every hand it does not fold. */
const neverLimps = (s: Spot): boolean => s.range.passive <= 0.05 * (s.range.aggressive + s.range.passive);

/** A suited ace or king takes combinations of the strongest hands out of the other range. */
function suitedBlocker(s: Spot): 'ace' | 'king' | null {
  if (!isSuited(s)) return null;
  const high = Math.max(...s.facts.hole.map(rankOf));
  if (high <= QUEEN_HIGH) return null;
  return high === 12 ? 'ace' : 'king';
}

const betterKickers = (s: Spot): readonly string[] => (s.rival ? dominators(s.facts.hole, s.rival.grid) : []);

/** What a first raise wins at once and later. Where hardly anybody folds, only the second half counts. */
function raising(s: Spot): string {
  const wins = `${verb(s, 'wins', 'win')} ${winsWhenCalled(s)}`;
  if (getsSomeFolds(s)) return `${folds(s)} ${foldsGot(s)} of the time, and ${hand(s)} still ${wins} when called`;
  return `${hand(s)} ${wins} ${equityWhenCalled(s) >= 0.5 ? 'even ' : ''}against the hands that play on`;
}

/** "Kit to fold", "everyone to fold" */
const folding = (s: Spot): string => `${s.solo ? rivalName(s) : 'everyone'} to fold`;

/** An ace with a king is no bluff, whatever it blocks. */
const isAceKing = (s: Spot): boolean => s.facts.hole.map(rankOf).sort((a, b) => a - b).join() === '11,12';

export const PREFLOP: readonly Template[] = [
  {
    id: 'STACKOFF',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => isPreflop(s) && facesAllIn(s) && sparePoints(s) < 0,
    headline: () => 'All-in: fold',
    body: (s) => {
      const all = countingTheRest(s);
      if (all) return [lead(s, 'Good fold', all)];
      const cost = s.mode === 'correct' ? `, so calling loses about ${average(s, s.verdict.loss)}` : '';
      const has = verb(s, 'has', 'have');
      return [
        lead(s, 'Good fold', `you needed ${percent(s.need)}. ${capital(hand(s))} ${has} ${percent(s.had)} ${allInRange(s)}${cost}.`),
        lead(s, 'Good fold', `${hand(s)} ${has} only ${percent(s.had)} ${allInRange(s)}, and the price asked for ${percent(s.need)}.${stakes(s)}`),
      ];
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'STACKOFF',
    play: 'passive',
    fixes: ['fold'],
    praises: true,
    when: (s) => isPreflop(s) && facesAllIn(s) && s.likes >= s.need,
    headline: () => 'All-in: call',
    body: (s) => {
      const all = countingTheRest(s);
      if (all) return [lead(s, 'Good call', all)];
      const has = verb(s, 'has', 'have');
      return [
        lead(s, 'Good call', `you needed ${percent(s.need)}, and ${hand(s)} ${has} ${percent(s.had)} ${allInRange(s)}.${stakes(s)}`),
        lead(s, 'Good call', `${hand(s)} ${has} ${percent(s.had)} ${allInRange(s)}. The price asked for only ${percent(s.need)}.`),
      ];
    },
    terms: ['pot-odds', 'equity'],
    topics: ['price', 'makeup'],
  },
  {
    id: 'OPEN_LOOSE',
    play: 'fold',
    fixes: ['aggressive', 'passive'],
    praises: false,
    when: (s) => s.facts.spot === 'open' && s.hand.fold >= 0.8,
    headline: () => 'Too loose from this seat',
    body: (s) => {
      const play = s.did !== 'aggressive' ? 'Playing' : s.level === 'beginner' ? 'Raising' : 'Opening';
      const cost = `${play} it costs about ${average(s, s.verdict.loss)}.`;
      const is = verb(s, 'is', 'are');
      const start = `${capital(hand(s))} ${is} a fold ${fromHere(s)}: ${playersBehind(s)} still behind you`;
      if (!s.folds || !foldsAreKnown(s.facts) || s.did !== 'aggressive') {
        return [`${start}. ${cost}`, `${capital(hand(s))} ${is} too weak to play first ${fromHere(s)}. ${cost}`];
      }
      return [
        `${start}, and you win only ${winsWhenCalled(s)} when called. ${cost}`,
        `After a raise here somebody plays on ${staysInShare(s)} of the time, and then ${hand(s)} ${verb(s, 'wins', 'win')} only ${winsWhenCalled(s)}. ${cost}`,
      ];
    },
    terms: ['range', 'position'],
    topics: ['folds', 'options', 'position'],
  },
  {
    id: 'OPEN_FOLD',
    play: 'fold',
    fixes: [],
    praises: true,
    when: (s) => s.facts.spot === 'open',
    headline: (s) =>
      s.verdict.trivial ? 'Clear fold' : s.level === 'beginner' ? 'Too weak to play: fold' : 'Too weak to open: fold',
    body: (s) => {
      const is = verb(s, 'is', 'are');
      const tooWeak = `too weak to ${opening(s)} ${fromHere(s)}`;
      if (s.verdict.trivial) {
        return [
          `${capital(hand(s))} ${is} far ${tooWeak}. Nothing to think about.`,
          `An easy fold: ${hand(s)} ${is} nowhere near the hands worth raising ${fromHere(s)}.`,
        ];
      }
      const raise = highestEv(ofClass(s.facts.options, 'aggressive'));
      const cost = raise ? -raise.ev : 0;
      const it = verb(s, 'it', 'them');
      const result = !raise ? '' : isVisible(s, cost) ? ` Raising ${it} would lose about ${average(s, cost)}.` : ` Raising ${it} would earn nothing.`;
      const weak = lead(s, 'Good fold', `${hand(s)} ${is} just ${tooWeak}.${result}`);
      if (!s.folds) return [weak];
      return [
        lead(s, 'Good fold', `${playersBehind(s)} still behind you, and ${hand(s)} ${verb(s, 'wins', 'win')} only ${winsWhenCalled(s)} when called.${result}`),
        weak,
      ];
    },
    terms: ['range', 'position'],
    topics: ['folds', 'options', 'position'],
  },
  {
    id: 'OPEN_MISSED',
    play: 'aggressive',
    fixes: ['fold'],
    praises: false,
    when: (s) => s.facts.spot === 'open' && s.hand.aggressive >= 0.9,
    headline: (s) => (s.level === 'beginner' ? 'Strong enough to raise' : 'Strong enough to open'),
    body: (s) => {
      const { behind } = s.facts;
      const more = `raising earns about ${average(s, s.verdict.loss)} more than folding`;
      const reason =
        behind <= 3
          ? `Only ${counted(behind, 'player')} ${behind === 1 ? 'is' : 'are'} left, and ${more}`
          : `Even with ${counted(behind, 'player')} behind you, ${more}`;
      const clear = `${capital(hand(s))} ${verb(s, 'is', 'are')} a clear ${s.level === 'beginner' ? 'raise' : 'open'} ${fromHere(s)}. ${reason}.`;
      if (!s.folds) return [clear];
      return [
        clear,
        `${capital(raising(s))}.${stakes(s)}`,
      ];
    },
    terms: ['position', 'fold-equity'],
    topics: ['folds', 'options', 'position'],
  },
  {
    id: 'LIMP',
    play: 'aggressive',
    fixes: ['passive'],
    praises: false,
    when: (s) => s.facts.spot === 'open' && s.facing && (neverLimps(s) || (s.solo && s.had >= 0.6)),
    headline: (s) => (neverLimps(s) ? 'Good enough to play? Raise' : 'Strong hand: raise'),
    body: (s) =>
      neverLimps(s)
        ? [
            `If a hand is good enough to play here, raise it. A raise can win the ${chips(s, s.facts.pot)} in the middle right away; a call cannot.`,
            `Just calling the big blind lets everyone in cheaply. A raise can win the ${chips(s, s.facts.pot)} at once, and it earns about ${average(s, s.verdict.loss)} more.`,
          ]
        : [
            `${capital(hand(s))} ${verb(s, 'wins', 'win')} ${percent(s.had)} against the big blind, so a bigger pot is good for you.${stakes(s)}`,
            `You are well ahead of the big blind with ${percent(s.had)}. Raise, and win more when you are called.`,
          ],
    terms: ['fold-equity'],
    topics: ['folds', 'options'],
  },
  {
    id: 'OPEN_RAISE',
    play: 'aggressive',
    fixes: [],
    praises: true,
    when: (s) => s.facts.spot === 'open',
    headline: (s) =>
      s.verdict.trivial ? (s.me.allIn ? 'Clear all-in' : 'Clear raise') : s.level === 'beginner' ? 'Good hand to raise' : 'Good hand to open',
    body: (s) => {
      const praise = s.verdict.trivial ? 'Easy one' : s.level === 'beginner' ? 'Good raise' : 'Good open';
      // Another way to play the hand may be worth just as much. Whether it is worth playing is measured against a fold.
      const gain = s.me.ev - (findKind(s.facts, 'fold')?.ev ?? 0);
      const isClear = isVisible(s, gain);
      const why = stakes(s) || (isClear ? ` ${capital(doing(s, s.me))} is worth about ${average(s, gain)} more than folding.` : '');
      const strong = lead(
        s,
        praise,
        `${hand(s)} ${verb(s, 'is', 'are')} ${isClear ? '' : 'just '}strong enough to ${opening(s)} ${fromHere(s)}, with ${counted(s.facts.behind, 'player')} left to act.${why}`,
      );
      if (!s.folds) return [strong];
      return [
        strong,
        lead(s, praise, `${raising(s)}.`),
      ];
    },
    terms: ['position', 'range'],
    topics: ['folds', 'options', 'position'],
  },
  {
    id: 'RAISE_LIMPERS',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) => s.facts.spot === 'vs-limp' && s.had >= 1.1 / (limpers(s) + 1),
    headline: (s) => (s.level === 'beginner' ? 'Stronger than theirs: raise' : 'Ahead of the limpers: raise'),
    body: (s) => {
      const wins = `${percent(s.had)} against ${count(limpers(s))} of them`;
      return [
        lead(s, 'Good raise', `you are ahead of the hands that just call, with ${wins}. A bigger pot is good for you.`),
        lead(s, 'Good raise', `you win ${wins}, so more money in the middle is good for you.${stakes(s)}`),
      ];
    },
    terms: ['value-bet'],
    topics: ['price'],
  },
  {
    id: 'FREE_FLOP',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) => isPreflop(s) && !s.facing,
    headline: () => 'Take the free flop',
    body: (s) => {
      const free = s.mode === 'praise' ? 'it costs nothing' : 'a check costs nothing';
      return isAheadOfAll(s)
        ? [
            lead(s, 'Good check', `${free}, and nobody expects a hand as good as ${hand(s)} now.${stakes(s)}`),
            lead(s, 'Good check', `you see the flop for nothing, and ${hand(s)} ${verb(s, 'stays', 'stay')} well hidden.${stakes(s)}`),
          ]
        : [
            lead(s, 'Good check', `${free}, and ${hand(s)} ${verb(s, 'is', 'are')} not strong enough to build a pot.${stakes(s)}`),
            lead(s, 'Good check', `you see the flop for nothing, and there is no reason to put more money behind ${hand(s)}.${stakes(s)}`),
          ];
    },
    terms: ['pot-control'],
    topics: ['options'],
  },
  {
    id: 'RAISE_LIMPERS_LOOSE',
    play: null,
    fixes: ['aggressive'],
    praises: false,
    when: (s) => s.facts.spot === 'vs-limp' && s.should !== 'aggressive' && lacksFolds(s) && equityWhenCalled(s) < 0.5,
    headline: () => 'Too weak to raise',
    body: (s) => [
      `${capital(theBet(s, s.me))} to win ${chips(s, s.facts.pot)} has to work ${foldsNeeded(s)} of the time. ${capital(folds(s))} only ${foldsGot(s)}, and you win ${winsWhenCalled(s)} when called.`,
      `This raise gets ${foldsGot(s)} folds and needed ${foldsNeeded(s)}. When it is called, ${hand(s)} ${verb(s, 'wins', 'win')} only ${winsWhenCalled(s)}.`,
    ],
    terms: ['fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'CHEAP_CALL',
    play: 'passive',
    fixes: ['fold'],
    praises: true,
    when: (s) => s.facts.spot === 'vs-limp' && s.facing && s.had >= s.need,
    headline: () => 'Cheap enough: call',
    body: (s) => {
      const has = `${hand(s)} ${verb(s, 'has', 'have')} ${percent(s.had)} ${against(s)}`;
      return [
        lead(s, 'Good call', `it cost only ${chips(s, s.facts.toCall)} to win ${chips(s, s.facts.pot)}, so ${percent(s.need)} was enough. ${capital(has)}.`),
        lead(s, 'Good call', `you needed only ${percent(s.need)}, and ${has}.${stakes(s)}`),
      ];
    },
    terms: ['pot-odds'],
    topics: ['price'],
  },
  {
    id: 'TOO_WEAK_TO_LIMP',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => s.facts.spot === 'vs-limp' && s.facing && s.had >= s.need && callCosts(s) > 0,
    headline: () => 'Cheap, but still a fold',
    body: (s) => {
      const loses = s.mode === 'correct' ? `loses about ${average(s, s.verdict.loss)}` : `would lose about ${average(s, callCosts(s))}`;
      const weak = `${hand(s)} ${verb(s, 'is', 'are')} too weak even at this price, and calling ${loses}`;
      // The win chance is measured against those who are in. That it is above the price needs a word.
      const why =
        s.facts.behind > 0
          ? `Your ${percent(s.had)} counts only ${whoLimped(s)}, and ${counted(s.facts.behind, 'player')} can still come in behind you`
          : `Your ${percent(s.had)} looks like enough, but this hand often has to give up before the end`;
      return [
        lead(s, 'Good fold', `${weak}. ${why}.`),
        lead(s, 'Good fold', `calling ${loses}, although ${percent(s.need)} looks cheap. ${why}.`),
      ];
    },
    terms: ['pot-odds', 'realised-equity'],
    topics: ['price', 'options'],
  },
  {
    id: 'SET_MINE',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => facesRaise(s) && isSmallPair(s) && callsBehind(s) < 15,
    headline: () => 'Small pair, too little behind',
    body: (s) => [
      lead(s, 'Good fold', `you flop ${setWord(s)} only about one time in eight. That does not pay when ${moneyBehind(s)}.`),
      lead(s, 'Good fold', `a small pair needs ${setWord(s)} to win a big pot, and that comes about one time in eight. Here ${moneyBehind(s)}.`),
    ],
    terms: ['implied-odds'],
    topics: ['stack'],
  },
  {
    id: 'SET_MINE_DEEP',
    play: 'passive',
    fixes: ['fold'],
    praises: true,
    when: (s) => facesRaise(s) && isSmallPair(s) && callsBehind(s) >= 15 && s.likes >= s.need,
    headline: () => 'Small pair, deep stacks: call',
    body: (s) => {
      const calls = count(Math.round(callsBehind(s)));
      return [
        lead(s, 'Good call', `you flop ${setWord(s)} about one time in eight, and the money behind is ${calls} times the call. One hit pays for the misses.`),
        lead(s, 'Good call', `with ${calls} times the call behind, a small pair can win a big pot when it flops ${setWord(s)}, about one time in eight.`),
      ];
    },
    terms: ['implied-odds'],
    topics: ['stack'],
  },
  {
    id: 'BB_OVERFOLD',
    goodId: 'BB_DEFEND',
    play: 'passive',
    fixes: ['fold'],
    praises: true,
    when: (s) => defendsBlind(s) && priceIsGood(s),
    headline: (s) => (s.level === 'beginner' ? 'Good price: stay in' : 'Good price: defend'),
    body: (s) => {
      const plays = `${verb(s, 'plays', 'play')} like ${percent(s.likes)}`;
      const even = s.facts.inPosition ? '' : s.level === 'beginner' ? ', although you act first' : ', even out of position';
      const cost = `it cost ${chips(s, s.facts.toCall)} to win ${chips(s, s.facts.pot)}`;
      if (s.mode === 'correct') {
        return [
          `${capital(cost)}, so you needed only ${percent(s.need)}. ${capital(hand(s))} ${verb(s, 'has', 'have')} ${percent(s.had)} ${againstRaise(s)} and ${plays}.`,
          `You needed only ${percent(s.need)} here, because your big blind is already in the pot. ${capital(hand(s))} ${plays}${even}, so folding gives up about ${average(s, s.verdict.loss)}.`,
        ];
      }
      return [
        lead(s, s.level === 'beginner' ? 'Good call' : 'Good defence', `you needed only ${percent(s.need)}, and ${hand(s)} ${plays}${even}.`),
        lead(s, 'Good call', `${cost}, so ${percent(s.need)} was enough. ${capital(hand(s))} ${plays}${even}.`),
      ];
    },
    terms: ['pot-odds', 'realised-equity'],
    topics: ['price', 'position'],
  },
  {
    id: 'BB_TOO_LOOSE',
    goodId: 'BB_FOLD',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) => defendsBlind(s) && fallsShort(s),
    headline: () => 'Looks cheap, still a fold',
    body: (s) => {
      const early = s.facts.inPosition ? '' : ' when you act first';
      return [
        lead(s, 'Good fold', `the price looks good, but ${hand(s)} often ${verb(s, 'has', 'have')} to give up before the end${early}. That makes ${percent(s.had)} worth only ${percent(s.likes)}, and you needed ${percent(s.need)}.`),
        lead(s, 'Good fold', `on paper ${hand(s)} ${verb(s, 'has', 'have')} ${percent(s.had)} ${againstRaise(s)}. Over the whole hand that is worth only ${percent(s.likes)}, less than the ${percent(s.need)} you needed.`),
      ];
    },
    terms: ['realised-equity', 'position'],
    topics: ['price', 'position'],
  },
  {
    id: '3BET_BLOCKER',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) =>
      facesRaise(s) &&
      suitedBlocker(s) !== null &&
      !isAceKing(s) &&
      s.hand.aggressive >= 0.1 &&
      equityWhenCalled(s) < 0.5 &&
      s.facts.blockers.value >= 0.05 &&
      getsEnoughFolds(s),
    headline: (s) => (s.level === 'beginner' ? 'Good hand to bluff with' : 'Blocker hand: re-raise'),
    body: (s) => {
      const card = suitedBlocker(s) ?? 'ace';
      const flush = card === 'ace' ? 'the best flush' : 'a big flush';
      return [
        lead(s, 'Good bluff', `your ${card} makes it half as likely that ${s.rival?.name ?? 'an opponent'} holds ${card}s. ${capital(folds(s))} ${foldsGot(s)} of the time, and you can still make ${flush}.`),
        lead(s, 'Good bluff', `${folds(s)} ${foldsGot(s)} of the time, helped by the ${card} in your hand. When called, ${hand(s)} still wins ${winsWhenCalled(s)} and can make ${flush}.`),
      ];
    },
    terms: ['blockers', 'three-bet', 'semi-bluff'],
    topics: ['folds', 'blockers'],
  },
  {
    id: '3BET_VALUE_MISSED',
    goodId: '3BET_VALUE',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) => isPreflop(s) && equityWhenCalled(s) >= 0.55,
    headline: (s) => `Strong hand: ${raiseWord(s)}`,
    body: (s) => {
      const wins = `about ${winsWhenCalled(s)}`;
      return s.mode === 'correct'
        ? [
            `${capital(hand(s))} ${verb(s, 'wants', 'want')} more money in now: you win ${wins} against the hands that keep going.${stakes(s)}`,
            `You are the favourite even against the hands that keep going: ${hand(s)} ${verb(s, 'wins', 'win')} ${wins}.${stakes(s)}`,
          ]
        : [
            lead(s, `Good ${raiseWord(s)}`, `${hand(s)} ${verb(s, 'wins', 'win')} ${wins} even against the hands that keep going.${stakes(s)}`),
            lead(s, `Good ${raiseWord(s)}`, `you are the favourite even against the hands that keep going, ${wins}. More money in now is good for you.`),
          ];
    },
    terms: ['three-bet', 'value-bet'],
    topics: ['folds'],
  },
  {
    id: 'SQUEEZE_LIGHT',
    play: null,
    fixes: ['aggressive'],
    praises: false,
    when: (s) => s.facts.spot === 'squeeze' && s.should !== 'aggressive' && !s.solo && lacksFolds(s),
    headline: (s) => (s.level === 'beginner' ? 'Too many players to raise' : 'Too many players to squeeze'),
    body: (s) => {
      const players = counted(s.facts.opponents, 'player');
      const all = s.facts.opponents === 2 ? 'Both' : 'All of them';
      return [
        `A raise here has to get through ${players}. ${all} fold only ${foldsGot(s)} of the time, and you needed ${foldsNeeded(s)}.`,
        `With ${players} in the way, everyone folds just ${foldsGot(s)} of the time. You needed ${foldsNeeded(s)}, because ${hand(s)} ${verb(s, 'wins', 'win')} only ${winsWhenCalled(s)} when called.`,
      ];
    },
    terms: ['squeeze', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'SQUEEZE_MISSED',
    goodId: 'SQUEEZE',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) => s.facts.spot === 'squeeze' && (s.folds?.needed ?? 0) > 0.05 && getsEnoughFolds(s),
    headline: (s) => (s.level === 'beginner' ? 'Good spot to re-raise' : 'Good spot to squeeze'),
    body: (s) => {
      const praise = s.level === 'beginner' ? 'Good raise' : 'Good squeeze';
      return [
        lead(s, praise, `there is already ${chips(s, s.facts.pot)} in the middle. ${capital(theBet(s, s.bet))} needs ${folding(s)} ${foldsNeeded(s)} of the time, and here it is ${foldsGot(s)}.`),
        lead(s, praise, `${folds(s)} ${foldsGot(s)} of the time and ${foldsNeeded(s)} is enough, because ${chips(s, s.facts.pot)} is waiting in the middle.`),
      ];
    },
    terms: ['squeeze', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'COLD_CALL',
    play: null,
    fixes: ['passive'],
    praises: false,
    when: (s) =>
      (s.facts.spot === 'vs-open' || s.facts.spot === 'squeeze') &&
      s.had >= s.need &&
      s.should !== 'passive' &&
      s.facts.position !== 'BB' &&
      s.hand.passive < LIVE &&
      s.facts.behind >= (s.facts.position === 'SB' ? 1 : 2),
    headline: () => "Raise or fold, don't call",
    body: (s) => {
      const better = `${capital(doing(s, s.best))} is better by about ${average(s, s.verdict.loss)}.`;
      if (s.facts.position === 'SB') {
        return [
          `From the small blind a call leaves the big blind behind you, and you act first on every later street. ${better}`,
          `The small blind is the worst seat for a call: somebody can still raise, and you never have the last word. ${better}`,
        ];
      }
      const behind = counted(s.facts.behind, 'player');
      return [
        `Calling here leaves ${behind} behind who can still raise you out. ${better}`,
        `With ${behind} still to act, you can be raised before you see a flop. ${better}`,
      ];
    },
    terms: ['position'],
    topics: ['position', 'options'],
  },
  {
    id: 'PREFLOP_PRESSURE',
    play: 'aggressive',
    fixes: ['passive', 'fold'],
    praises: true,
    when: (s) => isPreflop(s) && (getsEnoughFolds(s) || (getsJustEnoughFolds(s) && s.mode !== 'correct')) && getsSomeFolds(s),
    headline: (s) =>
      getsJustEnoughFolds(s) ? `Just enough folds: ${raiseWord(s)}` : getsManyFolds(s) ? `Enough folds: ${raiseWord(s)}` : `Good enough to ${raiseWord(s)}`,
    body: (s) => {
      const praise = `Good ${raiseWord(s)}`;
      const share = `${folds(s)} ${foldsGot(s)} of the time`;
      const wins = `${hand(s)} still ${verb(s, 'wins', 'win')} ${winsWhenCalled(s)} when called`;
      if (getsJustEnoughFolds(s)) {
        return [
          lead(s, praise, `${share}, just what ${theBet(s, s.bet)} needs. ${capital(wins)}.`),
          lead(s, praise, `it is close, but ${folds(s)} ${foldsGot(s)} of the time, and that is just enough for ${theBet(s, s.bet)}.`),
        ];
      }
      if ((s.folds?.needed ?? 0) >= 0.01) {
        return [
          lead(s, praise, `${share} when ${foldsNeeded(s)} is enough, and ${wins}.${stakes(s)}`),
          lead(s, praise, `${theBet(s, s.bet)} only has to work ${foldsNeeded(s)} of the time, and ${share}.${stakes(s)}`),
        ];
      }
      return [
        lead(s, praise, `${share}, and ${wins}. Together that is worth more than ${s.facing ? 'a call' : 'a check'}.`),
        lead(s, praise, `there are two ways to win, because ${share} and ${wins}.${stakes(s)}`),
      ];
    },
    terms: ['fold-equity'],
    topics: ['folds'],
  },
  {
    id: '3BET_TOO_WIDE',
    play: null,
    fixes: ['aggressive'],
    praises: false,
    when: (s) => facesRaise(s) && s.should !== 'aggressive' && lacksFolds(s) && equityWhenCalled(s) < 0.5,
    headline: (s) => (s.should === 'passive' ? 'Too weak to re-raise: call' : 'Too weak to re-raise'),
    body: (s) =>
      s.should === 'passive'
        ? [
            `${capital(theBet(s, s.me))} has to work ${foldsNeeded(s)} of the time, and ${folds(s)} only ${foldsGot(s)}.${stakes(s)}`,
            `This re-raise gets ${foldsGot(s)} folds and needed ${foldsNeeded(s)}, because you win only ${winsWhenCalled(s)} when called.${stakes(s)}`,
          ]
        : [
            `${capital(theBet(s, s.me))} to win ${chips(s, s.facts.pot)} has to work ${foldsNeeded(s)} of the time. ${capital(folds(s))} only ${foldsGot(s)}, and you win ${winsWhenCalled(s)} when called.`,
            `This re-raise gets ${foldsGot(s)} folds and needed ${foldsNeeded(s)}. When it is called, ${hand(s)} ${verb(s, 'wins', 'win')} only ${winsWhenCalled(s)}.`,
          ],
    terms: ['three-bet', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'VS3BET_OVERFOLD',
    play: null,
    fixes: ['fold'],
    praises: false,
    when: (s) =>
      s.facts.spot === 'vs-3bet' &&
      s.solo &&
      s.rival !== null &&
      s.should !== 'fold' &&
      s.hand.fold <= 0.1 &&
      s.facts.rank <= 1 - anyTwoFolds(s.facts, s.rival),
    headline: () => 'Too strong to fold here',
    body: (s) => {
      const limit = s.rival ? anyTwoFolds(s.facts, s.rival) : 1;
      const most = percent(limit);
      const top = percent(s.facts.rank);
      return byLevel(s, {
        standard: [
          `If you fold more than ${most} here, ${rivalName(s)} profits with any two cards. ${capital(hand(s))} ${verb(s, 'is', 'are')} in your top ${top}, well inside the part to keep.`,
          `${capital(hand(s))} ${verb(s, 'is', 'are')} in the best ${top} of the hands you can have here. Fold those too, and ${rivalName(s)} can re-raise with anything.`,
        ],
        expert: [
          `MDF against this size is ${percent(1 - limit)}, and ${hand(s)} ${verb(s, 'is', 'are')} in the top ${top} of your range. Folding gives up about ${average(s, s.verdict.loss)}.`,
          `If you fold more than ${most} of your range, ${rivalName(s)} profits with any two cards. ${capital(hand(s))} ${verb(s, 'sits', 'sit')} in your top ${top}.`,
        ],
      });
    },
    terms: ['mdf', 'three-bet'],
    topics: ['rank'],
  },
  {
    id: 'VS3BET_DOMINATED',
    play: 'fold',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      facesRaise(s) &&
      fallsShort(s) &&
      !isPair(s.facts.hole) &&
      !isSuited(s) &&
      s.facts.hole.every((card) => rankOf(card) >= TEN) &&
      betterKickers(s).length >= 2,
    headline: (s) => (s.level === 'beginner' ? 'Often second best: fold' : 'Dominated: fold'),
    body: (s) => {
      const better = listed(betterKickers(s).slice(0, 3));
      const [need, had, likes] = [s.need, s.had, s.likes].map(percent);
      return byLevel(s, {
        beginner: [
          lead(s, 'Good fold', `you needed ${need}. ${capital(hand(s))} has ${had} on paper but plays like ${likes}, because ${better} share a card with it and have a better one next to it.`),
          lead(s, 'Good fold', `when you hit, ${better} often hit the same card and have a better one next to it. That turns ${had} into ${likes}, and you needed ${need}.`),
        ],
        standard: [
          lead(s, 'Good fold', `you needed ${need}. ${capital(hand(s))} has ${had} on paper but plays like ${likes}, because ${better} have it dominated.`),
          lead(s, 'Good fold', `${better} have ${hand(s)} dominated, so its ${had} on paper plays like ${likes}. You needed ${need}.`),
        ],
      });
    },
    terms: ['reverse-implied-odds', 'realised-equity'],
    topics: ['price', 'makeup'],
  },
];
