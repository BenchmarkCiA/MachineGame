// Devices with a yellow trigger plate. Any dynamic body touching the plate fires them.
import { M } from '../physics/matter';
import { DEG, rot } from '../sim/constants';
import type { PartDef } from './types';

export const cannon: PartDef = {
  type: 'cannon', name: 'תותח', rotate: true, flip: true,
  build(p, { B, a, tag, local, out }) {
    const base = tag(B.rectangle(p.x, p.y, 58, 30, { isStatic: true, angle: a }));
    const tp = local(-8, -22);
    const trig = tag(B.rectangle(tp.x, tp.y, 40, 16, { isStatic: true, isSensor: true, angle: a }), 'trigger');
    out.main = base; out.bodies.push(base, trig); out.solids.push(base);
  },
  fire(rec, sim) {
    const p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
    const m = rot(58 * sx, 0, a), d = rot(sx, 0, a);
    const ball = M.Bodies.circle(p.x + m.x, p.y + m.y, 11, { restitution: 0.35, friction: 0.02, frictionAir: 0.0003, density: 0.004 });
    ball.label = 'cannonball'; ball.plugin = { from: p.id, born: sim.t, type: 'cannonball' };
    const sp = p.power || 17;
    M.Body.setVelocity(ball, { x: d.x * sp, y: d.y * sp });
    M.Composite.add(sim.world, ball); sim.extra.push(ball);
    rec.cool = 90; rec.anim = 14; sim.sounds.push({ k: 'boom' });
    sim.fx.push({ k: 'smoke', x: p.x + m.x, y: p.y + m.y, t: 0 });
  },
};

/** The punch sets velocity in a zone instead of pushing a kinematic body (DECISIONS.md #5). */
export const glove: PartDef = {
  type: 'glove', name: 'אגרוף קפיצי', rotate: true, flip: true,
  build(p, { B, a, tag, local, out }) {
    const base = tag(B.rectangle(p.x, p.y, 42, 34, { isStatic: true, angle: a }));
    const tp = local(-4, -23);
    const trig = tag(B.rectangle(tp.x, tp.y, 30, 12, { isStatic: true, isSensor: true, angle: a }), 'trigger');
    out.main = base; out.bodies.push(base, trig); out.solids.push(base);
  },
  fire(rec, sim) {
    rec.cool = 50; rec.anim = 18; rec.punchAt = sim.t + 2; sim.sounds.push({ k: 'punch' });
  },
  tick(rec, sim) {
    if (rec.punchAt !== sim.t) return;
    const p = rec.part, a = (p.a || 0) * DEG, d = rot(p.flip ? -1 : 1, 0, a), q = rot(0, 1, a);
    for (const b of M.Composite.allBodies(sim.world)) {
      if (b.isStatic) continue;
      const rx = b.position.x - p.x, ry = b.position.y - p.y;
      const lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y;
      if (lx > 16 && lx < 125 && Math.abs(ly) < 36 && b.label === 'balloon') { sim.pop(b); continue; }
      if (lx > 16 && lx < 125 && Math.abs(ly) < 36) {
        const vq = b.velocity.x * q.x + b.velocity.y * q.y;
        const pw = (p.power || 14) * (b.label === 'bowling' ? 0.45 : 1);
        M.Body.setVelocity(b, { x: d.x * pw + q.x * vq, y: d.y * pw + q.y * vq });
      }
    }
  },
};

