// What the UI asks a renderer to draw. The UI builds a View every frame; a Renderer turns it
// into pixels. Renderers read the simulation but never change it, so swapping the renderer
// (canvas now, PixiJS in phase 2) cannot change how a machine behaves.
import type { Sim } from '../sim/sim';
import type { Trail } from '../sim/trail';
import type { HintZone } from '../levels/hints';

type P = any; // part records as the UI holds them (parts and links together)
export type Pt = { x: number; y: number };

export interface BuildView {
  mode: 'build';
  /** Floor, fixed and placed parts, in draw order. */
  parts: P[];
  /** Where a link endpoint sits (part centre). */
  anchorPos: (id: string) => Pt | null;
  /** Link tool in progress: candidate endpoints pulse, the first one is highlighted. */
  /** focus: the endpoint picked with the keyboard (Tab), drawn with an extra ring. */
  link: { kind: string; first: string | null; mouse: Pt | null; targets: P[]; focus?: string | null } | null;
  /** The selected placed part, if any. */
  sel: P | null;
  /** A part being dragged: `orig` is the record in `parts` it came from. */
  drag: { part: P; orig: P; isNew: boolean; bad: boolean } | null;
  /** Parts marked to come out of a machine (sandbox → challenge). */
  marked?: P[] | null;
  /** The level's solution while the last hint step is showing. */
  hint: P[] | null;
  /** Circles of the first two hint steps. */
  zones?: HintZone[] | null;
  /** Where the balls went in the last run; `trailId` changes with every run. */
  trail?: Trail[] | null;
  trailId?: number;
}

export interface RunView {
  mode: 'run';
  sim: Sim | any;
}

export type View = BuildView | RunView;

export interface Renderer {
  /** Draw one frame. May use wall-clock time for decoration only. */
  frame(view: View): void;
  /** A tray icon for a part type, drawn once and cached by the caller. */
  icon(type: string): HTMLCanvasElement;
}
