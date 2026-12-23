---
name: verify-poker-trainer
description: "Prove a Poker Trainer change works by running the app and engine tests, building, and playing a real hand in a browser through to the coach's review. Use after changing rules, the engine, bots, the coach or the UI."
---

# Verify Poker Trainer

Run every command from the root of a checkout of `AndrewG828/Poker_Trainer` unless a step says otherwise.

Needs Node 22.12 or later. Rust only for engine work.

## 1. Check and build

```bash
npm ci
npm test
npm run build
```

`npm test` takes a couple of minutes and includes hands played with the real engine.

## 2. Engine (after changing `engine/`)

```bash
rustup target add wasm32-unknown-unknown
npm run engine:test
npm run engine:build
npm test
```

The app loads the checked-in `src/brain/engine.wasm`, so an engine change reaches it only after `engine:build`. Commit the new file with the source. A different Rust toolchain can change the file with no source change; do not commit that.

Strength claims need the measurement tools described in `docs/ENGINE.md`, not the unit tests.

## 3. Play a real hand

```bash
npm run build
npm run preview -- --port 4173 --strictPort
```

With the server running, save this as `drive-ui.mjs` in a temporary directory outside the repo:

```js
import { chromium, devices } from "playwright";
const browser = await chromium.launch();
const { defaultBrowserType, ...phone } = devices["iPhone 14"];
const page = await browser.newPage(phone);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto("http://localhost:4173", { waitUntil: "load" });
await page.getByRole("button", { name: /^Sit down/ }).click();
const act = page.getByRole("button", { name: /^(Check|Call|Fold \d|Fold$)/ }).first();
const next = page.getByRole("button", { name: "Next hand" });
await act.waitFor({ timeout: 60000 });
await page.screenshot({ path: "table.png" });
while (!(await next.isVisible())) {
  if (await act.isVisible()) await act.click().catch(() => {});
  await page.waitForTimeout(1000);
}
await page.screenshot({ path: "review.png" });
console.log(JSON.stringify({ errors }));
await browser.close();
```

```bash
npm i playwright
npx playwright install --with-deps chromium
node drive-ui.mjs
```

Open `table.png` and `review.png`: the table with your cards and actions, then the coach's review. `errors` should be empty. The script only checks, calls or folds. Extend it to reach what you changed (raises, later streets, settings, the ranges screen).

It emulates an iPhone's size and touch in Chromium. Mobile Safari, the first target in `docs/DESIGN.md`, is not covered; say so.

## Report

Say what ran and what it showed, and what was not run.

## Keep both copies the same

This skill has two identical copies. When you change one, make the same change in the other:

- Claude Code: `.claude/skills/verify-poker-trainer/SKILL.md` in `AndrewG828/Poker_Trainer`
- Perplexity: `verify-poker-trainer` at https://www.perplexity.ai/computer/skills
