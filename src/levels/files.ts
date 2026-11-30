// Export / import files: a level or a sandbox machine as JSON ("*.kontraptzia.json").
// readKontraptziaFile validates everything with parseLevel before anything is saved.
import type { AnyPart, Level } from '../sim/types';
import { CURRENT_FORMAT, LevelError, parseLevel } from './schema';

export type FileData =
  | { kind: 'kontraptzia-level'; level: Level }
  | { kind: 'kontraptzia-machine'; machine: { name: string; formatVersion: number; placed: AnyPart[] } };

export const levelFile = (level: Level): FileData => ({ kind: 'kontraptzia-level', level: { ...level, findability: undefined } });
export const machineFile = (name: string, placed: AnyPart[]): FileData => ({ kind: 'kontraptzia-machine', machine: { name, formatVersion: CURRENT_FORMAT, placed } });

export type ReadResult = { kind: 'level'; level: Level } | { kind: 'machine'; name: string; placed: AnyPart[] };

/** Parse and validate a file's JSON. `sandbox` is the sandbox level, used to check a machine's parts. */
export function readKontraptziaFile(o: unknown, sandbox: Level): ReadResult {
  const f = o as Record<string, any>;
  if (f && f.kind === 'kontraptzia-level') return { kind: 'level', level: { ...parseLevel(f.level), custom: true } };
  if (f && f.kind === 'kontraptzia-machine' && f.machine && Array.isArray(f.machine.placed)) {
    if (f.machine.placed.length > 400) throw new LevelError('too many parts');
    // load the parts as a level on the sandbox board: same validation as any level
    const L = parseLevel({ ...sandbox, id: 'import-check', sandbox: false, formatVersion: f.machine.formatVersion ?? CURRENT_FORMAT, fixed: sandbox.fixed.concat(f.machine.placed), sol: [] });
    const fixedIds = new Set(sandbox.fixed.map(p => p.id));
    return { kind: 'machine', name: String(f.machine.name || 'מכונה מיובאת').slice(0, 40), placed: L.fixed.filter(p => !fixedIds.has(p.id)) };
  }
  throw new LevelError('not a Kontraptzia file');
}
