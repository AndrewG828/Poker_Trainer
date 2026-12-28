/** The choices for a new table, what they cost, and the one that was made last. */
import { buyInOf } from '@/game/table';
import { formatMoney } from '@/poker/format';
import { HERO } from '@/poker/rules';
import { replay } from '@/poker/script';
import type { Cents } from '@/poker/types';
import { stake } from '@/store/session';
import { createSlot, localText } from '@/store/storage';
import type { OpponentMix, SavedSession, TableSetup } from '@/store/types';
import { isFlag, isRecord, oneOf } from '@/store/validate';

export const PLAYERS: readonly number[] = [2, 3, 4, 5, 6, 7, 8];
/** The big blinds on offer, $1 to $200. The small blind is always half of it. */
export const STAKES: readonly Cents[] = [100, 200, 400, 1000, 2000, 5000, 10_000, 20_000];
/** Buy-ins in big blinds. */
export const DEPTHS: readonly number[] = [50, 100, 200];

/** A sensible table for somebody who has never been here. */
export const FIRST_TABLE: TableSetup = { players: 6, bb: 200, depth: 100, opponents: 'adaptive', freshStacks: false };

export interface Mix {
  readonly value: OpponentMix;
  readonly label: string;
  /** Who sits there. */
  readonly text: string;
  /** What that is good for. It is said where the choice is made. */
  readonly goal: string;
}

export const MIXES: readonly Mix[] = [
  { value: 'adaptive', label: 'Adaptive', text: 'Close to perfect play that leans on your habits.', goal: 'Best for finding your leaks.' },
  { value: 'gto', label: 'Balanced', text: 'Close to perfect play that never changes.', goal: 'The hardest test of your own game.' },
  { value: 'mixed', label: 'Mixed', text: 'Strong players next to some with clear habits.', goal: 'Best for learning to read people.' },
  { value: 'friendly', label: 'Friendly', text: 'Most repeat the same mistakes.', goal: 'Best for learning how to win more from them.' },
];

export const mixesFor = (exploit: number): readonly Mix[] =>
  MIXES.map((mix) => (mix.value === 'adaptive' && exploit === 0 ? { ...mix, text: 'Close to perfect play. Your habits are ignored.', goal: 'You can change that in the settings.' } : mix));

/** "$1/$2" */
export const stakesName = (bb: Cents): string => `${formatMoney(bb / 2)}/${formatMoney(bb)}`;

/* ---- what the money allows ---- */

/** With fewer buy-ins than this, an ordinary run of bad luck can take everything. */
export const ENOUGH = 20;

type Comfort = 'fine' | 'risky' | 'too-much';

export const buyInsIn = (money: Cents, cost: Cents): number => Math.floor(money / cost);

export function comfort(money: Cents, cost: Cents): Comfort {
  const count = buyInsIn(money, cost);
  return count === 0 ? 'too-much' : count < ENOUGH ? 'risky' : 'fine';
}

/** The highest stakes that still leave enough buy-ins, or null when even the lowest are a risk. */
export const bestFit = (money: Cents, depth: number): Cents | null => STAKES.findLast((bb) => comfort(money, bb * depth) === 'fine') ?? null;

/** The table that was wished for, or the closest one the money can pay: lower stakes first, then a smaller buy-in. */
export function payable(wish: TableSetup, money: Cents): TableSetup | null {
  const depths = [wish.depth, ...DEPTHS.filter((depth) => depth < wish.depth).reverse()];
  const stakes = STAKES.filter((bb) => bb <= wish.bb).reverse();
  const options = depths.flatMap((depth) => stakes.map((bb) => ({ ...wish, bb, depth })));
  return options.find((setup) => buyInOf(setup) <= money) ?? null;
}

/** Chips in the pot of a hand that is still going on. Whoever gets up now leaves them there. */
export const chipsInPot = (table: SavedSession): Cents => (table.script ? replay(table.script).players[HERO].total : 0);

/** What the player can sit down with after getting up from the open table. */
export const moneyFor = (worth: Cents, table: SavedSession | null): Cents => worth - (table ? chipsInPot(table) : 0);

/** Won or lost at a table so far. */
export const resultAt = (table: SavedSession): Cents => table.totals?.net ?? stake(table) - table.boughtIn;

/* ---- the last choice ---- */

const isMix = oneOf<OpponentMix>({ gto: true, adaptive: true, mixed: true, friendly: true });
const offered = (list: readonly number[], value: unknown, otherwise: number): number => list.find((x) => x === value) ?? otherwise;

/** Keeps every part that is still on offer. */
export function parseSetup(data: unknown): TableSetup | null {
  if (!isRecord(data)) return null;
  return {
    players: offered(PLAYERS, data.players, FIRST_TABLE.players),
    bb: offered(STAKES, data.bb, FIRST_TABLE.bb),
    depth: offered(DEPTHS, data.depth, FIRST_TABLE.depth),
    opponents: isMix(data.opponents) ? data.opponents : FIRST_TABLE.opponents,
    freshStacks: isFlag(data.freshStacks) ? data.freshStacks : FIRST_TABLE.freshStacks,
  };
}

export const lastSetup = createSlot(localText, { key: 'lobby', version: 1, parse: parseSetup });
