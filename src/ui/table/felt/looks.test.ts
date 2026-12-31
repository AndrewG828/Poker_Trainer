import { describe, expect, it } from 'vitest';
import { pace } from '@/game/pacing';
import { parseCards, seededRng } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { evened, seatLook, shareOfPot, type LookOptions, type SeatLook } from './looks';
import { firstScene, nextScene } from './scene';

const PLAIN: LookOptions = { open: false, chances: null };
const PACE = pace({ speed: 'normal', motion: 'full' });

/** The seats after this many events of a hand, at rest or while the last one is still being played. */
function seatsAt({ config, events }: HandState, cursor: number, options = PLAIN, isMoving = false): SeatLook[] {
  const before = firstScene(viewAt(config, events, cursor - 1), null);
  const scene = nextScene(before, viewAt(config, events, cursor), isMoving ? PACE : null);
  return config.seats.map((_, seat) => seatLook(scene, seat, options));
}
const after = ({ events }: HandState, kind: string, nth = 1): number => events.flatMap((event, i) => (event.t === kind ? [i + 1] : []))[nth - 1];

const HEADS_UP = playHand([20_000, 20_000], 'c x | 400 c | x x | 1200 c', { button: 0, holes: ['Ah Kd', 'Qs Js'], board: 'Ks Qh 9c 2s Kc' });
/** The player wins the two side pots, seat 1 with its three sevens the main pot. */
const SIDE_POTS = playHand([20_000, 5000, 12_000, 20_000], '20000 c c c', { button: 1, holes: ['As Ad', '7c 7d', 'Qc Qh', '9h 4c'], board: 'Td 8c 3s 7s 2c' });

