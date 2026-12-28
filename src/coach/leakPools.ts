/** Where a habit can show: kinds of decisions, how to count them, and what to say about each when it is a leak. */
import type { SpotKind } from '@/brain/types';
import type { Position } from '@/poker/types';
import type { DecisionSummary, HandSummary } from './types';

export interface Words {
  readonly id: string;
  readonly title: string;
  readonly tip: string;
  /** The tip where most of the decisions came up between two players. */
  readonly headsUp?: string;
  /** Where one habit can have two causes: these words are for the one that such reasons of the coach stand for. */
  readonly reasons?: ReadonlySet<string>;
}

/** One kind of decision, and what to say when it goes wrong in one direction or the other. */
export interface Pool {
  /**
   * Parts of a whole, like the seats for opening. One guilty part is named,
   * several are reported as the whole.
   */
  readonly family?: 'open' | 'fold';
  readonly isWhole?: boolean;
  /** Where such a decision comes up, and which of those there are meant. */
  readonly spots: readonly SpotKind[];
  readonly has: (d: DecisionSummary, hand: HandSummary) => boolean;
  /** Whether it was done, and how often balanced play does it with the same hand. */
  readonly did: (d: DecisionSummary) => boolean;
  readonly freq: (d: DecisionSummary) => number;
  /** "You folded 71% of the time in the big blind", and how often balanced play does it. Both without a full stop. */
  readonly habit: (you: string) => string;
  /** Null where balanced play has no share of its own to compare with: then only the cost counts. */
  readonly norm: ((target: string) => string) | null;
  /** The last ones are for every cause that no others are for. */
  readonly tooOften?: readonly Words[];
  readonly tooRarely?: readonly Words[];
}

/* ------------------------------------------------------------------ */
/* What is measured                                                    */
/* ------------------------------------------------------------------ */

type Measure = Pick<Pool, 'did' | 'freq'>;

const folding: Measure = { did: (d) => d.did === 'fold', freq: (d) => d.gto.fold };
const playing: Measure = { did: (d) => d.did !== 'fold', freq: (d) => 1 - d.gto.fold };
const calling: Measure = { did: (d) => d.did === 'passive', freq: (d) => d.gto.passive };
const raising: Measure = { did: (d) => d.did === 'aggressive', freq: (d) => d.gto.aggressive };

const RAISED: readonly SpotKind[] = ['vs-open', 'squeeze'];
const RE_RAISED: readonly SpotKind[] = ['vs-3bet', 'vs-4bet', 'vs-5bet'];
/** After the flop. */
const BET: readonly SpotKind[] = ['vs-bet', 'vs-raise'];
const NO_BET_YET: readonly SpotKind[] = ['first-to-act', 'checked-to'];

const always = (): boolean => true;

const SIZE_ERRORS: ReadonlySet<string> = new Set(['SIZE_ONLY', 'TOO_SMALL_WET', 'TOO_BIG_MERGED']);
const BLUFF_ERRORS: ReadonlySet<string> = new Set(['BLUFF_NO_FOLDS', 'BLUFF_WITH_SHOWDOWN', 'MULTIWAY_BLUFF']);
const VALUE_ERRORS: ReadonlySet<string> = new Set(['VALUE_MISSED', 'THIN_VALUE', 'SLOWPLAY_BAD']);

const compare = (what: string, where: string): Pick<Pool, 'habit' | 'norm'> => ({
  habit: (you) => `You ${what} ${you} of the time ${where}`,
  norm: (balanced) => `Balanced play does that ${balanced} of the time with the same cards`,
});

/* ------------------------------------------------------------------ */
/* Before the flop                                                     */
/* ------------------------------------------------------------------ */

/** With two players the button is also the small blind, and nobody else can open. */
const HEADS_UP_OPENS = {
  loose: 'With two players, play nine hands in ten on the button. The folds are offsuit hands of a two and a card up to nine, plus eight-three and seven-three.',
  tight: 'With two players, play nearly every hand on the button: every pair, every two suited cards, and every hand with a jack or higher.',
} as const;

