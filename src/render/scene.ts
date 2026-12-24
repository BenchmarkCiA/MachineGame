// The scene as an ordered list of draw items. Both renderers use it:
//  - the canvas renderer draws every item every frame (exactly the old drawing order);
//  - the PixiJS renderer keeps one display object per item and redraws it only when its
//    signature changes (sig = null means "changes every frame", e.g. effects and overlays).
// Items draw through the shared 2D drawing code in draw.ts / toy.ts, in world units.
import { CABLE_MAX } from '../sim/constants';
import { isLink } from '../parts';
import { ui, art, T, beamPreview, bulbRanges, ctx, drawBall, drawBg, drawLink, drawPart, drawRope, outline } from './draw';
import type { BuildView, RunView, View } from './view';
import type { Trail } from '../sim/trail';
import type { HintZone } from '../levels/hints';

export interface Item { key: string; sig: string | null; draw: () => void }

const r2 = (n: number) => Math.round(n * 100) / 100;

export function sceneItems(view: View): Item[] {
  const out: Item[] = [];
  const build = view.mode === 'build';
  out.push({ key: 'bg', sig: 'bg' + build, draw: () => drawBg(build) });
  if (build) buildItems(view, out); else runItems(view, out);
  return out;
}

/** The basket's goal glow pulses with wall-clock time; refresh it at about 20 fps. */
const pulseBucket = () => Math.floor(performance.now() / 50);

function partSig(p: any, extra?: unknown) {
  return JSON.stringify(p) + (p.type === 'basket' ? '|' + pulseBucket() : '') + (extra === undefined ? '' : '|' + JSON.stringify(extra));
}

function buildItems(v: BuildView, out: Item[]) {
  const { parts, anchorPos } = v;
  const tp = id => (parts.find(q => q.id === id) || {}).type;
  if (art.toy && v.trail && v.trail.length) { const tr = v.trail; out.push({ key: 'trail', sig: 'trail' + v.trailId, draw: () => tr.forEach(drawTrail) }); }
  for (const p of parts) if (p.type === 'belt') {
    const a = anchorPos(p.a), b = anchorPos(p.b);
    if (a && b) out.push({ key: 'L:' + p.id, sig: JSON.stringify([a, b, tp(p.a), tp(p.b)]), draw: () => drawLink('belt', a, b, tp(p.a), tp(p.b)) });
  }
  for (const p of parts) if (!isLink(p.type)) out.push({ key: 'P:' + p.id, sig: partSig(p), draw: () => drawPart(p) });
  const gs = parts.filter(p => p.type === 'gear'), dots: number[][] = [];
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { const d = Math.hypot(gs[i].x - gs[j].x, gs[i].y - gs[j].y); if (d >= 46 && d <= 60) dots.push([(gs[i].x + gs[j].x) / 2, (gs[i].y + gs[j].y) / 2]); }
  if (dots.length) out.push({ key: 'mesh', sig: JSON.stringify(dots), draw: () => { for (const [x, y] of dots) { ctx.fillStyle = ui().mesh; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); } } });
  for (const p of parts) if (isLink(p.type) && p.type !== 'belt') {
    const a = anchorPos(p.a), b = anchorPos(p.b);
    if (a && b) out.push({ key: 'L:' + p.id, sig: JSON.stringify([p.type, a, b, tp(p.a), tp(p.b)]), draw: () => drawLink(p.type, a, b, tp(p.a), tp(p.b)) });
  }
  if (v.link) { const link = v.link; out.push({ key: 'linkui', sig: null, draw: () => drawLinkTool(link, anchorPos, tp) }); }
  const drag = v.drag;
  for (const p of parts) if (p.type === 'magnifier' && !(drag && drag.orig === p && !drag.isNew)) out.push({ key: 'beam:' + p.id, sig: null, draw: () => beamPreview(p, parts) });
  if ((v.sel && v.sel.type === 'magnifier') || (drag && drag.part.type === 'magnifier')) out.push({ key: 'ranges', sig: null, draw: () => bulbRanges(parts) });
  if (v.sel && !isLink(v.sel.type)) { const sel = v.sel; out.push({ key: 'sel', sig: null, draw: () => outline(sel, ui().sel) }); }
  if (drag) out.push({ key: 'drag', sig: null, draw: () => { if (drag.part.type === 'magnifier' && drag.part.x > 0) beamPreview(drag.part, parts.filter(q => q.id !== drag.orig.id)); drawPart(drag.part); outline(drag.part, drag.bad ? ui().bad : ui().sel, 3); if (art.toy && drag.bad) noSign(drag.part.x, drag.part.y); } });
  if (v.marked && v.marked.length) { const mk = v.marked; out.push({ key: 'marked', sig: null, draw: () => { for (const p of mk) { if (isLink(p.type)) { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) { ctx.save(); ctx.strokeStyle = ui().hint; ctx.lineWidth = 9; ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore(); } } else outline(p, ui().hint, 3.5); } } }); }
  if (v.zones && v.zones.length) { const zs = v.zones; out.push({ key: 'zones', sig: JSON.stringify(zs), draw: () => zs.forEach(drawZone) }); }
  if (v.hint) { const sol = v.hint; out.push({ key: 'hint', sig: null, draw: () => { ctx.globalAlpha = .55; for (const p of sol) { if (isLink(p.type)) { const a = sol.find(q => q.id === p.a) || anchorPos(p.a), b = sol.find(q => q.id === p.b) || anchorPos(p.b); if (a && b) drawLink(p.type, a, b); } else { drawPart(p); outline(p, ui().hint, 2); } } ctx.globalAlpha = 1; } }); }
}

