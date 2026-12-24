// Where the balls went in a run, so the board can show the last attempt while the player adjusts
// the machine. Only reads the simulation (tests/trail.test.ts checks that recording changes
// nothing). One point every EVERY steps, so the spacing of the dots also shows the speed.
import type { Sim } from './sim';

export type TrailKind = 'red' | 'blue' | 'bowling' | 'cannonball' | 'balloon';
export interface Trail { kind: TrailKind; r: number; /** flat x,y list, in board units */ pts: number[] }

const EVERY = 2, MIN_MOVE = 5, MAX_POINTS = 450, MAX_BALLS = 12;

export function createTrail() {
  const byBody = new Map<number, Trail>();
  return {
    /** Call after every sim step. */
    record(sim: Sim) {
      if (sim.t % EVERY) return;
      for (const b of sim.bodies()) {
        if (b.isStatic) continue;
        let tr = byBody.get(b.id);
        if (!tr) {
          const part = b.plugin && b.plugin.pid ? sim.byId[b.plugin.pid]?.part : null;
          const kind: TrailKind | null = b.label === 'ball' ? ((part as { color?: string } | null)?.color === 'blue' ? 'blue' : 'red')
            : b.label === 'bowling' || b.label === 'cannonball' || b.label === 'balloon' ? b.label : null;
          if (!kind || byBody.size >= MAX_BALLS) continue;
          byBody.set(b.id, tr = { kind, r: b.circleRadius || 15, pts: [] });
        }
        const { x, y } = b.position, p = tr.pts, n = p.length;
        if (n >= MAX_POINTS * 2 || (n && Math.hypot(x - p[n - 2], y - p[n - 1]) < MIN_MOVE)) continue;
        p.push(Math.round(x), Math.round(y));
      }
    },
    /** The paths of the balls that actually went somewhere. */
    result(): Trail[] {
      return [...byBody.values()].filter(t => t.pts.length >= 8);
    },
  };
}