const SEATS: readonly {
  readonly id: string;
  readonly seats: readonly Position[];
  readonly where: string;
  readonly loose: string;
  readonly tight: string;
}[] = [
  {
    id: 'early',
    seats: ['UTG', '+1', 'LJ'],
    where: 'from early seats',
    loose: 'With five or more players behind you, play pairs from sixes up, suited ace-nine or better, two suited cards of ten or higher, and offsuit ace-jack or better.',
    tight: 'Do not wait for aces: pairs from sevens up, suited ace-ten or better, two big suited cards and ace-queen are all worth a raise.',
  },
  {
    id: 'middle',
    seats: ['HJ', 'CO'],
    where: 'from the hijack and the cutoff',
    loose: 'Without a pair and without a shared suit, play a hand from here only if both cards are ten or higher.',
    tight: 'With only a few players behind you, raise pairs from fours up, every suited ace and every two cards of jack or higher.',
  },
  {
    id: 'button',
    seats: ['BTN'],
    where: 'on the button',
    loose: 'Position forgives a lot, but not everything: without an ace or a king, offsuit hands with one small card, like ten-five, are folds even here.',
    tight: 'You act last for the rest of the hand, so raise every pair, every suited ace and king, and every two cards of nine or higher.',
  },
  {
    id: 'small-blind',
    seats: ['SB'],
    where: 'in the small blind',
    loose: 'You act first for the rest of the hand, so let weak offsuit hands go, even against a single opponent.',
    tight: 'Only the big blind is left to beat: every pair, most aces and most suited hands are good enough to play.',
  },
];

const opening = (where: string): Pick<Pool, 'did' | 'freq' | 'habit' | 'norm'> => ({
  ...playing,
  habit: (you) => `You played ${you} of the hands that were folded to you ${where}`,
  norm: (balanced) => `Balanced play picks ${balanced} with the same cards`,
});

