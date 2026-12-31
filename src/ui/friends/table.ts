/** The table with friends as the lobby and the shell know it. They are there long before the game that runs it. */
import type { Friends, FriendsState } from '@/online/friends';
import { loadFriends } from '@/online/saved';
import { createStore, type Readable } from '@/store/createStore';

export type FriendsTable = Pick<FriendsState, 'stage' | 'code' | 'isHost' | 'trouble' | 'left'>;

const { table } = loadFriends();
const store = createStore<FriendsTable>({ stage: 'none', code: null, isHost: false, trouble: null, left: table?.code ?? null });

export const friendsTable: Readable<FriendsTable> = store;

/** From now on the game says how things stand. */
export function follow(friends: Friends): void {
  const look = (): void => store.set(friends.get());
  friends.subscribe(look);
  look();
}
