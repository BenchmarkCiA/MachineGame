// Hints in three steps, so a stuck player can take as little help as they want:
//   1. roughly where something is missing (a wide circle, deliberately off-centre),
//   2. which part goes there (a small circle on the spot, the part named),
//   3. the full stored solution.
import { PARTS, isLink } from '../parts';
import type { Level, Part, PartType } from '../sim/types';

export const HINT_STEPS = 3;
export interface HintZone { x: number; y: number; r: number }
export interface Hint { step: number; text: string; /** null on the last step: show the solution itself */ zones: HintZone[] | null; ms: number }

/** "מסמר, כדור באולינג וחבל" */
function list(names: string[]) {
  return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' ו' + names[names.length - 1];
}

export function hintFor(level: Pick<Level, 'sol'>, step: number): Hint {
  const parts = level.sol.filter(p => !isLink(p)) as Part[];
  if (step >= HINT_STEPS) return { step: HINT_STEPS, text: 'רמז 3 מתוך 3: הפתרון המלא', zones: null, ms: 5000 };
  // only links to place (cables between fixed parts): there is no spot to circle, so say what is missing
  if (step === 1 && parts.length) {
    const near = parts.map((p, i) => {
      const x = p.x + (i % 2 ? -28 : 28), y = p.y + (i % 3 ? 20 : -20);
      return { x: Math.max(0, Math.min(1000, x)), y: Math.max(0, Math.min(590, y)), r: 95 };
    });
    return { step: 1, text: `רמז 1 מתוך 3: ${parts.length === 1 ? 'משהו חסר באזור הזה' : 'משהו חסר באזורים האלה'}`, zones: near, ms: 7000 };
  }
  const count = new Map<PartType, number>();
  for (const p of level.sol) count.set(p.type, (count.get(p.type) || 0) + 1);
  const names = [...count].map(([t, n]) => PARTS[t].name + (n > 1 ? ` ×${n}` : ''));
  return { step, text: `רמז ${step} מתוך 3: כאן צריך ${list(names)}`, zones: parts.map(p => ({ x: p.x, y: p.y, r: 42 })), ms: 7000 };
}
