import { describe, expect, it } from 'vitest';
import { CURRENT_FORMAT, LevelError, parseLevel } from '../src/levels/schema';
import { LEVELS } from '../src/levels';

const base = () => ({
  formatVersion: CURRENT_FORMAT, id: 't', name: 'n', text: 't', tip: 't', goal: { kinds: ['ball'] },
  fixed: [{ id: 'b', type: 'ball', x: 10, y: 10 }], inv: { ramp: 1 }, sol: [],
});

describe('level schema', () => {
  it('all built-in levels are at the current format', () => {
    for (const L of LEVELS) expect(L.formatVersion, L.id).toBe(CURRENT_FORMAT);
  });
  it('accepts a minimal level', () => expect(parseLevel(base()).id).toBe('t'));
  it('treats a missing version as old data and migrates it', () => {
    const { formatVersion: _v, ...old } = base();
    expect(parseLevel(old).formatVersion).toBe(CURRENT_FORMAT);
  });
  it('rejects data from a newer game', () => expect(() => parseLevel({ ...base(), formatVersion: CURRENT_FORMAT + 1 })).toThrow(LevelError));
  it('rejects unknown part types', () => expect(() => parseLevel({ ...base(), fixed: [{ id: 'x', type: 'rocket', x: 1, y: 1 }] })).toThrow(/unknown type/));
  it('rejects duplicate ids', () => expect(() => parseLevel({ ...base(), fixed: [{ id: 'b', type: 'ball', x: 1, y: 1 }, { id: 'b', type: 'ball', x: 2, y: 2 }] })).toThrow(/duplicate/));
  it('rejects links to missing parts', () => expect(() => parseLevel({ ...base(), sol: [{ id: 'r', type: 'rope', a: 'b', b: 'nope' }] })).toThrow(/missing part/));
  it('rejects walls without size', () => expect(() => parseLevel({ ...base(), fixed: [{ id: 'w', type: 'wall', x: 1, y: 1 }] })).toThrow(/w and h/));
  it('rejects unknown inventory parts', () => expect(() => parseLevel({ ...base(), inv: { laser: 1 } })).toThrow(/inv/));
});
