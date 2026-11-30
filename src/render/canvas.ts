// The canvas renderer from the prototype, behind the Renderer interface.
import { CABLE_MAX, W } from '../sim/constants';
import { isLink } from '../parts';
import { ui, art, T, beamPreview, bulbRanges, ctx, drawBall, drawBg, drawLink, drawPart, drawRope, iconCanvas, outline, setContext } from './draw';
import { createJuice } from './fx';
import type { BuildView, Renderer, RunView, View } from './view';

export function createCanvasRenderer(cv: HTMLCanvasElement): Renderer {
  setContext(cv.getContext('2d')!);
  const juice = createJuice(); // Toy Workshop only: the classic look stays exactly as it was
  return {
    frame(view: View) {
      const s = cv.width / W; ctx.setTransform(s, 0, 0, s, 0, 0);
      const fx = art.toy && view.mode === 'run';
      if (!fx) juice.clear();
      const shake = fx ? juice.update(view.sim) : { x: 0, y: 0 };
      if (shake.x || shake.y) { ctx.fillStyle = T.board; ctx.fillRect(-20, -20, W + 40, 640); ctx.translate(shake.x, shake.y); }
      drawBg(view.mode === 'build');
      if (view.mode === 'build') drawBuild(view); else drawRun(view);
      if (fx) juice.draw();
    },
    icon: iconCanvas,
  };
}

