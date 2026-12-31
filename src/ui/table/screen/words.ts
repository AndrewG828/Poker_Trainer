/** The sentences of the table: the quiet line in the dock, and what a screen reader hears from it. */
import type { Company, SessionState } from '@/game/types';
import { formatAmountWithUnit, formatBb, formatPercent, type AmountUnits } from '@/poker/format';
import { HERO } from '@/poker/rules';
import type { Cents, HandCategory, HandValue, TableView } from '@/poker/types';
import { interruption, meIn } from '@/ui/friends/words';
import type { WatchDock } from './dockModel';
import { onwardIn } from './onward';

/** How an amount is put: "11 bb" in the dock, "11 big blinds" for the ear. */
type Say = (amount: Cents) => string;

export const written =
  (units: AmountUnits): Say =>
  (amount) =>
    formatAmountWithUnit(amount, units);

export const spoken =
  (units: AmountUnits): Say =>
  (amount) => {
    if (units.units === 'money') return formatAmountWithUnit(amount, units);
    const count = formatBb(amount, units.bb);
    return `${count} big blind${count === '1' ? '' : 's'}`;
  };

const listed = (items: readonly string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** Nobody says "a two pair". */
const WITHOUT_ARTICLE: readonly HandCategory[] = ['high-card', 'two-pair', 'trips', 'quads'];

/** "a flush", "two pair", "ace high" */
function handWords({ category, short, long }: HandValue): string {
  const words = lower(category === 'high-card' ? long : short);
  return WITHOUT_ARTICLE.includes(category) ? words : `a ${words}`;
}

/** "You win 36.5 bb with two pair", "Viktor wins 24 bb", "You and Viktor split 24 bb". Null before the first pot is paid. */
export function resultLine({ seats, winners }: TableView, say: Say): string | null {
  if (winners.length === 0) return null;
  const [first] = winners;
  const nameOf = (seat: number): string => (seat === HERO ? 'you' : seats[seat].name);
  if (winners.length > 1 && winners.every((seat) => Math.abs(seats[seat].won - seats[first].won) < winners.length)) {
    const total = winners.reduce((sum, seat) => sum + seats[seat].won, 0);
    return `${capital(listed(winners.map(nameOf)))} split ${say(total)}`;
  }
  // A hand has a name only when it was shown. The player's own is always visible, so ask whether there was a showdown.
  const wasShown = seats.some(({ seat, hole }) => seat !== HERO && hole !== null);
  const parts = winners.map((seat) => {
    const { won, value } = seats[seat];
    const hand = winners.length === 1 && wasShown && value ? ` with ${handWords(value)}` : '';
    return `${nameOf(seat)} ${seat === HERO ? 'win' : 'wins'} ${say(won)}${hand}`;
  });
  return capital(parts.join(', '));
}

const NEXT_CARDS = ['Flop', 'Turn', 'River', 'Showdown'] as const;

const PLAYED = { fold: 'folded', check: 'checked' } as const;

function playedFor(company: Company | null): 'folded' | 'checked' | null {
  const isBack = company !== null && meIn(company)?.place !== 'away';
  return isBack && company.playedFor ? PLAYED[company.playedFor] : null;
}

/** What is going on while the player has nothing to decide. */
export function statusLine({ view, hand, bots, company }: Pick<SessionState, 'view' | 'hand' | 'bots' | 'company'>, say: Say, isSkipping = false): string {
  if (!view || !hand) return '';
  const cut = company && interruption(company);
  if (cut) return cut;
  const result = resultLine(view, say);
  if (result) return result;
  if (view.toAct === HERO) return 'Your turn';
  const played = playedFor(company);
  if (played && !isSkipping) return `No answer in time: ${played} for you`;
  if (bots[view.toAct - 1]?.person) return `Waiting for ${view.seats[view.toAct].name}`;
  if (isSkipping) return 'Playing it out';
  if (view.toAct > 0) return `${view.seats[view.toAct].name} is thinking`;
  const live = view.seats.filter(({ folded }) => !folded).length;
  return live > 1 ? NEXT_CARDS[view.street] : '';
}

/** The player's chances when all chips are in, as whole percents that add up. A split pot is left out when it is very unlikely. */
export function chancesOf({ win, tie }: NonNullable<WatchDock['chance']>): readonly (readonly [string, string])[] {
  const rest = 100 - Math.round(100 * win) - Math.round(100 * tie);
  const lose = rest > 0 && rest < 100 ? `${rest}%` : formatPercent(1 - win - tie);
  return [['Win', formatPercent(win)], ...(tie >= 0.005 ? [['Split', formatPercent(tie)] as const] : []), ['Lose', lose]];
}

/**
 * What is said aloud besides what the felt tells by itself: that it is the player's turn, and what it costs. The
 * felt keeps silent when the end of a hand was jumped to, so then the result is told here.
 */
export function announcement({ phase, view, legal, practice, company }: Pick<SessionState, 'phase' | 'view' | 'legal' | 'practice' | 'company'>, say: Say, hasJumped: boolean): string {
  if (!view) return '';
  const cut = company && interruption(company);
  if (cut) return cut;
  if (phase === 'your-turn' && legal) {
    const price = legal.toCall > 0 ? `${say(legal.toCall)} to call` : 'checking is free';
    return `${practice ? 'Practice. ' : ''}Your turn, ${price}`;
  }
  const isOver = phase === 'over' || phase === 'broke';
  const played = playedFor(company);
  if (!isOver && played) return `No answer came in time, so the table ${played} for you`;
  const onward = isOver && company ? onwardIn(company) : null;
  if (onward?.kind === 'wait') return onward.words;
  return [isOver && hasJumped && resultLine(view, say), phase === 'broke' && 'You are out of chips'].filter(Boolean).join('. ');
}
