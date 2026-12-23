/** Made-up hands for the tests of this folder. */
import type { DecisionSummary, HandSummary } from '@/coach/types';

const FLAGS: HandSummary['flags'] = {
  vpip: false,
  pfr: false,
  threeBet: null,
  foldToThreeBet: null,
  cbet: null,
  foldToCbet: null,
  sawFlop: false,
  wentToShowdown: false,
  wonShowdown: false,
  aggressive: 0,
  calls: 0,
};

let made = 0;

/** A six-handed hand with blinds of $1 and $2 in which nothing happens, apart from what is asked for. */
export const hand = (change: Partial<HandSummary> = {}): HandSummary => {
  made++;
  return { id: `h${made}`, time: made * 60_000, players: 6, position: 'BTN', bb: 200, net: 0, expectedNet: change.net ?? 0, lossBb: 0, hole: [0, 1], board: [], decisions: [], flags: FLAGS, practice: false, ...change };
};

export const hands = (count: number, change: (i: number) => Partial<HandSummary> = () => ({})): readonly HandSummary[] => Array.from({ length: count }, (_, i) => hand(change(i)));

export const decision = (change: Partial<DecisionSummary>): DecisionSummary => ({
  street: 0,
  spot: 'open',
  position: 'BTN',
  inPosition: true,
  initiative: false,
  betFaced: 0,
  did: 'fold',
  gto: { fold: 1, passive: 0, aggressive: 0 },
  grade: 'best',
  lossBb: 0,
  trivial: false,
  templateId: 'any',
  ...change,
});
