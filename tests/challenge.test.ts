// Sandbox machine → challenge: conversion and the checks the editor runs before saving.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { checkChallenge, makeChallenge, removalSet } from '../src/levels/challenge';
import { CURRENT_FORMAT, parseLevel } from '../src/levels/schema';
import type { Level } from '../src/sim/types';

const byId = (id: string) => LEVELS.find(L => L.id === id)!;
/** Pretend a built-in level's fixed parts are the sandbox's and its solution is the player's machine. */
const asSandbox = (L: Level): Level => ({ ...byId('sandbox'), fixed: L.fixed, goal: L.goal });
const meta = { id: 'my-test', name: 'בדיקה', text: 'טקסט', tip: 'רמז' };

describe('sandbox machine to challenge', () => {
  it('chosen parts become inventory and solution, the rest is fixed and locked', () => {
    const L7 = byId('07-chain-reaction');
    const C = makeChallenge(asSandbox(L7), L7.sol, ['s1'], meta);
    expect(C.formatVersion).toBe(CURRENT_FORMAT);
    expect(C.inv).toEqual({ trampoline: 1 });
    expect(C.sol.map(p => p.id)).toEqual(['s1']);
    expect(C.fixed.map(p => p.id)).toEqual(L7.fixed.map(p => p.id));
    expect(C.custom).toBe(true);
    expect(checkChallenge(C).ok).toBe(true);
  });

  it('a link goes with a removed end', () => {
    const L5 = byId('05-pendulum'); // nail s1, bowling s2, rope s3 between them
    expect([...removalSet(L5.sol, ['s2'])].sort()).toEqual(['s2', 's3']);
    const C = makeChallenge(asSandbox(L5), L5.sol, ['s2'], meta);
    expect(C.inv).toEqual({ bowling: 1, rope: 1 });
    expect(C.fixed.some(p => p.id === 's1')).toBe(true);
    expect(checkChallenge(C).ok).toBe(true);
  });

  it('removing nothing, or a part the machine does not need, fails the checks', () => {
    const L7 = byId('07-chain-reaction');
    const none = makeChallenge(asSandbox(L7), L7.sol, [], meta);
    expect(checkChallenge(none).checks.find(c => c.key === 'removed')!.ok).toBe(false);
    // keep the trampoline, take out a decorative extra ramp far away: the board still wins without it
    const extra = [...L7.sol, { id: 'x', type: 'ramp' as const, x: 120, y: 120, a: 0, len: 120 }];
    const C = makeChallenge(asSandbox(L7), extra, ['x'], meta);
    const r = checkChallenge(C);
    expect(r.checks.find(c => c.key === 'empty')!.ok).toBe(false);
    expect(r.ok).toBe(false);
  });

  it('a challenge survives a save and load as level JSON', () => {
    const L7 = byId('07-chain-reaction');
    const C = makeChallenge(asSandbox(L7), L7.sol, ['s1'], meta);
    expect(parseLevel(JSON.parse(JSON.stringify(C)))).toEqual(C);
  });
});

import { goalCandidates } from '../src/levels/challenge';
describe('goal ball', () => {
  const L7 = byId('07-chain-reaction');
  it('lists the fixed balls that stay, not the ones taken out', () => {
    const extra = [...L7.sol, { id: 'pb', type: 'ball' as const, x: 600, y: 100 }];
    expect(goalCandidates(asSandbox(L7), extra, ['s1']).map(p => p.id)).toEqual(['b', 's', 'pb']);
    expect(goalCandidates(asSandbox(L7), extra, ['pb']).map(p => p.id)).toEqual(['b', 's']);
  });
  it('a chosen goal ball becomes goal.ids and the level still checks out', () => {
    const C = makeChallenge(asSandbox(L7), L7.sol, ['s1'], meta, ['b']);
    expect(C.goal.ids).toEqual(['b']);
    expect(checkChallenge(C).ok).toBe(true);
  });
  it('the wrong goal ball makes the solution fail', () => {
    const C = makeChallenge(asSandbox(L7), L7.sol, ['s1'], meta, ['s']); // the blue ball never reaches the basket
    expect(checkChallenge(C).checks.find(c => c.key === 'solution')!.ok).toBe(false);
  });
  it('any-ball goal plus a ball in the inventory is flagged as a shortcut', () => {
    const SB = { ...byId('sandbox'), fixed: L7.fixed, goal: { kinds: ['ball'] } };
    const placed = [...L7.sol, { id: 'pb', type: 'ball' as const, x: 600, y: 100 }];
    const any = makeChallenge(SB, placed, ['s1', 'pb'], meta);
    expect(checkChallenge(any).checks.find(c => c.key === 'ownball')!.ok).toBe(false);
    const pinned = makeChallenge(SB, placed, ['s1', 'pb'], meta, ['b']);
    expect(checkChallenge(pinned).checks.find(c => c.key === 'ownball')!.ok).toBe(true);
  });
});
