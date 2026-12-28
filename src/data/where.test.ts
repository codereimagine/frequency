import { describe, expect, it } from 'vitest';
import { clockAt, placeLabel, tickerText, zoneFor } from './where';

const NIGHT_LONDON = new Date('2026-12-28T00:13:00Z');
const NOON_LONDON = new Date('2026-12-28T12:00:00Z');

describe('where a station is', () => {
  it('maps a country to its time zone', () => {
    expect(zoneFor('GB')).toBe('Europe/London');
    expect(zoneFor('de')).toBe('Europe/Berlin');
    expect(zoneFor('KR')).toBe('Asia/Seoul');
  });
  it('splits big countries by longitude', () => {
    expect(zoneFor('US', -118.2, 34)).toBe('America/Los_Angeles');
    expect(zoneFor('US', -87.6, 41.9)).toBe('America/Chicago');
    expect(zoneFor('US', -74, 40.7)).toBe('America/New_York');
    expect(zoneFor('US', -157.8, 21.3)).toBe('Pacific/Honolulu');
    expect(zoneFor('RU', 37.6)).toBe('Europe/Moscow');
    expect(zoneFor('AU', 115.9)).toBe('Australia/Perth');
  });
  it('falls back to the country main zone, then to longitude, then to nothing', () => {
    expect(zoneFor('US')).toBe('America/New_York');
    expect(zoneFor('XX', 135)).toBe('Etc/GMT-9');
    expect(zoneFor('XX', -75)).toBe('Etc/GMT+5');
    expect(zoneFor('')).toBeNull();
  });
  it('tells the time there, and whether it is night', () => {
    expect(clockAt('Europe/London', NIGHT_LONDON)).toEqual({ time: '12:13 AM', night: true });
    expect(clockAt('Europe/London', NOON_LONDON)).toEqual({ time: '12:00 PM', night: false });
  });
  it('labels the place in capitals, UK for GB', () => {
    expect(placeLabel('GB', 'London')).toBe('LONDON, UK');
    expect(placeLabel('US', '')).toBe('US');
    expect(placeLabel('', 'Somewhere')).toBe('');
    expect(placeLabel('DE', 'Nordrhein-Westfalen')).toBe('NORDRHEIN-WEST…, DE');
  });
});

describe('the scroller line', () => {
  it('reads place · language · time · signal', () => {
    const s = { countrycode: 'GB', state: 'London', language: 'english', codec: 'MP3', bitrate: 48 };
    expect(tickerText(s, NIGHT_LONDON)).toBe('● LONDON, UK · ENGLISH · ☾ 12:13 AM · MP3 48K');
  });
  it('skips what a station does not say (no country: no place, no time; bitrate 0 → 128)', () => {
    const s = { countrycode: '', state: '', language: 'spanish,english', codec: 'AAC+', bitrate: 0 };
    expect(tickerText(s, NOON_LONDON)).toBe('● SPANISH · AAC+ 128K');
  });
  it('never throws on bad directory data (out-of-range coordinates, wrong types)', () => {
    expect(zoneFor('XX', 500)).toBeNull();
    expect(zoneFor('US', Number.NaN)).toBe('America/New_York');
    const bad = { countrycode: 42 as unknown as string, state: {} as unknown as string, geo_long: 900, geo_lat: -400, language: null as unknown as string, codec: 'MP3', bitrate: 128 };
    expect(() => tickerText(bad, NOON_LONDON)).not.toThrow();
    expect(tickerText({ countrycode: 'ZZ', state: '', geo_long: 999, language: '', codec: 'MP3', bitrate: 128 }, NOON_LONDON)).toBe('● ZZ · MP3 128K');
  });

  it('day shows a sun', () => {
    const s = { countrycode: 'GB', state: '', language: '', codec: 'MP3', bitrate: 128 };
    expect(tickerText(s, NOON_LONDON)).toBe('● UK · ☀ 12:00 PM · MP3 128K');
  });
});
