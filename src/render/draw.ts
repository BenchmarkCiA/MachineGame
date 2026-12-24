// Canvas renderer, ported unchanged from the prototype. Phase 2 replaces it with PixiJS.
// The simulation never imports this module.
/* eslint-disable */
import { M } from '../physics/matter';
import { LENS_RANGE, DEG, H, W, rot } from '../sim/constants';
import { isLink, makeBodies } from '../parts';
import { toyBall, toyLink, toyPart, toyRope } from './toy';

/** Optional run-time state for drawPart. */
export interface DrawState {
  x?: number; y?: number; a?: number; plank?: number; anim?: number; cool?: number; t?: number; run?: boolean;
  on?: boolean | number; spin?: number; lit?: boolean; beam?: boolean; beamLen?: number; running?: boolean; dir?: number; linked?: boolean;
}

export let ctx: CanvasRenderingContext2D;
export function setContext(c: CanvasRenderingContext2D) { ctx = c; }

/** Art style switch. 'toy' is the Toy Workshop look (docs/ART_DIRECTION.md), the default;
 *  ?art=classic shows the original prototype look. */
export const art = { toy: false };
/** Toy Workshop palette (docs/ART_DIRECTION.md). */
export const T = { ink: '#3A2A1E', wood: '#C98A4B', woodL: '#E3B07A', grain: '#A86B33', red: '#E5484D', yellow: '#FFC83D', teal: '#2BA59A', metal: '#4F7CAC', steel: '#9AA7B4', iron: '#3E4450', wall: '#D9C7A7', hatch: '#B9A27C', board: '#FBF5EA', dot: '#E3D3B8' };
/** A line width in world units that renders as w CSS pixels whatever the zoom (outlines stay 3 px).
 *  Below INK_FULL CSS px per unit (a phone-sized board) lines thin out with the board: at a constant
 *  3 px a 10 px ball would be nearly all outline. */
const INK_FULL = 0.65, INK_MIN = 0.4;
export function ink(w = 3) {
  const m = ctx.getTransform(), dpr = Math.min(window.devicePixelRatio || 1, 2), px = Math.hypot(m.a, m.b) || 1;
  return w * dpr / px * Math.max(INK_MIN, Math.min(1, px / dpr / INK_FULL));
}
function toyBg(build: boolean) {
  ctx.fillStyle = T.board; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = T.dot; ctx.globalAlpha = build ? 1 : 0.55;
  for (let x = 12.5; x < W; x += 25) for (let y = 12.5; y < 590; y += 25) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  // wooden floor strip; the physical floor's top is y = 590
  ctx.fillStyle = T.wood; ctx.fillRect(0, 590, W, 10);
  ctx.strokeStyle = T.ink; ctx.lineWidth = ink(); ctx.beginPath(); ctx.moveTo(0, 590); ctx.lineTo(W, 590); ctx.stroke();
}

export const C = { wood: '#e3a35a', woodD: '#9c6430', woodL: '#f6c98b', steel: '#8fa3bb', steelD: '#4b5d75', red: '#ef4b4b', redD: '#a52a2a', brass: '#e9b949', ink: '#0e1a2b', acc: '#ffd23f' };
export function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
export function shadow(on) { if (on) { ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; } else { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; } }
export function drawBall(r, a, kind, color?) {
  if (art.toy) return toyBall(r, a, kind, color);
  shadow(true);
  const g = ctx.createRadialGradient(-r * .35, -r * .4, r * .1, 0, 0, r);
  if (kind === 'bowling') { g.addColorStop(0, '#6b5b95'); g.addColorStop(1, '#231b3a'); }
  else if (kind === 'cannonball') { g.addColorStop(0, '#9aa3ad'); g.addColorStop(1, '#2b3038'); }
  else if (color === 'blue') { g.addColorStop(0, '#8fd0ff'); g.addColorStop(1, '#1f6fb5'); }
  else { g.addColorStop(0, '#ff9b8f'); g.addColorStop(1, '#c52d2d'); }
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); shadow(false);
  ctx.save(); ctx.rotate(a);
  if (kind === 'bowling') { ctx.fillStyle = '#120d20'; [[-5, -7], [4, -8], [0, -1]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2.8, 0, 7); ctx.fill(); }); }
  else if (kind === 'ball') { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r * .62, -0.9, 0.9); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-r * .35, -r * .45, r * .28, r * .16, -0.6, 0, 7); ctx.fill();
}
export function hatch(w, h) {
  ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(14,26,43,.18)'; ctx.lineWidth = 2;
  for (let i = -h; i < w + h; i += 12) { ctx.beginPath(); ctx.moveTo(-w / 2 + i, -h / 2); ctx.lineTo(-w / 2 + i - h, h / 2); ctx.stroke(); }
  ctx.restore();
}
export function trigger(x, y, w, pressed) {
  ctx.fillStyle = '#3b3b3b'; rrect(x - w / 2 - 2, y + 2, w + 4, 6, 2); ctx.fill();
  ctx.fillStyle = pressed ? '#c99a00' : C.acc; rrect(x - w / 2, y - (pressed ? -1 : 3), w, 6, 3); ctx.fill();
}

