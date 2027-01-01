import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '@/game/types';
import { actionFor } from '@/game/testing';
import { act, createHand, legal } from '@/poker/rules';
import { decisionsIn, replay } from '@/poker/script';
import type { Card, HandState } from '@/poker/types';
import { deleteAll, getHand, handHistory, saveHand } from '@/store/history';
import { createDealer, LOST_MS, newBook, PATIENCE_MS, READING_MS, type Book, type TableDealer } from './dealer';
import type { Link } from './link';
import { handFor, publicHand } from './masked';
import { createPlayer, TURN_MS, type FriendsSession } from './player';
import { cleanName, readDealt, readTableNews, type FriendsSetup } from './protocol';
import { Room, seededRng, settle, StandIn, VirtualClock } from './testing';

const SETUP: FriendsSetup = { players: 2, depth: 100, bots: 'none', hints: false };

interface Guest {
  readonly link: Link;
  readonly player: FriendsSession;
}

/** A table with a dealer and some players, all on one clock. */
class Friends {
  readonly room = new Room();
  readonly clock = new VirtualClock();
  readonly brain = new StandIn(this.clock);
  readonly guests = new Map<string, Guest>();
  book: Book;
  dealer!: TableDealer;
  private readonly rng;
  private visit = 0;

  constructor(setup: Partial<FriendsSetup> = {}, seed = 1) {
    this.rng = seededRng(seed);
    this.book = newBook({ ...SETUP, ...setup }, 1_700_000_000_000 + seed);
    this.open();
  }

  open(): void {
    const link = this.room.join('host');
    const visit = ++this.visit;
    const player = this.playerAt(link, 'Ann', (news) => queueMicrotask(() => this.dealer.hear('host', news)));
    this.dealer = createDealer({
      me: 'host',
      book: this.book,
      brain: this.brain,
      clock: this.clock,
      rng: this.rng,
      keep: (book) => {
        if (visit === this.visit) this.book = JSON.parse(JSON.stringify(book)) as Book;
      },
      tell: (news, secrets) => {
        link.tell(news, secrets);
        queueMicrotask(() => player.hear(news, secrets.host));
      },
    });
    const { dealer } = this;
    link.hear(({ from, shared }) => dealer.hear(from, shared));
    const look = (): void => {
      dealer.see(link.isUp.get() ? link.present.get() : null);
      player.see(link.isUp.get(), true, link.isAsleep.get());
    };
    link.present.subscribe(look);
    link.isUp.subscribe(look);
    look();
  }

  /** The host loads the page again. */
  closePage(): void {
    this.visit++;
    this.player('Ann').dispose();
    this.room.cut('host');
  }

  private playerAt(link: Link, name: string, send?: (news: unknown) => void): FriendsSession {
    const player = createPlayer({ me: link.me, host: 'host', code: 'ABCDE', name, brain: new StandIn(this.clock), clock: this.clock, rng: this.rng, send: send ?? ((news) => link.tell(news)) });
    this.guests.set(name, { link, player });
    return player;
  }

  join(name: string, id = name.toLowerCase()): FriendsSession {
    const link = this.room.join(id);
    const player = this.playerAt(link, name);
    link.hear(({ from, shared, secret }) => from === 'host' && player.hear(shared, secret));
    const look = (): void => player.see(link.isUp.get(), link.present.get().includes('host'), link.isAsleep.get());
    link.present.subscribe(look);
    link.isUp.subscribe(look);
    look();
    return player;
  }

  player(name: string): FriendsSession {
    return this.guests.get(name)!.player;
  }

  get all(): readonly FriendsSession[] {
    return [...this.guests.values()].map(({ player }) => player);
  }

  /** Lets time pass until somebody is asked, or everybody has seen the end. */
  async rest(): Promise<void> {
    await this.clock.until(() => this.all.some((p) => p.get().phase === 'your-turn') || this.all.every((p) => ['over', 'closed'].includes(p.get().phase)));
  }

  get asked(): FriendsSession | undefined {
    return this.all.find((p) => p.get().phase === 'your-turn');
  }

  async playOut(word: (state: HandState) => string = (state) => (legal(state)!.check ? 'x' : 'c')): Promise<void> {
    for (let i = 0; i < 200; i++) {
      await this.rest();
      const player = this.asked;
      if (!player) return;
      player.act(actionFor(player.get().hand!, word(player.get().hand!)));
      await settle();
    }
    throw new Error('This hand does not end.');
  }

