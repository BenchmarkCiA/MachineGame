# Game design: תקן את המכונה (code name Kontraptzia)

## Core loop
1. **Build mode.** Time is frozen. The player drags parts from the tray onto the board, rotates them (15° steps), flips direction-sensitive parts, resizes ramps and conveyors, and connects links (rope, belt, cable) by clicking two endpoints. Placements that overlap other parts are refused (the outline turns red).
2. **Run mode.** Play starts the simulation. Reset returns to the exact pre-run state. The player can't edit during a run.
3. **Win.** The goal object (by default a red `ball`, or specific ids, or `cannonball`) stays inside a basket for 12 steps (0.2 s). An overlay then offers "again" and "next level".

Extras that already exist: hint (shows the stored solution as a ghost for 3.5 s), undo (Ctrl+Z, 80 steps), clear, 2× speed, sound toggle, progress saved in localStorage, and keyboard shortcuts (Q/E rotate, F flip, Delete, arrows nudge 5 px or 20 px with Shift, Space play/reset, Esc cancel).

## Board
- 1000×600 world units with y pointing down. An invisible floor sits at y = 600 (its top surface is at 590).
- Fixed timestep of 1/60 s. Matter.js gravity y = 1, which works out to about 0.277 px/step² of acceleration.
- The simulation removes bodies that leave the board (y > 750, or x < −250, or x > 1250).

## Parts (24)
Numbers are the current tuned values, now in `src/parts/` and `src/sim/` (originally `archive/prototype/src/core.js`). Velocities are in px per step.

### Basic physics
| Part | Hebrew | Behaviour |
|---|---|---|
| ball | כדור גומי | r 15, restitution 0.55, light. The default goal object. |
| bowling | כדור באולינג | r 20, density 0.012 (about 14× heavier than the ball), almost no bounce. |
| ramp | מגלשה | Static plank 12 px thick, length 80 to 280 (step 40, default 200), low friction. |
| wall | קיר | Static rectangle, used for level geometry only (not in the tray). Friction 0.6, or `friction` per wall. |
| trampoline | טרמפולינה | Static, 90 wide. **Scripted bounce:** normal velocity out = max(0.95 × in, 9) along the trampoline's up normal, with an 8-step cooldown per body. |
| seesaw | נדנדה | Pivoted plank 210 long with end lips, clamped to ±24°. Hitting the clamp stops the plank dead, which catapults whatever sits on the other end. The launch goes **up and back over the side that was hit**. |
| nail | מסמר | Static anchor point with no collision. Only used for ropes. |
| domino | דומינו | 10×56, friction 0.3. **Boost:** once a domino leans past 6° it gets +0.0035 rad/step angular velocity until 80°, so chains don't stall. |
| spikes | קוצים | Static strip 60 wide. Pops balloons. |
| basket | סל | Goal container, 96 wide. **Soft net:** a body that touches it from inside loses 65% of its horizontal speed and most of its upward speed, plus damping inside. The rim seen from outside is not softened. |

### Triggered devices
All of these have a yellow trigger plate (a sensor). Any dynamic body that touches the plate fires the device.

| Part | Hebrew | Behaviour |
|---|---|---|
| cannon | תותח | Fires a cannonball (r 11) from the muzzle along its facing direction, speed `power` (default 17). Cooldown 90 steps. Flippable. |
| glove | אגרוף קפיצי | Punches 2 steps after firing. Any dynamic body in a 16 to 125 px × ±36 px zone in front gets velocity set to `power` (default 14) along the facing direction; bowling balls get 45% of that. Pops balloons in the zone. Flippable. |
| scissors | מספריים | Cuts every rope whose segment passes 8 to 62 px in front of it (±22 px). Flippable. |
| switch | מתג | Toggles on and off (starts `on: false`). Cooldown 120 steps so a bouncing ball doesn't flicker it. |
| mousewheel | גלגל עכבר | Once triggered, the mouse runs forever and the wheel becomes a rotation source. |

### Continuous devices
| Part | Hebrew | Behaviour |
|---|---|---|
| fan | מאוורר | Pushes dynamic bodies in a zone 18 to 320 px in front (±44 px). Force is 0.42 × (1 − d/340) × min(1.4, 0.85/mass). **Walls block the wind** (ray cast). Also spins windmills in range. With no link it is always on. With a cable or belt (or `powered: true`) it runs only when powered. |
| conveyor | מסוע | Moves bodies resting on its top surface toward 3.2 px/step along its direction. Unlinked, it always runs in its flip direction. Linked or `powered`, it runs only when its rotation input is non-zero, and the sign of that rotation sets the direction. Resizable. |
| balloon | בלון | Light dynamic body with constant lift LIFT = 0.46 (force units), frictionAir 0.04. It can slowly lift one rubber ball on a rope. It pops on spikes, cannonballs, a glove punch, or 25 steps in a lens beam. Ropes attached to it go slack when it pops. |

