// Web Worker: measures a level's findability off the main thread, so the page stays responsive.
// Same method as the CI floor test (src/sim/search.ts findability, grid step 40): the solution's
// first placed part is moved over a grid of positions/rotations, the rest stays put, and we count
// how many legal placements still win. Posts {progress} while working, then {done, ...result}.
import { allParts, isLink, overlaps } from '../parts';
import { gridCandidates, wins } from '../sim/search';
import type { Level, Part } from '../sim/types';

self.onmessage = (e: MessageEvent<{ level: Level; step?: number }>) => {
  const L = e.data.level, step = e.data.step ?? 40;
  const i = L.sol.findIndex(p => !isLink(p));
  if (i < 0) { postMessage({ done: true, part: '-', valid: 0, wins: 0, share: 0 }); return; }
  const base = L.sol[i] as Part, cands = gridCandidates(base, L, { step });
  let valid = 0, won = 0;
  cands.forEach((c, k) => {
    const placed = L.sol.map((p, j) => (j === i ? c : p));
    const all = allParts(L, placed);
    if (!placed.some(p => !isLink(p) && overlaps(p as Part, all))) { valid++; if (wins(L, placed)) won++; }
    if (k % 40 === 0) postMessage({ progress: k / cands.length });
  });
  postMessage({ done: true, part: base.type, valid, wins: won, share: valid ? won / valid : 0 });
};
