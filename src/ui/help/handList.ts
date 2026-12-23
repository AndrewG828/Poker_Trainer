/** The ten hands, from the best to the worst. */
import { parseCards } from '@/poker/cards';
import type { Card } from '@/poker/types';

interface Ranking {
  readonly name: string;
  readonly text: string;
  readonly cards: readonly Card[];
  /** So many of the cards, from the left, make the hand. The others only decide between two that are alike. */
  readonly counts: number;
  /** How often it is the best that seven cards hold: once in so many. */
  readonly oneIn: string;
}

const ranking = (name: string, text: string, cards: string, counts: number, oneIn: string): Ranking => ({ name, text, cards: parseCards(cards), counts, oneIn });

export const RANKINGS: readonly Ranking[] = [
  ranking('Royal flush', 'Ten to ace in one suit', 'As Ks Qs Js Ts', 5, '30,940'),
  ranking('Straight flush', 'Five in a row in one suit', '9h 8h 7h 6h 5h', 5, '3,591'),
  ranking('Four of a kind', 'All four of one rank', 'Qs Qh Qd Qc 7d', 4, '595'),
  ranking('Full house', 'Three of a kind and a pair', 'Jd Jc Js 8h 8c', 5, '39'),
  ranking('Flush', 'Five of one suit', 'Ad Jd 9d 6d 3d', 5, '33'),
  ranking('Straight', 'Five in a row', 'Tc 9s 8d 7h 6c', 5, '22'),
  ranking('Three of a kind', 'Three of one rank', '7s 7h 7c Kd 4s', 3, '21'),
  ranking('Two pair', 'Two different pairs', 'Kh Kc 5s 5d Jh', 4, '4.3'),
  ranking('Pair', 'Two of one rank', 'Ac Ad Qh 9s 4c', 2, '2.3'),
  ranking('High card', 'Nothing of the above', 'Ah Js 8c 6d 2s', 1, '5.7'),
];
