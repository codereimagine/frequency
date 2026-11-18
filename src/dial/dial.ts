// src/dial/dial.ts — pure dial math, ported from the locked mock (B · Mission Control)
import type { Rhythm } from './sets';

export const SWEEP = 270;
const C = 171; // SVG centre (viewBox 0 0 342 342)

export const angleFor = (i: number, n: number): number => (n <= 1 ? 0 : -135 + (i * SWEEP) / (n - 1));

/** Channel under the fixed pointer for a knob rotation (rotation = −angle of that channel). */
export function indexAt(rot: number, n: number): number {
  if (n <= 1) return 0;
  const step = SWEEP / (n - 1);
  return Math.max(0, Math.min(n - 1, Math.round((-rot + 135) / step)));
}

/** New rotation after the finger moves from angle a0 to a1 (degrees, atan2 around the centre). */
export function turn(rot: number, a0: number, a1: number): number {
  let d = a1 - a0;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return Math.max(-135, Math.min(135, rot + d));
}

/** Which band a channel is in, and its place inside the band. Empty bands are skipped. */
export function channelOf(i: number, counts: number[]): { band: number; pos: number; of: number } {
  let left = i;
  for (let b = 0; b < counts.length; b++) {
    if (left < counts[b]) return { band: b, pos: left, of: counts[b] };
    left -= counts[b];
  }
  const last = counts.length - 1 - [...counts].reverse().findIndex((c) => c > 0);
  return { band: Math.max(0, last), pos: Math.max(0, (counts[last] ?? 1) - 1), of: counts[last] ?? 1 };
}

/** FNV-1a 32-bit hash of the station id. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export interface Sig { lobes: number; lobes2: number; phase: number; amp: number; speed: number; harm: number; env: number }

/** The channel signature: drawn from the channel's data, never its audio (spec §4). */
export function signature(o: { index: number; total: number; bitrate: number; uuid: string; rhythm: Rhythm; t: number }): Sig {
  const h = hash32(o.uuid);
  const kbps = o.bitrate > 0 ? o.bitrate : 128;
  const lobes = 3 + Math.round((o.index * 9) / Math.max(1, o.total - 1));
  return {
    lobes, lobes2: 2 * lobes + (h % 3), phase: ((h % 360) * Math.PI) / 180,
    amp: 4 + (kbps / 320) * 8, speed: o.rhythm.speed, harm: o.rhythm.harm, env: o.rhythm.env(o.t),
  };
}

export const pt = (a: number, r: number): [number, number] => {
  const t = (a * Math.PI) / 180;
  return [C + r * Math.sin(t), C - r * Math.cos(t)];
};

/** Closed SVG path for a radius function of the angle (degrees). */
export function polar(fn: (a: number) => number): string {
  let d = '';
  for (let a = 0; a <= 360; a += 4) { const [x, y] = pt(a, fn(a)); d += (a === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1); }
  return d + 'Z';
}

export function wave(g: Sig, t: number, r0: number, echo: boolean): (a: number) => number {
  return (a) => {
    const r = (a * Math.PI) / 180;
    if (echo) return r0 + g.env * g.amp * 0.35 * Math.sin(g.lobes * r + g.phase + t * g.speed - 0.9);
    return r0 + g.env * g.amp * Math.sin(g.lobes * r + g.phase + t * g.speed) + g.env * g.amp * g.harm * Math.sin(g.lobes2 * r - 1.7 * t * g.speed);
  };
}

/** SIGNAL and LEVEL needles, 0..1 (spec §4). While tuning the caller jitters them. */
export function meters(o: { playing: boolean; tuning: boolean; bitrate: number; env: number }): { signal: number; level: number } {
  const kbps = o.bitrate > 0 ? o.bitrate : 128;
  if (!o.playing) return { signal: 0.6, level: 0 };
  const round = (x: number) => Math.round(x * 1000) / 1000;
  return { signal: round(0.55 + (kbps / 320) * 0.35), level: round(o.env * (0.45 + (kbps / 320) * 0.45)) };
}

export const nextSet = (s: number): number => (s + 1) % 3;
