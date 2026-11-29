// Continuous devices and the power/light/rotation parts.
import { M } from '../physics/matter';
import { DEG, LENS_RANGE, rot } from '../sim/constants';
import type { PartDef } from './types';

/** Pushes bodies in front of it. Walls block the wind. Unlinked fans are always on. */
export const fan: PartDef = {
  type: 'fan', name: 'מאוורר', rotate: true, flip: true, elec: true, rot: true,
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 36, 44, { isStatic: true, angle: a }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
  act(rec, sim, { dyn, statics }) {
    const p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
    rec.on = sim.active(rec);
    if (!rec.on) return;
    const d = rot(sx, 0, a), q = rot(0, 1, a), o = rot(20 * sx, 0, a);
    for (const wid in sim.byId) {
      const w = sim.byId[wid]; if (w.part.type !== 'windmill') continue;
      const rx = w.hub!.x - p.x, ry = w.hub!.y - p.y, lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y;
      if (lx < 18 || lx > 320 || Math.abs(ly) > 50) continue;
      const st = { x: p.x + o.x, y: p.y + o.y };
      if (M.Query.ray(statics.filter(s => s !== rec.main && s !== w.main), st, w.hub!, 2).length) continue;
      w.wind = 20;
    }
    for (const b of dyn) {
      const rx = b.position.x - p.x, ry = b.position.y - p.y, lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y;
      if (lx < 18 || lx > 320 || Math.abs(ly) > 44) continue;
      const start = { x: p.x + o.x, y: p.y + o.y };
      const block = M.Query.ray(statics.filter(s => s !== rec.main && s.parent !== rec.main), start, b.position, 2).length;
      if (block) continue;
      const f = 0.42 * (1 - lx / 340) * Math.min(1.4, 0.85 / b.mass);
      M.Body.setVelocity(b, { x: b.velocity.x + d.x * f, y: b.velocity.y + d.y * f });
    }
  },
};

/** Carries bodies resting on top. Linked or `powered`: runs only with rotation input. */
export const conveyor: PartDef = {
  type: 'conveyor', name: 'מסוע', rotate: true, flip: true, resize: [80, 280, 40], rot: true,
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, p.len || 160, 16, { isStatic: true, angle: a, friction: 0.8, chamfer: { radius: 7 } }), 'conveyor');
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
  act(rec, sim) {
    const p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
    const act = sim.active(rec); rec.dir = act;
    if (!act) return;
    const t = rot(rec.linked || p.powered ? act : sx, 0, a), n = rot(0, -1, a), sp = 3.2;
    for (const pr of sim.engine.pairs.list) {
      if (!pr.isActive) continue;
      const A = pr.bodyA.parent, Bb = pr.bodyB.parent;
      const o = A === rec.main ? Bb : Bb === rec.main ? A : null;
      if (!o || o.isStatic) continue;
      if ((o.position.x - p.x) * n.x + (o.position.y - p.y) * n.y < 4) continue;
      const vt = o.velocity.x * t.x + o.velocity.y * t.y, dv = (sp - vt) * 0.25;
      M.Body.setVelocity(o, { x: o.velocity.x + t.x * dv, y: o.velocity.y + t.y * dv });
    }
  },
};

/** Fires a heat beam when any lit bulb is within LENS_RANGE (DECISIONS.md, magnifier rule). */
export const magnifier: PartDef = {
  type: 'magnifier', name: 'זכוכית מגדלת', flip: true, rotate: true,
  build(p, { B, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 12, 44, { isStatic: true, chamfer: { radius: 5 } }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
  act(rec, sim, { dyn, statics }) {
    const p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
    const d = rot(sx, 0, a), q = rot(0, 1, a);
    rec.beam = false;
    for (const bid in sim.byId) {
      const bb = sim.byId[bid]; if (bb.part.type !== 'bulb' || !sim.elec.has(bid)) continue;
      if (Math.hypot(bb.part.x - p.x, bb.part.y - p.y) > LENS_RANGE) continue;
      rec.beam = true;
    }
    if (!rec.beam) return;
    let len = 340; const blockers = statics.filter(b => b !== rec.main);
    for (let l = 14; l <= 340; l += 6) { const pt = { x: p.x + d.x * l, y: p.y + d.y * l }; if (M.Query.point(blockers, pt).length) { len = l; break; } }
    rec.beamLen = len;
    const inBeam = (x: number, y: number) => { const rx = x - p.x, ry = y - p.y, lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y; return lx > 10 && lx < len && Math.abs(ly) < 9; };
    for (const r of sim.ropes) {
      if (r.cut) continue;
      for (let i = 0; i <= 24; i++) {
        const x = r.A.position.x + (r.B.position.x - r.A.position.x) * i / 24, y = r.A.position.y + (r.B.position.y - r.A.position.y) * i / 24;
        if (inBeam(x, y)) { r.burn = (r.burn || 0) + 1; r.burnAt = { x, y }; if (r.burn > 50) { r.cut = true; sim.fx.push({ k: 'snip', x, y, t: 0 }); sim.sounds.push({ k: 'pop' }); } break; }
      }
    }
    for (const b of dyn) if (b.label === 'balloon' && inBeam(b.position.x, b.position.y)) { const kb = b as typeof b & { _heat?: number }; kb._heat = (kb._heat || 0) + 1; if (kb._heat > 25) sim.pop(b); }
  },
};

export const outlet: PartDef = {
  type: 'outlet', name: 'שקע חשמל', elec: true,
  build(p, { B, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 26, 32, { isStatic: true }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

export const bulb: PartDef = {
  type: 'bulb', name: 'נורה', elec: true,
  build(p, { B, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 24, 40, { isStatic: true, chamfer: { radius: [10, 10, 2, 2] } }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Gears 46 to 60 px apart mesh and turn in opposite directions (sim/power.ts). */
export const gear: PartDef = {
  type: 'gear', name: 'גלגל שיניים', rot: true,
  build(p, { B, tag, out }) {
    const b = tag(B.circle(p.x, p.y, 24, { isStatic: true }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Rotation source while a fan's wind reaches its hub. */
export const windmill: PartDef = {
  type: 'windmill', name: 'טחנת רוח', rot: true,
  build(p, { B, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y + 30, 16, 76, { isStatic: true }));
    out.main = b; out.bodies.push(b); out.solids.push(b); out.hub = { x: p.x, y: p.y - 6 };
  },
};
