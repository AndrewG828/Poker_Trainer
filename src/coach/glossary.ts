/** Poker words in plain language: what it means, and a tiny example. */
import type { TermKey } from './types';

export interface Term {
  readonly title: string;
  readonly text: string;
}

export const GLOSSARY: Readonly<Record<TermKey, Term>> = {
  equity: {
    title: 'Equity',
    text: 'Your share of the pot if all remaining cards were dealt now. Pocket aces against one random hand have about 85%.',
  },
  'pot-odds': {
    title: 'Pot odds',
    text: 'The price of a call: how often you have to win for it to pay. Calling 5 to win 15 takes 5 out of 20, which is 25%.',
  },
  'realised-equity': {
    title: 'Realised equity',
    text: 'The part of your win chance that turns into money once everyone has acted and later bets are played. A weak hand out of position often has 35% but plays like 25%, because it gets pushed out before the end.',
  },
  range: {
    title: 'Range',
    text: 'All the hands a player can have after what they did so far. Somebody who raises first from early position may hold pairs, big aces and suited kings, but never seven-two.',
  },
  'range-advantage': {
    title: 'Range advantage',
    text: 'All your possible hands together win more often than all of theirs. After you raised, an ace-high flop suits you better than the big blind, so you can bet often.',
  },
  'nut-advantage': {
    title: 'Nut advantage',
    text: 'You can have more of the very best hands than the other side. On a 6-5-4 flop the big blind has more straights than an early raiser, so the big bets belong to the big blind.',
  },
  'fold-equity': {
    title: 'Fold equity',
    text: 'What a bet earns because the others may give up. If they fold half the time, a bet of 10 into a pot of 10 breaks even without ever winning a showdown.',
  },
  mdf: {
    title: 'Minimum defence (MDF)',
    text: 'The share of hands you have to keep so that a bluff with any two cards does not pay. Against a bet of half the pot that is two hands out of three.',
  },
  spr: {
    title: 'Stack-to-pot ratio (SPR)',
    text: 'The money still behind, measured in pots. With 20 in the pot and 60 behind it is 3, and one good pair is often enough to play for everything.',
  },
  blockers: {
    title: 'Blockers',
    text: 'Cards in your hand that nobody else can have. If you hold the ace of spades, the best flush in spades is impossible for your opponent.',
  },
  'implied-odds': {
    title: 'Implied odds',
    text: 'Money you expect to win on later streets when your draw comes in. A small pair can call a raise because a set often wins a much bigger pot.',
  },
  'reverse-implied-odds': {
    title: 'Reverse implied odds',
    text: 'Money you lose on later streets because you hit and are still second best. King-jack that makes top pair often pays off ace-king.',
  },
  'value-bet': {
    title: 'Value bet',
    text: 'A bet that wants to be called, because worse hands call often enough. On the river it pays when you win more than half of the times you are called.',
  },
  bluff: {
    title: 'Bluff',
    text: 'A bet that wins when better hands fold. Betting half the pot has to work one time in three.',
  },
  'semi-bluff': {
    title: 'Semi-bluff',
    text: 'A bet with a hand that is behind now but can still become the best. A flush draw wins when they fold, and about one time in five on the next card when they do not.',
  },
  'bluff-catcher': {
    title: 'Bluff-catcher',
    text: 'A hand that beats bluffs and nothing else. Whether to call depends only on the price and on how often they bluff, not on how pretty the hand looks.',
  },
  protection: {
    title: 'Protection',
    text: 'A bet that makes hands fold that could still beat you. With tens on a 9-6-3 flop, a king-queen that folds gives up six cards that would have beaten you.',
  },
  'pot-control': {
    title: 'Pot control',
    text: 'Keeping the pot small with a medium hand by checking. Second pair is happy to reach a showdown for one bet, but not for three.',
  },
  'continuation-bet': {
    title: 'Continuation bet (c-bet)',
    text: 'The first bet on the flop by whoever raised last before it. It works best on boards that suit the raiser, such as king-seven-two.',
  },
  'three-bet': {
    title: '3-bet',
    text: 'The second raise before the flop. Somebody opens to 2.5 and you raise to 8: that is a 3-bet, the next raise would be a 4-bet.',
  },
  squeeze: {
    title: 'Squeeze',
    text: 'A re-raise after one player raised and another called. There is more money to win, but two players have to fold.',
  },
  overbet: {
    title: 'Overbet',
    text: 'A bet larger than the pot. It asks for very strong hands or bluffs, because medium hands would only be called by better ones.',
  },
  position: {
    title: 'Position',
    text: 'Acting after your opponents, so you see what they do first. On the button you have it on every street after the flop, which is why you can play more hands there.',
  },
  ev: {
    title: 'Expected value (EV)',
    text: 'What a play earns on average if you repeat it many times. Calling 5 with a 40% chance to win a pot of 20 is worth 8 minus 5, so 3.',
  },
  'mixed-strategy': {
    title: 'Mixed strategy',
    text: 'Playing the same hand in different ways so that nobody can read you. If both plays are worth the same, neither is a mistake.',
  },
  gto: {
    title: 'Balanced play (GTO)',
    text: 'A way to play that no opponent can take advantage of. It is the foundation here: every decision is compared with it first, and only then with what earns most against the people at the table.',
  },
  exploit: {
    title: 'Exploit',
    text: 'Leaving balanced play on purpose because somebody keeps making the same mistake. Against a player who calls everything you stop bluffing and bet good hands bigger, and the coach calls that a good read.',
  },
  variance: {
    title: 'Variance',
    text: 'The swings that luck causes even when every decision is right. Aces lose about one all-in out of five against a single opponent.',
  },
  cooler: {
    title: 'Cooler',
    text: 'Two very strong hands meet and the second best loses a big pot. Kings against aces before the flop: nearly everybody loses that money.',
  },
};
