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

At a table with friends, the device that opened it deals (`src/online/dealer.ts`). Every other device hears the bets, the board as far as it lies open and its own two cards, and nothing more: `publicHand` in `src/online/masked.ts` is the only way out for a hand. Cards that a player has not seen are listed as `hidden` in their copy of the hand, so their coach works with ranges alone and leaves out the figures that need everybody's cards. The bots play through the same `PublicHand` as ever, and they learn nothing from the people there. When a player's answer does not come in time, the dealer checks or folds for them and says so to all of them, and their coach leaves these decisions out of the review and the statistics. Three things rest on trust among friends. Whoever knows the code can sit down, or pose as the dealer to somebody who joins later. The dealing device has all cards in its memory, though the app never shows them there. And a relay that somebody has changed could read what passes through it, so play over one that belongs to one of you.

A host like Vercel runs several relays side by side and sends two friends to different ones. They keep a table together through a cache that belongs to the site (`src/online/sharing.ts`): each relay writes down what it knows and reads what the others know, and of two things known about a device the newer counts. Secrets lie there too, each marked with the one it is for, and a relay hands them to nobody else. All this reading and writing counts against what such a host gives for free, so a relay that has fewer of the friends than another asks them to connect again, less and less often, until they are all at the same one. Such a host also cuts every connection after a few minutes, so a page opens the next one before that and nobody notices.

## Before the flop

The complete betting game before the flop is solved with CFR+ (counterfactual regret minimisation) over the 169 kinds of starting hands. When players go on to the flop, the pot is divided by exact all-in equity plus a *realisation* term: how much more or less than its equity a hand is worth with this position, initiative and stack. Those terms are not rules of thumb. They were measured with the postflop solver on sampled flops for every common kind of pot (`engine/src/bin/calibrate.rs`), and the two solves were repeated until the charts stopped moving. Most hands lie on a smooth curve through all of them, which evens out the luck of the sampled flops. Aces and kings do not: aces that only call a reraise win 0.3 pots more than the curve says. So these two are taken as measured, and larger pots, where an error costs more, were measured on more flops.

The terms come from pots with two players. With three or more, position and initiative matter less, and small pairs gain because somebody pays when they hit. `engine/examples/multiway.rs` solves such pots and compares: 70% of a term is left with three players and 45% with four or more, and pairs below jacks get a bonus. All shares of a pot have to add up to one. When everybody holds strong hands, the terms promise too much. The hands that were promised it pay it back, the more of it the more their whole range was promised, and with three or more players above all those that clash with the hands of the others: pairs from nines to jacks, and kings, queens, jacks and tens without an ace. If all hands paid alike, the large bonus of a range of aces would make every other hand too expensive to raise with. Then only aces would be left in the range, and the solver would go round in circles instead of settling.

The app ships twelve charts: stacks of 12, 20, 35, 60, 100 and 200 big blinds, each for heads-up and for a table of eight. A table with six players is one with eight at which the first two have folded, so the second set covers three to eight players. Between two depths the strategies are blended.

Whatever the charts do not contain (limps, odd raise sizes, uneven stacks) is solved on the spot, starting from the ranges at that moment. The same goes for answers to plays that balanced play makes less than 1.5% of the time, or 3% for a raise by somebody who had only called before: a chart has no good answer to something that hardly ever happens in it. After such a play, hands that gave up next to nothing earlier in the hand count again, so nobody forgets that aces may have limped. A call that ends the betting needs no solve: its value is plain arithmetic with the chances of winning.

Which hands raise to an odd size, balanced play cannot say. The engine takes it that every hand does so the more readily, the less it loses by this very raise compared with its best alternative. What a hand loses depends on the answers, and the best answers depend on the hands, so both are worked out together: after every round of the solve, each hand's share in the raise is set again by how it has done so far against the answers so far. That holds for every raise to a size that neither the chart nor the solve before it contains, and takes half as much work again. A raise of the usual size is taken for what it is.

This leaves no room for a raise that is simply too large to be called. If everybody gave up against it, bad hands would gain most by it, so they would be among those that make it, and it would have to be called more often. In 306 situations with raises to odd sizes, up to all-in, a hand that is worth nothing gains 0.001 big blinds by one on average, and all hands together gain 0.05 (`engine/examples/odd_raises.rs`). When the range of such a raise was worked out in advance, it was 0.13 and 0.18.

A limp where balanced play never limps could be anything that is worth playing. Aces, kings and other big hands count six times as much there as the rest. With less, limping with aces and raising later would beat raising at once.

