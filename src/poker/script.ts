/** Hands as scripts: the starting position plus the actions, from which the rules rebuild everything else. */
import type { HandScript } from '@/store/types';
import { act, createHand } from './rules';
import type { HandState } from './types';

const HERO = 0;

export const replay = ({ config, actions }: HandScript): HandState => actions.reduce(act, createHand(config));

export const scriptOf = ({ config, events }: HandState): HandScript => ({
  config,
  actions: events.flatMap((e) => (e.t === 'action' ? [e.action] : [])),
});

/** The hand just before the hero's n-th decision, counting from 0. The last one may still be open. */
export function stateAt({ config, actions }: HandScript, heroDecisionIndex: number): HandState {
  let state = createHand(config);
  let decisions = 0;
  for (let next = 0; next <= actions.length; next++) {
    if (state.toAct === HERO) {
      if (decisions === heroDecisionIndex) return state;
      decisions++;
    }
    if (next < actions.length) state = act(state, actions[next]);
  }
  throw new Error(`The hero has ${decisions} decisions in this hand, so there is no number ${heroDecisionIndex}.`);
}
