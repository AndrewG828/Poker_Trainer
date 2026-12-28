/** What changes against the players who are really there, read off the facts for the screens. */
import { realGain, type Comparison } from '@/coach/differences';
import { comparedWithUsual, earnsMore } from '@/coach/goodRead';
import { isClearlyBetter } from '@/coach/grade';
import { asTheyPlay } from '@/coach/reads';
import { readSpot } from '@/coach/spot';
import type { ReviewedDecision } from '@/coach/types';
import type { Cents } from '@/poker/types';
import type { Play, Side } from './plays';

/** A play with what it brings against these players. The numbers in `play` are those of balanced play. */
export interface RealPlay {
  readonly play: Play;
  readonly ev: Cents;
  /** Earns most against them. */
  readonly best: boolean;
}

/** Every play against these players, in the order of `plays`. Null where nobody has worked it out. */
export function realPlays({ facts, reads }: Pick<ReviewedDecision, 'facts' | 'reads'>, plays: readonly Play[]): readonly RealPlay[] | null {
  const real = asTheyPlay(facts);
  if (!reads || !real) return null;
  return plays.map((play) => ({ play, ev: real.options[play.index].ev, best: play.index === reads.best }));
}

/** What earns most against these players beside the play of balanced play, each with what it brings against them. */
export function compareReal(plays: readonly RealPlay[]): readonly Side[] {
  const best = plays.find((p) => p.best);
  const balanced = plays.find(({ play }) => play.best);
  if (!best || !balanced || best === balanced) return [];
  return [
    { word: 'Best', play: best.play, ev: best.ev },
    { word: 'Balanced', play: balanced.play, ev: balanced.ev },
  ];
}

type Judged = Pick<ReviewedDecision, 'facts' | 'verdict'>;

/** Next to the usual play, the one the words compare it with. */
const compared = ({ facts, verdict }: Judged): Comparison => comparedWithUsual(readSpot(facts, verdict, 'standard'));

/** What balanced play calls an error, and what earns more against these players. */
export const isGoodRead = (decision: Judged): boolean => decision.verdict.read === true && earnsMore(compared(decision));

/** What a good read has earned more than the usual play. 0 where it is only just as good. */
function earned(decision: ReviewedDecision): Cents {
  const c = compared(decision);
  return isClearlyBetter(c.real, c.real.options[c.play], c.real.options[c.other]) ? realGain(c) : 0;
}

/**
 * What reading these players is worth here: more than what the hero did or, where
 * the hero has read them well, more than what balanced play would have done. Null
 * where it changes nothing, 0 where the difference is too small for a number.
 */
export function gainOf(decision: ReviewedDecision): Cents | null {
  const { facts, verdict, reads } = decision;
  if (!reads) return null;
  if (reads.gainBb > 0) return reads.gainBb * facts.bb;
  return verdict.read ? earned(decision) : null;
}

/** From where to where the bars reach. */
interface Scale {
  readonly from: Cents;
  readonly to: Cents;
}

/** A scale on which the plays that matter can be told apart, whatever a hopeless one would cost. */
export function scaleOf(plays: readonly RealPlay[]): Scale {
  const values = ({ play, ev }: RealPlay): readonly Cents[] => [play.ev, ev];
  const matters = ({ play, best }: RealPlay): boolean => best || play.best || play.mine;
  const runnerUp = plays.filter((p) => !matters(p)).sort((a, b) => b.ev - a.ev).slice(0, 1);
  const main = [0, ...[...plays.filter(matters), ...runnerUp].flatMap(values)];
  const all = [0, ...plays.flatMap(values)];
  const [low, high] = [Math.min(...main), Math.max(...main)];
  const [lowest, highest] = [Math.min(...all), Math.max(...all)];
  // The others may double it. What would need more than that is cut.
  const span = high - low;
  return {
    from: low - lowest > span ? low - 0.2 * span : lowest,
    to: highest - high > span ? high + 0.2 * span : highest,
  };
}