  async next(): Promise<void> {
    for (const player of this.all) player.next();
    await settle();
  }
}

const cardsOf = (session: Session): readonly Card[] => session.get().hand!.config.seats[0].hole;
const ownActions = (session: Session): number => decisionsIn(session.get().hand!);
const placeOf = (session: Session, name: string): string | undefined => session.get().company!.people.find((p) => p.name === name)?.place;

beforeEach(async () => {
  await deleteAll();
});

describe('a table with friends', () => {
  it('waits for the host, deals to everybody, and each player sits in the first seat of their own view', async () => {
    const table = new Friends();
    const bob = table.join('Bob');
    await settle();
    expect(bob.get().phase).toBe('closed');
    expect(bob.get().company!.people.map(({ name, isHost, isMe }) => [name, isHost, isMe])).toEqual([['Ann', true, false], ['Bob', false, true]]);
    table.dealer.deal();
    await table.rest();
    const [ann] = table.all;
    expect(ann.get().hand!.config.seats.map(({ name }) => name)).toEqual(['You', 'Bob']);
    expect(bob.get().hand!.config.seats.map(({ name }) => name)).toEqual(['You', 'Ann']);
    expect(ann.get().hand!.config.button).toBe(1 - bob.get().hand!.config.button);
    expect(table.all.filter((p) => p.get().phase === 'your-turn')).toHaveLength(1);
  });

  it('plays hands to the end, with the same result for all of them', async () => {
    const table = new Friends({ players: 3 });
    table.join('Bob');
    table.join('Cleo');
    await settle();
    table.dealer.deal();
    for (let n = 1; n <= 4; n++) {
      await table.playOut(n % 2 ? undefined : (state) => (state.street === 0 ? 'f' : 'x'));
      const people = table.all.map((p) => p.get());
      expect(people.map(({ phase, hands }) => [phase, hands])).toEqual(people.map(() => ['over', n]));
      expect(people.reduce((sum, { net }) => sum + net, 0)).toBe(0);
      for (const { hand, company, net } of people) {
        expect(hand!.board).toEqual(people[0].hand!.board);
        expect(company!.people.find(({ isMe }) => isMe)!.net).toBe(net);
      }
      await table.next();
    }
  });

  it('never sends a card to somebody who may not see it', async () => {
    const table = new Friends({ players: 4, bots: 'gto' }, 7);
    table.join('Bob');
    table.join('Cleo');
    await settle();
    table.dealer.deal();
    let hands = 0;
    for (; hands < 6; hands++) {
      await table.playOut((state) => (hands % 2 && state.street === 1 && !legal(state)!.check ? 'f' : legal(state)!.check ? 'x' : 'c'));
      await table.next();
    }
    let checked = 0;
    for (const { to, from, text } of table.room.sent) {
      if (from !== 'host') continue;
      const { shared, secret } = JSON.parse(text) as { shared: unknown; secret: unknown };
      const news = readTableNews(shared)!;
      const dealt = readDealt(secret);
      if (!news.hand) continue;
      const state = replayFor(news, to, dealt?.hole);
      expect(Object.keys(JSON.parse(text) as object).sort()).toEqual(['from', 'secret', 'shared']);
      expect(Object.keys(secret as object).sort()).toEqual(['hand', 'hole']);
      expect(news.hand.board).toEqual(state.board);
      const revealed = state.events.flatMap((e) => (e.t === 'reveal' ? [e.seat] : []));
      expect(news.hand.shown.length).toBe(revealed.length);
      checked++;
    }
    expect(checked).toBeGreaterThan(60);
  });

  it('keeps the hands in the history of every player, without the cards nobody has shown', async () => {
    const table = new Friends({}, 3);
    table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.playOut((state) => (state.street === 0 ? (legal(state)!.check ? 'x' : 'c') : legal(state)!.check ? 'x' : 'f'));
    await table.clock.pass(50);
    await settle();
    const summaries = await handHistory.summaries();
    expect(summaries.length).toBeGreaterThan(0);
    expect(summaries.every(({ friends, practice }) => friends && !practice)).toBe(true);
  });

  it('gives a turn away when the player does not answer, and deals them in again once they are back', async () => {
    const table = new Friends();
    table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.rest();
    const late = table.asked!;
    const name = late === table.player('Bob') ? 'Bob' : 'Ann';
    const other = table.all.find((p) => p !== late)!;
    expect(late.get().company!.turnEndsAt).toBe(table.clock.now() + TURN_MS);
    await table.clock.pass(TURN_MS + 10);
    await table.rest();
    expect(other.get().phase).toBe('over');
    expect(placeOf(other, name)).toBe('away');
    other.next();
    await table.clock.pass(READING_MS + 100);
    expect(other.get().phase).toBe('over');
    late.comeBack();
    late.next();
    await settle();
    await table.rest();
    expect(other.get().hand!.config.number).toBe(2);
    expect(placeOf(other, name)).toBe('seated');
  });

  it('does not wait for ever for a device that has fallen asleep or lost the connection', async () => {
    for (const how of ['asleep', 'lost'] as const) {
      const table = new Friends();
      table.join('Bob');
      await settle();
      table.dealer.deal();
      await table.rest();
      if (table.asked !== table.player('Bob')) {
        table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
        await settle();
      }
      const bob = table.player('Bob');
      if (how === 'asleep') bob.dispose();
      else table.room.cut('bob');
      const ann = table.player('Ann');
      const from = table.clock.now();
      await table.clock.until(() => ann.get().phase === 'over' || ann.get().phase === 'your-turn');
      expect(table.clock.now() - from).toBeLessThan(how === 'asleep' ? PATIENCE_MS + 5000 : LOST_MS + 5000);
      expect(placeOf(ann, 'Bob')).toBe(how === 'asleep' ? 'away' : 'gone');
    }
  });

  it('goes on after a short loss of the connection as if nothing had happened', async () => {
    const table = new Friends();
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.rest();
    table.room.cut('bob');
    await table.clock.pass(3000);
    expect(bob.get().company!.isConnected).toBe(false);
    table.room.mend('bob');
    await table.playOut();
    expect(table.all.map((p) => p.get().phase)).toEqual(['over', 'over']);
    expect(bob.get().hand!.events.length).toBe(table.player('Ann').get().hand!.events.length);
  });

  it('says so while an answer is on its way, and takes no second one', async () => {
    const table = new Friends();
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.rest();
    if (table.asked !== bob) {
      table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
      await settle();
      await table.rest();
    }
    expect(bob.get().company!.isAnswering).toBe(false);
    table.room.cut('bob');
    const { hand } = bob.get();
    bob.act(actionFor(hand!, legal(hand!)!.check ? 'x' : 'c'));
    await table.clock.pass(500);
    expect(bob.get()).toMatchObject({ phase: 'playing', queued: null, company: { isAnswering: true } });
    bob.queue({ kind: 'call-any' });
    bob.act(actionFor(hand!, 'f'));
    expect(bob.get().queued).toBeNull();
    table.room.mend('bob');
    await settle();
    await table.clock.pass(500);
    expect(bob.get().company!.isAnswering).toBe(false);
    expect(bob.get().hand!.events.length).toBeGreaterThan(hand!.events.length);
    expect(bob.get().hand!.players[0].folded).toBe(false);
  });

  it('stands still while the dealer is gone, and goes on where it was when the dealer comes back', async () => {
    const table = new Friends({}, 5);
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.playOut((state) => (legal(state)!.check ? 'x' : 'c'));
    await table.next();
    await table.rest();
    const before = bob.get().hand!;
    table.closePage();
    await table.clock.pass(PATIENCE_MS * 2);
    expect(bob.get().hand!.events.length).toBe(before.events.length);
    expect(bob.get().company!.isHostHere).toBe(false);
    expect(bob.get().company!.turnEndsAt).toBeNull();
    table.open();
    await settle();
    await table.rest();
    expect(cardsOf(bob)).toEqual(before.config.seats[0].hole);
    await table.playOut();
    expect(table.all.map((p) => p.get().phase)).toEqual(['over', 'over']);
    expect(bob.get().hands).toBe(2);
  });

  it('puts a hand away that went on without the player and that nobody can finish', async () => {
    const table = new Friends({ players: 3 });
    const bob = table.join('Bob');
    table.join('Cleo');
    await settle();
    table.dealer.deal();
    await table.rest();
    while (table.asked !== bob) {
      table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
      await settle();
      await table.rest();
    }
    table.room.cut('bob');
    table.guests.delete('Bob');
    await table.playOut();
    await table.next();
    await table.rest();
    table.room.mend('bob');
    await table.clock.pass(100);
    expect(bob.get()).toMatchObject({ phase: 'closed', legal: null, hand: null, company: { turnEndsAt: null } });
    expect(placeOf(bob, 'Bob')).toBe('next');
  });

  it('counts and keeps a hand whose end nobody has watched to the last card', async () => {
    const table = new Friends({}, 2);
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.playOut();
    await table.next();
    while (!replay(table.book.hand!.script).over) {
      await table.rest();
      table.asked!.act(actionFor(table.asked!.get().hand!, legal(table.asked!.get().hand!)!.raise ? 'a' : 'c'));
      await settle();
    }
    expect(bob.get().phase).not.toBe('over');
    table.dealer.deal();
    await settle();
    await table.rest();
    expect(bob.get().hand!.config.number).toBe(3);
    expect(table.all.map((p) => p.get().hands)).toEqual([2, 2]);
    expect(new Set((await handHistory.summaries()).map(({ id }) => id)).size).toBe(2);
    bob.leave();
    await settle();
    expect((await handHistory.summaries()).length).toBe(2);
  });

  it('gives a player who was cut off the time they had left, and never more than the dealer does', async () => {
    const table = new Friends();
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.rest();
    if (table.asked !== bob) {
      table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
      await settle();
      await table.rest();
    }
    await table.clock.pass(TURN_MS - 10_000);
    table.room.cut('bob');
    await table.clock.pass(5000);
    expect(bob.get().company!.turnEndsAt).toBeNull();
    table.room.mend('bob');
    await settle();
    expect(bob.get().company!.turnEndsAt! - table.clock.now()).toBeCloseTo(10_000, -2);
    await table.clock.pass(9000);
    bob.act(actionFor(bob.get().hand!, 'x'));
    await settle();
    await table.clock.pass(500);
    expect(placeOf(bob, 'Bob')).toBe('seated');
    expect(bob.get().hand!.events.at(-1)).not.toMatchObject({ action: { kind: 'fold' } });
  });

  it('lets no time run for the host either while they are cut off', async () => {
    const table = new Friends();
    table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.rest();
    const ann = table.player('Ann');
    if (table.asked !== ann) {
      table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
      await settle();
      await table.rest();
    }
    const before = table.book.hand!.script.actions.length;
    table.room.cut('host');
    await table.clock.pass(PATIENCE_MS * 3);
    expect(table.book.hand!.script.actions.length).toBe(before);
  });

  it('waits a moment between two hands for somebody who has just lost the connection', async () => {
    const table = new Friends({ players: 3, bots: 'gto' });
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.playOut();
    bob.next();
    table.room.cut('bob');
    table.player('Ann').next();
    await table.clock.pass(2000);
    expect(table.player('Ann').get().company!.waitingFor).toEqual(['Bob']);
    table.room.mend('bob');
    await settle();
    await table.clock.pass(200);
    expect(table.book.hand!.seats.map(({ id }) => id)).toContain('bob');
    expect(table.book.handNumber).toBe(2);

    await table.playOut();
    table.room.cut('bob');
    table.player('Ann').next();
    await table.clock.pass(LOST_MS + 200);
    expect(table.book.handNumber).toBe(3);
    expect(table.book.hand!.seats.map(({ id }) => id)).not.toContain('bob');
  });

  it.each(['a raise that never arrived', 'the clock'])('folds for somebody because of %s, says so, and does not call it their play', async (why) => {
    const table = new Friends();
    const [ann, bob] = [table.player('Ann'), table.join('Bob')];
    await settle();
    table.dealer.deal();
    const isMissed = () => table.asked === bob && ownActions(bob) > 0 && bob.get().legal!.toCall > 0;
    await table.rest();
    for (let i = 0; i < 20 && !isMissed(); i++, await table.rest()) {
      const player = table.asked!;
      const { check, call, raise } = player.get().legal!;
      player.act(player === ann && raise ? { kind: raise.kind, to: raise.min } : (check ?? call)!);
      await settle();
    }
    expect(isMissed()).toBe(true);
    const own = ownActions(bob);
    if (why === 'the clock') await table.clock.pass(TURN_MS + 1000);
    else {
      table.room.cut('bob');
      bob.act({ kind: 'raise', to: bob.get().legal!.raise!.min });
      await table.clock.pass(LOST_MS + 1000);
      expect(bob.get().company!.playedFor).toBeNull();
      table.room.mend('bob');
    }
    await table.clock.until(() => bob.get().phase === 'over' && bob.get().review !== null);
    expect(ownActions(bob)).toBe(own + 1);
    expect(bob.get().company!.playedFor).toBe('fold');
    expect(bob.get().review!.decisions.map(({ facts }) => facts.index)).toEqual(Array.from({ length: own }, (_, i) => i));
    expect(ann.get().company!.playedFor).toBeNull();
  });

  /** Bob has called or bet once, and is asked again. */
  async function bobIsAskedAgain(isIt: (table: Friends) => boolean): Promise<Friends> {
    const table = new Friends();
    const [ann, bob] = [table.player('Ann'), table.join('Bob')];
    await settle();
    table.dealer.deal();
    await table.rest();
    for (let i = 0; i < 20 && !(table.asked === bob && ownActions(bob) > 0 && isIt(table)); i++, await table.rest()) {
      const player = table.asked!;
      const { check, call, raise } = player.get().legal!;
      player.act(player === ann && raise ? { kind: raise.kind, to: raise.min } : (check ?? call)!);
      await settle();
    }
    expect([table.asked, isIt(table)]).toEqual([bob, true]);
    return table;
  }

  const verdictsOf = (session: Session): readonly number[] => session.get().review!.decisions.map(({ facts }) => facts.index);
  const upTo = (count: number): readonly number[] => Array.from({ length: count }, (_, i) => i);

  it('keeps the checks of the table out of the review as well, but not what the player does afterwards', async () => {
    const table = new Friends();
    const [ann, bob] = [table.player('Ann'), table.join('Bob')];
    await settle();
    table.dealer.deal();
    let hasMissed = false;
    for (let i = 0; i < 40 && ann.get().phase !== 'over'; i++, await table.rest()) {
      if (table.asked === bob && bob.get().legal!.check && !hasMissed) {
        hasMissed = true;
        await table.clock.pass(TURN_MS + 10);
        expect(bob.get().company!.playedFor).toBe('check');
        bob.comeBack();
      } else if (table.asked) table.asked.act((table.asked.get().legal!.check ?? table.asked.get().legal!.call)!);
      await settle();
    }
    await table.clock.until(() => bob.get().review !== null);
    const plays = bob.get().hand!.events.filter(({ t }) => t === 'action').flatMap((event, index) => (event.t === 'action' && event.seat === 0 ? [index] : []));
    const { forced } = table.book.hand!;
    expect(forced!.length).toBeGreaterThan(0);
    expect(forced).not.toContain(plays.at(-1));
    expect(verdictsOf(bob)).toEqual(plays.flatMap((index, decision) => (forced!.includes(index) ? [] : [decision])));
    expect(bob.get().company!.playedFor).toBeNull();
    expect(verdictsOf(ann)).toEqual(upTo(ownActions(ann)));
  });

  it('has no verdict on a hand that only the table has played for somebody', async () => {
    const table = new Friends({ players: 3 });
    const bob = table.join('Bob');
    table.join('Cleo');
    await settle();
    table.dealer.deal();
    for (let i = 0; i < 40 && bob.get().phase !== 'over'; i++, await table.rest()) {
      if (table.asked === bob) await table.clock.pass(TURN_MS + 10);
      else if (table.asked) table.asked.act((table.asked.get().legal!.check ?? table.asked.get().legal!.call)!);
      await settle();
    }
    await table.clock.until(() => bob.get().review !== null);
    expect(ownActions(bob)).toBeGreaterThan(0);
    expect(verdictsOf(bob)).toEqual([]);
  });

  it('still knows after a loss of the page what the table has played for somebody', async () => {
    const table = await bobIsAskedAgain((now) => now.player('Bob').get().legal!.toCall > 0);
    const [ann, bob] = [table.player('Ann'), table.player('Bob')];
    const own = ownActions(bob);
    bob.dispose();
    table.room.cut('bob');
    await table.clock.pass(LOST_MS + 1000);
    await table.clock.until(() => ann.get().phase === 'over' && ann.get().review !== null);
    await deleteAll();
    const again = table.join('Bob');
    await settle();
    await table.clock.until(() => again.get().phase === 'over' && again.get().review !== null);
    expect(again.get().company!.playedFor).toBe('fold');
    expect(ownActions(again)).toBe(own + 1);
    expect(verdictsOf(again)).toEqual(upTo(own));
    expect((await getHand(again.get().hand!.config.id))!.leftOut).toEqual([own]);
  });

  it('does not store a short hand a second time when the page is loaded again after it', async () => {
    const table = new Friends();
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.playOut(() => 'f');
    await table.clock.until(() => bob.get().review !== null);
    await settle();
    const { id } = bob.get().hand!.config;
    const stored = (await getHand(id))!;
    await deleteAll();
    await saveHand({ ...stored, summary: { ...stored.summary, time: 1234 } });
    bob.dispose();
    const again = table.join('Bob');
    await settle();
    await table.clock.until(() => again.get().phase === 'over' && again.get().review !== null);
    await settle();
    expect((await getHand(id))!.summary.time).toBe(1234);
  });

  it('brings somebody back who had let a turn pass as soon as they ask for the next hand', async () => {
    const table = new Friends({ players: 3 });
    const bob = table.join('Bob');
    table.join('Cleo');
    await settle();
    table.dealer.deal();
    await table.rest();
    while (table.asked !== bob) {
      table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
      await settle();
      await table.rest();
    }
    await table.clock.pass(TURN_MS + 10);
    expect(placeOf(bob, 'Bob')).toBe('away');
    await table.playOut();
    await table.next();
    await table.rest();
    expect(bob.get().hand!.config).toMatchObject({ number: 2, seats: { length: 3 } });
  });

  it('shows the result so far after the page was loaded again in the middle of a hand', async () => {
    const table = new Friends({}, 4);
    table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.playOut((state) => (legal(state)!.check ? 'x' : state.street === 0 && state.toAct === 0 ? 'f' : 'c'));
    const { net } = table.player('Ann').get();
    expect(net).not.toBe(0);
    await table.next();
    await table.rest();
    table.closePage();
    table.open();
    await settle();
    expect(table.player('Ann').get()).toMatchObject({ net });
  });

  it('does not take news that come late for a time that has run out, but does not wait for ever either', async () => {
    const table = new Friends();
    const bob = table.join('Bob');
    await settle();
    table.dealer.deal();
    await table.rest();
    if (table.asked !== bob) {
      table.asked!.act(actionFor(table.asked!.get().hand!, 'c'));
      await settle();
      await table.rest();
    }
    bob.dispose();
    const before = table.book.hand!.script.actions.length;
    table.clock.sleep(PATIENCE_MS + 60_000);
    await settle();
    expect(table.book.hand!.script.actions.length).toBe(before);
    table.clock.sleep(PATIENCE_MS + 60_000);
    await settle();
    expect(table.book.hand!.script.actions.length).toBeGreaterThan(before);
  });

  it('keeps going through a hand with more raises than anybody would make', async () => {
    const table = new Friends({ depth: 200 });
    table.join('Bob');
    await settle();
    table.dealer.deal();
    for (let i = 0; i < 180; i++) {
      await table.rest();
      const player = table.asked!;
      const { raise, call } = legal(player.get().hand!)!;
      player.act(raise ? { kind: raise.kind, to: raise.min } : call!);
      await settle();
      if (!raise) break;
    }
    await table.playOut();
    expect(table.all.map((p) => p.get().phase)).toEqual(['over', 'over']);
  });

  it('seats somebody who comes later from the next hand on, in the place of a bot', async () => {
    const table = new Friends({ players: 3, bots: 'gto' });
    table.dealer.deal();
    await settle();
    await table.rest();
    const cleo = table.join('Cleo');
    await settle();
    expect(cleo.get().phase).toBe('closed');
    expect(placeOf(cleo, 'Cleo')).toBe('next');
    expect(cleo.get().company).toMatchObject({ hasBegun: true, waitingFor: [] });
    await table.playOut();
    expect(placeOf(cleo, 'Cleo')).toBe('seated');
    expect(cleo.get().company!.waitingFor).toEqual(['Ann']);
    await table.next();
    await table.rest();
    expect(cleo.get().hand!.config.seats).toHaveLength(3);
    expect(cleo.get().bots.filter(({ person }) => person).map(({ name }) => name)).toEqual(['Ann']);
  });

  it('lets people leave: their hand is folded and their seat is free', async () => {
    const table = new Friends({ players: 3 });
    const bob = table.join('Bob');
    table.join('Cleo');
    await settle();
    table.dealer.deal();
    await table.rest();
    bob.leave();
    table.guests.delete('Bob');
    await settle();
    await table.playOut();
    await table.next();
    await table.rest();
    const ann = table.player('Ann');
    expect(ann.get().hand!.config.seats.map(({ name }) => name)).toEqual(['You', 'Cleo']);
    expect(ann.get().company!.people.map(({ name }) => name)).toEqual(['Ann', 'Cleo']);
  });

  it('gives everybody who has lost everything a new stack', async () => {
    const table = new Friends({}, 11);
    table.join('Bob');
    await settle();
    table.dealer.deal();
    const allIn = (state: HandState): string => (legal(state)!.raise ? 'a' : legal(state)!.check ? 'x' : 'c');
    await table.playOut(allIn);
    for (let i = 0; i < 3; i++) {
      await table.next();
      await table.playOut(allIn);
    }
    const nets = table.all.map((p) => p.get().net);
    expect(nets[0] + nets[1]).toBe(0);
    expect(table.all[0].get().hand!.config.seats.every(({ stack }) => stack > 0)).toBe(true);
  });

  it('answers hints only where the host has allowed them', async () => {
    for (const hints of [false, true]) {
      const table = new Friends({ hints });
      table.join('Bob');
      await settle();
      table.dealer.deal();
      await table.rest();
      table.asked!.hint();
      expect(table.asked!.get().hint !== null).toBe(hints);
    }
  });
});