function drawLinkTool(link: NonNullable<BuildView['link']>, anchorPos: BuildView['anchorPos'], tp: (id: string) => string) {
  const t = performance.now() / 300;
  for (const p of link.targets) {
    const rr = p.type === 'nail' ? 14 : p.type === 'ball' ? 22 : p.type === 'mousewheel' || p.type === 'conveyor' ? 38 : 30;
    ctx.strokeStyle = p.id === link.first ? ui().first : ui().pulse(0.45 + 0.35 * Math.sin(t)); ctx.lineWidth = art.toy && p.id === link.first ? 5 : 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 7); ctx.stroke();
    if (art.toy && p.id === link.focus) { ctx.strokeStyle = T.ink; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(p.x, p.y, rr + 7, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  }
  const m = link.mouse;
  if (link.first && m) { const a = anchorPos(link.first)!; ctx.globalAlpha = .6;
    if (link.kind === 'cable' && Math.hypot(a.x - m.x, a.y - m.y) > CABLE_MAX) { ctx.strokeStyle = ui().cableFar; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(m.x, m.y); ctx.stroke(); ctx.setLineDash([]); }
    else drawLink(link.kind, a, m, tp(link.first), null);
    if (link.kind === 'cable') { ctx.strokeStyle = ui().cableRange; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(a.x, a.y, CABLE_MAX, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    ctx.globalAlpha = 1; }
}

/** Parts whose look depends on sim time (animated while running). */
function timeDependent(p: any, st: any) {
  return (p.type === 'fan' && st.on !== 0) || p.type === 'conveyor' || (p.type === 'magnifier' && st.beam) || (p.type === 'mousewheel' && st.running) || (p.type === 'bulb' && st.lit);
}

function runItems(v: RunView, out: Item[]) {
  const sim = v.sim;
  for (const id in sim.byId) {
    const rec = sim.byId[id], p = rec.part, b = rec.main;
    if (p.type === 'ball' || p.type === 'bowling' || p.type === 'balloon' || p.type === 'domino') {
      if (sim.bodies().indexOf(b) < 0) continue;
      const st = { x: b.position.x, y: b.position.y, a: b.angle };
      out.push({ key: 'P:' + id, sig: partSig(p, [r2(st.x), r2(st.y), r2(st.a)]), draw: () => drawPart(p, st) });
    } else if (p.type === 'seesaw') {
      const st = { plank: b.angle };
      out.push({ key: 'P:' + id, sig: partSig(p, r2(st.plank * 100)), draw: () => drawPart(p, st) });
    } else {
      const st = { anim: rec.anim, cool: rec.cool, t: sim.t, run: true, on: rec.on, spin: rec.spin, lit: sim.elec && sim.elec.has(id), beam: rec.beam, beamLen: rec.beamLen, running: rec.running, dir: rec.dir, linked: rec.linked || p.powered };
      const { t, ...rest } = st;
      out.push({ key: 'P:' + id, sig: partSig(p, timeDependent(p, st) ? st : { ...rest, spin: rest.spin == null ? null : r2(rest.spin), cool: (rest.cool || 0) > 0 }), draw: () => drawPart(p, st) });
    }
  }
  for (const l of sim.links) if (l.kind === 'cable') {
    const A = sim.byId[l.a], B = sim.byId[l.b], live = sim.elec.has(l.a) && sim.elec.has(l.b);
    out.push({ key: 'C:' + l.a + ':' + l.b, sig: null, draw: () => drawLink('cable', A.part, B.part, null, null, 0, live ? 1 : 0) });
  }
  for (const l of sim.links) if (l.kind === 'belt') {
    const A = sim.byId[l.a], B = sim.byId[l.b];
    const pa = A.part.type === 'windmill' ? A.hub : A.part, pb = B.part.type === 'windmill' ? B.hub : B.part;
    const mv = sim.rotm.has(l.a) ? sim.t * 2 * sim.rotm.get(l.a) : 0;
    out.push({ key: 'B:' + l.a + ':' + l.b, sig: null, draw: () => drawLink('belt', pa, pb, A.part.type, B.part.type, 0, mv) });
  }
  sim.ropes.forEach((r, i) => { if (!r.cut) out.push({ key: 'R:' + i, sig: null, draw: () => drawRope(r.A.position.x, r.A.position.y, r.B.position.x, r.B.position.y, r.L) }); });
  sim.extra.forEach((b, i) => { if (sim.bodies().indexOf(b) >= 0) out.push({ key: 'X:' + i, sig: null, draw: () => { ctx.save(); ctx.translate(b.position.x, b.position.y); drawBall(11, b.angle, 'cannonball'); ctx.restore(); } }); });
  if (sim.fx.length) out.push({ key: 'simfx', sig: null, draw: () => {
    for (const f of sim.fx) if (f.k === 'pop' || f.k === 'snip') {
      const k = f.t / 40; ctx.strokeStyle = f.k === 'pop' ? ui().pop(1 - k) : ui().snip(1 - k); ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) { const an = i * 0.785, r0 = 8 + 30 * k, r1 = r0 + 8; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(an) * r0, f.y + Math.sin(an) * r0); ctx.lineTo(f.x + Math.cos(an) * r1, f.y + Math.sin(an) * r1); ctx.stroke(); }
    }
    for (const f of sim.fx) if (f.k === 'smoke') { const k = f.t / 40; ctx.fillStyle = ui().smoke(0.5 * (1 - k)); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(f.x + Math.sin(i * 2.1) * 14 * k, f.y - 20 * k + Math.cos(i * 1.7) * 10 * k, 8 + 18 * k, 0, 7); ctx.fill(); } }
  } });
}

