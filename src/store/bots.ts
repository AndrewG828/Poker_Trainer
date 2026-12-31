/** The people at the table. */
import type { BotStyle } from '@/brain/types';
import { shuffle, type Rng } from '@/poker/cards';
import type { Bot, TableSetup } from './types';

export const STYLES: Readonly<Record<BotStyle, { readonly label: string; readonly description: string }>> = {
  gto: { label: 'Balanced', description: 'Close to perfect play that never changes, whatever you do.' },
  adaptive: { label: 'Adaptive', description: 'Close to perfect play that leans on the habits you show.' },
  tag: { label: 'Tight-aggressive', description: 'Plays few hands and bets them hard. Give the big bets credit.' },
  lag: { label: 'Loose-aggressive', description: 'Plays many hands and keeps up the pressure. Call a little wider.' },
  nit: { label: 'Nit', description: 'Waits for very strong hands. Steal often and fold to raises.' },
  station: { label: 'Calling station', description: 'Calls far too much and rarely raises. Never bluff, bet good hands bigger.' },
  maniac: { label: 'Maniac', description: 'Bets and raises with almost anything. Wait for a decent hand, then call.' },
};

const bot = (name: string, style: BotStyle, light: string, dark: string, blurb: string): Bot => ({
  id: name.toLowerCase(),
  name,
  style,
  colors: [light, dark],
  blurb,
});

/**
 * Seven balanced and seven adaptive players fill a whole table, and there are two
 * of every other style. All light colours are equally bright, so white initials
 * read well on each of them, and none is close to the gold of "your turn".
 */
export const ROSTER: readonly Bot[] = [
  bot('Anouk', 'gto', '#C26293', '#593571', 'Looks the same with aces and with air.'),
  bot('Bruno', 'station', '#AC7A64', '#643A3A', 'Hates folding. Bet your good hands bigger.'),
  bot('Carmen', 'gto', '#CC6262', '#6F2C50', 'Rolls dice in secret, so there is nothing to read.'),
  bot('Dmitri', 'adaptive', '#5986D9', '#433D7D', 'Has a good memory, mostly for your mistakes.'),
  bot('Elif', 'gto', '#059792', '#004E6F', 'Counts every pot for fun and is never off by a chip.'),
  bot('Felix', 'lag', '#C46E29', '#762C29', 'Likes every hand and likes raising them even more.'),
  bot('Gus', 'nit', '#678BB1', '#364868', 'Waits for aces. Steal the pots in between.'),
  bot('Hana', 'adaptive', '#AC7682', '#5C3B55', 'Finds your favourite mistake and moves in.'),
  bot('Iris', 'tag', '#8E75D0', '#38407F', 'Plays few hands and plays them hard.'),
  bot('Jules', 'maniac', '#B069B4', '#483B7C', 'Raises first and looks later. Get a hand, then call.'),
  bot('Kofi', 'gto', '#0F9B66', '#045353', 'Never angry, never bored, never in a hurry.'),
  bot('Linh', 'gto', '#0394C7', '#274580', 'Loses a pot, changes nothing, sleeps well.'),
  bot('Mateo', 'adaptive', '#699433', '#03553C', 'Smiles, nods and takes notes.'),
  bot('Noor', 'gto', '#797CD7', '#593571', 'Does not care whether you call. That is the hard part.'),
  bot('Otis', 'station', '#51939F', '#274C65', 'Has to see it to believe it. Save your bluffs.'),
  bot('Priya', 'adaptive', '#B866A8', '#742B40', 'Notices habits you did not know you had.'),
  bot('Rafa', 'adaptive', '#CB664D', '#742B40', 'Learns fast and forgives slowly.'),
  bot('Stella', 'lag', '#0B94AD', '#005350', 'Always in the pot, usually in the lead. Call a little wider.'),
  bot('Tess', 'tag', '#6D936E', '#404D28', 'Patient before the flop, impatient after it.'),
  bot('Ulla', 'nit', '#957CA8', '#5A3C57', 'Raises about twice an evening. Believe it.'),
  bot('Viktor', 'gto', '#7586B3', '#274C65', 'Bluffs exactly as often as the maths allows.'),
  bot('Wanda', 'maniac', '#CB6172', '#752F15', 'Bluffs the way others breathe. Call, do not raise.'),
  bot('Yuki', 'adaptive', '#00997F', '#095727', 'Tells good jokes while counting how often you fold.'),
  bot('Zeno', 'adaptive', '#8A8C59', '#365030', 'Gets halfway inside your head, then halfway again.'),
];

const HABITS: readonly BotStyle[] = ['tag', 'lag', 'nit', 'station', 'maniac'];
const SOFT: readonly BotStyle[] = ['station', 'nit', 'maniac'];

const shuffled = <T>(list: readonly T[], rng: Rng): readonly T[] => shuffle([...list.keys()], rng).map((i) => list[i]);
const times = (count: number, style: BotStyle): readonly BotStyle[] => Array.from({ length: count }, () => style);

function stylesFor({ players, opponents }: Pick<TableSetup, 'players' | 'opponents'>, rng: Rng): readonly BotStyle[] {
  const count = players - 1;
  if (opponents === 'gto' || opponents === 'adaptive') return times(count, opponents);
  if (opponents === 'mixed') {
    // Half of them. With an odd number the extra seat goes either way.
    const adaptive = Math.floor(count / 2 + rng.unit());
    return [...times(adaptive, 'adaptive'), ...shuffled(HABITS, rng).slice(0, count - adaptive)];
  }
  const solid = count < 3 ? 0 : count < 5 ? 1 : 1 + rng.below(2);
  const soft = shuffled(SOFT, rng);
  return [...times(solid, 'tag'), ...Array.from({ length: count - solid }, (_, i) => soft[i % soft.length])];
}

/** One bot for every seat but the player's, in seat order, chosen from those who are `free`. The same seed gives the same table. */
export function pickBots(setup: Pick<TableSetup, 'players' | 'opponents'>, rng: Rng, free = ROSTER): readonly Bot[] {
  const waiting = [...shuffled(free, rng)];
  const chosen = stylesFor(setup, rng).flatMap((style) =>
    waiting.splice(
      Math.max(
        0,
        waiting.findIndex((someone) => someone.style === style),
      ),
      1,
    ),
  );
  return shuffled(chosen, rng);
}
