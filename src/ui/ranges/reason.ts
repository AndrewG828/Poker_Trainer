/** Why a hand is played the way it is: at most two sentences, taken from nothing but the numbers of the chart. */
import type { ChartNode } from '@/brain/types';
import { IN_MIX } from '@/coach/grade';
import { amount, capital } from '@/coach/words';
import { classCells } from '@/poker/cards';
import { rankWord } from '@/poker/evaluator';
import { isSound, regularActions, roughness, SELDOM, usualAction } from './hands';
import { lastOf, potAfter, type Trail } from './line';
import { percentsOf } from './look';
import { doing, habitWithIt } from './words';

/** Big blinds that make no difference, and what can still be called close. */
const NOTHING = 0.05;
const CLOSE = 0.25;

/**
 * `best` is the play to argue for, the usual one unless it is given. `instead` is
 * what the player did or thought of; without it the best alternative stands in.
 * `isForgiven`: the drill let it pass, although it is worth less.
 */
export function reasonFor(trail: Trail, hand: number, best = usualAction(lastOf(trail), hand), instead?: number, isForgiven = false): string {
  const node = lastOf(trail);
  const potBb = potAfter(trail);
  const habit = `Balanced play ${habitWithIt(node.actions[best])} ${percentsOf(node, hand)[best]} of the time.`;
  // Said openly, because its numbers stand right above.
  if (!isSound(node, hand, potBb)) return `${habit} Its EV numbers are only rough estimates here.`;
  const forgiven = isForgiven && instead !== undefined ? tooClose(node, hand, best, instead) : null;
  if (forgiven) return forgiven;
  const reasons = [worth(node, hand, best, instead ?? runnerUp(node, hand, best)), border(node, hand, best, instead, roughness(potBb))].filter((text) => text !== null);
  return reasons.length > 0 ? reasons.join(' ') : habit;
}

/** Big blinds as a player reads them. */
const bb = (value: number): string => amount(Math.abs(value) * 100, 100);

/** The other regular play of a mixed hand, otherwise whatever would be worth most. */
function runnerUp(node: ChartNode, hand: number, best: number): number {
  const others = node.actions.map((_, i) => i).filter((i) => i !== best);
  const regular = regularActions(node, hand).filter((i) => i !== best);
  const top = (list: readonly number[], rows: readonly (readonly number[])[]) => list.reduce((a, b) => (rows[b][hand] > rows[a][hand] ? b : a));
  return regular.length > 0 ? top(regular, node.freq) : top(others, node.ev);
}

/** For a play that is worth less by the chart, but not by more than the chart can be wrong. */
function tooClose({ actions, ev }: ChartNode, hand: number, best: number, other: number): string | null {
  const more = ev[best][hand] - ev[other][hand];
  if (more < NOTHING) return null;
  return `${capital(doing(actions[best]))} looks about ${bb(more)} better than ${doing(actions[other])}, but the two are too close to tell apart.`;
}

/** What the better play is worth. Null when the numbers say nothing clear. */
function worth({ actions, freq, ev }: ChartNode, hand: number, best: number, other: number): string | null {
  const [mine, theirs] = [doing(actions[best]), doing(actions[other])];
  const more = ev[best][hand] - ev[other][hand];
  const same = Math.abs(more) < NOTHING ? `${capital(mine)} and ${theirs} are worth about the same` : null;

  if (freq[best][hand] >= IN_MIX && freq[other][hand] >= IN_MIX) {
    if (same) return `${same}, so balanced play does both.`;
    if (Math.abs(more) >= CLOSE) return `Balanced play mixes ${mine} and ${theirs} here.`;
    const [better, worse] = more > 0 ? [best, other] : [other, best];
    // Folding earns nothing, so there the other play can only lose.
    if (actions[better].kind === 'fold') return `${capital(doing(actions[worse]))} loses only about ${bb(more)}, so balanced play does both.`;
    return `${capital(doing(actions[better]))} earns only about ${bb(more)} more than ${doing(actions[worse])}, so balanced play does both.`;
  }
  if (actions[best].kind === 'fold') {
    const value = ev[other][hand];
    if (value >= NOTHING) return null;
    if (value <= -NOTHING) return `${capital(theirs)} would lose about ${bb(value)}.`;
    return `${capital(theirs)} would gain ${value > 0 ? 'almost nothing' : 'nothing'}.`;
  }
  if (same) return `${same}.`;
  return more > 0 ? `${capital(mine)} earns about ${bb(more)} more than ${theirs}.` : null;
}

interface Family {
  /** "offsuit king" */
  readonly name: string;
  /** Strongest hand first. */
  readonly hands: readonly number[];
}

/** The hands a player compares it with: all pairs, or the same high card with every kicker. */
function familyOf(hand: number): Family {
  const { kind, row, col } = classCells[hand];
  const isAlike = (cell: (typeof classCells)[number]) => cell.kind === kind && (kind === 'pair' || (kind === 'suited' ? cell.row === row : cell.col === col));
  return {
    name: kind === 'pair' ? 'pair' : `${kind} ${rankWord(12 - Math.min(row, col))}`,
    hands: classCells.filter(isAlike).map(({ index }) => index),
  };
}

/** Where the line runs between the hands that do it and those that do not. Null when there is no clean line. */
function border(node: ChartNode, hand: number, best: number, instead: number | undefined, rough: number): string | null {
  const { actions, freq, ev, reach } = node;
  const fold = actions.findIndex(({ kind }) => kind === 'fold');
  const isAboutPlaying = fold >= 0 && (instead === undefined || best === fold || instead === fold);
  // Played at least now and then, and not at a loss.
  const isWorthIt = (h: number) => actions.some((_, i) => i !== fold && freq[i][h] >= IN_MIX && ev[i][h] > -rough);
  // In a rough chart a hand can be played most of the time at a loss, or folded although it would win something.
  const isUnclear = (h: number) => {
    const usual = usualAction(node, h);
    return usual === fold ? !isWorthIt(h) && ev.some((row) => row[h] > rough) : ev[usual][h] <= -rough;
  };
  const raisesUsually = (h: number) => actions.reduce((sum, { kind }, i) => (kind === 'raise' || kind === 'bet' ? sum + freq[i][h] : sum), 0) >= 0.5;
  const does = isAboutPlaying ? isWorthIt : raisesUsually;

  const { name, hands } = familyOf(hand);
  const here = hands.filter((h) => reach[h] >= SELDOM);
  const doers = here.filter(does).length;
  // The strongest ones must be the ones that do it, or "the weakest" would not be true.
  if (here.length < 3 || !here.slice(0, doers).every(does) || (isAboutPlaying && here.some(isUnclear))) return null;

  if (doers > 0 && doers < here.length) {
    const last = here[doers - 1];
    const which = doers > 1 ? 'weakest' : 'only';
    const what = isAboutPlaying ? 'worth playing here' : 'that usually raises here';
    return `${last === hand ? 'It' : classCells[last].name} is the ${which} ${name} ${what}.`;
  }
  // "Every" and "no" would be wrong for hands that have been folded before.
  if (!isAboutPlaying || here.length < hands.length) return null;
  return doers === 0 ? `No ${name} is worth playing here.` : `Every ${name} is worth playing here.`;
}
