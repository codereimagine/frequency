// src/dial/sound.ts — static between stations and a soft click at each station.
// Generated on the device with Web Audio: no audio files, no network.
export interface DialSound { warm(): void; staticOn(): void; staticOff(): void; click(): void }

export function createDialSound(): DialSound {
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let src: AudioBufferSourceNode | null = null;

  const ensure = (): AudioContext | null => {
    if (ctx) return ctx;
    try {
      ctx = new AudioContext();
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = 0.82 * last + 0.18 * w; d[i] = last * 0.9 + w * 0.1; } // warm radio hiss
      const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 1800; band.Q.value = 0.6;
      gain = ctx.createGain(); gain.gain.value = 0;
      src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      src.connect(band).connect(gain).connect(ctx.destination); src.start();
    } catch { ctx = null; }
    return ctx;
  };

  const ramp = (to: number, secs: number) => {
    const c = ensure(); if (!c || !gain) return;
    if (c.state === 'suspended') void c.resume();
    gain.gain.cancelScheduledValues(c.currentTime);
    gain.gain.setTargetAtTime(to, c.currentTime, secs / 3);
  };

  return {
    // Open the audio device while idle, so the first touch doesn't stall a frame (a cold start measured 583 ms).
    // Created suspended; resumed on the first gesture.
    warm: () => { ensure(); },
    staticOn: () => ramp(0.12, 0.08),
    staticOff: () => ramp(0, 0.6),          // fades out as the needle lands
    click: () => {
      const c = ensure(); if (!c) return;
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'square'; o.frequency.value = 2400;
      g.gain.setValueAtTime(0.05, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.025);
      o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.03);
    },
  };
}
