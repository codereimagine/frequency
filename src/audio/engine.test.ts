import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createEngine, CONNECT_MS, type AudioLike } from './engine';

class FakeAudio implements AudioLike {
  src = ''; volume = 1; plays = 0; pauses = 0; loads = 0; rejectPlay = false;
  private ls: Record<string, (() => void)[]> = {};
  play() { this.plays++; return this.rejectPlay ? Promise.reject(new Error('blocked')) : Promise.resolve(); }
  pause() { this.pauses++; }
  load() { this.loads++; }
  removeAttribute(n: string) { if (n === 'src') this.src = ''; }
  addEventListener(t: string, fn: () => void) { (this.ls[t] ??= []).push(fn); }
  emit(t: string) { (this.ls[t] ?? []).forEach((f) => f()); }
}

const A = { key: 'a', url: 'https://a.example/stream' };
const B = { key: 'b', url: 'https://b.example/stream' };

function setup() {
  const audio = new FakeAudio();
  const log: string[] = [];
  const onSkip = vi.fn();
  const states: string[] = [];
  const engine = createEngine({
    audio, staticOn: () => log.push('static-on'), staticOff: () => log.push('static-off'),
  }, { onSkip, onState: (s) => states.push(s) });
  return { audio, log, onSkip, states, engine };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('audio engine', () => {
  it('connects with static, then plays and fades the static out', () => {
    const { audio, log, engine, states } = setup();
    engine.play(A);
    expect(audio.src).toBe(A.url);
    expect(audio.plays).toBe(1);
    expect(engine.state()).toBe('connecting');
    expect(log).toEqual(['static-on']);
    audio.emit('playing');
    expect(engine.state()).toBe('playing');
    expect(log).toEqual(['static-on', 'static-off']);
    expect(states).toEqual(['connecting', 'playing']);
  });

  it('retries a dead stream 3 times, then skips to the next station', () => {
    const { audio, engine, onSkip } = setup();
    engine.play(A);
    for (let i = 0; i < 3; i++) { audio.emit('error'); expect(onSkip).not.toHaveBeenCalled(); }
    expect(audio.loads).toBeGreaterThanOrEqual(3); // each retry reloads the same stream
    expect(audio.src).toBe(A.url);
    audio.emit('error');
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('gives up on a stream that never starts after CONNECT_MS (counts as a failure)', () => {
    const { audio, engine, onSkip } = setup();
    engine.play(A);
    for (let i = 0; i < 4; i++) vi.advanceTimersByTime(CONNECT_MS + 1);
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(CONNECT_MS).toBe(8000);
    audio.emit('playing'); // a late start after skipping is harmless
  });

  it('a stall while playing brings static back and recovers when audio resumes', () => {
    const { audio, log, engine } = setup();
    engine.play(A); audio.emit('playing'); log.length = 0;
    audio.emit('waiting');
    expect(log).toEqual(['static-on']);
    expect(engine.state()).toBe('connecting');
    audio.emit('playing');
    expect(engine.state()).toBe('playing');
  });

  it('pause stops the stream download and the static', () => {
    const { audio, log, engine } = setup();
    engine.play(A); audio.emit('playing'); log.length = 0;
    engine.pause();
    expect(audio.pauses).toBe(1);
    expect(audio.src).toBe('');
    expect(engine.state()).toBe('paused');
    expect(log).toEqual(['static-off']);
    vi.advanceTimersByTime(CONNECT_MS * 2);
    expect(engine.state()).toBe('paused');
  });

  it('playing the same station again while it plays does nothing', () => {
    const { audio, engine } = setup();
    engine.play(A); audio.emit('playing');
    engine.play({ ...A });
    expect(audio.plays).toBe(1);
  });

  it('switching station resets the failure count', () => {
    const { audio, engine, onSkip } = setup();
    engine.play(A); audio.emit('error'); audio.emit('error'); audio.emit('error');
    engine.play(B);
    expect(audio.src).toBe(B.url);
    audio.emit('error');
    expect(onSkip).not.toHaveBeenCalled();
    expect(engine.current()).toBe('b');
  });

  it('a blocked play() (autoplay policy) counts as a failure, not a crash', async () => {
    const { audio, engine, onSkip } = setup();
    audio.rejectPlay = true;
    engine.play(A);
    await Promise.resolve(); await Promise.resolve();
    expect(engine.state()).toBe('connecting');
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('after a skip the static stops and the same station can be tried again (one-station band)', () => {
    const { audio, log, engine, onSkip } = setup();
    engine.play(A);
    for (let i = 0; i < 4; i++) audio.emit('error');
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(log.at(-1)).toBe('static-off');
    expect(engine.state()).toBe('idle');
    const before = audio.plays;
    engine.play(A);
    expect(audio.plays).toBe(before + 1);
  });

  it('volume is clamped to 0..1', () => {
    const { audio, engine } = setup();
    engine.setVolume(1.7); expect(audio.volume).toBe(1);
    engine.setVolume(-2); expect(audio.volume).toBe(0);
    engine.setVolume(0.4); expect(audio.volume).toBe(0.4);
  });
});