A solve on the spot has only a few players and a small list of sizes. Left to itself it would play many more hands than a full table allows, and with an odd size hardly any. So where the chart fits, it says what the player to act does, and the solve works out how the others answer that. Where no chart fits, a first solve without the odd size takes its place. Players it has no room for answer as the chart says, or like the next player in the solve where the size is far from the one in the chart. A raise that the chart does not have is worth as much as the closest one it has, plus the difference the solve finds between the two, and never more than balanced play gets. `engine/examples/answers.rs` compares the answers the coach expects with what the bots do ([below](#how-good-is-it)).

## After the flop

Every street is solved when it begins, with the real stacks, the real pot and everybody's range:

- **Public chance sampling.** Each round deals one turn and one river and updates every hand of every player at once. A card does not come again before all the others have had their turn, so all count equally often. Linear weights see to it that the clumsy first rounds are soon forgotten.
- **No shortcuts on the current street.** All hands are kept apart. Only on the streets to come, which matter through the value they feed back, are hands grouped by how they fare against the ranges in this very hand.
- **Real bet sizes.** If somebody bets an amount that is not in the tree, the tree gets that amount and the solve goes on. Nothing is rounded to the nearest known size.
- **Surprises.** After an action that balanced play practically never takes, the ranges would be meaningless. The engine then works out which hands the action most plausibly came from. It takes it that half of them are the hands that lose least by it, and that the other half could be anything. As the others learn to answer the action, it asks again every four rounds and goes by the average of all its guesses. Otherwise everybody would stop paying off a rare bet for good, and it would look like a mistake with every strong hand.

The work per decision is fixed, not the time, as long as a decision of a bot takes less than a second. On a slow phone the bots stop there and play a little more roughly. The coach always does all of its work, so there its reviews only take longer. Typical numbers for the bots: 700 rounds on the flop, 900 on the turn, 1,200 on the river. A sudden all-in on the flop or the turn gets twice as many, because after the usual number some hands still call that lose more than a twentieth of the pot by it. The coach does more, 1,200 on the turn and 1,600 on the river, with more bet sizes. On the flop its rounds also follow raises on the turn and the river. Such a round takes longer, so there are 480 to 700 of them in most pots, and 1,000 where the tree is small.

## Three or more players

With three or more players there is no guarantee that play of this kind is unbeatable; nobody has one. The method is the one that top multiplayer programs use. To make good use of the time, the solver looks only at what can still happen from the current decision on, starts again after every action, and follows one randomly chosen reply per opponent where following all of them would take too long. Decisions that it has not reached yet begin with a sensible guess, in which strong hands go on and weak ones give up. And if the values say at the end that a play is clearly worse than another one, it is left out, even if it looked good in the first rounds. The coach shows such results as approximate and allows twice the usual tolerance.

## Habits and how they are answered

Adaptive bots keep a small memory of every player who is not balanced: thirteen habits, from "enters too many pots" to "folds too many rivers". What counts is not how often somebody did a thing, but how much more or less often than balanced play *would have done it in the same spots*. So nobody looks loose merely because good hands came along. The surplus is shrunk towards zero until there is enough evidence, fades with a half-life of 750 hands, and never counts for more than 25 percentage points. What the player only tries out for practice does not count.

A habit is turned into a model of the player: balanced play in which one kind of action is worth a bit more than it really is. Close decisions tip over first and blunders stay rare, as with real people. The model is used twice:

1. **To read hands.** A raise of somebody who raises too much says less about their cards than a raise of anybody else, and a call of somebody who never lets go says next to nothing. So the ranges follow the habits, from the first action before the flop on.
2. **To answer.** Before the flop the chart stays in charge, and a quick solve says how far to lean away from it. After the flop the street is solved a second time against an opponent who follows the habit 80% of the time and plays well otherwise.

Two safety nets keep the bot from being trapped: it only uses actions that balanced play uses as well (at least 5% of the time), and the player can turn the whole thing down in the settings. Players with habits are taken not to notice that somebody has seen through them, and the others go on as before.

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

The hand on the table always comes first. When there is nothing to do for it, the reviews of earlier hands go on where they were left, so a hint does not have to wait for them. While a hint waits, what the others did before the flop is looked at with 40% of the usual work, and once the hint is there all of it is worked out again in full for the review. And a decision that is tried again for practice keeps the numbers it had the first time.

The grade depends on what the decision cost compared with the best option, measured against the size of the pot (`src/coach/grade.ts`). An action that balanced play takes at least 10% of the time costs nothing, unless it lags further behind than the solver can be wrong. The reasons in the text are picked from what can be checked in the numbers: each one has its conditions, and it is only used where they hold.

**How sure the numbers are.** After the flop no two calculations of a decision agree completely, and the grade knows by how much they usually differ (`src/coach/doubt.ts`, measured [below](#how-good-is-it)). That depends on the street, on the plays that are compared, and on the river above all on how many of the other hands are neither certainly there nor certainly gone. Waiting with a strong hand on the flop gets a further 2% of the pot to come, because the look-ahead still makes a little too little of it. A set that just calls there gets 8%, or 5% if two cards on the board share a suit, because then raising at once really earns more. With several opponents the error is about 3% of the pot to come, and 10% where one of them has bet and cards are still to come. A set that just calls such a bet gets a further 25%. The review of such a decision takes twice the usual work, even while the player still thinks. A bet that balanced play hardly ever makes gets another 2.5% of the pot to come with two players, if the hand is ahead when it is called: its value depends on what the other one makes of it, and more than one guess is reasonable. If the next smaller and the next larger bet promise something else, that difference is added, too. A bluff gets none of this. It only depends on the folds, and those are known well enough. Whether an all-in on the river is better than a fold depends above all on how often the other one folds, and that is known to 0.7% of the pot to come.

A difference within this error costs nothing. If it is larger, but at most two and a half times as large as the error, only what the error leaves of it counts as given up, the review says "at least", and the word is one step milder than for a loss that is certain: a mistake where that would be a blunder, and an inaccuracy where it would be a mistake. Everything beyond that counts in full, so folding the best hand or calling with nothing stays a mistake or a blunder. What a play gives up is measured against the option that is ahead of it by most after its own error is taken off, so one option with rough numbers cannot hide a loss against another.

Before the flop a call that leads to more betting is known to 1.6% of the pot against one opponent and to 4% against several. The call of a reraise is known less well: to 3.5% of the pot with two players and to 5.5% at a larger table, where single hands were off by 3 to 9% when they were checked against solved flops. There the coach allows for more: a difference costs nothing up to about 2.3 times this error, or twice against several, where the allowance ends at 8% of the pot. The milder word holds up to about 3.8 times the error, or 3.5 times against several. What a raise to an odd size is worth is known to 0.1 big blinds plus 3% of what the hand wins, and only the wrong size is no blunder there unless it gives up five big blinds or more.

The values and the choices of balanced play come from the same calculation, but with several opponents they do not always agree. A play that balanced play often makes, although another one is worth clearly more by the same numbers, is never called the best. The review then says that the numbers are too rough to tell the two apart.

The same goes for the text. A win chance on the river that is not known to within three points is shown as a span, such as "35 to 50%". If the price lies inside it, the review says that the hand is close to the price.

**Against the people at the table.** While somebody with one of the five styles is in the hand, the coach asks for a second opinion: what would every option be worth against *them*? A second engine (`src/brain/scout.ts`) is told the style and looks for the best answer, with the same options, so that both opinions can be compared. Before the flop it knows how these players answer every further raise, because they and it go by the same charts, and how much more than usual a flop is worth against them (`engine/examples/edge.rs`). After the flop they keep their habits until the river.

That takes two views of the same hand. A bot with a style bends what a balanced player would do, and takes everybody else for balanced. So one solver goes on just like the thoughts of the bots, with the hands that everybody *seems* to hold. A second one starts at the player's decision. It knows what the others *really* hold and what they will do, and looks for the best answer to that. If a bet comes as a surprise, the bots ask themselves which hands do such a thing. The first solver asks the same about every unusual option before the player takes it, because the answer depends on it.

Such numbers are still rougher than balanced ones, and they get rougher from street to street, because everything depends on which hands the others have got here with. So advice that departs from balanced play needs a gap of about 5% of the pot on the flop, 7% on the turn and 10% on the river, and from the turn on twice as much with several opponents in the hand. Numbers that no habit could explain are not shown at all (`src/coach/reads.ts`). Before the flop that also holds if the habits are said to move the value of a play by more than 6 bb and more than 70% of the pot once it is called. The grade stays that of balanced play, with one exception: if a play is an error in theory but right against these very players, it counts as a good read.

Luck is kept apart from skill: all-in pots are also counted with their average result, and the review shows how the chances moved from street to street.

A hand is stored before it is reviewed. If the page is closed in between, it stays marked as not reviewed: it counts for the money, but for no number about the play. The coach makes up for it on a later visit, one hand at a time, while nothing is being played (`src/ui/hands/catchUp.ts`).

A stored review keeps the facts of its decisions. If the coach of today judges them differently from the version that wrote the review, the hand is judged anew when it is opened, and the new verdicts are stored with their costs, so the review, its row in the list and the statistics always agree (`src/ui/hands/analysis.ts`). Hands that nobody opens keep their old numbers.

The drill on the Ranges page has no measure of its own. It allows for the same error of the charts as the review does (`chartNoise` in `src/coach/doubt.ts`), and it names the usual play unless another one is worth at least 0.05 bb more.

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
| Heads-up | 0.000 | 0.000 | 0.004 | 0.001 | 0.001 | 0.002 |
| Eight players, all together | 0.002 | 0.005 | 0.002 | 0.009 | 0.009 | 0.016 |

**Pots with three or four players before the flop.** `engine/examples/multiway.rs` compares what each hand is worth on the flop with what the preflop solver takes it to be worth, on flops and with ranges that were not used to find the terms. The usual error, as a share of the pot, luck of the few sampled flops included:

| | Chance to win alone | Terms of two players | This engine |
|---|---|---|---|
| Raise, call, big blind; 20, 50 and 100 bb | 0.091, 0.109, 0.099 | 0.062, 0.084, 0.078 | 0.055, 0.064, 0.058 |
| Raise, two loose calls, big blind; 50 and 100 bb | 0.102, 0.103 | 0.100, 0.103 | 0.078, 0.077 |
| Reraise and two calls, 100 bb, two ways to get there | 0.119, 0.103 | 0.118, 0.108 | 0.096, 0.082 |

**Answers before the flop.** `engine/examples/answers.rs` compares how often everybody folds to a raise, and what a hand wins if somebody does not, according to the coach and according to what the bots then do. 502 cases from 22 situations with balanced bots and four styles, average difference in percentage points:

| | Everybody folds | Wins when called |
|---|---|---|
| Two players | 3.8 | 0.6 |
| First to enter the pot | 5.6 | 2.0 |
| Against one opponent who is in | 4.6 | 1.5 |
| Against more of them | 6.5 | 0.9 |

The coach works out the answers before the raise and the bots after it, with other players left out of the solve, so the two never agree exactly. The largest gaps are reraises over callers. Over a raise and two calls the coach expects that all fold 47% of the time, and they do 18% of the time; over a reraise that somebody has called, 28% against 7%. For a first raise to four times the usual size at a full table it is 67% against 50%.

**After the flop**, the price of grouping hands on later streets was measured by playing the strategy against an opponent who knows it and has unlimited time: 0.3 to 0.8% of the pot on the flop, 0.02 to 0.4% on the turn. On the river nothing is grouped.

**Strong hands on the flop.** To wait with a strong hand is only worth what later streets bring, and a look-ahead that leaves out raises there makes too little of it. The table compares the coach with a solve that has three sizes for every later bet and more raises, for two pair or better in 13 pots: single-raised, reraised and limped, 50 to 200 big blinds deep, 3,278 cases weighted by how often they come up.

| Quiet play against bet or raise, on the flop | Without raises later | Now |
|---|---|---|
| The gap is too large by, on average | 0.62 bb | 0.14 bb |
| Error of the gap (root mean square) | 1.26 bb | 0.49 bb |
| Called a mistake, although it costs nothing | 21% | 2% |
| Counted as given up, on average (truly 0.12 bb) | 0.75 bb | 0.13 bb |
| Called a mistake where it costs more than 12% of the pot | 100% | 87%, and at least an inaccuracy in 99% |

`engine/examples/strong.rs` repeats the comparison in 12 other pots: 0.56 bb without raises later, 0.08 bb with them. The raises cost about 16% more time on the flop. On the turn the gap is off by 0.03 bb on average.

Sets that face a small bet are where most of that error is left. On 12 flops with 100 big blinds, a longer solve with more bet sizes says what it costs to just call a bet of a third of the pot instead of raising:

| Just calling with a set | Truly costs | The coach sees |
|---|---|---|
| Three suits, no straight near | 0.1 bb | 1.8 bb |
| Two cards of one suit, no straight near | 0.9 bb | 2.2 bb |
| A straight or a flush is possible | -0.2 bb | 0.1 bb |

Less than zero means that calling is better. What the grade allows for comes from this table. In 30 reviews of such a call on flops with three suits it was a blunder 16 times before, and now it is never worse than an inaccuracy.

**The same decision twice.** 16 hands against one opponent were reviewed four times each with nothing but other random numbers, and with ten other hands from the same ranges at every decision, which makes 2,120 plays. The table says how many of them were called fine in one review and a mistake or a blunder in another one:

| | Flop | Turn | River | All |
|---|---|---|---|---|
| Before the coach allowed for chance | 11.4% | 12.7% | 9.7% | 11.3% |
| Now | 0.9% | 0.0% | 2.7% | 1.1% |

Of the 62 plays that were really made, none changed. Plays that give up more than 20% of the pot are still called a mistake or worse in 99% of the reviews.

With several opponents it was far worse. In ten such hands with five reviews each, 1,027 plays:

| | Facing a bet, before the river | All |
|---|---|---|
| Fine in one review and a mistake or worse in another, before | 34.0% | 34.6% |
| Now | 7.8% | 9.7% |
| Fine in one review and a blunder in another, before | 21.9% | 15.4% |
| Now | 3.3% | 7.5% |

The price is that some large errors get a milder word there: a play that gives up more than 30% of the pot is called a mistake or worse in 72% of these reviews, and at least an inaccuracy in 91%. The river is what still changes most, above all bets with a weak hand: with several opponents, 18% of all plays there are fine in one review and a blunder in another.

A set that faces a bet from one of several opponents is the roughest case of all. Four such decisions were solved three times each with six times the usual work of such a review:

| Just calling with a set | Truly costs, of the pot to come | The coach sees |
|---|---|---|
| K94, bet of half the pot | 19% | 39% |
| J72, bet of half the pot | 2% | 22% |
| A83, bet of 3 bb into 8 | 18% | 27% |
| 962 J, bet of 5 bb into 8 | 26% | 30% |

Even the long solves are 9% to 19% apart (standard deviation), so the first column is rough too. A usual review is off by about 26% (root mean square), and that is what the grade allows for. Of 19 different sets reviewed 4 to 15 times each, the call was fine in one review and a blunder in another with 8 before this allowance and with 1 now. With 7 of them it is still fine in one review and a mistake or worse in another.

`engine/examples/spread.rs` measures how far the reviews themselves are apart. In 60 hands between two bots, the chance to win differed by 0.6 points on the flop, 1.4 on the turn and 3.1 on the river (standard deviation), and the gap between two plays by 0.8%, 0.5% and 1.3% of the pot to come.

A raise on the river is the hardest case, because so few hands make it. In 47 such hands (132 decisions) the chance to win was 7.2 points away from what a solve with more bet sizes on every street says. It is now 5.5 points away, and in single hands more than 15.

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
| Calling station | 1,000 | +8 | +83 | 76 ± 15 |
| Tight | 1,000 | −1 | +78 | 79 ± 13 |
| Maniac | 1,000 | −5 | +138 | 143 ± 25 |
| Table of six: two calling stations, a maniac, a tight and a loose-aggressive player | 300 | 0 | +72 | 72 ± 20 |

**The styles** as they come out, each alone at a table with five balanced players, 100 big blinds deep, in 400 deals that everybody played from every seat:

| | VPIP | PFR | 3-bet | Aggression | To showdown | Folds to a flop bet |
|---|---|---|---|---|---|---|
| Balanced | 25 | 17 | 9 | 2.2 | 25 | 41 |
| Tight-aggressive | 22 | 17 | 7 | 2.8 | 23 | 41 |
| Loose-aggressive | 28 | 24 | 9 | 2.4 | 23 | 43 |
| Tight | 15 | 12 | 4 | 1.9 | 28 | 26 |
| Calling station | 50 | 7 | 2 | 1.2 | 28 | 36 |
| Maniac | 51 | 41 | 17 | 3.2 | 22 | 38 |

## What it cannot do

- Before the flop, the value of later streets is a measured average, not solved hand by hand.
- After a reraise over several callers the others fold less often than the coach says, so a bluff there looks better than it is. After other raises to odd sizes, how often they fold can be off by 10 to 20 points either way.
- A close decision after the flop has no certain grade. The coach says so, and still about one play in 40 on the river can be fine in one review and a mistake in the next.
- Next to raising again, calling a raise on the flop with two pair or better looks about 0.5 bb worse than it is, and with a set about 1 bb. Just calling a small bet with a set looks 1 to 2 bb worse than it is on a dry flop, in a pot of 7 bb. The grade allows for that, so it is also mild where raising would really have been better.
- With several opponents, just calling a bet with a set before the river is mostly called fine or gets a mild word, also where raising would really have been better.
- With several opponents on the river the grade is rough: about one play in five can be fine in one review and a mistake or worse in the next.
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
