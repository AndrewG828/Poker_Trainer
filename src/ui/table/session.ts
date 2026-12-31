import { createContext, use } from 'react';
import { session } from '@/game/app';
import type { Session } from '@/game/types';

/** What runs the table on screen: the table for one, unless friends are sitting at it. */
export const SessionContext = createContext<Session>(session);

export const useSession = (): Session => use(SessionContext);
