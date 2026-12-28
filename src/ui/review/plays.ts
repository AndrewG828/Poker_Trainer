/** The options of a decision as the review shows them: name, colour, how often, what they are worth. */
import type { DecisionFacts, OptionFacts } from '@/brain/types';
import { addedBy, inFront, optionClass, withSoundCalls } from '@/coach/facts';
import { balancedTolerance, IN_MIX } from '@/coach/grade';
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
  /** How much less it is worth than the best play. 'same' when the two are as good as each other. */
  readonly behind: Cents | 'same';
  /** Chance that everybody folds. Null where that is no question. */
  readonly folds: number | null;
  /** What the player did. */
  readonly mine: boolean;
  readonly best: boolean;
}

/** From aggressive to passive: the order in which every chart draws actions from left to right. */
const RANK = { aggressive: 0, passive: 1, fold: 2 } as const;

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

/** Big blinds. Further behind, only what balanced play does now and then is as good as the best play. */
const CLOSE = 0.2;

interface Judged {
  readonly facts: DecisionFacts;
  readonly verdict: Pick<Verdict, 'best'>;
}

/** All options, the most aggressive first. */
export function playsOf({ facts: raw, verdict }: Judged, units: AmountUnits): readonly Play[] {
  const facts = withSoundCalls(raw); // as in the coach's texts
  const best: OptionFacts | undefined = facts.options[verdict.best];
  const colors = colorsOf(facts);
  const seen = new Set<string>();

  const behindBest = (o: OptionFacts): Cents | 'same' => {
    if (!best || o === best) return 'same';
    const gap = best.ev - o.ev;
    const isLevel = Math.abs(gap) <= balancedTolerance(facts, o, best) * facts.bb;
    return isLevel && (o.freq >= IN_MIX || gap <= CLOSE * facts.bb) ? 'same' : gap;
  };
  const uniqueLabel = (o: OptionFacts): string => {
    let label = labelOf(facts, o, units);
    // Two sizes can round to the same number. The invisible space keeps them two lines for React.
    while (seen.has(label)) label += '\u200b';
    seen.add(label);
    return label;
  };

  return facts.options
    .map((o, index): Play & { readonly rank: number; readonly to: Cents } => {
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
        rank: RANK[optionClass(o)],
        to: o.action.to,
      };
    })
    .sort((a, b) => a.rank - b.rank || b.to - a.to);
}

/** The most valuable first. The best play leads even where one that balanced play never makes looks as good on paper. */
export const byWorth = (plays: readonly Play[]): readonly Play[] =>
  [...plays].sort((a, b) => Number(b.best) - Number(a.best) || b.ev - a.ev);

/** A play with what it is worth, under the word for its part in a comparison. */
export interface Side {
  readonly word: 'You' | 'Best' | 'As good' | 'Next' | 'Balanced';
  readonly play: Play;
  readonly ev: Cents;
}

/** The two plays worth comparing: the player's own and the best one, or the best two where the player had one of them. */
export function compare(plays: readonly Play[]): readonly Side[] {
  const ranked = byWorth(plays);
  const mine = plays.find((p) => p.mine);
  const first = mine ?? ranked[0];
  const second = ranked.find((p) => p !== first);
  if (!first) return [];
  const sides: Side[] = [{ word: mine ? 'You' : 'Best', play: first, ev: first.ev }];
  if (second) {
    const isEven = first.behind === 'same' && second.behind === 'same';
    sides.push({ word: isEven ? 'As good' : second.best ? 'Best' : 'Next', play: second, ev: second.ev });
  }
  return sides;
}
