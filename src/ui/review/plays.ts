/** The options of a decision as the review shows them: name, colour, how often, what they are worth. */
import type { DecisionFacts, OptionFacts } from '@/brain/types';
import { addedBy, byAggression, highestEv, inFront, ofClass, optionClass, played, withSoundCalls } from '@/coach/facts';
import { isAsGood } from '@/coach/grade';
import type { Verdict } from '@/coach/types';
import { formatAmount } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import type { Cents } from '@/poker/types';
import { ACTION_COLORS, actionColor } from '@/ui/charts';

export interface Play {
  /** Place in `facts.options` and in `facts.strategyGrid`. */
  readonly index: number;
  /** "Bet 23.7", "Call 9.1", "Check". No two plays of a decision share it. */
  readonly label: string;
  /** The same where room is short: "Raise 23.7", and "All-in", whose amount everybody knows. */
  readonly short: string;
  /** "#RRGGBB" */
  readonly color: string;
  /** Folds are drawn muted in range grids. */
  readonly quiet: boolean;
  /** How often balanced play does it with this hand, 0..1. */
  readonly share: number;
  /** The same over the whole range. */
  readonly rangeShare: number;
  readonly ev: Cents;
  readonly behind: Cents | 'same';
  /** Chance that everybody folds. Null where that is no question. */
  readonly folds: number | null;
  /** What the player did. */
  readonly mine: boolean;
  /** The one that leads, see `leadOf`. */
  readonly best: boolean;
}

function labelOf(facts: DecisionFacts, option: OptionFacts, units: AmountUnits): string {
  const { action: { kind, to }, allIn } = option;
  if (kind === 'fold') return 'Fold';
  if (kind === 'check') return 'Check';
  // As on the button: with chips that may come back.
  if (kind === 'call') return `Call ${formatAmount(addedBy(facts, option), units)}`;
  const amount = formatAmount(to, units);
  if (allIn) return `All-in ${amount}`;
  return kind === 'bet' ? `Bet ${amount}` : `Raise to ${amount}`;
}

/** A bet or raise as a share of the pot after calling, as on the buttons of the table. */
const sizeOf = (facts: DecisionFacts, { action }: OptionFacts): number =>
  (action.to - inFront(facts) - facts.toCall) / Math.max(1, facts.pot + facts.toCall);

/** Raises before the flop are told apart by order, because their pot shares say little: the same rule as in the charts. */
const PREFLOP_COLORS = [ACTION_COLORS.betM, ACTION_COLORS.betL, ACTION_COLORS.betS];

/** The colour a larger bet gets where a smaller one of the same class of sizes has the plain colour. */
function deeper(color: string): string {
  const channel = (at: number): string => Math.round(parseInt(color.slice(at, at + 2), 16) * 0.74).toString(16).padStart(2, '0');
  return `#${channel(1)}${channel(3)}${channel(5)}`.toUpperCase();
}

/** The colour of every option. No two sizes share one. */
function colorsOf(facts: DecisionFacts): readonly string[] {
  const raises = facts.options.filter((o) => optionClass(o) === 'aggressive' && !o.allIn).sort((a, b) => a.action.to - b.action.to);
  const plain = (o: OptionFacts): string => {
    const place = raises.indexOf(o);
    if (facts.street === 0 && place >= 0) return PREFLOP_COLORS[place % PREFLOP_COLORS.length];
    return actionColor({ kind: o.action.kind, allIn: o.allIn, potShare: sizeOf(facts, o) });
  };
  return facts.options.map((o) => {
    const color = plain(o);
    const smaller = raises.slice(0, Math.max(0, raises.indexOf(o)));
    return smaller.filter((other) => plain(other) === color).reduce(deeper, color);
  });
}

export interface Judged {
  readonly facts: DecisionFacts;
  readonly verdict: Pick<Verdict, 'best'> & Partial<Pick<Verdict, 'grade' | 'sizeOnly'>>;
}

/**
 * The play that the moves and the table start with, so that they say the same as the
 * words above them: what the player did where the coach calls that the best, the right
 * size where only the size was wrong, and otherwise what balanced play recommends.
 */
export function leadOf({ facts: raw, verdict: { best, grade, sizeOnly } }: Judged): number {
  const facts = withSoundCalls(raw);
  const { options, chosen } = facts;
  if (!(chosen in options)) return best;
  if (grade === 'best') return chosen;
  const size = sizeOnly ? highestEv(played(ofClass(options, optionClass(options[chosen])))) : undefined;
  return size && isAsGood(facts, size, options[best]) ? options.indexOf(size) : best;
}

/** All options, the most aggressive first. */
export function playsOf(judged: Judged, units: AmountUnits): readonly Play[] {
  const facts = withSoundCalls(judged.facts); // as in the coach's texts
  const best: OptionFacts | undefined = facts.options[leadOf(judged)];
  const colors = colorsOf(facts);
  const seen = new Set<string>();

  const behindBest = (o: OptionFacts): Cents | 'same' => (!best || isAsGood(facts, o, best) ? 'same' : best.ev - o.ev);
  const uniqueLabel = (o: OptionFacts): string => {
    let label = labelOf(facts, o, units);
    // Two sizes can round to the same number. The invisible space keeps them two lines for React.
    while (seen.has(label)) label += '\u200b';
    seen.add(label);
    return label;
  };

  return facts.options
    .map((o, index): Play => {
      const label = uniqueLabel(o);
      return {
        index,
        label,
        short: o.allIn && optionClass(o) === 'aggressive' ? 'All-in' : label.replace('Raise to', 'Raise'),
        color: colors[index],
        quiet: o.action.kind === 'fold',
        share: o.freq,
        rangeShare: o.rangeFreq,
        ev: o.ev,
        behind: behindBest(o),
        folds: o.response?.fold ?? null,
        mine: index === facts.chosen,
        best: o === best,
      };
    })
    .sort((a, b) => byAggression(facts.options[a.index], facts.options[b.index]));
}

/** The most valuable first. The best play leads even where another looks as good on paper. */
export const byWorth = (plays: readonly Play[]): readonly Play[] =>
  [...plays].sort((a, b) => Number(b.best) - Number(a.best) || b.ev - a.ev);
