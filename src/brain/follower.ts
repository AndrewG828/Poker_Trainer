import { HERO } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import type { Engine } from './engine';
import { continues, startHand, type PublicHand } from './hand';
import { Loop, Pace } from './loop';
import { playerNumber } from './seats';

/** Somebody else's action needs this share of the usual work before the hand can move on (see `bots.ts`). */
export const LEAST_WORK = 0.4;

const MOST_HALF_DONE = 3;

export interface Case {
  state: HandState;
  hand: PublicHand;
  /** Moves the engine has seen, or -1 before it starts. */
  seen: number;
}

export abstract class Follower<C extends Case> {
  private cases: C[] = [];
  private onTable: C | null = null;
  protected readonly pace: Pace;
  private readonly loop = new Loop(
    () => this.step(),
    (error) => this.cases.forEach((one) => this.giveUp(one, error)),
  );

  constructor(
    protected readonly engine: Engine,
    protected readonly now: () => number,
  ) {
    this.pace = new Pace(now);
  }

  protected abstract work(one: C): boolean;
  protected abstract isWanted(one: C): boolean;
  protected abstract close(one: C, error?: unknown): void;

  protected find(hand: PublicHand): C | undefined {
    return this.cases.find((one) => continues(hand, one.hand, one.hand.moves.length));
  }

  protected add(one: C): C {
    this.cases.push(one);
    return one;
  }

  protected putOnTable(one: C): void {
    this.onTable = one;
    this.wake();
  }

  protected wake(): void {
    this.loop.wake();
  }

  protected rewind(one: C): void {
    this.engine.letGo(one);
    one.seen = -1;
  }

  protected begin(one: C): void {
    const started = this.cases.filter(({ seen }) => seen >= 0);
    const latest = started.findLast((other) => other !== this.onTable);
    if (latest && started.length >= MOST_HALF_DONE) this.rewind(latest);
    this.engine.turnTo(one);
    // The same hand always gets the same review.
    startHand(this.engine, one.hand, Number(BigInt.asUintN(32, playerNumber(one.hand.id))));
    this.engine.keep(one.state.config.seats[HERO].hole);
    one.seen = 0;
  }

  private step(): boolean {
    for (const one of this.cases) if (one !== this.onTable && !this.isWanted(one)) this.giveUp(one);
    const others = this.cases.filter((one) => one !== this.onTable);
    return (this.onTable ? [this.onTable, ...others] : others).some((one) => this.attempt(one));
  }

  private attempt(one: C): boolean {
    try {
      if (one.seen >= 0) this.engine.turnTo(one);
      return this.work(one);
    } catch (error) {
      if (this.engine.isBroken) throw error;
      this.giveUp(one, error);
      return true;
    }
  }

  private giveUp(one: C, error?: unknown): void {
    this.cases = this.cases.filter((other) => other !== one);
    if (this.onTable === one) this.onTable = null;
    this.engine.letGo(one);
    this.close(one, error);
  }
}
