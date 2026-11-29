// Game UI: state, scene rendering, tray, toolbar, input and the run loop.
// Ported from the prototype with the same behaviour; see docs/DESIGN.md for the controls.
import { M } from '../physics/matter';
import { CABLE_MAX, H, W } from '../sim/constants';
import { LINKS, PARTS, allParts, isLink, makeBodies, overlaps } from '../parts';
import { createSim, type Sim } from '../sim/sim';
import { LEVELS as LV } from '../levels';
import { C, beamPreview, bulbRanges, drawBall, drawBg, drawLink, drawPart, drawRope, iconCanvas, outline, setContext, ctx } from '../render/draw';
import { audio, playSound, setSoundEnabled } from './sound';
import { store } from './storage';

/** UI state. Part records are loosely typed here: the UI handles parts and links together. */
interface UIState {
  li: number; placed: any[]; placedBy: Record<number, any[]>; mode: 'build' | 'run'; sim: Sim | any; sel: string | null;
  drag: any; armed: string | null; rope: any; link: { kind: string; first: string | null } | null; hist: string[];
  done: number[]; speed: number; sound: boolean; hint: number; winShown: boolean; idn: number;
  mouse: { x: number; y: number; inside: boolean } | null; acc: number; last: number; toast?: { text: string; until: number };
}
/** Can part p be an endpoint of a link of this kind? */
const ok4 = (kind, p) => !!(PARTS[p.type] && PARTS[p.type][LINKS[kind]]);

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const cv = $('cv') as HTMLCanvasElement; setContext(cv.getContext('2d')!);

const S: UIState = {
  li: Math.min(store.get('level', 0), LV.length - 1), placed: [], placedBy: {}, mode: 'build', sim: null, sel: null,
  drag: null, armed: null, rope: null, link: null, hist: [], done: store.get('done', []), speed: 1, sound: store.get('sound', true),
  hint: 0, winShown: false, idn: 1, mouse: null, acc: 0, last: 0,
};
const L = () => LV[S.li];

function anchorPos(id): any {
  if (S.mode === 'run' && S.sim && S.sim.byId[id]) { const b = S.sim.byId[id].main; return { x: b.position.x, y: b.position.y }; }
  const p = allBuild().find(q => q.id === id); return p ? { x: p.x, y: p.y } : null;
}
function allBuild(): any[] { return allParts(L(), S.placed); }

