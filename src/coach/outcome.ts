/**
 * The result of a hand in one line, kept apart from the quality of the play.
 *
 * The cards are never blamed for a mistake, a lucky win never hides one, and
 * only cards that were turned over at the table are mentioned.
 */
import type { DecisionFacts, HandFacts } from '@/brain/types';
import { holding, score } from '@/poker/evaluator';
import { HERO } from '@/poker/rules';
import { decisionsIn } from '@/poker/script';
import type { Card, HandState, Hole, Street } from '@/poker/types';
import { chosenOption, mainVillain, optionClass, withSoundCalls } from './facts';
import { isDoubtfulRead, isGoodRead } from './goodRead';
import { looksWorse, lossShare } from './grade';
import { isAggressive, steps, type Step } from './line';
import { chanceText, isCloseToPrice, isPlausible, needed, playsLike } from './price';
import { asTheyPlay } from './reads';
import type { Outcome, OutcomeTone, ReviewedDecision } from './types';
import { average, capital, givenUp, handName, isOnePair, listed, madeName, percent, withArticle, type Units } from './words';

/** Win chances when the money went in: from here on a loss is a bad beat, a favourite losing, a coin flip. */
const BAD_BEAT = 0.8;
const FAVOURITE = 0.55;
/** Beyond this nothing was left to luck. */
const DECIDED = 0.97;
const FLIP = 0.45;
const LONG_SHOT = 0.2;

/** Hands this high up in the hero's own range nobody gets away from. */
const COOLER_RANK = 0.1;
/** In big blinds paid by the hero: a pot this small is no story, and luck needs a bigger one. */
const SMALL_POT = 5;
const LUCK_POT = 10;
/** The share of the pot that a small slip may cost. */
const SLIP = 0.05;
/** In big blinds: what a better play against these very players has to bring to matter more than a slip. */
const MUCH_MORE = 1;

const ON: Readonly<Record<Street, string>> = { 0: 'before the flop', 1: 'on the flop', 2: 'on the turn', 3: 'on the river' };

/** Where the chips went. Who shares every pot they get something from has neither won nor lost. */
type Ending = 'won' | 'shared' | 'lost';

/** The hand as the outcome sees it. */
interface Story {
  readonly state: HandState;
  readonly units: Units;
  readonly facts: HandFacts;
  readonly all: readonly Step[];
  readonly decisions: readonly ReviewedDecision[];
  readonly net: number;
  readonly ending: Ending;
  /** Cards turned face up by opponents, by seat. */
  readonly shown: ReadonlyMap<number, Hole>;
}

const say = (tone: OutcomeTone, label: string, text: string): Outcome => ({ tone, label, text });

function endingOf({ result }: HandState): Ending {
  if (!result) return 'lost';
  const net = result.net[HERO];
  const mine = result.pots.filter(({ shares }) => shares.some(({ seat }) => seat === HERO));
  if (net >= 0 && mine.length > 0 && mine.every(({ shares }) => shares.length > 1)) return 'shared';
  return net > 0 ? 'won' : 'lost';
}

function readStory(state: HandState, decisions: readonly ReviewedDecision[], facts: HandFacts, units: Units): Story {
  return {
    state,
    units,
    facts,
    all: steps(state),
    decisions,
    net: state.result?.net[HERO] ?? 0,
    ending: endingOf(state),
    shown: new Map(state.events.flatMap((e) => (e.t === 'reveal' && e.seat !== HERO ? [[e.seat, e.hole] as const] : []))),
  };
}

/** The facts that decide about a fine play: where it was a good read, those of the players who were really there. */
const factsBehind = ({ facts, verdict }: ReviewedDecision): DecisionFacts => (verdict.read && asTheyPlay(facts)) || facts;

/** What the hero's win chance was measured against: "all the hands Kit can have here". */
function handsAgainst({ facts, verdict }: ReviewedDecision): string {
  const one = facts.opponents === 1 ? mainVillain(facts)?.name : undefined;
  if (verdict.read) return `the hands ${one ? `${one} really has` : 'they really have'} here`;
  return `all the hands ${one ?? 'they'} can have here`;
}

/** How much more another play would have earned against these very players, in big blinds. */
export const missedBy = ({ reads }: ReviewedDecision): number => reads?.gainBb ?? 0;

/** The decision with the most of the kind that `amount` measures. Undefined where none has any. */
const most = (decisions: readonly ReviewedDecision[], amount: (d: ReviewedDecision) => number): ReviewedDecision | undefined =>
  decisions.reduce<ReviewedDecision | undefined>((top, d) => (amount(d) > (top ? amount(top) : 0) ? d : top), undefined);

