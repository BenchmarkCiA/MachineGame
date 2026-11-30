// Share links: every built-in level survives encode → decode unchanged, and bad links are refused.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { decodeLevel, encodeLevel } from '../src/levels/share';
import { LevelError } from '../src/levels/schema';

describe('share links', () => {
  for (const L of LEVELS.filter(l => !l.sandbox)) {
    it(`${L.id} round-trips`, async () => {
      const link = await encodeLevel(L);
      expect(link.startsWith('#l=')).toBe(true);
      expect(link.length).toBeLessThan(2500); // short enough to paste anywhere
      const back = await decodeLevel(link);
      expect({ ...back, custom: undefined }).toEqual({ ...L, custom: undefined });
      expect(back.custom).toBe(true);
    });
  }
  it('drops browser-local fields', async () => {
    const L = { ...LEVELS[0], findability: 0.5 };
    expect((await decodeLevel(await encodeLevel(L))).findability).toBeUndefined();
  });
  it('refuses garbage, damaged and oversized links', async () => {
    await expect(decodeLevel('#l=')).rejects.toThrow(LevelError);
    await expect(decodeLevel('#l=<script>')).rejects.toThrow(LevelError);
    await expect(decodeLevel('#l=AAAAAAAA')).rejects.toThrow(LevelError);
    const good = await encodeLevel(LEVELS[0]);
    await expect(decodeLevel(good.slice(0, good.length - 10))).rejects.toThrow(LevelError);
    await expect(decodeLevel('#l=' + 'A'.repeat(30000))).rejects.toThrow(LevelError);
  });
  it('refuses a level that does not validate', async () => {
    const bad = { ...LEVELS[0], fixed: [{ id: 'x', type: 'rocket', x: 1, y: 1 }] };
    await expect(decodeLevel(await encodeLevel(bad as never))).rejects.toThrow(/unknown type/);
  });
});

import { levelFile, machineFile, readKontraptziaFile } from '../src/levels/files';
describe('export and import files', () => {
  const SB = LEVELS.find(l => l.sandbox)!;
  it('a level survives export → JSON → import', () => {
    const L = LEVELS.find(l => l.id === '07-chain-reaction')!;
    const r = readKontraptziaFile(JSON.parse(JSON.stringify(levelFile(L))), SB);
    expect(r.kind).toBe('level');
    if (r.kind === 'level') expect({ ...r.level, custom: undefined }).toEqual({ ...L, findability: undefined, custom: undefined });
  });
  it('a machine survives export → JSON → import', () => {
    const placed = [{ id: 'r1', type: 'ramp' as const, x: 220, y: 180, a: 20, len: 280 }, { id: 'n', type: 'nail' as const, x: 400, y: 100 }];
    const r = readKontraptziaFile(JSON.parse(JSON.stringify(machineFile('שלי', placed))), SB);
    expect(r).toEqual({ kind: 'machine', name: 'שלי', placed: placed.map(p => ({ ...p, locked: undefined })).map(({ locked: _l, ...p }) => p) });
  });
  it('refuses other files and broken machines', () => {
    expect(() => readKontraptziaFile({ hello: 1 }, SB)).toThrow(LevelError);
    expect(() => readKontraptziaFile(machineFile('x', [{ id: 'q', type: 'rocket', x: 1, y: 1 } as never]), SB)).toThrow(/unknown type/);
    expect(() => readKontraptziaFile(machineFile('x', [{ id: 'b', type: 'ball', x: 1, y: 1 }]), SB)).toThrow(/duplicate/); // clashes with the sandbox ball
  });
});
