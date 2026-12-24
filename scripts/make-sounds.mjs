// Produces every sound in the game from code: toy-workshop effects and two music loops.
// Output: public/sounds/*.wav (16-bit mono, 22.05 kHz). Run: npm run sounds
// Deterministic (seeded noise), so re-running gives byte-identical files. Tweak a recipe here,
// re-run, listen in the game. Nothing is sampled or downloaded: every sound is ours.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 22050;
const OUT = new URL('../public/sounds/', import.meta.url);
mkdirSync(OUT, { recursive: true });

/* ---------- building blocks ---------- */
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
const buf = sec => new Float32Array(Math.ceil(sec * SR));
const TAU = Math.PI * 2;

/** Add a voice into out at time t0 (s). f(t) frequency in Hz, env(t) amplitude, wave(phase). Wraps when loop=true. */
function voice(out, t0, dur, f, env, wave = Math.sin, loop = false) {
  let ph = 0; const n = Math.ceil(dur * SR), start = Math.round(t0 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += TAU * f(t) / SR;
    let j = start + i; if (j >= out.length) { if (!loop) break; j %= out.length; }
    out[j] += wave(ph) * env(t);
  }
}
function noiseVoice(out, t0, dur, env, color = 0.5, loop = false) {
  // color: 0 = dark (heavy low-pass), 1 = bright
  let lp = 0; const n = Math.ceil(dur * SR), start = Math.round(t0 * SR), k = 0.02 + 0.95 * color * color;
  for (let i = 0; i < n; i++) {
    lp += k * (rnd() - lp);
    let j = start + i; if (j >= out.length) { if (!loop) break; j %= out.length; }
    out[j] += lp * env(i / SR);
  }
}
const expEnv = (a, d, atk = 0.002) => t => t < atk ? a * t / atk : a * Math.exp(-(t - atk) / d);
const tri = ph => 2 / Math.PI * Math.asin(Math.sin(ph));
const sq = ph => Math.tanh(4 * Math.sin(ph)) * 0.8; // soft square
const sweep = (f0, f1, d) => t => f0 * Math.pow(f1 / f0, Math.min(1, t / d));

/** Marimba / kalimba: fundamental plus a quickly fading 4th harmonic (wooden bar). */
function marimba(out, t0, f, vol = 0.5, len = 0.9, loop = false) {
  voice(out, t0, len, () => f, expEnv(vol, len * 0.28, 0.003), Math.sin, loop);
  voice(out, t0, 0.12, () => f * 4, expEnv(vol * 0.35, 0.025, 0.001), Math.sin, loop);
  voice(out, t0, 0.05, () => f * 9.2, expEnv(vol * 0.12, 0.008, 0.0005), Math.sin, loop);
}
/** Wooden knock: a short low tone and a click. */
function knock(out, t0, f, vol) {
  voice(out, t0, 0.18, sweep(f * 1.15, f, 0.02), expEnv(vol, 0.035, 0.001), Math.sin);
  noiseVoice(out, t0, 0.03, expEnv(vol * 0.6, 0.006, 0.0005), 0.7);
}

function write(name, data, peak = 0.9) {
  let m = 0; for (const v of data) m = Math.max(m, Math.abs(v));
  const g = m > 0 ? peak / m : 1;
  // short fade in/out so nothing clicks
  const fade = Math.min(64, data.length >> 2);
  const pcm = Buffer.alloc(44 + data.length * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + data.length * 2, 4); pcm.write('WAVE', 8);
  pcm.write('fmt ', 12); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(data.length * 2, 40);
  for (let i = 0; i < data.length; i++) {
    let v = data[i] * g;
    if (!name.startsWith('music')) { if (i < fade) v *= i / fade; if (i > data.length - fade) v *= (data.length - i) / fade; }
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2);
  }
  writeFileSync(new URL(name + '.wav', OUT), pcm);
  console.log(name.padEnd(14), (pcm.length / 1024).toFixed(0).padStart(5), 'KB');
}

