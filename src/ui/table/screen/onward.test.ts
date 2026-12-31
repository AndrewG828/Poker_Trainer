import { expect, it } from 'vitest';
import { FIRST_SETUP } from '@/online/saved';
import { company, friend } from '@/ui/friends/testing';
import { onwardIn } from './onward';

const setup = { ...FIRST_SETUP, bots: 'none' as const };
const me = friend('Sam', { isMe: true, isHost: true });
const wordsWith = (...others: Parameters<typeof friend>[]) => {
  const onward = onwardIn(company({ setup, isReady: true, people: [me, ...others.map((other) => friend(...other))] }));
  return onward.kind === 'wait' && onward.words;
};

it('tells friends who may come back from friends who have left', () => {
  expect(wordsWith(['Ann', { place: 'gone' }])).toBe('Waiting for the others to come back');
  expect(wordsWith()).toBe('Waiting for a friend to join');
});

it('lets whoever deals hurry the others only while they can be reached', () => {
  const canHurry = (isConnected: boolean) => onwardIn(company({ people: [me, friend('Ann')], isReady: true, waitingFor: ['Ann'], isConnected }));
  expect([true, false].map(canHurry)).toMatchObject([{ canHurry: true }, { canHurry: false }]);
});
