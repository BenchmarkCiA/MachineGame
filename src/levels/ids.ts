// Part ids must be unique on a board: the simulation, links, selection and the goal ball all look
// parts up by id. freshPartId gives a new part an id nothing else uses; repairPartIds fixes boards
// saved before that was enforced (ids restarted at p1 after every page load).
import { LINKS, PARTS, isLinkPart } from '../parts';
import type { AnyPart } from '../sim/types';

export function freshPartId(taken: Set<string>, from = 1): string {
  let n = from;
  while (taken.has('p' + n)) n++;
  return 'p' + n;
}

/**
 * Give every duplicate a new id; the first part with an id keeps it. `reserved` are ids already on
 * the board (the sandbox's own ball and basket). A link that named a duplicated id goes to the
 * first part with that id that can take this kind of link, which is where it was drawn.
 */
export function repairPartIds(placed: AnyPart[], reserved: Iterable<string> = []): AnyPart[] {
  const fixed = new Set(reserved), used = new Set(fixed);
  const taken = new Set([...fixed, ...placed.map(p => p.id)]);
  const byOldId = new Map<string, AnyPart[]>();
  const out = placed.map(p => {
    const q = { ...p };
    if (used.has(p.id)) { q.id = freshPartId(taken); taken.add(q.id); }
    used.add(q.id);
    byOldId.set(p.id, [...(byOldId.get(p.id) || []), q]);
    return q;
  });
  for (const l of out) if (isLinkPart(l)) {
    const end = (id: string) => {
      const same = byOldId.get(id);
      if (fixed.has(id) || !same || same.length < 2) return id;
      return (same.find(q => !isLinkPart(q) && PARTS[q.type][LINKS[l.type]]) || same[0]).id;
    };
    l.a = end(l.a); l.b = end(l.b);
  }
  return out;
}
