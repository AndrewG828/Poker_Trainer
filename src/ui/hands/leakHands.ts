/**
 * Which hands show a leak. The coach names a leak by its id; this finds the
 * decisions behind it again, those that went wrong in the direction of the leak
 * and cost something. `leakHands.test.ts` compares the two.
 */
import type { DecisionSummary, HandSummary } from '@/coach/types';
import type { Position, Street } from '@/poker/types';

type Shows = (d: DecisionSummary, hand: HandSummary) => boolean;

const folds: Shows = (d) => d.did === 'fold';
const stays: Shows = (d) => d.did !== 'fold';
const calls: Shows = (d) => d.did === 'passive';
const bets: Shows = (d) => d.did === 'aggressive';
const checks: Shows = (d) => d.did !== 'aggressive';

const isOpen: Shows = (d) => d.spot === 'open';
const facesOpen: Shows = (d) => d.spot === 'vs-open' || d.spot === 'squeeze';
const facesBet: Shows = (d) => d.spot === 'vs-bet' || d.spot === 'vs-raise';
const canBet: Shows = (d) => d.spot === 'first-to-act' || d.spot === 'checked-to';
const facesThreeBet: Shows = (d, hand) => d.spot === 'vs-3bet' && hand.flags.foldToThreeBet !== null;
const inBigBlind: Shows = (d) => d.position === 'BB';
const isAfterFlop: Shows = (d) => d.street > 0;
const isMostlyABet: Shows = (d) => d.gto.aggressive >= 0.5;

const on =
  (street: Street): Shows =>
  (d) =>
    d.street === street;
const at =
  (...seats: readonly Position[]): Shows =>
  (d) =>
    seats.includes(d.position);
const all =
  (...tests: readonly Shows[]): Shows =>
  (d, hand) =>
    tests.every((test) => test(d, hand));

const SEATS: Readonly<Record<string, Shows>> = {
  early: at('UTG', '+1', 'LJ'),
  middle: at('HJ', 'CO'),
  button: at('BTN'),
  'small-blind': at('SB'),
};
const STREETS: Readonly<Record<string, Shows>> = { flop: on(1), turn: on(2), river: on(3) };

/** A leak in one part of a whole, like the seats for opening: "open-loose" and "open-loose-button". */
const family = (id: string, whole: Shows, parts: Readonly<Record<string, Shows>>): readonly (readonly [string, Shows])[] => [
  [id, whole],
  ...Object.entries(parts).map(([part, test]) => [`${id}-${part}`, all(whole, test)] as const),
];

const LEAKS: ReadonlyMap<string, Shows> = new Map<string, Shows>([
  ...family('open-loose', all(isOpen, stays), SEATS),
  ...family('open-tight', all(isOpen, folds), SEATS),
  ['limp', all(isOpen, calls, (d, hand) => d.position !== 'SB' && hand.players > 2)],
  ['bb-overfold', all(facesOpen, inBigBlind, folds)],
  ['bb-loose', all(facesOpen, inBigBlind, stays)],
  ['cold-call', all(facesOpen, (d) => d.position !== 'BB', calls)],
  ['three-bet-rare', all(facesOpen, checks, (d) => d.gto.aggressive >= 0.2)],
  ['three-bet-often', all(bets, (d, hand) => facesOpen(d, hand) || d.spot === 'vs-3bet' || d.spot === 'vs-4bet')],
  ['three-bet-overfold', all(facesThreeBet, folds)],
  ['three-bet-loose', all(facesThreeBet, stays)],
  ...family('overfold', all(isAfterFlop, facesBet, folds), STREETS),
  ...family('overcall', all(isAfterFlop, facesBet, stays), STREETS),
  ['cbet-missed', all(on(1), canBet, checks, (_, hand) => hand.flags.cbet !== null)],
  ['bluff-often', all(isAfterFlop, canBet, bets)],
  ['bet-often', all(isAfterFlop, canBet, bets)],
  ['raise-often', all(isAfterFlop, facesBet, bets)],
  ['turn-passive', all(on(2), canBet, checks, isMostlyABet)],
  ['river-value', all(on(3), canBet, checks, isMostlyABet)],
  ['river-passive', all(on(3), canBet, checks, isMostlyABet)],
  ['sizes', all(bets, (d) => ['SIZE_ONLY', 'TOO_SMALL_WET', 'TOO_BIG_MERGED'].includes(d.templateId))],
]);

export const isLeak = (id: string): boolean => LEAKS.has(id);

/** Index of the most expensive decision of the hand that shows this leak, or -1. */
export function leakDecision(id: string, hand: HandSummary): number {
  const shows = LEAKS.get(id);
  if (!shows || hand.practice) return -1;
  return hand.decisions.reduce((worst, d, i) => (d.lossBb > (hand.decisions[worst]?.lossBb ?? 0) && shows(d, hand) ? i : worst), -1);
}
