// Thin adapter around Matter.js. All simulation code reaches the physics engine through
// this module, so the engine can be swapped (for example for Rapier) in one place.
// Matter.js stays pinned at 0.19.0: every tuned mechanic and the golden traces depend on it.
import MatterLib from 'matter-js';

export const M = MatterLib;
export type Body = MatterLib.Body;
export type Engine = MatterLib.Engine;
export type Vec = { x: number; y: number };
