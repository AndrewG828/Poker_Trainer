/** What the opponents' own way of playing makes of a decision: what earns most against them, why, and how much more. */
import type { DecisionFacts, OptionFacts } from '@/brain/types';
import { betAt, closeness, comesTo, difference, isAhead, isBehind, realGain, results, usualGain, type Comparison, type Difference } from './differences';
import { chosenOption, foldsAreKnown, highestEv, optionClass } from './facts';
import { comparedWithUsual, earnsMore } from './goodRead';
import { betterAgainstThem, gainOverUsual, gapTolerance, IN_MIX, isClearlyBetter, looksWorse } from './grade';
import { named, playersOf, say } from './people';
import { average, doing } from './phrases';
import { evenHeadline, headlineAfter, headlineOf, sameAdvice } from './readHeadline';
import { asTheyPlay } from './reads';
import { readSpot } from './spot';
import type { Level, ReadNote, Verdict } from './types';
import { brief, inTense } from './wording';
import { capital, percent, type Units } from './words';

/** Points up to which two shares are the same to the eye. */
const ALIKE = 3;

type Words = Pick<ReadNote, 'headline' | 'body'>;

const toleranceOf = ({ real, play, other }: Comparison): number => gapTolerance(real, real.options[play], real.options[other]) * real.bb;
const isClear = ({ real, play, other }: Comparison): boolean => isClearlyBetter(real, real.options[play], real.options[other]);
/** In cents: how much more these players make of the play, compared with the other one, than balanced play does. */
const change = (c: Comparison): number => realGain(c) - usualGain(c);

/** One or two sentences from what is to be said in them. */
function sentences(...parts: readonly (string | undefined)[]): string {
  const [first = '', second = ''] = parts.flatMap((part) => (part ? [`${capital(part)}.`] : []));
  return brief(first, second);
}

/** The reason and what it is worth. Without a reason it at least says whom it is about. */
const because = (c: Comparison, why: Difference | null, verdict: string): string =>
  why ? sentences(why.text, verdict) : sentences(`against ${named(c.players)}, ${verdict}`);

/**
 * How much more a play is worth than the other: "betting 6.6 bb is worth about
 * 2.4 bb more than checking". Nothing where the reason has said it.
 */
function worth(c: Comparison, why: Difference | null, still: 'still ' | '' = ''): string {
  const { s, real, play, other } = c;
  const [mine, than] = [play, other].map((i) => doing(s, real.options[i]));
  const gain = `about ${average(s, realGain(c))}`;
  /** Which of the two the reason gives the whole result of. */
  const told = why?.about === 'result' || why?.about === 'later' ? why.on : -1;
  // Folding is worth nothing, so the result of the other play is the difference.
  if (mine === 'folding') return told === other ? '' : `folding ${still}saves ${gain}`;
  if (told === play) return than === 'folding' ? '' : `that is ${still}${gain} more than ${than}`;
  const isSaid = why?.on === other && other === s.facts.chosen;
  return `${mine} is ${still}worth ${gain} more${isSaid ? '' : ` than ${than}`}`;
}

/* ------------------------------------------------------------------ */
/* Another play earns more                                             */
/* ------------------------------------------------------------------ */

/** Another play earns more than the hero's, or in a hint than the one balanced play recommends. */
function advice(c: Comparison): Words {
  const { s, players, play, other } = c;
  const usual = { ...c, other: s.verdict.best };
  if (usual.other !== play && usual.other !== other && isClear(usual)) {
    // Balanced play recommends a third play. Why that is not the best one here is the news.
    const why = change(usual) > toleranceOf(usual) ? difference(usual) : null;
    return { headline: headlineOf(c, null), body: because(c, why, worth(c, why)) };
  }
  if (change(c) > toleranceOf(c)) {
    const why = difference(c);
    return { headline: headlineOf(c, why), body: because(c, why, worth(c, why)) };
  }
  // Balanced play sees the same difference. These players make it matter less, or change nothing.
  const isAdvised = play === s.verdict.best;
  const headline = isAdvised && !s.verdict.free ? sameAdvice(c) : headlineOf(c, null);
  const why = change(c) < -toleranceOf(c) ? difference(c, -1) : null;
  if (why) return { headline, body: sentences(why.text, worth(c, why, isAdvised ? 'still ' : '')) };
  // It forgives one that is part of its mix, or too small for its numbers. Against people who do not notice, nobody has to mix.
  if (s.verdict.free) return { headline, body: sentences(`against ${named(players)} the difference is clear: ${worth(c, null)}`) };
  return { headline, body: isAdvised ? sentences(`${say(players, '*changes nothing here')}: ${worth(c, null)}`) : because(c, null, worth(c, null)) };
}

