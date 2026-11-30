// Sandbox machine → challenge (ROADMAP phase 3, owner request).
// The player built a working machine in the sandbox. They pick parts to take out; those parts
// become the new level's inventory (inv) and their placement becomes the stored solution (sol);
// everything else becomes locked fixed parts. A link whose end is taken out is taken out too,
// because the player will have to re-attach it. No DOM here: the UI and the tests both use it.
import { allParts, isLink, isLinkPart, overlaps } from '../parts';
import { wins } from '../sim/search';
import type { AnyPart, Level, Part, PartType } from '../sim/types';
import { CURRENT_FORMAT, parseLevel } from './schema';

export interface ChallengeMeta { id: string; name: string; text: string; tip: string }

/** Ids actually taken out: the chosen ones plus every link that touches one of them. */
export function removalSet(placed: AnyPart[], chosen: Iterable<string>): Set<string> {
  const out = new Set(chosen);
  for (const p of placed) if (isLinkPart(p) && (out.has(p.a) || out.has(p.b))) out.add(p.id);
  return out;
}

/** Parts that can be the goal: balls that stay fixed (a ball the player places gets a new id). */
export function goalCandidates(sandbox: Level, placed: AnyPart[], chosen: Iterable<string>): AnyPart[] {
  const remove = removalSet(placed, chosen);
  return [...sandbox.fixed, ...placed].filter(p => (p.type === 'ball' || p.type === 'bowling') && !remove.has(p.id));
}

/** goalIds: the ball(s) that must reach the basket; empty or null means any ball counts. */
export function makeChallenge(sandbox: Level, placed: AnyPart[], chosen: Iterable<string>, meta: ChallengeMeta, goalIds?: string[] | null): Level {
  const remove = removalSet(placed, chosen);
  const fixed: AnyPart[] = sandbox.fixed.map(p => ({ ...p }));
  const sol: AnyPart[] = [];
  for (const p of placed) (remove.has(p.id) ? sol : fixed).push({ ...p });
  const inv: Partial<Record<PartType, number>> = {};
  for (const p of sol) inv[p.type] = (inv[p.type] || 0) + 1;
  return parseLevel({
    formatVersion: CURRENT_FORMAT, id: meta.id, name: meta.name, text: meta.text, tip: meta.tip,
    goal: goalIds && goalIds.length ? { kinds: [...new Set([...sandbox.goal.kinds, ...fixed.filter(p => goalIds.includes(p.id)).map(p => p.type)])], ids: [...goalIds] } : { ...sandbox.goal },
    fixed, inv, sol, custom: true,
  });
}

export interface CheckResult {
  ok: boolean;
  /** Each check, in the same terms as the test suite. */
  checks: { key: 'removed' | 'empty' | 'solution' | 'overlap' | 'ownball'; ok: boolean }[];
}

/** The same checks the test suite runs on built-in levels (tests/levels.test.ts). */
export function checkChallenge(L: Level, steps = 900): CheckResult {
  const all = allParts(L, L.sol);
  const checks: CheckResult['checks'] = [
    { key: 'removed', ok: L.sol.length > 0 },
    { key: 'empty', ok: !wins(L, [], steps) },
    { key: 'solution', ok: wins(L, L.sol, steps) },
    { key: 'overlap', ok: !L.sol.some(p => !isLink(p) && overlaps(p as Part, all)) },
    // shortcut: if any ball counts and the player gets a ball, they could drop their own ball in the basket
    { key: 'ownball', ok: !!(L.goal.ids && L.goal.ids.length) || !L.sol.some(p => L.goal.kinds.includes(p.type)) },
  ];
  return { ok: checks.every(c => c.ok), checks };
}