/** Where these very players would have paid the most for another play, and how much: "about 3.4 bb". */
function missed({ decisions, units }: Pick<Story, 'decisions' | 'units'>): { readonly who: string; readonly more: string } | null {
  const top = most(decisions, missedBy);
  return top?.reads ? { who: top.reads.who, more: `about ${average(missedBy(top) * top.facts.bb, top.facts.bb, units)} more` } : null;
}

/** Another play looks better, but the numbers are too rough to call this one a mistake. */
export const isDoubtful = (d: ReviewedDecision): boolean => looksWorse(d.facts, d.verdict) || isDoubtfulRead(d);

const kindOf = (facts: DecisionFacts): string | undefined => chosenOption(facts)?.action.kind;

/** After a fold: would the hand have lost to the cards that were shown later? Null if nobody had to show. */
function wouldHaveLost({ state: { board, config }, shown }: Story): boolean | null {
  if (shown.size === 0 || board.length < 5) return null;
  const mine = score([...config.seats[HERO].hole, ...board]);
  return [...shown.values()].some((cards) => score([...cards, ...board]) > mine);
}

/* ------------------------------------------------------------------ */
/* Something went wrong                                                */
/* ------------------------------------------------------------------ */

const errorsIn = (decisions: readonly ReviewedDecision[]): readonly ReviewedDecision[] => decisions.filter((d) => !d.verdict.free);

/** The error a hand is about. */
const costliest = (decisions: readonly ReviewedDecision[]): ReviewedDecision | undefined =>
  errorsIn(decisions).reduce<ReviewedDecision | undefined>((top, d) => (top && top.verdict.lossBb >= d.verdict.lossBb ? top : d), undefined);

/** An inaccuracy that is small for the pot as well, or not even certain. One that balanced play makes now and then can still be expensive. */
const isSlip = ({ facts, verdict }: ReviewedDecision): boolean =>
  verdict.grade === 'inaccuracy' && (verdict.unsure === true || lossShare(verdict.lossBb, facts.pot / facts.bb) <= SLIP);

/**
 * The decision that a hand with an error in it teaches the most about: the most
 * expensive one, unless that was a small slip and these very players would have
 * paid much more for another play. Undefined where nothing was wrong.
 */
export function lessonOf(decisions: readonly ReviewedDecision[]): ReviewedDecision | undefined {
  const error = costliest(decisions);
  const read = most(decisions, missedBy);
  if (!error || !read || !errorsIn(decisions).every(isSlip)) return error;
  return missedBy(read) >= Math.max(MUCH_MORE, 2 * error.verdict.lossBb) ? read : error;
}

/** The hero's bet or raise ended the hand. */
function everyoneFoldedTo({ all, net }: Story, { event }: DecisionFacts): boolean {
  const own = all.find((step) => step.event === event);
  if (!own || !isAggressive(own) || net <= 0) return false;
  return all.every((step) => step.event <= event || step.action.kind === 'fold');
}

function describeFoldError(s: Story, facts: DecisionFacts, raiseIsBest: boolean, loss: string): readonly [label: string, text: string] {
  const where = ON[facts.street];
  if (facts.toCall === 0) return ['Given away', `Checking ${where} was free, so there was no reason to give the hand up.`];
  if (facts.spot === 'open') return ['Too tight', `This hand was worth playing: folding it gives up ${loss} on average.`];
  const saved = wouldHaveLost(s) === true ? 'it saved chips this time, but ' : '';
  const [had, need] = [facts.equity, needed(facts)];
  const why =
    had > need && percent(had) !== percent(need) && !isCloseToPrice(facts)
      ? `${where} you had ${chanceText(facts)} and needed only ${percent(need)}`
      : `${raiseIsBest ? 'a raise' : 'a call'} ${where} was better`;
  return ['Too tight', capital(`${saved}${why}, so folding gives up ${loss} on average.`)];
}

