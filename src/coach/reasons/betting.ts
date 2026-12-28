/** Nobody has bet yet: bet or check. */
import {
  equityOfFolders,
  equityWhenCalled,
  evenShare,
  getsEnoughFolds,
  hasCardsToCome,
  isBluff,
  isDraw,
  isStrongDraw,
  isMade,
  isPreflop,
  isRiver,
  isShaky,
  isWorthThePot,
  lacksFolds,
  volatility,
} from '../conditions';
import {
  average,
  byLevel,
  chance,
  cost,
  folds,
  foldsGot,
  foldsNeeded,
  isVisible,
  lead,
  made,
  oftenInRange,
  opponent,
  stakes,
  staysIn,
  staysInShare,
  theBet,
  theirHands,
  winsWhenCalled,
} from '../phrases';
import { potShare, pureBluffFolds, type Spot } from '../spot';
import { capital, count, counted, percent } from '../words';
import type { Template } from './template';

/** Betting was an option and its consequences are known. */
const canBet = (s: Spot): boolean => !s.facing && !isPreflop(s) && s.bet !== null && s.folds !== null;

const isFlopRaiser = (s: Spot): boolean => s.facts.street === 1 && s.facts.initiative;

/** Three points of the pot, or of a range: less is no advantage worth a sentence. */
const CLEARLY = 0.03;

/** The only opponent clearly holds more of the very strong hands. With several players the facts do not compare them all. */
const facesNutEdge = ({ solo, facts: { nuts } }: Spot): boolean => solo && nuts.villain >= nuts.hero + CLEARLY;

/** The other side clearly wins more than its fair share. */
const facesRangeEdge = (s: Spot): boolean => s.facts.rangeEquity <= evenShare(s) - CLEARLY;

/**
 * Would the bluff still pay without the hero's cards in the way? They count as
 * the reason only if at least half of the margin comes from them.
 */
function blockersDecide(s: Spot): boolean {
  if (!s.solo || !s.folds || s.facts.blockers.value < 0.05) return false;
  const { folds: got, needed } = s.folds;
  const staying = (1 - got) / (1 - s.facts.blockers.value);
  const without = got / (got + staying);
  return without - needed <= (got - needed) / 2;
}

/** "you beat 62% of the hands that do", or before the river "you win 62% against them" */
const resultWhenCalled = (s: Spot): string =>
  isRiver(s) ? `you beat ${winsWhenCalled(s)} of the hands that do` : `you win ${winsWhenCalled(s)} when that happens`;

const theBluff = (s: Spot): string => (isBluff(s) ? 'Good bluff' : 'Good bet');

/** In cents: what the hands that fold to the bet would still have won of the pot. */
const takenAway = (s: Spot): number => (s.folds?.folds ?? 0) * equityOfFolders(s) * s.facts.pot;