### Power and light system
| Part | Hebrew | Behaviour |
|---|---|---|
| outlet | שקע חשמל | Electricity source, always live. |
| cable | כבל חשמל | Link between `elec` parts. **Max length 340 px.** Longer cables are refused in the UI and ignored in the simulation. |
| bulb | נורה | Lit while powered. |
| magnifier | זכוכית מגדלת | When **any lit bulb is within 170 px** (`LENS_RANGE`), it fires a heat beam along its facing direction, up to 340 px or the first static solid. A rope inside the beam (±9 px) is cut after 50 steps, and a balloon pops after 25. Rotatable and flippable. In build mode it shows an aim preview line (yellow when in range of a bulb, grey when not) and range circles around bulbs. |
| gear | גלגל שיניים | Two gears whose centres are 46 to 60 px apart mesh, and meshed gears turn in opposite directions. Build mode shows a yellow dot between meshed gears. |
| belt | רצועה | Link between `rot` parts (gear, mousewheel, windmill, conveyor, fan). Carries rotation in the **same** direction. |
| windmill | טחנת רוח | Rotation source while a fan's wind reaches its hub. Keeps spinning for 20 steps after the wind stops. |

**Power solve, every step:** electricity is a breadth-first search from outlets over cables. A switch that is off receives power but does not pass it on. Rotation is a breadth-first search from running sources (mouse wheels, windmills) over belts (same sign) and gear meshes (opposite sign). Then fans and conveyors read the result.

### Links
- **rope:** inextensible but can go slack. It is solved after each physics step with mass-weighted position and velocity correction, 3 iterations. Its length is the distance at build time. Anchors: ball, bowling, nail, balloon.
- **belt** and **cable:** logical links only (see above). They are drawn but have no physics.

## Levels (current 15 plus sandbox)
| # | Name | Teaches | Inventory |
|---|---|---|---|
| 1 | גלגול ראשון | ramp | ramp |
| 2 | קפיצה מעל החומה | trampoline angle | trampoline |
| 3 | אש! | cannon trigger | ramp ×2 |
| 4 | אגרוף מנצח | glove, tilting it up | glove, ramp |
| 5 | מטוטלת | rope + nail pendulum | nail, bowling, rope |
| 6 | נדנדה | seesaw catapult | seesaw, ball |
| 7 | תגובת שרשרת | ball → cannon → glove → basket | trampoline, ramp |
| 8 | רוח גבית | fan | fan |
| 9 | בלון | balloon on a sloped ceiling → spikes | balloon, rope |
| 10 | פס ייצור | conveyor → dominoes → glove | conveyor |
| 11 | חתוך! | scissors | scissors, ramp |
| 12 | יש חשמל! | outlet → switch → fan (cable max length forces the switch) | switch, cable ×2 |
| 13 | טחנת רוח | fan → windmill → belt → conveyor | windmill, belt |
| 14 | גלגלי שיניים | gear parity sets direction | gear ×4 (3 needed) |
| 15 | קרן אור | bulb + magnifier aimed over a wall | magnifier |
| ∞ | ארגז חול | everything, 99 of each | all 24 |

