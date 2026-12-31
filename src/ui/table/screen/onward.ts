/** The way on at a table with friends: nobody can deal the next hand alone, so it takes a little more than one button. */
import type { Company } from '@/game/types';
import { canDeal, listed, meIn } from '@/ui/friends/words';

export type Onward =
  /** The player can say that they have seen enough. */
  | { readonly kind: 'next' }
  /** They have let a turn pass, and the others play on without them. */
  | { readonly kind: 'away' }
  /** They have said it, and somebody else has not. */
  | { readonly kind: 'wait'; readonly words: string; readonly canHurry: boolean };

export function onwardIn(company: Company): Onward {
  const me = meIn(company);
  if (me?.place === 'away') return { kind: 'away' };
  if (me?.place === 'next') return { kind: 'wait', words: 'You are in from the next hand', canHurry: false };
  if (!company.isReady) return { kind: 'next' };
  const { waitingFor } = company;
  if (waitingFor.length > 0) return { kind: 'wait', words: `Waiting for ${listed(waitingFor, 2)}`, canHurry: company.isConnected && (me?.isHost ?? false) };
  return { kind: 'wait', words: canDeal(company) ? 'The next hand is coming' : isAlone(company) ? 'Waiting for a friend to join' : 'Waiting for the others to come back', canHurry: false };
}

const isAlone = ({ people }: Company): boolean => people.every(({ isMe, isBot }) => isMe || isBot);
