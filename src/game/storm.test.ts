/**
 * A player who taps everything at the wrong moment, pages that are closed without
 * a word, and an engine that is late and fails now and then. Whatever happens, what
 * the interface gets to see has to make sense, and no cent may appear or vanish.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockBrain } from '@/brain/mock';
import type { Brain } from '@/brain/types';
import { seededRng, type Rng } from '@/poker/cards';
import { legal } from '@/poker/rules';
import { scriptOf } from '@/poker/script';
import { randomAction } from '@/poker/testing';
import type { Action, Cents } from '@/poker/types';
import { bankroll, reload as topUp, totalWorth } from '@/store/bankroll';
import { shallowEqual } from '@/store/createStore';
import { summaries } from '@/store/history';
import { savedSession } from '@/store/session';
import { changeSettings } from '@/store/settings';
import type { TableSetup } from '@/store/types';
import { START } from '@/store/wallet';
import { decisionsIn } from './coaching';
import { fits, priceOn } from './queue';
import { HERO } from './table';
import { forgetEverything, settle, StandIn, VirtualClock, Visit } from './testing';
import type { Queued, SessionState } from './types';

const pick = <T>(rng: Rng, all: readonly T[]): T => all[rng.below(all.length)];
const chance = (rng: Rng, share: number): boolean => rng.unit() < share;

/** Late, wrong and broken now and then. */
function moody(clock: VirtualClock, rng: Rng): Brain {
  const brain = new StandIn(clock);
  brain.lag = () => (chance(rng, 0.7) ? 0 : rng.below(6_000));
  brain.fails = (question) => chance(rng, question === 'init' ? 0.3 : 0.05);
  brain.decideFor = (hand) => (chance(rng, 0.03) ? { kind: 'raise', to: 7 } : randomAction(legal(hand)!, rng, 0.2));
  // Asked again about the same decision, it says the same.
  brain.costOf = (index, { config }) => Math.max(0, config.runout[index % 5] * 80 - 2_000);
  return brain;
}

const isBetweenHands = ({ phase }: SessionState): boolean => phase === 'over' || phase === 'broke';

/** How often everything has happened. */
class Tally {
  hands = 0;
  retries = 0;
  runouts = 0;
  visits = 0;
  hints = 0;
  queued = 0;
  broke = 0;
  errors = 0;
  silences = 0;
}

class Storm {
  /** What has happened, to be read when something goes wrong. */
  private readonly log: string[] = [];
  private failure: unknown = null;
  /** How far each hand has been shown. */
  private readonly cursors = new Map<unknown, number>();
  /** Money that came or went without a finished hand: gifts, and chips left behind in the middle of one. */
  private other: Cents = 0;
  /** Practice hands whose end has been seen. */
  private readonly practised = new Set<unknown>();
  private hands = 0;
  private visit: Visit;

  constructor(
    private readonly players: number,
    private readonly rng: Rng,
    private readonly brainFor: (clock: VirtualClock, rng: Rng) => Brain,
    private readonly tally: Tally,
  ) {
    this.visit = this.arrive(new VirtualClock());
  }

  private get state(): SessionState {
    return this.visit.state;
  }

  private arrive(clock: VirtualClock): Visit {
    const visit = new Visit(this.brainFor(clock, this.rng), clock, this.rng);
    let before = visit.state;
    visit.session.subscribe(() => {
      const { state } = visit;
      try {
        if (visit === this.visit) this.inspect(state, before);
      } catch (error) {
        this.failure ??= error;
      }
      before = state;
    });
    this.tally.visits++;
    return visit;
  }

  /** Until that many hands have been played to the end. */
  async rage(hands: number): Promise<void> {
    try {
      while (this.hands < hands) await this.step();
      this.tally.hands += this.hands;
      await this.silence();
      this.giveUp();
      this.visit.session.leave();
      await this.reckon();
      expect(bankroll.get().balance).toBe(totalWorth.get());
    } catch (error) {
      throw new Error(`${String(error)}\n\nAfter:\n${this.log.slice(-40).join('\n')}`, { cause: error });
    }
  }

  private note(what: string): void {
    const { phase, hand, view } = this.state;
    this.log.push(`${what.padEnd(28)} -> ${phase} ${hand?.config.number ?? '-'} ${view?.cursor ?? '-'}/${hand?.events.length ?? '-'}`);
  }

