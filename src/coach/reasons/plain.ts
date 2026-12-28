/** When no reason of the situation can be proved: what the pot, the price and the result say, and nothing else. */
import { isBlurred, isPreflop, isRiver, isWorthThePot, playsOn, sparePoints, worth } from '../conditions';
import { highestEv, trust } from '../facts';
import { average, chance, chips, cost, doing, isVisible, lead, made, opponent, priceSentence, rivalName, stakes } from '../phrases';
import { isPlausible } from '../price';
import type { Spot } from '../spot';
import { capital, counted, percent } from '../words';
import type { Template } from './template';

const roughly = (s: Spot): string =>
  s.facts.tier === 'multiway'
    ? `Rough estimate: ${counted(s.facts.opponents + 1, 'player')} make this hard to solve exactly.`
    : 'Rough estimate: this spot was not solved exactly.';

/** The price is on the side of the play the text argues for. Right at the price it is no reason for a play that earns more. */
function priceAgrees(s: Spot): boolean {
  if (!isPlausible(s.likes, s.had)) return false;
  const spare = sparePoints(s);
  if (spare === 0) return s.mode !== 'correct' && stakes(s) === '';
  return s.should === 'fold' ? spare < 0 : spare > 0;
}

/**
 * Balanced play does this although another option looks better on paper. That
 * happens where the solver has not finished, and then only the choice itself
 * can be reported.
 */
function looksOdd(s: Spot): boolean {
  const top = highestEv(s.facts.options);
  return top !== undefined && top.ev - s.me.ev > s.tolerance;
}

const worthText = (s: Spot): string => (playsOn(s) ? percent(s.likes) : chance(s));

function priceHeadline(s: Spot): string {
  if (sparePoints(s) === 0) return 'Right at the price';
  const isClose = Math.abs(worth(s) - s.need) <= 0.05;
  if (s.should === 'fold') return isClose ? 'Just short of the price' : 'Not worth the price';
  return isClose ? 'Just worth the price' : 'Worth the price';
}

function playHeadline(s: Spot): string {
  if (s.mode === 'praise' && s.me !== s.best) return 'Fine play';
  // Where the price alone would allow a call, the solver's fold is no advice to insist on.
  if (s.should === 'fold') return worth(s) > s.need ? 'Folding is fine' : 'Fold this one';
  if (s.should === 'aggressive') return s.facing ? 'Raise this one' : 'Bet this one';
  return s.facing ? 'A call is enough' : 'Check this one';
}

