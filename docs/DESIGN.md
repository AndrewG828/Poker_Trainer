# Design guide

The product in one line: **play no-limit hold'em for play money against near-GTO bots, and get better after every hand.**

Two feelings to aim for: a quiet, expensive card table, and a coach who says one clear thing at a time.
Mobile Safari in portrait comes first, then the installed web app, then desktop.

---

## 1. Principles

1. **One table, one light.** Neutral charcoal everywhere, a soft glow over the board, near-black edges. Cards are the brightest thing on screen.
2. **Glass floats, content does not.** Liquid Glass is only for controls that hover above content: round header buttons, the pot/blinds pill, the action dock, the tab bar, menus, sheets. Felt, cards, chips, seats, charts, lists and anything *inside* a glass panel are plain fills. Never glass on glass.
3. **Gold means two things only:** it is your turn, or somebody won.
4. **One colour per action, everywhere** – buttons, bars, range grids, coach text. Players learn the chart language while they play.
5. **Nothing jumps.** The dock has one constant height in all states. No floating labels at the seats: last action, equity, hand name and winnings all swap inside the seat plate.
6. **Celebrate decisions, not results.** Winning gets one calm second of gold. No sparks, no banners, no wood, no casino.
7. **Say it in plain words.** Two sentences at most, then a way to see more.

Kitsch to avoid: gold gradients on text, glossy bevels, all-caps slogans, neon felt, spinning chips, pop-ups, jackpots.

---

## 2. Tokens (`src/styles/tokens.css`)

```css
/* surfaces */
--bg-0:#0B0D11; --bg-1:#12151B; --bg-2:#1B2029; --line:rgb(255 255 255 / .10);
--page: radial-gradient(120% 80% at 50% 30%, #1B2029, #0B0D11 75%);
/* text */
--text:#F4F6F8; --text-2:#A9B1BD; --text-3:#818A98; --text-3-raised:#8F98A6; /* the last one on raised surfaces */
--gold:#E8C774;
/* actions: charts, bars, last-action text */
--fold:#3D6EE6; --check:#3CCB9F; --bet-s:#FFD166; --bet-m:#FF8C42; --bet-l:#DF3137; --allin:#8F1238; /* all-in always with a 1px outline of white at 25% */
/* actions: buttons with white labels */
--btn-fold:#2B303B; --btn-call:#0F7A5C; --btn-raise:#C2410C; --btn-allin:#A8152F;
/* grades, always with glyph + word */
--best:#2FBF9B; --good:#A7E3A1; --inaccuracy:#FFD166; --mistake:#FF8C42; --blunder:#DF3137;
/* suits on the card face, white to ivory (#F3F1EC) */
--suit-s:#15171C; --suit-h:#C41E1A; --suit-d:#1450F0; --suit-c:#1F7A59;
```

