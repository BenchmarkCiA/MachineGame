// Records "golden" simulation traces from the prototype so the TypeScript port can be
// checked for bit-exact behaviour. Run from prototype/: node tools/golden.js <out.json>
const M = require('matter-js'), K = require('../src/core.js'), LV = require('../src/levels.js');
const fs = require('fs');

const STEPS = 900, EVERY = 30;

// FNV-1a over the exact decimal representation of every dynamic body's state.
function fnv(str, h) {
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function stateHash(sim) {
  let h = 2166136261;
  for (const b of sim.bodies()) {
    if (b.isStatic) continue;
    h = fnv([b.label, b.position.x, b.position.y, b.angle, b.velocity.x, b.velocity.y, b.angularVelocity].join(','), h);
  }
  return h.toString(16);
}
function trace(L, placed) {
  const s = K.createSim(M, L, placed), marks = [];
  for (let t = 1; t <= STEPS; t++) { s.step(); if (t % EVERY === 0) marks.push(stateHash(s)); }
  return { won: s.won, wonAt: s.wonAt || null, marks };
}

// Deterministic variants around the stored solution: nudge the first non-link part.
function variants(sol) {
  const out = [];
  const i = sol.findIndex(p => !K.isLink(p.type));
  if (i < 0) return out;
  for (const dx of [-20, 0, 20]) for (const dy of [-20, 0, 20]) for (const da of [-15, 0, 15]) {
    if (!dx && !dy && !da) continue;
    const v = JSON.parse(JSON.stringify(sol));
    v[i].x += dx; v[i].y += dy; v[i].a = (v[i].a || 0) + da;
    out.push(v);
  }
  return out;
}

const cases = [];
LV.forEach((L, li) => {
  if (L.sandbox) return;
  const sets = [{ name: 'empty', placed: [] }, { name: 'solution', placed: L.sol }]
    .concat(variants(L.sol).map((v, k) => ({ name: 'variant' + k, placed: v })));
  for (const c of sets) cases.push(Object.assign({ level: li, name: c.name, placed: c.placed }, trace(L, c.placed)));
});

// Sandbox machines that exercise every part type, including ones no level uses together.
const sandboxMachines = require('./sandbox-machines.js');
const SB = LV.findIndex(L => L.sandbox);
sandboxMachines.forEach((placed, k) => cases.push(Object.assign({ level: SB, name: 'sandbox' + k, placed }, trace(LV[SB], placed))));

const out = { generatedFrom: 'prototype', steps: STEPS, every: EVERY, cases };
fs.writeFileSync(process.argv[2] || 'golden.json', JSON.stringify(out));
console.log('cases:', cases.length, 'won:', cases.filter(c => c.won).length);
