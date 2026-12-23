import { parseCards } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import { CardRow } from '@/ui/cards';
import { Section } from '@/ui/kit';

const STEPS = [
  { name: 'Yours', cards: parseCards('Ah Kh') },
  { name: 'Flop', cards: parseCards('Ks 8h 3d') },
  { name: 'Turn', cards: parseCards('7c') },
  { name: 'River', cards: parseCards('2h') },
];

const RULES: readonly { readonly title: string; readonly text: string }[] = [
  { title: 'Play about one hand in four', text: 'That is right for a table of six. Pairs, two big cards and suited aces come first. With fewer players you can play more.' },
  { title: 'Raise or fold', text: 'If you are the first one in, raise to two and a half big blinds. If a hand is not worth that, let it go.' },
  { title: 'Sit last, play more', text: 'Whoever acts last sees what the others do first. The button is where you play the most hands, the first seats the fewest.' },
  { title: 'Bet your good hands', text: 'Worse hands call more often than you think. With nothing and no draw, check more often than you bet.' },
  { title: 'Look at the price', text: 'The bigger the bet, the more often a call has to win.' },
];

/** Bets in pots. */
const BETS = [
  { name: '⅓ pot', size: 1 / 3 },
  { name: '½ pot', size: 1 / 2 },
  { name: 'Pot', size: 1 },
  { name: '2× pot', size: 2 },
];

/** How often a call has to win: its share of the pot that it makes. */
const priceOf = (size: number): number => size / (1 + 2 * size);

/** Enough for the first session. */
export function Basics() {
  return (
    <>
      <Section title="One hand" padded>
        <div className="h-steps">
          {STEPS.map(({ name, cards }) => (
            <figure key={name}>
              <CardRow cards={cards} width={30} gap={2} />
              <figcaption>{name}</figcaption>
            </figure>
          ))}
        </div>
        <p className="h-text">
          You get two cards. Then three come onto the table, then one, then the last one, with a round of betting each time. The best five of the seven win, or whoever is left when all others have folded.
        </p>
      </Section>
      <Section title="Rules of thumb for the first session" padded>
        <ol className="h-rules">
          {RULES.map(({ title, text }) => (
            <li key={title}>
              <strong>{title}</strong>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <dl className="h-prices">
          {BETS.map(({ name, size }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd className="num">{formatPercent(priceOf(size))}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  );
}
