// Game UI: state, scene rendering, tray, toolbar, input and the run loop.
// Ported from the prototype with the same behaviour; see docs/DESIGN.md for the controls.
import { M } from '../physics/matter';
import { CABLE_MAX, H, W } from '../sim/constants';
import { LINKS, PARTS, allParts, isLink, makeBodies, overlaps } from '../parts';
import { createSim, type Sim } from '../sim/sim';
import { createTrail, type Trail } from '../sim/trail';
import { HINT_STEPS, hintFor, type Hint } from '../levels/hints';
import { LEVELS } from '../levels';
import type { Level } from '../sim/types';
import { loadMyLevels, openChallengeDialog, openLibrary, openSharedLink, type LibraryHost, loadMachines } from './library';
import { isLevelLink } from '../levels/share';
import { freshPartId, repairPartIds } from '../levels/ids';
import { canRecord, showVideoDialog, startRecording, type Recording } from './record';
import { createCanvasRenderer } from '../render/canvas';
import { createPixiRenderer, webglAvailable } from '../render/pixi';
import { art } from '../render/draw';
import type { View } from '../render/view';
import { getVolumes, isMuted, playSound, setMusic, setVolumes, toggleMute, toggleMuteAll, unlock } from './sound';
import { getMotionPref, setMotionPref, type MotionPref } from '../render/motion';
import { store } from './storage';

/** Built-in levels, then the player's own (from the browser). */
let LV: Level[] = [...LEVELS, ...loadMyLevels()];

/** UI state. Part records are loosely typed here: the UI handles parts and links together. */
interface UIState {
  li: number; placed: any[]; placedBy: Record<string, any[]>; machineId: string | null; pick: Set<string> | null; mode: 'build' | 'run'; sim: Sim | any; sel: string | null;
  drag: any; armed: string | null; rope: any; link: { kind: string; first: string | null } | null; hist: string[];
  done: number[]; speed: number; hint: number; winShown: boolean; hintStep: number; hintNow: Hint | null; trail: Trail[] | null; trailId: number; showTrail: boolean; idn: number;
  mouse: { x: number; y: number; inside: boolean } | null; kf?: string | null; acc: number; last: number; toast?: { text: string; until: number };
}
/** Can part p be an endpoint of a link of this kind? */
const ok4 = (kind, p) => !!(PARTS[p.type] && PARTS[p.type][LINKS[kind]]);

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const cv = $('cv') as HTMLCanvasElement;
// Toy Workshop is the default look; ?art=classic shows the original prototype look.
art.toy = new URLSearchParams(location.search).get('art') !== 'classic';
document.documentElement.classList.toggle('art-toy', art.toy);
// PixiJS (WebGL) draws the Toy Workshop look; the canvas renderer is the fallback (classic look,
// no WebGL, or ?render=canvas).
const usePixi = art.toy && new URLSearchParams(location.search).get('render') !== 'canvas' && webglAvailable();
const renderer = usePixi ? createPixiRenderer(cv) : createCanvasRenderer(cv);

const S: UIState = {
  li: Math.min(store.get('level', 0), LV.length - 1), placed: [], placedBy: {}, machineId: store.get<string | null>('sandboxMachine', null), pick: null, mode: 'build', sim: null, sel: null,
  drag: null, armed: null, rope: null, link: null, hist: [], done: store.get('done', []), speed: 1,
  hint: 0, hintStep: 0, hintNow: null, trail: null, trailId: 0, showTrail: false, winShown: false, idn: 1, mouse: null, acc: 0, last: 0,
};
const L = () => LV[S.li];
const esc = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Built-in levels keep their solved state by index (as before); the player's own levels by id. */
function isDone(i: number) { const l = LV[i]; return l.custom ? store.get<string[]>('doneMy', []).includes(l.id) : S.done.includes(i); }
function markDone(i: number) {
  const l = LV[i];
  if (l.custom) { const d = store.get<string[]>('doneMy', []); if (!d.includes(l.id)) { d.push(l.id); store.set('doneMy', d); } }
  else if (!S.done.includes(i)) { S.done.push(i); store.set('done', S.done); }
}

function anchorPos(id): any {
  if (S.mode === 'run' && S.sim && S.sim.byId[id]) { const b = S.sim.byId[id].main; return { x: b.position.x, y: b.position.y }; }
  const p = allBuild().find(q => q.id === id); return p ? { x: p.x, y: p.y } : null;
}
function allBuild(): any[] { return allParts(L(), S.placed); }

