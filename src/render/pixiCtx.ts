// A small CanvasRenderingContext2D look-alike that records into a PixiJS Graphics object, so the
// same drawing code (draw.ts, toy.ts, fx.ts, scene.ts) feeds both renderers.
// It supports what that code uses: paths (lines, arcs, ellipses, quadratic curves, rects, rounded
// rects), fill and stroke with alpha, transforms with save/restore, dashes, and convex clipping.
// Everything is flattened to polygons in device pixels, so transforms (including non-uniform
// scale) and dashes are exact; curves are sampled finely enough for the current zoom.
import type { Graphics } from 'pixi.js';

type M = [number, number, number, number, number, number]; // a b c d e f
type Sub = { pts: number[]; closed: boolean };
interface State {
  m: M; fillStyle: string; strokeStyle: string; lineWidth: number; lineCap: CanvasLineCap; lineJoin: CanvasLineJoin;
  globalAlpha: number; dash: number[]; dashOffset: number; clip: number[] | null;
}

const colorCache = new Map<string, [number, number]>();
/** '#rgb', '#rrggbb', 'rgb()', 'rgba()' → [0xRRGGBB, alpha]. */
function parseColor(c: unknown): [number, number] {
  if (typeof c !== 'string') return [0x888888, 1]; // gradients (classic look only) are not supported here
  let v = colorCache.get(c);
  if (v) return v;
  const s = c.trim();
  if (s[0] === '#') {
    const h = s.length === 4 ? s.slice(1).split('').map(x => x + x).join('') : s.slice(1, 7);
    v = [parseInt(h, 16), s.length === 9 ? parseInt(s.slice(7, 9), 16) / 255 : 1];
  } else {
    const n = s.slice(s.indexOf('(') + 1, s.indexOf(')')).split(',').map(x => parseFloat(x));
    v = [((n[0] & 255) << 16) | ((n[1] & 255) << 8) | (n[2] & 255), n.length > 3 ? n[3] : 1];
  }
  colorCache.set(c, v);
  return v;
}