/** Label and sentence for the decision that cost the most. */
function describeError(s: Story, { facts, verdict, price }: ReviewedDecision): readonly [label: string, text: string] {
  const where = ON[facts.street];
  const loss = givenUp(verdict, facts.bb, s.units);
  const kind = kindOf(facts);
  const best = optionClass(facts.options[verdict.best]);

  if (kind === 'fold') return describeFoldError(s, facts, best === 'aggressive', loss);
  if (verdict.sizeOnly) {
    const start = { won: 'You won', shared: 'The pot was split', lost: 'The idea was right' }[s.ending];
    return ['Wrong size', `${start}, but the size ${where} gives up ${loss} on average.`];
  }
  if (best === 'aggressive') {
    const start = { won: 'You won, but', shared: 'The pot was split, but', lost: 'Whatever the cards did this time,' }[s.ending];
    return ['Chance missed', `${start} a ${facts.toCall > 0 || facts.street === 0 ? 'raise' : 'bet'} ${where} is worth ${loss} more on average.`];
  }
  if (kind === 'call') {
    const better = `folding ${where} saves ${loss} on average`;
    if (s.ending === 'shared') return ['Avoidable', `The pot was split this time, but ${better}.`];
    if (s.ending === 'lost') return ['Avoidable', `${capital(better)}, however the cards fall.`];
    const [had, need] = [chanceText(facts), percent(needed(facts))];
    return facts.equity < needed(facts) && had !== need && !isCloseToPrice(facts)
      ? ['Got lucky', `The call ${where} needed ${need} and had ${had}, so over time it loses ${loss}.`]
      : ['Got lucky', `The call ${where} won this time, but over time it loses ${loss}.`];
  }
  const better = `${best === 'fold' ? 'folding' : facts.toCall > 0 ? 'just calling' : 'checking'} ${where} is better by ${loss} on average`;
  if (s.ending === 'shared') return ['Avoidable', `The pot was split this time, but ${better}.`];
  if (s.ending === 'lost') return ['Avoidable', `${capital(better)}, however the cards fall.`];
  if (!everyoneFoldedTo(s, facts)) return ['Got lucky', `It won this time, but ${better}.`];
  if (price?.kind !== 'bet' || percent(price.folds) === percent(price.foldsNeeded) || price.folds > price.foldsNeeded) {
    return ['It worked', `This time everyone folded, but ${better}.`];
  }
  const who = facts.opponents === 1 ? `${mainVillain(facts)?.name ?? 'your opponent'} folds` : 'everyone folds';
  return ['It worked', `This time it worked, but ${who} only ${percent(price.folds)} of the time here, and you needed ${percent(price.foldsNeeded)}.`];
}

/** A slip next to something that was worth much more against these very players. */
function describeSlip({ units }: Story, { facts, verdict }: ReviewedDecision, { who, more }: { readonly who: string; readonly more: string }): string {
  return `The slip ${ON[facts.street]} gives up ${verdict.unsure ? '' : 'only '}${givenUp(verdict, facts.bb, units)}, but against ${who} there was ${more} in this hand.`;
}

/* ------------------------------------------------------------------ */
/* Luck                                                                */
/* ------------------------------------------------------------------ */

interface Stake {
  readonly street: Street;
  /** The hero's win chance against the cards that were really out there. */
  readonly equity: number;
}

/** The street on which the hero had put in half of everything they paid. */
function moneyStreet({ state }: Story): Street {
  const total = state.players[HERO].total;
  let paid = 0;
  for (const e of state.events) {
    if (e.t === 'post' && e.seat === HERO) paid += e.amount;
    if (e.t === 'action' && e.seat === HERO) {
      paid += e.added;
      if (paid >= total / 2) return e.street;
    }
  }
  return 0;
}

/**
 * Everybody the win chance of that street was measured against has shown their
 * cards. Before the flop that is whoever saw it, later whoever was still in when
 * the street began.
 */
function allShown({ state, all, shown }: Story, street: Street): boolean {
  const lastFold = Math.max(0, street - 1);
  const gone = all.filter((step) => step.action.kind === 'fold' && step.street <= lastFold).map((step) => step.seat);
  return state.config.seats.every((_, seat) => seat === HERO || gone.includes(seat) || shown.has(seat));
}

/** When the money went in with cards to come, and what the hand was worth then. Null when that cannot be said. */
function stakeOf(s: Story): Stake | null {
  if (s.facts.allInEv) return s.facts.allInEv.street < 3 ? s.facts.allInEv : null;
  const street = moneyStreet(s);
  const equity = s.facts.luck.find((point) => point.street === street)?.vsCards ?? null;
  return street < 3 && equity !== null && allShown(s, street) ? { street, equity } : null;
}

/** The hero's last decision that put money in. */
const lastInvestment = (s: Story): ReviewedDecision | undefined =>
  s.decisions.findLast(({ facts }) => ['call', 'bet', 'raise'].includes(kindOf(facts) ?? ''));

