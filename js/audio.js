// Fully synthesised sound: engine, wind, gate chimes and crash thumps.
// No audio files are needed, and everything degrades gracefully if Web Audio is blocked.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.nodes = null;
    this.enabled = true;
    this.noiseBuffer = null;
  }

  init() {
    if (this.ctx) return true;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.55 : 0;
    this.master.connect(ctx.destination);

    // --- Engine: saw + sub square + triangle, all through a low-pass filter ---
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.3;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 62;
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 31;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.3;
    const osc3 = ctx.createOscillator();
    osc3.type = 'triangle';
    osc3.frequency.value = 124;
    osc3.detune.value = 7;
    const osc3Gain = ctx.createGain();
    osc3Gain.gain.value = 0.42;

    osc1.connect(filter);
    osc2.connect(osc2Gain).connect(filter);
    osc3.connect(osc3Gain).connect(filter);
    filter.connect(engGain).connect(this.master);
    osc1.start();
    osc2.start();
    osc3.start();

    // --- Wind: looped, filtered brown-ish noise ---
    const len = Math.floor(ctx.sampleRate * 2);
    const windBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const wd = windBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.93 + white * 0.07;
      wd[i] = last * 2.8;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = windBuf;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 620;
    windFilter.Q.value = 0.65;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(this.master);
    noise.start();

    // Short white-noise buffer for crash bursts.
    const burst = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.7), ctx.sampleRate);
    const bd = burst.getChannelData(0);
    for (let i = 0; i < bd.length; i++) bd[i] = Math.random() * 2 - 1;
    this.noiseBuffer = burst;

    this.nodes = { engGain, filter, osc1, osc2, osc3, windFilter, windGain };
    return true;
  }

  /** Must be called from a user gesture on iOS. */
  resume() {
    if (!this.init()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(on ? 0.55 : 0, t, 0.04);
    }
  }

  updateEngine(throttle, speed, active) {
    if (!this.ctx || !this.nodes) return;
    const t = this.ctx.currentTime;
    const n = this.nodes;
    const sp = Math.min(1, Math.max(0, speed / 220));
    const freq = 44 + throttle * 54 + sp * 14;
    n.osc1.frequency.setTargetAtTime(freq, t, 0.09);
    n.osc2.frequency.setTargetAtTime(freq * 0.5, t, 0.09);
    n.osc3.frequency.setTargetAtTime(freq * 2.02, t, 0.09);
    n.filter.frequency.setTargetAtTime(210 + throttle * 860 + sp * 280, t, 0.14);
    n.engGain.gain.setTargetAtTime(active ? 0.07 + throttle * 0.05 : 0, t, active ? 0.12 : 0.35);
    n.windFilter.frequency.setTargetAtTime(380 + sp * 980, t, 0.2);
    n.windGain.gain.setTargetAtTime(active ? 0.015 + sp * 0.065 : 0, t, 0.25);
  }

  note(freq, start, dur, type = 'triangle', vol = 0.16, slideTo = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur * 0.9);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(this.master);
    o.start(start);
    o.stop(start + dur + 0.06);
  }

  burst(start, dur, vol, fromFreq, toFreq) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(fromFreq, start);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, toFreq), start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(start);
    src.stop(start + dur + 0.05);
  }

  click() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.note(880, t, 0.08, 'triangle', 0.07, 1320);
  }

  gate(streak) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    const shift = Math.pow(2, Math.min(Math.max(streak - 1, 0), 6) / 24);
    const seq = [523.25, 659.25, 783.99, 1046.5];
    const count = streak >= 3 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      this.note(seq[i] * shift, t + i * 0.07, 0.3, i === count - 1 ? 'sine' : 'triangle', 0.13);
    }
    this.note(seq[count - 1] * shift * 2, t + count * 0.07, 0.45, 'sine', 0.045);
  }

  crash(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    this.burst(t, 0.55, 0.34, kind === 'water' ? 1600 : 900, 140);
    this.note(120, t, 0.5, 'sine', 0.3, 34);
    if (kind === 'water') {
      this.burst(t + 0.05, 0.35, 0.16, 3200, 700);
    }
  }

  finish() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    melody.forEach((f, i) => this.note(f, t + i * 0.11, 0.55, 'triangle', 0.15));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => this.note(f, t + 0.58, 1.1, 'sine', 0.062));
    this.note(1568, t + 0.62, 1.0, 'sine', 0.04);
  }
}