/** "Can't go here": a no-entry sign, so a bad spot is not shown by colour alone. */
function noSign(x: number, y: number) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fillStyle = '#FFFDF8'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = T.red; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-7, 7); ctx.lineTo(7, -7); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.lineWidth = 1.5; ctx.strokeStyle = T.ink; ctx.stroke();
  ctx.restore();
}

/** The last attempt: a dot every few steps (further apart = faster) and a ring where the ball ended up. */
function drawTrail(t: Trail) {
  const color = { red: T.red, blue: '#3E8EDE', bowling: T.iron, cannonball: T.iron, balloon: T.teal }[t.kind], p = t.pts, n = p.length;
  ctx.save(); ctx.globalAlpha = 0.65; ctx.fillStyle = color;
  for (let i = 0; i < n; i += 2) { ctx.beginPath(); ctx.arc(p[i], p[i + 1], 3, 0, 7); ctx.fill(); }
  ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.arc(p[n - 2], p[n - 1], t.r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
}

/** Hint step 1 or 2: "something belongs around here". */
function drawZone(z: HintZone) {
  ctx.save(); ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7);
  ctx.globalAlpha = 0.14; ctx.fillStyle = ui().hint; ctx.fill();
  ctx.globalAlpha = 1; ctx.strokeStyle = ui().hint; ctx.lineWidth = 3.5; ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
}
