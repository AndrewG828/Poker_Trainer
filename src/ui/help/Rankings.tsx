import { PlayingCard } from '@/ui/cards';
import { Section } from '@/ui/kit';
import { RANKINGS } from './handList';

/** From the best hand to the worst, with the cards that count in full light. */
export function Rankings() {
  return (
    <Section title="From best to worst" footer="“1 in 39” is how often seven cards hold it. Between two equal hands the higher cards win, down to the fifth. If all five are the same, the pot is split.">
      <ol className="h-rankings">
        {RANKINGS.map(({ name, text, cards, counts, oneIn }) => (
          <li key={name}>
            <div className="h-ranking-text">
              <strong>{name}</strong>
              <span>{text}</span>
              <span className="num">1 in {oneIn}</span>
            </div>
            <div className="h-ranking-cards" aria-hidden="true">
              {cards.map((card, i) => (
                <PlayingCard key={card} card={card} width={32} dimmed={i >= counts} decorative />
              ))}
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