export const PLAIN: readonly Template[] = [
  {
    id: 'NO_HURRY',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    // For a weak hand such a value can only be a flaw of the solution.
    when: (s) => !isPreflop(s) && isWorthThePot(s) && s.had >= 0.6,
    headline: (s) => (s.facing ? 'No hurry: just call' : 'No hurry: check'),
    body: (s) => {
      const { pot } = s.facts;
      const quiet = s.quietShare * pot;
      const [play, praise] = s.facing ? ['a call', 'Good call'] : ['a check', 'Good check'];
      const leaves = s.solo ? `${rivalName(s)} folds` : 'everyone folds';
      if (isVisible(s, quiet - pot)) {
        // More than the pot can only come from bets that are still to be made.
        const more = !isRiver(s) ? 'more money goes in later' : s.solo ? `${opponent(s)} still puts money in` : 'the others still put money in';
        const lost = ` If ${leaves} to a ${s.facing ? 'raise' : 'bet'}, that extra is gone.`;
        return [
          lead(s, praise, `${play} is already worth about ${average(s, quiet)}, more than the ${chips(s, pot)} in the middle, because ${more}.${stakes(s) || lost}`),
          lead(s, praise, `${play} is worth about ${average(s, quiet)} here, more than the whole pot of ${chips(s, pot)}. There is no hurry to ${s.facing ? 'raise' : 'bet'}.`),
        ];
      }
      return [
        lead(s, praise, `${play} is already worth about ${average(s, quiet)} of the ${chips(s, pot)} in the middle, so folds win you hardly anything more.${stakes(s)}`),
        lead(s, praise, `there is little to gain when ${leaves}, because ${play} is already worth about ${average(s, quiet)} of the ${chips(s, pot)} in the middle.${stakes(s)}`),
      ];
    },
    terms: ['ev'],
    topics: ['folds'],
  },
  {
    // With somebody all-in, or a bet nobody makes, there is no figure for the folds. This far ahead none is needed.
    id: 'VALUE_MISSED',
    goodId: 'VALUE_BET',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) => !s.facing && !isPreflop(s) && s.folds === null && s.had >= 0.6,
    headline: () => 'Strong hand: bet',
    body: (s) => {
      const had = chance(s);
      return [
        lead(s, 'Good bet', `with ${made(s)} you win ${had} of the time, so you want more chips in the middle.${stakes(s)}`),
        lead(s, 'Good bet', `you win ${had} of the time here, and every chip that goes in now is worth more to you than to anybody else.${stakes(s)}`),
      ];
    },
    terms: ['value-bet'],
    topics: ['folds'],
  },
  {
    id: 'APPROX',
    play: null,
    fixes: ['fold', 'passive', 'aggressive'],
    praises: false,
    when: (s) => trust(s.facts) !== 'solver',
    headline: () => 'Probably not the best play',
    body: (s) => {
      const better = `${capital(doing(s, s.best))} looks better by ${cost(s)}.`;
      return [`${roughly(s)} ${better}`, `${better} Take that as an estimate: this spot is too complex for an exact answer.`];
    },
    terms: ['ev'],
    topics: ['options', 'tier'],
  },
  {
    id: 'PRICE',
    play: null,
    fixes: ['fold', 'passive'],
    praises: true,
    when: (s) =>
      s.facing && s.facts.spot !== 'open' && s.did !== 'aggressive' && s.should !== 'aggressive' && priceAgrees(s),
    headline: priceHeadline,
    body: (s) => {
      const praise = s.did === 'fold' ? 'Good fold' : 'Good call';
      return [
        lead(s, praise, `you needed ${percent(s.need)}, and this hand ${playsOn(s) ? 'plays like' : 'has'} ${worthText(s)}.${stakes(s)}`),
        lead(s, praise, `${priceSentence(s)}${playsOn(s) ? `, and over the rest of the hand yours is worth ${worthText(s)}` : ` and had ${worthText(s)}`}.${stakes(s)}`),
      ];
    },
    terms: ['pot-odds', 'realised-equity'],
    topics: ['price'],
  },
  {
    id: 'EV_ONLY',
    play: null,
    fixes: ['fold', 'passive', 'aggressive'],
    praises: true,
    when: () => true,
    headline: playHeadline,
    body: (s) => {
      if (s.mode === 'correct') {
        const more = cost(s);
        return [
          `${capital(doing(s, s.best))} earns ${more} more than ${doing(s, s.me)} here.`,
          `With ${made(s)}, ${doing(s, s.best)} is better than ${doing(s, s.me)} by ${more}.`,
        ];
      }
      if (looksOdd(s)) return [lead(s, 'Well played', `${doing(s, s.me)} is a normal play with ${made(s)} here.`)];
      if (s.me !== s.best) {
        const both = `${doing(s, s.best)} and ${doing(s, s.me)}`;
        if (isBlurred(s)) {
          return [`Nothing wrong with that: ${doing(s, s.best)} looks a little better with ${made(s)}, but the two are too close to tell apart.`];
        }
        return [
          `${capital(both)} are worth about the same here, so nothing is lost.`,
          `Nothing wrong with that: ${both} are worth about the same with ${made(s)}.`,
        ];
      }
      if (stakes(s) || !s.alternative) return [lead(s, 'Well played', stakes(s).trim() || `${doing(s, s.me)} is as good as anything else here.`)];
      const [mine, other] = [s.me, s.alternative].map((o) => doing(s, o));
      if (isBlurred(s, s.gain)) {
        return [lead(s, 'Well played', `with ${made(s)}, ${mine} looks a little better than ${other} here, but it is too close to be sure.`)];
      }
      return [
        lead(s, 'Well played', `it is close, because ${mine} and ${other} are worth about the same with ${made(s)} here.`),
        lead(s, 'Well played', `nothing is lost either way, because ${mine} and ${other} are worth about the same here.`),
      ];
    },
    terms: ['ev'],
    topics: ['options'],
  },
];
