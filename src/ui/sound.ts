// Sound: effects and music loops, all produced by scripts/make-sounds.mjs (npm run sounds) and
// played with Howler.js. Two volumes (effects, music), saved in localStorage.
// Browsers only allow audio after a user gesture, so music starts on the first unlock().
import { Howl, Howler } from 'howler';
import type { SoundEvent } from '../sim/types';
import { store } from './storage';

const BASE = import.meta.env.BASE_URL + 'sounds/';
type Volumes = { sfx: number; music: number };

// Old saves had a single on/off switch ("sound"); off means both volumes start at zero.
const legacyOn = store.get('sound', true);
const DEFAULT: Volumes = { sfx: 0.8, music: 0.35 };
let vol: Volumes = store.get<Volumes>('volume', legacyOn ? { ...DEFAULT } : { sfx: 0, music: 0 });
let lastVol: Volumes = store.get<Volumes>('volumeBefore', { ...DEFAULT });

const sfx = new Map<string, Howl>();
function effect(name: string) {
  let h = sfx.get(name);
  if (!h) { h = new Howl({ src: [BASE + name + '.wav'], preload: true }); sfx.set(name, h); }
  return h;
}

let unlocked = false, wanted: 'levels' | 'sandbox' | null = null, music: Howl | null = null, musicKind: string | null = null;

function syncMusic() {
  if (!unlocked || !wanted || vol.music <= 0) { if (music) { music.mute(true); music.pause(); } return; }
  if (music && musicKind === wanted) { music.mute(false); music.volume(vol.music); if (!music.playing()) music.play(); return; }
  const old = music;
  if (old) { old.fade(old.volume(), 0, 600); setTimeout(() => old.unload(), 700); }
  music = new Howl({ src: ['.ogg', '.wav'].map(x => BASE + 'music-' + wanted + x), // Ogg is a tenth of the size; WAV for browsers without it (older Safari)
    loop: true, volume: 0 });
  musicKind = wanted; music.play(); music.fade(0, vol.music, 900);
}

/** Call from a user gesture (click, tap, key). Starts music and preloads the effects. */
export function unlock() {
  if (unlocked) return;
  unlocked = true;
  for (const n of ['hit', 'hit-heavy', 'boing', 'boom', 'punch', 'win', 'place', 'click', 'squeak', 'pop', 'snip', 'bad']) effect(n);
  syncMusic();
}

/** Which music loop fits the current mode. */
export function setMusic(kind: 'levels' | 'sandbox') { wanted = kind; syncMusic(); }

export function getVolumes(): Volumes { return { ...vol }; }
export function setVolumes(v: Partial<Volumes>) {
  vol = { ...vol, ...v }; store.set('volume', vol);
  syncMusic();
}
/** Mute or unmute one of the two; unmuting brings back the volume it had. */
export function toggleMute(k: keyof Volumes) { setMuted(k, vol[k] > 0); }
function setMuted(k: keyof Volumes, off: boolean) {
  if (off === (vol[k] <= 0)) return;
  if (off) { lastVol = { ...lastVol, [k]: vol[k] }; store.set('volumeBefore', lastVol); setVolumes({ [k]: 0 }); }
  else setVolumes({ [k]: lastVol[k] || DEFAULT[k] });
}
/** One tap for silence; the next brings everything back. */
export function toggleMuteAll() { const off = !isMuted(); setMuted('sfx', off); setMuted('music', off); }
export function isMuted() { return vol.sfx <= 0 && vol.music <= 0; }

function play(name: string, volume = 1, rate = 1) {
  if (vol.sfx <= 0) return;
  const h = effect(name), id = h.play();
  h.volume(Math.min(1, vol.sfx * volume), id); if (rate !== 1) h.rate(rate, id);
}

let lastHit = 0, flip = false;
export function playSound(s: SoundEvent) {
  if (!unlocked) return;
  if (s.k === 'hit') {
    const now = performance.now(); if (now - lastHit < 40) return; lastHit = now;
    const v = s.v ?? 0.5; flip = !flip; // tiny pitch alternation so repeated knocks don't sound copied
    if (s.m === 'bowling') play('hit-heavy', 0.35 + 0.65 * v, flip ? 1 : 0.94);
    else play('hit', 0.25 + 0.75 * v, (0.9 + 0.25 * v) * (flip ? 1 : 1.05));
  } else if (s.k === 'win') {
    if (music) { const m = music; m.fade(vol.music, vol.music * 0.3, 150); setTimeout(() => m.fade(m.volume(), vol.music, 900), 1600); }
    play('win');
  } else play(s.k);
}

// Keep Howler from fighting the page when the tab is hidden.
document.addEventListener('visibilitychange', () => { Howler.mute(document.hidden); });
