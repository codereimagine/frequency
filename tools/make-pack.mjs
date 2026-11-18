// tools/make-pack.mjs — propose an on-device pack: top-voted usable stations per band, probed live.
// usage: node tools/make-pack.mjs > /tmp/pack-proposal.json   (prints a proposal; a human reviews it into src/data/pack.json)
const HOST = 'de1.api.radio-browser.info';
const SETS = [['jazz','news','classical','ambient','talk'],['rock','pop','hiphop','country','electronic'],['soul','reggae','latin','blues','lofi']];
const ALIASES = { hiphop: ['hiphop','hip hop','hip-hop'], lofi: ['lofi','lo-fi','lo fi'] };
const CODECS = new Set(['MP3','AAC','AAC+']);
const PER_BAND = 8;
const UA = { 'User-Agent': 'frequency-pack-builder/0.1' };
const key = (n) => n.toLowerCase().split('(')[0].trim().slice(0, 20);
const isSoma = (u) => { try { const h = new URL(u).hostname; return h === 'somafm.com' || h.endsWith('.somafm.com'); } catch { return true; } };
const tagsOf = (s) => (s.tags || '').toLowerCase().split(',').map((t) => t.trim()).filter(Boolean);
const matches = (s, band) => tagsOf(s).some((t) => (ALIASES[band] || [band]).includes(t));
// name words that prove a band better than a tag (tags are noisy: classical returned Quran recitation, 2026-11-18)
const NAME_WORDS = { jazz: ['jazz'], news: ['news', 'info', 'nachrichten', 'noticias'], classical: ['classic', 'klassik', 'classique', 'clásica', 'symphon', 'opera', 'baroque'],
  ambient: ['ambient', 'chill', 'nature', 'drone', 'space'], talk: ['talk', 'comedy', 'radio 4', 'speech', 'parole'], rock: ['rock', 'metal', 'indie', 'alternative'],
  pop: ['pop', 'hits', 'heart', 'top 40'], hiphop: ['hip hop', 'hip-hop', 'hiphop', 'rap', 'urban'], country: ['country', 'americana', 'bluegrass', 'nashville'],
  electronic: ['dance', 'techno', 'trance', 'house', 'electro', 'edm'], soul: ['soul', 'funk', 'motown', 'r&b'], reggae: ['reggae', 'dub', 'ska', 'dancehall'],
  latin: ['latin', 'latino', 'salsa', 'tropical', 'bachata', 'reggaeton', 'cumbia'], blues: ['blues'], lofi: ['lofi', 'lo-fi', 'lo fi'] };
const BLOCK = /quran|qur'an|القرآن|القارئ|تراتيل|recitation|sermon|erotic/i;
// rank: band word in the name first, then stations whose band tag is among their first 3 tags and that carry <= 8 tags
const rank = (s, band) => (NAME_WORDS[band].some((w) => s.name.toLowerCase().includes(w)) ? 0 : 2)
  + (tagsOf(s).slice(0, 3).some((t) => (ALIASES[band] || [band]).includes(t)) && tagsOf(s).length <= 8 ? 0 : 1);
async function alive(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Icy-MetaData': '0', ...UA } });
    if (!r.ok || !/audio|mpeg|aac/i.test(r.headers.get('content-type') ?? '')) return false;
    const rd = r.body.getReader(); let n = 0;
    while (n < 4096) { const { done, value } = await rd.read(); if (done) break; n += value.length; }
    await rd.cancel(); return n >= 4096;
  } catch { return false; } finally { clearTimeout(t); }
}
const taken = new Set(); const pack = {};
for (const band of SETS.flat()) {
  const tag = band === 'hiphop' ? 'hip hop' : band === 'lofi' ? 'lofi' : band;
  const q = new URLSearchParams({ tagList: tag, hidebroken: 'true', order: 'votes', reverse: 'true', limit: '300' });
  const list = await (await fetch(`https://${HOST}/json/stations/search?${q}`, { headers: UA })).json();
  const cands = list.filter((s) => s.url_resolved.startsWith('https://') && s.lastcheckok === 1 && !s.hls && CODECS.has(s.codec) && !isSoma(s.url_resolved) && matches(s, band) && !BLOCK.test(s.name + ' ' + (s.tags || '')) && !taken.has(key(s.name)))
    .map((s, i) => ({ s, i, r: rank(s, band) })).filter((x) => x.r < 3).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.s);
  const picks = [];
  for (const s of cands) {
    if (picks.length >= PER_BAND) break;
    if (taken.has(key(s.name))) continue;
    if (await alive(s.url_resolved)) { taken.add(key(s.name)); picks.push({ uuid: s.stationuuid, name: s.name.trim(), url: s.url_resolved, codec: s.codec, bitrate: s.bitrate > 0 ? s.bitrate : 128, language: s.language || '' }); }
  }
  pack[band] = picks;
  console.error(`${band.padEnd(11)} ${picks.length}/${PER_BAND} (from ${cands.length} candidates)`);
}
console.log(JSON.stringify(pack, null, 2));
