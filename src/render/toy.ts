// Toy Workshop part drawings (docs/ART_DIRECTION.md, reference SVG in docs/art/).
// Same geometry as the physics bodies (and the old drawings); only the look changes:
// dark ink outline that stays 3 CSS px, 2–3 flat palette colours per part, at most one white
// highlight. Yellow marks triggers and energy; rubber red is only for the goal ball and the glove.
/* eslint-disable */
import { ctx, ink, T } from './draw';

import { reducedMotion } from './motion';

/* ---------- small helpers ---------- */
function O(w = 3) { ctx.strokeStyle = T.ink; ctx.lineWidth = ink(w); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
/** Fill the current path, then outline it in ink. */
function fo(fill: string, w = 3) { ctx.fillStyle = fill; ctx.fill(); O(w); ctx.stroke(); }
function rr(x: number, y: number, w: number, h: number, r: number) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function circ(x: number, y: number, r: number) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function hl(x: number, y: number, rx: number, ry: number, op = 0.75, rotA = -0.5) { ctx.fillStyle = `rgba(255,255,255,${op})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rotA, 0, Math.PI * 2); ctx.fill(); }
function line(pts: number[][], w = 3, color = T.ink) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); O(w); ctx.strokeStyle = color; ctx.stroke(); }
/** Yellow trigger plate on an iron base. Pressed: the plate sinks. */
function trig(x: number, y: number, w: number, pressed: boolean) {
  rr(x - w / 2 - 2, y + 2, w + 4, 6, 2); fo(T.iron, 2.5);
  rr(x - w / 2, y - (pressed ? -1 : 3), w, 6, 3); fo(pressed ? '#D9A21B' : T.yellow, 2.5);
}

/* ---------- balls ---------- */
export function toyBall(r: number, a: number, kind: string, color?: string) {
  if (kind === 'bowling' || kind === 'cannonball') {
    circ(0, 0, r); fo(T.iron);
    if (kind === 'bowling') { ctx.save(); ctx.rotate(a); ctx.fillStyle = '#1E2229'; for (const [x, y] of [[-5, -7], [4, -8], [0, -1]]) { circ(x, y, 2.8); ctx.fill(); } ctx.restore(); }
    hl(-r * 0.4, -r * 0.45, r * 0.26, r * 0.15, 0.5);
    return;
  }
  circ(0, 0, r); fo(color === 'blue' ? '#3E8EDE' : T.red);
  // a faint seam that turns with the ball, so rolling reads
  ctx.save(); ctx.rotate(a); ctx.strokeStyle = 'rgba(58,42,30,.28)'; ctx.lineWidth = ink(2); ctx.beginPath(); ctx.arc(0, 0, r * 0.6, -0.9, 0.9); ctx.stroke(); ctx.restore();
  hl(-r * 0.38, -r * 0.42, r * 0.32, r * 0.2);
}

/* ---------- parts ---------- */
/** Draw part p in the Toy Workshop style. The caller has translated to the part's position. */
export function toyPart(p: any, st: any, a: number, sx: number) {
  switch (p.type) {
    case 'ball': toyBall(15, a, 'ball', p.color); break;
    case 'bowling': toyBall(20, a, 'bowling'); break;

    case 'ramp': {
      const l = p.len || 160; ctx.rotate(a);
      rr(-l / 2, -6, l, 12, 5); fo(T.wood);
      ctx.strokeStyle = T.grain; ctx.lineWidth = ink(2); ctx.lineCap = 'round'; ctx.beginPath();
      for (let x = -l / 2 + 14; x < l / 2 - 20; x += 34) { ctx.moveTo(x, 0); ctx.lineTo(x + 18, 0); }
      ctx.stroke();
      break;
    }

    case 'wall': {
      if (p.hidden) break;
      ctx.rotate(a); const w = p.w, h = p.h;
      rr(-w / 2, -h / 2, w, h, 4); ctx.fillStyle = T.wall; ctx.fill();
      ctx.save(); rr(-w / 2, -h / 2, w, h, 4); ctx.clip(); ctx.strokeStyle = T.hatch; ctx.lineWidth = ink(2.5);
      ctx.beginPath(); for (let i = -h; i < w + h; i += 12) { ctx.moveTo(-w / 2 + i, h / 2); ctx.lineTo(-w / 2 + i + h, -h / 2); } ctx.stroke(); ctx.restore();
      rr(-w / 2, -h / 2, w, h, 4); O(); ctx.stroke();
      break;
    }

    case 'trampoline': ctx.rotate(a); toyTrampoline(st.anim || 0); break;

    case 'cannon': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const rc = st.anim ? st.anim / 14 * 8 : 0;
      rr(-26 - rc, -12, 86, 24, 9); fo(T.iron);
      rr(48 - rc, -14, 11, 28, 4); fo(T.yellow);
      circ(-6, 10, 13); fo(T.wood); circ(-6, 10, 4); ctx.fillStyle = T.ink; ctx.fill();
      trig(-8, -24, 32, st.cool > 0);
      break;
    }

    case 'glove': {
      ctx.rotate(a); ctx.scale(sx, 1);
      // springy punch: shoots out with a small overshoot (ease-out-back), then retracts
      const t = st.anim || 0, back = (k: number) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
      const ext = t > 12 ? (reducedMotion() ? (18 - t) / 6 : back((18 - t) / 6)) * 62 : t / 12 * 62;
      const len = 6 + ext, n = 7, pts: number[][] = [[21, 0]];
      for (let i = 1; i <= n; i++) pts.push([21 + len * i / n, (i % 2 ? -7 : 7) * (i === n ? 0 : 1)]);
      line(pts, 3);
      const gx = 27 + ext + 8;
      ctx.beginPath(); ctx.ellipse(gx + 2, -11, 7, 6, -0.4, 0, Math.PI * 2); fo(T.red);
      ctx.beginPath(); ctx.ellipse(gx + 6, 0, 15, 14, 0, 0, Math.PI * 2); fo(T.red);
      rr(gx - 11, -10, 8, 20, 3); fo(T.board);
      hl(gx + 9, -5, 5, 3);
      rr(-21, -17, 42, 34, 8); fo(T.metal);
      trig(-4, -25, 28, st.cool > 0);
      break;
    }

    case 'seesaw': {
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(24, 48); ctx.lineTo(-24, 48); ctx.closePath(); fo(T.wood);
      ctx.save(); ctx.rotate(st.plank != null ? st.plank : a);
      rr(-105, -15, 8, 12, 3); fo(T.woodL); rr(97, -15, 8, 12, 3); fo(T.woodL);
      rr(-105, -5, 210, 10, 4); fo(T.woodL);
      ctx.restore();
      circ(0, 0, 5); fo(T.steel, 2.5);
      break;
    }

    case 'fan': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const fanOn = st.run && st.on !== 0;
      if (fanOn) { // wind streaks
        ctx.strokeStyle = 'rgba(154,167,180,.7)'; ctx.lineWidth = ink(2.5); ctx.lineCap = 'round'; const o = (st.t || 0) * 6 % 40;
        ctx.setLineDash([14, 26]); ctx.lineDashOffset = -o;
        for (let y = -30; y <= 30; y += 15) { ctx.beginPath(); ctx.moveTo(26, y); ctx.lineTo(300, y * 1.2); ctx.stroke(); }
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }
      rr(-18, -22, 36, 44, 8); fo(T.metal);
      rr(-12, -15, 16, 5, 2); fo(T.steel, 2); rr(-12, -6, 16, 5, 2); fo(T.steel, 2);
      ctx.beginPath(); ctx.ellipse(16, 0, 7, 21, 0, 0, Math.PI * 2); fo(T.board);
      ctx.save(); ctx.translate(16, 0); ctx.scale(0.33, 1); ctx.rotate(fanOn ? (st.t || 0) * 0.5 : 0);
      for (let i = 0; i < 3; i++) { ctx.rotate(2.094); ctx.beginPath(); ctx.ellipse(0, -10, 5, 9, 0, 0, Math.PI * 2); ctx.fillStyle = T.teal; ctx.fill(); }
      ctx.restore();
      circ(16, 0, 2.5); ctx.fillStyle = T.ink; ctx.fill();
      break;
    }

    case 'balloon': {
      ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(5, 28, 0, 36); O(2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4, 22); ctx.lineTo(4, 22); ctx.lineTo(0, 17); ctx.closePath(); fo(T.teal, 2.5);
      ctx.beginPath(); ctx.ellipse(0, 0, 17, 20, 0, 0, Math.PI * 2); fo(T.teal);
      hl(-6, -8, 4, 7, 0.7, -0.4);
      break;
    }

    case 'conveyor': {
      const l = p.len || 160; ctx.rotate(a);
      rr(-l / 2, -8, l, 16, 8); ctx.fillStyle = T.iron; ctx.fill();
      // tread marks move with the belt
      ctx.save(); rr(-l / 2 + 2, -7, l - 4, 14, 7); ctx.clip();
      const cdir = st.linked ? (st.dir || 0) : sx, off = ((st.t || 0) * 3.2 * cdir) % 16;
      ctx.fillStyle = '#5A6170'; for (let x = -l / 2 - 16; x < l / 2 + 16; x += 16) ctx.fillRect(x + off, -7, 6, 3);
      ctx.restore();
      rr(-l / 2, -8, l, 16, 8); O(); ctx.stroke();
      for (const x of [-l / 2 + 8, l / 2 - 8]) { circ(x, 0, 4.5); fo(T.steel, 2); }
      ctx.save(); ctx.scale(p.powered ? 1 : sx, 1);
      ctx.beginPath(); ctx.moveTo(8, 1); ctx.lineTo(-4, -4); ctx.lineTo(-4, 6); ctx.closePath(); fo(T.yellow, 2);
      ctx.restore();
      break;
    }

    case 'domino': {
      ctx.rotate(a); rr(-5, -28, 10, 56, 2.5); fo(T.board);
      ctx.fillStyle = T.ink; ctx.fillRect(-4, -0.75, 8, 1.5);
      for (const y of [-18, -10, 10, 18]) { circ(0, y, 1.8); ctx.fill(); }
      break;
    }

    case 'scissors': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const t = st.anim || 0, open = t > 8 ? (16 - t) / 8 : t > 0 ? t / 8 : 1, ang = 0.35 * open;
      [[ang, '#BAC4CF'], [-ang, T.steel]].forEach(([r, c]) => { ctx.save(); ctx.translate(14, 0); ctx.rotate(r as number); ctx.beginPath(); ctx.moveTo(0, -3.5); ctx.lineTo(48, 0); ctx.lineTo(0, 3.5); ctx.closePath(); fo(c as string, 2.5); ctx.restore(); });
      circ(14, 0, 3.5); fo(T.iron, 2);
      rr(-15, -12, 30, 24, 7); fo(T.metal);
      rr(-9, -4, 14, 8, 3); fo(T.steel, 2);
      trig(-2, -20, 26, st.cool > 0);
      break;
    }

    case 'spikes': {
      ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-28, -1); for (let x = -28; x < 28; x += 8) { ctx.lineTo(x + 4, -8); ctx.lineTo(x + 8, -1); } ctx.closePath(); fo(T.steel, 2.5);
      rr(-30, -2, 60, 9, 2.5); fo(T.iron);
      break;
    }

    case 'outlet': {
      rr(-13, -16, 26, 32, 6); fo(T.board);
      ctx.fillStyle = T.ink; rr(-7, -9, 3.5, 8, 1.5); ctx.fill(); rr(3.5, -9, 3.5, 8, 1.5); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 7, 3, Math.PI, 0); ctx.closePath(); ctx.fill();
      // small bolt: this is where power comes from
      ctx.beginPath(); ctx.moveTo(10, -14); ctx.lineTo(6, -8); ctx.lineTo(9, -8); ctx.lineTo(6, -2); ctx.strokeStyle = T.yellow; ctx.lineWidth = ink(2.5); ctx.lineJoin = 'round'; ctx.stroke();
      break;
    }

    case 'switch': {
      const on = st.on != null ? !!st.on : !!p.on;
      ctx.save(); ctx.translate(-2, -9); ctx.rotate(on ? 0.6 : -0.6);
      line([[0, 0], [0, -15]], 5.5); line([[0, 0], [0, -15]], 2.5, T.steel);
      circ(0, -17, 5); fo(T.yellow, 2.5);
      ctx.restore();
      rr(-17, -11, 34, 22, 6); fo(T.board);
      // state lamp: filled yellow when on, hollow when off (not colour alone: the lever also flips)
      circ(10, 3, 3.5); if (on) fo(T.yellow, 2); else { O(2); ctx.stroke(); }
      circ(-2, -9, 2.5); fo(T.steel, 2);
      break;
    }

    case 'bulb': {
      if (st.lit) {
        const glow = reducedMotion() ? 0 : Math.sin((st.t || 0) * 0.12) * 0.05; // slow, gentle pulse
        ctx.fillStyle = `rgba(255,200,61,${0.16 + glow})`; circ(0, -8, 58); ctx.fill(); circ(0, -8, 36); ctx.fill();
        ctx.strokeStyle = T.yellow; ctx.lineWidth = ink(3); ctx.lineCap = 'round'; ctx.beginPath();
        for (const an of [-Math.PI / 2, -Math.PI / 2 - 0.8, -Math.PI / 2 + 0.8, Math.PI, 0]) { ctx.moveTo(Math.cos(an) * 17, -8 + Math.sin(an) * 17); ctx.lineTo(Math.cos(an) * 23, -8 + Math.sin(an) * 23); }
        ctx.stroke();
      }
      circ(0, -8, 12); fo(st.lit ? '#FFE58A' : T.board);
      line([[-4, 2], [-2, -10], [2, -6], [4, 2]], 2, st.lit ? T.grain : T.steel);
      rr(-7, 3, 14, 5, 1.5); fo(T.steel, 2); rr(-7, 8, 14, 5, 1.5); fo(T.steel, 2);
      rr(-10, 13, 20, 7, 2.5); fo(T.iron, 2.5);
      if (!st.lit) hl(-4, -12, 3, 4.5, 0.75, -0.4);
      break;
    }

    case 'magnifier': {
      ctx.rotate(a); ctx.scale(sx, 1);
      if (st.beam) {
        const L2 = st.beamLen || 340;
        ctx.fillStyle = 'rgba(255,200,61,.55)'; ctx.beginPath(); ctx.moveTo(6, -14); ctx.lineTo(L2, -3); ctx.lineTo(L2, 3); ctx.lineTo(6, 14); ctx.closePath(); ctx.fill();
        circ(L2, 0, 5 + (reducedMotion() ? 0 : Math.sin((st.t || 0) * 0.6) * 2)); fo('#FFF4C8', 2);
      }
      rr(-3, 20, 6, 20, 2); fo(T.wood, 2.5); rr(-12, 38, 24, 6, 2.5); fo(T.wood, 2.5);
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 22, 0, 0, Math.PI * 2); ctx.fillStyle = '#BFE3F0'; ctx.fill();
      ctx.strokeStyle = T.ink; ctx.lineWidth = ink(7); ctx.stroke(); ctx.strokeStyle = T.steel; ctx.lineWidth = ink(3); ctx.stroke();
      hl(-2, -9, 1.8, 6, 0.8, 0);
      break;
    }

    case 'gear': {
      ctx.rotate(st.spin || 0);
      ctx.beginPath(); for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2, r = i % 2 ? 20 : 26; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); fo(T.yellow);
      circ(0, 0, 8); fo(T.wood, 2.5);
      circ(0, 0, 2.8); ctx.fillStyle = T.ink; ctx.fill();
      break;
    }

    case 'mousewheel': {
      rr(-4, 0, 8, 30, 2); fo(T.wood, 2.5); rr(-22, 26, 44, 6, 2.5); fo(T.wood, 2.5);
      circ(0, 0, 28); ctx.fillStyle = 'rgba(251,245,234,.92)'; ctx.fill();
      ctx.save(); ctx.rotate(st.spin || 0);
      ctx.strokeStyle = '#D9C7A7'; ctx.lineWidth = ink(2); ctx.beginPath();
      for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; ctx.moveTo(Math.cos(an) * 27, Math.sin(an) * 27); ctx.lineTo(Math.cos(an) * 21, Math.sin(an) * 21); }
      ctx.stroke(); ctx.restore();
      const bob = st.running && !reducedMotion() ? Math.sin((st.t || 0) * 0.8) * 2 : 0;
      ctx.save(); ctx.translate(0, 14 + bob);
      // run cycle: legs swing in opposite pairs while the wheel turns; still when sitting
      const ph = st.running && !reducedMotion() ? (st.t || 0) * 0.8 : 0, sw = st.running ? 3.5 : 0;
      ctx.beginPath();
      for (const [x0, s0] of [[6, 1], [3, -1], [-4, -1], [-7, 1]]) { ctx.moveTo(x0, 3); ctx.lineTo(x0 + s0 * sw * Math.sin(ph), 8); }
      O(2); ctx.stroke();
      const tw = st.running && !reducedMotion() ? Math.sin(ph * 0.5) * 3 : 0;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-20, -6 + tw, -16, -12 + tw); O(2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2); fo(T.steel, 2.5);
      ctx.beginPath(); ctx.ellipse(10, -3, 6, 5, 0, 0, Math.PI * 2); fo(T.steel, 2.5);
      circ(8, -8, 3); fo(T.steel, 2);
      circ(13, -4, 1.3); ctx.fillStyle = T.ink; ctx.fill();
      ctx.restore();
      circ(0, 0, 29); ctx.strokeStyle = T.ink; ctx.lineWidth = ink(6.5); ctx.stroke(); ctx.strokeStyle = T.wood; ctx.lineWidth = ink(2.5); ctx.stroke();
      circ(0, 0, 3.5); fo(T.steel, 2);
      trig(0, -36, 28, !!st.running);
      break;
    }

    case 'windmill': {
      ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(9, 68); ctx.lineTo(-9, 68); ctx.closePath(); fo(T.wood);
      rr(-3.5, 52, 7, 16, 2); ctx.fillStyle = T.ink; ctx.fill();
      ctx.save(); ctx.translate(0, -6); ctx.rotate(st.spin || 0);
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); rr(4, -5, 33, 10, 2); fo(T.board, 2.5); }
      circ(0, 0, 5); fo(T.yellow, 2.5);
      ctx.restore();
      break;
    }

    case 'nail': {
      circ(0, 0, 7); fo(T.steel, 2.5);
      circ(0, 0, 2); ctx.fillStyle = T.ink; ctx.fill();
      break;
    }

    case 'basket': {
      const pulse = reducedMotion() ? 0.5 : 0.5 + 0.5 * Math.sin(performance.now() / 350);
      ctx.fillStyle = `rgba(232,180,111,${0.28 + 0.12 * pulse})`; ctx.fillRect(-40, -35, 80, 62);
      // woven net
      ctx.save(); ctx.beginPath(); ctx.rect(-40, -35, 80, 62); ctx.clip();
      ctx.strokeStyle = 'rgba(201,138,75,.45)'; ctx.lineWidth = ink(2); ctx.beginPath();
      for (let i = -62; i < 80; i += 12) { ctx.moveTo(-40 + i, 27); ctx.lineTo(-40 + i + 62, -35); ctx.moveTo(-40 + i, -35); ctx.lineTo(-40 + i + 62, 27); }
      ctx.stroke(); ctx.restore();
      rr(-48, -35, 8, 72, 3); fo(T.wood); rr(40, -35, 8, 72, 3); fo(T.wood); rr(-48, 27, 96, 10, 3); fo(T.wood);
      // goal flag
      line([[44, -35], [44, -64]], 3);
      ctx.beginPath(); ctx.moveTo(45, -64); ctx.lineTo(65, -57); ctx.lineTo(45, -50); ctx.closePath(); fo(T.yellow, 2.5);
      break;
    }
  }
}

/** Trampoline. Body is 90×16 centred, so the mat's top sits at y = -8.
 *  anim counts 12 → 0 after a bounce: the mat dips, then rebounds a little (visual only). */
export function toyTrampoline(anim: number) {
  const t = anim ? 1 - anim / 12 : 1;
  let d = t < 0.75 ? 7 * Math.sin(Math.PI * t / 0.75) : -2.5 * Math.sin(Math.PI * (t - 0.75) / 0.25);
  if (!anim) d = 0; else if (reducedMotion()) d *= 0.4;
  // legs and feet, spreading a little as the mat squashes
  const sp = Math.max(0, d) * 0.35;
  O(); ctx.beginPath();
  for (const s of [-1, 1]) { ctx.moveTo(s * 34, 2); ctx.lineTo(s * (42 + sp), 22); ctx.moveTo(s * (36 + sp), 22); ctx.lineTo(s * (49 + sp), 22); }
  ctx.stroke();
  // (no springs: at real scale a zigzag under the mat reads as spikes, which pop balloons)
  ctx.beginPath();
  ctx.moveTo(-40, -8); ctx.quadraticCurveTo(0, -8 + 2 * d, 40, -8); ctx.arc(40, -2, 6, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(0, 4 + 2 * d, -40, 4); ctx.arc(-40, -2, 6, Math.PI / 2, Math.PI * 1.5); ctx.closePath();
  fo(T.teal);
}

/* ---------- links ---------- */
export function toyRope(ax: number, ay: number, bx: number, by: number, L?: number) {
  const d = Math.hypot(bx - ax, by - ay), sag = L && L > d ? Math.sqrt(L * L - d * d) * 0.55 : 0;
  const mx = (ax + bx) / 2, my = (ay + by) / 2 + sag;
  const path = () => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); };
  ctx.lineCap = 'round';
  path(); ctx.strokeStyle = T.ink; ctx.lineWidth = ink(6); ctx.stroke();
  path(); ctx.strokeStyle = T.woodL; ctx.lineWidth = ink(3); ctx.stroke();
  path(); ctx.strokeStyle = T.grain; ctx.lineWidth = ink(3); ctx.setLineDash([3, 5]); ctx.stroke(); ctx.setLineDash([]);
}

export function toyLink(kind: string, a: any, b: any, r1: number, r2: number, moving?: number) {
  if (kind === 'belt') {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
    const runs = () => { ctx.beginPath(); ctx.moveTo(a.x + nx * r1, a.y + ny * r1); ctx.lineTo(b.x + nx * r2, b.y + ny * r2); ctx.moveTo(a.x - nx * r1, a.y - ny * r1); ctx.lineTo(b.x - nx * r2, b.y - ny * r2); };
    ctx.lineCap = 'round';
    runs(); ctx.strokeStyle = T.ink; ctx.lineWidth = ink(7); ctx.stroke();
    runs(); ctx.strokeStyle = T.iron; ctx.lineWidth = ink(3); ctx.stroke();
    if (moving) {
      ctx.strokeStyle = T.steel; ctx.lineWidth = ink(2); ctx.setLineDash([4, 8]);
      ctx.lineDashOffset = -moving; ctx.beginPath(); ctx.moveTo(a.x + nx * r1, a.y + ny * r1); ctx.lineTo(b.x + nx * r2, b.y + ny * r2); ctx.stroke();
      ctx.lineDashOffset = moving; ctx.beginPath(); ctx.moveTo(a.x - nx * r1, a.y - ny * r1); ctx.lineTo(b.x - nx * r2, b.y - ny * r2); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
    circ(a.x, a.y, Math.max(3, r1 - 3)); fo(T.wood, 2.5); circ(b.x, b.y, Math.max(3, r2 - 3)); fo(T.wood, 2.5);
    return;
  }
  // cable: dark rubber sleeve; the core glows yellow while power flows
  const d = Math.hypot(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + Math.min(60, d * 0.18);
  const path = () => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); };
  ctx.lineCap = 'round';
  path(); ctx.strokeStyle = T.ink; ctx.lineWidth = ink(6); ctx.stroke();
  path(); ctx.strokeStyle = T.iron; ctx.lineWidth = ink(2.5); ctx.stroke();
  if (moving) { // live: yellow pulses travel along the cable (shape and motion, not colour alone)
    path(); ctx.strokeStyle = T.yellow; ctx.lineWidth = ink(3); ctx.setLineDash([7, 7]); ctx.lineDashOffset = reducedMotion() ? 0 : -performance.now() / 25; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }
}
