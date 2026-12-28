// src/data/where.ts — where a station is and what time it is there (the footer scroller, 2026-12-27).
// Pure and on device: country code + coordinates from the station data, time from the phone's own clock.

/** Main time zone per country (the countries the directory and pack actually carry, plus common ones). */
const ZONE: Record<string, string> = {
  GB: 'Europe/London', IE: 'Europe/Dublin', PT: 'Europe/Lisbon', ES: 'Europe/Madrid', FR: 'Europe/Paris', BE: 'Europe/Brussels',
  NL: 'Europe/Amsterdam', LU: 'Europe/Luxembourg', DE: 'Europe/Berlin', CH: 'Europe/Zurich', AT: 'Europe/Vienna', IT: 'Europe/Rome',
  DK: 'Europe/Copenhagen', NO: 'Europe/Oslo', SE: 'Europe/Stockholm', FI: 'Europe/Helsinki', EE: 'Europe/Tallinn', LV: 'Europe/Riga',
  LT: 'Europe/Vilnius', PL: 'Europe/Warsaw', CZ: 'Europe/Prague', SK: 'Europe/Bratislava', HU: 'Europe/Budapest', SI: 'Europe/Ljubljana',
  HR: 'Europe/Zagreb', RS: 'Europe/Belgrade', BA: 'Europe/Sarajevo', RO: 'Europe/Bucharest', BG: 'Europe/Sofia', GR: 'Europe/Athens',
  UA: 'Europe/Kyiv', BY: 'Europe/Minsk', TR: 'Europe/Istanbul', IS: 'Atlantic/Reykjavik', MT: 'Europe/Malta', CY: 'Asia/Nicosia',
  IL: 'Asia/Jerusalem', AE: 'Asia/Dubai', SA: 'Asia/Riyadh', QA: 'Asia/Qatar', IR: 'Asia/Tehran', IN: 'Asia/Kolkata', PK: 'Asia/Karachi',
  TH: 'Asia/Bangkok', VN: 'Asia/Ho_Chi_Minh', SG: 'Asia/Singapore', MY: 'Asia/Kuala_Lumpur', PH: 'Asia/Manila', ID: 'Asia/Jakarta',
  CN: 'Asia/Shanghai', HK: 'Asia/Hong_Kong', TW: 'Asia/Taipei', KR: 'Asia/Seoul', JP: 'Asia/Tokyo', KZ: 'Asia/Almaty',
  EG: 'Africa/Cairo', MA: 'Africa/Casablanca', DZ: 'Africa/Algiers', TN: 'Africa/Tunis', NG: 'Africa/Lagos', KE: 'Africa/Nairobi',
  ZA: 'Africa/Johannesburg', GH: 'Africa/Accra', NZ: 'Pacific/Auckland', NC: 'Pacific/Noumea',
  US: 'America/New_York', CA: 'America/Toronto', MX: 'America/Mexico_City', BR: 'America/Sao_Paulo', AR: 'America/Argentina/Buenos_Aires',
  CL: 'America/Santiago', CO: 'America/Bogota', PE: 'America/Lima', VE: 'America/Caracas', EC: 'America/Guayaquil', UY: 'America/Montevideo',
  DO: 'America/Santo_Domingo', PR: 'America/Puerto_Rico', CU: 'America/Havana', JM: 'America/Jamaica', AU: 'Australia/Sydney',
  RU: 'Europe/Moscow',
};

/** Countries spanning several zones: [westernmost-first longitude limit, zone]; the last entry has no limit. */
const SPLIT: Record<string, [number, string][]> = {
  US: [[-115, 'America/Los_Angeles'], [-101, 'America/Denver'], [-85, 'America/Chicago'], [Infinity, 'America/New_York']],
  CA: [[-120, 'America/Vancouver'], [-102, 'America/Edmonton'], [-90, 'America/Winnipeg'], [-64, 'America/Toronto'], [Infinity, 'America/Halifax']],
  BR: [[-60, 'America/Manaus'], [Infinity, 'America/Sao_Paulo']],
  AU: [[129, 'Australia/Perth'], [141, 'Australia/Adelaide'], [Infinity, 'Australia/Sydney']],
  RU: [[45, 'Europe/Moscow'], [68, 'Asia/Yekaterinburg'], [98, 'Asia/Novosibirsk'], [125, 'Asia/Irkutsk'], [Infinity, 'Asia/Vladivostok']],
  MX: [[-106, 'America/Tijuana'], [Infinity, 'America/Mexico_City']],
};

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const inRange = (v: unknown, lim: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim;

// Directory data is untrusted: anything malformed is ignored, never thrown on.
export function zoneFor(cc: string, lng?: number | null, lat?: number | null): string | null {
  const c = str(cc).toUpperCase();
  const hasLng = inRange(lng, 180);
  if (!inRange(lat, 90)) lat = null;
  if (c === 'US' && hasLng && typeof lat === 'number') {
    if (lat < 23 && lng! < -150) return 'Pacific/Honolulu';
    if (lat > 51 && lng! < -130) return 'America/Anchorage';
  }
  if (hasLng && SPLIT[c]) return SPLIT[c].find(([lim]) => lng! < lim)![1];
  if (ZONE[c]) return ZONE[c];
  if (hasLng) { const h = Math.round(lng! / 15); return h === 0 ? 'Etc/GMT' : `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(h)}`; }
  return null;
}

export function clockAt(zone: string, now: Date): { time: string; night: boolean } {
  const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(now).replace(/\u202f/g, ' ');
  const h = +new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', hour12: false }).format(now) % 24;
  return { time, night: h < 7 || h >= 19 };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function placeLabel(cc: string, state: string): string {
  const c = str(cc).toUpperCase().slice(0, 3);
  if (!c) return '';
  const country = c === 'GB' ? 'UK' : c;
  const st = str(state).trim().toUpperCase();
  return st ? `${clip(st, 15)}, ${country}` : country;
}

export interface WhereFields { countrycode?: string; state?: string; geo_lat?: number | null; geo_long?: number | null; language: string; codec: string; bitrate: number }

export function tickerParts(s: WhereFields, now: Date): string[] {
  const cc = str(s.countrycode);
  const parts: string[] = [];
  const place = placeLabel(cc, s.state ?? '');
  if (place) parts.push(place);
  const lang = str(s.language).split(',')[0].trim().toUpperCase().slice(0, 16);
  if (lang) parts.push(lang);
  const zone = cc ? zoneFor(cc, s.geo_long, s.geo_lat) : null;
  if (zone) { try { const c = clockAt(zone, now); parts.push(`${c.night ? '☾' : '☀'} ${c.time}`); } catch { /* unknown zone on this device: skip the time */ } }
  parts.push(`${str(s.codec).slice(0, 6)} ${inRange(s.bitrate, 10000) && s.bitrate > 0 ? Math.round(s.bitrate) : 128}K`);
  return parts;
}

export const tickerText = (s: WhereFields, now: Date): string => `● ${tickerParts(s, now).join(' · ')}`;
