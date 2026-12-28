// src/App.tsx — the frequency dial (design B · Mission Control, locked 2026-10-27, band switch 2026-11-15)
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BAND_SETS } from './dial/sets';
import { angleFor, channelOf, hash32, indexAt, meters, nextSet, polar, pt, signature, turn, wave } from './dial/dial';
import { createDialSound } from './dial/sound';
import { kv, useBands } from './dial/useBands';
import { phoneLanguage } from './data/source';
import type { Station } from './data/stations';
import { tickerParts } from './data/where';
import { createEngine, type EngineState } from './audio/engine';
import { bindMediaSession, type MediaSessionLike } from './audio/media';

const sound = createDialSound();
const audioEl = typeof Audio === 'function' ? new Audio() : null;
if (audioEl) audioEl.preload = 'none';
// The engine and lock-screen controls live outside React; the dial plugs its handlers in here.
const dial: { skip(): void; setPlaying(on: boolean): void; setState(s: EngineState): void } = { skip() {}, setPlaying() {}, setState() {} };
const engine = audioEl && createEngine(
  { audio: audioEl, staticOn: sound.staticOn, staticOff: sound.staticOff },
  { onSkip: () => dial.skip(), onState: (s) => dial.setState(s) },
);
const media = bindMediaSession(
  typeof navigator !== 'undefined' ? (navigator as unknown as { mediaSession?: MediaSessionLike }).mediaSession : undefined,
  typeof MediaMetadata === 'function' ? MediaMetadata : undefined,
  { play: () => dial.setPlaying(true), pause: () => dial.setPlaying(false), next: () => dial.skip() },
);
/** Deterministic jitter for the static look (changes with each animation tick, not on every render). */
const noise = (t: number, k: number) => (hash32(`${t}:${k}`) % 1000) / 1000 - 0.5;
const GAP = '\u00a0\u00a0\u00a0\u00a0';
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// static SVG geometry (computed once)
const TICKS = Array.from({ length: 49 }, (_, i) => {
  const a = -135 + (i * 270) / 48; const [x1, y1] = pt(a, 146); const [x2, y2] = pt(a, i % 4 === 0 ? 132 : 140);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
}).join('');
const KNURL = Array.from({ length: 120 }, (_, i) => {
  const [x1, y1] = pt(i * 3, 169); const [x2, y2] = pt(i * 3, 156);
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
}).join('');

