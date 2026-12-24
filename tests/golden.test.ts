// Behaviour lock: the TypeScript simulation must reproduce the prototype's runs bit for bit.
// tests/golden/prototype-traces.json was recorded from archive/prototype/ with `npm run golden:record`.
// If you change a mechanic on purpose, this test will fail: that is expected. Re-record only
// after the change is approved, and bump the level format version if saved data is affected.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import golden from './golden/prototype-traces.json';
import old04 from './golden/levels/04-winning-punch.json';
import old06 from './golden/levels/06-seesaw.json';
import { parseLevel } from '../src/levels/schema';
import { trace } from './helpers';

// Levels redesigned since the recording: the traces lock the mechanics, so they run on the level as it was.
const ORIGINAL = new Map([old04, old06].map(l => [l.id, parseLevel(l)]));
const recorded = (li: number) => ORIGINAL.get(LEVELS[li].id) ?? LEVELS[li];

describe('golden traces from the prototype', () => {
  const byLevel = new Map<number, typeof golden.cases>();
  for (const c of golden.cases) byLevel.set(c.level, [...(byLevel.get(c.level) || []), c]);
  for (const [li, cases] of byLevel) {
    it(`${LEVELS[li].id}: ${cases.length} runs match`, () => {
      for (const c of cases) {
        const got = trace(recorded(li), c.placed as never, golden.steps, golden.every);
        expect({ name: c.name, won: got.won, wonAt: got.wonAt }).toEqual({ name: c.name, won: c.won, wonAt: c.wonAt });
        expect(got.marks, c.name).toEqual(c.marks);
      }
    });
  }
});
