// Simple parts whose only job is to build bodies.
import { M } from '../physics/matter';
import type { PartDef } from './types';

export const ball: PartDef = {
  type: 'ball', name: 'כדור גומי', anchor: true, dynamic: true,
  build(p, { B, tag, out }) {
    const b = tag(B.circle(p.x, p.y, 15, { restitution: 0.55, friction: 0.02, frictionAir: 0.0004, density: 0.0012 }));
    b.label = 'ball'; out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

export const bowling: PartDef = {
  type: 'bowling', name: 'כדור באולינג', anchor: true, dynamic: true,
  build(p, { B, tag, out }) {
    const b = tag(B.circle(p.x, p.y, 20, { restitution: 0.05, friction: 0.04, frictionAir: 0.0002, density: 0.012 }));
    b.label = 'bowling'; out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

export const ramp: PartDef = {
  type: 'ramp', name: 'מגלשה', rotate: true, resize: [80, 280, 40],
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, p.len || 160, 12, { isStatic: true, angle: a, friction: 0.03, chamfer: { radius: 5 } }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Level geometry only; not in the tray. */
export const wall: PartDef = {
  type: 'wall', name: 'קיר',
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, p.w!, p.h!, { isStatic: true, angle: a, friction: p.friction != null ? p.friction : 0.6 }));
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** The bounce itself is scripted in sim/events.ts (DECISIONS.md #1). */
export const trampoline: PartDef = {
  type: 'trampoline', name: 'טרמפולינה', rotate: true,
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 90, 16, { isStatic: true, angle: a, restitution: 0.2, friction: 0.2 }), 'tramp');
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Static anchor with no collision; only for ropes. */
export const nail: PartDef = {
  type: 'nail', name: 'מסמר', anchor: true,
  build(p, { B, tag, out }) {
    const b = tag(B.circle(p.x, p.y, 6, { isStatic: true, isSensor: true }), 'nail');
    out.main = b; out.bodies.push(b);
  },
};

/** Pops balloons (see sim/events.ts). */
export const spikes: PartDef = {
  type: 'spikes', name: 'קוצים', rotate: true,
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 60, 14, { isStatic: true, angle: a }), 'spikes');
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Goal container. The soft net is in sim/events.ts and sim/sim.ts (DECISIONS.md #2). */
export const basket: PartDef = {
  type: 'basket', name: 'סל',
  build(p, { B, tag, out }) {
    const o = { isStatic: true, friction: 0.5, restitution: 0 };
    const parts = [B.rectangle(p.x, p.y + 32, 96, 10, o), B.rectangle(p.x - 44, p.y, 8, 70, o), B.rectangle(p.x + 44, p.y, 8, 70, o)];
    const b = tag(M.Body.create({ parts, isStatic: true }), 'basket');
    out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Dominoes get an angular boost while leaning (DECISIONS.md #4); see sim/sim.ts. */
export const domino: PartDef = {
  type: 'domino', name: 'דומינו', dynamic: true,
  build(p, { B, a, tag, out }) {
    const b = tag(B.rectangle(p.x, p.y, 10, 56, { angle: a, density: 0.0025, friction: 0.3, restitution: 0.05 }));
    b.label = 'domino'; out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

/** Constant lift is applied in sim/sim.ts (DECISIONS.md #8). */
export const balloon: PartDef = {
  type: 'balloon', name: 'בלון', anchor: true, dynamic: true,
  build(p, { B, tag, out }) {
    const b = tag(B.circle(p.x, p.y, 18, { restitution: 0.4, friction: 0.05, frictionAir: 0.04, density: 0.0004 }), 'balloon');
    b.label = 'balloon'; out.main = b; out.bodies.push(b); out.solids.push(b);
  },
};

// Links: logical or rope constraints, no bodies of their own.
export const belt: PartDef = { type: 'belt', name: 'רצועה' };
export const cable: PartDef = { type: 'cable', name: 'כבל חשמל' };
export const rope: PartDef = { type: 'rope', name: 'חבל' };
