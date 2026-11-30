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

export function makeChallenge(sandbox: Level, placed: AnyPart[], chosen: Iterable<string>, meta: ChallengeMeta): Level {
  const remove = removalSet(placed, chosen);
  const fixed: AnyPart[] = sandbox.fixed.map(p => ({ ...p }));
  const sol: AnyPart[] = [];
  for (const p of placed) (remove.has(p.id) ? sol : fixed).push({ ...p });
  const inv: Partial<Record<PartType, number>> = {};
  for (const p of sol) inv[p.type] = (inv[p.type] || 0) + 1;
  return parseLevel({
    formatVersion: CURRENT_FORMAT, id: meta.id, name: meta.name, text: meta.text, tip: meta.tip,
    goal: { ...sandbox.goal }, fixed, inv, sol, custom: true,
  });
}

export interface CheckResult {
  ok: boolean;
  /** Each check, in the same terms as the test suite. */
  checks: { key: 'removed' | 'empty' | 'solution' | 'overlap'; ok: boolean }[];
}

/** The same checks the test suite runs on built-in levels (tests/levels.test.ts). */
export function checkChallenge(L: Level, steps = 900): CheckResult {
  const all = allParts(L, L.sol);
  const checks: CheckResult['checks'] = [
    { key: 'removed', ok: L.sol.length > 0 },
    { key: 'empty', ok: !wins(L, [], steps) },
    { key: 'solution', ok: wins(L, L.sol, steps) },
    { key: 'overlap', ok: !L.sol.some(p => !isLink(p) && overlaps(p as Part, all)) },
  ];
  return { ok: checks.every(c => c.ok), checks };
}
