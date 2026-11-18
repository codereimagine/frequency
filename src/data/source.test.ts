import { describe, it, expect } from 'vitest';
import { loadBand, memoryKV, phoneLanguage, afterFailure, toggleFavourite } from './source';
import type { Station } from './stations';

const st = (name: string, tags = 'jazz'): Station => ({ stationuuid: name, name, url_resolved: `https://x/${name}`, codec: 'MP3',
  bitrate: 128, lastcheckok: 1, hls: 0, language: 'english', votes: 1, tags });
const pack = { jazz: [{ uuid: 'p1', name: 'Pack One', url: 'https://p/1', codec: 'MP3', bitrate: 128, language: '' }] };

describe('fallback order: cache → directory → pack', () => {
  it('uses the directory, then saves the list on the device', async () => {
    const kv = memoryKV();
    const r = await loadBand('jazz', null, { kv, pack, search: async () => [st('Dir A'), st('Dir B')] });
    expect(r.source).toBe('directory');
    expect(r.stations.map((s) => s.name)).toEqual(['Dir A', 'Dir B']);
    expect(((await kv.get('list:jazz:all')) as Station[]).length).toBe(2);
  });
  it('falls back to the cached list when every mirror fails', async () => {
    const kv = memoryKV(); await kv.set('list:jazz:all', [st('Cached')]);
    const r = await loadBand('jazz', null, { kv, pack, search: async () => { throw new Error('all mirrors failed'); } });
    expect(r).toMatchObject({ source: 'cache' });
    expect(r.stations[0].name).toBe('Cached');
  });
  it('falls back to the on-device pack with no cache and no directory', async () => {
    const r = await loadBand('jazz', null, { kv: memoryKV(), pack, search: async () => { throw new Error('down'); } });
    expect(r.source).toBe('pack');
    expect(r.stations[0].name).toBe('Pack One');
  });
  it('fills a short language band from worldwide stations', async () => {
    const r = await loadBand('jazz', 'english', { kv: memoryKV(), pack,
      search: async (_t, lang) => (lang ? [st('En 1')] : [st('World 1'), st('World 2')]) });
    expect(r.stations.map((s) => s.name)).toEqual(['En 1', 'World 1', 'World 2']);
  });
  it('keeps a station out of a second band', async () => {
    const taken = new Set<string>();
    const deps = { kv: memoryKV(), pack, taken, search: async () => [st('Both', 'jazz,ambient')] };
    expect((await loadBand('jazz', null, deps)).stations.length).toBe(1);
    expect((await loadBand('ambient', null, deps)).stations.length).toBe(0);
  });
});

describe('language and dead streams', () => {
  it('reads the phone language as the directory name, on the device', () => {
    expect(phoneLanguage('en-US')).toBe('english');
    expect(phoneLanguage('es')).toBe('spanish');
    expect(phoneLanguage('')).toBeNull();
  });
  it('reconnects a dead stream up to 3 times, then skips', () => {
    expect([0, 1, 2, 3].map(afterFailure)).toEqual(['retry', 'retry', 'retry', 'skip']);
  });
});

describe('favourites', () => {
  it('adds and removes a station, kept on the device', async () => {
    const kv = memoryKV();
    expect(await toggleFavourite(kv, st('Fav'))).toEqual(['Fav']);
    expect(await toggleFavourite(kv, st('Fav'))).toEqual([]);
  });
});

import { cachedBand } from './source';
describe('startup reads the device first', () => {
  it('returns the cached list instantly, or null', async () => {
    const kv = memoryKV(); await kv.set('list:jazz:english', [st('Saved')]);
    expect((await cachedBand(kv, 'jazz', 'english'))?.[0].name).toBe('Saved');
    expect(await cachedBand(kv, 'news', 'english')).toBeNull();
  });
});

import { firstPaint } from './source';
describe('first paint never waits for the network', () => {
  it('shows the cached list, else the on-device pack, while the directory loads', () => {
    expect(firstPaint([st('Saved')], pack, 'jazz')).toMatchObject({ source: 'cache', stations: [{ name: 'Saved' }] });
    expect(firstPaint(null, pack, 'jazz')).toMatchObject({ source: 'pack', stations: [{ name: 'Pack One' }] });
  });
});

describe('worldwide fill only when needed', () => {
  it('skips the worldwide request when the language list fills the band', async () => {
    const calls: (string | null)[] = [];
    const twelve = Array.from({ length: 12 }, (_, i) => st(`En ${i}`));
    await loadBand('jazz', 'english', { kv: memoryKV(), pack, search: async (_t, lang) => { calls.push(lang); return lang ? twelve : [st('World')]; } });
    expect(calls).toEqual(['english']);
  });
});