/* ---------- effects ---------- */
{ // light ball hits wood
  const b = buf(0.2); knock(b, 0, 520, 0.8); write('hit', b, 0.7);
}
{ // bowling ball: deep thud
  const b = buf(0.3); voice(b, 0, 0.3, sweep(120, 70, 0.08), expEnv(1, 0.07, 0.002)); noiseVoice(b, 0, 0.08, expEnv(0.5, 0.02), 0.25); write('hit-heavy', b, 0.85);
}
{ // trampoline: springy "boing" with a wobble
  const b = buf(0.45);
  voice(b, 0, 0.45, t => (170 + 380 * (1 - Math.exp(-t / 0.05))) * (1 + 0.06 * Math.sin(TAU * 22 * t) * Math.exp(-t / 0.2)), expEnv(0.9, 0.14, 0.004));
  voice(b, 0, 0.2, t => 2 * (170 + 380 * (1 - Math.exp(-t / 0.05))), expEnv(0.2, 0.05), tri);
  write('boing', b);
}
{ // toy cannon: cork pop and a soft low boom
  const b = buf(0.7);
  noiseVoice(b, 0, 0.5, expEnv(1, 0.09, 0.001), 0.35);
  voice(b, 0, 0.6, sweep(110, 38, 0.35), expEnv(0.9, 0.16, 0.003));
  voice(b, 0, 0.05, () => 900, expEnv(0.3, 0.01), tri);
  write('boom', b);
}
{ // spring glove: quick "sproing" then a padded thwack
  const b = buf(0.35);
  voice(b, 0, 0.18, t => 300 + 900 * t / 0.18 + 40 * Math.sin(TAU * 60 * t), expEnv(0.35, 0.06, 0.003), tri);
  noiseVoice(b, 0.03, 0.1, expEnv(0.9, 0.025, 0.001), 0.4);
  voice(b, 0.03, 0.12, sweep(170, 80, 0.06), expEnv(0.7, 0.03));
  write('punch', b);
}
{ // win: marimba arpeggio and a little sparkle
  const b = buf(1.6); const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => marimba(b, i * 0.11, f, 0.6, 1.0));
  marimba(b, 0.48, 1318.5, 0.35, 0.8);
  for (let i = 0; i < 6; i++) voice(b, 0.5 + i * 0.07, 0.25, () => 2093 * (1 + i * 0.12), expEnv(0.08, 0.06), Math.sin);
  write('win', b);
}
{ // placing a part: wooden block tick
  const b = buf(0.12); knock(b, 0, 880, 0.7); write('place', b, 0.6);
}
{ // switch: two-step click
  const b = buf(0.12); knock(b, 0, 1600, 0.6); knock(b, 0.035, 1100, 0.45); write('click', b, 0.6);
}
{ // mouse squeak
  const b = buf(0.32);
  voice(b, 0, 0.12, t => 1900 + 900 * Math.sin(Math.PI * t / 0.12), expEnv(0.6, 0.05, 0.01));
  voice(b, 0.15, 0.13, t => 2100 + 800 * Math.sin(Math.PI * t / 0.13), expEnv(0.5, 0.05, 0.01));
  write('squeak', b, 0.5);
}
{ // balloon pop
  const b = buf(0.25); noiseVoice(b, 0, 0.2, expEnv(1, 0.03, 0.0005), 0.95); voice(b, 0, 0.06, sweep(700, 250, 0.05), expEnv(0.4, 0.015), tri); write('pop', b, 0.8);
}
{ // scissors snip: two bright metal ticks
  const b = buf(0.16);
  for (const t0 of [0, 0.055]) { voice(b, t0, 0.06, () => 3100, expEnv(0.5, 0.012, 0.0005), Math.sin); noiseVoice(b, t0, 0.02, expEnv(0.5, 0.005), 1); }
  write('snip', b, 0.55);
}
{ // not allowed: soft low wooden bonk
  const b = buf(0.22); voice(b, 0, 0.22, sweep(220, 150, 0.1), expEnv(0.8, 0.06, 0.002), tri); write('bad', b, 0.5);
}