Bet colour by size: up to 40% pot `--bet-s`, up to 90% `--bet-m`, larger `--bet-l`, all-in `--allin`.
Text on yellow, light green, orange or teal fills is near-black (#101318); on blue, red and wine it is white.
`src/styles/contrast.test.ts` reads the values out of the stylesheets and computes every pair of text and ground, on the page and over whatever may lie under glass. A new colour or a new pair belongs in there.
`tokens.css` also sets the order of the style layers: base, glass, kit, cards, charts. The styles are the first imports of `main.tsx`, because a component that is loaded before them would put its own layer first.

Grade glyphs: best ★, good ✓, inaccuracy ?!, mistake ?, blunder ??. Draw them as text in a small filled circle; always next to the word.

Felt (radial-gradient(90% 62% at 50% 40%, c0 0%, c1 40%, c2 76%, c3 100%), plus `inset 0 10px 34px rgb(0 0 0/.5)` and, where the rail lies on it, `inset 0 2px 5px rgb(0 0 0/.45)`):

| felt | c0 | c1 | c2 | c3 |
|---|---|---|---|---|
| emerald (default) | #1A6A50 | #125042 | #0B3029 | #08231E |
| midnight | #1D3F73 | #142C56 | #0C1C3A | #081327 |
| graphite | #3A424F | #2A303A | #1A1E25 | #12151A |
| bordeaux | #6A2338 | #4C1829 | #2E0F1A | #1D0A11 |

Rail (`--rail`, `--rail-shadow`, for every table in the app): padded, not flat. `linear-gradient(180deg,#3E4551,#22272F 42%,#15181E)`, 1px top highlight white 22%, a faint light just inside the edge, a dark seam towards the cloth, one soft shadow `0 18px 40px rgb(0 0 0/.55)`.
Seat plate: `rgb(15 18 24/.92)` with a 1px inner line of white 12%. No blur.

Type: `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, Roboto, "Segoe UI", sans-serif`. Amounts: `ui-rounded, "SF Pro Rounded", -apple-system, system-ui` with `font-variant-numeric: tabular-nums`.
Scale (size/leading): 34/41 bold large title, 28/34, 22/28, 20/25 semibold, 17/22 body and headline, 15/20, 13/18, 12/16, 11/13. Nothing under 11px except the position badge (10px).

Radii: concentric. Child radius = parent radius − padding, minimum 10px. Capsules near screen edges.

---

## 3. Liquid Glass

The complete recipe lives in `src/styles/glass.css` and `src/ui/kit/glassEffects.ts`. Rules that must not be broken:

- One variable, `--lg-k` (0 clear … 1 tinted). Table controls .5, menus .6, tab bar .75, coach sheet .8, full-height sheet 1. The Settings slider writes a global value; surfaces add their own offset.
- The iOS look is a **bright line on the top and bottom walls** and a **dark hairline left and right**. No uniform white border.
- Never put opacity, filter, mask, clip-path or mix-blend-mode on a glass element's ancestor (the blur vanishes). Never fade glass itself: animate its transform and material, fade only its content.
- Refraction (`backdrop-filter:url()`) is Chromium only and switched on by a class from JavaScript, never by `@supports`.
- At most four glass elements on the table screen, blur ≤ 20px, nothing animating underneath all the time.
- White cards must never rest under glass that carries text. Where one passes, `--lg-through` limits how much of its light gets through: .44 under icons, .3 under white text, .16 under paler text.
- `data-glass="solid"` on `<html>` turns all glass opaque; the same happens for `prefers-contrast: more`, `prefers-reduced-transparency` and `forced-colors`.

---

## 4. App shell

Hash routes: `#play` (lobby), `#table`, `#friends` and `#friends/<code>`, `#hands`, `#hands/<id>`, `#ranges`, `#progress`. Settings is a sheet, opened with the gear button.

- Phone: floating glass tab bar at the bottom with Play, Hands, Ranges, Progress. Hidden at the table, and on the way to friends.
- From 760px: the same bar floats at the top centre. Content is centred, at most 1120px wide.
- `html, body` have the page's edge colour, do not scroll, and are `--app-h` high: `100dvh`, and `100vh` when installed, where `dvh` starts about 59px short on a notched iPhone. Whatever else depends on the height of the window uses `--app-h` too. Each screen has its own scroller with `overscroll-behavior: contain`.
- Every edge that carries controls respects `env(safe-area-inset-*)`, once.
- A tap on the tab one is on scrolls its screen to the top. A press beside an open menu closes the menu and does nothing else (`src/ui/kit/shield.ts`).
- What the finger holds is a control, not a web page: no selection, no callout, no dragged links, no zoom on a double tap. Safari forgets the last one inside everything that scrolls, so a new scroller says `touch-action: manipulation` again. Text fields are 16px, or the page zooms.
- The chevron at the end of a row says what a press leads to: right for another page, down for more of the row below it, both ways for a menu, next to the choice so far (`<Row chevron>`).
- Do not use `position: fixed` for the table's dock: the table screen is a grid (header, table, dock).

**Loading.** The lobby comes with the shell. In its first quiet moment it asks for the table and the engine, with the charts for the table that is most likely next. The other screens follow one after the other, so that later taps are instant. At last, and only in a built app, the app keeps itself on the device (`src/offline`): from the second visit on it opens without a connection. What did not arrive is not asked for again, because Safari remembers that it was not there. So a message about it never says "try again": it offers a fresh start, or says that there is no connection (`src/whenLoaded.ts`, `FailedScreen` in `src/App.tsx`).

**App icon.** `docs/icon.svg` is the source of the PNG icons in `public/`, and nothing in the app loads it. `apple-touch-icon.png` (180px) shows it to the edge, since iOS cuts the corners itself. `icon-192.png` and `icon-512.png` have corners of 22.5% cut out. `icon-maskable-512.png` goes to the edge again, with the spade at 84% (`scale(6.132)` in place of `scale(7.3)`), so that it stays inside the circle Android may cut. `favicon.svg` is a drawing of its own with fewer details.

### Lobby

- The first view looks finished although a button floats over it. On an upright phone the rows are laid out for that: money, table, number of players, opponents, stakes and buy-in, in this order. The drawn table takes the height the rows leave, and never less than eight chairs need (120px). At 390 × 664 the stakes are the last row above the button, at 440 × 763 the buy-in.
- Up to a height of 600px no row has room any more. There the view ends with the number of players, and the rows begin behind the button.
- A message never lies on the money. On phones it stands below the bankroll (`--toast-top`), elsewhere below the header.
- The list ends in the page just above the button: a short fade, then the solid colour of the page. No line is cut in two, and nothing shows between the button and the tab bar.
- A row says in one line what is chosen; what the choice is good for is said in its menu, where the choice is made.
- An open table comes first and has the primary button. The button for a new one steps back; on phones up to 600px high it waits below the seats.
- "Friends" stands beside "Sit down" and takes no height from the rows. Where the words of both do not fit it is a round button. A table with friends that is open comes first and alone: there is one engine, so the table for one waits.

---

## 5. Table screen

Design for **390 × 664** visible pixels (iPhone in Safari with its bars), not 844. Budget: header 44, table region 390 × 500, dock 120.

**Layout** comes from `layout(players, width, height)` in `src/ui/table/felt/layout.ts`. It chooses between upright phone, desktop and sideways phone, and is tested for 2–8 seats with zero overlaps, amounts of the highest stakes included. Do not position anything at the table any other way. Seat 0 is the hero at the bottom centre, the others follow clockwise from the hero's left. In a small region cards and table shrink first; seats and text stop where they could no longer be read.

- Side seats never sit level with the board on a phone.
- Bets lie beside side seats, below top seats and above the hero's cards. With seven players on an upright phone they take two rows above the board, which lies lower then.
- The dealer button lies on the felt beside the plate of its seat, for the hero beside his cards, and never in the way of an amount.
- Pot label above the board; side pots in one row under it, and they add up to the pot. The pot total appears once.
- Revealed cards grow upward over the avatar, never toward the pot.
- Who has folded sits in the dark: seats lose their card backs, seats and the hero's own cards go dark but stay solid, so that the rail never shows through. "Fold" itself stays a little brighter until the street ends.
- Sizes at scale 1 (portrait / desktop): hero cards 64×90 / 84×118, board 50×70 / 72×101, revealed 40×56 / 56×78, avatar 44 / 60, plate 76×30 / 128×44.

**Seat plate**, by priority: stack (13px bold, one decimal, bb by default), position badge on the avatar's outer edge, clear of the letter (the hero has no avatar: inside his plate), two card backs while in the hand, last action (replaces the name until the street ends, in the action's colour), name, 3px gold ring when it is that player's turn. Tap a seat for its style, blurb and observed statistics; the hero's own seat is not a button.

