// "Juice": visual-only feedback on top of a running machine (docs/ART_DIRECTION.md, Motion).
// Reads the simulation each frame and never writes to it, so the physics stays deterministic.
// Events are found by comparing with the previous frame:
//   - impact: a dynamic body's velocity changes sharply → a small dust puff at the contact side
//   - cannon fire: the cannon's anim jumps up → a short board shake and muzzle sparks
//   - balloon pop: a 'pop' fx appears → teal shreds
//   - rope burning under a lens beam (rope.burn rising) → a hot glow and rising embers
//   - win: sim.won turns true → a yellow ring and palette confetti from the basket
// Time runs on the wall clock (rendering may use time; the simulation may not).
// Reduced motion: no shake, fewer and gentler particles.
import { DEG, rot } from '../sim/constants';
import { ctx, ink, T } from './draw';

type Particle = {
  kind: 'dust' | 'spark' | 'shred' | 'confetti' | 'ember' | 'ring';
  x: number; y: number; vx: number; vy: number; g: number; drag: number;
  r: number; a: number; va: number; life: number; age: number; color: string;
};

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONFETTI = [T.red, T.yellow, T.teal, T.metal, T.wood, '#FFFDF8'];

export function createJuice() {
  let sim: any = null, last = 0, seed = 1, trauma = 0, shakeT = 0;
  let parts: Particle[] = [];
  const prevV = new Map<number, { x: number; y: number }>();
  const cool = new Map<number, number>();
  const prevAnim = new Map<string, number>();
  let wonSeen = false, popsSeen = new Set<object>();
  const prevBurn = new Map<object, number>();
  let hot: { x: number; y: number; k: number }[] = [];

  /** Small seeded random, so the same run looks the same in screenshots. */
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

  function reset(s: any) {
    sim = s; parts = []; trauma = 0; prevV.clear(); cool.clear(); prevAnim.clear(); wonSeen = false; popsSeen = new Set(); seed = 1;
    prevBurn.clear(); hot = [];
  }

  function add(p: Partial<Particle> & { kind: Particle['kind']; x: number; y: number }) {
    if (parts.length > 400) return;
    parts.push({ vx: 0, vy: 0, g: 0, drag: 0.9, r: 4, a: 0, va: 0, life: 0.5, age: 0, color: T.dot, ...p });
  }

  function dust(x: number, y: number, nx: number, ny: number, power: number) {
    const n = reducedMotion() ? 2 : 3 + Math.min(4, Math.round(power));
    const tx = -ny, ty = nx; // along the surface
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, sp = 0.6 + rnd() * 1.2;
      add({ kind: 'dust', x, y, vx: (tx * side * sp + nx * 0.4) * 60, vy: (ty * side * sp + ny * 0.4) * 60 - 10, drag: 0.86, r: 3 + rnd() * 2.5, life: 0.45 + rnd() * 0.2, color: '#E8DCC6' });
    }
  }

  function detect() {
    const reduce = reducedMotion();
    // impacts
    for (const b of sim.bodies()) {
      if (b.isStatic) continue;
      const pv = prevV.get(b.id), v = b.velocity;
      prevV.set(b.id, { x: v.x, y: v.y });
      if (!pv) continue;
      const c = cool.get(b.id) || 0; if (c > 0) { cool.set(b.id, c - 1); continue; }
      const dx = v.x - pv.x, dy = v.y - pv.y, dv = Math.hypot(dx, dy);
      if (dv > 3 && Math.hypot(pv.x, pv.y) > 2.5) {
        const nx = dx / dv, ny = dy / dv, r = b.circleRadius || 12;
        dust(b.position.x - nx * r, b.position.y - ny * r, nx, ny, dv / 3);
        cool.set(b.id, 10);
      }
    }
    // cannon fire and other anim starts
    for (const id in sim.byId) {
      const rec = sim.byId[id], p = rec.part, an = rec.anim || 0, before = prevAnim.get(id) || 0;
      prevAnim.set(id, an);
      if (an <= before) continue;
      if (p.type === 'cannon') {
        if (!reduce) trauma = Math.min(1, trauma + 0.55);
        const a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1, m = rot(62 * sx, 0, a), d = rot(sx, 0, a);
        for (let i = 0; i < (reduce ? 3 : 8); i++) {
          const sp = 120 + rnd() * 160, spread = (rnd() - 0.5) * 1.1, c = Math.cos(spread), s = Math.sin(spread);
          add({ kind: 'spark', x: p.x + m.x, y: p.y + m.y, vx: (d.x * c - d.y * s) * sp, vy: (d.x * s + d.y * c) * sp, g: 300, drag: 0.92, r: 2.2, life: 0.35 + rnd() * 0.15, color: T.yellow });
        }
      }
    }
    // balloon pops
    for (const f of sim.fx) if (f.k === 'pop' && !popsSeen.has(f)) {
      popsSeen.add(f);
      for (let i = 0; i < (reduce ? 4 : 10); i++) {
        const an = i / 10 * Math.PI * 2 + rnd() * 0.4, sp = 80 + rnd() * 120;
        add({ kind: 'shred', x: f.x, y: f.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 40, g: 380, drag: 0.94, r: 3 + rnd() * 2, a: rnd() * 6, va: (rnd() - 0.5) * 18, life: 0.7 + rnd() * 0.3, color: T.teal });
      }
    }
    // ropes burning under a lens beam
    hot = [];
    for (const r of sim.ropes || []) {
      const b = r.burn || 0, before = prevBurn.get(r) || 0; prevBurn.set(r, b);
      if (r.cut || !r.burnAt || b <= before) continue;
      hot.push({ x: r.burnAt.x, y: r.burnAt.y, k: Math.min(1, b / 50) });
      if (rnd() < (reduce ? 0.25 : 0.6)) add({ kind: 'ember', x: r.burnAt.x + (rnd() - 0.5) * 6, y: r.burnAt.y, vx: (rnd() - 0.5) * 40, vy: -40 - rnd() * 50, g: -30, drag: 0.95, r: 1.6 + rnd() * 1.4, life: 0.5 + rnd() * 0.4, color: rnd() < 0.5 ? '#FF8A3D' : T.yellow });
    }
    // win
    if (sim.won && !wonSeen) {
      wonSeen = true;
      const k = sim.baskets && sim.baskets[0];
      const ox = k ? k.x : 500, oy = k ? k.y - 30 : 300;
      add({ kind: 'ring', x: ox, y: oy + 20, r: 12, life: 0.7, color: T.yellow });
      if (!reduce) add({ kind: 'ring', x: ox, y: oy + 20, r: 6, life: 0.9, age: -0.15, color: T.teal });
      for (let i = 0; i < (reduce ? 30 : 90); i++) {
        const an = -Math.PI / 2 + (rnd() - 0.5) * 1.9, sp = 260 + rnd() * 340;
        add({ kind: 'confetti', x: ox + (rnd() - 0.5) * 50, y: oy, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, g: 520, drag: 0.985, r: 4 + rnd() * 3, a: rnd() * 6, va: reduce ? 0 : (rnd() - 0.5) * 14, life: 2.2 + rnd() * 1.2, color: CONFETTI[i % CONFETTI.length] });
      }
    }
  }

  function step(dt: number) {
    trauma = Math.max(0, trauma - 1.6 * dt); shakeT += dt;
    for (const p of parts) {
      p.age += dt;
      const k = Math.pow(p.drag, dt * 60);
      p.vx *= k; p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
    }
    parts = parts.filter(p => p.age < p.life && p.y < 700);
  }

  return {
    /** Call once per frame before drawing the scene. Returns the board shake offset. */
    update(s: any): { x: number; y: number } {
      const now = performance.now();
      if (s !== sim) { reset(s); last = now; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (s.t > 0) detect();
      step(dt);
      const sh = trauma * trauma;
      return sh > 0 ? { x: 7 * sh * Math.sin(shakeT * 47), y: 5 * sh * Math.sin(shakeT * 61 + 1) } : { x: 0, y: 0 };
    },
    clear() { if (sim) reset(null); },
    /** Draw particles (world coordinates) on top of the scene. */
    draw() {
      for (const h of hot) { // glowing spot where the rope is burning
        ctx.fillStyle = `rgba(255,138,61,${0.25 + 0.35 * h.k})`; ctx.beginPath(); ctx.arc(h.x, h.y, 4 + 7 * h.k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,200,61,${0.5 + 0.4 * h.k})`; ctx.beginPath(); ctx.arc(h.x, h.y, 2 + 3 * h.k, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of parts) {
        if (p.age < 0) continue;
        const k = p.age / p.life;
        ctx.save(); ctx.translate(p.x, p.y);
        if (p.kind === 'dust') {
          ctx.globalAlpha = 0.9 * (1 - k);
          ctx.beginPath(); ctx.arc(0, 0, p.r * (1 + k * 1.2), 0, Math.PI * 2);
          ctx.fillStyle = p.color; ctx.fill(); ctx.strokeStyle = 'rgba(58,42,30,.35)'; ctx.lineWidth = ink(1.5); ctx.stroke();
        } else if (p.kind === 'ring') {
          const e = 1 - Math.pow(1 - k, 3); // ease-out
          ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.color; ctx.lineWidth = ink(5 * (1 - k) + 1.5);
          ctx.beginPath(); ctx.arc(0, 0, p.r + 90 * e, 0, Math.PI * 2); ctx.stroke();
        } else if (p.kind === 'ember') {
          ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, p.r * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill();
        } else if (p.kind === 'spark') {
          ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.color; ctx.lineWidth = ink(3); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-p.vx * 0.03, -p.vy * 0.03); ctx.stroke();
        } else {
          ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
          ctx.rotate(p.a); ctx.scale(1, Math.cos(p.a * 1.7)); // tumbling
          ctx.fillStyle = p.color; ctx.strokeStyle = T.ink; ctx.lineWidth = ink(1.5);
          ctx.beginPath(); ctx.rect(-p.r, -p.r * 0.55, p.r * 2, p.r * 1.1); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
}
