import { describe, expect, it } from 'vitest';
import { sampleHands } from '@/coach/sampleHands';
import { routeHref } from '@/ui/kit/router';
import { hand, hands as made } from '@/ui/progress/testHands';
import { leakDecision } from './leakHands';
import { dayTotal, leakTitle, listingOf, neighboursOf } from './listing';
import type { Listing } from './listing';

const summaries = sampleHands(1500, 3, () => ({ missesCbets: 0.8 }));
const href = ({ hands, routeOf }: Listing, at = 0): string => routeHref(routeOf(hands[at]));

describe('listingOf', () => {
  it('the newest hand comes first, and the address of a hand remembers the list it was opened from', () => {
    const all = listingOf(summaries, {});
    expect(all.hands[0]).toBe(summaries.at(-1));
    expect(href(all)).toBe(`#hands/${all.hands[0].id}`);
    const mistakes = listingOf(summaries, { filter: 'mistakes' });
    expect(href(mistakes)).toBe(`#hands/${mistakes.hands[0].id}?filter=mistakes`);
  });

  it('what makes no sense in the address is ignored', () => {
    expect(listingOf(summaries, { filter: 'nonsense', leak: 'none' })).toMatchObject({ leak: null, filter: 'all' });
  });

  it('the hands of a leak open at the decision that shows it', () => {
    const listing = listingOf(summaries, { leak: 'cbet-missed', last: '1000' });
    const { hands, leak } = listing;
    expect(leak).toBe('cbet-missed');
    expect(hands.length).toBeGreaterThan(5);
    expect(hands.length).toBeLessThan(listingOf(summaries, { leak: 'cbet-missed' }).hands.length);
    expect(href(listing)).toBe(`#hands/${hands[0].id}?leak=cbet-missed&last=1000&d=${leakDecision('cbet-missed', hands[0])}`);
    expect(hands.every((h) => leakDecision('cbet-missed', h) >= 0)).toBe(true);
  });

  it('a leak has its name from the coach, as long as the coach sees it', () => {
    expect(leakTitle(summaries, 'cbet-missed', undefined)).toBe('Missing continuation bets');
    expect(leakTitle([hand()], 'cbet-missed', undefined)).toBeNull();
  });

  it('a leak keeps its name when hands wait for their review', () => {
    const unreviewed = made(40 * summaries.length, () => ({ reviewed: false }));
    expect(leakTitle([...summaries, ...unreviewed], 'cbet-missed', undefined)).toBe('Missing continuation bets');
  });

  it('a hand knows its neighbours in the list it was opened from', () => {
    const played = made(4, (i) => ({ practice: i === 2 }));
    const [oldest, middle, practice, newest] = played;
    const all = listingOf(played, {});
    const route = (id: string) => ({ screen: 'hands', id, query: {} });
    expect(neighboursOf(all, middle.id)).toEqual({ newer: route(newest.id), older: route(oldest.id) });
    expect(neighboursOf(all, newest.id)?.newer).toBeNull();
    expect(neighboursOf(all, practice.id)).toBeNull();
  });

  it('a day adds up what the list is about', () => {
    const day = [hand({ net: 1000, lossBb: 1.5 }), hand({ net: -400, lossBb: 0.5 })];
    expect(dayTotal({ leak: null, filter: 'all' }, day, 'bb')).toBe('2 hands · +3\u00a0bb');
    expect(dayTotal({ leak: null, filter: 'all' }, day, 'money')).toBe('2 hands · +$6');
    expect(dayTotal({ leak: null, filter: 'mistakes' }, day, 'bb')).toBe('2\u00a0bb given up');
    expect(dayTotal({ leak: null, filter: 'practice' }, day, 'bb')).toBe('2 hands');
  });

  it('chips from a table with friends are in no sum, but what was given up there is', () => {
    const friendly = hand({ net: 9000, lossBb: 1, friends: true });
    const day = [hand({ net: 1000 }), friendly];
    expect(dayTotal({ leak: null, filter: 'all' }, day, 'bb')).toBe('2 hands, 1 with friends · +5\u00a0bb');
    expect(dayTotal({ leak: null, filter: 'all' }, [friendly], 'bb')).toBe('1 hand with friends');
    expect(dayTotal({ leak: null, filter: 'mistakes' }, day, 'bb')).toBe('1\u00a0bb given up');
  });
});
