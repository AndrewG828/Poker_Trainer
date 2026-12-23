/** Right idea, wrong size. */
import type { OptionFacts } from '@/brain/types';
import { classShare, drawShare, equityWhenCalled, hasCardsToCome, isPreflop } from '../conditions';
import { addedBy } from '../facts';
import { lossShare } from '../grade';
import { average, chips, sizeOf, theBet } from '../phrases';
import { callPrice, potShare, type Spot } from '../spot';
import { capital, percent } from '../words';
import type { Template } from './template';

const isBigger = (s: Spot): boolean => s.best.action.to > s.me.action.to;

/** "at half the pot", or "all-in" */
const atSize = (s: Spot, o: OptionFacts): string => (o.allIn ? 'all-in' : `at ${sizeOf(s, o)}`);
/** The size as the one who acts: "three quarters of the pot", "going all-in" */
const thatSize = (s: Spot, o: OptionFacts): string => (o.allIn ? 'going all-in' : sizeOf(s, o));

/** Chance that a flush draw comes in on the next card, seen by the player who holds it. */
const flushDrawHits = (s: Spot): number => 9 / (52 - 2 - s.facts.board.length);

/** Too little to call the size wrong. */
const isNearlyRight = (s: Spot): boolean =>
  s.verdict.grade === 'inaccuracy' && lossShare(s.verdict.lossBb, s.facts.pot / s.facts.bb) <= 0.05;

/** The plain comparison, in two ways. */
function plain(s: Spot): readonly string[] {
  const [mine, better, loss] = [theBet(s, s.me), theBet(s, s.best), average(s, s.verdict.loss)];
  const play = `${s.me.action.kind === 'bet' ? 'Betting' : 'Raising'} was ${s.hand.aggressive >= 0.5 ? 'right' : 'fine'}`;
  return isNearlyRight(s)
    ? [
        `${play}. ${capital(better)} is only a little better than ${mine}, by about ${loss}.`,
        `${play}, and the size nearly was too: ${better} earns about ${loss} more.`,
      ]
    : [
        `${play}, but ${better} earns about ${loss} more than ${mine}.`,
        `${play}, the size was not: ${better} earns about ${loss} more than ${mine}.`,
      ];
}

export const SIZES: readonly Template[] = [
  {
    id: 'TOO_SMALL_WET',
    play: 'aggressive',
    fixes: ['aggressive'],
    praises: false,
    when: (s) =>
      s.verdict.sizeOnly &&
      isBigger(s) &&
      !s.facing &&
      hasCardsToCome(s) &&
      s.had >= 0.75 &&
      classShare(s, 'flush-draw') >= 0.08 &&
      drawShare(s) >= 0.15 &&
      callPrice(potShare(s.facts, s.me)) < flushDrawHits(s) &&
      callPrice(potShare(s.facts, s.best)) > flushDrawHits(s),
    headline: () => 'Strong hand: bet bigger',
    body: (s) => {
      const small = percent(callPrice(potShare(s.facts, s.me)));
      const large = percent(callPrice(potShare(s.facts, s.best)));
      const hits = percent(flushDrawHits(s));
      return [
        `${capital(theBet(s, s.me))} lets a flush draw call at ${small}, and it hits ${hits} of the time. ${capital(atSize(s, s.best))} it needs ${large}.`,
        `Flush draws get a good price here: they need ${small} and hit ${hits} of the time. ${capital(thatSize(s, s.best))} makes them pay ${large}.`,
      ];
    },
    terms: ['pot-odds', 'protection'],
    topics: ['options'],
  },
  {
    id: 'TOO_BIG_MERGED',
    play: 'aggressive',
    fixes: ['aggressive'],
    praises: false,
    when: (s) =>
      s.verdict.sizeOnly &&
      !isPreflop(s) &&
      !isBigger(s) &&
      // "Mostly better hands" has to be more than a point or two.
      equityWhenCalled(s) < 0.46 &&
      (s.best.response?.equityWhenCalled ?? 0) >= 0.5,
    headline: () => 'Medium hand: bet smaller',
    body: (s) => {
      const now = percent(equityWhenCalled(s));
      const then = percent(s.best.response?.equityWhenCalled ?? 0);
      const better = capital(sizeOf(s, s.best));
      return [
        `${capital(atSize(s, s.me))}, mostly better hands call, and you win only ${now} against them. ${better} keeps worse ones in too, and you win ${then} when called.`,
        `This size drives out the hands you beat, so you win only ${now} when called. ${better} would leave you ${then} and is better by about ${average(s, s.verdict.loss)}.`,
      ];
    },
    terms: ['value-bet'],
    topics: ['options'],
  },
  {
    id: 'SIZE_ONLY',
    play: 'aggressive',
    fixes: ['aggressive'],
    praises: false,
    when: (s) => s.verdict.sizeOnly,
    headline: (s) => (isNearlyRight(s) ? 'Right idea, nearly the right size' : 'Right idea, wrong size'),
    body: (s) => {
      const loss = average(s, s.verdict.loss);
      const size = capital(theBet(s, s.best));
      const mine = s.me.response;
      const better = s.best.response;
      if (!mine || !better) return plain(s);
      const [now, then] = [mine.fold, better.fold].map(percent);
      const risked = addedBy(s.facts, s.me);
      if (isPreflop(s) && risked >= 2 * addedBy(s.facts, s.best)) {
        return [
          `Raising was right, but ${chips(s, risked)} is a lot to risk for the ${chips(s, s.facts.pot)} in the middle. ${size} earns about ${loss} more.`,
          `This puts in ${chips(s, risked)} to win ${chips(s, s.facts.pot)}. ${size} risks far less and is better by about ${loss}.`,
        ];
      }
      if (isBigger(s) && better.equityWhenCalled >= 0.55) {
        const paid = `${percent(1 - better.fold)} of the time, and you win ${percent(better.equityWhenCalled)} then`;
        return [`${size} still gets action ${paid}. It earns about ${loss} more.`, ...plain(s)];
      }
      if (isBigger(s) && better.equityWhenCalled < 0.5 && better.fold >= mine.fold + 0.05) {
        return [`${size} gets ${then} folds instead of ${now}. That is worth about ${loss} more.`, ...plain(s)];
      }
      if (!isBigger(s) && mine.fold - better.fold <= 0.08) {
        const many = better.fold > mine.fold ? 'even more folds' : 'nearly as many folds';
        const same = then === now ? `just as many folds, ${now},` : `${many}, ${then} against ${now},`;
        return [`${size} gets ${same} and risks less. It is better by about ${loss}.`, ...plain(s)];
      }
      return plain(s);
    },
    terms: ['ev'],
    topics: ['options'],
  },
];
