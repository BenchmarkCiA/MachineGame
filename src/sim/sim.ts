// Deterministic simulation. Fixed 1/60 s step; no Math.random, no wall-clock time.
// The order of operations inside step() is part of the behaviour: golden traces recorded
// from the prototype (tests/golden) must keep matching bit for bit.
import { M } from '../physics/matter';
import type { Body, Engine } from '../physics/matter';
import { PARTS, allParts, isLink, makeBodies } from '../parts';
import { CABLE_MAX, H, LIFT, STEP_MS, W, DEG } from './constants';
import { gearMesh, solvePower } from './power';
import type { AnyPart, Fx, KBody, Level, LinkPart, LogicLink, Part, PartRec, Rope, SoundEvent } from './types';

type SimEvent =
  | { k: 'basket'; s: Body; o: Body }
  | { k: 'pop'; o: Body }
  | { k: 'tramp'; s: Body; o: Body; v: { x: number; y: number } }
  | { k: 'trig'; s: Body; o: Body };

export interface Sim {
  engine: Engine;
  world: Engine['world'];
  parts: AnyPart[];
  byId: Record<string, PartRec>;
  ropes: Rope[];
  links: LogicLink[];
  mesh: [string, string][];
  t: number;
  won: boolean;
  wonAt?: number;
  extra: Body[];
  fx: Fx[];
  sounds: SoundEvent[];
  baskets: Part[];
  elec: Set<string>;
  rotm: Map<string, number>;
  pop(b: Body): void;
  /** 1/0 for fans, rotation sign for conveyors; 1 for parts that need no power. */
  active(rec: PartRec): number;
  step(): void;
  bodies(): Body[];
}

