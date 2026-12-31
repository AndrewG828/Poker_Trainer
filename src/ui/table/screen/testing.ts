/** Helpers for the tests of this folder. Not part of the app. */
import type { ReviewedDecision, Verdict } from '@/coach/types';
import { pace } from '@/game/pacing';
import type { SessionState } from '@/game/types';
import { legal } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';

/** What the session says about a hand of which everything has been shown. */
export function sessionWith(hand: HandState, more: Partial<SessionState> = {}): SessionState {
  const isHeros = hand.toAct === 0;
  return {
    phase: hand.over ? 'over' : isHeros ? 'your-turn' : 'thinking',
    loading: null,
    setup: { players: hand.players.length, bb: hand.config.bb, depth: 100, opponents: 'adaptive', freshStacks: false },
    bots: [],
    seen: {},
    hand,
    view: viewAt(hand.config, hand.events, hand.events.length),
    pace: pace({ speed: 'normal', motion: 'full' }),
    legal: isHeros ? legal(hand) : null,
    queued: null,
    runout: null,
    hint: null,
    live: [],
    review: null,
    reviewing: null,
    practice: null,
    isOutOfChips: more.phase === 'broke',
    company: null,
    skipping: false,
    hands: 0,
    net: 0,
    ...more,
  };
}

/** A decision with nothing but its number and its verdict. */
export const judged = (index: number, verdict: Partial<Verdict> = {}): ReviewedDecision =>
  ({ facts: { index }, verdict: { grade: 'best', loss: 0, lossBb: 0, free: true, edge: false, sizeOnly: false, best: 0, trivial: false, ...verdict } }) as ReviewedDecision;
