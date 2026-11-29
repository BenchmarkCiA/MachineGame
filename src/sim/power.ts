// Power solve, run every step. Electricity: BFS from outlets over cables; a switch that is
// off receives power but does not pass it on. Rotation: BFS from running sources (mouse
// wheels, windmills) over belts (same direction) and meshed gears (opposite direction).
import type { LogicLink, PartRec } from './types';

export function gearMesh(byId: Record<string, PartRec>): [string, string][] {
  const gears = Object.values(byId).filter(r => r.part.type === 'gear');
  const mesh: [string, string][] = [];
  for (let i = 0; i < gears.length; i++) for (let j = i + 1; j < gears.length; j++) {
    const d = Math.hypot(gears[i].part.x - gears[j].part.x, gears[i].part.y - gears[j].part.y);
    if (d >= 46 && d <= 60) mesh.push([gears[i].part.id, gears[j].part.id]);
  }
  return mesh;
}

export function solvePower(byId: Record<string, PartRec>, links: LogicLink[], mesh: [string, string][]) {
  const elec = new Set<string>(), rotm = new Map<string, number>();
  for (const id in byId) {
    const r = byId[id];
    if (r.part.type === 'mousewheel' && r.running) rotm.set(id, 1);
    if (r.part.type === 'windmill' && r.wind! > 0) rotm.set(id, 1);
  }
  const q = Object.keys(byId).filter(id => byId[id].part.type === 'outlet');
  q.forEach(id => elec.add(id));
  while (q.length) {
    const id = q.shift()!, r = byId[id];
    if (r.part.type === 'switch' && !r.on) continue;
    for (const l of links) if (l.kind === 'cable' && (l.a === id || l.b === id)) {
      const o = l.a === id ? l.b : l.a; if (!elec.has(o)) { elec.add(o); q.push(o); }
    }
  }
  const rq = [...rotm.keys()];
  while (rq.length) {
    const id = rq.shift()!, d = rotm.get(id)!;
    for (const l of links) if (l.kind === 'belt' && (l.a === id || l.b === id)) { const o = l.a === id ? l.b : l.a; if (!rotm.has(o)) { rotm.set(o, d); rq.push(o); } }
    for (const [a, b] of mesh) if (a === id || b === id) { const o = a === id ? b : a; if (!rotm.has(o)) { rotm.set(o, -d); rq.push(o); } }
  }
  for (const id in byId) {
    const r = byId[id], t = r.part.type;
    if (t === 'gear' || t === 'mousewheel' || t === 'windmill' || t === 'conveyor' || t === 'fan') r.spin = (r.spin || 0) + (rotm.get(id) || 0) * 0.08;
    if (r.wind! > 0) r.wind!--;
  }
  return { elec, rotm };
}
