# Roadmap

Work phase by phase. Each phase ends with every test green, the game deployed, and a short Hebrew summary for the owner telling them what to try.

## Phase 0: GitHub (owner + Claude Code, about 30 minutes)
- [x] Create the repository and push this package (follow `README.md` → "הקמת GitHub").
- [x] Turn on GitHub Pages with Source set to "GitHub Actions".
- [x] Confirm `.github/workflows/deploy.yml` ran: tests pass, and the prototype is live at https://benchmarkcia.github.io/MachineGame/.

## Phase 1: Real project, same game
Goal: a TypeScript and Vite codebase that plays **exactly** like the prototype.
- [x] Scaffold Vite with TypeScript at the repo root (the prototype now lives in `archive/prototype/`).
- [x] Split `core.js` into modules (parts are grouped by category in three files rather than one file per part): `physics/` (Matter adapter), `parts/` (definition, behaviour hooks, metadata), `sim/` (step loop, power solver, links, goal), `levels/` (JSON files plus a schema).
- [x] Level JSON schema with `formatVersion`, validated at load. Migration function stub.
- [x] Port the renderer and UI. Keep the canvas renderer for now; PixiJS comes in phase 2.
- [x] Vitest suite:
  - every level: empty fails, solution wins, no overlap, inventory respected (port `tests/test-levels.js`);
  - **shortcut tests** per level (for example level 12: a direct outlet-to-fan cable must not win);
  - **findability report**: run the placement search per level and print the share of winning placements. Fail CI below a threshold the level declares (for example `minFindability: 0.02`);
  - determinism: run each solution twice and compare the final body states exactly.
- [x] Update the GitHub Actions workflow: install, typecheck, test, build, deploy to Pages. Deploy only if the tests pass.
- [x] Golden traces: 424 prototype runs (every solution, 26 nudged variants per level, empty boards, 4 sandbox machines) reproduced bit for bit.
- [x] Acceptance: the owner played all 15 levels and the sandbox and found no difference (2026-11-29). The prototype moved to `archive/prototype/`.

## Phase 2: Graphics and sound
- [x] Rendering with PixiJS (WebGL) behind a renderer interface. The simulation must stay untouched. (`src/render/pixi.ts`; the shared drawing code is replayed into Pixi by `src/render/pixiCtx.ts`, one cached Graphics per scene item from `src/render/scene.ts`. Canvas stays as the fallback: classic look, no WebGL, or `?render=canvas`.)
- [x] Art direction chosen: **Toy Workshop**, see `docs/ART_DIRECTION.md`.
- [x] Hero part in game at real scale (trampoline), approved by the owner.
- [x] All parts, links, overlays and UI in the Toy Workshop style; the default look since 2026-11-29 (`?art=classic` shows the old look).
- [x] Art direction document, then a coherent illustrated set for all 24 parts, the board and the frame. (Drawn as vector paths in code, `src/render/toy.ts`, rendered by both renderers; no texture atlas needed so far.)
- [x] Animation: squash and stretch on the trampoline, glove spring, gear teeth, mouse run cycle, windmill, bulb glow, lens beam shimmer, balloon pop burst, rope burn embers, dust puffs on impacts.
- [x] Particles for smoke, sparks, confetti on a win, and wind streaks (`src/render/fx.ts`).
- [x] Sound with Howler.js: our own produced effects per part (`scripts/make-sounds.mjs`, `npm run sounds`, no samples or downloads), a music loop for levels and one for the sandbox, and separate volumes for effects and music.
- [x] Polish: board shake on the cannon (off with reduced motion); win sequence with rings and confetti from the basket.
- [x] Accessibility: full keyboard play (Enter on a tray card places the part; on the board Tab cycles parts or link endpoints, Enter picks, arrows/Q/E/F/Delete/Space; announcements in a live region), signals that don't rely on colour alone (no-entry sign on a bad spot, solid vs dashed beam preview, moving pulses on a live cable, a tick on solved levels, switch lever and lamp), and a motion setting (device, full, reduced) next to the volumes.

## Phase 3: Level editor and sharing (no server yet)
- [x] An in-game editor: the sandbox is where you build (fixed parts are whatever you keep); "turn into a challenge" sets the inventory (the parts you take out) and the goal ball (numbered picture, or any ball), runs the test-suite checks plus an own-ball shortcut check, and measures findability in a Web Worker. Still possible later: a separate editor for parts the player can't own, like walls.
- [x] Share a level by link: compress the level JSON into the URL fragment. (`src/levels/share.ts`: deflate + base64url in `#l=...`, validated and size-capped on open; tests in `tests/share.test.ts`.)
- [x] Export and import a level or machine as a file. (`*.kontraptzia.json`, `src/levels/files.ts`, validated with `parseLevel` before saving.)
- [x] **Sandbox machine → challenge (owner request).** From any saved sandbox machine, "turn into a challenge": the owner picks which parts to remove; those become the level's inventory (`inv`), the removed placement becomes `sol`, and the rest becomes locked fixed parts. Before saving, run the same checks as the test suite (empty fails, solution wins, no overlap) and show a findability score. Saved as versioned level JSON, playable and shareable like any other level.
- [x] Sandbox upgrade: several named machines saved locally, thumbnails, duplicate, delete. (The sandbox board also survives a reload.)
- [x] GIF or WebM capture of a run (for social media). ("הקלט": replays the run and records the board with the game's sound, MP4 where the browser can, else WebM; stops 2.5 s after the win or at 30 s; preview, download, share. `src/ui/record.ts`.)

## Phase 4: Accounts and cloud (Firebase)
- [ ] Firebase Auth (Google sign-in) and Firestore. Security rules live in the repo and deploy from CI.
- [ ] Cloud sync for progress and sandbox machines.
- [ ] Community gallery: publish a level, play it, like it, report it. Before publishing, the server-side check requires a stored solution that actually wins.
- [ ] Simple moderation.

## Phase 5: Content
- [ ] Cat and mouse with behaviours (the cat chases the mouse, the mouse flees the cat, the cat is distracted by a fish bowl).
- [ ] Pulley with rope, a bucket that fills, candle, fuse and rocket, dynamite, a generator (rotation to electricity), a motor (electricity to rotation).
- [ ] Level packs (about 10 levels per pack, rising difficulty), a daily puzzle, and star ratings (fewer parts, faster time).

## Phase 6: Mobile and stores
- [ ] PWA install, offline play.
- [ ] Capacitor builds for iOS and Android. Touch UX pass.
