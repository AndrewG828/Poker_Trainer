# Poker Trainer

No-limit hold'em against bots that play close to perfect poker, and a coach who goes through every hand with you. It runs in the browser, on a phone as well as on a big screen. Play money only.

SCREENSHOTS

## What you get

**A table that plays properly.** Two to eight players, stakes from $0.50/$1 to $100/$200, stacks of 50, 100 or 200 big blinds. You start with $10,000 of imaginary money, and the app keeps track of every cent of it.

**Opponents worth playing.** Balanced bots play a solution that they work out while the hand is running. Adaptive bots do the same and lean on the habits you show them. If you want to practise against people, sit down with a calling station, a nit, a maniac or two kinds of solid regulars.

**A coach after every hand.** For each of your decisions you see how often you were winning, what the price was, what every option was worth, what the best play was and why. Luck is counted apart from skill. If a decision hurt, play it again from there.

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

`npm run build` writes a static site to `dist/`. It needs no server of its own and works from any folder, so every static host will do. On an iPhone, open it in Safari and choose *Share → Add to Home Screen* to get it full screen.

Everything stays on your device: there is no account, no server and no tracking. *Settings → Your data* makes a backup.

## How good are the bots?

They are not told anybody's cards. Each decision after the flop is solved on the spot for the real stacks, bets and ranges, with the same method that professional solvers use. Measured against known answers:

RESULTS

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
