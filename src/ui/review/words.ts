/** Short factual phrases around the coach's texts. Everything here is read off the facts. */
import type { DecisionFacts, RangeClass, SpotKind } from '@/brain/types';
import { inFront, trust } from '@/coach/facts';
import { isGoodRead } from '@/coach/goodRead';
import { at, count, toTenths } from '@/coach/words';
import type { ReadNote, ReviewedDecision } from '@/coach/types';
import { columnStyle, formatAmount, formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits, NumberStyle } from '@/poker/format';
import type { Cents, Street } from '@/poker/types';
import { GRADE_WORDS } from '@/ui/kit';

export const STREET_NAMES: Readonly<Record<Street, string>> = { 0: 'Preflop', 1: 'Flop', 2: 'Turn', 3: 'River' };

/** What a play is worth is an estimate. It is rounded as in the texts of the coach, so that both show the same number. */
export const formatAverage = (amount: Cents, units: AmountUnits, style?: NumberStyle): string =>
  formatAmount(toTenths(amount, units.bb), units, style);

/** The same for running text: "3.4 bb" or "$3.40". */
export const formatAverageWithUnit = (amount: Cents, units: AmountUnits, style?: NumberStyle): string =>
  formatAverage(amount, units, style) + (units.units === 'bb' ? ' bb' : '');

export const averageStyle = (amounts: readonly Cents[], units: AmountUnits): NumberStyle =>
  columnStyle(amounts.map((amount) => toTenths(amount, units.bb)), units.units);

const CLASS_NAMES: Readonly<Record<RangeClass, string>> = {
  'straight-flush': 'Straight flush',
  quads: 'Four of a kind',
  'full-house': 'Full house',
  flush: 'Flush',
  straight: 'Straight',
  set: 'Set',
  trips: 'Trips',
  'two-pair': 'Two pair',
  overpair: 'Overpair',
  'top-pair': 'Top pair',
  'middle-pair': 'Middle pair',
  'weak-pair': 'Weak pair',
  'flush-draw': 'Flush draw',
  'straight-draw': 'Straight draw',
  'ace-high': 'Ace high',
  nothing: 'Nothing yet',
};

/** A strength class of a range. On the river nothing more can come. */
export const className = (key: RangeClass, street: Street): string => (key === 'nothing' && street === 3 ? 'Nothing' : CLASS_NAMES[key]);

const BET_VERBS: Partial<Record<SpotKind, string>> = {
  'vs-open': 'raises to',
  squeeze: 'raises to',
  'vs-3bet': 're-raises to',
  'vs-4bet': 're-raises to',
  'vs-5bet': 're-raises to',
  'vs-bet': 'bets',
  'vs-raise': 'raises to',
};

const QUIET_SPOTS: Partial<Record<SpotKind, string>> = {
  open: 'Nobody is in yet',
  'vs-limp': 'Nobody has raised yet',
  'first-to-act': 'You act first',
  'checked-to': 'It is checked to you',
};

/** Where the player sat and what they faced: "You are in the big blind. Mara bets 9.1 bb." */
export function situation(facts: DecisionFacts, units: AmountUnits): string {
  const place = `You are ${at(facts.position)}.`;
  const verb = BET_VERBS[facts.spot];
  if (!verb) return `${place} ${QUIET_SPOTS[facts.spot]}.`;
  const who = facts.villains.find((v) => v.seat === facts.bettor)?.name ?? 'An opponent';
  const callers = facts.spot === 'squeeze' ? ' and gets called' : '';
  return `${place} ${who} ${verb} ${formatAmountWithUnit(inFront(facts) + facts.toCall, units)}${callers}.`;
}

/** What kind of solution the numbers come from. */
export function solutionNote(facts: DecisionFacts): string {
  const tier = trust(facts);
  if (tier === 'none') return 'There was nothing to choose here, so nothing was solved.';
  if (tier === 'estimate') return 'A rough estimate from a simplified model.';
  if (facts.street === 0) return 'Measured against solved charts for play before the flop.';
  if (tier === 'solver') return 'Solved for two players, with a small error.';
  if (facts.opponents === 1) return 'A good approximation: this street began with more than two players.';
  return `A good approximation: with ${count(facts.opponents + 1)} players there is no exact solution.`;
}

/** The word for a grade. What balanced play calls an error, but was better against these players, is praised for it. */
export const gradeWord = (decision: Pick<ReviewedDecision, 'facts' | 'verdict'>): string => (isGoodRead(decision) ? 'Good read' : GRADE_WORDS[decision.verdict.grade]);

/** A headline for the middle of a sentence. Hands like "AK" keep their capitals. */
export const inSentence = (headline: string): string => (/^[A-Z][a-z]/.test(headline) ? headline.charAt(0).toLowerCase() + headline.slice(1) : headline).replace(': ', ', ');

type Advice = Pick<ReadNote, 'who' | 'headline'>;

/** "Against Otis: leave out the bluff" */
export const advice = ({ who, headline }: Advice): string => `Against ${who}: ${inSentence(headline)}`;

/** Only the play, for where there is no room for the reason behind the colon: "Against Jules: call" */
export const briefAdvice = ({ who, headline }: Advice): string => advice({ who, headline: headline.split(': ')[0] });

/** The whole advice for screen readers, with what it brings. */
export const spokenAdvice = (note: ReadNote, gain: Cents, units: AmountUnits): string =>
  advice(note) + (gain > 0 ? `. Gains about ${formatAverageWithUnit(gain, units)}` : '');

/** Said when a bot in the hand plays its own way, which the numbers leave out, except those about these very players. */
export function habitNote({ facts: { offPolicy, villains }, reads }: Pick<ReviewedDecision, 'facts' | 'reads'>): string | null {
  if (reads) return `The numbers assume balanced play, except those under “Against ${reads.who}”.`;
  if (!offPolicy) return null;
  const who = villains.length === 1 ? villains[0].name : 'At least one opponent';
  return `${who} has habits. These numbers assume balanced play.`;
}
