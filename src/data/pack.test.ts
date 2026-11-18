import { describe, it, expect } from 'vitest';
import { packProblems, packStations } from './station-pack';
import { SETS } from './stations';
import pack from './pack.json';

const good = { uuid: 'u1', name: 'A', url: 'https://a.example/s', codec: 'MP3', bitrate: 128, language: '' };

describe('on-device pack', () => {
  it('reports a missing band', () => {
    expect(packProblems({ jazz: [good] }, ['jazz', 'news'])).toContain('news: missing');
  });
  it('reports http, SomaFM and duplicate stations', () => {
    const p = { jazz: [good, { ...good, uuid: 'u2', url: 'http://a.example/s' }], news: [{ ...good }, { ...good, uuid: 'u3', url: 'https://ice6.somafm.com/x' }] };
    const out = packProblems(p, ['jazz', 'news']);
    expect(out).toContain('jazz: not https: A');
    expect(out).toContain('news: duplicate: A');
    expect(out).toContain('news: SomaFM stream: A');
  });
  it('the shipped pack covers all 15 bands with at least 6 clean stations each', () => {
    expect(packProblems(pack, SETS.flat(), 6)).toEqual([]);
  });
  it('turns pack entries into playable stations', () => {
    const s = packStations({ jazz: [good] }, 'jazz')[0];
    expect(s).toMatchObject({ stationuuid: 'u1', name: 'A', url_resolved: 'https://a.example/s', lastcheckok: 1, hls: 0, tags: 'jazz' });
  });
});