/* ------------------------------------------------------------------ */
/* The hero's play is the best one                                     */
/* ------------------------------------------------------------------ */

/** What a play that keeps its place is called: one that balanced play recommends, and one that it only does not mind. */
const KEPT = {
  same: ['Same play', 'Fine here too'],
  better: ['Same play, even better', 'Even better here'],
  closer: ['Same play, but closer', 'Still fine, but closer'],
} as const;
const KEPT_IN_DOUBT = { same: 'No clear mistake here either', better: 'Better here', closer: 'Closer here' } as const;

const isUsual = ({ s: { verdict }, play }: Comparison): boolean => play === verdict.best || verdict.grade === 'best';
const isDoubtful = ({ s: { facts, verdict } }: Comparison): boolean => looksWorse(facts, verdict);

function kept(c: Comparison, how: keyof typeof KEPT): string {
  if (isUsual(c)) return KEPT[how][0];
  if (!isDoubtful(c)) return KEPT[how][1];
  if (how === 'same' && isAhead(c)) return 'Looks better here';
  if (how === 'closer' && Math.abs(realGain(c)) >= Math.abs(usualGain(c))) return isBehind(c) ? 'Looks worse here' : KEPT_IN_DOUBT.same;
  return KEPT_IN_DOUBT[how];
}

function standing(c: Comparison): string {
  if (isDoubtful(c)) return isAhead(c) ? `looks better than ${doing(c.s, c.real.options[c.other])} here` : 'is no clear mistake';
  // Where another play is ahead, by less than the numbers can tell, this one is fine, but nobody knows whether it is the right one.
  return `stays ${isUsual(c) && !isBehind(c) ? 'right' : 'fine'}`;
}

/** The number that decides the play, where it is about the same against balanced opponents and against these. */
function likeness(c: Comparison): string | null {
  const { s, real, players, play } = c;
  const [now, usual] = [real.options[play], s.facts.options[play]];
  const who = named(players);
  const isAlike = (a: number, b: number): boolean => Math.abs(Math.round(100 * a) - Math.round(100 * b)) <= ALIKE;
  if (now.response && usual.response && s.solo && foldsAreKnown(s.facts)) {
    const { fold } = now.response;
    return isAlike(fold, usual.response.fold) ? `${who} folds to ${betAt(c, play)} ${percent(fold)} of the time, about as often as balanced play` : null;
  }
  if (!isAlike(real.equity, s.had)) return null;
  return s.solo ? `you had ${percent(real.equity)} against ${who}, about as much as against balanced play` : `you had ${percent(real.equity)} here, about as much as if everyone played balanced`;
}

/** Neither of the two is clearly better: they are close, or the numbers are too rough to tell. */
function draw(c: Comparison): string {
  const { s, real, play, other } = c;
  const [mine, than] = [play, other].map((i) => doing(s, real.options[i]));
  const gain = realGain(c);
  if (Math.abs(gain) <= closeness(c)) return `${mine} and ${than} come out about the same`;
  const [ahead, behind] = gain > 0 ? [mine, than] : [than, mine];
  return `the numbers are too rough to put ${ahead} ahead of ${behind}`;
}

/** Something they do differently, not only what it comes to. */
const habitOf = (why: Difference | null): Difference | null => (why?.about === 'result' ? null : why);

/** These players make about as much of the other plays, so the hero's keeps its place. */
function unmoved(c: Comparison): Words {
  const { s, real, players, play, other } = c;
  const [now, usual] = [real.options[play], s.facts.options[play]];
  const isWorthMore = isClearlyBetter(real, now, usual);
  const headline = kept(c, isWorthMore ? 'better' : 'same');
  const stays = standing(c);
  const isNotEnough = isDoubtful(c) ? `${doing(s, now)} ${stays}` : 'that is not enough to play it differently';
  const [helps, hurts] = [difference(c), difference(c, -1)];
  const [reason, doubt] = [helps, hurts].map(habitOf);
  if (reason) {
    const more = isWorthMore && reason.on === play && reason.about !== 'later' ? results(c, play, 'here') : null;
    return { headline, body: sentences(reason.text, more ?? `${doing(s, now)} ${stays}`) };
  }
  if (doubt) return { headline: kept(c, 'same'), body: sentences(doubt.text, isNotEnough) };
  const alike = isWorthMore ? null : likeness(c);
  if (alike) return { headline, body: sentences(alike) };
  const result = results(c, play, `against ${named(players)}`);
  if (result) return { headline, body: sentences(`${result}, ${now.ev > usual.ev ? 'and' : 'but'} ${stays}`) };
  if (helps) return { headline, body: sentences(helps.text, `${doing(s, now)} ${stays}`) };
  if (hurts) return { headline, body: sentences(hurts.text, isNotEnough) };
  // Folding comes to nothing by definition. What it is compared with says more.
  const shown = real.options[optionClass(now) === 'fold' ? other : play];
  return { headline, body: sentences(`${doing(s, shown)} ${comesTo(s, shown)} against ${named(players)}, just as against balanced play`) };
}

