// scripts/check-sw.mjs — after `npm run build`: the service worker caches the app shell only, never streams or directory calls
import { readFile } from 'node:fs/promises';
const sw = await readFile(new URL('../dist/sw.js', import.meta.url), 'utf8');
const bad = ['.mp3', '.aac', 'radio-browser', 'url_resolved', 'somafm'].filter((w) => sw.toLowerCase().includes(w));
const urls = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]);
console.log(`precache: ${urls.join(', ')}`);
if (bad.length) { console.error(`SW mentions: ${bad.join(', ')}`); process.exit(1); }
console.log('sw: shell only — OK');
