/** The headline of the advice against these very players: the play in a few words, with the reason where the numbers give one. */
import type { OptionFacts } from '@/brain/types';
import { bet, isBehind, isLimp, type Comparison, type Difference } from './differences';
import { optionClass } from './facts';
import { EAGER } from './people';
import { betWord, playing } from './phrases';
import { capital } from './words';

const winsWhenCalled = (o: OptionFacts): boolean => (o.response?.equityWhenCalled ?? 0) >= 0.5;

const sizeOf = (mine: OptionFacts, than: OptionFacts): string => (mine.action.to > than.action.to ? 'bigger' : 'smaller');

/** "Fold: they have it", "Leave out the bluff", "Bet bigger" */
export function headlineOf({ s, real, players, play, other }: Comparison, why: Difference | null): string {
  const [mine, than] = [real.options[play], real.options[other]];
  const isAbout = (about: Difference['about'], isMore: boolean): boolean => why?.about === about && why.isMore === isMore;

  switch (optionClass(mine)) {
    case 'fold':
      if (isAbout('hands', false)) return 'Fold: they have it';
      if (isAbout('calls', false)) return 'Fold: better hands call';
      if (isAbout('folds', false)) return s.facts.spot === 'open' ? 'Fold: they will call' : 'Leave out the bluff';
      return 'Let it go';
    case 'passive':
      if (s.facing) {
        if (optionClass(than) === 'aggressive') return 'Just call';
        const isBluffer = !isLimp(s) && players.some(({ seat, style }) => seat === s.facts.bettor && EAGER.has(style));
        return isAbout('hands', true) && isBluffer ? `Call: they ${bet(s)} too often` : 'Worth a call';
      }
      if (isAbout('folds', false) && !winsWhenCalled(than)) return 'Leave out the bluff';
      if (isAbout('calls', false)) return 'Check: better hands call';
      if (isAbout('hands', false)) return 'Slow down';
      return isAbout('later', true) && real.equity >= 0.5 && players.some(({ style }) => EAGER.has(style)) ? 'Let them bet' : 'Just check';
    case 'aggressive': {
      if (mine.allIn) return 'Go all-in';
      const verb = capital(betWord(s));
      if (optionClass(than) === 'aggressive') return `${verb} ${sizeOf(mine, than)}`;
      if (isAbout('folds', true)) {
        if (s.facts.spot !== 'open') return `${verb}: they fold too often`;
        return s.facts.position === 'SB' ? 'Steal the big blind' : 'Steal the blinds';
      }
      if (winsWhenCalled(mine)) return s.level === 'beginner' ? `${verb}: worse hands call` : `${verb} for value`;
      return `Worth a ${betWord(s)}`;
    }
  }
}

/** The advice again, for whoever has done it. "Bet bigger" would ask them for even more. */
export function headlineAfter(c: Comparison, advised: string): string {
  const [mine, than] = [c.real.options[c.play], c.real.options[c.other]];
  const isAboutSize = !mine.allIn && optionClass(mine) === 'aggressive' && optionClass(than) === 'aggressive';
  return isAboutSize ? `Right to ${betWord(c.s)} ${sizeOf(mine, than)}` : advised;
}

export const evenHeadline = (c: Comparison): string => {
  if (isBehind(c)) return 'No clear mistake here';
  const { s, real, play, other } = c;
  const [mine, than] = [real.options[play], real.options[other]].map(optionClass);
  return mine === than ? 'This size works here too' : `About as good as ${playing(s, than)}`;
};

/** "Still a call", "Still the bigger bet": the advice of balanced play holds. */
export function sameAdvice({ s, real, play, other }: Comparison): string {
  const [mine, than] = [real.options[play], real.options[other]];
  switch (optionClass(mine)) {
    case 'fold':
      return 'Still a fold';
    case 'passive':
      return s.facing ? 'Still a call' : 'Still a check';
    case 'aggressive':
      if (optionClass(than) === 'aggressive') return `Still the ${sizeOf(mine, than)} ${betWord(s)}`;
      return mine.allIn ? 'Still an all-in' : `Still a ${betWord(s)}`;
  }
}