/* ---------- music loops ---------- */
// Toy-box loops: kalimba arpeggios, a plucked bass, a soft shaker. Notes that ring past the end
// wrap to the start, so the loop is seamless.
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
function loopTrack(name, { bpm, chords, melody, swing = 0 }) {
  const beat = 60 / bpm, bars = chords.length, len = bars * 4 * beat, b = buf(len);
  chords.forEach((ch, bar) => {
    const t = bar * 4 * beat;
    // plucked bass on beats 1 and 3
    for (const [k, off] of [[0, 0], [2, 7]]) voice(b, t + k * beat, beat * 1.6, () => midi(ch[0] - 12 + (off === 7 ? 7 : 0)), expEnv(0.5, 0.22, 0.004), tri, true);
    // kalimba arpeggio in eighths
    const arp = [ch[0], ch[1], ch[2], ch[1] + 12, ch[2], ch[1], ch[0] + 12, ch[2]];
    arp.forEach((n, i) => marimba(b, t + i * beat / 2 + (i % 2 ? swing * beat : 0), midi(n + 12), i % 4 === 0 ? 0.22 : 0.15, 0.7, true));
    // shaker on the off-beats
    for (let i = 0; i < 4; i++) noiseVoice(b, t + (i + 0.5) * beat, 0.06, expEnv(0.05, 0.015, 0.004), 0.9, true);
  });
  // melody: [bar, beat, midi, length in beats]
  for (const [bar, bt, n, l] of melody) marimba(b, (bar * 4 + bt) * beat, midi(n + 12), 0.32, Math.max(0.6, l * beat * 1.4), true);
  write(name, b, 0.6);
}
// C major: C  Am  F  G | C  Am  Dm G
const C = [60, 64, 67], Am = [57, 60, 64], F = [53, 57, 60], G = [55, 59, 62], Dm = [50, 53, 57];
loopTrack('music-levels', {
  bpm: 96, swing: 0.06, chords: [C, Am, F, G, C, Am, Dm, G],
  melody: [[0, 0, 67, 1], [0, 1.5, 69, 0.5], [0, 2, 72, 2], [1, 0, 69, 1], [1, 2, 67, 2], [2, 0, 65, 1], [2, 1, 69, 1], [2, 2, 72, 1.5], [3, 0, 71, 1], [3, 2, 67, 2],
    [4, 0, 67, 1], [4, 1.5, 69, 0.5], [4, 2, 76, 2], [5, 0, 72, 2], [5, 3, 69, 1], [6, 0, 65, 1], [6, 2, 69, 1], [6, 3, 72, 1], [7, 0, 71, 2], [7, 2, 74, 2]],
});
// G major, slower and roomier for the sandbox: G  Em  C  D
const Gs = [55, 59, 62], Em = [52, 55, 59], Cs = [48, 52, 55], D = [50, 54, 57];
loopTrack('music-sandbox', {
  bpm: 84, swing: 0.08, chords: [Gs, Em, Cs, D, Gs, Em, Cs, D],
  melody: [[0, 0, 71, 2], [0, 2, 74, 2], [1, 0, 71, 1], [1, 1, 69, 1], [1, 2, 67, 2], [2, 0, 64, 2], [2, 2, 67, 2], [3, 0, 66, 2], [3, 2, 69, 2],
    [4, 0, 74, 2], [4, 2, 76, 1], [4, 3, 74, 1], [5, 0, 71, 2], [5, 2, 67, 2], [6, 0, 69, 1], [6, 1, 71, 1], [6, 2, 72, 2], [7, 0, 69, 3]],
});

/* ---------- small copies of the music ---------- */
// Ogg Vorbis keeps the exact length, so the loops stay seamless (MP3 would add a gap).
for (const n of ['music-levels', 'music-sandbox']) {
  const f = x => fileURLToPath(new URL(n + x, OUT));
  try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f('.wav'), '-c:a', 'libvorbis', '-q:a', '3', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', f('.ogg')]); console.log(n + '.ogg written'); }
  catch (e) { console.warn('ffmpeg with libvorbis is needed for ' + n + '.ogg; the old file is kept.'); }
}