  private async step(): Promise<void> {
    this.note(await this.tap());
    if (chance(this.rng, 0.5)) await this.visit.clock.pass(chance(this.rng, 0.7) ? this.rng.below(400) : this.rng.below(6_000));
    else if (chance(this.rng, 0.4)) await this.visit.rest();
    await this.reckon();
    if (chance(this.rng, 0.02)) await this.silence();
  }

  /* ---- what the player does ---- */

  private async tap(): Promise<string> {
    const { rng, visit } = this;
    const { session } = visit;
    const before = this.state;
    const { phase, hand, view, legal: options, review, practice, loading } = before;
    const untouched = (): void => expect(this.state).toBe(before);
    const often = isBetweenHands(before) ? 0.35 : 0.1;

    if (phase === 'closed' || chance(rng, 0.006)) return this.open();
    if (loading?.error && chance(rng, 0.5)) {
      await session.resume();
      return 'try again';
    }
    if (chance(rng, 0.006)) return this.leave();
    if (chance(rng, 0.01)) return this.reopen();
    if (options && chance(rng, 0.6)) {
      const action = randomAction(options, rng, 0.25);
      session.act(action);
      expect(this.state.hand!.events.length).toBeGreaterThan(hand!.events.length);
      expect(this.state.legal === null || this.state.hand !== hand).toBe(true);
      return `${action.kind} ${action.to}`;
    }
    if (chance(rng, often)) {
      session.next();
      if (phase !== 'over') untouched();
      else if (this.state.phase !== 'broke') expect(this.state).toMatchObject({ practice: null, hand: { config: { number: hand!.config.number + 1 } } });
      return 'next';
    }
    if (chance(rng, often)) {
      const count = hand ? decisionsIn(hand) : 0;
      const decision = rng.below(count + 2) - 1;
      session.retry(decision);
      if (!review || decision < 0 || decision >= count) untouched();
      else {
        expect(this.state).toMatchObject({ phase: 'your-turn', practice: { decision }, live: [] });
        expect(decisionsIn(this.state.hand!)).toBe(decision);
        this.tally.retries++;
      }
      return `retry ${decision}`;
    }
    if (chance(rng, 0.05)) {
      session.endPractice();
      if (!practice) untouched();
      return 'end practice';
    }
    if (chance(rng, 0.05)) {
      const bank = bankroll.get().balance;
      const table = savedSession.get();
      const missing = table ? table.setup.depth * table.setup.bb - table.stacks[HERO] : 0;
      const isDone = session.rebuy();
      expect(isDone).toBe(isBetweenHands(before) && !practice && missing <= bank);
      if (isDone) expect(bankroll.get().balance).toBe(bank - Math.max(0, missing));
      else untouched();
      return `rebuy ${isDone}`;
    }
    if (chance(rng, 0.05)) {
      this.changeSomething();
      return 'settings';
    }
    if (chance(rng, 0.15)) {
      session.hint();
      if (phase !== 'your-turn') untouched();
      else this.tally.hints++;
      return 'hint';
    }
    if (chance(rng, 0.3)) {
      const queued = pick<Queued | null>(rng, [
        null,
        { kind: 'check' },
        { kind: 'check-fold' },
        { kind: 'call-any' },
        { kind: 'call', price: view && chance(rng, 0.8) ? priceOn(view) : rng.below(1_000) },
      ]);
      session.queue(queued);
      if (this.state.queued) this.tally.queued++;
      return `queue ${queued?.kind}`;
    }
    if (chance(rng, 0.3)) {
      const action: Action = { kind: pick(rng, ['fold', 'check', 'call', 'bet', 'raise']), to: rng.below(3_000) };
      session.act(action);
      if (phase !== 'your-turn') untouched();
      return `any ${action.kind} ${action.to}`;
    }
    session.skip();
    if (phase === 'your-turn' || isBetweenHands(before)) untouched();
    return 'skip';
  }

  private async open(): Promise<string> {
    const { rng } = this;
    const before = totalWorth.get();
    topUp();
    this.other += totalWorth.get() - before;
    const setup: TableSetup = {
      players: this.players,
      bb: pick(rng, [2, 100, 500]),
      depth: pick(rng, [5, 20, 100, 250]),
      opponents: pick(rng, ['gto', 'adaptive', 'mixed']),
      freshStacks: chance(rng, 0.4),
    };
    this.giveUp();
    await this.visit.session.open(setup);
    expect(this.state).toMatchObject({ setup, hands: 0, net: 0, lossBb: 0, seen: {}, practice: null });
    return 'open';
  }

