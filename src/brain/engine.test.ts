/** The engine plays by the same rules as the app, and its numbers make sense. */
import { beforeAll, describe, expect, it } from 'vitest';
import { parseCards, seededRng } from '@/poker/cards';
import { equities } from '@/poker/equity';
import { act, legal } from '@/poker/rules';
import { playHand, randomHand } from '@/poker/testing';
import type { HandState, Hole } from '@/poker/types';
import { Engine } from './engine';
import { publicPart, startHand } from './hand';
import { fromEngineSeat, playerNumber, styleCode, toEngineSeat } from './seats';
import { testAssets, testEngine } from './testing';

/** Set the variable to look longer. */
const RANDOM_HANDS = Number(process.env.RANDOM_HANDS ?? 60);

const asGto = (state: HandState) => publicPart(state, state.config.seats.map(({ id }) => ({ id, style: 'gto' })));
const hole = (text: string): Hole => parseCards(text) as unknown as Hole;

describe('seats', () => {
  it('puts the small blind first and the button last', () => {
    expect([2, 3, 4, 5, 0, 1].map((seat) => toEngineSeat(seat, 1, 6))).toEqual([0, 1, 2, 3, 4, 5]);
    // Heads-up the button is the small blind and still acts last after the flop.
    expect([0, 1].map((seat) => toEngineSeat(seat, 0, 2))).toEqual([1, 0]);
  });

  it('can be undone', () => {
    for (let players = 2; players <= 8; players++) {
      for (let button = 0; button < players; button++) {
        for (let seat = 0; seat < players; seat++) {
          expect(fromEngineSeat(toEngineSeat(seat, button, players), button, players)).toBe(seat);
        }
      }
    }
  });

  it('gives every player a number of their own', () => {
    const ids = ['hero', 'bot-1', 'bot-2', '', 'ö', 'hero '];
    expect(new Set(ids.map(playerNumber)).size).toBe(ids.length);
    expect(playerNumber('')).toBe(0xcbf29ce484222325n);
    expect(playerNumber('a')).toBe(0xaf63dc4c8601ec8cn);
  });

  it('knows every style', () => {
    const styles = ['human', 'gto', 'adaptive', 'tag', 'lag', 'nit', 'station', 'maniac'] as const;
    expect(styles.map(styleCode)).toEqual([-1, 0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('Engine', () => {
  let engine: Engine;
  beforeAll(async () => {
    engine = await testEngine('bots');
  });

  it('agrees with the rules of the app in every situation of random hands', () => {
    const rng = seededRng(Number(process.env.SEED ?? 77));
    engine.setWatching(false);
    let situations = 0;
    for (let n = 0; n < RANDOM_HANDS; n++) {
      const states = randomHand(rng);
      const { config, events } = states[states.length - 1];
      startHand(engine, asGto(states[states.length - 1]), n);
      let state = states[0];
      let step = 0;
      const check = (): void => {
        const allowed = legal(state);
        const seat = engine.toAct;
        const place = `hand ${n}, after ${step} actions: ${JSON.stringify(state)}`;
        expect(seat < 0 ? -1 : fromEngineSeat(seat, config.button, config.seats.length), place).toBe(state.toAct);
        const mine = engine.legal();
        if (!allowed) return expect(mine, place).toBeNull();
        expect(mine, place).toEqual({
          pot: state.pot,
          toCall: allowed.toCall,
          raise: allowed.raise && { min: allowed.raise.min, max: allowed.raise.max },
        });
        situations++;
      };
      check();
      events.forEach((e, i) => {
        if (e.t === 'street') {
          engine.deal(e.cards);
          // The app deals at once, so its state is already past this point.
          if (events[i + 1]?.t !== 'street') check();
        }
        if (e.t === 'action') {
          state = act(state, e.action);
          step++;
          engine.act(e.action);
          if (events[i + 1]?.t === 'action') check();
        }
      });
    }
    engine.setWatching(true);
    expect(situations).toBeGreaterThan(5 * RANDOM_HANDS);
  });

  it('calculates the same all-in chances as the app', () => {
    const cases: [string[], string][] = [
      [['As Ah', 'Kd Kc'], 'Qh 7s 2d'],
      [['As Ks', '7d 7c', 'Jh Th'], '9h 8h 2c'],
      [['Ac 2c', 'Ad 2d'], 'Kh Qs Js 5h'],
      [['9s 9h', '8s 7s'], '6s 5s 9d Kc 2h'],
    ];
    for (const [holes, board] of cases) {
      const mine = engine.odds(holes.map(hole), parseCards(board));
      const theirs = equities(holes.map(hole), parseCards(board));
      mine.forEach((x, i) => {
        expect(x.equity, `${holes[i]} on ${board}`).toBeCloseTo(theirs[i].equity, 6);
        expect(x.win).toBeCloseTo(theirs[i].win, 6);
        expect(x.tie).toBeCloseTo(theirs[i].tie, 6);
      });
    }
  });

  it('knows the exact chances of aces against kings before the flop', () => {
    // Fewer shared suits leave the kings more flushes.
    const chance = (aces: string, kings: string): number => engine.odds([hole(aces), hole(kings)], [])[0].equity;
    expect(chance('As Ah', 'Ks Kh')).toBeCloseTo(0.8264, 3);
    expect(chance('As Ah', 'Ks Kd')).toBeCloseTo(0.8195, 3);
    expect(chance('As Ah', 'Kd Kc')).toBeCloseTo(0.8126, 3);
  });

  it('describes a decision on the flop completely', () => {
    const state = playHand([20_000, 20_000], '500 c', { holes: ['Ah Kd', 'Qs Js'], board: 'Kh 7c 2d' });
    startHand(engine, asGto(state), 3);
    engine.keep(hole('Qs Js'));
    for (const e of state.events) {
      if (e.t === 'action') {
        while (!engine.isReady()) engine.run(10, 0);
        engine.act(e.action);
      }
      if (e.t === 'street') engine.deal(e.cards);
    }
    while (!engine.isReady()) engine.run(20, 0);
    // The big blind acts first.
    const facts = engine.facts(hole('Qs Js'), null, null)!;
    expect(facts.seat).toBe(toEngineSeat(1, 0, 2));
    expect(facts.pot).toBe(1000);
    expect(facts.toCall).toBe(0);
    expect(facts.source).toBe('solver');
    expect(facts.players).toBe(2);
    expect(facts.options[0].action).toEqual({ kind: 'check', to: 0 });
    expect(facts.options.reduce((sum, o) => sum + o.freq, 0)).toBeCloseTo(1, 4);
    expect(facts.options.reduce((sum, o) => sum + o.rangeFreq, 0)).toBeCloseTo(1, 4);
    // Queen-jack without a pair is behind most of the hands that raise before the flop.
    expect(facts.equity).toBeGreaterThan(0.2);
    expect(facts.equity).toBeLessThan(0.45);
    for (const option of facts.options) {
      expect(option.response === null).toBe(option.action.kind === 'check');
      expect(option.noise).toBeGreaterThan(0);
    }
    // The equities of both ranges add up to one.
    const average = (seat: number): number => {
      let [sum, mass] = [0, 0];
      facts.reach[seat].forEach((w, i) => ([sum, mass] = [sum + w * facts.equities[seat][i], mass + w]));
      return sum / mass;
    };
    expect(average(0)).toBeCloseTo(facts.rangeEquity, 3);
    expect(average(0) + average(1)).toBeCloseTo(1, 1);
    // The strategy lists hold what the options say about this hand.
    const [a, b] = parseCards('Qs Js').sort((x, y) => x - y);
    const combo = (b * (b - 1)) / 2 + a;
    facts.options.forEach((option, i) => expect(facts.strategy[i][combo]).toBeCloseTo(option.freq, 4));
  });

  it('says so when it is told something impossible, and is broken from then on', async () => {
    const victim = await testEngine('bots');
    startHand(victim, asGto(playHand([1000, 1000], '')), 1);
    expect(victim.isBroken).toBe(false);
    expect(() => victim.deal(parseCards('Kh 7c 2d'))).toThrow(/crashed/);
    expect(victim.isBroken).toBe(true);
  });

  it('gives memory back between hands without forgetting anything', async () => {
    const [usual, thrifty] = [await testEngine('bots'), await testEngine('bots', 0.1, 0)];
    const state = playHand([20_000, 20_000, 20_000], '500 c c | x x 700 f', { board: 'Kh 7c 2d' });
    const hand = publicPart(state, state.config.seats.map(({ id }, seat) => ({ id, style: seat === 0 ? 'human' : 'adaptive' })));
    const player = playerNumber(state.config.seats[0].id);
    const answers = [usual, thrifty].map((it) => {
      it.setStrength(0.5);
      const seen = [1, 2, 3].map((seed) => {
        startHand(it, hand, seed);
        const first = it.decide(hole('Ah Kd'), 0.5);
        for (const move of hand.moves) 'cards' in move ? it.deal(move.cards) : it.act(move.action);
        while (!it.isReady()) it.run(20, it.done);
        return [first, it.decide(hole('Qs Js'), 0.5)];
      });
      return { seen, habits: it.tendencies(player) };
    });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[0].habits.some((t) => t.chances > 0)).toBe(true);
  });

  it('leaves a hand in the middle of the work and goes on with it as if nothing had happened', async () => {
    const lines = ['500 c | x 340', '500 c | x x | 700'];
    const hands = lines.map((line) => playHand([20_000, 20_000], line, { holes: ['Ah Kd'], board: 'Kh 7c 2d 9s' }));
    const start = (it: Engine, state: HandState): void => {
      const { moves } = asGto(state);
      startHand(it, asGto(state), 1);
      it.keep(hole('Ah Kd'));
      for (const move of moves.slice(0, -1)) 'cards' in move ? it.deal(move.cards) : it.act(move.action);
      it.run(40, 0);
    };
    const finish = (it: Engine, state: HandState) => {
      const move = asGto(state).moves.at(-1)!;
      if ('action' in move) it.act(move.action);
      it.run(40, 0);
      return it.facts(hole('Ah Kd'), 0, null);
    };
    const [alone, both] = [await testEngine('coach'), await testEngine('coach')];
    const expected = hands.map((state) => {
      start(alone, state);
      return finish(alone, state);
    });
    for (const state of hands) {
      both.turnTo(state);
      start(both, state);
    }
    const found = hands.map((state) => {
      both.turnTo(state);
      return finish(both, state);
    });
    expect(expected.every((facts) => facts !== null)).toBe(true);
    expect(found).toEqual(expected);
  });

  it('gives charts that come later to the hands that wait as well', async () => {
    const { engine: module, charts } = await testAssets();
    const late = await Engine.create(module, 'coach');
    const [first, second] = [{}, {}];
    late.turnTo(first);
    late.turnTo(second);
    late.addChart(charts[0]);
    for (const owner of [first, second, {}]) {
      late.turnTo(owner);
      expect(late.charts()).toHaveLength(1);
    }
  });

  it('refuses a chart that is not one', () => {
    expect(() => engine.addChart(new Uint8Array([1, 2, 3]))).toThrow(/chart/);
  });
});
