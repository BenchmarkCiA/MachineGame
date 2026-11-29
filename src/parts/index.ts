// Part registry. Adding a part: write its PartDef (bodies, flags, behaviour hooks), add it
// here, add a renderer and tray icon in src/render, a showcase level, and tests.
import { M } from '../physics/matter';
import type { Body } from '../physics/matter';
import { DEG, H, W, rot } from '../sim/constants';
import type { AnyPart, BodySet, LinkPart, LinkType, Level, Part, PartType } from '../sim/types';
import { ball, balloon, basket, belt, bowling, cable, domino, nail, ramp, rope, spikes, trampoline, wall } from './basic';
import { bulb, conveyor, fan, gear, magnifier, outlet, windmill } from './continuous';
import { cannon, glove, mousewheel, scissors, seesaw, switchPart } from './triggered';
import type { BuildKit, PartDef } from './types';

export type { PartDef } from './types';

/** Same key order as the prototype. */
export const PARTS: Record<PartType, PartDef> = {
  ball, bowling, ramp, trampoline, cannon, glove, seesaw, nail, fan, balloon, conveyor, domino,
  scissors, spikes, outlet, switch: switchPart, bulb, magnifier, gear, mousewheel, windmill,
  belt, cable, rope, wall, basket,
};

/** Which flag a link's endpoints need. */
export const LINKS: Record<LinkType, 'anchor' | 'rot' | 'elec'> = { rope: 'anchor', belt: 'rot', cable: 'elec' };

/** True for link types (rope, belt, cable). Accepts a type name or a part. */
export function isLink(x: string | { type: string }): boolean {
  const t = typeof x === 'string' ? x : x.type;
  return t === 'rope' || t === 'belt' || t === 'cable';
}

/** Type guard version of isLink for part records. */
export function isLinkPart(p: AnyPart): p is LinkPart {
  return isLink(p.type);
}

/** Build the Matter bodies for one part. */
export function makeBodies(p: Part): BodySet {
  const a = (p.a || 0) * DEG, sx = p.flip ? -1 : 1;
  const out: BodySet = { bodies: [], solids: [], main: null };
  const kit: BuildKit = {
    B: M.Bodies, a, sx, out,
    tag: (b, role) => { b.plugin = { pid: p.id, type: p.type, role: role || 'solid' }; return b; },
    local: (lx, ly) => { const r = rot(lx * sx, ly, a); return { x: p.x + r.x, y: p.y + r.y }; },
  };
  const def = PARTS[p.type];
  if (def && def.build) def.build(p, kit);
  return out;
}

/** True if a part sits outside the board or overlaps any other solid part (build mode). */
export function overlaps(part: Part, others: AnyPart[]): boolean {
  const mine = makeBodies(part).solids;
  let theirs: Body[] = [];
  for (const o of others) if (o.id !== part.id && !isLink(o.type)) theirs = theirs.concat(makeBodies(o as Part).solids);
  if (part.x < 10 || part.x > W - 10 || part.y < 10 || part.y > H - 10) return true;
  for (const b of mine) {
    for (const t of theirs) {
      const pa = b.parts.length > 1 ? b.parts.slice(1) : [b];
      const pb = t.parts.length > 1 ? t.parts.slice(1) : [t];
      for (const x of pa) for (const y of pb) {
        if (!M.Bounds.overlaps(x.bounds, y.bounds)) continue;
        const c = M.Collision.collides(x, y, undefined as never) as unknown as { collided: boolean; depth: number } | null;
        if (c && c.collided && c.depth > 1.5) return true;
      }
    }
  }
  return false;
}

/** Fixed parts (locked) + placed parts, with the invisible floor first. */
export function allParts(level: Pick<Level, 'fixed' | 'floor'>, placed: AnyPart[] | undefined): AnyPart[] {
  const fixed: AnyPart[] = (level.fixed || []).map(p => Object.assign({ locked: true }, p));
  const list: AnyPart[] = fixed.concat(placed || []);
  if (level.floor !== false) list.unshift({ id: '_floor', type: 'wall', x: W / 2, y: H + 10, w: W + 400, h: 40, locked: true, hidden: true });
  return list;
}
