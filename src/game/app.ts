/**
 * The one brain and the one table session of the app.
 *
 * In development `?mock` in the address replaces the solver by a quick
 * imitation, which is handy while working on the interface.
 */
import { createBrain } from '@/brain/client';
import { createMockBrain } from '@/brain/mock';
import type { Brain } from '@/brain/types';
import { createSession } from './session';
import { shareReviews } from './sharedReviews';
import type { Session } from './types';

const isMock = import.meta.env.DEV && new URLSearchParams(location.search).has('mock');

export const brain: Brain = shareReviews(isMock ? createMockBrain() : createBrain());

export const session: Session = createSession({ brain });

// While developing: a new version of this module would play on next to the old one, for the same money. So the page starts afresh.
import.meta.hot?.accept(() => location.reload());
