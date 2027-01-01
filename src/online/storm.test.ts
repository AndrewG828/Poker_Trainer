/** Tables on a bad day: people tap at random, lose the connection, load the page again, come and go. */
import { describe, expect, it } from 'vitest';
import type { Session } from '@/game/types';
import type { Rng } from '@/poker/cards';
import { legal } from '@/poker/rules';
import { replay } from '@/poker/script';
import type { Action, HandState } from '@/poker/types';
import { createDealer, newBook, type Book, type TableDealer } from './dealer';
import type { Link } from './link';
import { createPlayer, type FriendsSession } from './player';
import { readTableNews, type Dealt, type FriendsSetup } from './protocol';
import { Room, seededRng, settle, StandIn, VirtualClock } from './testing';

const HOST = 'host';
const PEOPLE = ['ann', 'bob', 'cleo', 'dan'];

const pick = <T>(list: readonly T[], rng: Rng): T => list[rng.below(list.length)];

function anyAction(state: HandState, rng: Rng): Action {
  const { fold, check, call, raise } = legal(state)!;
  const size = raise && { kind: raise.kind, to: rng.unit() < 0.3 ? raise.max : raise.min + rng.below(Math.min(raise.max - raise.min + 1, 6 * state.config.bb)) };
  const options = [check, call, call, check, size, rng.unit() < 0.3 ? fold : null].filter((action) => action !== null);
  return pick(options.length > 0 ? options : [fold!], rng);
}

class Storm {
  readonly room = new Room();
  readonly clock = new VirtualClock();
  readonly brain = new StandIn(this.clock);
  readonly players = new Map<string, { player: FriendsSession; link: Link; stop: () => void }>();
  /** All cards of every hand, as only the dealer knows them. */
  readonly truth = new Map<string, HandState>();
  private dealer!: TableDealer;
  private book: Book;
  private hostVisit = 0;
  isHostHere = false;

  constructor(
    setup: FriendsSetup,
    readonly rng: Rng,
  ) {
    this.brain.decideFor = (state) => anyAction(state, rng);
    this.brain.lag = () => rng.below(900);
    this.book = newBook(setup, 1_700_000_000_000);
    this.openHost();
  }

  openHost(): void {
    const visit = ++this.hostVisit;
    this.isHostHere = true;
    const link = this.room.join(HOST);
    const player = this.sit(HOST, link, (news) => queueMicrotask(() => visit === this.hostVisit && this.dealer.hear(HOST, news)));
    const dealer = createDealer({
      me: HOST,
      book: this.book,
      brain: this.brain,
      clock: this.clock,
      rng: this.rng,
      keep: (book) => {
        if (visit !== this.hostVisit) return;
        this.book = JSON.parse(JSON.stringify(book)) as Book;
        if (book.hand) this.truth.set(book.hand.script.config.id, replay(book.hand.script));
      },
      tell: (news, secrets) => {
        if (visit !== this.hostVisit) return;
        link.tell(news, secrets);
        queueMicrotask(() => player.hear(news, secrets[HOST]));
      },
    });
    this.dealer = dealer;
    link.hear(({ from, shared }) => dealer.hear(from, shared));
    const look = (): void => dealer.see(link.isUp.get() ? link.present.get() : null);
    link.present.subscribe(look);
    link.isUp.subscribe(look);
    look();
  }

  closeHost(): void {
    this.isHostHere = false;
    this.hostVisit++;
    this.players.get(HOST)!.stop();
    this.room.cut(HOST);
  }

  private sit(id: string, link: Link, send: (news: unknown) => void): FriendsSession {
    this.players.get(id)?.stop();
    const player = createPlayer({ me: id, host: HOST, code: 'STORM', name: id, brain: new StandIn(this.clock), clock: this.clock, rng: this.rng, send });
    this.players.set(id, { player, link, stop: () => player.dispose() });
    const look = (): void => player.see(link.isUp.get(), link.present.get().includes(HOST), link.isAsleep.get());
    link.present.subscribe(look);
    link.isUp.subscribe(look);
    look();
    return player;
  }

  join(id: string): void {
    const link = this.room.join(id);
    const player = this.sit(id, link, (news) => link.tell(news));
    link.hear(({ from, shared, secret }) => from === HOST && player.hear(shared, secret));
  }

  deal(): void {
    this.dealer.deal();
  }

