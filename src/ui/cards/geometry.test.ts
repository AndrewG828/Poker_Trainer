import { describe, expect, it } from 'vitest';
import { newDeck, parseCard } from '@/poker/cards';
import { faceGeometry, rankLabel, spokenCard, suitKey } from './geometry';

describe('names', () => {
  it('match the cards of the poker core', () => {
    expect(spokenCard(parseCard('As'))).toBe('Ace of spades');
    expect(spokenCard(parseCard('Th'))).toBe('Ten of hearts');
    expect(spokenCard(parseCard('2c'))).toBe('Two of clubs');
    expect([rankLabel(parseCard('Td')), suitKey(parseCard('Td'))]).toEqual(['10', 'd']);
    expect(new Set(newDeck().map(spokenCard)).size).toBe(52);
  });
});

describe('faceGeometry', () => {
  it.each([30, 45, 46, 64, 100])('keeps rank and suits apart and on the card at %ipx', (width) => {
    for (const card of newDeck()) {
      const { indexX, rankBaseline, rankSize, smallSuit, largeSuit } = faceGeometry(card, width);
      // Every suit is drawn inside the circle that touches its box, so circles that stay apart are enough.
      const apart = Math.hypot(largeSuit.x - indexX, largeSuit.y - smallSuit.y) - (largeSuit.size + smallSuit.size) / 2;
      expect((apart * width) / 100).toBeGreaterThan(1); // px
      expect(indexX - smallSuit.size / 2).toBeGreaterThan(5);
      expect(largeSuit.x + largeSuit.size / 2).toBeLessThan(95);
      expect(largeSuit.y + largeSuit.size / 2).toBeLessThan(135);
      expect(rankBaseline - rankSize * 0.72).toBeGreaterThan(8);
      expect(smallSuit.y - smallSuit.size / 2).toBeGreaterThan(rankBaseline);
    }
  });
});