export function drawPart(p, st?: DrawState) {
  st = st || {};
  const a = st.a != null ? st.a : (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
  ctx.save(); ctx.translate(st.x != null ? st.x : p.x, st.y != null ? st.y : p.y);
  if (art.toy) { toyPart(p, st, a, sx); ctx.restore(); return; }
  switch (p.type) {
    case 'ball': drawBall(15, a, 'ball', p.color); break;
    case 'bowling': drawBall(20, a, 'bowling'); break;
    case 'ramp': {
      const l = p.len || 160; ctx.rotate(a); shadow(true);
      const g = ctx.createLinearGradient(0, -6, 0, 6); g.addColorStop(0, C.woodL); g.addColorStop(1, C.woodD);
      ctx.fillStyle = g; rrect(-l / 2, -6, l, 12, 5); ctx.fill(); shadow(false);
      ctx.strokeStyle = 'rgba(120,70,30,.35)'; ctx.lineWidth = 1;
      for (let x = -l / 2 + 14; x < l / 2 - 8; x += 26) { ctx.beginPath(); ctx.moveTo(x, -2); ctx.quadraticCurveTo(x + 8, 1, x + 16, -1); ctx.stroke(); }
      ctx.fillStyle = '#5b4632'; [-l / 2 + 8, l / 2 - 8].forEach(x => { ctx.beginPath(); ctx.arc(x, 0, 2.2, 0, 7); ctx.fill(); });
      break;
    }
    case 'wall': {
      if (p.hidden) break;
      ctx.rotate(a); shadow(true); ctx.fillStyle = '#9db0c7'; rrect(-p.w / 2, -p.h / 2, p.w, p.h, 3); ctx.fill(); shadow(false);
      rrect(-p.w / 2, -p.h / 2, p.w, p.h, 3); hatch(p.w, p.h);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, 2);
      break;
    }
    case 'trampoline': {
      ctx.rotate(a); const d = st.anim ? Math.sin(st.anim / 12 * Math.PI) * 7 : 0;
      ctx.strokeStyle = C.steelD; ctx.lineWidth = 4; ctx.lineCap = 'round';
      [-36, 36].forEach(x => { ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x * 1.15, 20); ctx.stroke(); });
      shadow(true); ctx.fillStyle = C.red; rrect(-45, -2, 90, 10, 4); ctx.fill(); shadow(false);
      ctx.fillStyle = '#fff'; for (let x = -38; x < 40; x += 16) ctx.fillRect(x, -2, 7, 10);
      ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-42, -6); ctx.quadraticCurveTo(0, -6 + d * 2, 42, -6); ctx.stroke();
      break;
    }
    case 'cannon': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const rc = st.anim ? st.anim / 14 * 8 : 0;
      shadow(true);
      const g = ctx.createLinearGradient(0, -12, 0, 12); g.addColorStop(0, '#6c7a8c'); g.addColorStop(.5, '#3a4452'); g.addColorStop(1, '#1f252e');
      ctx.fillStyle = g; rrect(-26 - rc, -12, 86, 24, 10); ctx.fill(); shadow(false);
      ctx.fillStyle = C.brass; ctx.fillRect(50 - rc, -13, 6, 26); ctx.fillRect(4 - rc, -13, 5, 26);
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(60 - rc, 0, 3, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a4b25'; ctx.beginPath(); ctx.arc(-6, 10, 13, 0, 7); ctx.fill();
      ctx.strokeStyle = C.brass; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-6, 10, 9, 0, 7); ctx.stroke();
      trigger(-8, -24, 32, st.cool! > 0);
      break;
    }
    case 'glove': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const t = st.anim || 0, ext = t > 12 ? (18 - t) / 6 * 62 : t / 12 * 62;
      ctx.strokeStyle = '#c7d2df'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(21, 0);
      const len = 6 + ext, n = 7; for (let i = 1; i <= n; i++) ctx.lineTo(21 + len * i / n, (i % 2 ? -7 : 7) * (i === n ? 0 : 1)); ctx.stroke();
      const gx = 27 + ext + 8; shadow(true);
      ctx.fillStyle = C.red; ctx.beginPath(); ctx.ellipse(gx + 6, 0, 15, 14, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(gx + 2, -11, 7, 6, -0.4, 0, 7); ctx.fill(); shadow(false);
      ctx.fillStyle = '#fff'; ctx.fillRect(gx - 9, -9, 5, 18);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(gx + 8, -5, 6, 3, -0.3, 0, 7); ctx.fill();
      shadow(true); const g = ctx.createLinearGradient(0, -17, 0, 17); g.addColorStop(0, '#5f7896'); g.addColorStop(1, '#2d3d52');
      ctx.fillStyle = g; rrect(-21, -17, 42, 34, 6); ctx.fill(); shadow(false);
      ctx.fillStyle = '#c7d2df'; [[-15, -11], [15, -11], [-15, 11], [15, 11]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); });
      trigger(-4, -25, 28, st.cool! > 0);
      break;
    }
    case 'seesaw': {
      shadow(true); ctx.fillStyle = C.steel; ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(24, 48); ctx.lineTo(-24, 48); ctx.closePath(); ctx.fill(); shadow(false);
      ctx.fillStyle = C.steelD; ctx.fillRect(-28, 44, 56, 6);
      ctx.save(); ctx.rotate(st.plank != null ? st.plank : a); shadow(true);
      const g = ctx.createLinearGradient(0, -5, 0, 5); g.addColorStop(0, C.woodL); g.addColorStop(1, C.woodD);
      ctx.fillStyle = g; rrect(-105, -5, 210, 10, 4); ctx.fill();
      ctx.fillStyle = C.woodD; ctx.fillRect(-105, -15, 8, 12); ctx.fillRect(97, -15, 8, 12); shadow(false);
      ctx.restore();
      ctx.fillStyle = C.brass; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill();
      break;
    }
    case 'fan': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const fanOn = st.run && st.on !== 0;
      if (fanOn) { ctx.strokeStyle = 'rgba(200,230,255,.18)'; ctx.lineWidth = 2; const o = (st.t || 0) * 6 % 40;
        for (let y = -30; y <= 30; y += 15) { ctx.setLineDash([14, 26]); ctx.lineDashOffset = -o; ctx.beginPath(); ctx.moveTo(26, y); ctx.lineTo(300, y * 1.2); ctx.stroke(); } ctx.setLineDash([]); }
      shadow(true); ctx.fillStyle = C.steelD; rrect(-18, -22, 36, 44, 8); ctx.fill(); shadow(false);
      ctx.fillStyle = '#26364a'; ctx.beginPath(); ctx.ellipse(16, 0, 7, 21, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(16, 0); ctx.scale(0.33, 1); ctx.rotate(fanOn ? (st.t || 0) * 0.5 : 0);
      ctx.fillStyle = '#cfe3f7'; for (let i = 0; i < 3; i++) { ctx.rotate(2.094); ctx.beginPath(); ctx.ellipse(0, -10, 5, 10, 0, 0, 7); ctx.fill(); }
      ctx.restore();
      ctx.strokeStyle = '#8fa3bb'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(16, 0, 7, 21, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = '#a9bbd0'; ctx.fillRect(-14, -16, 18, 4); ctx.fillRect(-14, -8, 18, 4);
      break;
    }
    case 'balloon': {
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(5, 28, 0, 36); ctx.stroke();
      shadow(true); const g = ctx.createRadialGradient(-6, -8, 2, 0, 0, 22); g.addColorStop(0, '#ffb3d1'); g.addColorStop(1, '#e83e8c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 17, 20, 0, 0, 7); ctx.fill(); shadow(false);
      ctx.fillStyle = '#c42f74'; ctx.beginPath(); ctx.moveTo(-4, 22); ctx.lineTo(4, 22); ctx.lineTo(0, 17); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-6, -8, 4, 7, -0.4, 0, 7); ctx.fill();
      break;
    }
    case 'conveyor': {
      const l = p.len || 160; ctx.rotate(a); shadow(true);
      ctx.fillStyle = '#2a2f37'; rrect(-l / 2, -8, l, 16, 8); ctx.fill(); shadow(false);
      ctx.save(); rrect(-l / 2 + 2, -6, l - 4, 12, 6); ctx.clip();
      ctx.fillStyle = '#444c58'; const cdir = st.linked ? (st.dir || 0) : sx; const off = ((st.t || 0) * 3.2 * cdir) % 16;
      for (let x = -l / 2 - 16; x < l / 2 + 16; x += 16) ctx.fillRect(x + off, -6, 6, 3);
      ctx.restore();
      ctx.fillStyle = C.steel; [-l / 2 + 8, l / 2 - 8].forEach(x => { ctx.beginPath(); ctx.arc(x, 0, 5, 0, 7); ctx.fill(); });
      ctx.fillStyle = C.acc; ctx.save(); ctx.scale(p.powered ? 1 : sx, 1); ctx.beginPath(); ctx.moveTo(6, 3); ctx.lineTo(-4, -1); ctx.lineTo(-4, 7); ctx.closePath(); ctx.restore(); ctx.fill();
      break;
    }
    case 'domino': {
      ctx.rotate(a); shadow(true); ctx.fillStyle = '#f4efe2'; rrect(-5, -28, 10, 56, 2); ctx.fill(); shadow(false);
      ctx.fillStyle = '#1b1b1b'; ctx.fillRect(-4, -0.5, 8, 1);
      [[0, -18], [0, -10], [0, 10], [0, 18]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill(); });
      break;
    }
    case 'scissors': {
      ctx.rotate(a); ctx.scale(sx, 1);
      const t = st.anim || 0, open = t > 8 ? (16 - t) / 8 : t > 0 ? t / 8 : 1, ang = 0.35 * open;
      ctx.fillStyle = '#d7e0ea'; ctx.strokeStyle = '#6b7a8c'; ctx.lineWidth = 1.5;
      [ang, -ang].forEach(r => { ctx.save(); ctx.translate(14, 0); ctx.rotate(r); ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(48, 0); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); });
      ctx.fillStyle = C.brass; ctx.beginPath(); ctx.arc(14, 0, 3, 0, 7); ctx.fill();
      shadow(true); ctx.fillStyle = '#e25d3c'; rrect(-15, -12, 30, 24, 6); ctx.fill(); shadow(false);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-11, -8, 22, 3);
      trigger(-2, -20, 26, st.cool! > 0);
      break;
    }
    case 'spikes': {
      ctx.rotate(a); shadow(true); ctx.fillStyle = C.steelD; rrect(-30, -2, 60, 9, 2); ctx.fill(); shadow(false);
      ctx.fillStyle = '#d7e0ea';
      for (let x = -28; x < 28; x += 8) { ctx.beginPath(); ctx.moveTo(x, -1); ctx.lineTo(x + 4, -8); ctx.lineTo(x + 8, -1); ctx.fill(); }
      break;
    }
    case 'outlet': {
      shadow(true); ctx.fillStyle = '#f1ede4'; rrect(-13, -16, 26, 32, 4); ctx.fill(); shadow(false);
      ctx.fillStyle = '#3b3b3b'; ctx.fillRect(-6, -8, 3, 8); ctx.fillRect(3, -8, 3, 8); ctx.beginPath(); ctx.arc(0, 7, 3, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e8743b'; ctx.beginPath(); ctx.arc(9, -12, 2, 0, 7); ctx.fill();
      break;
    }
    case 'switch': {
      const on = st.on != null ? st.on : !!p.on;
      shadow(true); ctx.fillStyle = '#4b5d75'; rrect(-17, -11, 34, 22, 5); ctx.fill(); shadow(false);
      ctx.fillStyle = on ? '#4ade80' : '#ef4b4b'; ctx.beginPath(); ctx.arc(10, 3, 3.5, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(-2, -9); ctx.rotate(on ? 0.6 : -0.6);
      ctx.fillStyle = '#c7d2df'; ctx.fillRect(-2, -16, 4, 16); ctx.fillStyle = C.acc; ctx.beginPath(); ctx.arc(0, -17, 5, 0, 7); ctx.fill(); ctx.restore();
      break;
    }
    case 'bulb': {
      if (st.lit) { const g = ctx.createRadialGradient(0, -6, 4, 0, -6, 70); g.addColorStop(0, 'rgba(255,240,160,.75)'); g.addColorStop(1, 'rgba(255,240,160,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -6, 70, 0, 7); ctx.fill(); }
      shadow(true); ctx.fillStyle = st.lit ? '#fff6c2' : 'rgba(220,235,250,.75)'; ctx.beginPath(); ctx.arc(0, -8, 12, 0, 7); ctx.fill(); shadow(false);
      ctx.strokeStyle = st.lit ? '#ff9f1c' : '#8a8a8a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-2, -10); ctx.lineTo(2, -6); ctx.lineTo(4, 2); ctx.stroke();
      ctx.fillStyle = '#9aa3ad'; ctx.fillRect(-7, 3, 14, 10); ctx.fillStyle = '#6b7380'; ctx.fillRect(-7, 6, 14, 2); ctx.fillRect(-7, 10, 14, 2);
      ctx.fillStyle = '#3b3b3b'; rrect(-10, 13, 20, 7, 2); ctx.fill();
      break;
    }
    case 'magnifier': {
      ctx.rotate(a); ctx.scale(sx, 1);
      if (st.beam) { const L2 = st.beamLen || 340; const g = ctx.createLinearGradient(10, 0, L2, 0); g.addColorStop(0, 'rgba(255,200,80,.9)'); g.addColorStop(1, 'rgba(255,120,40,.5)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(6, -14); ctx.lineTo(L2, -3); ctx.lineTo(L2, 3); ctx.lineTo(6, 14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,220,.9)'; ctx.beginPath(); ctx.arc(L2, 0, 5 + Math.sin((st.t || 0) * 0.6) * 2, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#7a4b25'; ctx.fillRect(-3, 22, 6, 18); ctx.fillStyle = '#5b3a1e'; rrect(-12, 38, 24, 5, 2); ctx.fill();
      shadow(true); ctx.fillStyle = 'rgba(190,230,255,.55)'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 22, 0, 0, 7); ctx.fill(); shadow(false);
      ctx.strokeStyle = C.brass; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 7, 22, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(-2, -9, 1.5, 6, 0, 0, 7); ctx.fill();
      break;
    }
    case 'gear': {
      ctx.rotate(st.spin || 0); shadow(true); ctx.fillStyle = '#b8c4d2'; ctx.beginPath();
      for (let i = 0; i < 24; i++) { const an = i / 24 * Math.PI * 2, r = i % 2 ? 20 : 26; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); shadow(false);
      ctx.fillStyle = '#7d8a9b'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#b8c4d2'; for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-2, 4, 4, 10); }
      ctx.fillStyle = '#2b3038'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill();
      break;
    }
    case 'mousewheel': {
      ctx.fillStyle = '#5b3a1e'; ctx.fillRect(-4, 0, 8, 30); ctx.fillRect(-22, 26, 44, 5);
      ctx.save(); ctx.rotate(st.spin || 0);
      ctx.strokeStyle = '#c7d2df'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 28, 0, 7); ctx.stroke();
      ctx.lineWidth = 1.5; for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(an) * 28, Math.sin(an) * 28); ctx.lineTo(Math.cos(an) * 22, Math.sin(an) * 22); ctx.stroke(); }
      ctx.restore();
      const bob = st.running ? Math.sin((st.t || 0) * 0.8) * 2 : 0;
      ctx.save(); ctx.translate(0, 14 + bob);
      ctx.fillStyle = '#b9b0a6'; ctx.beginPath(); ctx.ellipse(0, 0, 11, 7, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(10, -3, 6, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f2a7b5'; ctx.beginPath(); ctx.arc(8, -8, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(13, -4, 1.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#b9b0a6'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-20, -6, -16, -12); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#8fa3bb'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 7); ctx.stroke();
      trigger(0, -36, 28, st.running);
      break;
    }
    case 'windmill': {
      shadow(true); ctx.fillStyle = '#c98b3c'; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -4); ctx.lineTo(9, 68); ctx.lineTo(-9, 68); ctx.closePath(); ctx.fill(); shadow(false);
      ctx.strokeStyle = '#8a5a22'; ctx.lineWidth = 1.5; for (let y = 8; y < 68; y += 12) { ctx.beginPath(); ctx.moveTo(-7, y); ctx.lineTo(7, y + 8); ctx.stroke(); }
      ctx.save(); ctx.translate(0, -6); ctx.rotate(st.spin || 0);
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = '#f4efe2'; ctx.fillRect(3, -5, 34, 10); ctx.strokeStyle = '#c9c0ae'; ctx.lineWidth = 1; ctx.strokeRect(3, -5, 34, 10); }
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill(); ctx.restore();
      break;
    }
    case 'nail': {
      shadow(true); ctx.fillStyle = C.brass; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); shadow(false);
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(-2, -2, 2.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#a07b1c'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.stroke();
      break;
    }
    case 'basket': {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 350);
      ctx.fillStyle = `rgba(255,210,63,${0.08 + 0.1 * pulse})`; ctx.fillRect(-40, -35, 80, 62);
      shadow(true); ctx.fillStyle = '#c98b3c';
      ctx.fillRect(-48, -35, 8, 70); ctx.fillRect(40, -35, 8, 70); ctx.fillRect(-48, 27, 96, 10); shadow(false);
      ctx.strokeStyle = '#8a5a22'; ctx.lineWidth = 2;
      for (let y = -30; y < 35; y += 8) { ctx.beginPath(); ctx.moveTo(-48, y); ctx.lineTo(-40, y + 4); ctx.moveTo(40, y); ctx.lineTo(48, y + 4); ctx.stroke(); }
      for (let x = -44; x < 48; x += 10) { ctx.beginPath(); ctx.moveTo(x, 28); ctx.lineTo(x + 5, 36); ctx.stroke(); }
      ctx.fillStyle = C.acc; ctx.beginPath(); ctx.moveTo(44, -35); ctx.lineTo(44, -62); ctx.lineTo(64, -55); ctx.lineTo(44, -48); ctx.fill();
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(44, -35); ctx.lineTo(44, -64); ctx.stroke();
      break;
    }
  }
  ctx.restore();
}
export function drawRope(ax, ay, bx, by, L?) {
  if (art.toy) return toyRope(ax, ay, bx, by, L);
  const d = Math.hypot(bx - ax, by - ay), sag = L && L > d ? Math.sqrt(L * L - d * d) * 0.55 : 0;
  const mx = (ax + bx) / 2, my = (ay + by) / 2 + sag;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7a5a33'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
  ctx.strokeStyle = '#d8b07a'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke(); ctx.setLineDash([]);
}
export const PR: Record<string, number> = { gear: 11, mousewheel: 12, windmill: 9, conveyor: 7, fan: 8 };
export function drawLink(kind, a, b, pa?, pb?, L?, moving?) {
  if (kind === 'rope') return drawRope(a.x, a.y, b.x, b.y, L);
  if (art.toy) return toyLink(kind, a, b, PR[pa] || 8, PR[pb] || 8, moving);
  if (kind === 'belt') {
    const r1 = PR[pa] || 8, r2 = PR[pb] || 8, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
    ctx.strokeStyle = '#1c1c1c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x + nx * r1, a.y + ny * r1); ctx.lineTo(b.x + nx * r2, b.y + ny * r2); ctx.moveTo(a.x - nx * r1, a.y - ny * r1); ctx.lineTo(b.x - nx * r2, b.y - ny * r2); ctx.stroke();
    if (moving) { ctx.strokeStyle = '#7a7a7a'; ctx.lineWidth = 2; ctx.setLineDash([4, 8]); ctx.lineDashOffset = -moving; ctx.beginPath(); ctx.moveTo(a.x + nx * r1, a.y + ny * r1); ctx.lineTo(b.x + nx * r2, b.y + ny * r2); ctx.stroke(); ctx.lineDashOffset = moving; ctx.beginPath(); ctx.moveTo(a.x - nx * r1, a.y - ny * r1); ctx.lineTo(b.x - nx * r2, b.y - ny * r2); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
    ctx.fillStyle = '#c7d2df'; ctx.beginPath(); ctx.arc(a.x, a.y, Math.max(3, r1 - 3), 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(3, r2 - 3), 0, 7); ctx.fill();
    return;
  }
  const d = Math.hypot(b.x - a.x, b.y - a.y), mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + Math.min(60, d * 0.18);
  ctx.lineCap = 'round'; ctx.strokeStyle = '#2b1b10'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
  ctx.strokeStyle = moving ? '#ffd166' : '#e8743b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
}
export function beamPreview(p, parts) {
  const a = (p.a || 0) * DEG, d = rot(p.flip ? -1 : 1, 0, a);
  let bodies: any[] = [];
  for (const q of parts) if (q.id !== p.id && !isLink(q.type)) bodies = bodies.concat(makeBodies(q).bodies.filter(b => b.isStatic && !b.isSensor));
  let len = 340;
  for (let l = 14; l <= 340; l += 6) if (M.Query.point(bodies, { x: p.x + d.x * l, y: p.y + d.y * l }).length) { len = l; break; }
  const near = parts.some(q => q.type === 'bulb' && Math.hypot(q.x - p.x, q.y - p.y) <= LENS_RANGE);
  // Toy look: a beam that will fire is solid, one that won't is dashed (not colour alone).
  ctx.strokeStyle = near ? ui().beamOn : ui().beamOff; ctx.lineWidth = 2; ctx.setLineDash(art.toy && near ? [] : [7, 6]);
  ctx.beginPath(); ctx.moveTo(p.x + d.x * 12, p.y + d.y * 12); ctx.lineTo(p.x + d.x * len, p.y + d.y * len); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(p.x + d.x * len, p.y + d.y * len, 4, 0, 7); ctx.fill();
}
export function bulbRanges(parts) {
  ctx.strokeStyle = ui().ranges; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
  for (const q of parts) if (q.type === 'bulb') { ctx.beginPath(); ctx.arc(q.x, q.y, LENS_RANGE, 0, 7); ctx.stroke(); }
  ctx.setLineDash([]);
}
export function outline(p, color, width?) {
  const mb = makeBodies(p);
  ctx.strokeStyle = color; ctx.lineWidth = width || 2.5; ctx.setLineDash([6, 4]);
  for (const b of mb.bodies) for (const pt of (b.parts.length > 1 ? b.parts.slice(1) : [b])) {
    ctx.beginPath(); pt.vertices.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)); ctx.closePath(); ctx.stroke();
  }
  ctx.setLineDash([]);
}

