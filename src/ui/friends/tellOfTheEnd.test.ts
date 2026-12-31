// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Friends, FriendsState } from '@/online/friends';
import { createStore } from '@/store/createStore';
import { follow } from './table';
import { tellOfTheEnd } from './tellOfTheEnd';

const toast = vi.hoisted(() => vi.fn<(text: string) => void>());
vi.mock('@/ui/kit', async () => ({ parseRoute: (await import('@/ui/kit/router')).parseRoute, toast }));

const OPEN: FriendsState = { canConnect: true, stage: 'open', code: 'KXY42', isHost: false, invitation: null, trouble: null, session: null, left: 'KXY42', parted: null };
const friends = createStore(OPEN);
follow(friends as unknown as Friends);
let stop = () => {};

beforeEach(() => {
  toast.mockClear();
  friends.set(OPEN);
  stop = tellOfTheEnd();
});
afterEach(() => stop());

const ends = (trouble: FriendsState['trouble']) => friends.set({ ...OPEN, stage: 'none', trouble });

it('says on every other screen that the table is gone, once', () => {
  location.hash = '#hands';
  ends('closed');
  friends.set({ ...friends.get(), left: null });
  expect(toast.mock.calls.map(([text]) => text)).toEqual([expect.stringMatching(/^The table is closed\. /)]);
});

it('leaves it to the screen of the table itself', () => {
  location.hash = '#friends/KXY42';
  ends('removed');
  expect(toast).not.toHaveBeenCalled();
});

it('has nothing to say when a table could not be reached', () => {
  location.hash = '#play';
  ends('no-way');
  expect(toast).not.toHaveBeenCalled();
});