export function createSim(level: Pick<Level, 'fixed' | 'floor' | 'goal'>, placed: AnyPart[]): Sim {
  const engine = M.Engine.create({ positionIterations: 10, velocityIterations: 8, constraintIterations: 4, enableSleeping: false });
  engine.gravity.y = 1;
  const world = engine.world;
  const parts = allParts(level, placed);
  const byId: Record<string, PartRec> = {};
  const ropes: Rope[] = [];
  const events: SimEvent[] = [];
  const goalKinds = (level.goal && level.goal.kinds) || ['ball'], goalIds = level.goal && level.goal.ids;

  const sim = {
    engine, world, parts, byId, ropes, t: 0, won: false, extra: [], fx: [], sounds: [], baskets: [],
    elec: new Set(), rotm: new Map(), links: [], mesh: [],
  } as unknown as Sim;

  for (const p of parts) {
    if (isLink(p.type)) continue;
    const part = p as Part;
    const mb = makeBodies(part);
    byId[part.id] = Object.assign({ part, cool: 0, anim: 0 }, mb) as PartRec;
    M.Composite.add(world, mb.bodies);
    if (part.type === 'seesaw') {
      M.Composite.add(world, M.Constraint.create({ pointA: mb.pivot, bodyB: mb.main!, pointB: { x: 0, y: 0 }, length: 0, stiffness: 1 }));
    }
    if (part.type === 'basket') sim.baskets.push(part);
  }
  const links = sim.links;
  for (const p of parts) {
    if (!isLink(p.type)) continue;
    const lp = p as LinkPart;
    const A = byId[lp.a], Bb = byId[lp.b];
    if (!A || !Bb) continue;
    if (lp.type === 'cable' && Math.hypot(A.part.x - Bb.part.x, A.part.y - Bb.part.y) > CABLE_MAX) continue;
    if (lp.type !== 'rope') { links.push({ part: lp, a: lp.a, b: lp.b, kind: lp.type }); A.linked = Bb.linked = true; continue; }
    const d = Math.hypot(A.main.position.x - Bb.main.position.x, A.main.position.y - Bb.main.position.y);
    ropes.push({ part: lp, A: A.main, B: Bb.main, L: d, cut: false });
  }

  const cool = new Map<number, number>();
  M.Events.on(engine, 'collisionStart', ev => {
    for (const pr of ev.pairs) {
      const a = pr.bodyA.parent, b = pr.bodyB.parent;
      for (const [s, o] of [[a, b], [b, a]]) {
        const role = s.plugin && s.plugin.role;
        if (o.isStatic) continue;
        if (role === 'basket') events.push({ k: 'basket', s, o });
        else if (o.label === 'balloon' && (role === 'spikes' || s.label === 'cannonball')) events.push({ k: 'pop', o });
        else if (role === 'tramp') events.push({ k: 'tramp', s, o, v: { x: o.velocity.x, y: o.velocity.y } });
        else if (role === 'trigger') events.push({ k: 'trig', s, o });
        else if (role !== 'nail' && !s.isSensor && !o.isSensor) {
          const sp = Math.hypot(o.velocity.x - s.velocity.x, o.velocity.y - s.velocity.y);
          if (sp > 3 && o.id > s.id - (s.isStatic ? 1e9 : 0)) sim.sounds.push({ k: 'hit', v: Math.min(1, sp / 15), m: o.label });
        }
      }
    }
  });

  sim.pop = function pop(body: Body) {
    const b = body as KBody;
    if (b._popped) return; b._popped = true;
    M.Composite.remove(world, b);
    for (const r of ropes) if (r.A === b || r.B === b) r.cut = true;
    sim.fx.push({ k: 'pop', x: b.position.x, y: b.position.y, t: 0 }); sim.sounds.push({ k: 'pop' });
  };

  const mesh = sim.mesh = gearMesh(byId);
  for (const id in byId) { const r = byId[id]; if (r.part.type === 'switch') r.on = !!r.part.on; }

  sim.active = function (rec: PartRec): number {
    const p = rec.part, needs = p.powered || rec.linked;
    if (!needs) return 1;
    if (p.type === 'fan') return (sim.elec && sim.elec.has(p.id)) || (sim.rotm && sim.rotm.has(p.id)) ? 1 : 0;
    if (p.type === 'conveyor') return sim.rotm && sim.rotm.has(p.id) ? sim.rotm.get(p.id)! : 0;
    return 1;
  };

  function fire(rec: PartRec) {
    const def = PARTS[rec.part.type];
    if (def.fire) def.fire(rec, sim);
  }

  sim.step = function () {
    M.Engine.update(engine, STEP_MS);
    sim.t++;
    // 1. collision events, applied after the solver so they win
    for (const e of events) {
      if (e.k === 'tramp') {
        // Scripted trampoline bounce (DECISIONS.md #1)
        const key = e.o.id, last = cool.get(key) || -99;
        if (sim.t - last < 8) continue;
        const a = e.s.angle, n = { x: Math.sin(a), y: -Math.cos(a) };
        const rel = { x: e.o.position.x - e.s.position.x, y: e.o.position.y - e.s.position.y };
        if (rel.x * n.x + rel.y * n.y < 4) continue;
        const vn = e.v.x * n.x + e.v.y * n.y;
        if (vn > -1) continue;
        const out = Math.max(-vn * 0.95, 9);
        M.Body.setVelocity(e.o, { x: e.v.x - vn * n.x + out * n.x, y: e.v.y - vn * n.y + out * n.y });
        cool.set(key, sim.t); sim.sounds.push({ k: 'boing' });
        const rec = byId[e.s.plugin.pid]; if (rec) rec.anim = 12;
      } else if (e.k === 'basket') {
        // Soft net: absorb the bounce on contact from inside (DECISIONS.md #2)
        const kp = e.s.plugin && byId[e.s.plugin.pid] && byId[e.s.plugin.pid].part;
        if (!kp || Math.abs(e.o.position.x - kp.x) > 40 || e.o.position.y < kp.y - 40) continue;
        M.Body.setVelocity(e.o, { x: e.o.velocity.x * 0.35, y: e.o.velocity.y * (e.o.velocity.y < 0 ? 0.15 : 0.5) });
        M.Body.setAngularVelocity(e.o, e.o.angularVelocity * 0.3);
      } else if (e.k === 'pop') {
        sim.pop(e.o);
      } else if (e.k === 'trig') {
        const rec = byId[e.s.plugin.pid];
        if (!rec || rec.cool > 0) continue;
        if (e.o.plugin && e.o.plugin.from === rec.part.id && sim.t - e.o.plugin.born < 40) continue;
        fire(rec);
      }
    }
    events.length = 0;
    // 2. per-part tick: cooldowns, glove punches, seesaw clamp
    for (const id in byId) {
      const rec = byId[id];
      if (rec.cool > 0) rec.cool--;
      if (rec.anim > 0) rec.anim--;
      const def = PARTS[rec.part.type];
      if (def.tick) def.tick(rec, sim);
    }
    // 3. power, then forces
    const dyn = M.Composite.allBodies(world).filter(b => !b.isStatic);
    const statics = M.Composite.allBodies(world).filter(b => b.isStatic && !b.isSensor);
    const pw = solvePower(byId, links, mesh);
    sim.elec = pw.elec; sim.rotm = pw.rotm;
    // dominoes: once leaning, keep falling (DECISIONS.md #4)
    for (const b of dyn) if (b.label === 'domino') {
      const ang = Math.atan2(Math.sin(b.angle), Math.cos(b.angle)), aa = Math.abs(ang);
      if (aa > 6 * DEG && aa < 80 * DEG && Math.sign(b.angularVelocity) === Math.sign(ang)) M.Body.setAngularVelocity(b, b.angularVelocity + Math.sign(ang) * 0.0035);
    }
    // balloon lift (DECISIONS.md #8)
    for (const b of dyn) if (b.label === 'balloon') M.Body.setVelocity(b, { x: b.velocity.x, y: b.velocity.y - LIFT / b.mass });
    // fans blow, magnifiers burn, conveyors carry
    for (const id in byId) {
      const rec = byId[id], def = PARTS[rec.part.type];
      if (def.act) def.act(rec, sim, { dyn, statics });
    }
    // 4. ropes: inextensible, slack allowed (DECISIONS.md #3)
    for (let it = 0; it < 3; it++) for (const r of ropes) {
      if (r.cut) continue;
      const A = r.A, Bb = r.B;
      const dx = Bb.position.x - A.position.x, dy = Bb.position.y - A.position.y, d = Math.hypot(dx, dy);
      if (d <= r.L || d === 0) continue;
      const nx = dx / d, ny = dy / d;
      const ia = A.isStatic ? 0 : A.inverseMass, ib = Bb.isStatic ? 0 : Bb.inverseMass, s = ia + ib;
      if (!s) continue;
      const ex = d - r.L;
      if (ia) M.Body.setPosition(A, { x: A.position.x + nx * ex * ia / s, y: A.position.y + ny * ex * ia / s });
      if (ib) M.Body.setPosition(Bb, { x: Bb.position.x - nx * ex * ib / s, y: Bb.position.y - ny * ex * ib / s });
      const vrel = (Bb.velocity.x - A.velocity.x) * nx + (Bb.velocity.y - A.velocity.y) * ny;
      if (vrel > 0) {
        if (ia) M.Body.setVelocity(A, { x: A.velocity.x + nx * vrel * ia / s, y: A.velocity.y + ny * vrel * ia / s });
        if (ib) M.Body.setVelocity(Bb, { x: Bb.velocity.x - nx * vrel * ib / s, y: Bb.velocity.y - ny * vrel * ib / s });
      }
    }
    // 5. cleanup, basket damping, goal
    for (const body of M.Composite.allBodies(world)) {
      const b = body as KBody;
      if (b.isStatic) continue;
      if (b.position.y > H + 150 || b.position.x < -250 || b.position.x > W + 250) {
        M.Composite.remove(world, b); continue;
      }
      for (const k of sim.baskets) if (Math.abs(b.position.x - k.x) < 40 && b.position.y > k.y - 36 && b.position.y < k.y + 30) {
        M.Body.setVelocity(b, { x: b.velocity.x * 0.9, y: b.velocity.y < 0 ? b.velocity.y * 0.4 : b.velocity.y });
      }
      if (!sim.won && (goalIds ? (b.plugin && goalIds.indexOf(b.plugin.pid) >= 0) : goalKinds.indexOf(b.label) >= 0)) {
        let inside = false;
        for (const k of sim.baskets) if (Math.abs(b.position.x - k.x) < 38 && b.position.y > k.y - 34 && b.position.y < k.y + 28) inside = true;
        b._in = inside ? (b._in || 0) + 1 : 0;
        if (b._in >= 12) { sim.won = true; sim.wonAt = sim.t; sim.sounds.push({ k: 'win' }); }
      }
    }
    for (const f of sim.fx) f.t++;
    sim.fx = sim.fx.filter(f => f.t < 40);
  };
  sim.bodies = () => M.Composite.allBodies(world);
  return sim;
}