function render() {
  const s = cv.width / W; ctx.setTransform(s, 0, 0, s, 0, 0);
  const build = S.mode === 'build';
  drawBg(build);
  if (build) {
    const parts = allBuild();
    const tp = id => (parts.find(q => q.id === id) || {}).type;
    for (const p of parts) if (p.type === 'belt') { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) drawLink('belt', a, b, tp(p.a), tp(p.b)); }
    for (const p of parts) if (!isLink(p.type)) drawPart(p);
    const gs = parts.filter(p => p.type === 'gear');
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { const d = Math.hypot(gs[i].x - gs[j].x, gs[i].y - gs[j].y); if (d >= 46 && d <= 60) { ctx.fillStyle = C.acc; ctx.beginPath(); ctx.arc((gs[i].x + gs[j].x) / 2, (gs[i].y + gs[j].y) / 2, 4, 0, 7); ctx.fill(); } }
    for (const p of parts) if (isLink(p.type) && p.type !== 'belt') { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) drawLink(p.type, a, b, tp(p.a), tp(p.b)); }
    if (S.link) {
      const t = performance.now() / 300;
      for (const p of parts) if (ok4(S.link.kind, p)) {
        ctx.strokeStyle = p.id === S.link.first ? C.acc : `rgba(255,210,63,${0.45 + 0.35 * Math.sin(t)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.type === 'nail' ? 14 : p.type === 'ball' ? 22 : p.type === 'mousewheel' || p.type === 'conveyor' ? 38 : 30, 0, 7); ctx.stroke();
      }
      if (S.link.first && S.mouse) { const a = anchorPos(S.link.first); ctx.globalAlpha = .6;
        if (S.link.kind === 'cable' && Math.hypot(a.x - S.mouse.x, a.y - S.mouse.y) > CABLE_MAX) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(S.mouse.x, S.mouse.y); ctx.stroke(); ctx.setLineDash([]); }
        else drawLink(S.link.kind, a, S.mouse, tp(S.link.first), null);
        if (S.link.kind === 'cable') { ctx.strokeStyle = 'rgba(232,116,59,.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(a.x, a.y, CABLE_MAX, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
        ctx.globalAlpha = 1; }
    }
    for (const p of parts) if (p.type === 'magnifier' && !(S.drag && S.drag.orig === p && !S.drag.isNew)) beamPreview(p, parts);
    const selP = S.placed.find(q => q.id === S.sel);
    if ((selP && selP.type === 'magnifier') || (S.drag && S.drag.part.type === 'magnifier')) bulbRanges(parts);
    if (S.sel) { const p = selP; if (p && !isLink(p.type)) outline(p, C.acc); }
    if (S.drag) { if (S.drag.part.type === 'magnifier' && S.drag.part.x > 0) beamPreview(S.drag.part, parts.filter(q => q.id !== S.drag.orig.id)); drawPart(S.drag.part); outline(S.drag.part, S.drag.bad ? '#ff5a5a' : C.acc, 3); }
    if (S.hint > performance.now()) { ctx.globalAlpha = .55; for (const p of L().sol as any[]) { if (isLink(p.type)) { const a = (L().sol as any[]).find(q => q.id === p.a) || anchorPos(p.a), b = (L().sol as any[]).find(q => q.id === p.b) || anchorPos(p.b); if (a && b) drawLink(p.type, a, b); } else { drawPart(p); outline(p, '#7fffd4', 2); } } ctx.globalAlpha = 1; }
  } else {
    const sim = S.sim;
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
      const k = f.t / 40; ctx.strokeStyle = f.k === 'pop' ? `rgba(255,140,190,${1 - k})` : `rgba(255,230,120,${1 - k})`; ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) { const an = i * 0.785, r0 = 8 + 30 * k, r1 = r0 + 8; ctx.beginPath(); ctx.moveTo(f.x + Math.cos(an) * r0, f.y + Math.sin(an) * r0); ctx.lineTo(f.x + Math.cos(an) * r1, f.y + Math.sin(an) * r1); ctx.stroke(); }
    }
    for (const f of sim.fx) if (f.k === 'smoke') { const k = f.t / 40; ctx.fillStyle = `rgba(230,230,230,${0.5 * (1 - k)})`; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(f.x + Math.sin(i * 2.1) * 14 * k, f.y - 20 * k + Math.cos(i * 1.7) * 10 * k, 8 + 18 * k, 0, 7); ctx.fill(); } }
  }
}

/* ---------- state helpers ---------- */
function used(type) { return S.placed.filter(p => p.type === type).length; }
function left(type) { return (L().inv[type] || 0) - used(type); }
function snapshot() { S.hist.push(JSON.stringify(S.placed)); if (S.hist.length > 80) S.hist.shift(); }
function save() { S.placedBy[S.li] = S.placed; }

function newPart(type, x, y) {
  const p: any = { id: 'p' + (S.idn++), type, x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5, a: 0 };
  if (type === 'ramp') p.len = 200;
  return p;
}
function bad(p) { return overlaps(p, allBuild()); }
function cablesTooLong(parts) {
  const by = {}; for (const q of parts) by[q.id] = q;
  return parts.some(c => c.type === 'cable' && by[c.a] && by[c.b] && Math.hypot(by[c.a].x - by[c.b].x, by[c.a].y - by[c.b].y) > CABLE_MAX);
}
function hitPart(x, y, includeLocked) {
  const parts = includeLocked ? allBuild() : S.placed;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; if (isLink(p.type) || p.hidden) continue;
    if (p.type === 'nail' && Math.hypot(x - p.x, y - p.y) < 16) return p;
    if ((p.type === 'ball' || p.type === 'bowling') && Math.hypot(x - p.x, y - p.y) < (p.type === 'ball' ? 22 : 27)) return p;
    for (const b of makeBodies(p).bodies) for (const pt of (b.parts.length > 1 ? b.parts.slice(1) : [b])) if (M.Vertices.contains(pt.vertices, { x, y })) return p;
  }
  return null;
}
function hitRope(x, y) {
  for (const p of S.placed) if (isLink(p.type)) {
    const a = anchorPos(p.a), b = anchorPos(p.b); if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < 9) return p;
  }
  return null;
}
function removePart(id) {
  S.placed = S.placed.filter(p => p.id !== id && !(isLink(p.type) && (p.a === id || p.b === id)));
  if (S.sel === id) S.sel = null;
}

/* ---------- UI build ---------- */
const ICON: Record<string, string> = {
  ccw: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h5M5 9a8 8 0 1 1-1 5"/></svg>',
  cw: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M20 4v5h-5M19 9a8 8 0 1 0 1 5"/></svg>',
  flip: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v18M8 7l-5 5 5 5M16 7l5 5-5 5"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 12h12"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 12h12M12 6v12"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 4.5v15l13-7.5z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M4 4v6h6M4.6 10A8 8 0 1 1 4 14"/></svg>',
  sndOn: '<path fill="currentColor" d="M3 9v6h4l5 4V5L7 9z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  sndOff: '<path fill="currentColor" d="M3 9v6h4l5 4V5L7 9z"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 9l5 6M21 9l-5 6"/>',
};
const iconCache: Record<string, HTMLCanvasElement> = {};
const ORDER = ['ramp', 'trampoline', 'ball', 'bowling', 'cannon', 'glove', 'seesaw', 'nail', 'rope', 'fan', 'balloon', 'conveyor', 'domino', 'scissors', 'spikes', 'outlet', 'switch', 'cable', 'bulb', 'magnifier', 'gear', 'belt', 'mousewheel', 'windmill'];
function buildLevels() {
  $('levels').innerHTML = LV.map((l, i) => `<button class="lv${S.done.includes(i) ? ' done' : ''}${i === S.li ? ' cur' : ''}" data-i="${i}" title="${l.name}" aria-label="שלב ${i + 1}: ${l.name}">${l.sandbox ? '∞' : i + 1}</button>`).join('');
}
function buildTray() {
  const types = ORDER.filter(t => L().inv[t]);
  const tray = $('tray'); tray.innerHTML = '<div class="lbl">החלקים שלך</div>';
  const many = types.length > 8; tray.classList.toggle('many', many); tray.parentElement!.classList.toggle('many', many);
  for (const t of types) {
    const n = left(t), d = document.createElement('button');
    d.className = 'card' + (n <= 0 ? ' empty' : '') + (S.armed === t || (S.link && S.link.kind === t) ? ' armed' : '');
    d.dataset.t = t; d.setAttribute('aria-label', PARTS[t].name + ', נשארו ' + n);
    d.innerHTML = `<span class="c">${L().inv[t] > 50 ? '∞' : n}</span><span class="n">${PARTS[t].name}</span>`;
    const ic = iconCache[t] || (iconCache[t] = iconCanvas(t));
    const c = document.createElement('canvas'); c.width = ic.width; c.height = ic.height; c.getContext('2d')!.drawImage(ic, 0, 0);
    d.insertBefore(c, d.lastChild);
    tray.appendChild(d);
  }
}

function buildHeader() {
  const l = L();
  $('lname').textContent = (l.sandbox ? '' : 'שלב ' + (S.li + 1) + ': ') + l.name;
  $('lgoal').textContent = l.text; $('ltip').textContent = l.tip;
  const p = $('play'); p.classList.toggle('stop', S.mode === 'run');
  p.innerHTML = (S.mode === 'run' ? ICON.stop : ICON.play) + `<span class="t">${S.mode === 'run' ? 'אפס' : 'הפעל'}</span>`;
  $('speed').classList.toggle('on', S.speed === 2);
  $('hint').style.display = l.sol.length ? '' : 'none';
  $('sndi').innerHTML = S.sound ? ICON.sndOn : ICON.sndOff;
  const bn = $('banner');
  if (S.toast && S.toast.until > performance.now()) { bn.style.display = 'block'; bn.textContent = S.toast.text; setTimeout(buildHeader, 2600); }
  else if (S.link) { bn.style.display = 'block'; const w = { rope: 'מסמר, כדור או בלון', belt: 'גלגל, טחנה, מסוע או מאוורר', cable: 'שקע, מתג, נורה או מאוורר' }[S.link.kind]; bn.textContent = S.link.first ? 'עכשיו בחר את הנקודה השנייה' : 'בחר נקודת חיבור: ' + w; }
  else if (S.armed) { bn.style.display = 'block'; bn.textContent = 'הקש על הלוח כדי להניח: ' + PARTS[S.armed].name; }
  else bn.style.display = 'none';
}
function refresh() { buildLevels(); buildTray(); buildHeader(); placeTools(); }

function placeTools() {
  const el = $('ptools'), p = S.mode === 'build' && !S.drag && S.placed.find(q => q.id === S.sel);
  if (!p) { el.style.display = 'none'; return; }
  const def = PARTS[p.type], b: string[][] = [];
  if (!isLink(p.type)) {
    if (def.rotate) b.push(['ccw', 'סובב שמאלה'], ['cw', 'סובב ימינה']);
    if (def.flip) b.push(['flip', 'הפוך כיוון']);
    if (def.resize) b.push(['minus', 'קצר'], ['plus', 'הארך']);
  }
  b.push(['del', 'מחק']);
  el.innerHTML = b.map(([k, t]) => `<button data-k="${k}" title="${t}" aria-label="${t}" class="${k === 'del' ? 'del' : ''}">${ICON[k]}</button>`).join('');
  let x = p.x, y = p.y;
  if (isLink(p.type)) { const a = anchorPos(p.a), c = anchorPos(p.b); x = (a.x + c.x) / 2; y = (a.y + c.y) / 2; }
  else { const mb = makeBodies(p); y = Math.min(...mb.bodies.map(q => q.bounds.min.y)); }
  const r = cv.getBoundingClientRect(), s = r.width / W;
  const px = Math.max(110, Math.min(r.width - 110, x * s)), py = Math.max(56, y * s - 10);
  el.style.left = px + 'px'; el.style.top = py + 'px'; el.style.display = 'flex';
}

function loadLevel(i) {
  save(); stop(true);
  S.li = i; store.set('level', i);
  S.placed = S.placedBy[i] || []; S.hist = []; S.sel = null; S.armed = null; S.link = null; S.hint = 0;
  $('over').style.display = 'none'; refresh();
}

/* ---------- run ---------- */
function start() {
  audio(); S.sel = null; S.armed = null; S.link = null;
  S.sim = createSim(L(), S.placed); S.mode = 'run'; S.winShown = false; S.acc = 0; S.last = performance.now();
  refresh();
}
function stop(silent?) { S.mode = 'build'; S.sim = null; $('over').style.display = 'none'; if (!silent) refresh(); }
function showWin() {
  S.winShown = true;
  const l = L(), n = S.placed.length, lastLv = S.li >= LV.length - 1;
  if (!S.done.includes(S.li)) { S.done.push(S.li); store.set('done', S.done); }
  $('otitle').textContent = l.sandbox ? 'יפה מאוד!' : 'המכונה עבדה!';
  $('otext').textContent = l.sandbox ? 'הכדור בסל. אפשר להמשיך לבנות.' : `פתרת את "${l.name}" עם ${n} ${n === 1 ? 'חלק' : 'חלקים'}.`;
  $('obtns').innerHTML = `<button class="btn" data-o="again">${ICON.stop}<span>שוב</span></button>` + (lastLv ? '' : `<button class="btn play" data-o="next"><span>${S.li === LV.length - 2 ? 'לארגז החול' : 'לשלב הבא'}</span></button>`);
  $('over').style.display = 'grid'; buildLevels();
}
function frame(now) {
  if (S.mode === 'run' && S.sim) {
    S.acc += Math.min(100, now - S.last) * S.speed; S.last = now;
    let n = 0; while (S.acc >= 1000 / 60 && n < 8) { S.sim.step(); S.acc -= 1000 / 60; n++; }
    for (const s of S.sim.sounds) playSound(s); S.sim.sounds.length = 0;
    if (S.sim.won && !S.winShown && S.sim.t - S.sim.wonAt > 40) showWin();
  }
  render();
  requestAnimationFrame(frame);
}

/* ---------- input ---------- */
function toWorld(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; }

cv.addEventListener('pointerdown', e => {
  audio(); if (S.mode !== 'build') return;
  const w = toWorld(e); S.mouse = w;
  if (S.link) {
    const p = hitPart(w.x, w.y, true), kind = S.link.kind;
    if (p && ok4(kind, p)) {
      if (!S.link.first) S.link.first = p.id;
      else if (p.id !== S.link.first) {
        const f = S.link.first, dup = allBuild().some(r => r.type === kind && ((r.a === f && r.b === p.id) || (r.b === f && r.a === p.id)));
        const fa = allBuild().find(q => q.id === f), far = kind === 'cable' && Math.hypot(fa.x - p.x, fa.y - p.y) > CABLE_MAX;
        if (far) { playSound({ k: 'bad' }); S.toast = { text: 'הכבל קצר מדי, צריך לחבר דרך משהו באמצע', until: performance.now() + 2500 }; }
        else if (!dup) { snapshot(); const r = { id: 'p' + (S.idn++), type: kind, a: f, b: p.id }; S.placed.push(r); S.sel = r.id; playSound({ k: 'place' }); }
        S.link = null;
      }
    } else S.link = null;
    refresh(); return;
  }
  if (S.armed) {
    const p = newPart(S.armed, w.x, w.y); S.armed = null;
    if (bad(p)) playSound({ k: 'bad' }); else { snapshot(); S.placed.push(p); S.sel = p.id; playSound({ k: 'place' }); }
    refresh(); return;
  }
  const p = hitPart(w.x, w.y, false);
  if (p) {
    S.sel = p.id; S.drag = { part: Object.assign({}, p), orig: p, ox: w.x - p.x, oy: w.y - p.y, moved: false, isNew: false };
    cv.setPointerCapture(e.pointerId);
  } else { const r = hitRope(w.x, w.y); S.sel = r ? r.id : null; }
  refresh();
});
window.addEventListener('pointermove', e => {
  const w = toWorld(e); S.mouse = w;
  if (!S.drag) return;
  const d = S.drag; d.moved = d.moved || Math.hypot(w.x - d.ox - d.part.x, w.y - d.oy - d.part.y) > 3 || d.isNew;
  d.part.x = Math.round((w.x - d.ox) / 5) * 5; d.part.y = Math.round((w.y - d.oy) / 5) * 5;
  d.inside = w.inside;
  const others = S.placed.filter(q => q.id !== d.orig.id);
  d.bad = !w.inside || overlaps(d.part, allParts(L(), others)) || (!d.isNew && cablesTooLong(allParts(L(), others.concat([d.part]))));
  placeTools();
});
window.addEventListener('pointerup', () => {
  const d = S.drag; if (!d) return; S.drag = null;
  if (d.isNew) {
    if (!d.moved || !d.inside) { if (!d.moved) S.armed = d.part.type; }
    else if (d.bad) playSound({ k: 'bad' });
    else { snapshot(); S.placed.push(Object.assign({}, d.part)); S.sel = d.part.id; playSound({ k: 'place' }); }
  } else if (d.moved) {
    if (d.bad) playSound({ k: 'bad' });
    else { snapshot(); Object.assign(d.orig, { x: d.part.x, y: d.part.y }); playSound({ k: 'place' }); }
  }
  refresh();
});
$('tray').addEventListener('pointerdown', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('.card'); if (!c || S.mode !== 'build') return; audio();
  const t = c.dataset.t!; if (left(t) <= 0) { playSound({ k: 'bad' }); return; }
  e.preventDefault();
  if (isLink(t)) { S.link = S.link && S.link.kind === t ? null : { kind: t, first: null }; S.armed = null; S.sel = null; refresh(); return; }
  if (S.armed === t) { S.armed = null; refresh(); return; }
  S.armed = null; S.link = null; S.sel = null;
  const p = newPart(t, -100, -100);
  S.drag = { part: p, orig: p, ox: 0, oy: 0, moved: false, isNew: true, bad: true };
  refresh();
});
$('tray').addEventListener('keydown', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('.card'); if (!c || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault();
  const t = c.dataset.t!; if (left(t) <= 0 || S.mode !== 'build') return;
  if (isLink(t)) S.link = { kind: t, first: null }; else S.armed = t; refresh();
});
cv.addEventListener('wheel', e => {
  const p = S.mode === 'build' && S.placed.find(q => q.id === S.sel);
  if (!p || !PARTS[p.type].rotate) return; e.preventDefault(); rotateSel(e.deltaY > 0 ? 15 : -15);
}, { passive: false });

function rotateSel(da) {
  const p = S.placed.find(q => q.id === S.sel); if (!p || !PARTS[p.type].rotate) return;
  const t = Object.assign({}, p, { a: ((p.a || 0) + da + 540) % 360 - 180 });
  if (p.type === 'seesaw') t.a = Math.max(-24, Math.min(24, (p.a || 0) + (da > 0 ? 12 : -12)));
  if (!overlaps(t, allParts(L(), S.placed.filter(q => q.id !== p.id)))) { snapshot(); p.a = t.a; } else playSound({ k: 'bad' });
  refresh();
}
function editSel(fn) {
  const p = S.placed.find(q => q.id === S.sel); if (!p) return;
  const t = Object.assign({}, p); fn(t);
  const rest = S.placed.filter(q => q.id !== p.id);
  if (!overlaps(t, allParts(L(), rest)) && !cablesTooLong(allParts(L(), rest.concat([t])))) { snapshot(); Object.assign(p, t); } else playSound({ k: 'bad' });
  refresh();
}
$('ptools').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; const k = b.dataset.k;
  if (k === 'ccw') rotateSel(-15); else if (k === 'cw') rotateSel(15);
  else if (k === 'flip') editSel(t => t.flip = !t.flip);
  else if (k === 'minus') editSel(t => t.len = Math.max(80, (t.len || 160) - 40));
  else if (k === 'plus') editSel(t => t.len = Math.min(280, (t.len || 160) + 40));
  else if (k === 'del') { snapshot(); removePart(S.sel); refresh(); }
});
$('ptools').addEventListener('pointerdown', e => e.stopPropagation());

$('levels').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('.lv'); if (b) loadLevel(+b.dataset.i!); });
$('play').addEventListener('click', () => S.mode === 'run' ? stop() : start());
$('speed').addEventListener('click', () => { S.speed = S.speed === 1 ? 2 : 1; buildHeader(); });
$('undo').addEventListener('click', undo);
$('clear').addEventListener('click', () => { if (!S.placed.length) return; stop(true); snapshot(); S.placed = []; S.sel = null; refresh(); });
$('hint').addEventListener('click', () => { if (S.mode === 'run') stop(); S.hint = performance.now() + 3500; });
$('snd').addEventListener('click', () => { S.sound = !S.sound; setSoundEnabled(S.sound); store.set('sound', S.sound); buildHeader(); });
$('obtns').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
  if (b.dataset.o === 'next') loadLevel(S.li + 1); else { stop(); }
});
function undo() { if (S.mode === 'run') stop(true); const h = S.hist.pop(); if (h != null) { S.placed = JSON.parse(h); S.sel = null; } refresh(); }

window.addEventListener('keydown', e => {
  if ((e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('input,textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.key === ' ' && !((e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('button'))) { e.preventDefault(); S.mode === 'run' ? stop() : start(); return; }
  if (e.key === 'Escape') { S.armed = null; S.link = null; S.sel = null; refresh(); return; }
  if (S.mode !== 'build' || !S.sel) return;
  const k = e.key.toLowerCase();
  if (k === 'q' || k === '[' || k === '/') rotateSel(-15);
  else if (k === 'e' || k === ']' || k === 'ק') rotateSel(15);
  else if (k === 'f' || k === 'כ') { const p = S.placed.find(q => q.id === S.sel); if (p && PARTS[p.type].flip) editSel(t => t.flip = !t.flip); }
  else if (k === 'delete' || k === 'backspace') { snapshot(); removePart(S.sel); refresh(); }
  else if (k.startsWith('arrow')) { e.preventDefault(); const st = e.shiftKey ? 20 : 5; const d = ({ arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] } as Record<string, number[]>)[k]; editSel(t => { t.x += d[0]; t.y += d[1]; }); }
});

function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(r.width * dpr); if (w && cv.width !== w) { cv.width = w; cv.height = Math.round(w * H / W); }
  placeTools();
}
const ro = new ResizeObserver(resize); ro.observe(cv);
setSoundEnabled(S.sound);
S.placed = []; refresh(); resize(); requestAnimationFrame(frame);
(window as unknown as { __K: unknown }).__K = S; // debug handle, as in the prototype
