# Poker Trainer

No-limit hold'em against bots that play close to perfect poker, or with your friends, and a coach who goes through every hand with you. It runs in the browser, on a phone as well as on a big screen. Play money only.

![The table, the review after a hand and the progress screen on a phone](docs/phone.jpg)

![The same table on a large screen, with the review beside it](docs/desktop.jpg)

## What you get

**A table that plays properly.** Two to eight players, stakes from $0.50/$1 to $100/$200, stacks of 50, 100 or 200 big blinds. You start with $10,000 of imaginary money, and the app keeps track of every cent of it.

**Opponents worth playing.** Balanced bots play a solution that they work out while the hand is running. Adaptive bots do the same and lean on the habits you show them. If you want to practise against people, sit down with a calling station, a nit, a maniac or two kinds of solid regulars.

**Tables with friends.** Open a table, send the link or read out the five letters, and deal. Everybody plays on a device of their own, up to eight people, and bots can take the free seats. Each of you has a private coach who only knows what you know.

**A coach after every hand.** The best move and the second best come first, in plain words. For each of your decisions you see how often you were winning, what the price was, what every option was worth, what the best play was and why. Against a calling station, a maniac or any other bot with a style, it also says what works best against that very player. Luck is counted apart from skill. If a decision hurt, play it again from there.

**A way to improve.** Hints while you play, a history with a replayer, what your mistakes cost per 100 hands, the leaks that keep coming back, and the complete preflop charts with a drill.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints.

### On your phone, and with friends

```bash
npm run build
```

```bash
npm start
```

Leave that running and open the address it prints after *Network* on every device in the same Wi-Fi. To play together, one of you taps *Play with friends* and opens a table, and the others follow the link. The computer only passes messages on. The hand itself is run by the device that opened the table, so keep that page open: while it is away, the table waits.

Friends who are somewhere else need an address that leads to this computer from the internet. A tunnel, for example `cloudflared tunnel --url http://localhost:4173`, gives you one without an account.

### On a web host

`npm run build` writes a static site to `dist/`. It works from any folder, so every static host will do, for everything but tables with friends: those need something that passes the messages on.

[Vercel](https://vercel.com) does that too, and its free plan is enough. Import the repository there and every push to `main` goes live, tables with friends included, with nothing to set up. The free plan covers roughly 100 to 180 hours a month in which somebody is at a table with friends. Playing alone costs nothing of that. A table where nothing has happened for 20 minutes is disconnected to save hours, and comes back with the next tap. If the hours are used up, Vercel can pause everything in the account, other sites included, for about 30 days, and you may have to ask its support to end that. *Usage* in your Vercel dashboard shows how much is left.

Anywhere else, tables with friends need `npm start` or another place that runs Node.js. On an iPhone, open the site in Safari and choose *Share → Add to Home Screen* to get it full screen. From a host with https, it opens without a connection as well after the first visit.

Everything stays on your device: there is no account and no tracking. *Settings → Your data* makes a backup. At a table with friends the others see your name, your chips and what you do. What passes them on keeps the latest state of the table for about ten minutes, for those who lose the connection, and then forgets it.

## How good are the bots?

They are not told anybody's cards, at tables with friends neither. Each decision after the flop is solved on the spot for the real stacks, bets and ranges, with the same method that professional solvers use. Measured against known answers:

| Checked against | Result |
|---|---|
| Push-or-fold tables for two players | the same hands, within half a percentage point |
| Published solutions of 20 whole flops | 0.46% of the pot away on average |
| The strongest possible answer to the preflop charts, 100 big blinds | wins 0.001 bb per hand with two players, 0.009 bb with eight |
| The strongest possible answer to single decisions of the bots | at most 0.002 bb before the flop, 0.08 on the flop, 0.12 on the turn, 0.002 on the river |
| Adaptive against balanced bots, both playing the same calling station | 16 ± 8 bb more per 100 hands |
| The same against someone who waits for good cards | 9 ± 5 bb more per 100 hands |
| Following the coach's advice against a calling station, compared with balanced play | 76 ± 15 bb more per 100 hands |
| The same against five opponents with styles of their own | 72 ± 20 bb more per 100 hands |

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
| `src/online/` | tables with friends: who deals, what each player may know, and the relay that `npm start` runs beside the page |
| `api/` | the same relay as Vercel runs it |
| `src/store/` | what is remembered between visits |
| `src/ui/` | React screens and the glass controls, see the [design guide](docs/DESIGN.md) |

The app is TypeScript and React without any other runtime dependency. The compiled engine and the charts are checked in, so you only need Rust to change the solver itself.

```bash
npm test
```

runs the tests of the app, including many thousand random hands that are checked against the rules, and `npm run engine:test` those of the solver.
