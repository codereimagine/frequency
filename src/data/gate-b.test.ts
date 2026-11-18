// Gate B: every fallback layer proven; the dial still has stations with every directory blocked; all three sets filled.
import { describe, it, expect } from 'vitest';
import { loadBand, memoryKV } from './source';
import { SETS } from './stations';
import pack from './pack.json';

describe('Gate B — all directories blocked', () => {
  const blocked = async () => { throw new Error('all mirrors failed'); };
  for (const [i, set] of SETS.entries()) {
    it(`SET ${i + 1} (${set.join(', ')}) still tunes from the on-device pack`, async () => {
      const deps = { kv: memoryKV(), pack, search: blocked, taken: new Set<string>() };
      for (const band of set) {
        const r = await loadBand(band, 'english', deps);
        expect(r.source, band).toBe('pack');
        expect(r.stations.length, band).toBeGreaterThanOrEqual(6);
        expect(r.stations.every((s) => s.url_resolved.startsWith('https://')), band).toBe(true);
      }
    });
  }
});
