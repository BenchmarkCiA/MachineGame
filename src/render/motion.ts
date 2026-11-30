// Motion preference: 'auto' follows the system (prefers-reduced-motion); the player can also force
// 'full' or 'reduced' in the settings panel. Reduced means no board shake, fewer and calmer
// particles, gentler squash, no idle pulsing. Visual only; never affects the simulation.
export type MotionPref = 'auto' | 'full' | 'reduced';

let pref: MotionPref = 'auto';

export function reducedMotion(): boolean {
  if (pref === 'full') return false;
  if (pref === 'reduced') return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export function getMotionPref(): MotionPref { return pref; }
export function setMotionPref(p: MotionPref) {
  pref = p;
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('motion-reduced', reducedMotion());
}
