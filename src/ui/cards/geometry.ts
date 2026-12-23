/* geometry.ts : names, and proportions of a card face on a 100 × 140 grid. */
import { rankOf, suitOf } from '@/poker/cards';
import type { Card } from '@/poker/types';

export type SuitKey = 'c' | 'd' | 'h' | 's';

const SUIT_KEYS = ['c', 'd', 'h', 's'] as const;
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
const RANK_LABELS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
const RANK_NAMES = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'] as const;

export const suitKey = (card: Card): SuitKey => SUIT_KEYS[suitOf(card)];
export const rankLabel = (card: Card): string => RANK_LABELS[rankOf(card)];
/** "Ace of spades", for screen readers. */
export const spokenCard = (card: Card): string => `${RANK_NAMES[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`;

/** Below this width a card is a solid tile: a white face would be a bright speck with an unreadable index. */
export const TILE_BELOW = 30;
/** Below this width the large suit shrinks to keep clear of the small one. */
const COMPACT_BELOW = 46;

export interface FaceGeometry {
  /** Middle of the rank and of the small suit under it. */
  readonly indexX: number;
  readonly rankBaseline: number;
  readonly rankSize: number;
  readonly smallSuit: { readonly y: number; readonly size: number };
  readonly largeSuit: { readonly x: number; readonly y: number; readonly size: number };
}

/** Everything is centred: x and y are middles, sizes are the side of the suit's 100 × 100 box. */
export function faceGeometry(card: Card, width: number): FaceGeometry {
  const large = width < COMPACT_BELOW ? 46 : 50;
  const ten = rankLabel(card).length > 1; // two digits: a little smaller and further in, for the same air on the left
  return {
    indexX: ten ? 33 : 28,
    rankBaseline: ten ? 51.5 : 53,
    rankSize: ten ? 52 : 56,
    smallSuit: { y: 76, size: 34 },
    largeSuit: { x: 100 - 7 - large / 2, y: 140 - 8 - large / 2, size: large },
  };
}
