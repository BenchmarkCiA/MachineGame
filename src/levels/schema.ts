// Level JSON format, validation and migration.
// Bump CURRENT_FORMAT whenever a part's behaviour or parameters change in a way that affects
// stored levels or saved machines, and add a step to migrate() so old data keeps working.
import { PARTS, isLink, isLinkPart } from '../parts';
import type { AnyPart, Level, PartType } from '../sim/types';

export const CURRENT_FORMAT = 1;

export class LevelError extends Error {}

/** Upgrade older level data to CURRENT_FORMAT. Each step handles one version. */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const v = typeof raw.formatVersion === 'number' ? raw.formatVersion : 0;
  if (v > CURRENT_FORMAT) throw new LevelError(`level format ${v} is newer than this game (${CURRENT_FORMAT})`);
  const out = { ...raw };
  // if (v < 2) { ...convert from 1 to 2...; out.formatVersion = 2; }
  out.formatVersion = CURRENT_FORMAT;
  return out;
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function checkPart(p: unknown, where: string, ids: Set<string>): AnyPart {
  if (!p || typeof p !== 'object') throw new LevelError(`${where}: not an object`);
  const o = p as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id) throw new LevelError(`${where}: missing id`);
  if (ids.has(o.id)) throw new LevelError(`${where}: duplicate id "${o.id}"`);
  ids.add(o.id);
  if (typeof o.type !== 'string' || !(o.type in PARTS)) throw new LevelError(`${where} (${o.id}): unknown type "${String(o.type)}"`);
  if (isLink(o.type)) {
    if (typeof o.a !== 'string' || typeof o.b !== 'string') throw new LevelError(`${where} (${o.id}): link needs a and b`);
  } else {
    if (!isNum(o.x) || !isNum(o.y)) throw new LevelError(`${where} (${o.id}): x and y must be numbers`);
    if (o.a != null && !isNum(o.a)) throw new LevelError(`${where} (${o.id}): a must be a number`);
    if (o.type === 'wall' && (!isNum(o.w) || !isNum(o.h))) throw new LevelError(`${where} (${o.id}): wall needs w and h`);
  }
  return o as unknown as AnyPart;
}

/** Validate (after migration) and return a typed level. Throws LevelError with a clear message. */
export function parseLevel(raw: unknown): Level {
  if (!raw || typeof raw !== 'object') throw new LevelError('level is not an object');
  const o = migrate(raw as Record<string, unknown>);
  for (const k of ['id', 'name', 'text', 'tip'] as const) if (typeof o[k] !== 'string') throw new LevelError(`level: ${k} must be a string`);
  const goal = o.goal as Record<string, unknown> | undefined;
  if (!goal || !Array.isArray(goal.kinds)) throw new LevelError(`level ${o.id}: goal.kinds must be a list`);
  if (goal.ids != null && !Array.isArray(goal.ids)) throw new LevelError(`level ${o.id}: goal.ids must be a list`);
  if (!Array.isArray(o.fixed) || !Array.isArray(o.sol)) throw new LevelError(`level ${o.id}: fixed and sol must be lists`);
  const fixedIds = new Set<string>();
  const fixed = o.fixed.map((p, i) => checkPart(p, `level ${o.id} fixed[${i}]`, fixedIds));
  const solIds = new Set<string>(fixedIds);
  const sol = o.sol.map((p, i) => checkPart(p, `level ${o.id} sol[${i}]`, solIds));
  const inv = o.inv as Record<string, unknown>;
  if (!inv || typeof inv !== 'object') throw new LevelError(`level ${o.id}: inv must be an object`);
  for (const [t, n] of Object.entries(inv)) {
    if (!(t in PARTS)) throw new LevelError(`level ${o.id}: inv has unknown part "${t}"`);
    if (!isNum(n) || n < 0) throw new LevelError(`level ${o.id}: inv.${t} must be a count`);
  }
  for (const list of [fixed, sol]) for (const p of list) if (isLinkPart(p)) {
    if (!solIds.has(p.a) || !solIds.has(p.b)) throw new LevelError(`level ${o.id}: link ${p.id} points at a missing part`);
  }
  return { ...(o as unknown as Level), fixed, sol, inv: inv as Level['inv'] } as Level & { inv: Partial<Record<PartType, number>> };
}
