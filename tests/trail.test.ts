// The trail of the last attempt, and the three hint steps.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { HINT_STEPS, hintFor } from '../src/levels/hints';
import { isLink } from '../src/parts';
import { createSim } from '../src/sim/sim';
import { createTrail } from '../src/sim/trail';
import type { AnyPart, Level, Part } from '../src/sim/types';
import { stateHash } from './helpers';

const playable = LEVELS.filter(l => !l.sandbox);
const run = (L: Level, placed: AnyPart[], record: boolean) => {
  const sim = createSim(L, placed), tr = createTrail();
  for (let i = 0; i < 400; i++) { sim.step(); if (record) tr.record(sim); }
  return { sim, trail: tr.result() };
};

describe('trail of the last attempt', () => {
  it('recording never changes the simulation', () => {
    for (const L of playable) expect(stateHash(run(L, L.sol, true).sim), L.id).toBe(stateHash(run(L, L.sol, false).sim));
  });
  it('shows how the goal was reached, in every level', () => {
    for (const L of playable) {
      const { trail } = run(L, L.sol, true);
      expect(trail.length, L.id).toBeGreaterThan(0);
      for (const t of trail) expect(t.pts.length).toBeLessThanOrEqual(900);
    }
  });
  it('level 7: the blue ball, the cannonball and the goal ball each leave a path', () => {
    const L = playable.find(l => l.id === '07-chain-reaction')!;
    expect(new Set(run(L, L.sol, true).trail.map(t => t.kind))).toEqual(new Set(['blue', 'cannonball', 'red']));
  });
  it('a ball that stays put leaves nothing', () => {
    const L = playable.find(l => l.id === '07-chain-reaction')!;
    expect(run(L, [], true).trail.every(t => t.kind !== 'red')).toBe(true); // the goal ball never moves on an empty board
  });
});

describe('hints', () => {
  for (const L of playable) it(`${L.id}: each step tells more, and only the last shows the solution`, () => {
    const hs = [1, 2, 3].map(s => hintFor(L, s)), parts = L.sol.filter(p => !isLink(p)) as Part[];
    expect(hs.map(h => h.step)).toEqual([1, 2, HINT_STEPS]);
    expect(hs[0].zones && hs[1].zones).toBeTruthy();
    expect(hs[2].zones).toBeNull();
    parts.forEach((p, i) => {
      const a = hs[0].zones![i], b = hs[1].zones![i];
      expect(Math.hypot(a.x - p.x, a.y - p.y)).toBeLessThan(a.r); // the spot is inside the wide circle...
      expect(Math.hypot(a.x - p.x, a.y - p.y)).toBeGreaterThan(10); // ...but not at its centre
      expect([b.x, b.y]).toEqual([p.x, p.y]);
    });
  });
});
