/** Helpers for the tests of tables with friends. Not part of the app. */
import type { Company, Friend } from '@/game/types';
import { FIRST_SETUP } from '@/online/saved';

export const friend = (name: string, more: Partial<Friend> = {}): Friend => ({
  id: name.toLowerCase(),
  name,
  colors: ['#000', '#FFF'],
  isBot: false,
  isMe: false,
  isHost: false,
  place: 'seated',
  chips: 20_000,
  net: 0,
  ...more,
});

/** Ann has opened the table, and the player is Sam. */
export const company = (more: Partial<Company> = {}): Company => ({
  code: 'KXY42',
  setup: { ...FIRST_SETUP, players: 4 },
  people: [friend('Ann', { isHost: true }), friend('Sam', { isMe: true })],
  hasBegun: true,
  isConnected: true,
  isHostHere: true,
  isAsleep: false,
  isAnswering: false,
  isReady: false,
  waitingFor: [],
  nextAt: null,
  turnEndsAt: null,
  playedFor: null,
  ...more,
});