export default function App() {
  const [setIdx, setSetIdx] = useState(0);
  const set = BAND_SETS[setIdx];
  const language = useMemo(() => phoneLanguage(typeof navigator !== 'undefined' ? navigator.language : ''), []);
  const bands = useBands(set, language);

  const counts = bands.map((b) => b.stations.length);
  const channels: Station[] = bands.flatMap((b) => b.stations);
  const n = Math.max(1, channels.length);

  const [rot, setRot] = useState(135);            // channel 0 under the pointer
  const [tuning, setTuning] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const lastA = useRef(0);
  const vel = useRef(0);                            // deg per ms, for momentum
  const lastMove = useRef(0);
  const lastIdx = useRef(0);
  const anim = useRef(0);

  const idx = indexAt(rot, n);
  const ch = channelOf(idx, counts.some((c) => c > 0) ? counts : [1, 0, 0, 0, 0]);
  const band = set[ch.band];
  const station = channels[idx];

  // remember the band set
  useEffect(() => { void kv().get('bandSet').then((v) => { if (typeof v === 'number' && v >= 0 && v < 3) setSetIdx(v); }).catch(() => {}); }, []);

  // open the audio device while idle, not on the first touch
  useEffect(() => {
    const ric = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    const id = ric ? ric(() => sound.warm()) : window.setTimeout(() => sound.warm(), 1500);
    return () => { const cic = (window as unknown as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback; if (ric && cic) cic(id); else clearTimeout(id); };
  }, []);

  // signature animation: ~14 fps on requestAnimationFrame, paused when hidden or reduced motion
  useEffect(() => {
    if (reducedMotion()) return;
    let raf = 0; let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 70) return;
      last = now; setT((x) => x + 1);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const snapTo = useCallback((i: number) => {
    cancelAnimationFrame(anim.current);
    setRot(-angleFor(i, n));
    setTuning(false);
    sound.staticOff();
  }, [n]);

  // ── the audio engine (P3): the dial drives one audio element ──
  const [engineState, setEngineState] = useState<EngineState>('idle');
  // fit the whole radio on screen: when the visible height is short (browser bars showing), the knob
  // shrinks as one piece (zoom keeps its proportions) just enough; tall screens keep it at full size.
  const cabRef = useRef<HTMLElement>(null);
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const KNOB = 290, GRILLE_MIN = 28;
    const measure = () => {
      const cab = cabRef.current; if (!cab) return;
      const knob = cab.querySelector('.fq-knob')?.getBoundingClientRect().height ?? KNOB;
      const grille = cab.querySelector('.fq-grille')?.getBoundingClientRect().height ?? GRILLE_MIN;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const rest = cab.scrollHeight - knob - (grille - GRILLE_MIN);   // everything but the knob, grille at its minimum
      const k = Math.min(1, Math.max(0.75, (vh - rest) / KNOB));   // floor: PLAY stays ~39px, still easy to tap
      setFit((old) => (Math.abs(old - k) > 0.005 ? k : old));
    };
    const raf = requestAnimationFrame(measure);
    addEventListener('resize', measure); window.visualViewport?.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', measure); window.visualViewport?.removeEventListener('resize', measure); };
  }, []);
  const [now, setNow] = useState(() => new Date());
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const clock = setInterval(() => setNow(new Date()), 30000);
    const cycle = reducedMotion() ? setInterval(() => setTick((x) => x + 1), 4000) : 0;
    return () => { clearInterval(clock); if (cycle) clearInterval(cycle); };
  }, []);
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  useEffect(() => {
    dial.skip = () => snapTo((idx + 1) % n);
    dial.setPlaying = setPlaying;
    dial.setState = setEngineState;
  }, [snapTo, idx, n]);
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  useEffect(() => { void kv().get('volume').then((v) => { if (typeof v === 'number') engine?.setVolume(v); }).catch(() => {}); }, []);

  // when the directory's list replaces the on-device one, keep the playing station under the needle
  // (adjusted during render, so the engine never hears the wrong station)
  const sig = channels.map((c) => c.stationuuid).join();
  const [prevSig, setPrevSig] = useState(sig);
  if (sig !== prevSig) {
    setPrevSig(sig);
    const cur = playing && !tuning ? engine?.current() : null;
    const j = cur ? channels.findIndex((c) => c.stationuuid === cur) : -1;
    if (j >= 0 && j !== idx) setRot(-angleFor(j, n));
  }

  const key0 = station?.stationuuid; const url0 = station?.url_resolved;
  useEffect(() => {
    if (!engine) return;
    if (playing && !tuning && key0 && url0 && online) engine.play({ key: key0, url: url0 });
    else if (!playing || !online) engine.pause();
  }, [playing, tuning, key0, url0, online]);

  const name0 = station?.name;
  useEffect(() => {
    if (name0) media.show({ station: name0, band: band.label, playing });
  }, [name0, band.label, playing]);

  // a soft click each time the pointer crosses a station
  useEffect(() => {
    if (tuning && idx !== lastIdx.current) sound.click();
    lastIdx.current = idx;
  }, [idx, tuning]);

  const pointerAngle = (e: PointerEvent<HTMLDivElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientX - (b.left + b.width / 2), -(e.clientY - (b.top + b.height / 2))) * 180) / Math.PI;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    cancelAnimationFrame(anim.current);
    lastA.current = pointerAngle(e); lastMove.current = performance.now(); vel.current = 0;
    setTuning(true); sound.staticOn();
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!tuning) return;
    const a = pointerAngle(e); const now = performance.now(); const a0 = lastA.current; const t0 = lastMove.current;
    setRot((r) => {
      const nr = turn(r, a0, a);
      const dt = Math.max(1, now - t0);
      vel.current = 0.7 * vel.current + 0.3 * ((nr - r) / dt);
      return nr;
    });
    lastA.current = a; lastMove.current = now;
  };
  const up = () => {
    if (!tuning) return;
    if (reducedMotion() || Math.abs(vel.current) < 0.05) { snapTo(indexAt(rot, n)); return; }
    // gentle momentum, then snap to the nearest station
    let v = vel.current; let prev = performance.now(); let r = rot;
    const step = (now: number) => {
      const dt = now - prev; prev = now;
      r = Math.max(-135, Math.min(135, r + v * dt)); v *= Math.pow(0.992, dt);
      setRot(r);
      if (Math.abs(v) > 0.01 && r > -135 && r < 135) anim.current = requestAnimationFrame(step);
      else snapTo(indexAt(r, n));
    };
    anim.current = requestAnimationFrame(step);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); snapTo(Math.min(n - 1, idx + 1)); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); snapTo(Math.max(0, idx - 1)); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
  };
  const flipBand = () => {
    const next = nextSet(setIdx);
    setSetIdx(next); void kv().set('bandSet', next).catch(() => {});
    sound.staticOn(); setTimeout(() => sound.staticOff(), reducedMotion() ? 0 : 450);
    setRot(135); // first channel of the new set's first band
  };

  // the wave ring and gauges
  const tt = reducedMotion() ? 0 : t;
  const g = station ? signature({ index: idx, total: n, bitrate: station.bitrate, uuid: station.stationuuid, rhythm: band.rhythm, t: tt }) : null;
  let halo: string; let echo: string;
  if (tuning) { halo = polar((a) => 84 + noise(t, a) * 30); echo = polar((a) => 98 + noise(t, a + 1000) * 12); }
  else if (playing && g) { halo = polar(wave(g, tt, 86, false)); echo = polar(wave(g, tt, 100, true)); }
  else { halo = polar(() => 86); echo = polar(() => 100); }
  const m = tuning ? { signal: 0.25 + noise(t, -1) * 0.2, level: 0.5 + noise(t, -2) }
    : meters({ playing: playing && !!station, tuning, bitrate: station?.bitrate ?? 128, env: g?.env ?? 0 });

  const onAir = playing && !tuning && !!station;
  const kbps = station ? (station.bitrate > 0 ? station.bitrate : 128) : 128;
  const loading = bands.every((b) => b.source === 'loading');
  const status = tuning ? 'TUNING' : !station ? (loading ? 'SEARCHING' : 'NO SIGNAL')
    : playing ? (!online ? 'NO SIGNAL' : engineState === 'connecting' ? 'CONNECTING' : `ON AIR ${kbps}K`) : 'HOLD';
  const name = tuning ? 'static . . .' : station ? station.name : loading ? 'searching . . .' : 'no signal';
  const needlePos = ch.of > 1 ? ch.pos / (ch.of - 1) : 0;

  // footer scroller: where the station is, its local time, its signal (2026-12-27)
  const ticker = station ? tickerParts(station, now) : ['NO SIGNAL'];
  const line = `● ${ticker.join(' · ')}`;
  const still = reducedMotion();

  const dots = set.map((b, bi) => {
    let d = '';
    const start = counts.slice(0, bi).reduce((a, c) => a + c, 0);
    for (let j = 0; j < counts[bi]; j++) {
      const [x, y] = pt(angleFor(start + j, n), 124);
      d += `M${(x - 3.4).toFixed(1)} ${y.toFixed(1)}a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0`;
    }
    return { d, color: b.color };
  });

  return (
    <main className="fq-cabinet" ref={cabRef}>
      <div className="fq-console fq-hammer">
        <span className="fq-screw tl" /><span className="fq-screw tr" /><span className="fq-screw bl" /><span className="fq-screw br" />

        <div className="fq-top">
          <div className="fq-plate"><h1>FREQUENCY</h1></div>
          <span className="fq-band-wrap">
            {/* the 1·2·3 marks sit outside the button, so its accessible name is just "Band set n of 3" */}
            <svg className="fq-band-marks" width="56" height="12" viewBox="0 0 56 12" aria-hidden="true">
              {[0, 1, 2].map((k) => <text key={k} x={9 + k * 19} y="10" textAnchor="middle" className={setIdx === k ? 'on' : ''}>{k + 1}</text>)}
            </svg>
            <button type="button" className="fq-band" onClick={flipBand} aria-label={`Band set ${setIdx + 1} of 3`}>
              <span className="fq-band-knob" style={{ transform: `rotate(${(setIdx - 1) * 45}deg)` }} />
            </button>
            <span className="fq-tapnote" aria-hidden="true">◂ TAP TO SWITCH</span>
          </span>
          <div className="fq-lamp">
            <span className="fq-lamp-dot" style={{ background: onAir ? '#ff3b2f' : '#4a524c', boxShadow: `0 0 8px ${onAir ? '#ff3b2f' : '#4a524c'}` }} />
            <span className="fq-lamp-word">{onAir ? 'ON AIR' : 'STANDBY'}</span>
          </div>
        </div>

        <div className="fq-scale">
          {set.map((b, bi) => (
            <div key={b.id} className="fq-row" style={{ opacity: bi === ch.band ? 1 : 0.28 }}>
              <div className="fq-nums" style={{ color: b.color, textShadow: `0 0 4px ${b.color}, 0 0 12px ${b.color}` }}>
                {b.nums.map((x) => <span key={x}>{x}</span>)}
              </div>
              <div className="fq-rule" style={{ background: b.color, boxShadow: `0 0 6px ${b.color}, 0 0 14px ${b.color}` }} />
              <span className={`fq-bandname${b.label.length > 5 ? " long" : ""}`} style={{ color: b.color, textShadow: `0 0 6px ${b.color}` }}>{b.label}</span>
            </div>
          ))}
          <div className="fq-needle" style={{ left: `calc(64px + (100% - 82px) * ${needlePos.toFixed(3)})` }} />
          <div className="fq-readout">
            <span className="fq-station" style={{ color: band.color, textShadow: `0 0 8px ${band.color}` }}>{name}</span>
            <span className="fq-status">{status} · CH {String(idx + 1).padStart(2, '0')}</span>
          </div>
        </div>

        <div className="fq-knob" style={{ zoom: fit }}>
          <svg width="290" height="290" viewBox="0 0 342 342" aria-hidden="true" className="fq-abs">
            <circle cx="171" cy="171" r="171" fill="#161917" />
            <circle cx="171" cy="171" r="146" fill="#050605" />
            <path d={halo} stroke={band.color} strokeWidth="3" fill="none" strokeLinejoin="round" opacity={onAir || tuning ? 1 : 0.4} style={{ filter: `drop-shadow(0 0 6px ${band.color})` }} />
            <path d={echo} stroke={band.color} strokeWidth="1.4" fill="none" opacity={onAir ? 0.45 : 0.15} />
          </svg>
          <div className="fq-dial" tabIndex={0} role="slider" aria-label="Tuning knob" aria-valuemin={1} aria-valuemax={n}
            aria-valuenow={idx + 1} aria-valuetext={`${band.label} channel ${idx + 1}${station ? `, ${station.name}` : ''}`}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
            <div className="fq-abs" style={{ transform: `rotate(${rot.toFixed(2)}deg)` }}>
              <svg width="290" height="290" viewBox="0 0 342 342" aria-hidden="true">
                <path d={KNURL} stroke="#4a524c" strokeWidth="3.5" fill="none" />
                <circle cx="171" cy="171" r="151" fill="none" stroke="#cfd5cc" strokeWidth="3" />
                <path d={TICKS} stroke="#5d665f" strokeWidth="2" fill="none" />
                {dots.map((d, i) => <path key={i} d={d.d} fill={d.color} style={{ filter: `drop-shadow(0 0 3px ${d.color})` }} />)}
              </svg>
            </div>
          </div>
          <svg width="290" height="290" viewBox="0 0 342 342" aria-hidden="true" className="fq-abs fq-nopoint">
            <path d="M171 2 L161 24 L181 24 Z" fill="#ff3b2f" stroke="#161917" strokeWidth="2" />
          </svg>
          <div className="fq-moon">
            <svg width="118" height="118" viewBox="0 0 124 124" aria-hidden="true" className="fq-abs">
              <circle cx="62" cy="62" r="60" fill="#bdb9ae" />
              <path d="M62 2 A60 60 0 0 1 62 122 A44 60 0 0 0 62 2 Z" fill="#8f8b82" opacity="0.55" />
              <circle cx="36" cy="40" r="9" fill="#a39f95" /><circle cx="84" cy="30" r="6" fill="#a39f95" />
              <circle cx="30" cy="80" r="5" fill="#a39f95" /><circle cx="88" cy="88" r="11" fill="#a39f95" />
              <circle cx="62" cy="62" r="60" fill="none" stroke="#cfd5cc" strokeWidth="3" />
            </svg>
            <div className="fq-keys">
              <button type="button" className="fq-btn fq-play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}
                style={{ background: playing ? '#ffb347' : '#f3ecd8', boxShadow: playing ? '0 0 14px #ffb347' : 'none' }}>
                {playing
                  ? <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" fill="currentColor" /><rect x="14" y="5" width="4" height="14" fill="currentColor" /></svg>
                  : <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 L19 12 L8 19 Z" fill="currentColor" /></svg>}
                <span>{playing ? 'PAUSE' : 'PLAY'}</span>
              </button>
              <button type="button" className="fq-btn fq-next" onClick={() => snapTo((idx + 1) % n)} aria-label="Next station">
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5 L14 12 L5 19 Z M16 5 H19 V19 H16 Z" fill="currentColor" /></svg>
                <span>NEXT</span>
              </button>
            </div>
          </div>
        </div>

        <div className="fq-meters">
          {[{ name: 'SIGNAL', v: m.signal }, { name: 'LEVEL', v: m.level }].map((mt) => (
            <div key={mt.name} className="fq-meter">
              <svg width="130" height="48" viewBox="0 0 140 58" aria-hidden="true">
                <rect x="2" y="2" width="136" height="54" rx="3" fill="#efe3c2" />
                <path d="M22 46 A52 52 0 0 1 118 46" stroke="#3a3326" strokeWidth="1.2" fill="none" />
                <path d="M98 21 A52 52 0 0 1 118 46" stroke="#c0392b" strokeWidth="3" fill="none" />
                <line x1="70" y1="54" x2="70" y2="10" stroke="#1c1c1c" strokeWidth="1.6" transform={`rotate(${(-50 + mt.v * 100).toFixed(1)} 70 54)`} />
                <circle cx="70" cy="54" r="4" fill="#1c1c1c" />
              </svg>
              <span>{mt.name}</span>
            </div>
          ))}
        </div>

        <div className="fq-grille" aria-hidden="true"><span /><span /><span /></div>

        <div className="fq-footer">
          <span className="fq-scroll" role="status" aria-label={ticker.join(', ')}>
            {still
              ? <span className="fq-scroll-still" aria-hidden="true">● {ticker[tick % ticker.length]}</span>
              : <span className="fq-scroll-run" aria-hidden="true" style={{ animationDuration: `${Math.max(10, line.length * 0.3)}s` }}>{line}{GAP}{line}{GAP}</span>}
          </span>
          <span>HTTPS</span>
        </div>
      </div>
    </main>
  );
}