/** Balanced play finds nothing better, and neither do these numbers. */
function same(c: Comparison): Words {
  const { s, other } = c;
  const limit = toleranceOf(c);
  if (change(c) > limit && isClear(c)) {
    const why = difference(c);
    // Where balanced play does both, or something else, these players settle it, and the play has a name of its own.
    const isSettled = s.facts.options[other].freq >= IN_MIX || !isUsual(c);
    return { headline: isSettled ? headlineOf(c, why) : kept(c, 'better'), body: because(c, why, worth(c, why)) };
  }
  if (change(c) < -limit) {
    const why = difference(c, -1);
    return { headline: kept(c, 'closer'), body: because(c, why, isClear(c) ? worth(c, why, 'still ') : draw(c)) };
  }
  return unmoved(c);
}

/** What balanced play calls an error and these players make right. The text of the decision has said why, this says how far it goes. */
function excused(c: Comparison): Words {
  const { s, real, players, play, other } = c;
  const who = named(players);
  const [mine, than] = [play, other].map((i) => doing(s, real.options[i]));
  const isBetter = isClear(c);
  const gain = realGain(c);
  if (isBehind(c)) {
    const doubt = `${than} looks better by about ${average(s, -gain)}, but the numbers are too rough to be sure`;
    return { headline: evenHeadline(c), body: sentences(`against ${who}, ${doubt}`, `against balanced play ${mine} costs about ${average(s, s.behindBest)}`) };
  }
  const result = isBetter ? `${mine} beats ${than} by about ${average(s, gain)}` : `${mine} is ${gain > 0 ? 'at least' : 'about'} as good as ${than}`;
  const cost = `against balanced play ${isBetter ? 'it' : mine} costs about ${average(s, s.behindBest)}, so keep it for players like ${players.length > 2 ? 'these' : who}`;
  return { headline: earnsMore(c) ? headlineOf(c, difference(c)) : evenHeadline(c), body: sentences(`against ${who}, ${result}`, cost) };
}

/* ------------------------------------------------------------------ */

/** The best play of another kind, or of another size where there is none. */
function alternativeTo({ options, toCall }: DecisionFacts, play: number): number {
  const others = options.filter((o, i) => i !== play && (o.action.kind !== 'fold' || toCall > 0));
  const isOther = (o: OptionFacts): boolean => optionClass(o) !== optionClass(options[play]);
  const best = highestEv(others.some(isOther) ? others.filter(isOther) : others);
  return best ? options.indexOf(best) : -1;
}

/**
 * What to say about these very players. Null where nobody in the hand has a
 * style, where the play was obvious and stays so, and where balanced play sees
 * an error but the numbers are too rough to say more.
 */
export function readNote(facts: DecisionFacts, verdict: Verdict, level: Level, units: Units = 'bb'): ReadNote | null {
  const real = asTheyPlay(facts);
  // Giving up for nothing is wrong against everybody, and there is no more to it.
  if (!real || (facts.toCall === 0 && chosenOption(facts)?.action.kind === 'fold')) return null;
  const s = readSpot(facts, verdict, level, units);
  const players = playersOf(facts);
  const mine = facts.chosen < 0 ? verdict.best : facts.chosen;
  const note = (best: number, gain: number, { headline, body }: Words): ReadNote => ({
    best,
    gainBb: gain / facts.bb,
    who: named(players),
    headline,
    body: inTense(body, facts),
  });

  const better = betterAgainstThem(facts, mine);
  if (better) {
    const against = { s, real, players, play: facts.options.indexOf(better), other: mine };
    return note(against.play, realGain(against), advice(against));
  }
  if (!verdict.free) return null;
  if (verdict.read) return note(mine, 0, excused(comparedWithUsual(s)));
  if (gainOverUsual(facts, verdict) > 0) {
    // The same reason as in the hint that has advised it.
    const followed = { s, real, players, play: mine, other: verdict.best };
    const { headline, body } = advice(followed);
    return note(mine, 0, { headline: headlineAfter(followed, headline), body });
  }
  if (verdict.trivial) return null;
  const other = alternativeTo(real, mine);
  return other < 0 ? null : note(mine, 0, same({ s, real, players, play: mine, other }));
}