**Names of the seats** come from `src/poker/seatNames.ts` and from nowhere else: at the table, in lists, in charts, in the coach's sentences and for screen readers. To beginners the coach describes a seat they do not know yet instead of naming it: "an early seat". "UTG+1" is the widest short name, and a badge has room for it at every size. Where open cards cover the badge the position moves into the plate; there the stack comes first, and a position that does not fit beside it is left out.

**Sound and speech** of everything that happens at the table, and the call to the player, come from `Felt` and from nowhere else. A screen around it only adds what the table cannot know, such as the price of a call. `replay` switches the call off where a finished hand is played back.

**Cards** are SVG or DOM with SVG suits, never text glyphs. Aspect 1:1.4, radius 0.12w, one large index: rank weight 700 at 0.56w, small suit 0.34w under it, large suit 0.5w bottom right. "10" with −0.1em tracking. Under 30px width use solid suit-coloured tiles with a white rank (spade tile #3A404C).

### Dock (constant 120px: row A 40, gap 8, row B 54)

Three slots that never move in row B: Fold (flex 1) | Check or Call (1.25) | Bet or Raise (1.45).

| state | row A | row B |
|---|---|---|
| facing a bet | size presets | Fold · Call 11 · Raise to 47.5 |
| checking is free | size presets | Fold (dimmed 38%) · Check · Bet 18.4 |
| fine sizing | − slider + with preset ticks | Back · Call · Raise to 53.4 (117% pot) |
| waiting | Check/Fold · Call 11 · Call any | one quiet status line |
| hand over | one grade chip per decision | Review · Next hand |
| hand over, friends still looking | the same | Review · who is waited for, for the host "Deal now" |
| a turn was let pass | one quiet status line | I’m back |

- Presets **select**, only the Bet/Raise button **commits**. A preset shows its size (13px semibold) and the resulting total (11px).
- `raiseTo(f) = currentBet + f × (pot + toCall)`, rounded to 0.1bb, clamped. Preflop presets: opens in bb (2, 2.5, 3), re-raises as multiples (3x, 4x), then all-in. Selected at first against a raise is the size nearest to the charts: 3x, but 4x with a deep stack for a player who acts before the raiser on later streets, or when somebody has called the raise (`sizes.ts`).
- Slider uses the power curve in `sizing.ts` (pot-size bet at mid-track), ticks at presets with a 6px snap, 44px hit area, last step snaps to all-in.
- Second line on Call: price, for example "11 bb · need 31%" (setting: beginner and standard).
- Ignore taps for 300ms after the dock changes state, 600ms on "Next hand".
- Folding for free: first tap says "Checking is free", a second within 2s folds. All-ins and bets above 2× pot confirm in place ("Confirm all-in 89"), 2.5s, no dialog, can be turned off. After a key or a screen reader the question stands for 10s, and it is always read out. A size that was only asked about is not kept: without an answer, or after another play, the size from before is back.
- Commit on pointer-up inside the button; sliding off cancels.
- Desktop: same dock, 640px wide, centred, key hints on buttons. Sideways phone: 146px column on the right.
- Keyboard: F fold, C check/call, R bet/raise at the selected size, 1–5 presets, ↑↓ size by 0.5bb (Shift 5bb) with the focus on the slider, A all-in, Enter confirms, Esc back, Space next hand, V review, H hint. Ignore repeats and modifiers.

### Motion (ms at normal speed; fast ×0.6, turbo ×0.3, relaxed ×1.35)

Deal 260 per card, 55 apart · hero cards flip 240 · bet to spot 240 · pause after an action 250 · bets into the pot 400 after 300 · flop slides out 200 then three flips of 280, 90 apart · turn/river 160 + 260 · pause before the next street 350 · showdown flips 260, 120 apart, last aggressor first · winning five lift 200 · pot to winner 450 while the stack counts up · result hold 1000 · fold 220, moving 45% to the centre and fading · button press 100 · dock or sheet change 220. All-in run-out: 1250 between streets, equities count over 400.

- Movement easing `cubic-bezier(.22,.8,.24,1)`, chips to pot `cubic-bezier(.33,1,.68,1)`, exits `cubic-bezier(.4,0,1,1)`. Visible bounce only from sampled Web Animations keyframes (`springFrames`). No CSS `linear()` for table motion, no overshooting béziers, no `playbackRate`, no per-frame React state.
- Animate transform and opacity only. No `will-change` and no `preserve-3d`: each side of a turning card has its own perspective, and at rest only one side exists.
- Two cards never turn like one door: the second follows a fifth of the time later. A shadow stays on the table and narrows while its card turns. Bets land on top of each other and are a stack before the pot takes them over.
- Numbers count in the steps they are written in: 0.1bb, or a cent. Anything smaller would be shown as "<0.1" on the way to 0, an amount that nobody has (`countTo` in `src/ui/kit/counting.ts`).
- State first, motion second: the game state is committed before its animation plays. A tap on the felt skips the current animation.
- Bot thinking time depends on action and pot size only, never on hand strength: fold 350–700, check 400–800, call 600–1100, raise 800–1600, up to 2600 for all-ins and big river bets.
- Reduced motion: every movement becomes a 150ms cross-fade.
- When the hero folds, the rest plays at 0.3× and "Skip to result" is offered.

### Showdown

Winning five rise 4px with a 2px gold ring and a soft glow; those at an opponent's seat only get the ring, because the header is close above. All other cards drop to brightness .55, saturate .7. The winner's plate shows the amount and the hand name. All-in equity replaces the stack ("14%") with a 3px bar.

### Playing with friends

The same table, with the same dock, card and sheets. `state.company` says that friends are there, and components take the session from `useSession()`, never from `src/game/app.ts`.

- `src/ui/friends` has the way in, the room before the first hand, and the words for everything that can go wrong. A message says what happened and what to do next, in two sentences.
- The code is the largest thing in the room, since it is read aloud. A link is shared where the system can, otherwise copied, otherwise shown to be selected: without https there is neither a share menu nor a clipboard.
- The pill at the top holds the code and opens the list of people. When the line is cut, the pill and the status line say so. The table stays as it is.
- Bots think, people are waited for. A person has no style and no blurb on their sheet, only what they have done.
- The time for a decision is shown for its last 20 seconds, on the edge of the dock. It is read out at 20, 10 and 5. No sheet may hide the own turn: those that only show something close, and over the settings or a question a message tells the turn and the last 20 seconds.
- When no answer came in time, the status line says what the table has done for the player. As long as they are away, "I’m back" stays in sight, so the review card does not open by itself.
- The light on "Next hand" shows when the next hand comes at the latest. Whoever reads the review does not see it and is told 10 seconds before.
- An answer has to reach the dealer. Until then the dock keeps its last state and takes no press.
- The chips are only for this table. No bankroll, no top-up, no retry, and no part in any sum of money. The hands count for the play.
- Cards that this device was never told are in no drawing, no number and no text (`HandConfig.hidden`). In the replay of such a hand nobody else's cards can be turned up.
- Only leaving asks a question, once. Going to the lobby does not, because the table goes on.

---

## 6. Review

**Card** (slides up over the dock area after the hand, about 45% of the height, no scrim, the table stays readable):
1. Verdict: glyph + word + street. Beginners have the cost on the right of the headline ("−3.7 bb"), the others in the row of what they did.
2. Headline, at most six words.
3. Moves: "Best move" and "Second best", each with its colour and its play in the fewest words ("Call", "Bet 8", "All-in"). What the hero did has the "You" badge, or a third row "You" if it was neither.
4. Explanation, at most two sentences.
5. Price bar: 0–100% track, tick at "needed", marker at "you had". If the chance is only known as a span ("35 to 50%"), a pale band behind the marker shows it, and with the tick inside the band the bar is neutral, neither good nor bad. For bets: "must fold" against "folds".
6. Strategy bar in action colours, the hero's action outlined. Not for beginners, and not on low phones, where the board needs the room.
7. Result strip: net amount, and a separate neutral luck chip.
8. Buttons: Retry, All streets, Next hand.

A hand without mistakes is one sentence, the street and the price of the decision it is about, and the moves of that decision. Where one of them only counts as fine because the numbers are too rough to call it a mistake, the card opens with that decision instead and says so.

**Moves** (`moves.ts`) are the same rows on the card, in the sheet and in the hint, where nobody has done anything yet and "You" is missing. Only a hint against particular players has rows of its own, see below.
- The first one agrees with the words above it: what the hero did where that is "Best", or "Good" and what balanced play mostly does, the right size where only the size was wrong, and otherwise what balanced play recommends (`leadOf`). The table of actions starts with the same play, and the moves keep its order. Sizes worth the same are one move: "Bet 8 or 12", from three on "Bet 8 to 18", and raises as "Raise to 24, 30 or 36". A size that is worse is a move of its own. All-in always is.
- How far a move is behind is said in words to beginners, from "just as good" to "much worse", by the grade the coach would give for it and by the amount: from 2 bb on it is "worse", or "probably worse" where the coach forgives it, and from 10 bb that are certain "much worse". The others read the number, "same" where nobody can tell the difference, and "at least" where the estimate is rough.
- A move never looks closer to the best one than a move above it. Nobody is advised to fold where checking is free. Where there was nothing to decide, there are no rows.
- After a good read the rows go by these very players, and "Against Otis" stands above them. Where the hero did what pays against them and balanced play recommends something else without calling it an error, as after a hint, the rows stay with balanced play and say "In balanced play".

**Sheet** (full height): timeline with one graded dot per decision, opening on the costliest. Tabs **Decision · Range · Luck**.
- Decision: the moves in a box under the headline, then the reason. Table of actions (solver plays %, EV, vs best), sorted by EV, hero's row marked. Below: pot, to call, needed, you had, SPR, folds.
- Range: 13×13 grid, each cell a horizontal split by action share, fill height = how much of the hand is in the range, hero's cell ringed. Press and drag to read a cell in a magnified read-out above the finger. The opponent's range by strength class.
- Luck: win chance per street against the range (solid) and against the real cards (dotted), clearly marked as hindsight.

**Against the people at the table.** Balanced play sets the grade. What works better against this very player is a second voice, marked with an eye and never mixed with the first:
- Card: one line under the explanation, "Against Otis: leave out the bluff +4.7 bb". It opens the review of this decision at the section about them. Whoever has followed such a hint reads the same reason afterwards ("Right to bet bigger", since "bet bigger" would ask for even more), unless the full calculation of the review no longer finds the gain. After a good read it stands above the moves as "Against Otis".
- Decision: a section "Against Otis" with the play, what it gains, the habit behind it in numbers, and a bar per play. A blue mark in each bar shows balanced play.
- Hint: here the advice against these players leads, with balanced play beside it.
- An error that earns more against them than the usual play is "Good" with a small eye, and "Good read" in words. Where it is only about as good, it is a plain "Good". Where the usual play still looks better, the words say so.
- If there are no such numbers, nothing is shown, and the hint says that its numbers assume balanced play.

Verdict first, then the reason, then result and luck. Never open with the money. Whole percents, 0.1bb. In dollars a cost is rounded to the same tenth of a big blind, by one rule for the chip, the lists, the card and the review (`costOf`). A column of dollars has two decimals everywhere as soon as one amount in it needs them. The percents of one mix always add up to 100, in the bar, in the ring and in its legend (`mixPercents`).

## 7. Voice

- "You needed 25%, you had 34%." Not "your equity exceeded the pot odds".
- About the play, never the player: "this call was too loose".
- "About" before any EV. Name hands: "AK, KQ and AJ have it dominated".
- Never "unlucky" when the decision was a mistake. Never praise a win that contained one without naming it.

## 8. Accessibility and quality bar

- Contrast 4.5:1 for text (3:1 from 24px, or 18.66px bold). Hit areas at least 44×44, also where the drawing is smaller.
- Everything reachable by keyboard, visible focus ring, `aria-label` on icon buttons, results announced in a `role="status"` region. At the table the focus stays in the dock from one turn to the next, or goes to the review that covers it. A sheet that is closed with the keyboard gives the focus back to the button that opened it with a key. As soon as the mouse was used for either, nothing gets it, so that Space deals the next hand. Around a slider only the thumb has a ring.
- Colour is never the only signal: words, glyphs and positions carry the meaning too.
- A range grid is one picture, so every hand also lies as unseen text where it is drawn. Name the arrow keys only where there is a keyboard.
- Where the system chooses the colours (`forced-colors`), `src/styles/forced-colors.css` keeps the drawings, gives every surface an edge and shows a selection in `Highlight`. A new drawing or a new kind of selection belongs in there.
- `prefers-reduced-motion` and the in-app setting are both honoured.
- No layout shift, no horizontal scrolling at 320px and up, no console errors.
- Check at 375×553, 390×664, 402×681, 440×763, 844×390 sideways, 768×1024, 1280×720, 1440×900, with 2, 3, 6 and 8 players.
