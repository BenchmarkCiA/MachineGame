// PixiJS (WebGL) renderer for the Toy Workshop look.
// It keeps one Graphics object per scene item (src/render/scene.ts) and redraws an item only when
// its signature changes, so a still machine costs almost nothing per frame; moving bodies, links
// and effects are redrawn each frame. Drawing goes through PixiCtx, which replays the shared 2D
// drawing code into Pixi, so the look is the same as the canvas renderer.
// Renderers only read the simulation.
import { Application, Graphics } from 'pixi.js';
import { W } from '../sim/constants';
import { T, drawWith, iconCanvas } from './draw';
import { createJuice } from './fx';
import { PixiCtx } from './pixiCtx';
import { sceneItems } from './scene';
import type { Renderer, View } from './view';

/** True if this browser can give us a WebGL context. */
export function webglAvailable(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

export function createPixiRenderer(cv: HTMLCanvasElement): Renderer {
  const app = new Application();
  let ready = false, failed = false;
  app.init({ canvas: cv, width: cv.width, height: cv.height, resolution: 1, autoDensity: false, antialias: true, background: T.board, autoStart: false, preference: 'webgl' })
    .then(() => { app.ticker?.stop(); ready = true; })
    .catch(e => { failed = true; console.error('PixiJS failed to start', e); });

  const pctx = new PixiCtx();
  const cache = new Map<string, { g: Graphics; sig: string | null | undefined }>();
  const juice = createJuice();
  let lastScale = 0;

  return {
    frame(view: View) {
      if (!ready || failed) return;
      if (app.renderer.width !== cv.width || app.renderer.height !== cv.height) app.renderer.resize(cv.width, cv.height);
      const s = cv.width / W;
      if (s !== lastScale) { for (const c of cache.values()) c.g.destroy(); cache.clear(); lastScale = s; }

      const fx = view.mode === 'run';
      if (!fx) juice.clear();
      const shake = fx ? juice.update(view.sim) : { x: 0, y: 0 };
      app.stage.position.set(shake.x * s, shake.y * s);

      const items = sceneItems(view);
      if (fx) items.push({ key: 'juice', sig: null, draw: () => juice.draw() });
      const order: Graphics[] = [], seen = new Set<string>();
      for (const it of items) {
        let c = cache.get(it.key);
        if (!c) { c = { g: new Graphics(), sig: undefined }; cache.set(it.key, c); }
        if (it.sig === null || it.sig !== c.sig) {
          c.g.clear(); pctx.begin(c.g, s);
          drawWith(pctx as unknown as CanvasRenderingContext2D, it.draw);
          c.sig = it.sig;
        }
        seen.add(it.key); order.push(c.g);
      }
      for (const [k, c] of cache) if (!seen.has(k)) { c.g.destroy(); cache.delete(k); }
      app.stage.removeChildren();
      for (const g of order) app.stage.addChild(g);
      app.render();
    },
    icon: iconCanvas,
  };
}
