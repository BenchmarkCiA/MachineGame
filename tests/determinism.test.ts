// Same placement, same result: run each solution twice, with other simulations in between,
// and compare every dynamic body's full state at every step.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { createSim, type Sim } from '../src/sim/sim';

function snapshot(s: Sim): number[] {
  const out: number[] = [];
  for (const b of s.bodies()) if (!b.isStatic) out.push(b.position.x, b.position.y, b.angle, b.velocity.x, b.velocity.y, b.angularVelocity);
  return out;
}

describe('determinism', () => {
  const playable = LEVELS.filter(L => !L.sandbox);
  for (const L of playable) {
    it(`${L.id}: two runs are identical`, () => {
      const a = createSim(L, L.sol);
      // Interleave another level's run so shared engine state (body ids, groups) differs.
      const other = playable[(playable.indexOf(L) + 1) % playable.length];
      const noise = createSim(other, other.sol);
      const b = createSim(L, L.sol);
      for (let t = 0; t < 600; t++) {
        a.step(); noise.step(); b.step();
        const sa = snapshot(a), sb = snapshot(b);
        if (sa.length !== sb.length || sa.some((v, i) => !Object.is(v, sb[i]))) expect(sb, `diverged at step ${t + 1}`).toEqual(sa);
      }
      expect(a.won).toBe(b.won);
      expect(a.wonAt).toBe(b.wonAt);
    });
  }
});
