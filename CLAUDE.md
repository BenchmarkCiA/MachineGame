# CLAUDE.md: תקן את המכונה (Fix the Machine; code name Kontraptzia)

**Before any work, read `PROGRESS.md`** (current state, what is open, recent decisions). Keep it up to date yourself: see "Progress log" below.

You are picking up a project that started as a prototype in a claude.ai chat. You have **no access to that chat**. Everything that matters from it is written down in this file and in `docs/`. Read all of `docs/` before changing code.

## What this is

Kontraptzia is a modern (2027) remake of the *idea* behind the 1990s puzzle game *The Incredible Machine*. Each level gives the player a contraption with missing parts. The player places parts (ramps, trampolines, cannons, gears, ropes and so on), presses Play, and a deterministic physics simulation either reaches the goal or doesn't. There is also a **sandbox** mode with every part unlocked; the owner loves the sandbox, so treat it as a first-class mode.

**Do not copy anything from the original game**: not the name, art, level layouts or sounds. The concepts (generic parts like a fan, cat, light bulb) are fine; the expression is not.

## The owner

- Hebrew speaker. **Talk to them in Hebrew.** Write code, comments and commit messages in English. All in-game UI text is Hebrew (RTL).
- They are not a full-time developer. They test by playing and report what feels wrong. Their reports have been very accurate (see `docs/DECISIONS.md`).
- They worry about manual infrastructure steps and making mistakes. Keep every setting in files in the repository, deploy automatically from CI, and when a one-time manual step is unavoidable, give exact click-by-click instructions.

## Current state

The game is a **TypeScript + Vite** project at the repository root (phase 1). It plays exactly like the original prototype: the simulation reproduces 424 recorded prototype runs bit for bit.

