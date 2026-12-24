# Decisions and lessons learned

Read this before changing any mechanic. Each entry says what we did, why, and what breaks if you undo it.

## Platform and tech
- **Browser first.** It runs everywhere, levels can be shared by link, and nobody has to install anything. Mobile apps come later through a wrapper (Capacitor).
- **Matter.js 0.19.0 stays for now.** All the scripted mechanics and tests are built on it. Put it behind a thin physics interface in the TypeScript port. Consider Rapier (cross-platform deterministic) only if we add leaderboards or replays that must match bit for bit across browsers.
- **Hosting:** GitHub Pages now, and Firebase later when accounts are needed. See `HOSTING.md`.

## "Gameplay physics" over realism
Pure physics felt unfair or unreliable in several places. Each fix below came from testing.

1. **Trampoline bounce is scripted.** Matter's restitution made bounces inconsistent. The trampoline now reflects the normal velocity with a guaranteed minimum (9 px/step), applied *after* the solver.
2. **Basket is a soft net (owner report).** In level 2 the rubber ball kept bouncing out of the basket after a perfect shot. In a sweep of every trampoline placement, 15 of 71 shots that entered the basket bounced out. Contact from inside now kills most of the velocity and the inside is damped, so all 71 win. Contact with the rim from outside is **not** softened: a near miss must still feel like a near miss.
3. **Ropes are custom constraints.** Matter chains stretched under a heavy bowling ball. Ropes are now inextensible and allowed to go slack, solved after each step.
4. **Dominoes get a boost.** Matter's solver ate the energy in domino chains, which stalled after 2 or 3 pieces. A small angular push once a domino leans past 6° fixes it.
5. **Glove punch sets velocity in a zone.** It doesn't push with a moving kinematic body. That approach was unreliable with static bodies in Matter.
6. **Seesaw launch direction.** Because of how it is clamped, the catapult throws the ball up and back over the side that was hit. Level 6 is designed around this.
7. **Cannon trigger plate is generous** (40×16). It started smaller, and balls that rolled over the cannon missed it.
8. **Balloon tuning.** LIFT 0.46 with frictionAir 0.04 lets a balloon lift one rubber ball slowly and lets a free balloon rise briskly. Tied combinations crawl along sloped ceilings in about 8 to 10 s. Don't make it slower.

## Loopholes and findability (owner reports)
- **Cable max length (340 px).** In level 12 the owner wired the outlet straight to the fan, skipped the switch and won. Cables now have a maximum length, the UI shows a reach circle while you pull a cable, turns the line red when it's too long, and shows the message "הכבל קצר מדי, צריך לחבר דרך משהו באמצע". **Lesson:** every level needs shortcut tests (direct wiring, missing parts, alternative cheap paths), not only "solution wins, empty fails".
- **Magnifier rule relaxed, plus aim preview.** The original rule required the bulb to sit exactly behind the lens on its axis. Combined with a blocking wall, only about 1% of placements worked and the owner couldn't solve level 15. Now any lit bulb within 170 px powers the lens, and build mode shows the beam path and the bulb range. **Lesson:** measure findability (the share of reasonable placements that win), and add visual guidance when it's low.
- **Gear meshing indicator.** Mesh distance (46 to 60 px) is invisible otherwise, so a yellow dot shows meshed pairs in build mode.

## UX decisions
- Grid snap is 5 px and rotation snaps to 15°. Fine nudging uses the arrow keys. Precise aiming should come from **visual previews**, not finer snapping.
- The tray is a side column on desktop so it is visible without scrolling. Above 8 part types (the sandbox) it switches to 2 columns.
- Tap-to-arm (tap a card, then tap the board) works alongside drag, for touch screens.
- Link tools (rope, belt, cable) share one interaction: choose the tool, click the first endpoint, then the second. Only valid endpoints are highlighted.
- Unlinked fans and conveyors are always on, so the older levels still work. Linking them, or `powered: true`, makes them depend on power.

## Level design rules we follow
- Each new part gets a short showcase level first. Combination puzzles come later.
- The "empty board fails" test is mandatory.
- Prefer layouts where several distinct solutions exist (levels 1, 2, 8 and 15 all have more than one strategy).
- Backboards (tall walls behind baskets) make fast shots fair.

## Things the owner explicitly wants
- **The sandbox is a favourite.** It should grow: several saved machines, thumbnails, sharing, GIF capture.
- Shareable with others, history saved (code history in git, player progress, versioned levels), more challenges, and much better graphics.
- Ideas still open, inspired by the original's cover: cat and mouse with behaviours, a fish bowl, pulleys, a bucket that fills, candle, fuse, rocket and dynamite, and generator/motor parts.

## Levels 4 and 6 redesigned (2026-12-25, owner asked to ease the hard levels)
- **Level 6 had a loophole:** the player was given a ball and any ball counted, so dropping it straight into the basket won (62 spots on a 20 px grid) without the seesaw. The red ball is now fixed and is the goal (`goal.ids`), and the player gets only the seesaw. `tests/levels.test.ts` now checks every level for this ("cannot score with a ball of their own").
- **Level 6** needed two parts within a few pixels of each other. The ball starts higher, the basket is lower, and a back wall returns long shots: 55 winning spots on a 10 px grid (it was 20 for the seesaw and 7 for the ball), mostly without rotating.
- **Level 4** won at one angle only. A lower basket and a back wall make three angles win (0, 15 up and 15 down), so the untouched glove can win too. CI findability 0.1% → 0.6%.
- **Levels 11, 14 and 15 stay.** Their low CI score came from the metric: it counts every rotation and flip over the whole board, and moves one gear while the others stay. Up close, the scissors win at every angle over 81 spots and the lens at five angles over 89.
- The golden traces lock the mechanics, not the levels: redesigned levels keep their recorded version in `tests/golden/levels/`.
