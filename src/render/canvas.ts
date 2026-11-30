// The canvas 2D renderer: draws every scene item every frame. Used for the classic look
// (?art=classic), when WebGL is unavailable, and with ?render=canvas.
import { W } from '../sim/constants';
import { art, T, ctx, iconCanvas, setContext } from './draw';
import { createJuice } from './fx';
import { sceneItems } from './scene';
import type { Renderer, View } from './view';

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
      for (const it of sceneItems(view)) it.draw();
      if (fx) juice.draw();
    },
    icon: iconCanvas,
  };
}
