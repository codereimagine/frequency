import { describe, it, expect } from 'vitest';
import { usable, bitrateOf, pickBand, type Station } from './stations';
const st = (o: Partial<Station>): Station => ({ stationuuid: 'u', name: 'A', url_resolved: 'https://x/s', codec: 'MP3',
  bitrate: 128, lastcheckok: 1, hls: 0, language: 'english', votes: 1, ...o });
describe('stations', () => {
  it('rejects http, failed checks, HLS and OGG/FLV', () => {
    expect(usable(st({}))).toBe(true);
    expect(usable(st({ url_resolved: 'http://x' }))).toBe(false);
    expect(usable(st({ lastcheckok: 0 }))).toBe(false);
    expect(usable(st({ hls: 1 }))).toBe(false);
    expect(usable(st({ codec: 'OGG' }))).toBe(false);
    expect(usable(st({ codec: 'FLV' }))).toBe(false);
  });
  it('treats bitrate 0 as 128', () => expect(bitrateOf(st({ bitrate: 0 }))).toBe(128));
  it('de-duplicates across bands and fills from worldwide', () => {
    const taken = new Set<string>();
    const jazz = pickBand([st({ name: 'Secret Agent (128k)' })], [st({ name: 'Secret Agent (32k)' }), st({ name: 'B' })], taken, 12);
    expect(jazz.map((s) => s.name)).toEqual(['Secret Agent (128k)', 'B']);
    const ambient = pickBand([st({ name: 'Secret Agent (64k)' })], [st({ name: 'C' })], taken, 12);
    expect(ambient.map((s) => s.name)).toEqual(['C']);
  });
});

import { afterEach, vi } from 'vitest';
import { byTag, mirrors, matchesBand, CAP } from './stations';

describe('mirror failover', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('tries the next mirror when one fails', async () => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      seen.push(new URL(url).host);
      if (url.includes('bad1')) throw new Error('down');
      return new Response(JSON.stringify([st({ name: 'Ok' })]), { status: 200 });
    });
    const out = await byTag('jazz', null, ['bad1.api.radio-browser.info', 'de1.api.radio-browser.info']);
    expect(seen).toEqual(['bad1.api.radio-browser.info', 'de1.api.radio-browser.info']);
    expect(out[0].name).toBe('Ok');
  });
  it('throws when every mirror fails, so the caller can fall back', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('down'); });
    await expect(byTag('jazz', null, ['a', 'b'])).rejects.toThrow('all mirrors failed');
  });
  it('falls back to the known mirror when the server list is unreachable', async () => {
    vi.stubGlobal('fetch', async () => { throw new Error('dns'); });
    expect(await mirrors()).toEqual(['de1.api.radio-browser.info']);
  });
  it('sends the language filter only when a language is chosen', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(url); return new Response('[]'); });
    await byTag('jazz', 'english', ['h']);
    await byTag('jazz', null, ['h']);
    expect(urls[0]).toContain('language=english');
    expect(urls[1]).not.toContain('language=');
  });
});

describe('band curation', () => {
  it('matches a band only on a whole tag, with spelling variants', () => {
    expect(matchesBand(st({ tags: 'jazz,smooth' }), 'jazz')).toBe(true);
    expect(matchesBand(st({ tags: 'neoclassical,pop' }), 'classical')).toBe(false);
    expect(matchesBand(st({ tags: 'hip hop,rap' }), 'hiphop')).toBe(true);
    expect(matchesBand(st({ tags: 'hip-hop' }), 'hiphop')).toBe(true);
    expect(matchesBand(st({ tags: 'lo-fi,chill' }), 'lofi')).toBe(true);
    expect(matchesBand(st({ tags: '' }), 'jazz')).toBe(false);
  });
  it('caps a band at 12 stations', () => {
    const many = Array.from({ length: 30 }, (_, i) => st({ name: `S${i}` }));
    expect(pickBand(many, [], new Set()).length).toBe(CAP);
    expect(CAP).toBe(12);
  });
});

describe('pickBand with a band', () => {
  it('skips stations that do not carry the band tag', () => {
    const out = pickBand([st({ name: 'Real', tags: 'classical' }), st({ name: 'Pop', tags: 'pop,classical rock' })], [], new Set(), 12, 'classical');
    expect(out.map((s) => s.name)).toEqual(['Real']);
  });
});

import { rankForBand } from './stations';
describe('ranking inside a band (tags are noisy)', () => {
  it('puts stations named for the band first, then primary-tag stations, keeping vote order', () => {
    const list = [
      st({ name: "181.FM - Kickin' Country", tags: 'country,classic rock,rock,80s,90s,oldies,pop,hits,usa' }),
      st({ name: 'Rock Antenne', tags: 'rock,hard rock' }),
      st({ name: 'Best Hits', tags: 'pop,rock' }),
      st({ name: 'Metal Rock Radio', tags: 'metal' }),
    ];
    expect(rankForBand(list, 'rock').map((s) => s.name)).toEqual(['Rock Antenne', 'Metal Rock Radio', 'Best Hits', "181.FM - Kickin' Country"]);
  });
  it('drops recitation and adult streams from every band', () => {
    expect(rankForBand([st({ name: 'Holy Quran Radio', tags: 'classical' })], 'classical')).toEqual([]);
  });
});

describe('directory requests stay small (Radio Browser sends JSON uncompressed)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('asks the server for HTTPS stations only, 60 at a time', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => { urls.push(url); return new Response('[]'); });
    await byTag('jazz', null, ['h']);
    expect(urls[0]).toContain('is_https=true');
    expect(urls[0]).toContain('limit=60');
  });
});
