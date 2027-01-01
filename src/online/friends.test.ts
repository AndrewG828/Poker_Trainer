import { describe, expect, it, vi } from 'vitest';
import type { Friends } from './friends';
import { KEY_IN_USE, type Lines } from './link';
import { SEAT_KEPT_MS, type FriendsSetup } from './protocol';
import { Room, seededRng, settle, StandIn, VirtualClock } from './testing';

const SETUP: FriendsSetup = { players: 3, depth: 100, bots: 'none', hints: false };

interface Device {
  readonly friends: Friends;
  readonly park: ReturnType<typeof vi.fn>;
  /** The page is loaded again: all that is left is what was stored. */
  reload(way?: () => Promise<Lines | null>): Device;
}

/** A device with storage of its own. */
async function device(clock: VirtualClock, find: () => Promise<Lines | null>): Promise<Device> {
  vi.resetModules();
  const { createFriends } = await import('./friends');
  const visit = (way: typeof find = find): Device => {
    const park = vi.fn();
    return { park, friends: createFriends({ brain: new StandIn(clock), solo: { park }, find: way, clock, rng: seededRng(1) }), reload: visit };
  };
  return visit();
}

async function twoAtATable() {
  const [room, clock] = [new Room(), new VirtualClock()];
  const find = () => Promise.resolve(room.lines);
  const [ann, bob] = [await device(clock, find), await device(clock, find)];
  await ann.friends.open('Ann', SETUP);
  const code = ann.friends.get().code!;
  await bob.friends.join(' Bob\u3164', code);
  await settle();
  return { room, clock, ann, bob, code };
}

const names = ({ friends }: Device): readonly string[] => friends.get().session?.get().company?.people.map(({ name }) => name) ?? [];