function view(): View {
  if (S.mode === 'run') return { mode: 'run', sim: S.sim };
  const parts = allBuild();
  return {
    mode: 'build', parts, anchorPos,
    link: S.link ? { kind: S.link.kind, first: S.link.first, mouse: S.mouse, targets: parts.filter(p => ok4(S.link!.kind, p)), focus: S.kf } : null,
    sel: S.sel ? S.placed.find(q => q.id === S.sel) || null : null,
    drag: S.drag ? { part: S.drag.part, orig: S.drag.orig, isNew: S.drag.isNew, bad: S.drag.bad } : null,
    marked: S.pick ? S.placed.filter(p => S.pick!.has(p.id)) : null,
    hint: hinting() && !S.hintNow!.zones ? L().sol as any[] : null, zones: hinting() ? S.hintNow!.zones : null,
    trail: S.showTrail && !S.pick ? S.trail : null, trailId: S.trailId,
  };
}
function hinting() { return !!S.hintNow && S.hint > performance.now(); }
function render() { renderer.frame(view()); }

/* ---------- state helpers ---------- */
function used(type) { return S.placed.filter(p => p.type === type).length; }
function left(type) { return (L().inv[type] || 0) - used(type); }
function snapshot() { S.hist.push(JSON.stringify(S.placed)); if (S.hist.length > 80) S.hist.shift(); }
function save() { S.placedBy[L().id] = S.placed; }