/** Cuts every rope passing 8 to 62 px in front of it (±22 px). */
export const scissors: PartDef = {
  type: 'scissors', name: 'מספריים', rotate: true, flip: true,
  build(p, { B, a, tag, local, out }) {
    const base = tag(B.rectangle(p.x, p.y, 30, 24, { isStatic: true, angle: a }));
    const tp = local(-2, -18);
    const trig = tag(B.rectangle(tp.x, tp.y, 28, 12, { isStatic: true, isSensor: true, angle: a }), 'trigger');
    out.main = base; out.bodies.push(base, trig); out.solids.push(base);
  },
  fire(rec, sim) {
    const p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
    rec.cool = 60; rec.anim = 16; sim.sounds.push({ k: 'snip' });
    const d = rot(sx, 0, a), q = rot(0, 1, a);
    for (const r of sim.ropes) {
      if (r.cut) continue;
      for (let i = 0; i <= 20; i++) {
        const px = r.A.position.x + (r.B.position.x - r.A.position.x) * i / 20 - p.x, py = r.A.position.y + (r.B.position.y - r.A.position.y) * i / 20 - p.y;
        const lx = px * d.x + py * d.y, ly = px * q.x + py * q.y;
        if (lx > 8 && lx < 62 && Math.abs(ly) < 22) { r.cut = true; sim.fx.push({ k: 'snip', x: p.x + px, y: p.y + py, t: 0 }); break; }
      }
    }
  },
};

/** Toggles on and off. 120-step cooldown so a bouncing ball doesn't flicker it. */
export const switchPart: PartDef = {
  type: 'switch', name: 'מתג', elec: true, flip: true,
  build(p, { B, tag, out }) {
    const base = tag(B.rectangle(p.x, p.y, 34, 22, { isStatic: true }));
    const trig = tag(B.rectangle(p.x, p.y - 18, 30, 14, { isStatic: true, isSensor: true }), 'trigger');
    out.main = base; out.bodies.push(base, trig); out.solids.push(base);
  },
  fire(rec, sim) {
    rec.on = !rec.on; rec.cool = 120; rec.anim = 10; sim.sounds.push({ k: 'click' });
  },
};

/** Once triggered the mouse runs forever and the wheel becomes a rotation source. */
export const mousewheel: PartDef = {
  type: 'mousewheel', name: 'גלגל עכבר', rot: true,
  build(p, { B, tag, out }) {
    const b = tag(B.circle(p.x, p.y, 30, { isStatic: true }));
    const trig = tag(B.rectangle(p.x, p.y - 34, 30, 12, { isStatic: true, isSensor: true }), 'trigger');
    out.main = b; out.bodies.push(b, trig); out.solids.push(b);
  },
  fire(rec, sim) {
    rec.running = true; rec.cool = 9999; sim.sounds.push({ k: 'squeak' });
  },
};

/** Clamped to ±24°; hitting the clamp stops the plank dead and catapults (DECISIONS.md #6). */
export const seesaw: PartDef = {
  type: 'seesaw', name: 'נדנדה', rotate: true,
  build(p, { B, a, tag, out }) {
    const grp = M.Body.nextGroup(true);
    const base = tag(B.fromVertices(p.x, p.y + 26, [[{ x: 0, y: -22 }, { x: 24, y: 22 }, { x: -24, y: 22 }]], { isStatic: true, collisionFilter: { group: grp } }));
    M.Body.setPosition(base, { x: p.x, y: p.y + 4 + 22 }); // apex near pivot
    const po = { density: 0.002, friction: 0.4, collisionFilter: { group: grp } };
    const plank = tag(M.Body.create({ parts: [B.rectangle(p.x, p.y, 210, 10, po), B.rectangle(p.x - 101, p.y - 9, 8, 12, po), B.rectangle(p.x + 101, p.y - 9, 8, 12, po)], collisionFilter: { group: grp } }), 'plank');
    // @types/matter-js lacks setCentre, but Matter 0.19 has it.
    (M.Body as unknown as { setCentre(b: unknown, c: unknown, rel: boolean): void }).setCentre(plank, { x: p.x, y: p.y }, false);
    M.Body.setAngle(plank, a);
    out.main = plank; out.bodies.push(base, plank); out.solids.push(base, plank);
    out.pivot = { x: p.x, y: p.y };
  },
  tick(rec) {
    const pl = rec.main, max = 24 * DEG;
    if (pl.angle > max || pl.angle < -max) {
      M.Body.setAngle(pl, Math.max(-max, Math.min(max, pl.angle)));
      M.Body.setAngularVelocity(pl, 0);
    }
  },
};
