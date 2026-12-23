# Working on Poker Trainer

No-limit hold'em against near-GTO bots with a coach. TypeScript, React, Vite; solver in Rust compiled to WebAssembly. It all runs in the browser.

- `src/poker/` is the single source of truth about a hand.
- UI work follows `docs/DESIGN.md`; engine and coach work follows `docs/ENGINE.md`.
- Bots are never told an opponent's cards. Keep it that way.
- Do not write code comments unless absolutely necessary, such as a hazard the code cannot express. Never use a comment to justify or excuse weak work. Fix the code instead.
- To prove a change works, follow `.claude/skills/verify-poker-trainer/SKILL.md`.
