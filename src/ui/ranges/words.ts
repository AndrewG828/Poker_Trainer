/** Preflop charts in plain words. */
import type { ChartNode } from '@/brain/types';
import { capital, count, handName } from '@/coach/words';
import { COMBO_CLASS, COMBOS } from '@/poker/cards';
import { formatMix, mixPercents } from '@/poker/percents';
import { SEAT_NAMES } from '@/poker/seatNames';
import type { ActionKind, Position } from '@/poker/types';
import type { Step } from './line';

/** "five-three suited", "pocket kings": what "53s" and "KK" stand for. */
export const handWords = (hand: number): string => handName(COMBOS[COMBO_CLASS.indexOf(hand)]);

/** "2.5", "11", "24.2" */
export const size = (bb: number): string => String(Number(bb.toFixed(1)));

/** "+0.41", "−12.3", "0": what an action is worth compared with folding. */
export function evText(bb: number): string {
  const text = Math.abs(bb).toFixed(Math.abs(bb) < 10 ? 2 : 1);
  if (Number(text) === 0) return '0';
  return `${bb < 0 ? '−' : '+'}${text}`;
}

/**
 * "Cutoff raised to 2.5", "you raised, button re-raised to 7.5", "everyone before you folded".
 * Only the last raise needs its size: it is what there is to pay.
 */
function pastOf(steps: readonly Step[], hero: Position): string {
  if (steps.length === 0) return 'nobody has acted yet';
  const name = (seat: Position) => (seat === hero ? 'you' : SEAT_NAMES[seat].long);
  const lastRaise = steps.findLastIndex(({ kind }) => kind === 'raise');
  const parts: string[] = [];
  const raisers = new Set<Position>();
  let callers: string[] = [];
  const closeCalls = () => {
    if (callers.length === 0) return;
    const verb = raisers.size === 0 ? 'just called' : 'called';
    parts.push(`${callers.length === 1 ? callers[0] : `${count(callers.length)} players`} ${verb}`);
    callers = [];
  };
  steps.forEach(({ seat, kind, toBb, allIn }, i) => {
    if (kind === 'fold') return;
    if (kind === 'call' || kind === 'check') {
      callers.push(name(seat));
      return;
    }
    closeCalls();
    const verb = allIn ? 'went all-in' : raisers.has(seat) ? 'raised again' : raisers.size > 0 ? 're-raised' : 'raised';
    parts.push(`${name(seat)} ${verb}${i === lastRaise && !allIn ? ` to ${size(toBb)}` : ''}`);
    raisers.add(seat);
  });
  closeCalls();
  // What came earlier no longer matters for the decision.
  return parts.slice(-2).join(', ') || 'everyone before you folded';
}

/** No line ends inside "big blind" or after "re-". */
const unbroken = (text: string): string => text.replaceAll(' blind', '\u00a0blind').replaceAll('re-raised', 're-\u2060raised');

/** The situation as one sentence in two halves: what happened, and where the player sits. */
export const situation = (steps: readonly Step[], hero: Position): readonly [string, string] => [unbroken(capital(pastOf(steps, hero))), unbroken(`you are ${SEAT_NAMES[hero].at}`)];

type ChartOption = Pick<ChartNode['actions'][number], 'kind' | 'allIn' | 'toBb'>;

const isAllInRaise = ({ kind, allIn }: ChartOption): boolean => allIn && kind === 'raise';

const HABITS: Readonly<Record<ActionKind, string>> = { fold: 'folds', check: 'checks', call: 'calls', bet: 'raises', raise: 'raises' };
const DOING: Readonly<Record<ActionKind, string>> = { fold: 'folding', check: 'checking', call: 'calling', bet: 'raising', raise: 'raising' };

/** "raising", "going all-in" */
export const doing = (option: ChartOption): string => (isAllInRaise(option) ? 'going all-in' : DOING[option.kind]);

/** "folds it", "calls with it", said about a hand. */
export function habitWithIt(option: ChartOption): string {
  if (isAllInRaise(option)) return 'goes all-in with it';
  return option.kind === 'call' ? 'calls with it' : `${HABITS[option.kind]} it`;
}

/** The whole range in one line: "Raises 27%, folds 73%". Most aggressive first when the actions come like that. */
export function habitsOf(options: readonly ChartOption[], shares: readonly number[]): string {
  const sizes = options.filter((option) => option.kind === 'raise' && !option.allIn).length;
  const [texts, percents] = [formatMix(shares), mixPercents(shares)];
  const parts = options.flatMap((option, i) => {
    if (percents[i] === 0) return [];
    const verb = isAllInRaise(option) ? 'goes all-in' : option.kind === 'raise' && sizes > 1 ? `raises to ${size(option.toBb)}` : HABITS[option.kind];
    return [`${verb} ${texts[i]}`];
  });
  return capital(parts.join(', '));
}