/** An id no part of this level uses: not the fixed parts, the stored solution or what is on the board. */
function newId() {
  const id = freshPartId(new Set([...L().fixed, ...L().sol, ...S.placed].map(p => p.id)), S.idn);
  S.idn = +id.slice(1) + 1; return id;
}
function newPart(type, x, y) {
  const p: any = { id: newId(), type, x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5, a: 0 };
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

/** Choose a link endpoint (mouse click or Enter). The second endpoint creates the link. */
function linkPick(p) {
  const kind = S.link!.kind;
  if (!S.link!.first) { S.link!.first = p.id; S.kf = null; say(PARTS[p.type].name + ' נבחר. עכשיו בחר את הצד השני.'); return; }
  if (p.id === S.link!.first) return;
  const f = S.link!.first, dup = allBuild().some(r => r.type === kind && ((r.a === f && r.b === p.id) || (r.b === f && r.a === p.id)));
  const fa = allBuild().find(q => q.id === f), far = kind === 'cable' && Math.hypot(fa.x - p.x, fa.y - p.y) > CABLE_MAX;
  if (far) { playSound({ k: 'bad' }); S.toast = { text: 'הכבל קצר מדי, צריך לחבר דרך משהו באמצע', until: performance.now() + 2500 }; say(S.toast.text); }
  else if (!dup) { snapshot(); const r = { id: newId(), type: kind, a: f, b: p.id }; S.placed.push(r); S.sel = r.id; playSound({ k: 'place' }); say(PARTS[kind].name + ' חובר.'); }
  S.link = null; S.kf = null;
}

/* ---------- keyboard play ---------- */
/** Screen-reader announcement (polite live region). */
function say(text: string) { const r = $('sr'); r.textContent = ''; setTimeout(() => { r.textContent = text; }, 30); }
/** Place a part from the tray without a mouse: the free spot closest to the board centre. */
function placeByKeyboard(t: string) {
  for (let r = 0; r <= 420; r += 20) {
    const n = Math.max(1, Math.round(r / 10));
    for (let i = 0; i < n; i++) {
      const an = i / n * Math.PI * 2, p = newPart(t, 500 + Math.cos(an) * r, 290 + Math.sin(an) * r * 0.6);
      if (!bad(p)) { snapshot(); S.placed.push(p); S.sel = p.id; playSound({ k: 'place' }); refresh(); cv.focus(); say(PARTS[t].name + ' הונח על הלוח. חיצים להזזה, Q ו-E לסיבוב, Delete למחיקה, רווח להפעלה.'); return; }
    }
  }
  playSound({ k: 'bad' }); say('אין מקום פנוי על הלוח.');
}
/** Tab on the board: next placed part (or link endpoint while linking). Returns false at the end of the list. */
function cycle(back: boolean): boolean {
  if (S.link) {
    const list = allBuild().filter(p => ok4(S.link!.kind, p) && p.id !== S.link!.first);
    if (!list.length) return false;
    const i = list.findIndex(p => p.id === S.kf), j = i < 0 ? (back ? list.length - 1 : 0) : i + (back ? -1 : 1);
    S.kf = list[(j + list.length) % list.length].id; const p = list.find(q => q.id === S.kf);
    say(PARTS[p.type].name + (p.locked ? ' (קבוע)' : '') + '. Enter לבחירה.'); return true;
  }
  const list = S.placed;
  if (!list.length) return false;
  const i = list.findIndex(p => p.id === S.sel), j = i < 0 ? (back ? list.length - 1 : 0) : i + (back ? -1 : 1);
  if (j < 0 || j >= list.length) { S.sel = null; refresh(); return false; }
  S.sel = list[j].id; refresh(); say(PARTS[list[j].type].name + ' נבחר.'); return true;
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
let navLevel = -1;
function buildLevels() {
  let my = 0;
  const nav = $('levels'), x = nav.scrollLeft;
  nav.innerHTML = LV.map((l, i) => `<button class="lv${isDone(i) ? ' done' : ''}${l.custom ? ' my' : ''}${i === S.li ? ' cur' : ''}" data-i="${i}" title="${esc(l.name)}" aria-label="${l.custom ? 'השלב שלי' : 'שלב ' + (i + 1)}: ${esc(l.name)}">${l.sandbox ? '∞' : l.custom ? '★' + (++my) : i + 1}</button>`).join('');
  nav.scrollLeft = x;
  if (navLevel !== S.li) { // on a phone the level row scrolls: bring the current level into view
    navLevel = S.li; const c = nav.querySelector<HTMLElement>('.cur');
    if (c) { const a = nav.getBoundingClientRect(), b = c.getBoundingClientRect(); nav.scrollLeft += (b.left + b.right - a.left - a.right) / 2; }
  }
}
function buildTray() {
  const types = ORDER.filter(t => L().inv[t]);
  const tray = $('tray'), sx = tray.scrollLeft, sy = tray.scrollTop; tray.innerHTML = '<div class="lbl">החלקים שלך</div>';
  const many = types.length > 8; tray.classList.toggle('many', many); tray.parentElement!.classList.toggle('many', many);
  for (const t of types) {
    const n = left(t), d = document.createElement('button');
    d.className = 'card' + (n <= 0 ? ' empty' : '') + (S.armed === t || (S.link && S.link.kind === t) ? ' armed' : '');
    d.dataset.t = t; d.setAttribute('aria-label', PARTS[t].name + ', נשארו ' + n);
    d.innerHTML = `<span class="c">${L().inv[t] > 50 ? '∞' : n}</span><span class="n">${PARTS[t].name}</span>`;
    const ic = iconCache[t] || (iconCache[t] = renderer.icon(t));
    const c = document.createElement('canvas'); c.width = ic.width; c.height = ic.height; c.getContext('2d')!.drawImage(ic, 0, 0);
    d.insertBefore(c, d.lastChild);
    tray.appendChild(d);
  }
  tray.scrollLeft = sx; tray.scrollTop = sy;
}

function buildHeader() {
  const l = L();
  $('lname').textContent = (l.sandbox ? '' : l.custom ? 'השלב שלי: ' : 'שלב ' + (S.li + 1) + ': ') + l.name;
  $('lgoal').textContent = l.text; $('ltip').textContent = l.tip;
  const p = $('play'); p.classList.toggle('stop', S.mode === 'run');
  p.innerHTML = (S.mode === 'run' ? ICON.stop : ICON.play) + `<span class="t">${S.mode === 'run' ? 'אפס' : 'הפעל'}</span>`;
  $('speed').classList.toggle('on', S.speed === 2);
  const rb = $('rec'); rb.classList.toggle('recording', !!recording); rb.setAttribute('aria-pressed', String(!!recording));
  (rb.querySelector('.t') as HTMLElement).textContent = recording ? 'עצור הקלטה' : 'הקלט';
  const tb = $('trailbtn'), has = art.toy && S.mode === 'build' && !S.pick && !!S.trail && S.trail.length > 0;
  tb.style.display = has ? '' : 'none'; tb.classList.toggle('on', S.showTrail); tb.setAttribute('aria-pressed', String(S.showTrail));
  tb.title = S.showTrail ? 'הסתר את הניסיון הקודם' : 'הצג את הניסיון הקודם';
  const hb = $('hint'), next = Math.min(HINT_STEPS, S.hintStep + 1);
  hb.style.display = l.sol.length ? '' : 'none';
  hb.title = ['רמז: איפה חסר משהו', 'רמז נוסף: איזה חלק', 'הראה את הפתרון'][next - 1]; hb.setAttribute('aria-label', hb.title);
  hb.dataset.step = S.hintStep ? S.hintStep + '/' + HINT_STEPS : '';
  const pb = $('pickbar'); pb.hidden = !S.pick;
  if (S.pick) ($('pickgo') as HTMLButtonElement).textContent = `המשך (${S.pick.size} נבחרו)`;
  $('sndi').innerHTML = isMuted() ? ICON.sndOff : ICON.sndOn;
  const bn = $('banner');
  if (S.toast && S.toast.until > performance.now()) { bn.style.display = 'block'; bn.textContent = S.toast.text; setTimeout(buildHeader, 2600); }
  else if (S.link) { bn.style.display = 'block'; const w = { rope: 'מסמר, כדור או בלון', belt: 'גלגל, טחנה, מסוע או מאוורר', cable: 'שקע, מתג, נורה או מאוורר' }[S.link.kind]; bn.textContent = S.link.first ? 'עכשיו בחר את הנקודה השנייה' : 'בחר נקודת חיבור: ' + w; }
  else if (hinting()) { bn.style.display = 'block'; bn.textContent = S.hintNow!.text; }
  else if (S.pick) { bn.style.display = 'block'; bn.textContent = 'סמן את החלקים שהשחקן יצטרך להניח בעצמו'; }
  else if (S.armed) { bn.style.display = 'block'; bn.textContent = 'הקש על הלוח כדי להניח: ' + PARTS[S.armed].name; }
  else bn.style.display = 'none';
}
let draftWarned = false;
function refresh() {
  buildLevels(); buildTray(); buildHeader(); fitBoard(); placeTools(); setMusic(L().sandbox ? 'sandbox' : 'levels');
  // the sandbox survives a reload; if the browser refuses to save, say so once
  if (L().sandbox && !store.set('sandboxDraft', S.placed) && !draftWarned) {
    draftWarned = true; S.toast = { text: 'הדפדפן לא מצליח לשמור. ייצא את המכונה לקובץ', until: performance.now() + 5000 }; say(S.toast.text); buildHeader();
  }
}

/* ---------- machines and challenges (phase 3) ---------- */
function sandboxIndex() { return LV.findIndex(l => l.sandbox); }
function togglePick(id: string) {
  if (!S.pick) return;
  const p = S.placed.find(q => q.id === id); if (!p) return;
  if (S.pick.has(id)) S.pick.delete(id); else S.pick.add(id);
  say(PARTS[p.type].name + (S.pick.has(id) ? ' יוצא מהמכונה' : ' נשאר קבוע') + '. נבחרו ' + S.pick.size + '.');
  refresh();
}
const host: LibraryHost = {
  sandbox: () => LEVELS.find(l => l.sandbox)!,
  inSandbox: () => !!L().sandbox,
  placed: () => S.placed,
  setPlaced(p, id) {
    if (!L().sandbox) loadLevel(sandboxIndex());
    stop(true); snapshot(); S.placed = p; S.trail = null; S.machineId = id; store.set('sandboxMachine', id); S.sel = null; refresh();
  },
  currentMachine: () => S.machineId,
  startPick() {
    if (!L().sandbox) loadLevel(sandboxIndex());
    stop(true); S.pick = new Set(); S.sel = null; S.armed = null; S.link = null; refresh(); cv.focus();
    say('סמן את החלקים שהשחקן יצטרך להניח: לחיצה על חלק, או Tab ואז Enter. בסוף לחץ המשך.');
  },
  levelsChanged(openId) {
    const curId = L().id;
    LV = [...LEVELS, ...loadMyLevels()];
    const want = openId ? LV.findIndex(l => l.id === openId) : LV.findIndex(l => l.id === curId);
    if (want >= 0 && (openId || want !== S.li)) { if (openId) loadLevel(want); else { S.li = want; refresh(); } }
    else if (want < 0) loadLevel(sandboxIndex());
    else refresh();
  },
  say,
};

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
  let x = p.x, y = p.y, yMax = p.y;
  if (isLink(p.type)) { const a = anchorPos(p.a), c = anchorPos(p.b); x = (a.x + c.x) / 2; y = yMax = (a.y + c.y) / 2; }
  else { const mb = makeBodies(p); y = Math.min(...mb.bodies.map(q => q.bounds.min.y)); yMax = Math.max(...mb.bodies.map(q => q.bounds.max.y)); }
  const r = cv.getBoundingClientRect(), s = r.width / W;
  el.style.display = 'flex';
  // above the part, or below it when there is no room above, so the part itself stays visible
  const half = el.offsetWidth / 2 + 4, h = el.offsetHeight + 4, above = y * s - 10, below = yMax * s + 10 + h;
  const px = Math.max(half, Math.min(r.width - half, x * s)), py = above >= h ? above : below <= r.height ? below : h;
  el.style.left = px + 'px'; el.style.top = py + 'px';
}

function loadLevel(i) {
  save(); stop(true);
  S.li = i; store.set('level', i);
  S.placed = S.placedBy[L().id] || []; S.pick = null; S.hist = []; S.sel = null; S.armed = null; S.link = null; S.hint = 0; S.hintStep = 0; S.hintNow = null; S.trail = null; S.showTrail = false;
  $('over').style.display = 'none'; refresh();
}

/* ---------- run ---------- */
let trailRec: ReturnType<typeof createTrail> | null = null;
function start() {
  unlock(); S.sel = null; S.armed = null; S.link = null;
  S.sim = createSim(L(), S.placed); trailRec = createTrail(); S.showTrail = false; S.mode = 'run'; S.hint = 0; S.winShown = false; S.acc = 0; S.last = performance.now();
  refresh();
}
function stop(silent?) {
  if (recording) setTimeout(finishRecording, 0);
  if (trailRec) { // remember the path of this attempt; it is drawn only if the player asks (owner request)
    S.trail = trailRec.result(); S.trailId++; trailRec = null;
    if (S.trail.length && art.toy && !store.get('seenTrailBtn', false)) { store.set('seenTrailBtn', true); S.toast = { text: 'רוצה לראות איפה הכדורים עברו? לחץ על כפתור הנקודות למעלה', until: performance.now() + 6000 }; say(S.toast.text); }
  }
  S.mode = 'build'; S.sim = null; $('over').style.display = 'none'; if (!silent) refresh(); }
function showWin() {
  S.winShown = true;
  const l = L(), n = S.placed.length, lastLv = S.li >= LV.length - 1;
  markDone(S.li);
  $('otitle').textContent = l.sandbox ? 'יפה מאוד!' : 'המכונה עבדה!';
  $('otext').textContent = l.sandbox ? 'הכדור בסל. אפשר להמשיך לבנות.' : `פתרת את "${l.name}" עם ${n === 1 ? 'חלק אחד' : n + ' חלקים'}.`;
  $('obtns').innerHTML = `<button class="btn" data-o="again">${ICON.stop}<span>שוב</span></button>` + (lastLv ? '' : `<button class="btn play" data-o="next"><span>${LV[S.li + 1].sandbox ? 'לארגז החול' : 'לשלב הבא'}</span></button>`);
  $('over').style.display = 'grid'; buildLevels();
  say($('otitle').textContent + ' ' + $('otext').textContent);
  setTimeout(() => (($('obtns').querySelector('.play') || $('obtns').querySelector('button')) as HTMLElement | null)?.focus(), 50);
}
function frame(now) {
  if (S.mode === 'run' && S.sim) {
    S.acc += Math.min(100, now - S.last) * S.speed; S.last = now;
    let n = 0; while (S.acc >= 1000 / 60 && n < 8) { S.sim.step(); trailRec?.record(S.sim); S.acc -= 1000 / 60; n++; }
    for (const s of S.sim.sounds) playSound(s); S.sim.sounds.length = 0;
    if (S.sim.won && !S.winShown && S.sim.t - S.sim.wonAt > 85) showWin(); // let the confetti fly first
    // a recording ends 2.5 s after the win (so the confetti is in it), or after 30 s
    if (recording && ((S.sim.won && S.sim.t - S.sim.wonAt > 150) || now - recStart > 30000)) finishRecording();
  }
  render();
  requestAnimationFrame(frame);
}

/* ---------- input ---------- */
function toWorld(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom }; }