describe('tables with friends', () => {
  it('open with a code that others can join, and the table for one is put away', async () => {
    const { ann, bob, code } = await twoAtATable();
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(ann.friends.get()).toMatchObject({ stage: 'open', isHost: true, trouble: null, invitation: `https://example.org/#friends/${code}` });
    expect(bob.friends.get()).toMatchObject({ stage: 'open', isHost: false, trouble: null, left: code });
    expect([names(ann), names(bob)]).toEqual([['Ann', 'Bob'], ['Ann', 'Bob']]);
    expect([ann.park, bob.park].map((park) => park.mock.calls.length)).toEqual([1, 1]);
  });

  it('are found again by both after the page was loaded again, in the middle of a hand', async () => {
    const { room, clock, ann, bob, code } = await twoAtATable();
    ann.friends.deal();
    await clock.until(() => [ann, bob].some(({ friends }) => friends.get().session!.get().phase === 'your-turn'));
    const cards = [ann, bob].map(({ friends }) => friends.get().session!.get().hand!.config.seats[0].hole);
    const again = [ann, bob].map((one) => {
      one.friends.get().session!.dispose();
      return one.reload();
    });
    for (const id of room.ids()) room.cut(id);
    expect(again.map(({ friends }) => friends.get().left)).toEqual([code, code]);
    await Promise.all(again.map(({ friends }) => friends.resume()));
    await settle();
    expect(again.map(({ friends }) => friends.get().session!.get().hand!.config.seats[0].hole)).toEqual(cards);
    expect(again.map(names)).toEqual([['Ann', 'Bob'], ['Ann', 'Bob']]);
  });

  it('end for everybody when the host leaves', async () => {
    const { ann, bob } = await twoAtATable();
    ann.friends.leave();
    await settle();
    expect(ann.friends.get()).toMatchObject({ stage: 'none', trouble: null, session: null, left: null });
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: 'closed', session: null, left: null });
  });

  it('go on without a guest who leaves or was taken off', async () => {
    const { ann, bob, code } = await twoAtATable();
    bob.friends.leave();
    await settle();
    expect(names(ann)).toEqual(['Ann']);
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: null, left: null });
    await bob.friends.join('Bob', code);
    await settle();
    expect(names(ann)).toEqual(['Ann', 'Bob']);
    ann.friends.remove(ann.friends.get().session!.get().company!.people[1].id);
    await settle();
    expect(names(ann)).toEqual(['Ann']);
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: 'removed' });
    await bob.friends.join('Bob', code);
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: 'removed', left: null });
  });

  it('wait for the host after they have loaded the page again between two hands', async () => {
    const { room, clock, ann, bob } = await twoAtATable();
    const both = [ann, bob].map(({ friends }) => friends.get().session!);
    ann.friends.deal();
    for (let i = 0; i < 40 && both.some((player) => player.get().phase !== 'over'); i++) {
      await clock.until(() => both.some((player) => player.get().phase === 'your-turn') || both.every((player) => player.get().phase === 'over'));
      for (const player of both) if (player.get().legal) player.act(player.get().legal!.check ?? player.get().legal!.fold!);
      await settle();
    }
    both[1].next();
    await settle();
    both[0].dispose();
    room.cut(room.ids()[0]);
    const again = ann.reload();
    await again.friends.resume();
    await settle();
    await clock.pass(1000);
    const { hand, company } = again.friends.get().session!.get();
    expect(hand!.config).toMatchObject({ number: 1, seats: { length: 2 } });
    expect(company!.people.map(({ place }) => place)).toEqual(['seated', 'seated']);
  });

  it('are told that somebody has left, even if that happens without a connection', async () => {
    const { room, clock, ann, bob } = await twoAtATable();
    const [host] = room.ids();
    room.cut(host);
    ann.friends.leave();
    expect(ann.friends.get()).toMatchObject({ stage: 'none', left: null });
    await clock.pass(5000);
    expect(bob.friends.get().stage).toBe('open');
    room.mend(host);
    await settle();
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: 'closed' });
  });

  it('are still there after another code was tried in vain', async () => {
    const { clock, ann, code } = await twoAtATable();
    ann.friends.get().session!.dispose();
    const again = ann.reload();
    const joining = again.friends.join('Ann', 'ZZZZZ');
    await settle();
    again.friends.leave();
    await clock.pass(10_000);
    await joining;
    expect(again.friends.get()).toMatchObject({ stage: 'none', trouble: null, left: code });
    again.friends.leave();
    expect(again.friends.get().left).toBeNull();
  });

  it('end for everybody even if the host only comes back to end them', async () => {
    const { room, ann, bob, code } = await twoAtATable();
    ann.friends.get().session!.dispose();
    room.cut(room.ids()[0]);
    const again = ann.reload();
    again.friends.leave();
    expect(again.friends.get()).toMatchObject({ stage: 'none', left: null, parted: [{ code, isHost: true }] });
    await settle();
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: 'closed', left: null });
  });

  it('hear of a guest who gives up the seat without coming back, or for another table', async () => {
    const { room, ann, bob, code } = await twoAtATable();
    bob.friends.get().session!.dispose();
    room.cut(room.ids()[1]);
    const again = bob.reload();
    await again.friends.open('Bob', SETUP);
    await settle();
    expect(again.friends.get()).toMatchObject({ stage: 'open', isHost: true, trouble: null });
    expect(again.friends.get().left).not.toBe(code);
    expect(names(ann)).toEqual(['Ann']);
  });

  it('stay where they are when another tab still plays there', async () => {
    const { clock, ann, code } = await twoAtATable();
    ann.friends.get().session!.dispose();
    const lines: Lines = { invitation: () => null, connect: () => Promise.reject(new Error(KEY_IN_USE)) };
    const tab = ann.reload(() => Promise.resolve(lines));
    tab.friends.leave();
    expect(tab.friends.get().left).toBeNull();
    await clock.pass(100);
    expect(tab.friends.get()).toMatchObject({ stage: 'none', trouble: 'in-use', left: code });
  });

  it('are forgotten by a guest once the seat is gone, but not by the host', async () => {
    const { clock, ann, bob, code } = await twoAtATable();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    try {
      const pass = async (ms: number) => {
        vi.setSystemTime(Date.now() + ms);
        await clock.pass(ms);
      };
      for (let i = 0; i < 12; i++) await pass(60_000);
      expect([ann, bob].map((one) => one.reload().friends.get().left)).toEqual([code, code]);
      vi.setSystemTime(Date.now() + SEAT_KEPT_MS + 1000);
      expect([ann, bob].map((one) => one.reload().friends.get().left)).toEqual([code, null]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('end for everybody even if the network is only back a while after the host has given them up', async () => {
    const { room, clock, ann, bob } = await twoAtATable();
    ann.friends.get().session!.dispose();
    room.cut(room.ids()[0]);
    let isThere = false;
    const lines: Lines = { ...room.lines, connect: (...to) => (isThere ? room.lines.connect(...to) : Promise.reject(new Error('No way.'))) };
    const again = ann.reload(() => Promise.resolve(lines));
    again.friends.leave();
    await clock.pass(20_000);
    expect(bob.friends.get().stage).toBe('open');
    isThere = true;
    await clock.pass(6000);
    expect(bob.friends.get()).toMatchObject({ stage: 'none', trouble: 'closed' });
    expect(again.friends.get()).toMatchObject({ stage: 'none', trouble: null, left: null });
  });

  it('keep somebody who has left without a connection and then sits down again', async () => {
    const { room, clock, ann, bob, code } = await twoAtATable();
    room.cut(room.ids()[1]);
    bob.friends.leave();
    await bob.friends.join('Bob', code);
    await clock.pass(120_000);
    expect(bob.friends.get()).toMatchObject({ stage: 'open', code });
    expect(bob.friends.get().session!.get().company).toMatchObject({ isConnected: true, isHostHere: true });
    expect(names(ann)).toEqual(['Ann', 'Bob']);
  });

  it('take a guest back who asks for it after their seat is gone', async () => {
    const { room, clock, ann, bob, code } = await twoAtATable();
    bob.friends.get().session!.dispose();
    room.cut(room.ids()[1]);
    const again = bob.reload();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + SEAT_KEPT_MS + 1000 });
    try {
      expect(again.friends.get().left).toBe(code);
      const resuming = again.friends.resume();
      await clock.pass(100);
      await resuming;
      expect(again.friends.get()).toMatchObject({ stage: 'open', code, isHost: false });
      expect(names(ann)).toContain('Bob');
    } finally {
      vi.useRealTimers();
    }
  });

  it('can be left while this device is still on the way back to them, which is more than to give up that way', async () => {
    const { room, clock, bob, code } = await twoAtATable();
    bob.friends.get().session!.dispose();
    for (const id of room.ids()) room.cut(id);
    const again = bob.reload(() => Promise.resolve(new Room().lines));
    void again.friends.resume();
    await settle();
    expect(again.friends.get()).toMatchObject({ stage: 'connecting', code });
    again.friends.cancel();
    expect(again.friends.get()).toMatchObject({ stage: 'none', trouble: null, left: code, parted: [] });
    void again.friends.resume();
    await settle();
    again.friends.leave();
    expect(again.friends.get()).toMatchObject({ stage: 'none', trouble: null, left: null, parted: [{ code, isHost: false }] });
    await clock.pass(20_000);
    expect(again.friends.get()).toMatchObject({ stage: 'none', trouble: null, left: null });
  });

  it('know which ones the player has left on purpose, until they sit down there again', async () => {
    const { ann, bob, code } = await twoAtATable();
    expect(bob.friends.get().parted).toEqual([]);
    bob.friends.leave();
    expect(bob.friends.get().parted).toEqual([{ code, isHost: false }]);
    await bob.friends.open('Bob', SETUP);
    const own = bob.friends.get().code!;
    expect(bob.friends.get().parted).toEqual([{ code, isHost: false }]);
    bob.friends.leave();
    expect(bob.friends.get().parted).toEqual([{ code, isHost: false }, { code: own, isHost: true }]);
    await bob.friends.join('Bob', code);
    expect(bob.friends.get().parted).toEqual([{ code: own, isHost: true }]);
    ann.friends.leave();
    await settle();
    expect(ann.friends.get().parted).toEqual([{ code, isHost: true }]);
    expect(bob.friends.get()).toMatchObject({ trouble: 'closed', parted: [{ code: own }, { code, isHost: false }] });
    bob.friends.forgetTrouble();
    expect(bob.friends.get().trouble).toBeNull();
  });

  it('are not said to be impossible only because nobody answers right now', async () => {
    const [clock, room] = [new VirtualClock(), new Room()];
    const find = vi.fn<() => Promise<Lines | null>>().mockRejectedValue(new TypeError('Failed to fetch'));
    const one = await device(clock, find);
    await one.friends.look();
    expect(one.friends.get()).toMatchObject({ canConnect: null, trouble: null });
    await one.friends.open('Ann', SETUP);
    expect(one.friends.get()).toMatchObject({ canConnect: null, stage: 'none', trouble: 'no-way' });
    find.mockResolvedValue(room.lines);
    await one.friends.open('Ann', SETUP);
    expect(one.friends.get()).toMatchObject({ canConnect: true, stage: 'open', trouble: null });
  });

  it('say why there is none', async () => {
    const clock = new VirtualClock();
    const nowhere = await device(clock, () => Promise.resolve(null));
    await nowhere.friends.look();
    expect(nowhere.friends.get()).toMatchObject({ canConnect: false, trouble: null });
    await nowhere.friends.open('Ann', SETUP);
    expect(nowhere.friends.get()).toMatchObject({ stage: 'none', trouble: 'no-lines' });

    const lines = (why: string): Lines => ({ invitation: () => null, connect: () => Promise.reject(new Error(why)) });
    for (const [why, trouble] of [[KEY_IN_USE, 'in-use'], ['Something else.', 'no-way']] as const) {
      const one = await device(clock, () => Promise.resolve(lines(why)));
      await one.friends.open('Ann', SETUP);
      expect(one.friends.get()).toMatchObject({ stage: 'none', trouble });
    }

    const alone = await device(clock, () => Promise.resolve(new Room().lines));
    const joining = alone.friends.join('Bob', 'ABCDE');
    await clock.pass(10_000);
    await joining;
    expect(alone.friends.get()).toMatchObject({ stage: 'none', trouble: 'nobody', left: null });
  });

  it('forget an attempt that was given up', async () => {
    const clock = new VirtualClock();
    const one = await device(clock, () => Promise.resolve(new Room().lines));
    const joining = one.friends.join('Bob', 'ABCDE');
    await settle();
    one.friends.leave();
    await clock.pass(10_000);
    await joining;
    expect(one.friends.get()).toMatchObject({ stage: 'none', trouble: null });
  });
});