/** Two pair or better, or a pocket pair above the board: hands that are strong on any board, not only for the hero's range. */
function isBig(hole: Hole, board: readonly Card[]): boolean {
  const { made } = holding(hole, board);
  return made === 'overpair' || !(isOnePair(made) || made === 'high-card' || made === 'board');
}

/** "Pocket kings into pocket aces", from the cards the winner turned over. Null if the hero's hand was easy to give up. */
function clash(s: Story): string | null {
  const cards = s.state.result?.winners.map((seat) => s.shown.get(seat)).find((hole) => hole !== undefined);
  const { board, config } = s.state;
  const own = config.seats[HERO].hole;
  const isPreflop = moneyStreet(s) === 0;
  if (!cards || !(isPreflop || isBig(own, board))) return null;
  const [mine, theirs] = [own, cards].map((hole) => (isPreflop ? handName(hole) : madeName(hole, board)));
  return `${capital(mine)} into ${mine === theirs ? 'a better one' : theirs}`;
}

/** What the cards did after most of the money was in. Null when they decided nothing worth a word. */
function describeLuck(s: Story): Outcome | null {
  const { state, net } = s;
  const { folded, total } = state.players[HERO];
  if (!state.result?.showdown || folded || total < LUCK_POT * state.config.bb) return null;

  const stake = stakeOf(s);
  const chance = stake ? percent(stake.equity) : '';
  if (s.ending === 'shared') {
    const before = stake && stake.equity < DECIDED ? `You had ${chance} when the money went in, and then nobody` : 'Nobody';
    return say('neutral', 'Split pot', `${before} had the better hand, so the pot was shared.`);
  }
  if (net > 0) {
    if (!stake || stake.equity >= DECIDED) return null;
    if (stake.equity >= FAVOURITE) return say('good', 'Held up', `You were ${withArticle(chance)} favourite when the money went in, and it held.`);
    if (stake.equity >= FLIP) return say('neutral', 'Coin flip', `It was ${chance} when the money went in, and this one landed right.`);
    if (stake.equity >= LONG_SHOT) return say('neutral', 'Got there', `You had ${chance} when the money went in, and this time the cards came.`);
    return say('neutral', 'Very lucky', `You had only ${chance} when the money went in, so this win was luck.`);
  }

  if (stake && stake.equity >= BAD_BEAT) {
    // A hand with a small slip in it, or with something better to do, is no model for the next one.
    const isClean = errorsIn(s.decisions).length === 0 && !s.decisions.some(isDoubtful) && !missed(s);
    const lesson = isClean ? ': play it the same way next time' : ', and only the cards decided the rest';
    return say('neutral', 'Bad beat', `You were ${chance} to win when the money went in${lesson}.`);
  }
  if (stake && stake.equity >= FAVOURITE) {
    return say('neutral', 'Outdrawn', `You were ahead with ${chance} when the money went in, and the cards turned it around.`);
  }
  if (stake && stake.equity >= FLIP) {
    return say('neutral', 'Coin flip', `It was ${chance} when the money went in, and this one landed wrong.`);
  }
  const hands = clash(s);
  const lost = -net / state.config.seats[HERO].stack;
  if (hands && lost >= 0.5 && (lastInvestment(s)?.facts.rank ?? 1) <= COOLER_RANK) {
    return say('neutral', 'Cooler', `${hands}: almost everyone loses this pot.`);
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Nothing went wrong                                                  */
/* ------------------------------------------------------------------ */

const isUnusual = ({ verdict }: ReviewedDecision): boolean => verdict.edge;

function describeFold(s: Story, decision: ReviewedDecision): Outcome {
  if (isDoubtfulRead(decision)) return say('good', 'Clean', 'The fold was no clear mistake.');
  if (isDoubtful(decision)) {
    const { options, chosen, bb } = withSoundCalls(decision.facts);
    const best = options[decision.verdict.best];
    const gap = average(best.ev - options[chosen].ev, bb, s.units);
    return say('good', 'Unusual fold', `Balanced play almost never folds this hand. ${optionClass(best) === 'passive' ? 'Calling' : 'Raising'} looks better by about ${gap}, but the numbers are too rough to call that a mistake.`);
  }
  if (isUnusual(decision)) return say('good', 'Unusual, but fine', 'Balanced play almost never folds this hand, but it is too close to call that a mistake.');
  const { read, trivial } = decision.verdict;
  const facts = factsBehind(decision);
  if (!read && (trivial || facts.street === 0)) return say('good', 'Clean', s.decisions.some(isUnusual) ? 'A clean fold.' : 'A clean fold, with nothing to improve.');
  const [need, had, likes] = [needed(facts), facts.equity, playsLike(facts) ?? facts.equity];
  const isShort = (share: number): boolean => share < need && percent(share) !== percent(need) && isPlausible(share, had);
  if (likes >= need || isCloseToPrice(facts) || (!isShort(had) && !isShort(likes))) return say('good', 'Clean', 'A fold that gives nothing away.');
  const why = isShort(had)
    ? `you had ${chanceText(facts)} against ${handsAgainst(decision)} and needed ${percent(need)}`
    : `you had ${percent(had)} on paper, but it plays like ${percent(likes)} and you needed ${percent(need)}`;
  const lost = wouldHaveLost(s);
  const label = isGoodRead(decision) ? 'Good read' : 'Good fold';
  if (lost === null) return say('good', label, `${capital(why)}.`);
  return say('good', label, `${lost ? 'It would have lost' : 'Right, even though it would have won'} this time: ${why}.`);
}

/** The hero called at the end and was right to, whatever the other side turned over. */
function describeCall(s: Story): Outcome | null {
  const decision = lastInvestment(s);
  if (!decision || kindOf(decision.facts) !== 'call') return null;
  const call = factsBehind(decision);
  const [had, need] = [chanceText(call), percent(needed(call))];
  if (had === need || isCloseToPrice(call) || call.equity < needed(call)) return null;
  const chance = `had ${had} against ${handsAgainst(decision)} and needed only ${need}`;
  return s.net > 0
    ? say('good', isGoodRead(decision) ? 'Good read' : 'Good call', `You ${chance}.`)
    : say('neutral', 'Right call', `It lost this time, but you ${chance}.`);
}

function describeClean(s: Story): Outcome {
  const { state, net, decisions } = s;
  const last = decisions.at(-1);
  if (!last) return say('good', 'Clean', decisionsIn(state) > 0 ? 'You did not decide anything in this hand.' : 'There was nothing to decide in this hand.');
  const better = missed(s);
  const praise = decisions.some(isUnusual) ? 'finds no mistake' : 'has nothing to improve';
  if (better) return say('good', 'Clean', `Balanced play ${praise} here, but against ${better.who} there was ${better.more} in it.`);
  if (kindOf(last.facts) === 'fold') return describeFold(s, last);
  const isSure = !decisions.some(isDoubtful);
  if (state.players[HERO].folded) return say('good', 'Clean', `${isSure ? 'No mistake' : 'No clear mistake'} in what you decided. The fold at the end was made for you.`);
  if (state.players[HERO].total < SMALL_POT * state.config.bb) return say('good', 'Clean', 'A small pot, played without a mistake.');
  const [praised, right] = isSure ? ['Well played', 'Every decision was right'] : ['Clean', 'No decision was a clear mistake'];
  if (!state.result?.showdown) return say('good', praised, `${right}, and nobody wanted to see your cards.`);
  if (s.ending === 'shared') return say('neutral', 'Split pot', `${right}, and the pot was shared.`);
  const call = describeCall(s);
  if (call) return call;
  if (net > 0) return say('good', praised, `${right}, and your hand was the best one.`);
  const names = listed(state.result.winners.map((seat) => state.config.seats[seat].name));
  return say('neutral', 'Second best', `This time ${names} had the better hand, and ${isSure ? 'the play was still right' : 'no decision was a clear mistake'}.`);
}

/* ------------------------------------------------------------------ */

export function outcome(state: HandState, decisions: readonly ReviewedDecision[], facts: HandFacts, units: Units = 'bb'): Outcome {
  const s = readStory(state, decisions, facts, units);
  const error = costliest(decisions);
  if (!error) return describeLuck(s) ?? describeClean(s);

  const [label, text] = describeError(s, error);
  const errors = errorsIn(decisions);
  if (!errors.every(isSlip)) return say('bad', label, text);
  // Small slips before the big money went in did not decide the hand, the cards did.
  const lastMoney = lastInvestment(s)?.facts.event ?? 0;
  const luck = errors.every((d) => d.facts.event < lastMoney) ? describeLuck(s) : null;
  if (luck) return { ...luck, tone: 'neutral' };
  const better = lessonOf(decisions) === error ? null : missed(s);
  return say('neutral', 'Small slip', better ? describeSlip(s, error, better) : text);
}
