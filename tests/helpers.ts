import { createSim, type Sim } from '../src/sim/sim';
import type { AnyPart, Level } from '../src/sim/types';

export function runLevel(L: Level, placed: AnyPart[], steps = 1200): Sim {
  const s = createSim(L, placed);
  for (let t = 0; t < steps && !s.won; t++) s.step();
  return s;
}

// Must stay identical to stateHash() in archive/prototype/tools/golden.js.
function fnv(str: string, h: number): number {
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
export function stateHash(sim: Sim): string {
  let h = 2166136261;
  for (const b of sim.bodies()) {
    if (b.isStatic) continue;
    h = fnv([b.label, b.position.x, b.position.y, b.angle, b.velocity.x, b.velocity.y, b.angularVelocity].join(','), h);
  }
  return h.toString(16);
}

export function trace(L: Level, placed: AnyPart[], steps: number, every: number) {
  const s = createSim(L, placed), marks: string[] = [];
  for (let t = 1; t <= steps; t++) { s.step(); if (t % every === 0) marks.push(stateHash(s)); }
  return { won: s.won, wonAt: s.wonAt ?? null, marks };
}