function replayFor(news: NonNullable<ReturnType<typeof readTableNews>>, id: string, hole: HandState['config']['seats'][number]['hole'] | undefined): HandState {
  const seat = news.hand!.seats.findIndex((one) => one.id === id);
  expect(seat).toBeGreaterThanOrEqual(0);
  const state = handFor(news.hand!, seat, hole!);
  expect(state).not.toBeNull();
  return state!;
}

describe('a hand as one player knows it', () => {
  const config = {
    id: 'h',
    number: 1,
    button: 2,
    sb: 100,
    bb: 200,
    chip: 20,
    seats: [0, 1, 2].map((i) => ({ id: `p${i}`, name: `P${i}`, stack: 20_000, hole: [2 * i, 2 * i + 1] as const })),
    runout: [10, 20, 30, 40, 50] as const,
  };
  const faces = () => ({ face: 0, isBot: false });

  it('lists the seats whose cards are unknown and never uses a card twice', () => {
    let state = createHand(config);
    while (!state.over) {
      const news = publicHand(state, faces);
      const mine = handFor(news, 1, config.seats[1].hole)!;
      expect(mine.config.hidden).toEqual([1, 2]);
      const cards = [...mine.config.seats.flatMap(({ hole }) => hole), ...mine.config.runout];
      expect(new Set(cards).size).toBe(cards.length);
      state = act(state, legal(state)!.check ?? (state.street === 1 ? legal(state)!.fold! : legal(state)!.call!));
    }
    const end = handFor(publicHand(state, faces), 1, config.seats[1].hole)!;
    expect(end.config.hidden).toEqual([]);
    expect(end.result!.net).toEqual([state.result!.net[1], state.result!.net[2], state.result!.net[0]]);
  });

  it('refuses news that make no sense', () => {
    const news = publicHand(createHand(config), faces);
    for (const wrong of [{ actions: ['k'] }, { actions: ['b1'] }, { board: [1, 2, 3] }, { button: 9 }, { shown: [{ seat: 0, hole: [2, 2] as const }] }, { bb: 0.5 }]) {
      expect(handFor({ ...news, ...wrong }, 1, config.seats[1].hole)).toBeNull();
    }
  });
});

describe('names', () => {
  it('keep what can be read and nothing else', () => {
    expect(cleanName('  Ann \n Lee\u202e ')).toBe('Ann Lee');
    expect(cleanName('x'.repeat(40))).toHaveLength(16);
    expect(cleanName('\u200b\t')).toBe('');
  });
});

afterEach(() => settle());
