// Findability (CLAUDE.md rule 4). For each level, the solution's first placed part is moved
// over a coarse grid of positions and rotations while the rest of the solution stays put.
// The share of legal placements that win is recorded, and the test fails if it drops below
// the level's declared `minFindability`. The work is split over several files so Vitest runs
// them in parallel; `npm run findability:report` combines the results into one table.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LEVELS } from '../../src/levels';
import { findability } from '../../src/sim/search';

export const GRID = { step: 40 };

export function measureShard(shard: number, of: number) {
  const playable = LEVELS.filter(L => !L.sandbox);
  playable.forEach((L, i) => {
    if (i % of !== shard) return;
    it(L.id, () => {
      const r = findability(L, GRID);
      mkdirSync('reports/findability', { recursive: true });
      writeFileSync(`reports/findability/${L.id}.json`, JSON.stringify({ id: L.id, ...r, floor: L.minFindability ?? null, grid: GRID }));
      if (L.minFindability != null) {
        expect(r.share, `${L.id}: findability ${(r.share * 100).toFixed(1)}% is below the floor ${(L.minFindability * 100).toFixed(1)}%`)
          .toBeGreaterThanOrEqual(L.minFindability);
      }
    });
  });
}