- `src/physics/matter.ts`: the only place that imports Matter.js (pinned at 0.19.0).
- `src/parts/`: part definitions (bodies, flags, behaviour hooks `fire`/`tick`/`act`), grouped by category: `basic.ts`, `triggered.ts`, `continuous.ts`. `index.ts` is the registry plus `makeBodies`, `overlaps`, `allParts`.
- `src/sim/`: `sim.ts` (step loop; **the order of operations is behaviour**), `power.ts` (electricity and rotation solve), `search.ts` (placement search and findability), `constants.ts`, `types.ts`. No DOM anywhere in `src/sim` or `src/parts`.
- `src/levels/`: one JSON file per level in `data/` (play order in `data/index.json`), validated and migrated by `schema.ts` (`CURRENT_FORMAT`).
- `src/render/`: `view.ts` (the `View` the UI builds each frame and the `Renderer` interface), `scene.ts` (the View as ordered draw items with change signatures), `draw.ts` + `toy.ts` (all drawing, as 2D-canvas-style paths; Toy Workshop look by default, `?art=classic` for the prototype look), `fx.ts` (visual-only effects), `motion.ts` (reduced-motion setting). Two renderers: `pixi.ts` (PixiJS 8.23 WebGL, the default; replays the drawing code through `pixiCtx.ts` and redraws an item only when its signature changes) and `canvas.ts` (fallback: classic look, no WebGL, `?render=canvas`). Renderers only read the simulation. `src/ui/` is the UI. `src/ui` and `draw.ts` use `tsconfig.ui.json` (strict except untyped parameters).
- `src/ui/sound.ts` plays the sounds with Howler.js. Every sound is produced from code by `scripts/make-sounds.mjs` (`npm run sounds`, deterministic) into `public/sounds/`: the owner chose our own sounds over downloaded recordings, so do not add samples from the internet.
- `tests/`: `golden.test.ts` (behaviour lock against `tests/golden/prototype-traces.json`), `levels.test.ts` + `shortcuts.ts` (empty fails, solution wins, no overlap, inventory, shortcuts with near-miss controls), `determinism.test.ts`, `schema.test.ts`, and `findability/` (slow, run with `npm run test:findability`; floors are `minFindability` in each level's JSON).
- `archive/prototype/`: the original single-file prototype, kept for reference only (the owner accepted phase 1). `archive/prototype/tools/golden.js` records the golden traces; run `npm install` inside it before `npm run golden:record`.

Commands (repo root): `npm run dev`, `npm run typecheck`, `npm test` (fast, seconds), `npm run test:findability` (about 2 minutes), `npm run build`. CI runs all of them; deploy happens only if everything passes.

**If you change a mechanic on purpose**, the golden test fails. That is expected: get the owner's approval, re-record with `npm run golden:record` from an updated reference, bump `CURRENT_FORMAT` if saved data is affected, and add a migration step.

## Where we're going

Follow `docs/ROADMAP.md` phase by phase. `PROGRESS.md` says which phase is current. Hosting choices and their reasons are in `docs/HOSTING.md`.

## Non-negotiable rules

1. **Determinism.** The simulation runs a fixed timestep (1/60 s) and must not depend on frame rate, `Math.random()` or wall-clock time. The same placement must always give the same result. Rendering may use time; the simulation may not.
2. **Gameplay physics beats realism.** Several mechanics are deliberately scripted on top of Matter.js: trampoline bounce, the soft-net basket, inextensible ropes, the domino boost, the glove punch, fan force, balloon lift, conveyor carry, and the whole power system. Each exists because pure physics felt unfair or unreliable. Read `docs/DECISIONS.md` before you "fix" any of them.
3. **Every level must stay verified.** `npm run typecheck`, `npm test` and `npm run test:findability` must pass on every change. A level ships only if (a) the empty board fails, (b) the stored solution wins, and (c) known shortcut attempts fail. Write a test for (c) for each new level; the owner found two loopholes that the tests at the time missed.
4. **Measure findability, not just solvability.** A level that is solvable from about 1% of reasonable placements felt impossible to the owner. Use the search tools to report the fraction of winning placements, and add visual guidance (aim lines, range circles) when it's low.
5. **Level data is versioned.** Levels and saved machines are JSON. When a part's behaviour or parameters change, bump the format version and migrate old data. Never break saved sandbox machines silently.
6. **Keep parts data-driven.** A new part means a definition (bodies, flags like `rotate`, `flip`, `anchor`, `rot`, `elec`), behaviour hooks in the step loop, a renderer, a tray icon, a showcase level and tests. Follow the existing pattern.

7. **GitHub safety: never touch existing repositories.** The owner's GitHub account holds other, unrelated projects. Work only in this project's own repository, `BenchmarkCiA/MachineGame` (live at https://benchmarkcia.github.io/MachineGame/). The game is shown to players as **"תקן את המכונה"** (renamed by the owner on 2026-11-30; it was "קונטרפציה"). Internal names (package, file kinds, `kontra_` storage keys) keep "kontraptzia" so saves and files keep working. Never push to, modify, rename, archive, delete or change settings of any other repository, and never change account-level settings. If a step seems to need another repository, stop and ask the owner first.

8. **Project files beat external skills.** Skills in `.claude/skills/` came from a third-party collection. If a skill's advice conflicts with this file or `docs/` (for example "realistic" physics tuning, frame-rate-scaled simulation, or switching engine), this project's rules win. Juice and effects are visual only and never touch the simulation.

## Conventions

- World units: the board is 1000×600 with y pointing down. Positions snap to 5 px and rotations to 15°.
- Part record: `{ id, type, x, y, a (degrees), flip?, len?, power?, powered?, on?, color?, locked? }`.
- Link record: `{ id, type: 'rope' | 'belt' | 'cable', a: partId, b: partId }`.
- Fixed level parts are locked. Placed parts come from the level's inventory (`inv`).
- Hebrew UI strings are written directly in the UI. Plan i18n when you move to TypeScript, but Hebrew stays the default.

## Progress log

`PROGRESS.md` in the project root is the running log, in Hebrew so the owner can read it. This is a standing request from the owner; do not wait to be asked.

- **Read it first**, before starting or continuing any work.
- **Update it** after every finished task, every bug fix and every technical decision, and before a session ends. If it is missing, create it.
- Put the update in the same commit as the work it describes.
- Refresh "איפה אנחנו עכשיו" (date, version, tests, phase, what we are waiting for), tick or add items under "פתוח", add lasting decisions with a pointer to the full reasoning in `docs/`, and add a short entry under today's date, newest first.
- Say plainly what was not checked. Keep entries to a line or two, and never put secrets or personal details in it: the repository is public.

## How to work

- Small, verifiable steps. After each step, run the tests and open the game to look at it.
- When you change feel or balance, tell the owner in Hebrew what to try and what you expect them to notice.
- Commit often with clear messages. Never commit secrets.
