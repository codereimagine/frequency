// src/data/pack.ts — the on-device station pack: the last fallback when every directory is down
import type { Station } from './stations';

export interface PackEntry { uuid: string; name: string; url: string; codec: string; bitrate: number; language: string }
export type Pack = Record<string, PackEntry[]>;

const isSoma = (url: string): boolean => {
  try { const h = new URL(url).hostname; return h === 'somafm.com' || h.endsWith('.somafm.com'); } catch { return true; }
};

/** Everything wrong with a pack, as readable lines. Empty = clean. */
export function packProblems(pack: Pack, bands: readonly string[], minPerBand = 1): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const band of bands) {
    const list = pack[band];
    if (!list) { out.push(`${band}: missing`); continue; }
    if (list.length < minPerBand) out.push(`${band}: only ${list.length}`);
    for (const s of list) {
      if (!s.url.startsWith('https://')) out.push(`${band}: not https: ${s.name}`);
      if (isSoma(s.url)) out.push(`${band}: SomaFM stream: ${s.name}`);
      if (seen.has(s.uuid)) out.push(`${band}: duplicate: ${s.name}`);
      seen.add(s.uuid);
    }
  }
  return out;
}

/** Pack entries for one band, in the same shape as directory stations. */
export function packStations(pack: Pack, band: string): Station[] {
  return (pack[band] ?? []).map((s) => ({
    stationuuid: s.uuid, name: s.name, url_resolved: s.url, codec: s.codec, bitrate: s.bitrate,
    lastcheckok: 1, hls: 0, language: s.language, votes: 0, tags: band,
  }));
}
