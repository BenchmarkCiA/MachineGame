# CLAUDE.md: Kontraptzia (קונטרפציה)

You are picking up a project that started as a prototype in a claude.ai chat. You have **no access to that chat**. Everything that matters from it is written down in this file and in `docs/`. Read all of `docs/` before changing code.

## What this is

Kontraptzia is a modern (2027) remake of the *idea* behind the 1990s puzzle game *The Incredible Machine*. Each level gives the player a contraption with missing parts. The player places parts (ramps, trampolines, cannons, gears, ropes and so on), presses Play, and a deterministic physics simulation either reaches the goal or doesn't. There is also a **sandbox** mode with every part unlocked; the owner loves the sandbox, so treat it as a first-class mode.

**Do not copy anything from the original game**: not the name, art, level layouts or sounds. The concepts (generic parts like a fan, cat, light bulb) are fine; the expression is not.

## The owner

- Hebrew speaker. **Talk to them in Hebrew.** Write code, comments and commit messages in English. All in-game UI text is Hebrew (RTL).
- They are not a full-time developer. They test by playing and report what feels wrong. Their reports have been very accurate (see `docs/DECISIONS.md`).
- They worry about manual infrastructure steps and making mistakes. Keep every setting in files in the repository, deploy automatically from CI, and when a one-time manual step is unavoidable, give exact click-by-click instructions.

## Current state

- `prototype/` is a **working, playable** prototype: plain JavaScript, Matter.js 0.19.0, a canvas renderer, one HTML file.
  - `prototype/src/core.js`: part definitions and the simulation. There is no DOM in it, so it runs in Node.
  - `prototype/src/levels.js`: 15 levels plus the sandbox. Each level has a verified solution (`sol`).
  - `prototype/src/ui.js`: rendering, input, tray, toolbar, sound and win flow.
  - `prototype/src/shell.html`: page layout and CSS. `npm run build` inlines everything into `prototype/index.html`.
  - `prototype/tests/test-levels.js`: for every level, checks that the empty board fails, the solution wins, the solution doesn't overlap anything, and the solution fits the level's inventory.
  - `prototype/tools/search.js` and `probe.js`: brute-force placement search, used to design and tune levels (see `docs/LEVEL_DESIGN.md`).
- Open `prototype/index.html` in a browser to play it. Do this before anything else, so you know what you're rebuilding.

## Where we're going

Follow `docs/ROADMAP.md` phase by phase. Phase 1 turns the prototype into a real TypeScript and Vite project with CI and automatic deploys to GitHub Pages, with **no change in behaviour**. Hosting choices and their reasons are in `docs/HOSTING.md`.

## Non-negotiable rules

1. **Determinism.** The simulation runs a fixed timestep (1/60 s) and must not depend on frame rate, `Math.random()` or wall-clock time. The same placement must always give the same result. Rendering may use time; the simulation may not.
2. **Gameplay physics beats realism.** Several mechanics are deliberately scripted on top of Matter.js: trampoline bounce, the soft-net basket, inextensible ropes, the domino boost, the glove punch, fan force, balloon lift, conveyor carry, and the whole power system. Each exists because pure physics felt unfair or unreliable. Read `docs/DECISIONS.md` before you "fix" any of them.
3. **Every level must stay verified.** `npm test` must pass on every change. A level ships only if (a) the empty board fails, (b) the stored solution wins, and (c) known shortcut attempts fail. Write a test for (c) for each new level; the owner found two loopholes that the tests at the time missed.
4. **Measure findability, not just solvability.** A level that is solvable from about 1% of reasonable placements felt impossible to the owner. Use the search tools to report the fraction of winning placements, and add visual guidance (aim lines, range circles) when it's low.
5. **Level data is versioned.** Levels and saved machines are JSON. When a part's behaviour or parameters change, bump the format version and migrate old data. Never break saved sandbox machines silently.
6. **Keep parts data-driven.** A new part means a definition (bodies, flags like `rotate`, `flip`, `anchor`, `rot`, `elec`), behaviour hooks in the step loop, a renderer, a tray icon, a showcase level and tests. Follow the existing pattern.

7. **GitHub safety: never touch existing repositories.** The owner's GitHub account holds other, unrelated projects. Work only in this project's own repository, `BenchmarkCiA/MachineGame` (live at https://benchmarkcia.github.io/MachineGame/). The game itself is still called Kontraptzia. Never push to, modify, rename, archive, delete or change settings of any other repository, and never change account-level settings. If a step seems to need another repository, stop and ask the owner first.

## Conventions

- World units: the board is 1000×600 with y pointing down. Positions snap to 5 px and rotations to 15°.
- Part record: `{ id, type, x, y, a (degrees), flip?, len?, power?, powered?, on?, color?, locked? }`.
- Link record: `{ id, type: 'rope' | 'belt' | 'cable', a: partId, b: partId }`.
- Fixed level parts are locked. Placed parts come from the level's inventory (`inv`).
- Hebrew UI strings are written directly in the UI. Plan i18n when you move to TypeScript, but Hebrew stays the default.

## How to work

- Small, verifiable steps. After each step, run the tests and open the game to look at it.
- When you change feel or balance, tell the owner in Hebrew what to try and what you expect them to notice.
- Commit often with clear messages. Never commit secrets.