  /** One thing somebody does, or that happens to them. */
  strike(): void {
    const { rng, room } = this;
    const id = pick([...PEOPLE, HOST], rng);
    const one = this.players.get(id);
    const luck = rng.unit();
    if (!one || (id === HOST && !this.isHostHere)) {
      if (id === HOST) this.openHost();
      else this.join(id);
      return;
    }
    const { player } = one;
    if (luck < 0.03) room.cut(id);
    else if (luck < 0.1) room.mend(id);
    else if (luck < 0.115) {
      if (id === HOST) this.closeHost();
      else this.join(id);
    } else if (luck < 0.125 && id !== HOST) {
      player.leave();
      one.link.leave();
      this.players.delete(id);
    } else if (luck < 0.2) player.comeBack();
    else if (luck < 0.24) player.skip();
    else this.tap(player);
  }

  tap(player: Session): void {
    const { phase, hand } = player.get();
    if (phase === 'your-turn') player.act(anyAction(hand!, this.rng));
    else if (phase === 'over') player.next();
  }

  check(): void {
    const chairs = this.book.chairs.filter((chair) => chair !== null);
    expect(new Set(chairs.map(({ id }) => id)).size).toBe(chairs.length);
    expect(chairs.every(({ chips }) => Number.isSafeInteger(chips) && chips >= 0)).toBe(true);
    for (const [id, { player }] of this.players) {
      const { hand, view } = player.get();
      if (!hand) continue;
      const real = this.truth.get(hand.config.id)!;
      const seat = real.config.seats.findIndex((one) => one.id === id);
      const n = real.config.seats.length;
      expect(hand.config.seats[0].hole).toEqual(real.config.seats[seat].hole);
      expect(view!.board).toEqual(real.board.slice(0, view!.board.length));
      for (const { seat: at, hole } of view!.seats) if (hole) expect(hole).toEqual(real.config.seats[(seat + at) % n].hole);
    }
  }

  /** Nothing that has left the dealer says more than it may. */
  checkWords(): number {
    let count = 0;
    for (const { to, from, text } of this.room.sent) {
      const { shared, secret } = JSON.parse(text) as { shared: unknown; secret?: Dealt };
      const news = from === HOST ? readTableNews(shared) : null;
      if (!news?.hand) continue;
      count++;
      const { hand } = news;
      const real = this.truth.get(hand.id)!;
      const cards = new Map(real.config.seats.map(({ id, hole }) => [id, hole]));
      const revealed = new Set(real.events.flatMap((e) => (e.t === 'reveal' ? [e.seat] : [])));
      expect(Object.keys(hand).sort()).toEqual(['actions', 'bb', 'board', 'button', 'forced', 'id', 'number', 'seats', 'shown']);
      expect(hand.forced!.every((index) => index < hand.actions.length)).toBe(true);
      for (const seat of hand.seats) expect(Object.keys(seat).sort()).toEqual(['face', 'id', 'isBot', 'name', 'stack']);
      if (hand.shown.length > 0) expect(hand.actions).toHaveLength(real.events.filter(({ t }) => t === 'action').length);
      for (const { seat, hole } of hand.shown) {
        expect(revealed.has(seat)).toBe(true);
        expect(hole).toEqual(real.config.seats[seat].hole);
      }
      if (secret) expect(secret).toEqual({ hand: hand.id, hole: cards.get(to) });
      else expect(cards.has(to)).toBe(false);
    }
    return count;
  }
}

describe('a table with friends on a bad day', () => {
  it.each(Array.from({ length: 12 }, (_, seed) => seed))('goes on, tells nobody too much, and ends in peace (%i)', async (seed) => {
    const rng = seededRng(seed);
    const storm = new Storm({ players: 2 + (seed % 5), depth: pick([20, 50, 100], rng), bots: pick(['none', 'gto', 'mixed'], rng), hints: rng.unit() < 0.5 }, rng);
    PEOPLE.slice(0, 1 + (seed % 4)).forEach((id) => storm.join(id));
    await settle();
    storm.deal();
    for (let i = 0; i < 500; i++) {
      storm.strike();
      await settle();
      await storm.clock.pass(rng.below(1200));
      if (i % 20 === 0) storm.check();
    }
    storm.check();
    expect(storm.truth.size).toBeGreaterThan(0);

    // The weather clears up: everybody is back, and three more hands are played by those who are there.
    if (!storm.isHostHere) storm.openHost();
    for (const id of storm.players.keys()) storm.room.mend(id);
    if (storm.players.size < 2) storm.join('bob');
    await settle();
    const before = storm.truth.size;
    for (let i = 0; i < 1500 && storm.truth.size < before + 3; i++) {
      for (const { player } of storm.players.values()) {
        player.comeBack();
        storm.tap(player);
      }
      storm.deal();
      await settle();
      await storm.clock.pass(300);
    }
    expect(storm.truth.size).toBeGreaterThanOrEqual(before + 3);
    storm.check();
    expect(storm.checkWords()).toBeGreaterThan(100);
  });
});
