import { describe, expect, it } from 'vitest';
import { decision, hand } from '@/ui/progress/testHands';
import { groupByDay } from './days';
import { ending, isQuiet, nameWithoutGrade, worstGrade } from './reading';

const flags = { ...hand().flags, vpip: true, sawFlop: true };
const FLOP = [0, 5, 10];

describe('a hand that nobody has reviewed yet', () => {
  const lost = hand({ flags, board: FLOP, net: -1200, reviewed: false });

  it('says so, and stands out from the easy ones', () => {
    expect(nameWithoutGrade(lost)).toBe('Not reviewed yet');
    expect(worstGrade(lost)).toBeNull();
    expect(isQuiet(lost)).toBe(false);
    expect(groupByDay([lost])[0].blocks[0].quiet).toBe(0);
  });

  it('claims only what the cards and the chips show', () => {
    expect(ending(lost)).toBe('Folded');
    expect(ending({ ...lost, net: 800 })).toBe('Won on the flop');
    expect(ending({ ...lost, flags: { ...flags, wentToShowdown: true } })).toBe('Lost at showdown');
  });
});

describe('a hand without a decision', () => {
  it('came to the player when everyone folded', () => {
    const walk = hand({ net: 100 });
    expect([nameWithoutGrade(walk), ending(walk)]).toEqual(['Everyone folded', 'Everyone folded']);
    expect(isQuiet(walk)).toBe(true);
  });

  it('may also have been left at the first one', () => {
    const left = hand({ net: -200 });
    expect([nameWithoutGrade(left), ending(left)]).toEqual(['No decision', 'Folded']);
  });

  it('may be all-in from the blinds', () => {
    const allIn = hand({ net: 300, board: [...FLOP, 20, 30], flags: { ...flags, vpip: false, wentToShowdown: true, wonShowdown: true } });
    expect([nameWithoutGrade(allIn), ending(allIn)]).toEqual(['No decision', 'Won at showdown']);
  });
});

it('a reviewed hand ends where the player gave it up, or with what it won', () => {
  const played = (did: 'fold' | 'aggressive', net: number) => hand({ flags, board: FLOP, net, decisions: [decision({}), decision({ street: 1, did })] });
  expect(ending(played('fold', -500))).toBe('Folded on the flop');
  expect(ending(played('aggressive', 500))).toBe('Won on the flop');
  expect(ending(played('aggressive', -500))).toBe('Folded');
});