const PREFLOP: readonly Pool[] = [
  {
    ...opening('in all seats together'),
    family: 'open',
    isWhole: true,
    spots: ['open'],
    has: always,
    tooOften: [
      {
        id: 'open-loose',
        title: 'Opening too many hands',
        tip: 'Count the players behind you before you open: the more there are, the better the hand has to be. Offsuit hands without an ace need two big cards.',
        headsUp: HEADS_UP_OPENS.loose,
      },
    ],
    tooRarely: [
      {
        id: 'open-tight',
        title: 'Folding hands worth opening',
        tip: 'From the cutoff on, raise every pair, every suited ace and every two cards of ten or higher when everyone folds to you.',
        headsUp: HEADS_UP_OPENS.tight,
      },
    ],
  },
  ...SEATS.map(
    ({ id, seats, where, loose, tight }): Pool => ({
      ...opening(where),
      family: 'open',
      spots: ['open'],
      has: (d) => seats.includes(d.position),
      tooOften: [{ id: `open-loose-${id}`, title: `Opening too many hands ${where}`, tip: loose, headsUp: HEADS_UP_OPENS.loose }],
      tooRarely: [{ id: `open-tight-${id}`, title: `Too few opens ${where}`, tip: tight, headsUp: HEADS_UP_OPENS.tight }],
    }),
  ),
  {
    ...calling,
    spots: ['open'],
    // In the small blind and with two players, calling is a normal part of balanced play.
    has: (d, hand) => d.position !== 'SB' && hand.players > 2,
    ...compare('just called the big blind', 'when everyone had folded to you'),
    tooOften: [
      {
        id: 'limp',
        title: 'Limping instead of raising',
        tip: 'If a hand is good enough to play first, raise it to two and a half big blinds. If it is not worth a raise, fold it.',
      },
    ],
  },
  {
    ...folding,
    spots: RAISED,
    has: (d) => d.position === 'BB',
    ...compare('folded', 'in the big blind against a raise'),
    tooOften: [
      {
        id: 'bb-overfold',
        title: 'Folding the big blind too much',
        tip: 'Look at the price before you fold: against a small raise you need less than 30%. Every pair has that, and against the button nearly every suited hand too.',
      },
    ],
    tooRarely: [
      {
        id: 'bb-loose',
        title: 'Defending the big blind too loosely',
        tip: 'Defend big cards, pairs and suited cards. Offsuit hands with a small card and a gap, like jack-four or nine-five, are folds against a normal raise.',
      },
    ],
  },
  {
    ...calling,
    spots: RAISED,
    has: (d) => d.position !== 'BB',
    ...compare('just called', 'when somebody had raised and you were not in the big blind'),
    tooOften: [
      {
        id: 'cold-call',
        title: 'Calling raises too often',
        tip: 'Against a raise ask first: is this hand good enough to re-raise? If not, it is usually a fold, except on the button and in the big blind.',
        headsUp: 'A raise after your call on the button asks for a better hand. Offsuit hands with a four or lower are folds, unless the other card is an ace.',
      },
    ],
  },
  {
    ...raising,
    spots: RAISED,
    // Over all hands the target is so low that even never re-raising would stay within ten points.
    has: (d) => d.gto.aggressive >= 0.2,
    ...compare('re-raised', 'with hands that are often worth it'),
    tooRarely: [
      {
        id: 'three-bet-rare',
        title: 'Re-raising too rarely before the flop',
        tip: 'Re-raise queens or better and ace-king, above all when the raise comes from a late seat. In the blinds, add tens, jacks and ace-queen against the button.',
      },
    ],
  },
  {
    ...raising,
    spots: [...RAISED, 'vs-3bet', 'vs-4bet'],
    has: always,
    ...compare('re-raised', 'when somebody had raised before the flop'),
    tooOften: [
      {
        id: 'three-bet-often',
        title: 'Re-raising too often before the flop',
        tip: 'Re-raise the hands that are happy to be called, plus a few small suited aces. Call or fold the rest, because every re-raise makes the pot and the mistakes bigger.',
      },
    ],
  },
  {
    ...folding,
    spots: ['vs-3bet'],
    has: (_, hand) => hand.flags.foldToThreeBet !== null,
    ...compare('folded', 'after your raise was re-raised'),
    tooOften: [
      {
        id: 'three-bet-overfold',
        title: 'Folding too much to re-raises',
        tip: 'Keep nearly half of the hands you raised. On the button that means every pair, suited aces, two suited cards of nine or higher, and offsuit ace-jack or better.',
      },
    ],
    tooRarely: [
      {
        id: 'three-bet-loose',
        title: 'Paying off re-raises before the flop',
        tip: 'When you have to act first for the rest of the hand, offsuit hands like king-ten and ace-ten are folds: the hands that re-raise dominate them.',
        headsUp: 'Let weak offsuit hands go when your raise is raised again: with a card below ten they are folds, unless the other card is an ace.',
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* After the flop                                                      */
/* ------------------------------------------------------------------ */

const STREETS = [
  {
    street: 1,
    name: 'flop',
    fold: 'Before you fold, look at the price: against half the pot you need 25%, and any pair or real draw usually has that.',
    call: 'Without a pair, a draw or two cards higher than the board, a hand is a fold against most flop bets.',
  },
  {
    street: 2,
    name: 'turn',
    fold: 'One more bet does not make a pair bad: keep top pair, a good second pair and strong draws against a normal bet.',
    call: 'A second bet usually means a real hand. Without top pair or a strong draw, let more of your hands go here.',
  },
  {
    street: 3,
    name: 'river',
    fold: 'Before you fold, count the missed draws that could bet like this. Against half the pot, one bluff in four bets is enough to call.',
    call: 'Before you call with one pair, name the missed draws that could bet like this. If you cannot find any, fold.',
  },
] as const;

const POSTFLOP: readonly Pool[] = [
  {
    ...folding,
    family: 'fold',
    isWhole: true,
    spots: BET,
    has: always,
    ...compare('folded', 'to bets after the flop'),
    tooOften: [
      {
        id: 'overfold',
        title: 'Folding too much after the flop',
        tip: 'Say the price to yourself before every fold: against half the pot you need 25%, against the whole pot 33%. Fold only when you have less.',
      },
    ],
    tooRarely: [
      {
        id: 'overcall',
        title: 'Calling too much after the flop',
        tip: 'Say the price to yourself before every call: against half the pot you need 25%, against the whole pot 33%. Call only when you have it.',
      },
    ],
  },
  ...STREETS.map(
    ({ street, name, fold, call }): Pool => ({
      ...folding,
      family: 'fold',
      spots: BET,
      has: (d) => d.street === street,
      ...compare('folded', `to bets on the ${name}`),
      tooOften: [{ id: `overfold-${name}`, title: `Folding too much on the ${name}`, tip: fold }],
      tooRarely: [{ id: `overcall-${name}`, title: `Calling too much on the ${name}`, tip: call }],
    }),
  ),
  {
    ...raising,
    spots: NO_BET_YET,
    has: (d, hand) => d.street === 1 && hand.flags.cbet !== null,
    ...compare('bet', 'on the flop after you had raised before it'),
    tooRarely: [
      {
        id: 'cbet-missed',
        title: 'Missing continuation bets',
        tip: 'After your raise, make a small bet of a third of the pot your normal play on flops with an ace, king or queen.',
      },
    ],
  },
  {
    ...raising,
    spots: NO_BET_YET,
    has: always,
    ...compare('bet', 'after the flop when nobody had bet yet'),
    tooOften: [
      {
        id: 'bluff-often',
        title: 'Bluffing too much',
        tip: 'Before you bluff, name a few better hands that will fold. If you cannot, check and keep the chips.',
        reasons: BLUFF_ERRORS,
      },
      {
        id: 'bet-often',
        title: 'Betting too much after the flop',
        tip: 'With a medium hand ask who will call. If it is mostly better hands, check and keep the pot small.',
      },
    ],
  },
  {
    ...raising,
    spots: BET,
    has: always,
    ...compare('raised', 'against bets after the flop'),
    tooOften: [
      {
        id: 'raise-often',
        title: 'Raising too much after the flop',
        tip: 'Raise when worse hands will call or better hands will fold. With everything in between, just call.',
      },
    ],
  },
  {
    ...raising,
    spots: NO_BET_YET,
    has: (d) => d.street === 2 && d.gto.aggressive >= 0.5,
    ...compare('bet', 'on the turn with hands that are mostly worth it'),
    tooRarely: [
      {
        id: 'turn-passive',
        title: 'Slowing down too often on the turn',
        tip: 'When the turn changes little, keep betting your good hands and your strong draws. One bet rarely wins the whole stack.',
      },
    ],
  },
  {
    ...raising,
    spots: NO_BET_YET,
    has: (d) => d.street === 3 && d.gto.aggressive >= 0.5,
    ...compare('bet', 'on the river with hands that are mostly worth it'),
    tooRarely: [
      {
        id: 'river-value',
        title: 'Missing value on the river',
        tip: 'Before you check the river, ask whether worse hands would call. If more than half of the calls are worse, bet.',
        reasons: VALUE_ERRORS,
      },
      {
        id: 'river-passive',
        title: 'Checking too often on the river',
        tip: 'A hand that can hardly win by checking is the one to bluff with, as long as better hands can still fold.',
      },
    ],
  },
  {
    spots: ['open', 'vs-limp', ...RAISED, ...RE_RAISED, ...NO_BET_YET, ...BET],
    has: (d) => d.did === 'aggressive',
    did: (d) => SIZE_ERRORS.has(d.templateId),
    freq: () => 0,
    habit: (you) => `Betting or raising was right, but ${you} of the time the size gave something away`,
    norm: null,
    tooOften: [
      {
        id: 'sizes',
        title: 'Bet sizes that cost money',
        tip: 'Pick the size by the hand: small when many medium hands should call, big with very strong hands and with bluffs.',
      },
    ],
  },
];

export const POOLS: readonly Pool[] = [...PREFLOP, ...POSTFLOP];
