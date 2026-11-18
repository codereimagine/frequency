// scripts/check-pack.mjs — probe every stream in the on-device pack; drop dead ones; fail if a band runs low
// usage: node scripts/check-pack.mjs [--write]      (no --write = dry run, file untouched)
import { readFile, writeFile } from 'node:fs/promises';
const PACK = new URL('../src/data/pack.json', import.meta.url);
const MIN_PER_BAND = 6;
const write = process.argv.includes('--write');

// named User-Agent: some stream hosts answer 403 to default curl/node agents (found 2026-11-15)
async function alive(url) {
  if (!url.startsWith('https://')) return false;        // pack is HTTPS-only
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Icy-MetaData': '0', 'User-Agent': 'frequency-pack-check/1.0' } });
    if (!r.ok || !/audio|mpeg|aac/i.test(r.headers.get('content-type') ?? '')) return false;
    const reader = r.body.getReader(); let n = 0;
    while (n < 4096) { const { done, value } = await reader.read(); if (done) break; n += value.length; }
    await reader.cancel(); return n >= 4096;
  } catch { return false; } finally { clearTimeout(t); }
}

const pack = JSON.parse(await readFile(PACK, 'utf8'));   // { "<band>": [{ uuid, name, url, codec, bitrate, language }] }
let low = [];
for (const [band, list] of Object.entries(pack)) {
  const results = await Promise.all(list.map((s) => alive(s.url)));
  pack[band] = list.filter((_, i) => results[i]);
  const dead = list.length - pack[band].length;
  console.log(`${band.padEnd(11)} ${pack[band].length}/${list.length} alive${dead ? `  (${dead} dead)` : ''}`);
  if (pack[band].length < MIN_PER_BAND) low.push(band);
}
if (write) await writeFile(PACK, JSON.stringify(pack, null, 2) + '\n');
console.log(write ? 'pack.json updated' : 'dry run: pack.json untouched (use --write)');
if (low.length) { console.error(`LOW BANDS: ${low.join(', ')} — hand-pick replacements`); process.exit(1); }
