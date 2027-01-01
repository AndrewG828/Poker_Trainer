/** What is said about tables with friends. */
import type { Company, Friend } from '@/game/types';
import type { Trouble } from '@/online/friends';
import type { FriendsSetup } from '@/online/protocol';

interface Message {
  readonly title: string;
  readonly text: string;
}

export const TROUBLES: Readonly<Record<Trouble, Message>> = {
  'no-lines': {
    title: 'No tables with friends here',
    text: 'This page has no server for them. Start the app with npm start on one computer and open its address on all devices.',
  },
  'no-way': { title: 'No connection', text: 'The table could not be reached. Check your network and try again.' },
  nobody: { title: 'Nobody deals at this table', text: 'Check the code. Whoever opened the table has to keep the page open, and tap it after a long break.' },
  'in-use': { title: 'Open in another tab', text: 'You already sit at this table in another tab. Go on there, or close it and try again.' },
  closed: { title: 'The table is closed', text: 'Whoever opened it has ended it. Hands you have played are in your history.' },
  removed: { title: 'You are off the table', text: 'Whoever opened it has taken you off. Hands you have played are in your history.' },
};

/** "Sam", "Sam and Ann", "Sam, Ann and 2 others" */
export function listed(names: readonly string[], most = 3): string {
  if (names.length < 2) return names[0] ?? '';
  if (names.length <= most) return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} others`;
}

export const hostOf = ({ people }: Company): Friend | undefined => people.find(({ isHost }) => isHost);
export const meIn = ({ people }: Company): Friend | undefined => people.find(({ isMe }) => isMe);

/** The one line that matters more than everything else while the table cannot go on. Null when it can. */
export function interruption(company: Company): string | null {
  if (company.isAsleep) return 'Paused after a long break. Tap to go on.';
  if (!company.isConnected) return 'Connecting again…';
  if (!company.isHostHere) return `${hostOf(company)?.name ?? 'The dealer'} is not connected. The table waits until they open or tap the page.`;
  return null;
}

const PLACES: Readonly<Record<Friend['place'], string | null>> = {
  seated: null,
  away: 'Away',
  gone: 'No connection',
  next: 'In from the next hand',
  waiting: 'Waits for a free seat',
};

/** What there is to say about somebody besides their name and their chips. Null when they simply play. */
export const placeOf = ({ place }: Friend): string | null => PLACES[place];

const isFriend = ({ isBot, place }: Friend): boolean => !isBot && place !== 'waiting';

/** Seats without a person. Bots sit there only for as long as nobody else comes. */
export const freeSeats = ({ people, setup }: Company): number => Math.max(0, setup.players - people.filter(isFriend).length);

/** Who sits down where nobody else does, once the cards are dealt. */
export function filling(company: Company): string {
  const free = freeSeats(company);
  if (free === 0) return 'Every seat is taken.';
  if (company.setup.bots !== 'none') return free === 1 ? 'A bot takes the free seat.' : `Bots take the ${free} free seats.`;
  return free === 1 ? 'One seat is still free.' : `${free} seats are still free.`;
}

/** "Ann and Sam are at the table". Empty while nobody else is there. */
export function whoIsHere({ people }: Company): string {
  const names = people.filter((person) => isFriend(person) && !person.isMe && person.place !== 'gone').map(({ name }) => name);
  return names.length === 0 ? '' : `${listed(names, names.length)} ${names.length === 1 ? 'is' : 'are'} at the table`;
}

/** Two are enough, and one of them may be a bot. */
export function canDeal(company: Company): boolean {
  const here = company.people.filter((person) => isFriend(person) && (person.place === 'seated' || person.place === 'next')).length;
  return here + (company.setup.bots === 'none' ? 0 : freeSeats(company)) >= 2;
}

export interface BotChoice {
  readonly value: FriendsSetup['bots'];
  readonly label: string;
  readonly text: string;
}

export const BOT_CHOICES: readonly BotChoice[] = [
  { value: 'none', label: 'Nobody', text: 'Only your friends play.' },
  { value: 'gto', label: 'Balanced bots', text: 'Close to perfect play that never changes.' },
  { value: 'mixed', label: 'Mixed bots', text: 'Strong players next to some with clear habits.' },
  { value: 'friendly', label: 'Friendly bots', text: 'Most repeat the same mistakes.' },
];
