import type { Body, Vec } from '../physics/matter';

export type PartType =
  | 'ball' | 'bowling' | 'ramp' | 'trampoline' | 'cannon' | 'glove' | 'seesaw' | 'nail' | 'fan'
  | 'balloon' | 'conveyor' | 'domino' | 'scissors' | 'spikes' | 'outlet' | 'switch' | 'bulb'
  | 'magnifier' | 'gear' | 'mousewheel' | 'windmill' | 'belt' | 'cable' | 'rope' | 'wall' | 'basket';

export type LinkType = 'rope' | 'belt' | 'cable';

/** A placed or fixed part. Links (rope, belt, cable) use `a` and `b` as part ids. */
export interface Part {
  id: string;
  type: PartType;
  x: number;
  y: number;
  /** Rotation in degrees (for links: unused). */
  a?: number;
  flip?: boolean;
  len?: number;
  power?: number;
  powered?: boolean;
  on?: boolean;
  color?: string;
  locked?: boolean;
  hidden?: boolean;
  /** Walls only. */
  w?: number;
  h?: number;
  friction?: number;
}

export interface LinkPart {
  id: string;
  type: LinkType;
  a: string;
  b: string;
  locked?: boolean;
}

export type AnyPart = Part | LinkPart;

export interface Goal {
  kinds: string[];
  ids?: string[];
}

export interface Level {
  formatVersion: number;
  id: string;
  name: string;
  text: string;
  tip: string;
  sandbox?: boolean;
  floor?: boolean;
  goal: Goal;
  fixed: AnyPart[];
  inv: Partial<Record<PartType, number>>;
  sol: AnyPart[];
  /** Optional findability floor checked by the test suite (share of winning placements). */
  minFindability?: number;
  /** Made by the player (sandbox machine turned into a challenge); stored in the browser. */
  custom?: boolean;
  /** Measured share of winning placements, shown in the editor and level list. */
  findability?: number;
}

/** Bodies built for one part. */
export interface BodySet {
  bodies: Body[];
  solids: Body[];
  main: Body | null;
  pivot?: Vec;
  hub?: Vec;
}

/** Runtime record for one part inside a simulation. */
export interface PartRec extends BodySet {
  part: Part;
  main: Body;
  cool: number;
  anim: number;
  linked?: boolean;
  /** Switch: on/off. Fan: 1 or 0 from the power solve. */
  on?: boolean | number;
  running?: boolean;
  spin?: number;
  wind?: number;
  punchAt?: number;
  beam?: boolean;
  beamLen?: number;
  dir?: number;
}

export interface Rope {
  part: LinkPart;
  A: Body;
  B: Body;
  L: number;
  cut: boolean;
  burn?: number;
  burnAt?: Vec;
}

export interface LogicLink {
  part: LinkPart;
  a: string;
  b: string;
  kind: LinkType;
}

export interface Fx { k: 'pop' | 'smoke' | 'snip'; x: number; y: number; t: number }
export interface SoundEvent { k: string; v?: number; m?: string }

/** Extra per-body state the simulation attaches to Matter bodies. */
export interface BodyState {
  _popped?: boolean;
  _in?: number;
  _heat?: number;
}
export type KBody = Body & BodyState;
