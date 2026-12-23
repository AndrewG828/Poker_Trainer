/** The table as it was left. It is stored together with the bankroll, see `wallet.ts`. */
import { wallet } from './bankroll';
import { derive, type Readable } from './createStore';
import type { SavedSession } from './types';

export { stake } from './wallet';

/** The table that can be resumed, or null. Use this one to show it. */
export const savedSession: Readable<SavedSession | null> = derive(wallet.state, ({ table }) => table);

/**
 * Save after opening the table, after every action and, with `script: null` and
 * the new stacks, at the end of every hand: that is when wins and losses count.
 *
 * `startedAt` tells tables apart. Keep it for every save of one table, and give the
 * next table its own: the chips of the one before then go back to the bank.
 *
 * Throws a TypeError when the table could not be resumed, and a RangeError when the
 * bankroll cannot pay for chips that nobody bought.
 */
export const saveSession = (session: SavedSession): void => wallet.save(session);

/**
 * For the page that goes on with the table: from then on its cash-outs are the
 * result of the hand. The table has all the chips it was saved with, so a cash-out
 * or buy-in that led to nothing before is undone. If the page it comes from is still
 * open, the hand counts where it is finished first, and on the other one it changes
 * nothing any more.
 */
export const loadSession = (): SavedSession | null => wallet.load();

/**
 * Closes the table of this page, and with it on every other page that has it open.
 * One that was only seen in `savedSession` stays: it may be played somewhere else, so
 * `loadSession` comes first. Chips that were not cashed out go back to the bank: at
 * once between hands. In the middle of a hand they wait for the `cashOut` that tells
 * the result, and go back unchanged with the next buy-in or visit if it never comes.
 */
export const clearSession = (): void => wallet.close();