export function drawBg(build) {
  if (art.toy) return toyBg(build);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1d3b5f'); g.addColorStop(1, '#14304f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = build ? 'rgba(160,200,255,.10)' : 'rgba(160,200,255,.05)'; ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 20) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 20) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); ctx.stroke(); }
  ctx.strokeStyle = build ? 'rgba(160,200,255,.18)' : 'rgba(160,200,255,.08)';
  for (let x = 0; x <= W; x += 100) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 100) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); ctx.stroke(); }
  const fg = ctx.createLinearGradient(0, 590, 0, 600); fg.addColorStop(0, '#6b4a2e'); fg.addColorStop(1, '#3a2716');
  ctx.fillStyle = fg; ctx.fillRect(0, 590, W, 10);
}

export function iconCanvas(t) {
  const c = document.createElement('canvas'); c.width = 184; c.height = 124; const x = c.getContext('2d');
  drawWith(x, () => {
    ctx.scale(1.8, 1.8); ctx.translate(51, 36);
    const sample = { ball: { x: 0, y: 0 }, bowling: { x: 0, y: 0 }, ramp: { x: 0, y: 0, len: 150, a: -15 }, trampoline: { x: 0, y: -4 }, cannon: { x: -10, y: 4, a: -25 }, glove: { x: -28, y: 4 }, seesaw: { x: 0, y: -12, a: 12 }, nail: { x: 0, y: 0 }, fan: { x: -14, y: 0 }, balloon: { x: 0, y: -6 }, conveyor: { x: 0, y: 0, len: 150 }, domino: { x: 0, y: 0, a: 15 }, scissors: { x: -18, y: 4 }, spikes: { x: 0, y: 4 }, outlet: { x: 0, y: 0 }, switch: { x: 0, y: 8 }, bulb: { x: 0, y: 0 }, magnifier: { x: 0, y: -6 }, gear: { x: 0, y: 0 }, mousewheel: { x: 0, y: 0 }, windmill: { x: 0, y: -14 } }[t];
    if (t === 'seesaw') ctx.scale(.42, .42); else if (t === 'ramp' || t === 'conveyor') ctx.scale(.55, .55); else if (t === 'fan') ctx.scale(.6, .6); else if (t === 'domino' || t === 'balloon') ctx.scale(.85, .85); else if (t === 'windmill' || t === 'mousewheel' || t === 'magnifier') ctx.scale(.6, .6); else if (t === 'gear') ctx.scale(.9, .9); else if (t === 'cannon') ctx.scale(.62, .62); else if (t === 'glove') ctx.scale(.7, .7); else if (t === 'trampoline') ctx.scale(.85, .85);
    if (t === 'belt' || t === 'cable') { drawLink(t, { x: -34, y: -12 }, { x: 34, y: 12 }, null, null, 0, 0); }
    else if (t === 'rope') { drawRope(-34, -14, 34, 12, 96); ctx.fillStyle = C.brass; ctx.beginPath(); ctx.arc(-34, -14, 5, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(34, 12, 5, 0, 7); ctx.fill(); }
    else drawPart(Object.assign({ type: t }, sample));
  });
  return c;
}
let ctxStack: CanvasRenderingContext2D[] = [];
export function drawWith(nc, fn) { ctxStack.push(ctx); ctx = nc; try { fn(); } finally { ctx = ctxStack.pop()!; } }

/** Overlay and effect colours. The classic set is the prototype's exactly. */
const CLASSIC_UI = {
  sel: C.acc, bad: '#ff5a5a', hint: '#7fffd4', first: C.acc, mesh: C.acc, cableFar: '#ff5a5a', cableRange: 'rgba(232,116,59,.35)',
  pulse: (k: number) => `rgba(255,210,63,${k})`, beamOn: 'rgba(255,200,80,.85)', beamOff: 'rgba(200,210,225,.45)', ranges: 'rgba(255,220,120,.45)',
  pop: (k: number) => `rgba(255,140,190,${k})`, snip: (k: number) => `rgba(255,230,120,${k})`, smoke: (k: number) => `rgba(230,230,230,${k})`,
};
const TOY_UI: typeof CLASSIC_UI = {
  sel: T.red, bad: T.red, hint: '#187A70', first: '#D9A21B', mesh: T.yellow, cableFar: T.red, cableRange: 'rgba(58,42,30,.3)',
  pulse: (k: number) => `rgba(217,162,27,${k})`, beamOn: '#D9A21B', beamOff: 'rgba(107,84,68,.5)', ranges: 'rgba(217,162,27,.6)',
  pop: (k: number) => `rgba(43,165,154,${k})`, snip: (k: number) => `rgba(217,162,27,${k})`, smoke: (k: number) => `rgba(154,167,180,${k})`,
};
export function ui() { return art.toy ? TOY_UI : CLASSIC_UI; }