  private leave(): string {
    this.giveUp();
    this.visit.session.leave();
    expect(this.state).toMatchObject({ phase: 'closed', hand: null, setup: null });
    return 'leave';
  }

  /** Whoever leaves while others have to act cannot fold. The chips in the pot are lost without a finished hand. */
  private giveUp(): void {
    const script = savedSession.get()?.script;
    if (!script) return;
    const { hand } = this.state;
    expect(this.state.practice).toBeNull();
    if (hand!.toAct !== HERO && !hand!.players[HERO].folded) this.other -= hand!.players[HERO].total;
  }

  /** The page is closed and opened again, and sometimes the player is impatient. */
  private async reopen(): Promise<string> {
    const before = this.state;
    this.visit = this.arrive(await this.visit.close());
    if (chance(this.rng, 0.2)) return this.leaveUnseen();
    const { session } = this.visit;
    await Promise.all(chance(this.rng, 0.3) ? [session.resume(), session.resume()] : [session.resume()]);
    const { hand, setup, bots } = this.state;
    expect({ setup, bots }).toEqual({ setup: before.setup, bots: before.bots });
    // Rushing through a hand, the page may have got a little further while it was closing.
    if (hand && !before.practice && !before.skipping) expect(hand).toEqual(before.hand);
    return 'close and come back';
  }

  /** A saved table is given up in the lobby, without having been on screen again. */
  private leaveUnseen(): string {
    const { script } = savedSession.get() ?? {};
    const before = totalWorth.get();
    this.visit.session.leave();
    if (script) this.unseen = { id: script.config.id, before };
    return 'close and give up';
  }

  private unseen: { readonly id: string; readonly before: Cents } | null = null;

  private changeSomething(): void {
    const { rng } = this;
    changeSettings(
      pick(rng, [
        { speed: pick(rng, ['relaxed', 'normal', 'fast', 'turbo'] as const) },
        { motion: pick(rng, ['full', 'reduced'] as const) },
        { livePill: pick(rng, ['off', 'mistakes', 'every'] as const) },
        { level: pick(rng, ['beginner', 'standard', 'expert'] as const) },
        { exploit: rng.unit() },
        { felt: pick(rng, ['emerald', 'midnight'] as const) },
      ]),
    );
  }

  /* ---- what has to be true ---- */

  /** For everything that is published. */
  private inspect(state: SessionState, before: SessionState): void {
    const { phase, hand, view, practice } = state;
    expect(shallowEqual(state, before)).toBe(false);
    expect(state.legal).toEqual(phase === 'your-turn' ? legal(hand!) : null);
    expect(state.loading !== null).toBe(phase === 'loading');
    expect(state.setup === null).toBe(phase === 'closed');
    if (!isBetweenHands(state)) expect([state.review, state.reviewing]).toEqual([null, null]);
    if (state.reviewing) expect(state.reviewing.done).toBeLessThanOrEqual(state.reviewing.total);
    if (state.hint) expect(phase).toBe('your-turn');
    if (state.loading?.error) this.tally.errors++;
    if (phase === 'broke' && before.phase !== 'broke') this.tally.broke++;
    if (phase === 'over' && practice) this.practised.add(practice);
    if (!hand || !view) {
      expect(['closed', 'loading']).toContain(phase);
      return;
    }

    // The picture is behind the rules or level with them, and never goes back.
    const key = practice ?? hand.config.id;
    expect(view.cursor).toBeGreaterThanOrEqual(this.cursors.get(key) ?? 1);
    expect(view.cursor).toBeLessThanOrEqual(hand.events.length);
    this.cursors.set(key, view.cursor);
    if (phase !== 'playing') expect(view.cursor).toBe(hand.events.length);
    if (phase !== 'playing' && phase !== 'loading') expect(hand.over).toBe(isBetweenHands(state));

    // All chips are somewhere.
    const all = hand.config.seats.reduce((sum, { stack }) => sum + stack, 0);
    expect(view.seats.reduce((sum, { stack }) => sum + stack, 0) + view.pot).toBe(all);

    if (state.queued) {
      expect(phase).not.toBe('your-turn');
      expect(view.seats[HERO].folded).toBe(false);
      expect(fits(state.queued, view)).toBe(true);
    }
    if (state.runout) {
      if (!before.runout) this.tally.runouts++;
      const alive = view.seats.filter(({ folded }) => !folded);
      expect(alive.every(({ hole }) => hole)).toBe(true);
      expect(Object.keys(state.runout)).toEqual(alive.map(({ seat }) => String(seat)));
    }
    expect(state.skipping).toBe(hand.players[HERO].folded && !isBetweenHands(state) && (phase !== 'loading' || !hand.over));

    // Nothing is given away before it can be seen.
    const finished = practice || view.over ? hand.config.number : hand.config.number - 1;
    expect(state.hands).toBe(finished);
    for (const { id } of state.bots) expect(state.seen[id]?.hands ?? 0).toBe(finished);
    if (before.hand && before.hands === state.hands && before.bots === state.bots) expect(state.net).toBe(before.net);
  }

