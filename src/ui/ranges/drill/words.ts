/** What the drill says. */
import { amount } from '@/coach/words';
import type { Answer } from './drill';
import type { Focus } from './log';

export const FOCUS_WORDS: Readonly<Record<Focus, { readonly name: string; readonly short: string }>> = {
  all: { name: 'All situations', short: 'All' },
  first: { name: 'First in', short: 'First in' },
  raise: { name: 'Against a raise', short: 'Vs raise' },
  blinds: { name: 'In the blinds', short: 'Blinds' },
  reraise: { name: 'Against a re-raise', short: 'Vs re-raise' },
};

/**
 * "Right", "Fine, part of the mix", "Wrong, costs about 0.8 bb". `again`: it had gone
 * wrong before.
 */
export function verdictText({ mark, cost, best, choice }: Answer, again: boolean): string {
  if (mark === 'wrong') return `Wrong, costs about ${amount(cost * 100, 100)}`;
  if (again) return `${mark === 'right' ? 'Right' : 'Fine'} this time`;
  if (mark === 'right') return 'Right';
  return choice === best ? 'Fine, part of the mix' : 'Fine, costs next to nothing';
}
