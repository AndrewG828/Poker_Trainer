import type { BotStyle } from '@/brain/types';
import { ROSTER, STYLES } from '@/store/bots';
import { Avatar, Row, Section } from '@/ui/kit';

const ANSWERS = [
  { you: 'fold too often', they: 'bluff more' },
  { you: 'call too often', they: 'bluff less, and bet good hands more' },
  { you: 'bet too often', they: 'let you bet, and call more' },
];

const WHO = (Object.keys(STYLES) as BotStyle[]).map((style) => ({ style, ...STYLES[style], face: ROSTER.find((bot) => bot.style === style) }));

/** How the opponents think, and what they cannot do. */
export function BotsHelp() {
  return (
    <>
      <Section title="They start from balanced play" padded>
        <p className="h-text">
          The bots know how often to fold, call or raise so that nobody can take advantage of them. From the flop on they work it out again for the cards and bets in front of them, right on your device.
        </p>
      </Section>
      <Section title="They notice you" padded footer="How strongly they use it is up to you, in Settings. Balanced bots never do.">
        <dl className="h-answers">
          <div>
            <dt>If you</dt>
            <dd>adaptive bots</dd>
          </div>
          {ANSWERS.map(({ you, they }) => (
            <div key={you}>
              <dt>{you}</dt>
              <dd>{they}</dd>
            </div>
          ))}
        </dl>
        <p className="h-text">They compare what you do with what balanced play would do in the same spot. One odd hand changes nothing. A habit does.</p>
      </Section>
      <Section title="They play fair" padded>
        <p className="h-text">They never see your cards, nor the ones to come. And how long they think says nothing about what they hold.</p>
      </Section>
      <Section title="Who you can meet">
        {WHO.map(({ style, label, description, face }) => (
          <Row key={style} leading={face && <Avatar name={face.name} colors={face.colors} size={34} />} title={label} subtitle={description} />
        ))}
      </Section>
    </>
  );
}