## Visual style (prototype; replaced by Toy Workshop, see `docs/ART_DIRECTION.md`)
- Blueprint-blue board with a fine grid that is stronger in build mode, a wooden frame and a wooden floor strip.
- Parts are chunky, toy-like illustrations: wood (#e3a35a), rubber red (#ef4b4b), brass (#e9b949), steel (#8fa3bb), signal yellow accent (#ffd23f).
- Fonts: Secular One for headings and Rubik for body (both support Hebrew).
- The page housing is dark navy (#0e1a2b). The tray is a side column on wide screens and a row below the board under 820 px.

Phase 2 of the roadmap replaces the canvas drawing with PixiJS and real illustrated assets. Keep the spirit (warm, tactile, playful) and raise the craft.

## Keyboard play
- Tray: Tab to a card, Enter places the part on the free spot nearest the board centre and moves focus to the board. For a rope, belt or cable, Enter starts the link tool.
- Board (focused): Tab / Shift+Tab cycles your placed parts; arrows move (Shift: 20 px), Q/E rotate, F flips, Delete removes, Space runs or resets, Esc cancels, Ctrl+Z undoes.
- Link tool: Tab cycles the parts that can take this link (fixed ones too), Enter picks the first end, then the second.
- A polite live region announces what happened (placed, selected, linked, the win).

## My machines and my levels (phase 3)
- Sandbox: the "המכונות שלי" button saves the board as a named machine (thumbnail, duplicate, delete). The sandbox board itself is kept across reloads.
- "הפוך לאתגר": open a machine, mark the parts the player must place (links attached to a marked part go with it), then name it. The game runs the test-suite checks (empty board fails, full machine wins, no overlaps) and measures findability in a Web Worker (`src/levels/findWorker.ts`, same grid as CI), with a verdict: 2% and up is fine, under 1% is very hard. Logic: `src/levels/challenge.ts` (tests in `tests/challenge.test.ts`); UI: `src/ui/library.ts`.
- Saved challenges are versioned level JSON in localStorage (`kontra_myLevels`), validated with `parseLevel` on load, shown as ★1, ★2... after the built-in levels. Solved state for them is kept by id (`kontra_doneMy`).
- Sharing: in the library, "שתף קישור" makes a link with the whole level inside the URL fragment (#l=...), so nothing is stored on a server. Opening it shows the level's name and goal and offers to play it; it is then saved in "השלבים שלי". A damaged link shows a friendly message. "ייצא לקובץ" / "ייבא מקובץ" do the same with a .machine.json file (older .kontraptzia.json files still import: the import reads the file's "kind", not its name), for levels and for machines.
- Goal ball: the challenge dialog shows a small picture with a number on each ball that stays fixed, and asks which one must reach the basket (default: the sandbox's own ball). "Any ball" is allowed, but if the player is given a ball too, the own-ball check fails: they could just drop their own ball in the basket. Changing the goal re-runs the checks and the findability measurement.
- Recording: the "הקלט" button restarts the run and records the board (canvas) with the game's own sound through MediaRecorder: MP4 where the browser supports it (plays in WhatsApp and Instagram), WebM otherwise. It stops by itself 2.5 s after the win (so the confetti is in), at 30 s, or when you press it again or reset. Then a dialog shows the video with download and (on phones) share.
- Part ids: every new part or link gets an id nothing else in the level uses (`src/levels/ids.ts`). Ids used to restart at p1 after a page load, so a reloaded sandbox or a challenge with fixed parts could hold duplicates. `repairPartIds` fixes such saved boards on load, without dropping parts (tests in `tests/ids.test.ts`). Never make an id from a bare counter.
- Saving can fail (storage full or blocked): `store.set` returns false, and the player is told whenever it is their machine or level.

## Screen fit
- The whole board and the tray are visible without scrolling on every screen: `fitBoard()` in `src/ui/app.ts` caps the board's width by the height left under the header (CSS variable `--bw`), and the "fit" block at the end of `src/style.css` holds the layouts: laptop (one-line header), narrow (tray is a sideways-scrolling row under the board), phone on its side (tray beside the board). Checked at 375x812, 780x360, 768x1024, 1024x640, 1366x650 and 1920x950.
- Touch: a tray card scrolls the tray along its direction and drags a part the other way; the tray must not be rebuilt on pointerdown or scrolling breaks. A new part is held 44 px above the finger, a tap may wobble 6 px, and a finger may miss a placed part by up to 16 px. The part tools open below a part that has no room above it.

## Learning from the last attempt
- Trail: off by default, because the owner wants to retry on a clean board. After a run stops, a "ניסיון קודם" button appears and shows faint dots where each ball went (`src/sim/trail.ts`, up to 12 balls), a dot every two steps so wider gaps mean faster, and a ring where it was last. Starting a run hides it again; it is replaced by that run and cleared on a level change or "נקה". The recorder only reads the simulation; `tests/trail.test.ts` checks that recording changes nothing.
- Hints come in three steps per level (`src/levels/hints.ts`): a wide off-centre circle, then a small circle on the spot with the part named, then the full solution. The bulb button shows how many were used; changing level starts over.
- Win: the dialog waits 85 steps after the win, sits near the top and does not blur the board, so the confetti shows.
- Link preview: `public/share.jpg` (1200x630, composed from the game's own drawings), the `og:` tags in `index.html`, `favicon.svg` and `icon-180.png`. Shared level links show the same picture: the level is in the fragment, which servers never see.
- Music plays from Ogg (70 KB each, exact length, seamless), with the WAV as a fallback. `npm run sounds` writes both; the Ogg step needs ffmpeg.
- Sound panel: "השתק הכול", and per row a mute button, a slider and the percentage. Muting remembers the volume it had. The sliders run left (quiet) to right (loud) even in the RTL page: the mirrored one made dragging left louder, and the owner could not silence the music.