describe('a seat', () => {
  it('shows the last action in place of the name until the street is over', () => {
    const [bet, call] = [after(HEADS_UP, 'street') + 1, after(HEADS_UP, 'street') + 2];
    expect(seatsAt(HEADS_UP, bet)[1]).toMatchObject({ caption: 'Bet', tone: 'action', figure: 'stack', amount: 19_400 });
    expect(seatsAt(HEADS_UP, call)[0]).toMatchObject({ caption: 'Call', tone: 'action' });
    expect(seatsAt(HEADS_UP, after(HEADS_UP, 'street', 2))[1]).toMatchObject({ caption: 'Bot 1', tone: 'name' });
  });

  it('does not count a blind as an action', () => {
    expect(seatsAt(HEADS_UP, 2).map(({ caption }) => caption)).toEqual(['You', 'Bot 1']);
  });

  it('has the turn only once nothing moves any more', () => {
    expect(seatsAt(HEADS_UP, 2)[0].isTurn).toBe(true);
    expect(seatsAt(HEADS_UP, 2, PLAIN, true)[0].isTurn).toBe(false);
  });

  it('names a hand when it is face up, but not before the card that makes it is', () => {
    const river = after(HEADS_UP, 'street', 3);
    expect(seatsAt(HEADS_UP, river, PLAIN, true)[0].caption).toBe('Pair');
    expect(seatsAt(HEADS_UP, river)[0].caption).toBe('3 of a kind');
    expect(seatsAt(HEADS_UP, river)[1].caption).toBe('Bot 1');
    expect(seatsAt(HEADS_UP, after(HEADS_UP, 'reveal', 2))[1].caption).toBe('Two pair');
  });

  it('never gives away a card that is face down', () => {
    for (let i = 0; i < 40; i++) {
      const state = randomHand(seededRng(i)).at(-1)!;
      for (let cursor = 2; cursor <= state.events.length; cursor++) {
        const view = viewAt(state.config, state.events, cursor);
        seatsAt(state, cursor).forEach(({ first, second, caption, tone, firstMark, secondMark }, seat) => {
          if (seat === 0 || view.seats[seat].hole) return;
          expect([first, second, firstMark, secondMark]).toEqual([null, null, null, null]);
          expect(tone === 'hand' || tone === 'lost').toBe(false);
          if (tone === 'won') expect(caption).toBe(view.seats[seat].name);
        });
      }
    }
  });

  it('shows every card to somebody who looks back at the hand', () => {
    const [, bot] = seatsAt(HEADS_UP, 4, { ...PLAIN, open: true });
    expect(bot).toMatchObject({ hand: 'open', first: parseCards('Qs')[0], second: parseCards('Js')[0] });
  });

  it('counts the stack up first and then says what was won', () => {
    const award = after(HEADS_UP, 'award');
    expect(seatsAt(HEADS_UP, award, PLAIN, true)[0]).toMatchObject({ caption: '3 of a kind', tone: 'won', figure: 'stack' });
    expect(seatsAt(HEADS_UP, award)[0]).toMatchObject({ caption: '3 of a kind', tone: 'won', figure: 'won', amount: 3600 });
    expect(seatsAt(HEADS_UP, award)[1]).toMatchObject({ caption: 'Two pair', tone: 'lost' });
  });

  it('lifts the winning five and dims the other cards', () => {
    const [hero, bot] = seatsAt(HEADS_UP, after(HEADS_UP, 'award'));
    expect([hero.firstMark, hero.secondMark, bot.firstMark, bot.secondMark]).toEqual(['winning', 'winning', 'dimmed', 'dimmed']);
  });

  it('rounds the chances so that they add up to 100, without making anything certain', () => {
    const chances = (...equities: readonly number[]) => Object.fromEntries(equities.map((equity, seat) => [seat, { equity, tie: 0 }]));
    const shown = (...equities: readonly number[]) => Object.values(evened(chances(...equities))).map(({ equity }) => formatPercent(equity));
    expect(shown(0.445, 0.445, 0.11)).toEqual(['45%', '44%', '11%']);
    expect(shown(0.998, 0.002)).toEqual(['>99%', '<1%']);
    expect(shown(1, 0)).toEqual(['100%', '0%']);
  });

  it('shows the chances of an all-in until the first pot has a winner', () => {
    const chances = { 0: { equity: 0.64, tie: 0 }, 1: { equity: 0.2, tie: 0 } };
    const river = after(SIDE_POTS, 'street', 3);
    expect(seatsAt(SIDE_POTS, river)[0]).toMatchObject({ figure: 'all-in' });
    expect(seatsAt(SIDE_POTS, river, { open: false, chances })[0]).toMatchObject({ figure: 'chance', amount: 0.64 });
    expect(seatsAt(SIDE_POTS, after(SIDE_POTS, 'award'), { open: false, chances })[2]).toMatchObject({ figure: 'stack', amount: 0 });
  });

  it('keeps what a player has won while the next pot is given away', () => {
    const last = after(SIDE_POTS, 'award', SIDE_POTS.events.filter((event) => event.t === 'award').length);
    const [hero, winner] = seatsAt(SIDE_POTS, last, PLAIN, true);
    expect(hero).toMatchObject({ figure: 'won', tone: 'won', firstMark: null, secondMark: null });
    expect(winner).toMatchObject({ figure: 'stack', tone: 'won', firstMark: 'winning', secondMark: 'winning' });
  });
});

describe('cards that somebody else has dealt', () => {
  const told = (hidden: readonly number[]): HandState => ({ ...SIDE_POTS, config: { ...SIDE_POTS.config, hidden } });
  const OPEN: LookOptions = { open: true, chances: null };

  it('stay down when everybody else turns theirs up', () => {
    const start = seatsAt(told([2]), 2, OPEN);
    expect(start.map(({ hand }) => hand)).toEqual(['open', 'open', 'closed', 'open']);
    expect(start[2]).toMatchObject({ first: null, second: null, firstMark: null, secondMark: null });
  });

  it('get no name at the end either', () => {
    const stolen = playHand([20_000, 20_000, 20_000], 'c c x | 600 f f', { holes: ['Ah Kd', '7c 7d', 'Qc Qh'], board: 'Td 8c 3s' });
    const winner = (hidden: readonly number[]) => seatsAt({ ...stolen, config: { ...stolen.config, hidden } }, stolen.events.length, OPEN)[1];
    expect(winner([])).toMatchObject({ tone: 'won', caption: 'Pair' });
    expect(winner([1])).toMatchObject({ tone: 'won', caption: 'Bot 1', first: null, second: null });
  });
});

describe('shareOfPot', () => {
  it('measures a raise after the call it contains', () => {
    const state = playHand([20_000, 20_000], 'c x | 400 1600', { button: 0 });
    // 400 in the middle, a bet of 400, a call of 400: the raise puts 1200 more into 1200.
    expect(shareOfPot(viewAt(state.config, state.events, state.events.length), 0)).toBeCloseTo(1);
  });
});
