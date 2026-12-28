// tools/enrich-pack.mjs — add where-it's-from to the reviewed on-device pack, without changing its stations.
// Looks every pack uuid up on Radio Browser and adds cc (country code), state, lat, lng.
// usage: node tools/enrich-pack.mjs src/data/pack.json > /tmp/pack-enriched.json   (review the diff, then copy over)
import { readFileSync } from 'node:fs';
const HOST = 'de1.api.radio-browser.info';
const UA = { 'User-Agent': 'frequency-pack-builder/0.1', 'Content-Type': 'application/x-www-form-urlencoded' };
const pack = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const uuids = Object.values(pack).flat().map((s) => s.uuid);
const r = await fetch(`https://${HOST}/json/stations/byuuid`, { method: 'POST', headers: UA, body: new URLSearchParams({ uuids: uuids.join(',') }) });
if (!r.ok) throw new Error(`directory answered ${r.status}`);
const by = new Map((await r.json()).map((s) => [s.stationuuid, s]));
let missing = 0;
for (const list of Object.values(pack)) for (const s of list) {
  const d = by.get(s.uuid); if (!d) { missing++; continue; }
  s.cc = (d.countrycode || '').toUpperCase();
  s.state = (d.state || '').trim();
  if (typeof d.geo_lat === 'number' && typeof d.geo_long === 'number') { s.lat = +d.geo_lat.toFixed(2); s.lng = +d.geo_long.toFixed(2); }
}
console.error(`${uuids.length} stations, ${uuids.length - missing} enriched, ${missing} not found`);
console.log(JSON.stringify(pack, null, 2));
