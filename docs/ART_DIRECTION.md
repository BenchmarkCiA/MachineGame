# Art direction: "Toy Workshop" (chosen by the owner, 2026-11-29)

The owner compared three directions (toy workshop, engineer's blueprint, paper diorama) and chose **Toy Workshop**. Phase 2 builds toward this. Do not offer other directions unless the owner asks.

- Visual target (canvas, owner's account): https://claude.ai/artifact/FDEzsztBto5qBszmP9rUbp
- Source of the mockups, with every part drawn as inline SVG: `docs/art/toy-workshop-screen.dc.html` (level 7 screen) and `docs/art/toy-workshop-parts.dc.html` (all parts). Open them as text; the SVG inside is the reference drawing for each part.

## The feel
A warm toy kit made of painted wood and rubber. Chunky, friendly and tactile. Reads like a children's construction set, not like a technical drawing.

## Rules
- **Outline:** every part and UI element has a dark brown outline `#3A2A1E`, 3 px at 1× scale, round joins and caps. It stays 3 px at any zoom (scale stroke separately from geometry). Exception: on a phone-sized board (under 0.65 CSS px per world unit) lines thin out with the board, down to 40%, because a constant 3 px hid small parts (`ink()` in `src/render/draw.ts`).
- **Fills:** flat colours from the palette, 2 to 3 per part. No gradients. At most one white highlight (opacity about 0.75) per round object.
- **Shadows:** UI cards and buttons use a hard offset shadow `0 3–6px 0 #3A2A1E` (no blur). Parts on the board have no shadow, or a very soft contact shadow only.
- **Colour roles:** yellow `#FFC83D` is reserved for things that trigger or carry energy (trigger plates, sparks, light beams, direction arrows, aim previews). Rubber red `#E5484D` is reserved for the goal ball and the glove. Never use red and green alone to tell states apart.
- **Board:** cream `#FBF5EA` with a faint dot grid (`#E3D3B8`, 25 px), stronger in build mode. Wooden frame `#C98A4B` with the dark outline. Wooden floor strip.
- **Page:** `#F3E9D8`. Cards `#FFFDF8`.
- **Type:** Secular One for headings and numbers, Rubik for body. Hebrew, RTL.
- **Selection in build mode:** dashed red rectangle around the part, with a round rotate handle above it.

## Palette
| Role | Hex |
|---|---|
| Outline / text | #3A2A1E |
| Wood | #C98A4B (light #E3B07A, grain #A86B33) |
| Rubber red | #E5484D |
| Trigger yellow | #FFC83D |
| Teal | #2BA59A (primary button #187A70, white text passes 4.5:1) |
| Metal blue | #4F7CAC |
| Steel | #9AA7B4 |
| Iron | #3E4450 |
| Wall | #D9C7A7 with #B9A27C hatch |
| Board | #FBF5EA |
| Page | #F3E9D8 |
| Card | #FFFDF8 |
| Muted text | #6B5444 |

## Motion (visual only, never touches the simulation)
Squash and stretch on the trampoline, spring on the glove, small dust puff on impacts, palette-coloured confetti on a win, bulb glow, gentle wobble on pickup in the tray. Respect reduced motion. See `.claude/skills/game-feel`.

## Production
Parts are vector (SVG source) exported to a texture atlas for PixiJS. Follow `.claude/skills/create-game-assets`: approve one hero part in-game at real scale before drawing the rest, and keep every part in one family. Take a screenshot of a real level after each visual change and compare it with the visual target before showing the owner.

## Status
**Toy Workshop is the default look** (owner's go-ahead, 2026-11-29). The original prototype look is still reachable with `?art=classic` (for example https://benchmarkcia.github.io/MachineGame/?art=classic) as a fallback; remove it once the PixiJS renderer replaces the canvas one.

Where it lives, on the canvas renderer:
- All 24 parts, the wall, ropes, belts and cables in `src/render/toy.ts`, on the same geometry as the physics bodies. The trampoline (hero part, approved by the owner) has no springs: at real scale a zigzag under the mat read as spikes.
- Board, floor and frame, overlays (selection, hint, beam preview, ranges) and run effects via `ui()` in `src/render/draw.ts`.
- Page, buttons, goal card, tray and dialogs in `src/style.css` under `.art-toy` (set on `<html>` in `index.html`, removed for `?art=classic`).

Deliberate departures from the parts sheet, to keep the colour roles: the scissors body is metal blue (no red handles), the switch knob and windmill hub are yellow (no red). The magnifier stays edge-on because its body is a thin lens. The switch shows its state by lever angle and a filled or hollow lamp, not by colour alone.

Motion and effects (visual only, `src/render/fx.ts` reads the simulation and never writes to it; reduced motion means no shake and fewer, gentler particles):
- dust puff where a moving body hits something (sharp velocity change);
- cannon: short board shake and yellow muzzle sparks;
- balloon pop: teal shreds;
- rope burning under a lens beam: a hot glow and rising embers;
- win: a yellow and a teal ring, then palette confetti from the basket;
- trampoline squash and rebound, springy glove punch (ease-out-back), slow bulb glow pulse, mouse run cycle (legs and tail) in the wheel;
- tray: a part card wobbles when you pick it up (CSS).

Next: sound, accessibility, then the PixiJS renderer with an atlas built from these drawings.