function drawBuild(v: BuildView) {
  const { parts, anchorPos } = v;
  const tp = id => (parts.find(q => q.id === id) || {}).type;
  for (const p of parts) if (p.type === 'belt') { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) drawLink('belt', a, b, tp(p.a), tp(p.b)); }
  for (const p of parts) if (!isLink(p.type)) drawPart(p);
  const gs = parts.filter(p => p.type === 'gear');
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { const d = Math.hypot(gs[i].x - gs[j].x, gs[i].y - gs[j].y); if (d >= 46 && d <= 60) { ctx.fillStyle = ui().mesh; ctx.beginPath(); ctx.arc((gs[i].x + gs[j].x) / 2, (gs[i].y + gs[j].y) / 2, 4, 0, 7); ctx.fill(); } }
  for (const p of parts) if (isLink(p.type) && p.type !== 'belt') { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) drawLink(p.type, a, b, tp(p.a), tp(p.b)); }
  if (v.link) {
    const t = performance.now() / 300;
    for (const p of v.link.targets) {
      const rr = p.type === 'nail' ? 14 : p.type === 'ball' ? 22 : p.type === 'mousewheel' || p.type === 'conveyor' ? 38 : 30;
      ctx.strokeStyle = p.id === v.link.first ? ui().first : ui().pulse(0.45 + 0.35 * Math.sin(t)); ctx.lineWidth = art.toy && p.id === v.link.first ? 5 : 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 7); ctx.stroke();
      if (art.toy && p.id === v.link.focus) { ctx.strokeStyle = T.ink; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(p.x, p.y, rr + 7, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    }
    const m = v.link.mouse;
    if (v.link.first && m) { const a = anchorPos(v.link.first)!; ctx.globalAlpha = .6;
      if (v.link.kind === 'cable' && Math.hypot(a.x - m.x, a.y - m.y) > CABLE_MAX) { ctx.strokeStyle = ui().cableFar; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(m.x, m.y); ctx.stroke(); ctx.setLineDash([]); }
      else drawLink(v.link.kind, a, m, tp(v.link.first), null);
      if (v.link.kind === 'cable') { ctx.strokeStyle = ui().cableRange; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(a.x, a.y, CABLE_MAX, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      ctx.globalAlpha = 1; }
  }
  const drag = v.drag;
  for (const p of parts) if (p.type === 'magnifier' && !(drag && drag.orig === p && !drag.isNew)) beamPreview(p, parts);
  if ((v.sel && v.sel.type === 'magnifier') || (drag && drag.part.type === 'magnifier')) bulbRanges(parts);
  if (v.sel && !isLink(v.sel.type)) outline(v.sel, ui().sel);
  if (drag) { if (drag.part.type === 'magnifier' && drag.part.x > 0) beamPreview(drag.part, parts.filter(q => q.id !== drag.orig.id)); drawPart(drag.part); outline(drag.part, drag.bad ? ui().bad : ui().sel, 3); if (art.toy && drag.bad) noSign(drag.part.x, drag.part.y); }
  if (v.hint) { const sol = v.hint; ctx.globalAlpha = .55; for (const p of sol) { if (isLink(p.type)) { const a = sol.find(q => q.id === p.a) || anchorPos(p.a), b = sol.find(q => q.id === p.b) || anchorPos(p.b); if (a && b) drawLink(p.type, a, b); } else { drawPart(p); outline(p, ui().hint, 2); } } ctx.globalAlpha = 1; }
}

function drawRun(v: RunView) {
  const sim = v.sim;
  for (const id in sim.byId) {
    const rec = sim.byId[id], p = rec.part, b = rec.main;
    if (p.type === 'ball' || p.type === 'bowling' || p.type === 'balloon' || p.type === 'domino') { if (sim.bodies().indexOf(b) < 0) continue; drawPart(p, { x: b.position.x, y: b.position.y, a: b.angle }); }
    else if (p.type === 'seesaw') drawPart(p, { plank: b.angle });
    else drawPart(p, { anim: rec.anim, cool: rec.cool, t: sim.t, run: true, on: rec.on, spin: rec.spin, lit: sim.elec && sim.elec.has(id), beam: rec.beam, beamLen: rec.beamLen, running: rec.running, dir: rec.dir, linked: rec.linked || p.powered });
  }
  for (const l of sim.links) if (l.kind === 'cable') { const A = sim.byId[l.a], B = sim.byId[l.b];
    const live = sim.elec.has(l.a) && sim.elec.has(l.b);
    drawLink('cable', A.part, B.part, null, null, 0, live ? 1 : 0);
  }
  for (const l of sim.links) if (l.kind === 'belt') { const A = sim.byId[l.a], B = sim.byId[l.b];
    const pa = A.part.type === 'windmill' ? A.hub : A.part, pb = B.part.type === 'windmill' ? B.hub : B.part;
    const mv = sim.rotm.has(l.a) ? sim.t * 2 * sim.rotm.get(l.a) : 0;
    drawLink('belt', pa, pb, A.part.type, B.part.type, 0, mv); }
  for (const r of sim.ropes) if (!r.cut) drawRope(r.A.position.x, r.A.position.y, r.B.position.x, r.B.position.y, r.L);
  for (const b of sim.extra) if (sim.bodies().indexOf(b) >= 0) { ctx.save(); ctx.translate(b.position.x, b.position.y); drawBall(11, b.angle, 'cannonball'); ctx.restore(); }
  for (const f of sim.fx) if (f.k === 'pop' || f.k === 'snip') {
    const k = f.t / 40; ctx.strokeStyle = f.k === 'pop' ? ui().pop(1 - k) : ui().snip(1 - k); ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) { const an = i * 0.785, r0 = 8 + 30 * k, r1 = r0 + 8; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(an) * r0, f.y + Math.sin(an) * r0); ctx.lineTo(f.x + Math.cos(an) * r1, f.y + Math.sin(an) * r1); ctx.stroke(); }
  }
  for (const f of sim.fx) if (f.k === 'smoke') { const k = f.t / 40; ctx.fillStyle = ui().smoke(0.5 * (1 - k)); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(f.x + Math.sin(i * 2.1) * 14 * k, f.y - 20 * k + Math.cos(i * 1.7) * 10 * k, 8 + 18 * k, 0, 7); ctx.fill(); } }
}

/** "Can't go here": a no-entry sign, so a bad spot is not shown by colour alone. */
function noSign(x: number, y: number) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fillStyle = '#FFFDF8'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = T.red; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-7, 7); ctx.lineTo(7, -7); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.lineWidth = 1.5; ctx.strokeStyle = T.ink; ctx.stroke();
  ctx.restore();
}
