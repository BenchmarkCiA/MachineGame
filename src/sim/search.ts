// Brute-force placement search, used to design levels and to measure findability
// (docs/LEVEL_DESIGN.md). DOM-free so it can run in Node, CI, or a Web Worker.
import { PARTS, allParts, isLink, overlaps } from '../parts';
import { createSim } from './sim';
import type { AnyPart, Level, Part } from './types';

export function wins(level: Level, placed: AnyPart[], steps = 900): boolean {
  const s = createSim(level, placed);
  for (let t = 0; t < steps && !s.won; t++) s.step();
  return s.won;
}

export interface GridOptions {
  /** Grid spacing in px. */
  step: number;
  /** Rotations (degrees) tried for rotatable parts. */
  angles?: number[];
  margin?: number;
}

/** Every grid placement of `base` (keeping its id, type and length), honouring the part's flags. */
export function gridCandidates(base: Part, level: Level, opt: GridOptions): Part[] {
  const def = PARTS[base.type];
  const angles = def.rotate ? (opt.angles ?? [-45, -30, -15, 0, 15, 30, 45]) : [0];
  const flips = def.flip ? [false, true] : [false];
  const m = opt.margin ?? 20, out: Part[] = [];
  for (let x = m; x <= 1000 - m; x += opt.step) for (let y = m; y <= 600 - m; y += opt.step)
    for (const a of angles) for (const flip of flips) {
      const p: Part = { ...base, x, y, a };
      if (flip) p.flip = true; else delete p.flip;
      out.push(p);
    }
  void level;
  return out;
}

export interface FindabilityResult { part: string; valid: number; wins: number; share: number }

/**
 * Findability: move the solution's first placed part over a grid while every other solution
 * part stays where it is, and count the share of legal placements that win.
 */
export function findability(level: Level, opt: GridOptions, steps = 900): FindabilityResult {
  const i = level.sol.findIndex(p => !isLink(p));
  if (i < 0) return { part: '-', valid: 0, wins: 0, share: 0 };
  const base = level.sol[i] as Part;
  let valid = 0, won = 0;
  for (const c of gridCandidates(base, level, opt)) {
    const placed = level.sol.map((p, k) => (k === i ? c : p));
    const all = allParts(level, placed);
    if (placed.some(p => !isLink(p) && overlaps(p as Part, all))) continue;
    valid++;
    if (wins(level, placed, steps)) won++;
  }
  return { part: base.type, valid, wins: won, share: valid ? won / valid : 0 };
}
