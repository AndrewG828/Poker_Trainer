# Poker Trainer

No-limit hold'em against bots that play close to perfect poker, and a coach who goes through every hand with you. It runs in the browser, on a phone as well as on a big screen. Play money only.

![The table, the review after a hand and the progress screen on a phone](docs/phone.jpg)

![The same table on a large screen, with the review beside it](docs/desktop.jpg)

## What you get

**A table that plays properly.** Two to eight players, stakes from $0.50/$1 to $100/$200, stacks of 50, 100 or 200 big blinds. You start with $10,000 of imaginary money, and the app keeps track of every cent of it.

**Opponents worth playing.** Balanced bots play a solution that they work out while the hand is running. Adaptive bots do the same and lean on the habits you show them. If you want to practise against people, sit down with a calling station, a nit, a maniac or two kinds of solid regulars.

**A coach after every hand.** For each of your decisions you see how often you were winning, what the price was, what every option was worth, what the best play was and why. Against a calling station, a maniac or any other bot with a style, it also says what works best against that very player. Luck is counted apart from skill. If a decision hurt, play it again from there.

**A way to improve.** Hints while you play, a history with a replayer, what your mistakes cost per 100 hands, the leaks that keep coming back, and the complete preflop charts with a drill.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints. To play on your phone in the same network, start it with `npm run dev -- --host`.

`npm run build` writes a static site to `dist/`. It needs no server of its own and works from any folder, so every static host will do. On an iPhone, open it in Safari and choose *Share → Add to Home Screen* to get it full screen. After the first visit it opens without a connection as well.

Everything stays on your device: there is no account, no server and no tracking. *Settings → Your data* makes a backup.

## How good are the bots?

They are not told anybody's cards. Each decision after the flop is solved on the spot for the real stacks, bets and ranges, with the same method that professional solvers use. Measured against known answers:

| Checked against | Result |
|---|---|
| Push-or-fold tables for two players | the same hands, within half a percentage point |
| Published solutions of 20 whole flops | 0.46% of the pot away on average |
| The strongest possible answer to the preflop charts, 100 big blinds | wins 0.004 bb per hand with two players, 0.017 bb with eight |
| The strongest possible answer to single decisions of the bots | at most 0.002 bb before the flop, 0.08 on the flop, 0.12 on the turn, 0.002 on the river |
| Adaptive against balanced bots, both playing the same calling station | 28 ± 9 bb more per 100 hands |
| The same against someone who waits for good cards | 17 ± 6 bb more per 100 hands |
| Following the coach's advice against a calling station, compared with balanced play | 61 ± 15 bb more per 100 hands |
| The same against five opponents with styles of their own | 88 ± 25 bb more per 100 hands |

The last four were played with a fraction of the usual thinking time and with the luck of the cards taken out, all but the last one heads-up (± one standard error). With three or more players no exact solution exists, so there the bots are strong but not provably close to perfect.

[How the bots and the coach think](docs/ENGINE.md) explains the method, the measurements and the limits.

## Inside

| Folder | What is in it |
|---|---|
| `engine/` | the poker solver in Rust, compiled to `src/brain/engine.wasm` |
| `src/poker/` | rules, hand ranking, amounts: the single source of truth about a hand |
| `src/brain/` | the two web workers with the engine: one for the bots, one for the coach |
| `src/coach/` | grades, reasons and advice, made from the engine's numbers |
| `src/game/` | a session at the table: timing, money, sound |
| `src/store/` | what is remembered between visits |
| `src/ui/` | React screens and the glass controls, see the [design guide](docs/DESIGN.md) |

The app is TypeScript and React without any other runtime dependency. The compiled engine and the charts are checked in, so you only need Rust to change the solver itself.

```bash
npm test
```

runs the tests of the app, including many thousand random hands that are checked against the rules, and `npm run engine:test` those of the solver.