  /** Whenever everything has calmed down. */
  private async reckon(): Promise<void> {
    await settle();
    if (this.failure) throw this.failure;
    const { state, visit } = this;
    const hands = await summaries();
    const real = hands.filter(({ practice }) => !practice);
    this.hands = real.length;
    if (this.unseen) {
      // The hand was finished without the player, or given up if it could not be.
      const { id, before } = this.unseen;
      this.unseen = null;
      if (!real.some((hand) => hand.id === id)) this.other += totalWorth.get() - before;
    }
    expect(new Set(hands.map(({ id }) => id)).size).toBe(hands.length);
    expect(totalWorth.get()).toBe(START + this.other + real.reduce((sum, { net }) => sum + net, 0));

    const saved = savedSession.get();
    expect(saved === null).toBe(state.phase === 'closed');
    if (saved && state.hand && !state.practice) {
      expect(saved.script).toEqual(state.hand.over ? null : scriptOf(state.hand));
      if (state.hand.over && saved.stacks[HERO] !== saved.setup.depth * saved.setup.bb) expect(saved.stacks).toEqual(state.hand.players.map(({ stack }) => stack));
    }

    // One loop, which rests as long as the player has to do something.
    expect(visit.waiting).toBeLessThanOrEqual(1);
    if (state.phase === 'your-turn' || state.phase === 'closed' || isBetweenHands(state)) expect(visit.waiting).toBe(0);
  }

  /** The player puts the phone away for two minutes. Whatever is late has arrived after that. */
  private async silence(): Promise<void> {
    this.note('silence');
    await this.visit.rest();
    const { phase, loading, hand } = this.state;
    await this.visit.clock.pass(120_000);
    await this.reckon();
    const { state } = this;
    expect(state).toMatchObject({ phase, loading, hand });
    if (loading) return;
    this.tally.silences++;
    if (isBetweenHands(state)) {
      expect(state.reviewing).toBeNull();
      expect(state.review).not.toBeNull();
    }
    const hands = await summaries();
    const table = savedSession.get()?.startedAt.toString(36);
    const cost = hands.reduce((sum, { id, practice, lossBb }) => sum + (!practice && id.startsWith(`${table}-`) ? lossBb : 0), 0);
    expect(state.lossBb).toBeCloseTo(cost, 1);
    const practised = hands.filter(({ practice }) => practice).length;
    expect(practised).toBeGreaterThanOrEqual(this.practised.size);
    expect(practised).toBeLessThanOrEqual(this.tally.retries);
  }
}

beforeEach(forgetEverything);

describe('a storm of taps', () => {
  it('leaves everything in order at tables of every size', async () => {
    const tally = new Tally();
    for (const players of [2, 3, 4, 5, 6, 7, 8]) {
      await forgetEverything();
      await new Storm(players, seededRng(players), moody, tally).rage(60);
    }
    // It has been everywhere.
    expect(tally.hands).toBeGreaterThanOrEqual(420);
    for (const [what, count] of Object.entries(tally)) expect(count, what).toBeGreaterThan(20);
  });

  it('also with the brain of the interface tests', async () => {
    for (const players of [2, 4, 8]) {
      await forgetEverything();
      await new Storm(players, seededRng(players), () => createMockBrain(), new Tally()).rage(6);
    }
  });
});
