# How levels were designed and verified

Every level in the prototype was **tuned by simulation**, not by guessing. Keep doing it this way.

## Workflow
1. Sketch the idea: which part it teaches, what the start trigger is, where the goal is.
2. Place the fixed parts and run the empty board. **It must fail.**
3. Brute-force the player's parts over a grid with `tools/search.js` (x and y in steps of 10 to 20, rotations in 15° steps, every rotation the part allows). Count winning placements.
4. Tune the fixed geometry (basket position, walls, device power) until:
   - there is at least one robust solution (it still wins when you nudge it a little);
   - the **findability** (winning placements ÷ valid placements) is reasonable: roughly 2 to 10% for a normal level, higher for a tutorial level. Below about 1%, add guidance or redesign;
   - known shortcuts fail.
5. Store one winning placement in `sol` and add the level to the tests.

## Tools (TypeScript)
`src/sim/search.ts` has `wins(level, placed)`, `gridCandidates(part, level, { step, angles })` and `findability(level, grid)`. `npm run test:findability` measures every level and `npm run findability:report` prints the table. Write a throwaway `tests/zz-*.test.ts` to explore a design (and delete it afterwards). Shortcut attempts go in `tests/shortcuts.ts`; give a near-miss `control` goal when you can, to prove the attempt really almost wins.

## Example (from the prototype)
```js
// tools: run from archive/prototype/ (npm install there first)
require('./tools/probe.js');            // defines global run(level, placed, steps, trace)
const search = require('./tools/search.js');
const L = require('./src/levels.js')[1]; // level 2
const g = [];
for (let x = 60; x <= 380; x += 20) for (let y = 200; y <= 570; y += 20)
  for (const a of [-30, -15, 0, 15, 30]) g.push({ id: 't', type: 'trampoline', x, y, a });
const r = search(L, [g], 800, 5000);     // candidates per inventory slot, steps, max solutions
console.log(r.sols.length, '/', r.tried);
```
`run(level, placed, steps, true)` prints the positions of dynamic bodies every 30 steps. It's the fastest way to see why an attempt fails.

## Pitfalls we hit
- A goal that a "starter" ball can reach directly makes the chain pointless. Use `goalIds` to require a specific ball (levels 7, 10, 14).
- Long cables or direct links can bypass the intended mechanism (level 12). Test the shortcuts.
- Invisible rules (lens alignment, gear mesh distance) need visual feedback in build mode.
- Fast shots bounce out of baskets. The soft net helps, and backboards help more.
- Fixed links in a level must respect the same limits as player links (cable ≤ 340).
