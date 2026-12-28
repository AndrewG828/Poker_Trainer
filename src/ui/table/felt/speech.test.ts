import { describe, expect, it } from 'vitest';
import { playHand } from '@/poker/testing';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { firstScene, nextScene, type Scene } from './scene';
import { seatSummary, sentence } from './speech';

const BB = { units: 'bb', bb: 200 } as const;
const MONEY = { units: 'money', bb: 200 } as const;
const PLAIN = { open: false, chances: null };

const step = ({ config, events }: HandState, cursor: number): Scene => nextScene(firstScene(viewAt(config, events, cursor - 1), null), viewAt(config, events, cursor), null);
const story = (state: HandState, units: typeof BB | typeof MONEY = BB): string[] => state.events.map((_, i) => (i < 2 ? '' : sentence(step(state, i + 1), units)));

const HAND = playHand([20_000, 20_000, 20_000], '600 f 1800 c | x 2000 c | x x | x x', { button: 0, holes: ['Ah Kd', undefined, 'Qs Js'], board: 'Ks Qh 9c 2s Kc' });

describe('sentence', () => {
  it('tells a hand event by event', () => {
    expect(story(HAND).slice(2)).toEqual([
      'You raise to 3.',
      'Bot 1 folds.',
      'Bot 2 raises to 9.',
      'You call 6.',
      'Flop: King of spades, Queen of hearts and Nine of clubs.',
      'Bot 2 checks.',
      'You bet 10.',
      'Bot 2 calls 10.',
      'Turn: Two of spades.',
      'Bot 2 checks.',
      'You check.',
      'River: King of clubs.',
      'Bot 2 checks.',
      'You check.',
      expect.stringMatching(/^(You show|Bot 2 shows) |^$/),
      expect.stringMatching(/^(You show|Bot 2 shows) |^$/),
      'You win 38.5 big blinds with three of a kind, kings.',
      '',
    ]);
  });

  it('speaks of dollars when the table does', () => {
    expect(story(HAND, MONEY)[2]).toBe('You raise to $6.');
  });

  it('says how a hand begins, and nothing after a jump', () => {
    const { config, events } = HAND;
    const start = firstScene(viewAt(config, events, 2), null);
    expect(sentence(start, BB)).toBe('New hand. You are on the button with Ace of hearts and King of diamonds.');
    expect(sentence(nextScene(start, viewAt(config, events, 7), null), BB)).toBe('');
    expect(sentence(nextScene(nextScene(start, viewAt(config, events, 7), null), viewAt(config, events, 6), null), BB)).toBe('');
  });

  it('is silent when practice gives way to the real hand, which had one event more', () => {
    const played = (river: string) => playHand([20_000, 20_000], `c x | x x | x x | ${river}`, { button: 0, holes: ['Ah Kd', 'Qs Js'], board: 'Ks Qh 9c 2s Kc' });
    const [practice, real] = [played('1000 f'), played('x x')];
    const end = viewAt(real.config, real.events, real.events.length);
    for (const { config, events } of [practice, played('x 400 c')]) {
      const before = viewAt(config, events, real.events.length - 1);
      expect(before.cursor).toBe(end.cursor - 1);
      expect(sentence(nextScene(firstScene(before, null), end, null), BB)).toBe('');
    }
  });

  it('says where the player sits in words that can be read aloud', () => {
    const begin = (button: number): string => {
      const { config, events } = playHand(Array.from({ length: 8 }, () => 20_000), 'f', { button });
      return sentence(firstScene(viewAt(config, events, 2), null), BB).split(' with ')[0];
    };
    expect([4, 5, 0, 1].map(begin)).toEqual([
      'New hand. You are under the gun plus one',
      'New hand. You are under the gun',
      'New hand. You are on the button',
      'New hand. You are in the cutoff',
    ]);
  });

  it('tells of an all-in, of chips that come back and of a pot without a showdown', () => {
    const state = playHand([20_000, 20_000, 5000], 'a f c', { button: 0 });
    expect(story(state)).toEqual(expect.arrayContaining(['You raise to 100, all-in.', 'Bot 2 calls 24, all-in.', '75 big blinds go back to you.']));
    const walk = playHand([20_000, 20_000, 20_000], 'f f', { button: 0 });
    expect(story(walk).filter((text) => text.startsWith('Bot 2'))).toEqual(['Bot 2 wins 1 big blind.']);
  });
});

describe('seatSummary', () => {
  const at = (state: HandState, cursor: number, options = PLAIN) => step(state, cursor).now.seats.map(({ seat }) => seatSummary(step(state, cursor), seat, BB, options));

  it('says who it is, where, with how much, and what the player did', () => {
    expect(at(HAND, 5)).toEqual([
      'You, button, 97 big blinds, raised to 3, Ace of hearts and King of diamonds, your turn',
      'Bot 1, small blind, 99.5 big blinds, folded',
      'Bot 2, big blind, 91 big blinds, raised to 9',
    ]);
    expect(at(HAND, 4)[2]).toBe('Bot 2, big blind, 99 big blinds, thinking');
  });

  it('does not tell what is still face down', () => {
    for (let cursor = 2; cursor < HAND.events.length; cursor++) {
      const { seats } = viewAt(HAND.config, HAND.events, cursor);
      if (!seats[2].hole) expect(at(HAND, cursor)[2]).not.toMatch(/ of /);
    }
  });

  it('tells chances, hands and winnings', () => {
    const end = HAND.events.length;
    expect(at(HAND, end)[0]).toBe('You, button, 119.5 big blinds, Ace of hearts and King of diamonds, three of a kind, kings, won 38.5 big blinds');
    expect(at(HAND, 7, { open: false, chances: { 0: { equity: 0.64, tie: 0 } } } as never)[0]).toMatch(/64% to win/);
  });
});
