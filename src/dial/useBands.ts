// src/dial/useBands.ts — the five bands of the current set, from the device first, then the directory.
import { useEffect, useRef, useState } from 'react';
import { cachedBand, firstPaint, loadBand, directorySearch, idbKV, type KV, type BandResult } from '../data/source';
import { stationKey, type Station } from '../data/stations';
import pack from '../data/pack.json';
import type { Band } from './sets';

export type Source = BandResult['source'] | 'loading';
export interface BandData { stations: Station[]; source: Source }

const search = directorySearch();
let kvSingleton: KV | null = null;
export const kv = (): KV => (kvSingleton ??= idbKV());
const owned = new Map<string, Set<string>>();   // band id → station keys: one station, one band, across all 15

const takenExcept = (band: string): Set<string> => {
  const t = new Set<string>();
  for (const [b, keys] of owned) if (b !== band) keys.forEach((k) => t.add(k));
  return t;
};

export function useBands(set: Band[], language: string | null): BandData[] {
  const [state, setState] = useState<{ set: Band[]; data: BandData[] }>({ set, data: [] });
  const gen = useRef(0);
  useEffect(() => {
    const my = ++gen.current;
    const put = (i: number, d: BandData) => {
      if (gen.current !== my) return;
      owned.set(set[i].id, new Set(d.stations.map(stationKey)));
      setState((cur) => {
        const base = cur.set === set && cur.data.length ? cur.data : set.map(() => ({ stations: [], source: 'loading' as Source }));
        return { set, data: base.map((x, k) => (k === i ? d : x)) };
      });
    };
    void (async () => {
      const cached = await Promise.all(set.map((b) => cachedBand(kv(), b.id, language).catch(() => null)));
      cached.forEach((c, i) => put(i, firstPaint(c, pack, set[i].id)));   // instant: device first, never wait on the network
      for (const [i, b] of set.entries()) {               // in order, so no station lands in two bands
        if (gen.current !== my) return;
        const r = await loadBand(b.id, language, { kv: kv(), pack, search, taken: takenExcept(b.id) }).catch(() => null);
        if (r && r.source === 'directory') put(i, r);
      }
    })();
  }, [set, language]);
  return state.set === set && state.data.length ? state.data : set.map(() => ({ stations: [], source: 'loading' }));
}
