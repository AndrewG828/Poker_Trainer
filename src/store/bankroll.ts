/** The player's play money. How it stays correct through crashes is explained in `wallet.ts`. */
import type { Cents } from '@/poker/types';
import { derive, shallowEqual, type Readable } from './createStore';
import { localText } from './storage';
import type { BalancePoint, Bankroll } from './types';
import { createWallet, RELOAD_BELOW, START, worth } from './wallet';

export { RELOAD_BELOW, START };
export { todayChange } from './worth';

export const wallet = createWallet(localText);

export const bankroll: Readable<Bankroll> = derive(
  wallet.state,
  ({ balance, reloads, reloaded }) => ({ balance, reloads, reloaded }),
  shallowEqual,
);

/** The graph, oldest first. The last point is always what the player is worth right now, free top-ups taken out. */
export const worthSeries: Readable<readonly BalancePoint[]> = wallet.points;

/** Everything the player has, chips on the table and free top-ups included. */
export const totalWorth: Readable<Cents> = derive(wallet.state, worth);

/**
 * Takes money out of the bank for the table. False when there is not enough.
 * Call it first, then `saveSession` with the chips in the hero's stack. At an open
 * table it is a rebuy, so leave one table before you buy in for the next. If the
 * table does not open after all, `cashOut` gives the chips back.
 */
export const buyIn = (amount: Cents): boolean => wallet.buyIn(amount);

/**
 * Brings chips back from the table. Between hands it is false, and nothing happens,
 * when there are not that many chips: more than the last saved stack, a table that
 * was already cashed out, or none at all. In the middle of a hand that is played on
 * this page the first amount is believed, because only the table knows what the hand
 * has made of the stack. Follow it with `clearSession`, or with `saveSession` when
 * only a part was taken off.
 */
export const cashOut = (amount: Cents): boolean => wallet.cashOut(amount);

/** Free top-up back to $10,000. False as long as the player still has $2,500 or more. */
export const reload = (): boolean => wallet.reload();

export const canReload = (): boolean => totalWorth.get() < RELOAD_BELOW;