export const BETTING: readonly Template[] = [
  {
    id: 'SLOWPLAY_BAD',
    goodId: 'FAST_PLAY',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    // Close to 100% neither the lead nor the bet is in danger.
    when: (s) => canBet(s) && isMade(s) && isShaky(s) && s.had >= 0.75 && s.had < 0.95,
    headline: () => 'Strong hand, shaky board: bet',
    body: (s) => {
      const change = percent(volatility(s));
      return [
        lead(s, 'Good bet', `this board changes with ${change} of the next cards. Bet now, while worse hands still pay${s.mode === 'correct' ? `; checking gives up ${cost(s)}` : ''}.`),
        lead(s, 'Good bet', `you are far ahead with ${chance(s)}, but this board changes with ${change} of the next cards. That can cost you the lead or the action.`),
      ];
    },
    terms: ['protection', 'value-bet'],
    topics: ['next', 'folds'],
  },
  {
    id: 'VALUE_MISSED',
    goodId: 'VALUE_BET',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) => canBet(s) && equityWhenCalled(s) >= 0.6,
    headline: () => 'Strong hand: bet',
    body: (s) => {
      const often = `${staysInShare(s)} of the time`;
      if (s.mode === 'correct') {
        return [
          `${capital(staysIn(s))} ${often} against ${theBet(s, s.bet)}, and ${resultWhenCalled(s)}.${stakes(s)}`,
          `Worse hands pay you here: ${theBet(s, s.bet)} gets action ${often}, and you win ${winsWhenCalled(s)} then.${stakes(s)}`,
        ];
      }
      return [
        lead(s, s.level === 'beginner' ? 'Good bet' : 'Good value bet', `${staysIn(s)} ${often}, and ${resultWhenCalled(s)}.${stakes(s)}`),
        lead(s, 'Good bet', `with ${made(s)} you want action. You get it ${often}, and you win ${winsWhenCalled(s)} when you do.`),
      ];
    },
    terms: ['value-bet'],
    topics: ['folds'],
  },
  {
    id: 'THIN_VALUE',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    // "More than half" has to be true in the whole points a text prints.
    when: (s) => canBet(s) && isRiver(s) && equityWhenCalled(s) >= 0.505,
    headline: (s) => (s.level === 'beginner' ? 'Just good enough to bet' : 'Thin value: bet'),
    body: (s) => [
      lead(s, 'Good bet', `you beat ${winsWhenCalled(s)} of the hands that call. On the river anything over half makes a bet pay.${stakes(s)}`),
      lead(s, 'Good bet', `when ${staysIn(s)}, you still win ${winsWhenCalled(s)} of the time, and more than half is enough on the river.${stakes(s)}`),
    ],
    terms: ['value-bet'],
    topics: ['folds'],
  },
  {
    id: 'PROTECTION',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      canBet(s) && !isWorthThePot(s) && hasCardsToCome(s) && s.had >= 0.6 && s.ahead >= 0.5 && equityOfFolders(s) >= 0.2 && isVisible(s, takenAway(s)),
    headline: () => 'Ahead but vulnerable: bet',
    body: (s) => [
      lead(s, 'Good bet', `you are ahead, but the hands that fold still had ${percent(equityOfFolders(s))} to beat you. Making them give up is worth about ${average(s, takenAway(s))}.`),
      lead(s, 'Good bet', `${folds(s)} ${foldsGot(s)} of the time, and those hands would still have beaten you ${percent(equityOfFolders(s))} of the time.${stakes(s)}`),
    ],
    terms: ['protection'],
    topics: ['folds', 'next'],
  },
  {
    id: 'SEMIBLUFF_MISSED',
    goodId: 'SEMIBLUFF',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) => canBet(s) && isDraw(s) && getsEnoughFolds(s),
    headline: (s) => (s.level === 'beginner' ? 'Good draw to bet with' : 'Semi-bluff: bet'),
    body: (s) => {
      const folding = `${folds(s)} ${foldsGot(s)} of the time`;
      const wins = `you still win ${winsWhenCalled(s)} when called`;
      const twoWays = lead(s, 'Good bet', `there are two ways to win, because ${folding} and your draw still wins ${winsWhenCalled(s)} when called.${stakes(s)}`);
      if ((s.folds?.needed ?? 0) < 0.01) {
        return byLevel(s, {
          standard: [lead(s, 'Good bet', `${wins}, so ${theBet(s, s.bet)} needs no folds to beat checking. ${capital(folding)} on top of that.`), twoWays],
          expert: [
            lead(s, 'Good semi-bluff', `with ${winsWhenCalled(s)} equity when called, ${theBet(s, s.bet)} beats checking without any folds. You get ${foldsGot(s)} on top.${stakes(s)}`),
            lead(s, 'Good semi-bluff', `fold equity of ${foldsGot(s)} comes on top of ${winsWhenCalled(s)} equity when called.${stakes(s)}`),
          ],
        });
      }
      return byLevel(s, {
        standard: [
          lead(s, 'Good bet', `${wins}, so ${foldsNeeded(s)} folds are enough to beat checking. ${capital(folding)}.`),
          twoWays,
        ],
        expert: [
          lead(s, 'Good semi-bluff', `with ${winsWhenCalled(s)} equity when called, betting beats checking from ${foldsNeeded(s)} folds. You get ${foldsGot(s)}.${stakes(s)}`),
          lead(s, 'Good semi-bluff', `you get ${foldsGot(s)} fold equity against ${foldsNeeded(s)} needed, plus ${winsWhenCalled(s)} equity when called.${stakes(s)}`),
        ],
      });
    },
    terms: ['semi-bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'CBET_MISSED',
    goodId: 'CBET',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) => isFlopRaiser(s) && canBet(s) && s.facts.rangeEquity >= 0.54 && s.range.aggressive >= 0.7,
    headline: () => 'Your board: keep betting',
    body: (s) => {
      const share = percent(s.facts.rangeEquity);
      const strong = s.solo && s.facts.nuts.hero >= s.facts.nuts.villain + CLEARLY ? ' and more of the very strong hands' : '';
      const size = s.bet && potShare(s.facts, s.bet) <= 0.4 ? 'A small bet' : 'A bet';
      const often = oftenInRange(s, 'aggressive');
      return byLevel(s, {
        beginner: [
          lead(s, 'Good bet', `this flop suits the hands you raised with, which win ${share} on average. ${size} works with most of them.`),
          lead(s, 'Good bet', `you raised before the flop, and on this board your hands win ${share} on average.${stakes(s)}`),
        ],
        standard: [
          lead(s, 'Good bet', `this board favours your range, which wins ${share}${strong ? ' and holds more of the very strong hands' : ''}. Balanced play bets ${often} of it.`),
          lead(s, 'Good bet', `your range wins ${share} here, so balanced play bets ${often} of it.${stakes(s)}`),
        ],
        expert: [
          lead(s, 'Good c-bet', `you have the range advantage, ${share} equity${strong}. Balanced play bets ${often} of the range here.`),
          lead(s, 'Good c-bet', `with ${share} range equity this is a high-frequency c-bet, right for ${often} of all hands.${stakes(s)}`),
        ],
      });
    },
    terms: ['range-advantage', 'continuation-bet'],
    topics: ['range'],
  },
  {
    id: 'GOOD_BLUFF',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      canBet(s) && s.quietShare < 0.1 && equityWhenCalled(s) < 0.4 && getsEnoughFolds(s) && blockersDecide(s),
    headline: () => 'Good hand to bluff with',
    body: (s) => {
      const blocked = percent(s.facts.blockers.value);
      const folding = `${folds(s)} ${foldsGot(s)} of the time`;
      const wins = s.had < 0.1 ? 'almost never wins a showdown' : 'wins very little by checking';
      return byLevel(s, {
        beginner: [
          lead(s, 'Good bluff', `this hand ${wins}. Your cards also make a strong hand less likely on the other side, and ${folding}.`),
          lead(s, 'Good bluff', `${folding} and ${foldsNeeded(s)} is enough. The cards in your hand are missing from ${theirHands(s)}, mostly from the strong ones.`),
        ],
        standard: [
          lead(s, 'Good bluff', `this hand ${wins}, and you hold cards that ${opponent(s)}'s strong hands need. That makes a call less likely.`),
          lead(s, 'Good bluff', `${folding} when ${foldsNeeded(s)} is enough. Your cards help: with them in your hand, fewer strong hands are possible on the other side.`),
        ],
        expert: [
          lead(s, 'Good bluff', `this hand ${wins}, and your cards block ${blocked} more of ${opponent(s)}'s strong hands than of the rest.`),
          lead(s, 'Good bluff', `${folding} when ${foldsNeeded(s)} is enough. Your blockers help: they take out ${blocked} more of the strong hands than of the weak ones.`),
        ],
      });
    },
    terms: ['bluff', 'blockers'],
    topics: ['folds', 'blockers'],
  },
  {
    id: 'PROBE',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) =>
      canBet(s) &&
      s.facts.street >= 2 &&
      s.facts.spot === 'first-to-act' &&
      !s.facts.initiative &&
      s.solo &&
      s.hand.aggressive >= 0.5 &&
      s.facts.nuts.villain <= 0.05 &&
      getsEnoughFolds(s),
    headline: () => 'Weak opposition: bet',
    body: (s) => {
      const strong = percent(s.facts.nuts.villain);
      return [
        lead(s, 'Good bet', `${opponent(s)} is rarely strong here, only ${strong} of the time. ${capital(theBet(s, s.bet))} needs ${foldsNeeded(s)} folds and gets ${foldsGot(s)}.`),
        lead(s, 'Good bet', `only ${strong} of ${theirHands(s)} are very strong on this board. ${capital(theBet(s, s.bet))} needs ${foldsNeeded(s)} folds and gets ${foldsGot(s)}.`),
      ];
    },
    terms: ['fold-equity', 'nut-advantage'],
    topics: ['folds', 'makeup'],
  },
  {
    id: 'BLUFF_WORKS',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) => canBet(s) && equityWhenCalled(s) < 0.5 && (s.folds?.needed ?? 0) > 0 && getsEnoughFolds(s),
    headline: () => 'Enough folds: bet',
    body: (s) => [
      lead(s, theBluff(s), `${theBet(s, s.bet)} needs ${foldsNeeded(s)} folds to beat checking, and ${folds(s)} ${foldsGot(s)} of the time.${stakes(s)}`),
      lead(s, theBluff(s), `checking ${s.quietShare < 0.05 ? 'wins next to nothing' : `is worth ${percent(s.quietShare)} of the pot`}. ${capital(theBet(s, s.bet))} does better as soon as it gets ${foldsNeeded(s)} folds, and ${folds(s)} ${foldsGot(s)} of the time.`),
    ],
    terms: ['bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'BET_BOTH_WAYS',
    play: 'aggressive',
    fixes: ['passive'],
    praises: true,
    when: (s) => canBet(s) && equityWhenCalled(s) >= 0.5 && (s.folds?.needed ?? 0) > 0 && getsEnoughFolds(s),
    headline: () => 'Good either way: bet',
    body: (s) => [
      lead(s, 'Good bet', `${folds(s)} ${foldsGot(s)} of the time when ${foldsNeeded(s)} is enough, and when called you win ${winsWhenCalled(s)}.${stakes(s)}`),
      lead(s, 'Good bet', `both answers suit you. You win ${winsWhenCalled(s)} when called, and ${folds(s)} ${foldsGot(s)} of the time, more than the ${foldsNeeded(s)} it takes.${stakes(s)}`),
    ],
    terms: ['value-bet', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'MULTIWAY_BLUFF',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) =>
      canBet(s) && s.facts.opponents >= 2 && isBluff(s) && s.had < 0.25 && equityWhenCalled(s) < 0.4 && lacksFolds(s),
    headline: () => 'Too many players to bluff',
    body: (s) => {
      const need = s.mode === 'correct' ? 'you needed' : 'you would need';
      const all = s.facts.opponents === 2 ? 'Both' : `All ${count(s.facts.opponents)}`;
      return [
        lead(s, 'Good check', `everyone has to fold for a bluff to work. ${all} do so only ${foldsGot(s)} of the time, and ${need} ${foldsNeeded(s)}.`),
        lead(s, 'Good check', `a bluff has to get past ${counted(s.facts.opponents, 'player')} at once. ${all} fold only ${foldsGot(s)} of the time, and it takes ${foldsNeeded(s)}.`),
      ];
    },
    terms: ['bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'TOO_THIN',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) => canBet(s) && isRiver(s) && equityWhenCalled(s) < 0.5 && s.had >= 0.3 && lacksFolds(s),
    headline: () => 'Mostly better hands call: check',
    body: (s) => {
      const call = s.mode === 'correct' ? 'call' : 'would call a bet';
      const [called, had] = [winsWhenCalled(s), chance(s)];
      // Whoever still has somebody behind has not reached the showdown yet.
      return s.facts.behind === 0
        ? [
            lead(s, 'Good check', `you beat only ${called} of the hands that ${call}. Take the free showdown, which you win ${had} of the time.`),
            lead(s, 'Good check', `a bet mostly gets called by better hands, and then you win ${called}, against ${had} at a free showdown.${stakes(s)}`),
          ]
        : [
            lead(s, 'Good check', `you beat only ${called} of the hands that ${call}. If nobody bets, you win ${had} of the time.`),
            lead(s, 'Good check', `a bet mostly gets called by better hands, and then you win ${called}, against ${had} if nobody bets.${stakes(s)}`),
          ];
    },
    terms: ['value-bet', 'pot-control'],
    topics: ['folds', 'price'],
  },
  {
    id: 'BLUFF_WITH_SHOWDOWN',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) =>
      canBet(s) &&
      s.quietShare >= 0.2 &&
      s.quietShare < 0.6 &&
      equityWhenCalled(s) < 0.4 &&
      lacksFolds(s) &&
      s.bet !== null &&
      (s.folds?.needed ?? 0) > pureBluffFolds(potShare(s.facts, s.bet)),
    headline: () => 'Some value already: check',
    body: (s) => {
      const pure = percent(pureBluffFolds(s.bet ? potShare(s.facts, s.bet) : 0));
      const quiet = percent(s.quietShare);
      return [
        lead(s, 'Good check', `checking is already worth ${quiet} of the pot. That raises the bar: ${theBet(s, s.bet)} has to work ${foldsNeeded(s)} of the time, not ${pure}, and ${folds(s)} ${foldsGot(s)}.`),
        lead(s, 'Good check', `this hand is worth ${quiet} of the pot without a bet. Turned into a bluff it needs ${foldsNeeded(s)} folds and gets ${foldsGot(s)}.`),
      ];
    },
    terms: ['bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'BLUFF_NO_FOLDS',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) => canBet(s) && s.had < 0.5 && equityWhenCalled(s) < 0.4 && lacksFolds(s),
    headline: (s) => (isBluff(s) ? 'Too few folds to bluff' : 'Too few folds to bet'),
    body: (s) => {
      const bet = theBet(s, s.bet);
      const asBluff = isBluff(s) ? ' as a bluff' : '';
      const has = s.mode === 'correct' ? 'has' : 'would have';
      return byLevel(s, {
        standard: [
          lead(s, 'Good check', `${bet}${asBluff} ${has} to work ${foldsNeeded(s)} of the time, and ${folds(s)} only ${foldsGot(s)}.${stakes(s)}`),
          lead(s, 'Good check', `${folds(s)} only ${foldsGot(s)} of the time here, and ${bet}${asBluff} needs ${foldsNeeded(s)}.${stakes(s)}`),
        ],
        expert: [
          lead(s, 'Good check', `${bet} needs ${foldsNeeded(s)} fold equity and gets ${foldsGot(s)}.${stakes(s)}`),
          lead(s, 'Good check', `${folds(s)} only ${foldsGot(s)}, short of the ${foldsNeeded(s)} ${bet} needs.${stakes(s)}`),
        ],
      });
    },
    terms: ['bluff', 'fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'TRAP',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) =>
      canBet(s) &&
      s.had >= 0.85 &&
      (s.folds?.folds ?? 0) >= 0.35 &&
      (s.facts.next?.danger ?? 0) <= 0.1 &&
      (isRiver(s) ? !s.facts.inPosition : true),
    headline: (s) => (isRiver(s) ? 'Far ahead: let them bet' : 'Far ahead: let them catch up'),
    body: (s) => {
      const chases = `${theBet(s, s.bet)} makes ${s.solo ? opponent(s) : 'everyone'} fold ${foldsGot(s)} of the time`;
      return isRiver(s)
        ? [
            lead(s, 'Good check', `you win ${chance(s)} of the time, and ${chases}. A check gives the weaker hands a chance to bet.${stakes(s)}`),
          ]
        : [
            lead(s, 'Good check', `with ${chance(s)} you have little to fear from the next card, and ${chases}. A check keeps the weaker hands in.`),
            lead(s, 'Good check', `${chases}, and those are the hands that could still pay you later. You are far enough ahead to wait: ${chance(s)}.`),
          ];
    },
    terms: ['value-bet'],
    topics: ['folds', 'next'],
  },
  {
    id: 'DRAW_CHECK',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    // Nobody can raise an all-in. There the folds have to be missing.
    when: (s) =>
      canBet(s) && isStrongDraw(s) && s.had >= 0.3 && (s.bet?.allIn ? lacksFolds(s) : (s.bet?.response?.raise ?? 0) >= 0.08),
    headline: (s) => (s.facts.behind > 0 ? 'Strong draw: check' : 'Strong draw: take the card'),
    body: (s) => {
      if (s.bet?.allIn) {
        return [lead(s, 'Good check', `an all-in needs ${foldsNeeded(s)} folds and gets ${foldsGot(s)}, and when called this draw wins only ${winsWhenCalled(s)}. A check keeps a hand in play that has ${chance(s)} to win.`)];
      }
      const raises = percent(s.bet?.response?.raise ?? 0);
      const who = s.solo ? `${opponent(s)} raises` : 'someone raises';
      const expensive = lead(s, 'Good check', `after a bet ${who} ${raises} of the time, and then the next card gets expensive. A check keeps the pot small with a hand that has ${chance(s)} to win.`);
      // The next card is only free when nobody is left to bet.
      if (s.facts.behind > 0) return [expensive, lead(s, 'Good check', `this draw has ${chance(s)} to win and wants to see the next card cheaply. After a bet ${who} ${raises} of the time.`)];
      return [
        lead(s, 'Good check', `a check sees the next card for free. After a bet ${who} ${raises} of the time, and this hand still has ${chance(s)} to win.`),
        expensive,
      ];
    },
    terms: ['semi-bluff'],
    topics: ['folds', 'next'],
  },
  {
    id: 'POT_CONTROL',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) =>
      canBet(s) && s.had >= 0.45 && s.had < 0.85 && equityWhenCalled(s) < 0.6 && s.had - equityWhenCalled(s) >= 0.08,
    headline: () => 'Medium hand: keep it small',
    body: (s) => {
      const change = `${chance(s)} becomes ${winsWhenCalled(s)} when called`;
      return equityWhenCalled(s) < 0.5
        ? [
            lead(s, 'Good check', `a bet folds the hands you beat and gets called by the ones that beat you, so ${change}. Check and keep the pot small.`),
            lead(s, 'Good check', `with ${made(s)} a bet mostly gets action from better hands, so ${change}.${stakes(s)}`),
          ]
        : [
            lead(s, 'Good check', `a bet mostly folds hands you already beat, so ${change}. With ${made(s)} a small pot is good enough.`),
            lead(s, 'Good check', `${made(s)} is good, but a bet drives out the weaker hands, so ${change}.${stakes(s)}`),
          ];
    },
    terms: ['pot-control'],
    topics: ['folds'],
  },
  {
    id: 'CBET_BAD_BOARD',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) =>
      isFlopRaiser(s) &&
      canBet(s) &&
      s.range.passive >= 0.6 &&
      (facesRangeEdge(s) || facesNutEdge(s)),
    headline: () => 'Not your board: check',
    body: (s) => {
      const who = s.solo ? opponent(s) : 'the others';
      const often = oftenInRange(s, 'passive');
      const share = percent(s.facts.rangeEquity);
      const why = facesNutEdge(s)
        ? `${percent(s.facts.nuts.villain)} of ${theirHands(s)} are big favourites, against ${percent(s.facts.nuts.hero)} of yours`
        : `all your hands together win only ${share}`;
      return byLevel(s, {
        beginner: [
          lead(s, 'Good check', `this flop suits ${who} better, because ${why}. Check more often here.`),
          lead(s, 'Good check', `you raised before the flop, but this board helps ${who} more, because ${why}.${stakes(s)}`),
        ],
        standard: [
          lead(s, 'Good check', `this flop suits ${who} better, because ${why}. Balanced play checks ${often} of the time.`),
          lead(s, 'Good check', `you raised before the flop, but this board helps ${who} more, because ${why}.${stakes(s)}`),
        ],
        expert: [
          lead(s, 'Good check', `this is a poor board for a c-bet, because ${why}. Balanced play checks ${often} of the range.`),
          lead(s, 'Good check', `balanced play checks ${often} of the range instead of c-betting, because ${why}.${stakes(s)}`),
        ],
      });
    },
    terms: ['nut-advantage', 'continuation-bet'],
    topics: ['range'],
  },
  {
    id: 'DONK',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) =>
      canBet(s) &&
      s.facts.spot === 'first-to-act' &&
      !s.facts.initiative &&
      !s.facts.inPosition &&
      s.range.passive >= 0.8 &&
      facesRangeEdge(s),
    headline: () => 'Check and let them bet',
    body: (s) => {
      const stronger = s.solo ? `${opponent(s)}'s hands are stronger on this board` : 'the others have the stronger hands on this board';
      const often = oftenInRange(s, 'passive');
      const share = percent(s.facts.rangeEquity);
      return byLevel(s, {
        beginner: [
          lead(s, 'Good check', `${stronger}, and yours win only ${share} on average. Check first and see what happens, as you would with almost every hand here.`),
          lead(s, 'Good check', `your hands win only ${share} on average here, so checking first is the rule.${stakes(s)}`),
        ],
        standard: [
          lead(s, 'Good check', `${stronger}, and your range wins only ${share}. Balanced play checks first ${often} of the time.`),
          lead(s, 'Good check', `with only ${share} for your range there is no reason to bet first, and balanced play checks ${often} of the time.${stakes(s)}`),
        ],
      });
    },
    terms: ['range-advantage', 'position'],
    topics: ['range', 'position'],
  },
  {
    // The same for a hand that is not far from a bet: worse hands do call, but not enough of them.
    id: 'BLUFF_NO_FOLDS',
    play: 'passive',
    fixes: ['aggressive'],
    praises: true,
    when: (s) => canBet(s) && equityWhenCalled(s) < 0.5 && lacksFolds(s),
    headline: () => 'Too few folds to bet',
    body: (s) => {
      const bet = theBet(s, s.bet);
      return [
        lead(s, 'Good check', `${bet} needs ${foldsNeeded(s)} folds to beat checking, and ${folds(s)} only ${foldsGot(s)} of the time.${stakes(s)}`),
        lead(s, 'Good check', `when ${bet} is called you win ${winsWhenCalled(s)}, so it needs ${foldsNeeded(s)} folds. It gets only ${foldsGot(s)}.`),
      ];
    },
    terms: ['fold-equity'],
    topics: ['folds'],
  },
  {
    id: 'BREAK_EVEN',
    play: null,
    fixes: [],
    praises: true,
    when: (s) => canBet(s) && !getsEnoughFolds(s) && !lacksFolds(s) && (s.folds?.needed ?? 0) > 0 && equityWhenCalled(s) < 0.5,
    headline: () => 'Bet or check: a close one',
    body: (s) => {
      const gets = foldsGot(s) === foldsNeeded(s) ? 'that is just what it gets' : `it gets ${foldsGot(s)}`;
      const even = `${foldsNeeded(s)} folds to beat checking, and ${gets}`;
      return s.did === 'aggressive'
        ? [
            `${capital(theBet(s, s.bet))} needs ${even}. Checking is worth about the same.`,
            `${capital(theBet(s, s.bet))} is worth about as much as a check: it needs ${foldsNeeded(s)} folds and gets ${foldsGot(s)}.`,
          ]
        : [
            `${capital(theBet(s, s.bet))} would need ${even}. Nothing is lost by checking.`,
            `Betting would earn no more than checking: it needs ${foldsNeeded(s)} folds and gets ${foldsGot(s)}.`,
          ];
    },
    terms: ['fold-equity'],
    topics: ['folds', 'options'],
  },
];