/** hitPart, but a finger may miss by a few pixels: also look in two rings around the touch. */
function hitNear(e: PointerEvent, w, includeLocked: boolean) {
  const p = hitPart(w.x, w.y, includeLocked);
  if (p || e.pointerType !== 'touch') return p;
  const k = W / cv.getBoundingClientRect().width;
  for (const r of [8 * k, 16 * k]) for (let i = 0; i < 8; i++) { const q = hitPart(w.x + Math.cos(i * Math.PI / 4) * r, w.y + Math.sin(i * Math.PI / 4) * r, includeLocked); if (q) return q; }
  return null;
}

cv.addEventListener('pointerdown', e => {
  unlock(); if (S.mode !== 'build') return;
  const w = toWorld(e); S.mouse = w;
  if (S.pick) { const p = hitNear(e, w, false) || hitRope(w.x, w.y); if (p) togglePick(p.id); return; }
  if (S.link) {
    const p = hitNear(e, w, true);
    if (p && ok4(S.link.kind, p)) linkPick(p); else S.link = null;
    refresh(); return;
  }
  if (S.armed) {
    const p = newPart(S.armed, w.x, w.y); S.armed = null;
    if (bad(p)) playSound({ k: 'bad' }); else { snapshot(); S.placed.push(p); S.sel = p.id; playSound({ k: 'place' }); }
    refresh(); return;
  }
  const p = hitPart(w.x, w.y, false) || (hitRope(w.x, w.y) ? null : hitNear(e, w, false));
  if (p) {
    S.sel = p.id; S.drag = { part: Object.assign({}, p), orig: p, ox: w.x - p.x, oy: w.y - p.y, moved: false, isNew: false, sx: e.clientX, sy: e.clientY, slop: e.pointerType === 'touch' ? 6 : 2 };
    cv.setPointerCapture(e.pointerId);
  } else { const r = hitRope(w.x, w.y); S.sel = r ? r.id : null; }
  refresh();
});
window.addEventListener('pointermove', e => {
  const w = toWorld(e); S.mouse = w;
  if (!S.drag) return;
  const d = S.drag; d.moved = d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > d.slop;
  if (!d.moved) return; // still a tap
  d.part.x = Math.round((w.x - d.ox) / 5) * 5; d.part.y = Math.round((w.y - d.oy) / 5) * 5;
  d.inside = d.part.x >= 0 && d.part.x <= W && d.part.y >= 0 && d.part.y <= H; // the part, not the finger
  const others = S.placed.filter(q => q.id !== d.orig.id);
  d.bad = !d.inside || overlaps(d.part, allParts(L(), others)) || (!d.isNew && cablesTooLong(allParts(L(), others.concat([d.part]))));
  placeTools();
});
window.addEventListener('pointerup', () => {
  const d = S.drag; if (!d) return; S.drag = null;
  if (d.isNew) {
    if (!d.moved || !d.inside) { if (!d.moved) S.armed = d.wasArmed ? null : d.part.type; }
    else if (d.bad) playSound({ k: 'bad' });
    else { snapshot(); S.placed.push(Object.assign({}, d.part)); S.sel = d.part.id; playSound({ k: 'place' }); }
  } else if (d.moved) {
    if (d.bad) playSound({ k: 'bad' });
    else { snapshot(); Object.assign(d.orig, { x: d.part.x, y: d.part.y }); playSound({ k: 'place' }); }
  }
  refresh();
});
// the system took the touch away (a call, a gesture): put the part back where it was
window.addEventListener('pointercancel', () => { if (S.drag) { S.drag = null; refresh(); } });
$('tray').addEventListener('pointerdown', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('.card'); if (!c || S.mode !== 'build') return; unlock();
  const t = c.dataset.t!; if (left(t) <= 0) { playSound({ k: 'bad' }); return; }
  e.preventDefault();
  if (isLink(t)) return; // on click, below: a touch here may be the start of a scroll
  const wasArmed = S.armed === t;
  S.armed = null; S.link = null; S.sel = null;
  const p = newPart(t, -100, -100);
  // under a finger the part would be hidden, so it is held a little above it
  const lift = e.pointerType === 'touch' ? 44 * H / cv.getBoundingClientRect().height : 0;
  S.drag = { part: p, orig: p, ox: 0, oy: lift, moved: false, isNew: true, bad: true, wasArmed, sx: e.clientX, sy: e.clientY, slop: e.pointerType === 'touch' ? 6 : 2 };
  buildHeader(); placeTools(); // not the tray: rebuilding it under the finger would stop it from scrolling
});
$('tray').addEventListener('click', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('.card'), t = c && c.dataset.t;
  if (!t || !isLink(t) || !e.detail || S.mode !== 'build' || left(t) <= 0) return; // detail 0: the keyboard, handled below
  S.link = S.link && S.link.kind === t ? null : { kind: t, first: null }; S.armed = null; S.sel = null; refresh();
});
$('tray').addEventListener('keydown', e => {
  const c = (e.target as HTMLElement).closest<HTMLElement>('.card'); if (!c || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault();
  const t = c.dataset.t!; if (left(t) <= 0 || S.mode !== 'build') { playSound({ k: 'bad' }); return; }
  if (isLink(t)) { S.link = { kind: t, first: null }; S.kf = null; S.armed = null; refresh(); cv.focus(); say('בחר את הצד הראשון של ה' + PARTS[t].name + ': Tab כדי לעבור בין החלקים, Enter כדי לבחור, Esc לביטול.'); }
  else placeByKeyboard(t);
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
$('clear').addEventListener('click', () => { if (!S.placed.length) return; stop(true); snapshot(); S.placed = []; S.sel = null; S.trail = null; refresh(); });
/* recording a run as a video */
let recording: Recording | null = null, recStart = 0;
function finishRecording() {
  const r = recording; if (!r) return; recording = null; buildHeader();
  say('ההקלטה הסתיימה.');
  r.stop().then(({ blob, ext }) => { if (blob.size) showVideoDialog(blob, ext, L().name); });
}
$('rec').addEventListener('click', () => {
  if (recording) { finishRecording(); return; }
  if (!canRecord()) { S.toast = { text: 'הדפדפן הזה לא יודע להקליט סרטון', until: performance.now() + 2500 }; buildHeader(); return; }
  if (S.mode === 'run') stop(true);
  start(); recording = startRecording(cv); recStart = performance.now(); buildHeader();
  say('מקליט. ההקלטה תיעצר לבד אחרי שהכדור מגיע לסל.');
});
$('libbtn').addEventListener('click', () => { if (S.mode === 'run') stop(); openLibrary(host); });
$('pickgo').addEventListener('click', () => {
  if (!S.pick || !S.pick.size) { playSound({ k: 'bad' }); S.toast = { text: 'סמן לפחות חלק אחד', until: performance.now() + 2000 }; buildHeader(); return; }
  const m = loadMachines().find(q => q.id === S.machineId);
  openChallengeDialog(host, S.pick, m ? m.name : 'השלב שלי', () => { S.pick = null; });
});
$('pickno').addEventListener('click', () => { S.pick = null; refresh(); });
$('trailbtn').addEventListener('click', () => { S.showTrail = !S.showTrail; S.toast = undefined; buildHeader(); say(S.showTrail ? 'מוצג הניסיון הקודם' : 'הניסיון הקודם הוסתר'); });
let hintTimer = 0;
$('hint').addEventListener('click', () => {
  if (S.mode === 'run') stop();
  S.hintStep = Math.min(HINT_STEPS, S.hintStep + 1); S.hintNow = hintFor(L(), S.hintStep); S.hint = performance.now() + S.hintNow.ms; S.toast = undefined;
  buildHeader(); say(S.hintNow.text); clearTimeout(hintTimer); hintTimer = window.setTimeout(buildHeader, S.hintNow.ms + 50);
});
/* volume panel: effects and music */
const volp = document.createElement('div'); volp.className = 'volp'; volp.hidden = true;
const volRow = (k: string, name: string) => `<div class="vrow"><button class="btn vmute" id="v${k}m" type="button"></button><label for="v${k}">${name}</label><input type="range" dir="ltr" min="0" max="100" step="5" id="v${k}"><output id="v${k}o"></output></div>`;
volp.innerHTML = '<button class="btn" id="vall" type="button"></button>' + volRow('mus', 'מוזיקה') + volRow('sfx', 'צלילים')
  + '<label>תנועה <select id="vmot" aria-label="כמות התנועה והאפקטים"><option value="auto">לפי המכשיר</option><option value="full">מלאה</option><option value="reduced">מופחתת</option></select></label>';
$('snd').parentElement!.appendChild(volp);
const vsfx = volp.querySelector('#vsfx') as HTMLInputElement, vmus = volp.querySelector('#vmus') as HTMLInputElement;
const vmot = volp.querySelector('#vmot') as HTMLSelectElement;
const icon = (on: boolean) => `<svg viewBox="0 0 24 24" aria-hidden="true">${on ? ICON.sndOn : ICON.sndOff}</svg>`;
const showVol = () => {
  const v = getVolumes();
  for (const [k, input, name, val] of [['mus', vmus, 'המוזיקה', v.music], ['sfx', vsfx, 'הצלילים', v.sfx]] as const) {
    const on = val > 0, pct = Math.round(val * 100), btn = $('v' + k + 'm');
    input.value = String(pct); $('v' + k + 'o').textContent = on ? pct + '%' : 'כבוי';
    btn.innerHTML = icon(on); btn.title = (on ? 'השתק את ' : 'הפעל את ') + name; btn.setAttribute('aria-label', btn.title); btn.classList.toggle('off', !on);
  }
  $('vall').innerHTML = icon(!isMuted()) + `<span>${isMuted() ? 'הפעל הכול' : 'השתק הכול'}</span>`;
  vmot.value = getMotionPref();
};
const volChanged = () => { showVol(); buildHeader(); };
$('vall').addEventListener('click', () => { toggleMuteAll(); volChanged(); });
$('vmusm').addEventListener('click', () => { toggleMute('music'); volChanged(); });
$('vsfxm').addEventListener('click', () => { toggleMute('sfx'); volChanged(); playSound({ k: 'place' }); });
vmot.addEventListener('change', () => { setMotionPref(vmot.value as MotionPref); store.set('motion', vmot.value); });
setMotionPref(store.get<MotionPref>('motion', 'auto'));
vsfx.addEventListener('input', () => { setVolumes({ sfx: +vsfx.value / 100 }); volChanged(); });
vsfx.addEventListener('change', () => playSound({ k: 'place' }));
vmus.addEventListener('input', () => { setVolumes({ music: +vmus.value / 100 }); volChanged(); });
$('snd').setAttribute('aria-expanded', 'false'); $('snd').title = 'צליל ותנועה'; $('snd').setAttribute('aria-label', 'צליל ותנועה');
$('snd').addEventListener('click', e => { e.stopPropagation(); unlock(); volp.hidden = !volp.hidden; $('snd').setAttribute('aria-expanded', String(!volp.hidden)); if (!volp.hidden) showVol(); });
document.addEventListener('pointerdown', e => { if (!volp.hidden && !volp.contains(e.target as Node) && !$('snd').contains(e.target as Node)) { volp.hidden = true; $('snd').setAttribute('aria-expanded', 'false'); } });
document.addEventListener('pointerdown', unlock, { capture: true });
$('obtns').addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
  if (b.dataset.o === 'next') loadLevel(S.li + 1); else { stop(); }
});
function undo() { if (S.mode === 'run') stop(true); const h = S.hist.pop(); if (h != null) { S.placed = JSON.parse(h); S.sel = null; } refresh(); }

/** The key's Latin letter whatever the keyboard layout: with a Hebrew keyboard, by its place on the keyboard. */
function letter(e: KeyboardEvent) { return /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase(); }

window.addEventListener('keydown', e => {
  unlock();
  if ((e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('input,textarea,select')) return;
  if (document.querySelector('dialog[open]')) return; // the keys belong to the open dialog, not to the board behind it
  if (e.ctrlKey || e.metaKey) { if (letter(e) === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } return; } // other shortcuts are the browser's
  if (S.pick && document.activeElement === cv && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (S.sel) togglePick(S.sel); return; }
  if (e.key === ' ' && !((e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('button'))) { e.preventDefault(); S.mode === 'run' ? stop() : start(); return; }
  if (e.key === 'Escape') { S.armed = null; S.link = null; S.kf = null; S.sel = null; refresh(); return; }
  if (document.activeElement === cv && S.mode === 'build') {
    if (e.key === 'Tab') { if (cycle(e.shiftKey)) e.preventDefault(); return; }
    if (e.key === 'Enter' && S.link && S.kf) { const p = allBuild().find(q => q.id === S.kf); if (p) linkPick(p); refresh(); return; }
  }
  if (S.mode !== 'build' || !S.sel) return;
  const k = letter(e);
  if (k === 'q' || k === '[' || k === '/') rotateSel(-15);
  else if (k === 'e' || k === ']') rotateSel(15);
  else if (k === 'f') { const p = S.placed.find(q => q.id === S.sel); if (p && PARTS[p.type].flip) editSel(t => t.flip = !t.flip); }
  else if (k === 'delete' || k === 'backspace') { snapshot(); removePart(S.sel); refresh(); }
  else if (k.startsWith('arrow')) { e.preventDefault(); const st = e.shiftKey ? 20 : 5; const d = ({ arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] } as Record<string, number[]>)[k]; editSel(t => { t.x += d[0]; t.y += d[1]; }); }
});

/** The board keeps its 5:3 shape and must be fully visible: cap its width by the height that is left
 *  under the header, and give a side tray the board's height to scroll in (style.css, "fit"). */
const sideTray = matchMedia('(min-width:821px),(max-height:500px) and (orientation:landscape)');
function fitBoard() {
  const main = $('tray').parentElement!, board = $('board'), tray = $('tray'), side = sideTray.matches;
  const top = main.getBoundingClientRect().top + window.scrollY, frame = board.offsetHeight - cv.offsetHeight;
  const room = window.innerHeight - top - frame - (side ? 18 : tray.offsetHeight + 24);
  const min = side ? (window.innerHeight < 500 ? 260 : 420) : 280;
  main.style.setProperty('--bw', Math.round(Math.max(min, room * W / H) + board.offsetWidth - cv.offsetWidth) + 'px');
  tray.style.maxHeight = side ? board.offsetHeight + 'px' : '';
}

function resize() {
  fitBoard();
  const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(r.width * dpr); if (w && cv.width !== w) { cv.width = w; cv.height = Math.round(w * H / W); }
  placeTools();
}
const ro = new ResizeObserver(resize); ro.observe(cv);
window.addEventListener('resize', resize); document.fonts?.ready.then(resize);
S.placedBy.sandbox = repairPartIds(store.get<any[]>('sandboxDraft', []), LEVELS.find(l => l.sandbox)!.fixed.map(p => p.id));
S.placed = S.placedBy[L().id] || []; refresh(); resize(); requestAnimationFrame(frame);
/* a shared level link (#l=...) opens the level; the fragment is then removed so a reload doesn't ask again */
function checkLink() { if (isLevelLink(location.hash)) { const h = location.hash; history.replaceState(null, '', location.pathname + location.search); openSharedLink(host, h); } }
window.addEventListener('hashchange', checkLink); checkLink();
(window as unknown as { __K: unknown }).__K = S; // debug handle, as in the prototype
(window as unknown as { __render: unknown }).__render = render; // debug: draw one frame now (used by visual checks)
