// src/audio/engine.ts — the audio engine: one audio element for every station.
// Static covers the gap while a stream connects or stalls. A dead stream is retried 3 times,
// then the dial skips to the next channel. A stream that hasn't started after CONNECT_MS counts as dead.
import { afterFailure } from '../data/source';

export const CONNECT_MS = 8000;

export interface AudioLike {
  src: string; volume: number;
  play(): Promise<void>; pause(): void; load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, fn: () => void): void;
}
export type EngineState = 'idle' | 'connecting' | 'playing' | 'paused';
export interface Tune { key: string; url: string }
export interface Engine {
  play(t: Tune): void; pause(): void; setVolume(v: number): void;
  state(): EngineState; current(): string | null;
}

export function createEngine(
  deps: { audio: AudioLike; staticOn(): void; staticOff(): void },
  hooks: { onSkip(): void; onState?(s: EngineState): void },
): Engine {
  const { audio } = deps;
  let st: EngineState = 'idle';
  let tune: Tune | null = null;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const set = (s: EngineState) => { if (s !== st) { st = s; hooks.onState?.(s); } };
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const arm = () => { clear(); timer = setTimeout(fail, CONNECT_MS); };

  const start = () => {
    if (!tune) return;
    audio.src = tune.url;
    audio.load();
    set('connecting'); deps.staticOn(); arm();
    audio.play().catch(() => { /* blocked or refused: the CONNECT_MS timer counts it as a failure */ });
  };

  function fail() {
    if (st === 'paused' || st === 'idle' || !tune) return;
    clear();
    if (afterFailure(failures) === 'retry') { failures++; start(); return; }
    failures = 0;
    audio.pause(); deps.staticOff(); set('idle');   // the dial decides what plays next
    hooks.onSkip();
  }

  audio.addEventListener('playing', () => {
    if (st !== 'connecting') return;
    clear(); failures = 0; deps.staticOff(); set('playing');
  });
  audio.addEventListener('error', () => { if (st === 'connecting' || st === 'playing') fail(); });
  const stall = () => { if (st === 'playing') { set('connecting'); deps.staticOn(); arm(); } };
  audio.addEventListener('waiting', stall);
  audio.addEventListener('stalled', stall);

  return {
    play(t) {
      if (tune && t.key === tune.key && (st === 'playing' || st === 'connecting')) return;
      if (!tune || t.key !== tune.key) failures = 0;
      tune = t; start();
    },
    pause() {
      clear(); audio.pause(); audio.removeAttribute('src'); audio.load();
      deps.staticOff(); set('paused');
    },
    setVolume(v) { audio.volume = Math.min(1, Math.max(0, v)); },
    state: () => st,
    current: () => tune?.key ?? null,
  };
}
