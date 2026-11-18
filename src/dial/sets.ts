// src/dial/sets.ts — the three BAND switch sets. SET 1 colours and rhythms are LOCKED (spec §2, §4).
// SET 2 and SET 3: colours and rhythms for rock/pop/hip-hop/country/electronic and soul/reggae/latin/blues/lo-fi.
export interface Rhythm { speed: number; harm: number; env: (t: number) => number }
export interface Band { id: string; label: string; color: string; nums: string[]; rhythm: Rhythm }

const FM = ['88', '92', '96', '100', '104', '108'];
const AM = ['550', '700', '900', '1100', '1300', '1600'];
const sin2 = (x: number) => Math.sin(x) ** 2;

export const BAND_SETS: Band[][] = [
  [ // SET 1 — locked
    { id: 'jazz', label: 'JAZZ', color: '#c08bff', nums: FM, rhythm: { speed: 0.35, harm: 0.45, env: (t) => 0.55 + 0.45 * sin2(0.9 * t) } },
    { id: 'news', label: 'NEWS', color: '#ffb347', nums: AM, rhythm: { speed: 0.22, harm: 0.15, env: () => 0.85 } },
    { id: 'classical', label: 'CLASS', color: '#6dffa6', nums: FM, rhythm: { speed: 0.16, harm: 0.30, env: (t) => 0.6 + 0.4 * Math.sin(0.12 * t) } },
    { id: 'ambient', label: 'AMBNT', color: '#5fe6ff', nums: AM, rhythm: { speed: 0.06, harm: 0, env: (t) => 0.75 + 0.25 * Math.sin(0.05 * t) } },
    { id: 'talk', label: 'TALK', color: '#ff6bd6', nums: FM, rhythm: { speed: 0.30, harm: 0.25, env: (t) => (Math.abs(Math.sin(1.3 * t)) > 0.35 ? 0.95 : 0.25) } },
  ],
  [ // SET 2 — proposed (Gate C)
    { id: 'rock', label: 'ROCK', color: '#ff8a3d', nums: FM, rhythm: { speed: 0.40, harm: 0.50, env: (t) => 0.7 + 0.3 * Math.abs(Math.sin(1.6 * t)) } },
    { id: 'pop', label: 'POP', color: '#ff6bd6', nums: AM, rhythm: { speed: 0.32, harm: 0.30, env: (t) => 0.6 + 0.4 * sin2(1.2 * t) } },
    { id: 'hiphop', label: 'HIP-HOP', color: '#ffe066', nums: FM, rhythm: { speed: 0.28, harm: 0.35, env: (t) => (Math.abs(Math.sin(1.1 * t)) > 0.5 ? 0.95 : 0.45) } },
    { id: 'country', label: 'CNTRY', color: '#c8f56b', nums: AM, rhythm: { speed: 0.20, harm: 0.25, env: (t) => 0.65 + 0.35 * sin2(0.6 * t) } },
    { id: 'electronic', label: 'ELECT', color: '#5fe6ff', nums: FM, rhythm: { speed: 0.50, harm: 0.55, env: (t) => (Math.sin(2 * t) > 0 ? 0.9 : 0.55) } },
  ],
  [ // SET 3 — proposed (Gate C)
    { id: 'soul', label: 'SOUL', color: '#ffb347', nums: FM, rhythm: { speed: 0.26, harm: 0.40, env: (t) => 0.6 + 0.4 * sin2(0.7 * t) } },
    { id: 'reggae', label: 'REGGAE', color: '#6dffa6', nums: AM, rhythm: { speed: 0.24, harm: 0.30, env: (t) => (Math.sin(t) > 0.2 ? 0.95 : 0.4) } },
    { id: 'latin', label: 'LATIN', color: '#ff6b8b', nums: FM, rhythm: { speed: 0.38, harm: 0.45, env: (t) => 0.65 + 0.35 * Math.abs(Math.sin(1.5 * t)) } },
    { id: 'blues', label: 'BLUES', color: '#6d9bff', nums: AM, rhythm: { speed: 0.14, harm: 0.35, env: (t) => 0.55 + 0.45 * sin2(0.4 * t) } },
    { id: 'lofi', label: 'LO-FI', color: '#c08bff', nums: FM, rhythm: { speed: 0.08, harm: 0.20, env: (t) => 0.7 + 0.2 * Math.sin(0.3 * t) } },
  ],
];
