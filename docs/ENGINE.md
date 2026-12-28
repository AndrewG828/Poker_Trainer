# How the bots and the coach think

The engine is a poker solver written in Rust (`engine/`, no dependencies), compiled to WebAssembly (`src/brain/engine.wasm`, checked in) and run in two web workers: one plays the bots, the other one coaches. There is no server. Everything below happens on the player's device while the hand is being played.

- [Nobody cheats](#nobody-cheats)
- [Before the flop](#before-the-flop)
- [After the flop](#after-the-flop)
- [Three or more players](#three-or-more-players)
- [Habits and how they are answered](#habits-and-how-they-are-answered)
- [The bots](#the-bots)
- [The coach](#the-coach)
- [How good is it?](#how-good-is-it)
- [What it cannot do](#what-it-cannot-do)
- [Tools](#tools)

## Nobody cheats

The engine works with *ranges*: for every player the likelihood of each of the 1,326 possible hands, given what everybody has done so far. It is never told which cards an opponent holds. The type that crosses the border to the bots' worker (`PublicHand` in `src/brain/hand.ts`) has no field for hole cards or for the cards to come. A bot looks up the row of its own hand only after the strategy for all its hands has been worked out.

## Before the flop

The complete betting game before the flop is solved with CFR+ (counterfactual regret minimisation) over the 169 kinds of starting hands. When players go on to the flop, the pot is divided by exact all-in equity plus a *realisation* term: how much more or less than its equity a hand is worth with this position, initiative and stack. Those terms are not rules of thumb. They were measured with the postflop solver on sampled flops for every common kind of pot (`engine/src/bin/calibrate.rs`), and the two solves were repeated until the charts stopped moving.

The app ships twelve charts: stacks of 12, 20, 35, 60, 100 and 200 big blinds, each for heads-up and for a table of eight. A table with six players is one with eight at which the first two have folded, so the second set covers three to eight players. Between two depths the strategies are blended.

Whatever the charts do not contain (limps, odd raise sizes, uneven stacks) is solved on the spot, starting from the ranges at that moment. A call that ends the betting needs no solve: its value is plain arithmetic with the chances of winning.

## After the flop

Every street is solved when it begins, with the real stacks, the real pot and everybody's range:

- **Public chance sampling.** Each round deals one turn and one river and updates every hand of every player at once, with linear weights so that the clumsy first rounds are soon forgotten.
- **No shortcuts on the current street.** All hands are kept apart. Only on the streets to come, which matter through the value they feed back, are hands grouped by how they fare against the ranges in this very hand.
- **Real bet sizes.** If somebody bets an amount that is not in the tree, the tree gets that amount and the solve goes on. Nothing is rounded to the nearest known size.
- **Surprises.** After an action that balanced play practically never takes, the ranges would be meaningless. The engine then works out which hands the action most plausibly came from.

The work per decision is fixed, not the time, so a slow phone plays exactly as well as a fast one, only later. Typical numbers for the bots: 700 rounds on the flop, 900 on the turn, 1,200 on the river. The coach does more (900, 1,200, 1,600) with more bet sizes.

## Three or more players

With three or more players there is no guarantee that play of this kind is unbeatable; nobody has one. The method is the one that top multiplayer programs use. To make good use of the time, the solver looks only at what can still happen from the current decision on, starts again after every action, and follows one randomly chosen reply per opponent where following all of them would take too long. Decisions that it has not reached yet begin with a sensible guess, in which strong hands go on and weak ones give up. And if the values say at the end that a play is clearly worse than another one, it is left out, even if it looked good in the first rounds. The coach shows such results as approximate and allows twice the usual tolerance.

## Habits and how they are answered

Adaptive bots keep a small memory of every player who is not balanced: thirteen habits, from "enters too many pots" to "folds too many rivers". What counts is not how often somebody did a thing, but how much more or less often than balanced play *would have done it in the same spots*. So nobody looks loose merely because good hands came along. The surplus is shrunk towards zero until there is enough evidence, fades with a half-life of 750 hands, and never counts for more than 25 percentage points. What the player only tries out for practice does not count.

A habit is turned into a model of the player: balanced play in which one kind of action is worth a bit more than it really is. Close decisions tip over first and blunders stay rare, as with real people. The model is used twice:

1. **To read hands.** A raise of somebody who raises too much says less about their cards than a raise of anybody else, and a call of somebody who never lets go says next to nothing. So the ranges follow the habits, from the first action before the flop on.
2. **To answer.** Before the flop the chart stays in charge, and a quick solve says how far to lean away from it. After the flop the street is solved a second time against an opponent who follows the habit 80% of the time and plays well otherwise.

Two safety nets keep the bot from being trapped: it only uses actions that balanced play uses as well (at least 5% of the time), and the player can turn the whole thing down in the settings. Players with habits are taken not to notice that somebody has seen through them.

There is one solver for the whole table. Where an adaptive bot sits, the balanced bots therefore read the hands of the others with the same knowledge, but they do not change their own play because of it.

## The bots

| Style | What it is |
|---|---|
| Balanced | Plays the solution as it is. |
| Adaptive | Balanced play that answers the habits it has seen. |
| Tight-aggressive | A solid regular: a few hands fewer, plays them hard. |
| Loose-aggressive | More hands, more pressure. |
| Tight | Waits for good hands and folds too much. |
| Calling station | Plays half of all hands, calls, rarely raises. |
| Maniac | Bets and raises with almost anything. |

The five styles with habits are the same balanced play, bent by bonuses in `engine/src/style.rs`. The bonuses are tuned so that each style lands near the statistics published for that kind of player.

## The coach

The coach follows the hand from the player's seat, first of all against balanced opponents, and starts while the hand is still being played. For every decision it knows:

- the chance of winning against everything the others can hold at that point (not against the cards that turn up later),
- the price of a call, and what the hand *plays like* once later betting is taken into account,
- what every option is worth on average, and how often balanced play takes it.

The hand on the table always comes first. When there is nothing to do for it, the reviews of earlier hands go on where they were left, so a hint does not have to wait for them. And a decision that is tried again for practice keeps the numbers it had the first time.

The grade depends on what the decision cost compared with the best option, measured against the size of the pot (`src/coach/grade.ts`). A difference that is smaller than the error of the solution costs nothing. Neither does an action that balanced play takes at least 10% of the time, unless it lags further behind than the solver can be wrong. The reasons in the text are picked from what can be checked in the numbers: each one has its conditions, and it is only used where they hold.

**Against the people at the table.** While somebody with one of the five styles is in the hand, the coach asks for a second opinion: what would every option be worth against *them*? A second engine (`src/brain/scout.ts`) is told the style and looks for the best answer, with the same options, so that both opinions can be compared. Before the flop it knows how these players answer every further raise, because they and it go by the same charts, and how much more than usual a flop is worth against them (`engine/examples/edge.rs`). After the flop they keep their habits until the river.

That takes two views of the same hand. A bot with a style bends what a balanced player would do, and takes everybody else for balanced. So one solver goes on just like the thoughts of the bots, with the hands that everybody *seems* to hold. A second one starts at the player's decision. It knows what the others *really* hold and what they will do, and looks for the best answer to that. If a bet comes as a surprise, the bots ask themselves which hands do such a thing. The first solver asks the same about every unusual option before the player takes it, because the answer depends on it.

Such numbers are still rougher than balanced ones, and they get rougher from street to street, because everything depends on which hands the others have got here with. So advice that departs from balanced play needs a gap of about 5% of the pot on the flop, 7% on the turn and 10% on the river, and from the turn on twice as much with several opponents in the hand. Numbers that no habit could explain are not shown at all (`src/coach/reads.ts`). The grade stays that of balanced play, with one exception: if a play is an error in theory but right against these very players, it counts as a good read.

Luck is kept apart from skill: all-in pots are also counted with their average result, and the review shows how the chances moved from street to street.

A hand is stored before it is reviewed. If the page is closed in between, it stays marked as not reviewed: it counts for the money, but for no number about the play. The coach makes up for it on a later visit, one hand at a time, while nothing is being played (`src/ui/hands/catchUp.ts`).

## How good is it?

Everything here can be measured again with the [tools](#tools). The first group is also part of the engine's tests.

**Against known answers**

| | Known | This engine |
|---|---|---|
| All-in or fold, 10 big blinds, how often the button is all-in / the big blind calls | 58.3% / 37.4% | within 0.5 points, also at 5 and 20 big blinds |
| Twenty flops, button against big blind, value for the big blind (published library) | 1.90 to 2.28 bb of a 5.5 bb pot | off by 0.46% of the pot on average |
| A flop with one bet and one raise only | 10.43 / 9.57 of 20 | within 0.03 |

**What a perfect opponent could still win.** For the charts that is the most anybody could gain by playing the best answer to them, in big blinds per hand, as long as pots after the flop are worth what the realisation tables say:

| Stacks (bb) | 12 | 20 | 35 | 60 | 100 | 200 |
|---|---|---|---|---|---|---|
| Heads-up | 0.000 | 0.000 | 0.002 | 0.010 | 0.004 | 0.094 |
| Eight players, all together | 0.002 | 0.003 | 0.003 | 0.009 | 0.017 | 0.029 |

After the flop the price of grouping hands on later streets was measured by playing the strategy against an opponent who knows it and has unlimited time: 0.3 to 0.8% of the pot on the flop, 0.02 to 0.4% on the turn. On the river nothing is grouped.

**With several players** there is no exact answer to compare with. Two long solves judged the decisions of the bots in pots with four players instead: on the river they gave away 0.04 to 0.17 bb per decision in pots of about 48 bb.

**Answering habits.** Against a player who folds rivers 15 points too often, or too rarely, the plan made for the habit earns about 1% of the pot more per river than balanced play does.

**Advice against particular opponents.** `engine/examples/expect.rs` lets the bots play hands and compares what the coach expects of them with what they really hold and do. In 72 hands against a calling station, a tight player and a maniac, each alone against the player and with the thinking time of the app, that was off by so many percentage points on average:

| | Flop | Turn | River |
|---|---|---|---|
| Chance of winning | 0.6 | 2.0 | 2.6 |
| The same with balanced play in mind | 3.6 | 5.8 | 5.3 |
| How often they fold to the best bet | 3.0 | 7.5 | 10.3 |
| The same with balanced play in mind | 6.8 | 10.9 | 16.3 |
| Folds of two bots of the same style, compared | 1.7 | 5.3 | 7.9 |

The last line is the limit of what anybody can know, because no two calculations agree completely. At tables of three to five players, with a third of the thinking time, the chance of winning was off by 2 to 6 points and the folds by 6 to 13. With several opponents still in the hand that also holds on the flop. From the turn on, the coach knew no better than balanced play how often they all fold (15 points off), so it needs a clearer gap there.

A player who always follows the second opinion wins this much, in big blinds per 100 hands. Every deal was played from every seat, with a fraction of the usual thinking time and without the luck (`OPEN=1` in `selfplay`), ± one standard error:

| Against | Deals | Balanced play | Second opinion | Difference |
|---|---|---|---|---|
| Calling station | 1,000 | +4 | +65 | 61 ± 15 |
| Tight | 1,000 | −4 | +44 | 47 ± 14 |
| Maniac | 1,000 | −11 | +108 | 118 ± 23 |
| Table of six: two calling stations, a maniac, a tight and a loose-aggressive player | 300 | 0 | +88 | 88 ± 25 |

**The styles** as they come out at a table with all six of them, 100 big blinds deep, in 300 deals that everybody played from every seat:

| | VPIP | PFR | 3-bet | Aggression | To showdown | Folds to a flop bet |
|---|---|---|---|---|---|---|
| Balanced | 28 | 18 | 12 | 2.4 | 22 | 42 |
| Tight-aggressive | 20 | 15 | 9 | 2.9 | 22 | 59 |
| Loose-aggressive | 27 | 19 | 8 | 2.1 | 25 | 33 |
| Tight | 13 | 10 | 3 | 2.0 | 18 | 53 |
| Calling station | 48 | 8 | 2 | 0.9 | 29 | 37 |
| Maniac | 62 | 46 | 17 | 4.1 | 25 | 46 |

## What it cannot do

- Before the flop, the value of later streets is a measured average, not solved hand by hand.
- With three or more players the strategy is strong, but there is no proof how strong.
- There is no rake, and there are no tournament prizes: every chip is worth the same.
- Advice against particular opponents exists for the five styles, whose habits are known exactly. Adaptive bots count as balanced players, and nobody can tell the coach about people from another table.

## Tools

Nothing here is needed to run or change the web app. With Rust installed:

```bash
npm run engine:test     # the engine's own tests
npm run engine:build    # compile to WebAssembly (rustup target add wasm32-unknown-unknown)
```

`src/brain/engine.wasm` was built with Rust 1.97.0. The same version gives the same file, byte for byte.

The programs in `engine/src/bin` make the data and measure the bots; every file says at the top how it is used:

| Program | Purpose |
|---|---|
| `gen_equity` | exact all-in equities of all starting hands (`engine/data/equity169.bin`) |
| `calibrate` | what hands are worth beyond their equity (`engine/data/realize.bin`) |
| `make_chart` | one preflop chart; `node scripts/charts.mjs pack FOLDER` puts them into the app, `unpack` gets them out again |
| `selfplay` | bots against bots, with the statistics poker trackers show |
| `quality`, `bench` | accuracy and speed of the postflop solver |
| `solve_preflop`, `explore` | look into preflop solutions |

`engine/examples` has the smaller experiments behind the numbers above.
