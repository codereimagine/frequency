// src/data/stations.ts — directory fetch, mirror failover, band curation
export interface Station {
  stationuuid: string; name: string; url_resolved: string; codec: string;
  bitrate: number; lastcheckok: number; hls: number; language: string; votes: number;
  tags?: string;
}

export const SETS = [
  ['jazz', 'news', 'classical', 'ambient', 'talk'],
  ['rock', 'pop', 'hiphop', 'country', 'electronic'],
  ['soul', 'reggae', 'latin', 'blues', 'lofi'],
] as const;

const SEED_LIST = 'https://all.api.radio-browser.info/json/servers';
const SEED_FALLBACK = ['de1.api.radio-browser.info']; // only mirror up on 2026-11-15
const CODECS = new Set(['MP3', 'AAC', 'AAC+']);         // no OGG/FLV: Chrome on iPhone = WebKit
export const CAP = 12;

export async function mirrors(signal?: AbortSignal): Promise<string[]> {
  try {
    const r = await fetch(SEED_LIST, { signal });
    const list: { name: string }[] = await r.json();
    const names = [...new Set(list.map((s) => s.name))];
    return names.length ? names : SEED_FALLBACK;
  } catch {
    return SEED_FALLBACK;
  }
}

export async function byTag(tag: string, language: string | null, hosts: string[]): Promise<Station[]> {
  const q = new URLSearchParams({ tagList: tag, hidebroken: 'true', order: 'votes', reverse: 'true', limit: '200' });
  if (language) { q.set('language', language); q.set('languageExact', 'true'); }
  for (const host of hosts) {
    try {
      const r = await fetch(`https://${host}/json/stations/search?${q}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return (await r.json()) as Station[];
    } catch { /* next mirror */ }
  }
  throw new Error('all mirrors failed'); // caller falls back: SomaFM → on-device pack
}

/** SomaFM's terms forbid third-party apps from using their streams (read 2026-11-18). */
const excludedHost = (url: string): boolean => {
  try { const h = new URL(url).hostname; return h === 'somafm.com' || h.endsWith('.somafm.com'); }
  catch { return true; }
};

export const usable = (s: Station): boolean =>
  s.url_resolved.startsWith('https://') && s.lastcheckok === 1 && !s.hls && CODECS.has(s.codec) && !excludedHost(s.url_resolved);

export const bitrateOf = (s: Station): number => (s.bitrate > 0 ? s.bitrate : 128);

const key = (s: Station): string => s.name.toLowerCase().split('(')[0].trim().slice(0, 20);

/** Fill one band: language picks first, then worldwide, one entry per station, no station in two bands. */
export function pickBand(inLanguage: Station[], worldwide: Station[], taken: Set<string>, cap = CAP, band?: string): Station[] {
  const out: Station[] = [];
  for (const s of [...inLanguage, ...worldwide]) {
    if (out.length >= cap) break;
    if (!usable(s) || taken.has(key(s)) || (band && !matchesBand(s, band))) continue;
    taken.add(key(s));
    out.push(s);
  }
  return out;
}

/** Spellings the directory uses for each band tag (tags are loose: stress test 2026-11-15). */
const ALIASES: Record<string, string[]> = {
  hiphop: ['hiphop', 'hip hop', 'hip-hop'],
  lofi: ['lofi', 'lo-fi', 'lo fi'],
};

/** Stricter tag matching: the band tag must be a whole tag on the station, not part of another. */
export function matchesBand(s: Station, band: string): boolean {
  const tags = (s.tags ?? '').toLowerCase().split(',').map((t) => t.trim()).filter(Boolean);
  const names = ALIASES[band] ?? [band];
  return tags.some((t) => names.includes(t));
}
