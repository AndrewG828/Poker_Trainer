import { describe, expect, it, vi } from 'vitest';
import type { Friends } from './friends';
import { KEY_IN_USE, type Lines } from './link';
import type { FriendsSetup } from './protocol';
import { Room, seededRng, settle, StandIn, VirtualClock } from './testing';

const SETUP: FriendsSetup = { players: 3, depth: 100, bots: 'none', hints: false };

interface Device {
  readonly friends: Friends;
  readonly park: ReturnType<typeof vi.fn>;
  /** The page is loaded again: all that is left is what was stored. */
  reload(): Device;
}

/** A device with storage of its own. */
async function device(clock: VirtualClock, find: () => Promise<Lines | null>): Promise<Device> {
  vi.resetModules();
  const { createFriends } = await import('./friends');
  const visit = (): Device => {
    const park = vi.fn();
    return { park, friends: createFriends({ brain: new StandIn(clock), solo: { park }, find, clock, rng: seededRng(1) }), reload: visit };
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
