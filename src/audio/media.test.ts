import { describe, expect, it, vi } from 'vitest';
import { bindMediaSession, type MediaSessionLike } from './media';

function fakeSession() {
  const handlers: Record<string, (() => void) | null> = {};
  const s: MediaSessionLike & { handlers: typeof handlers } = {
    handlers, metadata: null, playbackState: 'none',
    setActionHandler: (a, h) => { handlers[a] = h; },
  };
  return s;
}
class Meta { constructor(public init: { title: string; artist: string; album: string }) {} }

describe('lock-screen controls', () => {
  it('wires play, pause and next to the dial', () => {
    const s = fakeSession();
    const play = vi.fn(), pause = vi.fn(), next = vi.fn();
    bindMediaSession(s, Meta, { play, pause, next });
    s.handlers.play?.(); s.handlers.pause?.(); s.handlers.nexttrack?.();
    expect([play.mock.calls.length, pause.mock.calls.length, next.mock.calls.length]).toEqual([1, 1, 1]);
  });

  it('shows the station name and band on the lock screen', () => {
    const s = fakeSession();
    const ms = bindMediaSession(s, Meta, { play() {}, pause() {}, next() {} });
    ms.show({ station: 'Jazz FM', band: 'JAZZ', playing: true });
    expect((s.metadata as unknown as Meta).init).toEqual({ title: 'Jazz FM', artist: 'JAZZ', album: 'frequency' });
    expect(s.playbackState).toBe('playing');
    ms.show({ station: 'Jazz FM', band: 'JAZZ', playing: false });
    expect(s.playbackState).toBe('paused');
  });

  it('is a quiet no-op where the browser has no Media Session', () => {
    const ms = bindMediaSession(undefined, undefined, { play() {}, pause() {}, next() {} });
    expect(() => ms.show({ station: 'x', band: 'y', playing: true })).not.toThrow();
  });
});
