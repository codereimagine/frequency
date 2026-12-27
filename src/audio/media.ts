// src/audio/media.ts — lock-screen and headphone controls (Media Session API).
export interface MediaSessionLike {
  metadata: unknown; playbackState: 'none' | 'paused' | 'playing';
  setActionHandler(action: string, handler: (() => void) | null): void;
}
type MetaCtor = new (init: { title: string; artist: string; album: string }) => unknown;

export function bindMediaSession(
  session: MediaSessionLike | undefined, Meta: MetaCtor | undefined,
  actions: { play(): void; pause(): void; next(): void },
) {
  if (session) {
    const on = (a: string, h: () => void) => { try { session.setActionHandler(a, h); } catch { /* action unsupported here */ } };
    on('play', actions.play); on('pause', actions.pause); on('nexttrack', actions.next);
  }
  return {
    show({ station, band, playing }: { station: string; band: string; playing: boolean }) {
      if (!session) return;
      if (Meta) session.metadata = new Meta({ title: station, artist: band, album: 'frequency' });
      session.playbackState = playing ? 'playing' : 'paused';
    },
  };
}
