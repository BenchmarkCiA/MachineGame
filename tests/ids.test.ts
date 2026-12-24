// Part ids stay unique, and boards saved with duplicate ids are repaired without losing parts.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { makeChallenge } from '../src/levels/challenge';
import { freshPartId, repairPartIds } from '../src/levels/ids';
import { createSim } from '../src/sim/sim';
import type { AnyPart } from '../src/sim/types';

const SB = LEVELS.find(l => l.sandbox)!;
const reserved = SB.fixed.map(p => p.id);
const unique = (ps: AnyPart[]) => new Set(ps.map(p => p.id)).size === ps.length;

describe('part ids', () => {
  it('a fresh id skips every id in use', () => {
    expect(freshPartId(new Set(['p1', 'p2', 'p4']))).toBe('p3');
    expect(freshPartId(new Set(['p1', 'p2']), 2)).toBe('p3');
  });

  // what the old bug produced: build, reload, build more
  const broken: AnyPart[] = [
    { id: 'p1', type: 'trampoline', x: 300, y: 300 },
    { id: 'p2', type: 'ball', x: 500, y: 100 },
    { id: 'p1', type: 'nail', x: 500, y: 40 },
    { id: 'p2', type: 'rope', a: 'p1', b: 'p2' },
  ];

  it('repairs duplicates, keeps every part, and leaves the first one alone', () => {
    const fixed = repairPartIds(broken, reserved);
    expect(unique(fixed)).toBe(true);
    expect(fixed.map(p => p.type)).toEqual(broken.map(p => p.type));
    expect(fixed[0].id).toBe('p1');
    expect(broken[2].id).toBe('p1'); // the input is not changed
  });
  it('sends a link to the part that can take it', () => {
    const fixed = repairPartIds(broken, reserved), rope = fixed[3] as { a: string; b: string };
    expect(fixed.find(p => p.id === rope.a)!.type).toBe('nail'); // a trampoline cannot hold a rope
    expect(fixed.find(p => p.id === rope.b)!.type).toBe('ball');
  });
  it('a repaired board simulates every part and can become a challenge', () => {
    const fixed = repairPartIds(broken, reserved);
    for (const p of fixed.filter(q => q.type !== 'rope')) expect(createSim(SB, fixed).byId[p.id]?.part.type).toBe(p.type);
    expect(() => makeChallenge(SB, fixed, ['p1'], { id: 'x', name: 'x', text: 'x', tip: '' })).not.toThrow();
  });
  it('keeps clear of the sandbox’s own parts and leaves a healthy board as it was', () => {
    expect(repairPartIds([{ id: reserved[0], type: 'ball', x: 1, y: 1 }], reserved)[0].id).not.toBe(reserved[0]);
    const ok: AnyPart[] = [{ id: 'p1', type: 'nail', x: 1, y: 1 }, { id: 'p2', type: 'rope', a: 'p1', b: reserved[0] }];
    expect(repairPartIds(ok, reserved)).toEqual(ok);
  });
});
