/**
 * The one brain and the one table session of the app, and the table with friends.
 *
 * In development `?mock` in the address replaces the solver by a quick
 * imitation, which is handy while working on the interface.
 */
import { createBrain } from '@/brain/client';
import { createMockBrain } from '@/brain/mock';
import type { Brain } from '@/brain/types';
import { createFriends, type Friends } from '@/online/friends';
import { createSession } from './session';
import { shareReviews } from './sharedReviews';
import type { Session } from './types';

const isMock = import.meta.env.DEV && new URLSearchParams(location.search).has('mock');

export const brain: Brain = shareReviews(isMock ? createMockBrain() : createBrain());

export const session: Session = createSession({ brain });

export const friends: Friends = createFriends({ brain, solo: session });

// While developing: a new version of this module would play on next to the old one, for the same money. So the page starts afresh.
import.meta.hot?.accept(() => location.reload());
