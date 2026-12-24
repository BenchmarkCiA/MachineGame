// Every level: empty board fails, stored solution wins, the solution doesn't overlap
// anything and fits the inventory, and known shortcuts fail.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { allParts, isLink, overlaps, PARTS } from '../src/parts';
import { gearMesh } from '../src/sim/power';
import { createSim } from '../src/sim/sim';
import type { AnyPart, Part, PartType } from '../src/sim/types';
import { runLevel } from './helpers';
import { SHORTCUTS } from './shortcuts';

const levelById = new Map(LEVELS.map(L => [L.id, L]));
const overlapping = (L: (typeof LEVELS)[number], placed: AnyPart[]) => {
  const all = allParts(L, placed);
  return placed.filter(p => !isLink(p) && overlaps(p as Part, all)).map(p => p.id);
};

describe('levels', () => {
  for (const L of LEVELS) {
    if (L.sandbox) continue;
    describe(L.id, () => {
      it('empty board fails', () => expect(runLevel(L, []).won).toBe(false));
      it('stored solution wins', () => expect(runLevel(L, L.sol).won).toBe(true));
      it('solution does not overlap anything', () => expect(overlapping(L, L.sol)).toEqual([]));
      it('the player cannot score with a ball of their own', () => {
        if (!L.goal.ids) for (const k of L.goal.kinds) expect(L.inv[k as PartType] || 0, k + ' is both the goal and in the tray').toBe(0);
      });
      it('solution fits the inventory', () => {
        const cnt: Record<string, number> = {};
        for (const p of L.sol) cnt[p.type] = (cnt[p.type] || 0) + 1;
        for (const [t, n] of Object.entries(cnt)) expect(L.inv[t as PartType] || 0, t).toBeGreaterThanOrEqual(n);
      });
      it('fixed links respect player limits', () => {
        const sim = createSim(L, []);
        const fixedCables = L.fixed.filter(p => p.type === 'cable').length;
        expect(sim.links.filter(l => l.kind === 'cable').length).toBe(fixedCables);
      });
    });
  }
});

describe('shortcuts must fail', () => {
  for (const s of SHORTCUTS) {
    it(`${s.level}: ${s.why}`, () => {
      const L = levelById.get(s.level);
      expect(L, 'level exists').toBeTruthy();
      expect(overlapping(L!, s.placed), 'shortcut is a legal placement').toEqual([]);
      const cnt: Record<string, number> = {};
      for (const p of s.placed) cnt[p.type] = (cnt[p.type] || 0) + 1;
      for (const [t, n] of Object.entries(cnt)) expect(L!.inv[t as PartType] || 0, `inventory ${t}`).toBeGreaterThanOrEqual(n);
      expect(runLevel(L!, s.placed).won).toBe(false);
      if (s.control) expect(runLevel({ ...L!, goal: s.control }, s.placed).won, 'near miss: wins with the relaxed goal').toBe(true);
    });
  }
  it('every non-sandbox level from 03 on has at least one shortcut test', () => {
    const covered = new Set(SHORTCUTS.map(s => s.level));
    const missing = LEVELS.filter(L => !L.sandbox && !covered.has(L.id) && !TUTORIAL_NO_SHORTCUT.has(L.id)).map(L => L.id);
    expect(missing).toEqual([]);
  });
});

// Levels whose only part is the one being taught; any winning placement is fair play.
const TUTORIAL_NO_SHORTCUT = new Set(['01-first-roll', '02-over-the-wall', '04-winning-punch', '08-tailwind', '10-assembly-line']);

describe('part registry', () => {
  it('every part type used in a level is registered', () => {
    for (const L of LEVELS) for (const p of [...L.fixed, ...L.sol]) expect(PARTS[p.type], `${L.id}/${p.id}`).toBeTruthy();
  });
  it('gear mesh helper agrees with level 14 solution', () => {
    const L = levelById.get('14-gears')!;
    expect(gearMesh(createSim(L, L.sol).byId).length).toBe(4);
  });
});
