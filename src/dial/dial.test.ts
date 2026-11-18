import { describe, it, expect } from 'vitest';
import { angleFor, indexAt, turn, channelOf, signature, polar, hash32, nextSet, meters } from './dial';
import { BAND_SETS } from './sets';

describe('knob geometry', () => {
  it('spreads channels over a 270° sweep', () => {
    expect(angleFor(0, 25)).toBe(-135);
    expect(angleFor(24, 25)).toBe(135);
    expect(angleFor(12, 25)).toBe(0);
  });
  it('finds the channel under the pointer from the rotation', () => {
    expect(indexAt(135, 25)).toBe(0);
    expect(indexAt(-135, 25)).toBe(24);
    expect(indexAt(0, 25)).toBe(12);
    expect(indexAt(999, 25)).toBe(0);
  });
  it('a single channel sits at the top', () => {
    expect(angleFor(0, 1)).toBe(0);
    expect(indexAt(0, 1)).toBe(0);
  });
  it('turning follows the finger, wraps across ±180° and clamps to the sweep', () => {
    expect(turn(0, 10, 30)).toBe(20);
    expect(turn(0, 170, -170)).toBe(20);
    expect(turn(0, 10, 170)).toBe(135);
    expect(turn(-130, 0, -20)).toBe(-135);
  });
});

describe('channels across five bands', () => {
  const counts = [3, 1, 4, 0, 2];
  it('maps a channel to its band and its place inside the band', () => {
    expect(channelOf(0, counts)).toEqual({ band: 0, pos: 0, of: 3 });
    expect(channelOf(2, counts)).toEqual({ band: 0, pos: 2, of: 3 });
    expect(channelOf(3, counts)).toEqual({ band: 1, pos: 0, of: 1 });
    expect(channelOf(7, counts)).toEqual({ band: 2, pos: 3, of: 4 });
    expect(channelOf(8, counts)).toEqual({ band: 4, pos: 0, of: 2 });
    expect(channelOf(9, counts)).toEqual({ band: 4, pos: 1, of: 2 }); // empty band skipped
  });
});

describe('channel signature (spec §4)', () => {
  it('hashes a station id to a stable 32-bit number', () => {
    expect(hash32('abc')).toBe(hash32('abc'));
    expect(hash32('abc')).not.toBe(hash32('abd'));
    expect(hash32('abc')).toBeGreaterThanOrEqual(0);
  });
  it('builds peaks from the dial position, size from bitrate, twist from the id', () => {
    const r = BAND_SETS[0][3].rhythm;            // AMBIENT: speed 0.06, harm 0
    const g = signature({ index: 0, total: 25, bitrate: 320, uuid: 'x', rhythm: r, t: 0 });
    expect(g.lobes).toBe(3);
    expect(g.amp).toBe(12);
    expect(g.speed).toBe(0.06);
    expect(g.harm).toBe(0);
    const last = signature({ index: 24, total: 25, bitrate: 0, uuid: 'x', rhythm: r, t: 0 });
    expect(last.lobes).toBe(12);
    expect(last.amp).toBe(4 + 128 / 320 * 8);    // bitrate 0 treated as 128
    expect(last.lobes2 - 2 * last.lobes).toBe(hash32('x') % 3);
  });
  it('draws a closed polar path', () => {
    const d = polar(() => 86);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });
  it('SIGNAL and LEVEL follow the spec', () => {
    expect(meters({ playing: true, tuning: false, bitrate: 320, env: 1 })).toEqual({ signal: 0.9, level: 0.9 });
    expect(meters({ playing: false, tuning: false, bitrate: 320, env: 1 })).toEqual({ signal: 0.6, level: 0 });
  });
});

describe('BAND switch', () => {
  it('flips 1 → 2 → 3 → 1', () => expect([0, 1, 2].map(nextSet)).toEqual([1, 2, 0]));
  it('has three sets of five bands, each with a colour and a rhythm', () => {
    expect(BAND_SETS.map((s) => s.map((b) => b.id))).toEqual([
      ['jazz', 'news', 'classical', 'ambient', 'talk'],
      ['rock', 'pop', 'hiphop', 'country', 'electronic'],
      ['soul', 'reggae', 'latin', 'blues', 'lofi'],
    ]);
    for (const set of BAND_SETS) {
      expect(new Set(set.map((b) => b.color)).size).toBe(5);
      for (const b of set) expect(b.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('keeps the locked SET 1 colours', () => {
    expect(BAND_SETS[0].map((b) => b.color)).toEqual(['#c08bff', '#ffb347', '#6dffa6', '#5fe6ff', '#ff6bd6']);
  });
});
