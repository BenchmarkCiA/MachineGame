{
const M = Matter, K = KCore, LV = KLevels, W = K.W, H = K.H, DEG = K.DEG;
const $ = id => document.getElementById(id);
const cv = $('cv'); let ctx = cv.getContext('2d');
const store = { get(k, d) { try { const v = localStorage.getItem('kontra_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('kontra_' + k, JSON.stringify(v)); } catch (e) {} } };

const S = {
  li: Math.min(store.get('level', 0), LV.length - 1), placed: [], placedBy: {}, mode: 'build', sim: null, sel: null,
  drag: null, armed: null, rope: null, link: null, hist: [], done: store.get('done', []), speed: 1, sound: store.get('sound', true),
  hint: 0, winShown: false, idn: 1, mouse: null, acc: 0, last: 0,
};
const L = () => LV[S.li];

/* ---------- sound ---------- */
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d, type, vol, f2) {
  const a = S.sound && audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, vol, freq) {
  const a = S.sound && audio(); if (!a) return;
  const n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq || 800; g.gain.value = vol || 0.4;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
let lastHit = 0;
function playSound(s) {
  if (s.k === 'hit') { const now = performance.now(); if (now - lastHit < 40) return; lastHit = now; s.m === 'bowling' ? tone(90, 0.12, 'triangle', 0.25 * s.v) : tone(320 + 200 * s.v, 0.06, 'triangle', 0.12 * s.v); }
  else if (s.k === 'boing') tone(180, 0.25, 'sine', 0.25, 520);
  else if (s.k === 'boom') { noise(0.5, 0.7, 500); tone(70, 0.3, 'sine', 0.4, 40); }
  else if (s.k === 'punch') { noise(0.12, 0.5, 1500); tone(140, 0.1, 'square', 0.12, 60); }
  else if (s.k === 'win') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.18), i * 110));
  else if (s.k === 'place') tone(600, 0.05, 'triangle', 0.08);
  else if (s.k === 'click') { tone(1400, 0.03, 'square', 0.08); tone(700, 0.05, 'square', 0.05); }
  else if (s.k === 'squeak') { tone(1800, 0.12, 'sine', 0.08, 2600); setTimeout(() => tone(2000, 0.1, 'sine', 0.07, 2800), 140); }
  else if (s.k === 'pop') { noise(0.15, 0.6, 4000); tone(900, 0.08, 'square', 0.06, 300); }
  else if (s.k === 'snip') { tone(2200, 0.03, 'square', 0.06); setTimeout(() => tone(1800, 0.04, 'square', 0.06), 60); }
  else if (s.k === 'bad') tone(160, 0.12, 'square', 0.06);
}

/* ---------- drawing ---------- */
const C = { wood: '#e3a35a', woodD: '#9c6430', woodL: '#f6c98b', steel: '#8fa3bb', steelD: '#4b5d75', red: '#ef4b4b', redD: '#a52a2a', brass: '#e9b949', ink: '#0e1a2b', acc: '#ffd23f' };
function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
function shadow(on) { if (on) { ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; } else { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; } }

function drawBall(r, a, kind, color) {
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
function hatch(w, h) {
  ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(14,26,43,.18)'; ctx.lineWidth = 2;
  for (let i = -h; i < w + h; i += 12) { ctx.beginPath(); ctx.moveTo(-w / 2 + i, -h / 2); ctx.lineTo(-w / 2 + i - h, h / 2); ctx.stroke(); }
  ctx.restore();
}
function trigger(x, y, w, pressed) {
  ctx.fillStyle = '#3b3b3b'; rrect(x - w / 2 - 2, y + 2, w + 4, 6, 2); ctx.fill();
  ctx.fillStyle = pressed ? '#c99a00' : C.acc; rrect(x - w / 2, y - (pressed ? -1 : 3), w, 6, 3); ctx.fill();
}

// st: {a (radians) override, plank, anim, cool}
function drawPart(p, st) {
  st = st || {};
  const a = st.a != null ? st.a : (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
  ctx.save(); ctx.translate(st.x != null ? st.x : p.x, st.y != null ? st.y : p.y);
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
      trigger(-8, -24, 32, st.cool > 0);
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
      trigger(-4, -25, 28, st.cool > 0);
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
      trigger(-2, -20, 26, st.cool > 0);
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
function drawRope(ax, ay, bx, by, L) {
  const d = Math.hypot(bx - ax, by - ay), sag = L && L > d ? Math.sqrt(L * L - d * d) * 0.55 : 0;
  const mx = (ax + bx) / 2, my = (ay + by) / 2 + sag;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7a5a33'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
  ctx.strokeStyle = '#d8b07a'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke(); ctx.setLineDash([]);
}
const ok4 = (kind, p) => !!(K.PARTS[p.type] && K.PARTS[p.type][K.LINKS[kind]]);
const PR = { gear: 11, mousewheel: 12, windmill: 9, conveyor: 7, fan: 8 };
function drawLink(kind, a, b, pa, pb, L, moving) {
  if (kind === 'rope') return drawRope(a.x, a.y, b.x, b.y, L);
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
function beamPreview(p, parts) {
  const a = (p.a || 0) * DEG, d = K.rot(p.flip ? -1 : 1, 0, a);
  let bodies = [];
  for (const q of parts) if (q.id !== p.id && !K.isLink(q.type)) bodies = bodies.concat(K.makeBodies(M, q).bodies.filter(b => b.isStatic && !b.isSensor));
  let len = 340;
  for (let l = 14; l <= 340; l += 6) if (M.Query.point(bodies, { x: p.x + d.x * l, y: p.y + d.y * l }).length) { len = l; break; }
  const near = parts.some(q => q.type === 'bulb' && Math.hypot(q.x - p.x, q.y - p.y) <= K.LENS_RANGE);
  ctx.strokeStyle = near ? 'rgba(255,200,80,.85)' : 'rgba(200,210,225,.45)'; ctx.lineWidth = 2; ctx.setLineDash([7, 6]);
  ctx.beginPath(); ctx.moveTo(p.x + d.x * 12, p.y + d.y * 12); ctx.lineTo(p.x + d.x * len, p.y + d.y * len); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(p.x + d.x * len, p.y + d.y * len, 4, 0, 7); ctx.fill();
}
function bulbRanges(parts) {
  ctx.strokeStyle = 'rgba(255,220,120,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
  for (const q of parts) if (q.type === 'bulb') { ctx.beginPath(); ctx.arc(q.x, q.y, K.LENS_RANGE, 0, 7); ctx.stroke(); }
  ctx.setLineDash([]);
}
function outline(p, color, width) {
  const mb = K.makeBodies(M, p);
  ctx.strokeStyle = color; ctx.lineWidth = width || 2.5; ctx.setLineDash([6, 4]);
  for (const b of mb.bodies) for (const pt of (b.parts.length > 1 ? b.parts.slice(1) : [b])) {
    ctx.beginPath(); pt.vertices.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)); ctx.closePath(); ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawBg(build) {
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

function anchorPos(id) {
  if (S.mode === 'run' && S.sim && S.sim.byId[id]) { const b = S.sim.byId[id].main; return { x: b.position.x, y: b.position.y }; }
  const p = allBuild().find(q => q.id === id); return p ? { x: p.x, y: p.y } : null;
}
function allBuild() { return K.allParts(L(), S.placed); }

function render() {
  const s = cv.width / W; ctx.setTransform(s, 0, 0, s, 0, 0);
  const build = S.mode === 'build';
  drawBg(build);
  if (build) {
    const parts = allBuild();
    const tp = id => (parts.find(q => q.id === id) || {}).type;
    for (const p of parts) if (p.type === 'belt') { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) drawLink('belt', a, b, tp(p.a), tp(p.b)); }
    for (const p of parts) if (!K.isLink(p.type)) drawPart(p);
    const gs = parts.filter(p => p.type === 'gear');
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) { const d = Math.hypot(gs[i].x - gs[j].x, gs[i].y - gs[j].y); if (d >= 46 && d <= 60) { ctx.fillStyle = C.acc; ctx.beginPath(); ctx.arc((gs[i].x + gs[j].x) / 2, (gs[i].y + gs[j].y) / 2, 4, 0, 7); ctx.fill(); } }
    for (const p of parts) if (K.isLink(p.type) && p.type !== 'belt') { const a = anchorPos(p.a), b = anchorPos(p.b); if (a && b) drawLink(p.type, a, b, tp(p.a), tp(p.b)); }
    if (S.link) {
      const t = performance.now() / 300;
      for (const p of parts) if (ok4(S.link.kind, p)) {
        ctx.strokeStyle = p.id === S.link.first ? C.acc : `rgba(255,210,63,${0.45 + 0.35 * Math.sin(t)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.type === 'nail' ? 14 : p.type === 'ball' ? 22 : p.type === 'mousewheel' || p.type === 'conveyor' ? 38 : 30, 0, 7); ctx.stroke();
      }
      if (S.link.first && S.mouse) { const a = anchorPos(S.link.first); ctx.globalAlpha = .6;
        if (S.link.kind === 'cable' && Math.hypot(a.x - S.mouse.x, a.y - S.mouse.y) > K.CABLE_MAX) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(S.mouse.x, S.mouse.y); ctx.stroke(); ctx.setLineDash([]); }
        else drawLink(S.link.kind, a, S.mouse, tp(S.link.first), null);
        if (S.link.kind === 'cable') { ctx.strokeStyle = 'rgba(232,116,59,.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(a.x, a.y, K.CABLE_MAX, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
        ctx.globalAlpha = 1; }
    }
    for (const p of parts) if (p.type === 'magnifier' && !(S.drag && S.drag.orig === p && !S.drag.isNew)) beamPreview(p, parts);
    const selP = S.placed.find(q => q.id === S.sel);
    if ((selP && selP.type === 'magnifier') || (S.drag && S.drag.part.type === 'magnifier')) bulbRanges(parts);
    if (S.sel) { const p = selP; if (p && !K.isLink(p.type)) outline(p, C.acc); }
    if (S.drag) { if (S.drag.part.type === 'magnifier' && S.drag.part.x > 0) beamPreview(S.drag.part, parts.filter(q => q.id !== S.drag.orig.id)); drawPart(S.drag.part); outline(S.drag.part, S.drag.bad ? '#ff5a5a' : C.acc, 3); }
    if (S.hint > performance.now()) { ctx.globalAlpha = .55; for (const p of L().sol) { if (K.isLink(p.type)) { const a = L().sol.find(q => q.id === p.a) || anchorPos(p.a), b = L().sol.find(q => q.id === p.b) || anchorPos(p.b); if (a && b) drawLink(p.type, a, b); } else { drawPart(p); outline(p, '#7fffd4', 2); } } ctx.globalAlpha = 1; }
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
  const p = { id: 'p' + (S.idn++), type, x: Math.round(x / 5) * 5, y: Math.round(y / 5) * 5, a: 0 };
  if (type === 'ramp') p.len = 200;
  return p;
}
function bad(p) { return K.overlaps(M, p, allBuild()); }
function cablesTooLong(parts) {
  const by = {}; for (const q of parts) by[q.id] = q;
  return parts.some(c => c.type === 'cable' && by[c.a] && by[c.b] && Math.hypot(by[c.a].x - by[c.b].x, by[c.a].y - by[c.b].y) > K.CABLE_MAX);
}
function hitPart(x, y, includeLocked) {
  const parts = includeLocked ? allBuild() : S.placed;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; if (K.isLink(p.type) || p.hidden) continue;
    if (p.type === 'nail' && Math.hypot(x - p.x, y - p.y) < 16) return p;
    if ((p.type === 'ball' || p.type === 'bowling') && Math.hypot(x - p.x, y - p.y) < (p.type === 'ball' ? 22 : 27)) return p;
    for (const b of K.makeBodies(M, p).bodies) for (const pt of (b.parts.length > 1 ? b.parts.slice(1) : [b])) if (M.Vertices.contains(pt.vertices, { x, y })) return p;
  }
  return null;
}
function hitRope(x, y) {
  for (const p of S.placed) if (K.isLink(p.type)) {
    const a = anchorPos(p.a), b = anchorPos(p.b); if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(a.x + dx * t - x, a.y + dy * t - y) < 9) return p;
  }
  return null;
}
function removePart(id) {
  S.placed = S.placed.filter(p => p.id !== id && !(K.isLink(p.type) && (p.a === id || p.b === id)));
  if (S.sel === id) S.sel = null;
}

/* ---------- UI build ---------- */
const ICON = {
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
const ORDER = ['ramp', 'trampoline', 'ball', 'bowling', 'cannon', 'glove', 'seesaw', 'nail', 'rope', 'fan', 'balloon', 'conveyor', 'domino', 'scissors', 'spikes', 'outlet', 'switch', 'cable', 'bulb', 'magnifier', 'gear', 'belt', 'mousewheel', 'windmill'];
const iconCache = {};

function buildLevels() {
  $('levels').innerHTML = LV.map((l, i) => `<button class="lv${S.done.includes(i) ? ' done' : ''}${i === S.li ? ' cur' : ''}" data-i="${i}" title="${l.name}" aria-label="שלב ${i + 1}: ${l.name}">${l.sandbox ? '∞' : i + 1}</button>`).join('');
}
function buildTray() {
  const types = ORDER.filter(t => L().inv[t]);
  const tray = $('tray'); tray.innerHTML = '<div class="lbl">החלקים שלך</div>';
  const many = types.length > 8; tray.classList.toggle('many', many); tray.parentElement.classList.toggle('many', many);
  for (const t of types) {
    const n = left(t), d = document.createElement('button');
    d.className = 'card' + (n <= 0 ? ' empty' : '') + (S.armed === t || (S.link && S.link.kind === t) ? ' armed' : '');
    d.dataset.t = t; d.setAttribute('aria-label', K.PARTS[t].name + ', נשארו ' + n);
    d.innerHTML = `<span class="c">${L().inv[t] > 50 ? '∞' : n}</span><span class="n">${K.PARTS[t].name}</span>`;
    const ic = iconCache[t] || (iconCache[t] = iconCanvas(t));
    const c = document.createElement('canvas'); c.width = ic.width; c.height = ic.height; c.getContext('2d').drawImage(ic, 0, 0);
    d.insertBefore(c, d.lastChild);
    tray.appendChild(d);
  }
}
function iconCanvas(t) {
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
let ctxStack = [];
function drawWith(nc, fn) { ctxStack.push(ctx); ctx = nc; try { fn(); } finally { ctx = ctxStack.pop(); } }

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
  else if (S.armed) { bn.style.display = 'block'; bn.textContent = 'הקש על הלוח כדי להניח: ' + K.PARTS[S.armed].name; }
  else bn.style.display = 'none';
}
function refresh() { buildLevels(); buildTray(); buildHeader(); placeTools(); }

function placeTools() {
  const el = $('ptools'), p = S.mode === 'build' && !S.drag && S.placed.find(q => q.id === S.sel);
  if (!p) { el.style.display = 'none'; return; }
  const def = K.PARTS[p.type], b = [];
  if (!K.isLink(p.type)) {
    if (def.rotate) b.push(['ccw', 'סובב שמאלה'], ['cw', 'סובב ימינה']);
    if (def.flip) b.push(['flip', 'הפוך כיוון']);
    if (def.resize) b.push(['minus', 'קצר'], ['plus', 'הארך']);
  }
  b.push(['del', 'מחק']);
  el.innerHTML = b.map(([k, t]) => `<button data-k="${k}" title="${t}" aria-label="${t}" class="${k === 'del' ? 'del' : ''}">${ICON[k]}</button>`).join('');
  let x = p.x, y = p.y;
  if (K.isLink(p.type)) { const a = anchorPos(p.a), c = anchorPos(p.b); x = (a.x + c.x) / 2; y = (a.y + c.y) / 2; }
  else { const mb = K.makeBodies(M, p); y = Math.min(...mb.bodies.map(q => q.bounds.min.y)); }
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
  S.sim = K.createSim(M, L(), S.placed); S.mode = 'run'; S.winShown = false; S.acc = 0; S.last = performance.now();
  refresh();
}
function stop(silent) { S.mode = 'build'; S.sim = null; $('over').style.display = 'none'; if (!silent) refresh(); }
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
        const fa = allBuild().find(q => q.id === f), far = kind === 'cable' && Math.hypot(fa.x - p.x, fa.y - p.y) > K.CABLE_MAX;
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
  d.bad = !w.inside || K.overlaps(M, d.part, K.allParts(L(), others)) || (!d.isNew && cablesTooLong(K.allParts(L(), others.concat([d.part]))));
  placeTools();
});
window.addEventListener('pointerup', e => {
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
  const c = e.target.closest('.card'); if (!c || S.mode !== 'build') return; audio();
  const t = c.dataset.t; if (left(t) <= 0) { playSound({ k: 'bad' }); return; }
  e.preventDefault();
  if (K.isLink(t)) { S.link = S.link && S.link.kind === t ? null : { kind: t, first: null }; S.armed = null; S.sel = null; refresh(); return; }
  if (S.armed === t) { S.armed = null; refresh(); return; }
  S.armed = null; S.link = null; S.sel = null;
  const p = newPart(t, -100, -100);
  S.drag = { part: p, orig: p, ox: 0, oy: 0, moved: false, isNew: true, bad: true };
  refresh();
});
$('tray').addEventListener('keydown', e => {
  const c = e.target.closest('.card'); if (!c || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault();
  const t = c.dataset.t; if (left(t) <= 0 || S.mode !== 'build') return;
  if (K.isLink(t)) S.link = { kind: t, first: null }; else S.armed = t; refresh();
});
cv.addEventListener('wheel', e => {
  const p = S.mode === 'build' && S.placed.find(q => q.id === S.sel);
  if (!p || !K.PARTS[p.type].rotate) return; e.preventDefault(); rotateSel(e.deltaY > 0 ? 15 : -15);
}, { passive: false });

function rotateSel(da) {
  const p = S.placed.find(q => q.id === S.sel); if (!p || !K.PARTS[p.type].rotate) return;
  const t = Object.assign({}, p, { a: ((p.a || 0) + da + 540) % 360 - 180 });
  if (p.type === 'seesaw') t.a = Math.max(-24, Math.min(24, (p.a || 0) + (da > 0 ? 12 : -12)));
  if (!K.overlaps(M, t, K.allParts(L(), S.placed.filter(q => q.id !== p.id)))) { snapshot(); p.a = t.a; } else playSound({ k: 'bad' });
  refresh();
}
function editSel(fn) {
  const p = S.placed.find(q => q.id === S.sel); if (!p) return;
  const t = Object.assign({}, p); fn(t);
  const rest = S.placed.filter(q => q.id !== p.id);
  if (!K.overlaps(M, t, K.allParts(L(), rest)) && !cablesTooLong(K.allParts(L(), rest.concat([t])))) { snapshot(); Object.assign(p, t); } else playSound({ k: 'bad' });
  refresh();
}
$('ptools').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k;
  if (k === 'ccw') rotateSel(-15); else if (k === 'cw') rotateSel(15);
  else if (k === 'flip') editSel(t => t.flip = !t.flip);
  else if (k === 'minus') editSel(t => t.len = Math.max(80, (t.len || 160) - 40));
  else if (k === 'plus') editSel(t => t.len = Math.min(280, (t.len || 160) + 40));
  else if (k === 'del') { snapshot(); removePart(S.sel); refresh(); }
});
$('ptools').addEventListener('pointerdown', e => e.stopPropagation());

$('levels').addEventListener('click', e => { const b = e.target.closest('.lv'); if (b) loadLevel(+b.dataset.i); });
$('play').addEventListener('click', () => S.mode === 'run' ? stop() : start());
$('speed').addEventListener('click', () => { S.speed = S.speed === 1 ? 2 : 1; buildHeader(); });
$('undo').addEventListener('click', undo);
$('clear').addEventListener('click', () => { if (!S.placed.length) return; stop(true); snapshot(); S.placed = []; S.sel = null; refresh(); });
$('hint').addEventListener('click', () => { if (S.mode === 'run') stop(); S.hint = performance.now() + 3500; });
$('snd').addEventListener('click', () => { S.sound = !S.sound; store.set('sound', S.sound); buildHeader(); });
$('obtns').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.o === 'next') loadLevel(S.li + 1); else { stop(); }
});
function undo() { if (S.mode === 'run') stop(true); const h = S.hist.pop(); if (h != null) { S.placed = JSON.parse(h); S.sel = null; } refresh(); }

window.addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.key === ' ' && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); S.mode === 'run' ? stop() : start(); return; }
  if (e.key === 'Escape') { S.armed = null; S.link = null; S.sel = null; refresh(); return; }
  if (S.mode !== 'build' || !S.sel) return;
  const k = e.key.toLowerCase();
  if (k === 'q' || k === '[' || k === '/') rotateSel(-15);
  else if (k === 'e' || k === ']' || k === 'ק') rotateSel(15);
  else if (k === 'f' || k === 'כ') { const p = S.placed.find(q => q.id === S.sel); if (p && K.PARTS[p.type].flip) editSel(t => t.flip = !t.flip); }
  else if (k === 'delete' || k === 'backspace') { snapshot(); removePart(S.sel); refresh(); }
  else if (k.startsWith('arrow')) { e.preventDefault(); const st = e.shiftKey ? 20 : 5; const d = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k]; editSel(t => { t.x += d[0]; t.y += d[1]; }); }
});

function resize() {
  const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(r.width * dpr); if (w && cv.width !== w) { cv.width = w; cv.height = Math.round(w * H / W); }
  placeTools();
}
const ro = new ResizeObserver(resize); ro.observe(cv);
S.placed = []; refresh(); resize(); requestAnimationFrame(frame);
window.__K = S;
}
