import type { Body, Vec } from '../physics/matter';
import type { M } from '../physics/matter';
import type { BodySet, Part, PartRec, PartType } from '../sim/types';
import type { Sim } from '../sim/sim';

export interface PartFlags {
  /** Rope endpoint. */
  anchor?: boolean;
  dynamic?: boolean;
  rotate?: boolean;
  flip?: boolean;
  /** [min, max, step] for parts with a length. */
  resize?: [number, number, number];
  /** Electric: can take a cable. */
  elec?: boolean;
  /** Rotational: can take a belt. */
  rot?: boolean;
}

/** Helpers handed to a part's `build`. */
export interface BuildKit {
  B: typeof M.Bodies;
  /** Rotation in radians. */
  a: number;
  /** -1 when flipped, else 1. */
  sx: number;
  tag: <T extends Body>(b: T, role?: string) => T;
  /** Local (part-space) point to world, honouring flip and rotation. */
  local: (lx: number, ly: number) => Vec;
  out: BodySet;
}

/** Per-step context for continuous behaviours. */
export interface StepCtx {
  dyn: Body[];
  statics: Body[];
}

export interface PartDef extends PartFlags {
  type: PartType;
  /** Hebrew display name. */
  name: string;
  /** Creates the Matter bodies. Links have no build. */
  build?: (p: Part, k: BuildKit) => void;
  /** Called when the part's trigger plate fires. */
  fire?: (rec: PartRec, sim: Sim) => void;
  /** Called every step right after collision events (glove punch, seesaw clamp). */
  tick?: (rec: PartRec, sim: Sim) => void;
  /** Continuous behaviour after the power solve (fan, magnifier, conveyor). */
  act?: (rec: PartRec, sim: Sim, ctx: StepCtx) => void;
}
