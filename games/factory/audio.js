// Short synthesised sounds and a quiet factory hum that grows with the number of running
// machines. Nothing is loaded from files.
export class Sound {
  constructor() {
    this.vol = 0.7;
    this.ambVol = 0.5;
    this.ctx = null;
    this.last = {};
  }
  ensure() {
    if (this.ctx || this.failed) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.vol;
      this.master.connect(this.ctx.destination);
      // hum: filtered noise plus a low tone
      const n = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < n; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = b * 6; }
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      this.hum = this.ctx.createGain(); this.hum.gain.value = 0;
      src.connect(lp).connect(this.hum).connect(this.master);
      const osc = this.ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 50;
      const og = this.ctx.createGain(); og.gain.value = 0.05;
      const olp = this.ctx.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 160;
      osc.connect(olp).connect(og).connect(this.hum);
      src.start(); osc.start();
    } catch { this.failed = true; this.ctx = null; }
    return this.ctx;
  }
  resume() { const c = this.ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setAmbience(v) { this.ambVol = v; }
  // level 0..1 from the number of active machines
  setHum(level) {
    if (!this.hum) return;
    const t = this.ctx.currentTime;
    this.hum.gain.setTargetAtTime(Math.min(1, level) * 0.22 * this.ambVol, t, 0.6);
  }
  tone(f, dur, type = 'sine', gain = 0.2, slide = 0, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, gain = 0.2, freq = 800, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const n = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = c.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
  }
  play(kind) {
    if (!this.ensure() || this.vol <= 0) return;
    const now = performance.now();
    if (now - (this.last[kind] || 0) < 60) return;
    this.last[kind] = now;
    switch (kind) {
      case 'click': this.tone(880, 0.05, 'triangle', 0.08); break;
      case 'place': this.noise(0.08, 0.35, 300); this.tone(140, 0.12, 'square', 0.08, 0.6); break;
      case 'remove': this.noise(0.25, 0.4, 600); this.tone(220, 0.2, 'sawtooth', 0.06, 0.4); break;
      case 'error': this.tone(180, 0.14, 'square', 0.08); this.tone(140, 0.16, 'square', 0.07, 1, 0.08); break;
      case 'coin': this.tone(988, 0.08, 'triangle', 0.12); this.tone(1319, 0.18, 'triangle', 0.12, 1, 0.07); break;
      case 'research': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.1, 1, i * 0.09)); break;
      case 'goal': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.12, 1, i * 0.08)); break;
      case 'warn': this.tone(440, 0.12, 'sine', 0.1); this.tone(330, 0.2, 'sine', 0.1, 1, 0.13); break;
      default: break;
    }
  }
  close() { try { this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }
}
