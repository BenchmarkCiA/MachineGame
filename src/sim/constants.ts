// World and tuning constants. See docs/DESIGN.md for what each number means.
export const W = 1000;
export const H = 600;
export const DEG = Math.PI / 180;
/** Balloon lift force (force units). Tuned; see docs/DECISIONS.md #8. */
export const LIFT = 0.46;
/** Maximum cable length in px. Prevents the level 12 shortcut. */
export const CABLE_MAX = 340;
/** A lit bulb within this distance powers a magnifier. */
export const LENS_RANGE = 170;
/** Fixed simulation timestep in ms (1/60 s). */
export const STEP_MS = 1000 / 60;

export function rot(x: number, y: number, a: number): { x: number; y: number } {
  const c = Math.cos(a), s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}
