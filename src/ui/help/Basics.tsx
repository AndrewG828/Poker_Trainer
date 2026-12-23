import { parseCards } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import { SEAT_NAMES } from '@/poker/seatNames';
import type { Position } from '@/poker/types';
import { CardRow } from '@/ui/cards';
import { Section } from '@/ui/kit';

const STEPS = [
  { name: 'Yours', cards: parseCards('Ah Kh') },
  { name: 'Flop', cards: parseCards('Ks 8h 3d') },
  { name: 'Turn', cards: parseCards('7c') },
  { name: 'River', cards: parseCards('2h') },
];

/** `look`: in the colours of the buttons at the table. */
const ACTIONS = [
  { look: 'fold', name: 'Fold', text: 'Give up the hand. What you have paid so far stays in the pot.' },
  { look: 'call', name: 'Check', text: 'Pay nothing and stay in. Only as long as nobody has bet.' },
  { look: 'call', name: 'Call', text: 'Pay as much as the last bet, and stay in.' },
  { look: 'raise', name: 'Bet, raise', text: 'Make it more expensive. The others have to pay that or fold.' },
];

const SEATS = Object.keys(SEAT_NAMES) as Position[];

const RULES: readonly { readonly title: string; readonly text: string }[] = [
  { title: 'Play about one hand in four', text: 'That is right for a table of six. Pairs, two big cards and suited aces come first. With fewer players you can play more.' },
  { title: 'Raise or fold', text: 'If you are the first one in, raise to two and a half big blinds. If a hand is not worth that, let it go.' },
  { title: 'Sit last, play more', text: 'Whoever acts last sees what the others do first. If everybody folds to you on the button, raise twice as many hands as in the first seat.' },
  { title: 'Bet your good hands', text: 'Worse hands call more often than you think. With nothing and no draw, check more often than you bet.' },
  { title: 'Look at the price', text: 'The bigger the bet, the more often a call has to win:' },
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

/** Enough for the first session, in the order in which it is needed at the table. */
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
          You get two cards that only you see. Then three come onto the table for everybody, then one, then the last one, with a round of betting before the first and after each. The best five of the seven win the pot, or whoever is left when all others have folded.
        </p>
      </Section>
      <Section title="When it is your turn" padded>
        <dl className="h-acts">
          {ACTIONS.map(({ look, name, text }) => (
            <div key={name}>
              <dt data-look={look}>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Blinds and bb" padded>
        <p className="h-text">
          Before the cards come, two players have to pay: the small blind and the big blind. So there is always something to win. The white D marks the button. It moves on by one seat after every hand, and the blinds with it.
        </p>
        <p className="h-text">
          Everything is counted in big blinds, bb for short. At $1/$2 a bet of 3 bb is $6. If you would rather see dollars, choose them in Settings, under Amounts.
        </p>
      </Section>
      <Section title="The seats" padded>
        <ol className="h-seats">
          {SEATS.map((seat) => (
            <li key={seat}>
              <b>{SEAT_NAMES[seat].short}</b>
              {seat === '+1' ? 'The seat after it' : SEAT_NAMES[seat].title}
            </li>
          ))}
        </ol>
        <p className="h-text">
          In this order they act before the flop. After it the blinds come first, and the button last. With fewer players the first seats are left out.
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
