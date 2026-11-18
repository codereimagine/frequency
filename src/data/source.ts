// src/data/source.ts — where a band's stations come from, and what stays on the device.
// Startup: cachedBand() shows the last good list instantly (on device).
// Then loadBand(): directory (mirror failover) → cached list → on-device pack.
import { byTag, CAP, mirrors, pickBand, rankForBand, stationKey, type Station } from './stations';
import { packStations, type Pack } from './station-pack';

/** Tiny key/value store. The app uses IndexedDB (idbKV); tests use memoryKV. */
export interface KV { get(k: string): Promise<unknown>; set(k: string, v: unknown): Promise<void> }

export function memoryKV(): KV {
  const m = new Map<string, unknown>();
  return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } };
}

export type Search = (tag: string, language: string | null) => Promise<Station[]>;
export interface Deps { kv: KV; pack: Pack; search: Search; taken?: Set<string> }
export interface BandResult { stations: Station[]; source: 'directory' | 'cache' | 'pack' }

const listKey = (band: string, language: string | null) => `list:${band}:${language ?? 'all'}`;

export async function cachedBand(kv: KV, band: string, language: string | null): Promise<Station[] | null> {
  const v = await kv.get(listKey(band, language));
  return Array.isArray(v) && v.length ? (v as Station[]) : null;
}

export async function loadBand(band: string, language: string | null, deps: Deps): Promise<BandResult> {
  const taken = deps.taken ?? new Set<string>();
  try {
    const inLang = language ? await deps.search(band, language) : [];
    let stations = pickBand(rankForBand(inLang, band), [], new Set(taken), undefined, band);
    if (stations.length < CAP) {                       // fill from worldwide only when the language list falls short
      const world = await deps.search(band, null);
      stations = pickBand(rankForBand(inLang, band), rankForBand(world, band), taken, undefined, band);
    } else stations.forEach((s) => taken.add(stationKey(s)));
    if (stations.length) {
      await deps.kv.set(listKey(band, language), stations);
      return { stations, source: 'directory' };
    }
  } catch { /* every mirror failed: fall through to the device */ }
  const cached = await cachedBand(deps.kv, band, language);
  if (cached) return { stations: cached, source: 'cache' };
  return { stations: packStations(deps.pack, band), source: 'pack' };
}

/** The live directory search, with mirrors resolved once per session. */
export function directorySearch(): Search {
  let hosts: Promise<string[]> | null = null;
  return async (tag, language) => {
    hosts ??= mirrors();
    const q = tag === 'hiphop' ? 'hip hop' : tag;
    return byTag(q, language, await hosts);
  };
}

/** The phone's language as the directory names it ("en-US" → "english"). Read on the device, never sent unless chosen. */
export function phoneLanguage(tag: string): string | null {
  if (!tag) return null;
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(tag.split('-')[0]);
    return name ? name.toLowerCase() : null;
  } catch { return null; }
}

/** Dead stream: reconnect up to 3 times, then skip to the next channel. */
export const afterFailure = (failuresSoFar: number): 'retry' | 'skip' => (failuresSoFar < 3 ? 'retry' : 'skip');

export async function toggleFavourite(kv: KV, s: Station): Promise<string[]> {
  const favs = ((await kv.get('favourites')) as Station[] | undefined) ?? [];
  const next = favs.some((f) => f.stationuuid === s.stationuuid) ? favs.filter((f) => f.stationuuid !== s.stationuuid) : [...favs, s];
  await kv.set('favourites', next);
  return next.map((f) => f.name);
}

/** IndexedDB-backed KV for the app (favourites, last station, volume, band set, language, cached lists). */
export function idbKV(dbName = 'frequency'): KV {
  const open = () => new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const db = open();
  const run = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    db.then((d) => new Promise<T>((res, rej) => { const q = fn(d.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
  return { get: (k) => run('readonly', (s) => s.get(k)), set: async (k, v) => { await run('readwrite', (s) => s.put(v, k)); } };
}

/** What the dial shows before the directory answers: the device's last good list, else the on-device pack. */
export function firstPaint(cached: Station[] | null, pack: Pack, band: string): BandResult {
  return cached ? { stations: cached, source: 'cache' } : { stations: packStations(pack, band), source: 'pack' };
}
