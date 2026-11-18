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

export const stationKey = (s: Station): string => s.name.toLowerCase().split("(")[0].trim().slice(0, 20);
const key = stationKey;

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

// Name words that prove a band better than a tag does (tags are noisy: "classical" returned Quran recitation, 2026-11-18).
const NAME_WORDS: Record<string, string[]> = {
  jazz: ['jazz'], news: ['news', 'info', 'nachrichten', 'noticias'], classical: ['classic', 'klassik', 'classique', 'clásica', 'symphon', 'opera', 'baroque'],
  ambient: ['ambient', 'chill', 'nature', 'drone', 'space'], talk: ['talk', 'comedy', 'speech', 'parole'], rock: ['rock', 'metal', 'indie', 'alternative'],
  pop: ['pop', 'hits', 'top 40'], hiphop: ['hip hop', 'hip-hop', 'hiphop', 'rap', 'urban'], country: ['country', 'americana', 'bluegrass', 'nashville'],
  electronic: ['dance', 'techno', 'trance', 'house', 'electro', 'edm'], soul: ['soul', 'funk', 'motown', 'r&b'], reggae: ['reggae', 'dub', 'ska', 'dancehall'],
  latin: ['latin', 'latino', 'salsa', 'tropical', 'bachata', 'reggaeton', 'cumbia'], blues: ['blues'], lofi: ['lofi', 'lo-fi', 'lo fi'],
};
const BLOCK = /quran|qur'an|القرآن|القارئ|تراتيل|recitation|sermon|erotic/i;

/** Order a band's candidates: named for the band first, then band as a primary tag (first 3 of ≤ 8 tags); vote order kept inside each rank. */
export function rankForBand(list: Station[], band: string): Station[] {
  const words = NAME_WORDS[band] ?? [band];
  const names = ALIASES[band] ?? [band];
  const score = (s: Station) => {
    const tags = (s.tags ?? '').toLowerCase().split(',').map((t) => t.trim()).filter(Boolean);
    const named = words.some((w) => s.name.toLowerCase().includes(w));
    const primary = tags.slice(0, 3).some((t) => names.includes(t)) && tags.length <= 8;
    return (named ? 0 : 2) + (primary ? 0 : 1);
  };
  return list.filter((s) => !BLOCK.test(`${s.name} ${s.tags ?? ''}`))
    .map((s, i) => ({ s, i, r: score(s) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.s);
}
