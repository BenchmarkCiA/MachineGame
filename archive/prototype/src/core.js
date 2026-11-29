// Kontraptzia core: part definitions + deterministic simulation (no DOM)
(function (root) {
  const W = 1000, H = 600, DEG = Math.PI / 180, LIFT = 0.46, CABLE_MAX = 340, LENS_RANGE = 170;

  const PARTS = {
    ball:       { name: 'כדור גומי', anchor: true, dynamic: true },
    bowling:    { name: 'כדור באולינג', anchor: true, dynamic: true },
    ramp:       { name: 'מגלשה', rotate: true, resize: [80, 280, 40] },
    trampoline: { name: 'טרמפולינה', rotate: true },
    cannon:     { name: 'תותח', rotate: true, flip: true },
    glove:      { name: 'אגרוף קפיצי', rotate: true, flip: true },
    seesaw:     { name: 'נדנדה', rotate: true },
    nail:       { name: 'מסמר', anchor: true },
    fan:        { name: 'מאוורר', rotate: true, flip: true, elec: true, rot: true },
    balloon:    { name: 'בלון', anchor: true, dynamic: true },
    conveyor:   { name: 'מסוע', rotate: true, flip: true, resize: [80, 280, 40], rot: true },
    domino:     { name: 'דומינו', dynamic: true },
    scissors:   { name: 'מספריים', rotate: true, flip: true },
    spikes:     { name: 'קוצים', rotate: true },
    outlet:     { name: 'שקע חשמל', elec: true },
    switch:     { name: 'מתג', elec: true, flip: true },
    bulb:       { name: 'נורה', elec: true },
    magnifier:  { name: 'זכוכית מגדלת', flip: true, rotate: true },
    gear:       { name: 'גלגל שיניים', rot: true },
    mousewheel: { name: 'גלגל עכבר', rot: true },
    windmill:   { name: 'טחנת רוח', rot: true },
    belt:       { name: 'רצועה' },
    cable:      { name: 'כבל חשמל' },
    rope:       { name: 'חבל' },
    wall:       { name: 'קיר' },
    basket:     { name: 'סל' },
  };

  const LINKS = { rope: 'anchor', belt: 'rot', cable: 'elec' };
  const isLink = t => !!LINKS[t];
  function rot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; }

  // Build Matter bodies for one part. Returns {bodies:[], solids:[], main, extra}
  function makeBodies(M, p, opts) {
    const B = M.Bodies, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1, out = { bodies: [], solids: [], main: null };
    const tag = (b, role) => { b.plugin = { pid: p.id, type: p.type, role: role || 'solid' }; return b; };
    const local = (lx, ly) => { const r = rot(lx * sx, ly, a); return { x: p.x + r.x, y: p.y + r.y }; };
    switch (p.type) {
      case 'ball': {
        const b = tag(B.circle(p.x, p.y, 15, { restitution: 0.55, friction: 0.02, frictionAir: 0.0004, density: 0.0012 }));
        b.label = 'ball'; out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'bowling': {
        const b = tag(B.circle(p.x, p.y, 20, { restitution: 0.05, friction: 0.04, frictionAir: 0.0002, density: 0.012 }));
        b.label = 'bowling'; out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'ramp': {
        const b = tag(B.rectangle(p.x, p.y, p.len || 160, 12, { isStatic: true, angle: a, friction: 0.03, chamfer: { radius: 5 } }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'wall': {
        const b = tag(B.rectangle(p.x, p.y, p.w, p.h, { isStatic: true, angle: a, friction: p.friction != null ? p.friction : 0.6 }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'trampoline': {
        const b = tag(B.rectangle(p.x, p.y, 90, 16, { isStatic: true, angle: a, restitution: 0.2, friction: 0.2 }), 'tramp');
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'cannon': {
        const base = tag(B.rectangle(p.x, p.y, 58, 30, { isStatic: true, angle: a }));
        const tp = local(-8, -22);
        const trig = tag(B.rectangle(tp.x, tp.y, 40, 16, { isStatic: true, isSensor: true, angle: a }), 'trigger');
        out.main = base; out.bodies.push(base, trig); out.solids.push(base); break;
      }
      case 'glove': {
        const base = tag(B.rectangle(p.x, p.y, 42, 34, { isStatic: true, angle: a }));
        const tp = local(-4, -23);
        const trig = tag(B.rectangle(tp.x, tp.y, 30, 12, { isStatic: true, isSensor: true, angle: a }), 'trigger');
        out.main = base; out.bodies.push(base, trig); out.solids.push(base); break;
      }
      case 'seesaw': {
        const grp = M.Body.nextGroup(true);
        const base = tag(B.fromVertices(p.x, p.y + 26, [[{ x: 0, y: -22 }, { x: 24, y: 22 }, { x: -24, y: 22 }]], { isStatic: true, collisionFilter: { group: grp } }));
        M.Body.setPosition(base, { x: p.x, y: p.y + 4 + 22 }); // apex near pivot
        const po = { density: 0.002, friction: 0.4, collisionFilter: { group: grp } };
        const plank = tag(M.Body.create({ parts: [B.rectangle(p.x, p.y, 210, 10, po), B.rectangle(p.x - 101, p.y - 9, 8, 12, po), B.rectangle(p.x + 101, p.y - 9, 8, 12, po)], collisionFilter: { group: grp } }), 'plank');
        M.Body.setCentre(plank, { x: p.x, y: p.y }, false);
        M.Body.setAngle(plank, a);
        out.main = plank; out.bodies.push(base, plank); out.solids.push(base, plank);
        out.pivot = { x: p.x, y: p.y }; break;
      }
      case 'fan': {
        const b = tag(B.rectangle(p.x, p.y, 36, 44, { isStatic: true, angle: a }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'balloon': {
        const b = tag(B.circle(p.x, p.y, 18, { restitution: 0.4, friction: 0.05, frictionAir: 0.04, density: 0.0004 }), 'balloon');
        b.label = 'balloon'; out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'conveyor': {
        const b = tag(B.rectangle(p.x, p.y, p.len || 160, 16, { isStatic: true, angle: a, friction: 0.8, chamfer: { radius: 7 } }), 'conveyor');
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'domino': {
        const b = tag(B.rectangle(p.x, p.y, 10, 56, { angle: a, density: 0.0025, friction: 0.3, restitution: 0.05 }));
        b.label = 'domino'; out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'scissors': {
        const base = tag(B.rectangle(p.x, p.y, 30, 24, { isStatic: true, angle: a }));
        const tp = local(-2, -18);
        const trig = tag(B.rectangle(tp.x, tp.y, 28, 12, { isStatic: true, isSensor: true, angle: a }), 'trigger');
        out.main = base; out.bodies.push(base, trig); out.solids.push(base); break;
      }
      case 'spikes': {
        const b = tag(B.rectangle(p.x, p.y, 60, 14, { isStatic: true, angle: a }), 'spikes');
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'outlet': {
        const b = tag(B.rectangle(p.x, p.y, 26, 32, { isStatic: true }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'switch': {
        const base = tag(B.rectangle(p.x, p.y, 34, 22, { isStatic: true }));
        const trig = tag(B.rectangle(p.x, p.y - 18, 30, 14, { isStatic: true, isSensor: true }), 'trigger');
        out.main = base; out.bodies.push(base, trig); out.solids.push(base); break;
      }
      case 'bulb': {
        const b = tag(B.rectangle(p.x, p.y, 24, 40, { isStatic: true, chamfer: { radius: [10, 10, 2, 2] } }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'magnifier': {
        const b = tag(B.rectangle(p.x, p.y, 12, 44, { isStatic: true, chamfer: { radius: 5 } }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'gear': {
        const b = tag(B.circle(p.x, p.y, 24, { isStatic: true }));
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
      case 'mousewheel': {
        const b = tag(B.circle(p.x, p.y, 30, { isStatic: true }));
        const trig = tag(B.rectangle(p.x, p.y - 34, 30, 12, { isStatic: true, isSensor: true }), 'trigger');
        out.main = b; out.bodies.push(b, trig); out.solids.push(b); break;
      }
      case 'windmill': {
        const b = tag(B.rectangle(p.x, p.y + 30, 16, 76, { isStatic: true }));
        out.main = b; out.bodies.push(b); out.solids.push(b); out.hub = { x: p.x, y: p.y - 6 }; break;
      }
      case 'nail': {
        const b = tag(B.circle(p.x, p.y, 6, { isStatic: true, isSensor: true }), 'nail');
        out.main = b; out.bodies.push(b); break;
      }
      case 'basket': {
        const o = { isStatic: true, friction: 0.5, restitution: 0 };
        const parts = [B.rectangle(p.x, p.y + 32, 96, 10, o), B.rectangle(p.x - 44, p.y, 8, 70, o), B.rectangle(p.x + 44, p.y, 8, 70, o)];
        const b = tag(M.Body.create({ parts, isStatic: true }), 'basket');
        out.main = b; out.bodies.push(b); out.solids.push(b); break;
      }
    }
    return out;
  }

  // Check if a part overlaps any other solid part (for build mode)
  function overlaps(M, part, others) {
    const mine = makeBodies(M, part).solids;
    let theirs = [];
    for (const o of others) if (o.id !== part.id && !isLink(o.type)) theirs = theirs.concat(makeBodies(M, o).solids);
    if (part.x < 10 || part.x > W - 10 || part.y < 10 || part.y > H - 10) return true;
    for (const b of mine) {
      const list = theirs;
      for (const t of list) {
        const pa = b.parts.length > 1 ? b.parts.slice(1) : [b];
        const pb = t.parts.length > 1 ? t.parts.slice(1) : [t];
        for (const x of pa) for (const y of pb) {
          if (!M.Bounds.overlaps(x.bounds, y.bounds)) continue;
          const c = M.Collision.collides(x, y);
          if (c && c.collided && c.depth > 1.5) return true;
        }
      }
    }
    return false;
  }

  function allParts(level, placed) {
    const fixed = (level.fixed || []).map(p => Object.assign({ locked: true }, p));
    const list = fixed.concat(placed || []);
    if (level.floor !== false) list.unshift({ id: '_floor', type: 'wall', x: W / 2, y: H + 10, w: W + 400, h: 40, locked: true, hidden: true });
    return list;
  }

  function createSim(M, level, placed) {
    const engine = M.Engine.create({ positionIterations: 10, velocityIterations: 8, constraintIterations: 4, enableSleeping: false });
    engine.gravity.y = 1;
    const world = engine.world;
    const parts = allParts(level, placed);
    const byId = {}; const ropes = []; const events = [];
    const goalKinds = (level.goal && level.goal.kinds) || ['ball'], goalIds = level.goal && level.goal.ids;
    const sim = { engine, parts, byId, ropes, t: 0, won: false, extra: [], fx: [], sounds: [], baskets: [], elec: new Set(), rotm: new Map() };

    for (const p of parts) {
      if (isLink(p.type)) continue;
      const mb = makeBodies(M, p);
      byId[p.id] = Object.assign({ part: p, cool: 0, anim: 0 }, mb);
      M.Composite.add(world, mb.bodies);
      if (p.type === 'seesaw') {
        M.Composite.add(world, M.Constraint.create({ pointA: mb.pivot, bodyB: mb.main, pointB: { x: 0, y: 0 }, length: 0, stiffness: 1 }));
      }
      if (p.type === 'basket') sim.baskets.push(p);
    }
    const links = sim.links = [];
    for (const p of parts) {
      if (!isLink(p.type)) continue;
      const A = byId[p.a], Bb = byId[p.b];
      if (!A || !Bb) continue;
      if (p.type === 'cable' && Math.hypot(A.part.x - Bb.part.x, A.part.y - Bb.part.y) > CABLE_MAX) continue;
      if (p.type !== 'rope') { links.push({ part: p, a: p.a, b: p.b, kind: p.type }); A.linked = Bb.linked = true; continue; }
      const d = Math.hypot(A.main.position.x - Bb.main.position.x, A.main.position.y - Bb.main.position.y);
      ropes.push({ part: p, A: A.main, B: Bb.main, L: d, cut: false });
    }

    const cool = new Map();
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

    function pop(b) {
      if (b._popped) return; b._popped = true;
      M.Composite.remove(world, b);
      for (const r of ropes) if (r.A === b || r.B === b) r.cut = true;
      sim.fx.push({ k: 'pop', x: b.position.x, y: b.position.y, t: 0 }); sim.sounds.push({ k: 'pop' });
    }
    sim.pop = pop;
    // gear meshing pairs (computed once)
    const gears = Object.values(byId).filter(r => r.part.type === 'gear');
    const mesh = [];
    for (let i = 0; i < gears.length; i++) for (let j = i + 1; j < gears.length; j++) {
      const d = Math.hypot(gears[i].part.x - gears[j].part.x, gears[i].part.y - gears[j].part.y);
      if (d >= 46 && d <= 60) mesh.push([gears[i].part.id, gears[j].part.id]);
    }
    sim.mesh = mesh;
    for (const id in byId) { const r = byId[id]; if (r.part.type === 'switch') r.on = !!r.part.on; }
    function computePower() {
      const elec = new Set(), rotm = new Map();
      for (const id in byId) { const r = byId[id];
        if (r.part.type === 'mousewheel' && r.running) rotm.set(id, 1);
        if (r.part.type === 'windmill' && r.wind > 0) rotm.set(id, 1);
      }
      // electricity: BFS from outlets over cables; a switch that is off receives but does not pass
      const q = Object.keys(byId).filter(id => byId[id].part.type === 'outlet');
      q.forEach(id => elec.add(id));
      while (q.length) {
        const id = q.shift(), r = byId[id];
        if (r.part.type === 'switch' && !r.on) continue;
        for (const l of links) if (l.kind === 'cable' && (l.a === id || l.b === id)) {
          const o = l.a === id ? l.b : l.a; if (!elec.has(o)) { elec.add(o); q.push(o); }
        }
      }
      // rotation: BFS from sources over belts (same dir) and meshed gears (reverse)
      const rq = [...rotm.keys()];
      while (rq.length) {
        const id = rq.shift(), d = rotm.get(id);
        for (const l of links) if (l.kind === 'belt' && (l.a === id || l.b === id)) { const o = l.a === id ? l.b : l.a; if (!rotm.has(o)) { rotm.set(o, d); rq.push(o); } }
        for (const [a, b] of mesh) if (a === id || b === id) { const o = a === id ? b : a; if (!rotm.has(o)) { rotm.set(o, -d); rq.push(o); } }
      }
      sim.elec = elec; sim.rotm = rotm;
      for (const id in byId) { const r = byId[id];
        if (r.part.type === 'gear' || r.part.type === 'mousewheel' || r.part.type === 'windmill' || r.part.type === 'conveyor' || r.part.type === 'fan') r.spin = (r.spin || 0) + (rotm.get(id) || 0) * 0.08;
        if (r.wind > 0) r.wind--;
      }
    }
    sim.active = function (rec) {
      const p = rec.part, needs = p.powered || rec.linked;
      if (!needs) return 1;
      if (p.type === 'fan') return (sim.elec && sim.elec.has(p.id)) || (sim.rotm && sim.rotm.has(p.id)) ? 1 : 0;
      if (p.type === 'conveyor') return sim.rotm && sim.rotm.has(p.id) ? sim.rotm.get(p.id) : 0;
      return 1;
    };
    function fire(rec) {
      const p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
      if (p.type === 'cannon') {
        const m = rot(58 * sx, 0, a), d = rot(sx, 0, a);
        const ball = M.Bodies.circle(p.x + m.x, p.y + m.y, 11, { restitution: 0.35, friction: 0.02, frictionAir: 0.0003, density: 0.004 });
        ball.label = 'cannonball'; ball.plugin = { from: p.id, born: sim.t, type: 'cannonball' };
        const sp = p.power || 17;
        M.Body.setVelocity(ball, { x: d.x * sp, y: d.y * sp });
        M.Composite.add(world, ball); sim.extra.push(ball);
        rec.cool = 90; rec.anim = 14; sim.sounds.push({ k: 'boom' });
        sim.fx.push({ k: 'smoke', x: p.x + m.x, y: p.y + m.y, t: 0 });
      } else if (p.type === 'switch') {
        rec.on = !rec.on; rec.cool = 120; rec.anim = 10; sim.sounds.push({ k: 'click' });
      } else if (p.type === 'mousewheel') {
        rec.running = true; rec.cool = 9999; sim.sounds.push({ k: 'squeak' });
      } else if (p.type === 'scissors') {
        rec.cool = 60; rec.anim = 16; sim.sounds.push({ k: 'snip' });
        const d = rot(sx, 0, a), q = rot(0, 1, a);
        for (const r of ropes) {
          if (r.cut) continue;
          for (let i = 0; i <= 20; i++) {
            const px = r.A.position.x + (r.B.position.x - r.A.position.x) * i / 20 - p.x, py = r.A.position.y + (r.B.position.y - r.A.position.y) * i / 20 - p.y;
            const lx = px * d.x + py * d.y, ly = px * q.x + py * q.y;
            if (lx > 8 && lx < 62 && Math.abs(ly) < 22) { r.cut = true; sim.fx.push({ k: 'snip', x: p.x + px, y: p.y + py, t: 0 }); break; }
          }
        }
      } else if (p.type === 'glove') {
        rec.cool = 50; rec.anim = 18; rec.punchAt = sim.t + 2; sim.sounds.push({ k: 'punch' });
      }
    }

    sim.step = function () {
      M.Engine.update(engine, 1000 / 60);
      sim.t++;
      // events (applied after solver so they win)
      for (const e of events) {
        if (e.k === 'tramp') {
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
          const kp = e.s.plugin && byId[e.s.plugin.pid] && byId[e.s.plugin.pid].part;
          if (!kp || Math.abs(e.o.position.x - kp.x) > 40 || e.o.position.y < kp.y - 40) continue;
          // soft net: absorb the bounce on any contact with the basket
          M.Body.setVelocity(e.o, { x: e.o.velocity.x * 0.35, y: e.o.velocity.y * (e.o.velocity.y < 0 ? 0.15 : 0.5) });
          M.Body.setAngularVelocity(e.o, e.o.angularVelocity * 0.3);
        } else if (e.k === 'pop') {
          pop(e.o);
        } else if (e.k === 'trig') {
          const rec = byId[e.s.plugin.pid];
          if (!rec || rec.cool > 0) continue;
          if (e.o.plugin && e.o.plugin.from === rec.part.id && sim.t - e.o.plugin.born < 40) continue;
          fire(rec);
        }
      }
      events.length = 0;
      // glove punches
      for (const id in byId) {
        const rec = byId[id];
        if (rec.cool > 0) rec.cool--;
        if (rec.anim > 0) rec.anim--;
        if (rec.punchAt === sim.t) {
          const p = rec.part, a = (p.a || 0) * DEG, d = rot(p.flip ? -1 : 1, 0, a), q = rot(0, 1, a);
          for (const b of M.Composite.allBodies(world)) {
            if (b.isStatic) continue;
            const rx = b.position.x - p.x, ry = b.position.y - p.y;
            const lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y;
            if (lx > 16 && lx < 125 && Math.abs(ly) < 36 && b.label === 'balloon') { pop(b); continue; }
            if (lx > 16 && lx < 125 && Math.abs(ly) < 36) {
              const vq = b.velocity.x * q.x + b.velocity.y * q.y;
              const pw = (p.power || 14) * (b.label === 'bowling' ? 0.45 : 1);
              M.Body.setVelocity(b, { x: d.x * pw + q.x * vq, y: d.y * pw + q.y * vq });
            }
          }
        }
        if (rec.part.type === 'seesaw') {
          const pl = rec.main, max = 24 * DEG;
          if (pl.angle > max || pl.angle < -max) {
            M.Body.setAngle(pl, Math.max(-max, Math.min(max, pl.angle)));
            M.Body.setAngularVelocity(pl, 0);
          }
        }
      }
      // balloons lift, fans blow, conveyors carry
      const dyn = M.Composite.allBodies(world).filter(b => !b.isStatic);
      const statics = M.Composite.allBodies(world).filter(b => b.isStatic && !b.isSensor);
      computePower();
      // dominoes: once leaning, keep falling (Matter's solver eats chain energy)
      for (const b of dyn) if (b.label === 'domino') {
        const ang = Math.atan2(Math.sin(b.angle), Math.cos(b.angle)), aa = Math.abs(ang);
        if (aa > 6 * DEG && aa < 80 * DEG && Math.sign(b.angularVelocity) === Math.sign(ang)) M.Body.setAngularVelocity(b, b.angularVelocity + Math.sign(ang) * 0.0035);
      }
      for (const b of dyn) if (b.label === 'balloon') M.Body.setVelocity(b, { x: b.velocity.x, y: b.velocity.y - LIFT / b.mass });
      for (const id in byId) {
        const rec = byId[id], p = rec.part, a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
        if (p.type === 'fan') {
          rec.on = sim.active(rec);
          if (!rec.on) continue;
          const d = rot(sx, 0, a), q = rot(0, 1, a), o = rot(20 * sx, 0, a);
          for (const wid in byId) { const w = byId[wid]; if (w.part.type !== 'windmill') continue;
            const rx = w.hub.x - p.x, ry = w.hub.y - p.y, lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y;
            if (lx < 18 || lx > 320 || Math.abs(ly) > 50) continue;
            const st = { x: p.x + o.x, y: p.y + o.y };
            if (M.Query.ray(statics.filter(s => s !== rec.main && s !== w.main), st, w.hub, 2).length) continue;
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
        } else if (p.type === 'magnifier') {
          const d = rot(sx, 0, a), q = rot(0, 1, a);
          rec.beam = false;
          for (const bid in byId) { const bb = byId[bid]; if (bb.part.type !== 'bulb' || !sim.elec.has(bid)) continue;
            if (Math.hypot(bb.part.x - p.x, bb.part.y - p.y) > LENS_RANGE) continue;
            rec.beam = true; }
          if (!rec.beam) continue;
          let len = 340; const blockers = statics.filter(b => b !== rec.main);
          for (let l = 14; l <= 340; l += 6) { const pt = { x: p.x + d.x * l, y: p.y + d.y * l }; if (M.Query.point(blockers, pt).length) { len = l; break; } }
          rec.beamLen = len;
          const inBeam = (x, y) => { const rx = x - p.x, ry = y - p.y, lx = rx * d.x + ry * d.y, ly = rx * q.x + ry * q.y; return lx > 10 && lx < len && Math.abs(ly) < 9; };
          for (const r of ropes) { if (r.cut) continue;
            for (let i = 0; i <= 24; i++) { const x = r.A.position.x + (r.B.position.x - r.A.position.x) * i / 24, y = r.A.position.y + (r.B.position.y - r.A.position.y) * i / 24;
              if (inBeam(x, y)) { r.burn = (r.burn || 0) + 1; r.burnAt = { x, y }; if (r.burn > 50) { r.cut = true; sim.fx.push({ k: 'snip', x, y, t: 0 }); sim.sounds.push({ k: 'pop' }); } break; } } }
          for (const b of dyn) if (b.label === 'balloon' && inBeam(b.position.x, b.position.y)) { b._heat = (b._heat || 0) + 1; if (b._heat > 25) pop(b); }
        } else if (p.type === 'conveyor') {
          const act = sim.active(rec); rec.dir = act;
          if (!act) continue;
          const t = rot(rec.linked || p.powered ? act : sx, 0, a), n = rot(0, -1, a), sp = 3.2;
          for (const pr of engine.pairs.list) {
            if (!pr.isActive) continue;
            const A = pr.bodyA.parent, Bb = pr.bodyB.parent;
            const o = A === rec.main ? Bb : Bb === rec.main ? A : null;
            if (!o || o.isStatic) continue;
            if ((o.position.x - p.x) * n.x + (o.position.y - p.y) * n.y < 4) continue;
            const vt = o.velocity.x * t.x + o.velocity.y * t.y, dv = (sp - vt) * 0.25;
            M.Body.setVelocity(o, { x: o.velocity.x + t.x * dv, y: o.velocity.y + t.y * dv });
          }
        }
      }
      // ropes: inextensible, slack allowed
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
      // cleanup + goal
      for (const b of M.Composite.allBodies(world)) {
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
      sim.conveyorT = sim.t;
    };
    sim.bodies = () => M.Composite.allBodies(world);
    return sim;
  }

  const api = { W, H, DEG, CABLE_MAX, LENS_RANGE, PARTS, LINKS, isLink, makeBodies, overlaps, allParts, createSim, rot };
  if (typeof module !== 'undefined') module.exports = api; else root.KCore = api;
})(this);
