/** A hand as one player at a table with friends knows it, in the form that the rules, the coach and the history work with. */
import { newDeck } from '@/poker/cards';
import { act, createHand, HERO } from '@/poker/rules';
import type { Card, HandConfig, HandState, Hole } from '@/poker/types';
import { actionFor, wordFor, type HandNews } from './protocol';

/** What the blinds and the smallest bet follow from. */
export const blindsOf = (bb: number): Pick<HandConfig, 'sb' | 'bb' | 'chip'> => ({
  sb: Math.max(1, Math.round(bb / 2)),
  bb,
  chip: Math.max(1, Math.round(bb / 10)),
});

/** What everybody may see of a hand. */
export function publicHand({ config, events }: HandState, facesOf: (seat: number) => Pick<HandNews['seats'][number], 'face' | 'isBot'>, forced: readonly number[] = []): HandNews {
  const { id, number, button, bb, seats } = config;
  return {
    id,
    number,
    button,
    bb,
    seats: seats.map(({ id, name, stack }, seat) => {
      const { face, isBot } = facesOf(seat);
      return { id, name, stack, face, isBot };
    }),
    board: events.flatMap((e) => (e.t === 'street' ? e.cards : [])),
    actions: events.flatMap((e) => (e.t === 'action' ? [wordFor(e.action)] : [])),
    forced,
    shown: events.flatMap((e) => (e.t === 'reveal' ? [{ seat: e.seat, hole: e.hole }] : [])),
  };
}

/**
 * The hand with `me` in the hero's seat. Cards nobody has told us are filled with others that are still possible, so that
 * the rules can run, and their seats are listed as hidden. Null when the news make no sense.
 */
export function handFor(news: HandNews, me: number, hole: Hole): HandState | null {
  const { id, number, button, bb, seats, board, actions, shown } = news;
  const known = new Map<number, Hole>([...shown.map(({ seat, hole }) => [seat, hole] as const), [me, hole]]);
  const taken = new Set<Card>([...known.values(), board].flat());
  const rest = newDeck().filter((card) => !taken.has(card));
  const any = (): Card => rest.pop()!;
  const n = seats.length;
  if (button >= n) return null;
  const around = seats.map((_, i) => (me + i) % n);
  try {
    const config: HandConfig = {
      id,
      number,
      button: (button - me + n) % n,
      ...blindsOf(bb),
      seats: around.map((seat, i) => ({
        id: i === HERO ? 'hero' : seats[seat].id,
        name: i === HERO ? 'You' : seats[seat].name,
        stack: seats[seat].stack,
        hole: known.get(seat) ?? [any(), any()],
      })),
      runout: [0, 1, 2, 3, 4].map((i) => board[i] ?? any()) as unknown as HandConfig['runout'],
      hidden: around.flatMap((seat, i) => (known.has(seat) ? [] : [i])),
    };
    let state = createHand(config);
    for (const word of actions) state = act(state, actionFor(state, word)!);
    const isWhole = state.board.length === board.length && !state.events.some((e) => e.t === 'reveal' && config.hidden!.includes(e.seat));
    return isWhole ? state : null;
  } catch {
    return null;
  }
}
