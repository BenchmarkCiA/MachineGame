// Synthesised sound effects (Web Audio), ported unchanged from the prototype.
import type { SoundEvent } from '../sim/types';

let enabled = true;
export function setSoundEnabled(on: boolean) { enabled = on; }

let AC: AudioContext | null = null;
export function audio() { if (!AC) { try { AC = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d, type, vol, f2?) {
  const a = enabled && audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, vol, freq) {
  const a = enabled && audio(); if (!a) return;
  const n = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq || 800; g.gain.value = vol || 0.4;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
let lastHit = 0;
export function playSound(s: SoundEvent) {
  if (s.k === 'hit') { const now = performance.now(); if (now - lastHit < 40) return; lastHit = now; s.m === 'bowling' ? tone(90, 0.12, 'triangle', 0.25 * s.v!) : tone(320 + 200 * s.v!, 0.06, 'triangle', 0.12 * s.v!); }
  else if (s.k === 'boing') tone(180, 0.25, 'sine', 0.25, 520);
  else if (s.k === 'boom') { noise(0.5, 0.7, 500); tone(70, 0.3, 'sine', 0.4, 40); }
  else if (s.k === 'punch') { noise(0.12, 0.5, 1500); tone(140, 0.1, 'square', 0.12, 60); }
  else if (s.k === 'win') [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.18), i * 110));
  else if (s.k === 'place') tone(600, 0.05, 'triangle', 0.08);
  else if (s.k === 'click') { tone(1400, 0.03, 'square', 0.08); tone(700, 0.05, 'square', 0.05); }
  else if (s.k === 'squeak') { tone(1800, 0.12, 'sine', 0.08, 2600); setTimeout(() => tone(2000, 0.1, 'sine', 0.07, 2800), 140); }
  else if (s.k === 'pop') { noise(0.15, 0.6, 4000); tone(900, 0.08, 'square', 0.06, 300); }
  else if (s.k === 'snip') { tone(2200, 0.03, 'square', 0.06); setTimeout(() => tone(1800, 0.04, 'square', 0.06), 60); }
  else if (s.k === 'bad') tone(160, 0.12, 'square', 0.06);
}