/* ---------- geometry helpers ---------- */
/** Clip a polygon to a convex polygon (Sutherland–Hodgman). Both are flat [x,y,...] in the same winding-agnostic form. */
function clipPoly(pts: number[], clip: number[]): number[] {
  let out = pts;
  const n = clip.length / 2, sign = area(clip) > 0 ? 1 : -1;
  for (let i = 0; i < n && out.length >= 6; i++) {
    const ax = clip[i * 2], ay = clip[i * 2 + 1], bx = clip[((i + 1) % n) * 2], by = clip[((i + 1) % n) * 2 + 1];
    const inside = (x: number, y: number) => sign * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) >= 0;
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j += 2) {
      const px = inp[j], py = inp[j + 1], qx = inp[(j + 2) % inp.length], qy = inp[(j + 3) % inp.length];
      const pin = inside(px, py), qin = inside(qx, qy);
      if (pin) out.push(px, py);
      if (pin !== qin) {
        const d1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax), d2 = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax), t = d1 / (d1 - d2);
        out.push(px + (qx - px) * t, py + (qy - py) * t);
      }
    }
  }
  return out;
}
function area(p: number[]) { let s = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } return s / 2; }
/** Clip a segment to a convex polygon (Cyrus–Beck). Returns [x0,y0,x1,y1] or null. */
function clipSeg(x0: number, y0: number, x1: number, y1: number, clip: number[]): number[] | null {
  let t0 = 0, t1 = 1; const n = clip.length / 2, sign = area(clip) > 0 ? 1 : -1, dx = x1 - x0, dy = y1 - y0;
  for (let i = 0; i < n; i++) {
    const ax = clip[i * 2], ay = clip[i * 2 + 1], bx = clip[((i + 1) % n) * 2], by = clip[((i + 1) % n) * 2 + 1];
    const nx = -sign * (by - ay), ny = sign * (bx - ax); // inward normal
    const num = nx * (x0 - ax) + ny * (y0 - ay), den = nx * dx + ny * dy;
    if (Math.abs(den) < 1e-9) { if (num < 0) return null; continue; }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  return [x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1];
}
/** Split a polyline into dash pieces. */
function dashPolyline(pts: number[], dash: number[], offset: number): number[][] {
  const total = dash.reduce((a, b) => a + b, 0); if (total <= 0) return [pts];
  let pos = ((offset % total) + total) % total, di = 0;
  while (pos >= dash[di]) { pos -= dash[di]; di = (di + 1) % dash.length; }
  let left = dash[di] - pos, on = di % 2 === 0;
  const out: number[][] = []; let cur: number[] = on ? [pts[0], pts[1]] : [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    let x0 = pts[i], y0 = pts[i + 1]; const x1 = pts[i + 2], y1 = pts[i + 3];
    let seg = Math.hypot(x1 - x0, y1 - y0);
    while (seg > left) {
      const t = left / seg, xm = x0 + (x1 - x0) * t, ym = y0 + (y1 - y0) * t;
      if (on) { cur.push(xm, ym); out.push(cur); cur = []; } else cur = [xm, ym];
      on = !on; di = (di + 1) % dash.length; seg -= left; x0 = xm; y0 = ym; left = dash[di];
    }
    left -= seg; if (on) cur.push(x1, y1);
  }
  if (on && cur.length >= 4) out.push(cur);
  return out;
}

export class PixiCtx {
  private g!: Graphics;
  private st!: State;
  private stack: State[] = [];
  private subs: Sub[] = [];
  private cur: Sub | null = null;

  // shadows (classic look) are accepted and ignored
  shadowColor = ''; shadowBlur = 0; shadowOffsetX = 0; shadowOffsetY = 0;

  /** Start recording into g, with world units scaled by s device pixels. */
  begin(g: Graphics, s: number) {
    this.g = g; this.stack = []; this.subs = []; this.cur = null;
    this.st = { m: [s, 0, 0, s, 0, 0], fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1, dash: [], dashOffset: 0, clip: null };
  }

  /* ----- state ----- */
  get fillStyle() { return this.st.fillStyle; } set fillStyle(v: any) { this.st.fillStyle = v; }
  get strokeStyle() { return this.st.strokeStyle; } set strokeStyle(v: any) { this.st.strokeStyle = v; }
  get lineWidth() { return this.st.lineWidth; } set lineWidth(v: number) { this.st.lineWidth = v; }
  get lineCap() { return this.st.lineCap; } set lineCap(v: CanvasLineCap) { this.st.lineCap = v; }
  get lineJoin() { return this.st.lineJoin; } set lineJoin(v: CanvasLineJoin) { this.st.lineJoin = v; }
  get globalAlpha() { return this.st.globalAlpha; } set globalAlpha(v: number) { this.st.globalAlpha = v; }
  get lineDashOffset() { return this.st.dashOffset; } set lineDashOffset(v: number) { this.st.dashOffset = v; }
  setLineDash(d: number[]) { this.st.dash = d.slice(); }
  save() { this.stack.push({ ...this.st, m: [...this.st.m] as M, dash: this.st.dash.slice() }); }
  restore() { const s = this.stack.pop(); if (s) this.st = s; }

  /* ----- transforms ----- */
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number) { this.st.m = [a, b, c, d, e, f]; }
  getTransform() { const [a, b, c, d, e, f] = this.st.m; return { a, b, c, d, e, f }; }
  private mul(a: number, b: number, c: number, d: number, e: number, f: number) {
    const [A, B, C, D, E, F] = this.st.m;
    this.st.m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  }
  translate(x: number, y: number) { this.mul(1, 0, 0, 1, x, y); }
  rotate(r: number) { const c = Math.cos(r), s = Math.sin(r); this.mul(c, s, -s, c, 0, 0); }
  scale(x: number, y: number) { this.mul(x, 0, 0, y, 0, 0); }
  private tx(x: number, y: number): [number, number] { const [a, b, c, d, e, f] = this.st.m; return [a * x + c * y + e, b * x + d * y + f]; }
  private pxScale() { const [a, b, c, d] = this.st.m; return Math.sqrt(Math.abs(a * d - b * c)) || 0; }
  private steps(sweep: number, r: number) { return Math.max(6, Math.min(160, Math.ceil(Math.abs(sweep) * Math.max(1, r * this.pxScale()) / 2.5))); }

  /* ----- paths ----- */
  beginPath() { this.subs = []; this.cur = null; }
  private push(x: number, y: number) { const [X, Y] = this.tx(x, y); if (!this.cur) { this.cur = { pts: [], closed: false }; this.subs.push(this.cur); } this.cur.pts.push(X, Y); }
  moveTo(x: number, y: number) { this.cur = { pts: [], closed: false }; this.subs.push(this.cur); this.push(x, y); }
  lineTo(x: number, y: number) { this.push(x, y); }
  closePath() { if (this.cur && this.cur.pts.length) { this.cur.closed = true; const [x, y] = [this.cur.pts[0], this.cur.pts[1]]; this.cur = { pts: [], closed: false }; this.subs.push(this.cur); this.cur.pts.push(x, y); } }
  private last(): [number, number] | null { const p = this.cur && this.cur.pts; if (!p || !p.length) return null; return [p[p.length - 2], p[p.length - 1]]; }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number) {
    const l = this.last(); if (!l) { this.moveTo(cx, cy); }
    // work in device space: control and end transformed, start already transformed
    const [x0, y0] = this.last()!, [x1, y1] = this.tx(cx, cy), [x2, y2] = this.tx(x, y);
    const n = Math.max(8, Math.min(48, Math.ceil((Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1)) / 6)));
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this.cur!.pts.push(u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2); }
  }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) {
    if (!this.last()) this.moveTo(c1x, c1y);
    const [x0, y0] = this.last()!, [x1, y1] = this.tx(c1x, c1y), [x2, y2] = this.tx(c2x, c2y), [x3, y3] = this.tx(x, y);
    for (let i = 1; i <= 24; i++) { const t = i / 24, u = 1 - t; this.cur!.pts.push(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3); }
  }
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw = false) {
    let sweep = a1 - a0;
    if (!ccw && sweep < 0) sweep = sweep % (Math.PI * 2) + Math.PI * 2; if (ccw && sweep > 0) sweep = sweep % (Math.PI * 2) - Math.PI * 2;
    if (Math.abs(sweep) >= Math.PI * 2) sweep = ccw ? -Math.PI * 2 : Math.PI * 2;
    const n = this.steps(sweep, Math.max(rx, ry)), cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i <= n; i++) {
      const t = a0 + sweep * i / n, ex = Math.cos(t) * rx, ey = Math.sin(t) * ry;
      const px = x + ex * cr - ey * sr, py = y + ex * sr + ey * cr;
      if (i === 0 && !this.last()) this.moveTo(px, py); else this.push(px, py);
    }
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw = false) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
  rect(x: number, y: number, w: number, h: number) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
  roundRect(x: number, y: number, w: number, h: number, r: number | number[] = 0) {
    const rs = Array.isArray(r) ? (r.length === 1 ? [r[0], r[0], r[0], r[0]] : r.length === 2 ? [r[0], r[1], r[0], r[1]] : r.length === 3 ? [r[0], r[1], r[2], r[1]] : r) : [r, r, r, r];
    const lim = Math.min(Math.abs(w), Math.abs(h)) / 2, [tl, tr, br, bl] = rs.map(v => Math.min(v, lim));
    this.cur = null; const H = Math.PI / 2;
    this.ellipse(x + w - tr, y + tr, tr, tr, 0, -H, 0);
    this.ellipse(x + w - br, y + h - br, br, br, 0, 0, H);
    this.ellipse(x + bl, y + h - bl, bl, bl, 0, H, 2 * H);
    this.ellipse(x + tl, y + tl, tl, tl, 0, 2 * H, 3 * H);
    this.closePath();
  }
  clip() { const s = this.subs.find(q => q.pts.length >= 6); if (s) this.st.clip = s.pts.slice(); }

  /* ----- painting ----- */
  fill() {
    const [color, a] = parseColor(this.st.fillStyle), alpha = a * this.st.globalAlpha; if (alpha <= 0) return;
    for (const s of this.subs) {
      let pts = s.pts; if (pts.length < 6) continue;
      if (this.st.clip) { pts = clipPoly(pts, this.st.clip); if (pts.length < 6) continue; }
      this.g.beginPath(); this.g.poly(pts, true); this.g.fill({ color, alpha });
    }
  }
  stroke() {
    const [color, a] = parseColor(this.st.strokeStyle), alpha = a * this.st.globalAlpha; if (alpha <= 0) return;
    const width = this.st.lineWidth * this.pxScale(); if (width <= 0) return;
    const style = { width, color, alpha, cap: this.st.lineCap, join: this.st.lineJoin };
    for (const s of this.subs) {
      if (s.pts.length < 4) continue;
      const closed = s.closed;
      let pieces: number[][];
      if (this.st.dash.length) { const p = closed ? s.pts.concat(s.pts[0], s.pts[1]) : s.pts; pieces = dashPolyline(p, this.st.dash.map(d => d * this.pxScale()), this.st.dashOffset * this.pxScale()); }
      else pieces = [s.pts];
      for (let piece of pieces) {
        const whole = closed && !this.st.dash.length;
        if (this.st.clip) {
          const p = whole ? piece.concat(piece[0], piece[1]) : piece;
          for (let i = 0; i + 3 < p.length; i += 2) { const c = clipSeg(p[i], p[i + 1], p[i + 2], p[i + 3], this.st.clip); if (c) { this.g.beginPath(); this.g.poly(c, false); this.g.stroke(style); } }
          continue;
        }
        if (piece.length < 4) continue;
        this.g.beginPath(); this.g.poly(piece, whole); this.g.stroke(style);
      }
    }
  }
  fillRect(x: number, y: number, w: number, h: number) { const subs = this.subs, cur = this.cur; this.beginPath(); this.rect(x, y, w, h); this.fill(); this.subs = subs; this.cur = cur; }
  strokeRect(x: number, y: number, w: number, h: number) { const subs = this.subs, cur = this.cur; this.beginPath(); this.rect(x, y, w, h); this.stroke(); this.subs = subs; this.cur = cur; }
  // gradients are only used by the classic look, which stays on the canvas renderer
  createLinearGradient() { return { addColorStop() { /* unsupported */ } }; }
  createRadialGradient() { return { addColorStop() { /* unsupported */ } }; }
}
