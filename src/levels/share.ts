// Share a level by link: the level JSON, deflate-compressed and base64url-encoded, goes in the
// URL fragment (#l=...), so it never reaches a server. Decoding validates the level with
// parseLevel and caps the size, so a hand-made or broken link can't load anything harmful.
// Works in browsers and in Node (CompressionStream, TextEncoder, btoa/atob are global in both).
import type { Level } from '../sim/types';
import { LevelError, parseLevel } from './schema';

const PREFIX = '#l=';
/** Generous limits: real levels are a few KB. */
const MAX_LINK_CHARS = 20000, MAX_JSON_BYTES = 200000, MAX_PARTS = 400;

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  const reader = out.getReader(), parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    n += value.length; if (n > limit) { await reader.cancel(); throw new LevelError('shared level is too big'); }
    parts.push(value);
  }
  const all = new Uint8Array(n); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  return all;
}
const toB64url = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64url = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

/** Only what a player needs; drop browser-local fields. */
function shareable(L: Level) {
  const { findability: _f, ...rest } = L as Level & Record<string, unknown>;
  return rest;
}

export async function encodeLevel(L: Level): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(shareable(L)));
  return PREFIX + toB64url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Decode a "#l=..." fragment (or the part after it). Throws LevelError if it isn't a valid level. */
export async function decodeLevel(hash: string): Promise<Level> {
  const data = hash.startsWith(PREFIX) ? hash.slice(PREFIX.length) : hash;
  if (!data || data.length > MAX_LINK_CHARS || !/^[A-Za-z0-9_-]+$/.test(data)) throw new LevelError('not a level link');
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(await pipe(fromB64url(data), new DecompressionStream('deflate-raw'), MAX_JSON_BYTES))); }
  catch (e) { if (e instanceof LevelError) throw e; throw new LevelError('the link is damaged'); }
  const L = parseLevel(raw);
  if (L.fixed.length + L.sol.length > MAX_PARTS) throw new LevelError('too many parts');
  if (L.sandbox) throw new LevelError('a sandbox is not a shareable level');
  return { ...L, custom: true };
}

export const isLevelLink = (hash: string) => hash.startsWith(PREFIX);
