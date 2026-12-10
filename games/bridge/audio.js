// Synthesised sounds: building (wood knocks, steel clanks, cable twangs), engines whose pitch
// follows each vehicle's speed, rolling noise, creaking under load, breaking members per
// material, collapse rumble, splashes, hydraulics, ship horn and the result fanfare. Nothing is
// loaded from files.
export class Sound {
  constructor() { this.vol = 0.7; this.ctx = null; this.last = {}; this.engines = new Map(); this.hyd = null; }

  ensure() {
    if (this.ctx || this.failed) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.vol;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = last * 0.55 + w * 0.45; d[i] = last; }
      this.noiseBuf = b;
    } catch { this.failed = true; this.ctx = null; }
    return this.ctx;
  }
  resume() { const c = this.ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }

  tone(f, dur, type = 'sine', gain = 0.2, slide = 0, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, gain = 0.2, freq = 800, delay = 0, q = 0.8, type = 'bandpass') {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // a struck metal part: a few inharmonic partials
  metal(f, dur, gain, delay = 0) { for (const [k, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.9, 0.12]]) this.tone(f * k, dur / (0.6 + k * 0.25), 'sine', gain * a, 0, delay); }

  play(kind, arg) {
    if (!this.ensure() || this.vol <= 0) return;
    const now = performance.now();
    const key = kind + (typeof arg === 'string' ? arg : '');
    if (now - (this.last[key] || 0) < 55) return;
    this.last[key] = now;
    switch (kind) {
      case 'click': this.tone(880, 0.05, 'triangle', 0.06); break;
      case 'tool': this.tone(660, 0.05, 'triangle', 0.05); this.tone(990, 0.06, 'triangle', 0.04, 1, 0.03); break;
      case 'place':
        if (arg === 'wood') { this.noise(0.09, 0.45, 420, 0, 1.4); this.tone(180, 0.1, 'triangle', 0.12, 0.7); }
        else if (arg === 'steel') { this.metal(520, 0.45, 0.07); this.noise(0.05, 0.3, 2600, 0, 1); }
        else if (arg === 'cable') { this.tone(220, 0.5, 'sawtooth', 0.04, 0.98); this.tone(440, 0.3, 'triangle', 0.04); }
        else if (arg === 'concrete') { this.noise(0.18, 0.6, 160, 0, 0.7); this.noise(0.12, 0.2, 900); }
        else if (arg === 'hydraulic') { this.noise(0.25, 0.2, 1800, 0, 0.6); this.metal(300, 0.3, 0.05, 0.05); }
        else { this.noise(0.12, 0.5, 260, 0, 0.9); this.tone(120, 0.14, 'square', 0.05, 0.6); }
        break;
      case 'move': this.noise(0.06, 0.25, 700); break;
      case 'remove': this.noise(0.18, 0.35, 900, 0, 0.6); this.tone(260, 0.16, 'sawtooth', 0.04, 0.5); break;
      case 'joint': this.metal(900, 0.18, 0.05); this.noise(0.04, 0.3, 3000); break;
      case 'error': this.tone(190, 0.1, 'square', 0.06); this.tone(150, 0.13, 'square', 0.05, 1, 0.08); break;
      case 'undo': this.tone(520, 0.06, 'triangle', 0.05, 0.8); break;
      case 'start': [392, 523, 659].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.08, 1, i * 0.06)); break;
      case 'creak': { const f = 300 + Math.random() * 500; this.noise(0.25 + Math.random() * 0.3, 0.06 + 0.1 * (arg || 0), f, 0, 7); this.tone(f * 0.5, 0.3, 'sawtooth', 0.012, 0.85); break; }
      case 'break':
        if (arg === 'wood') { this.noise(0.08, 0.9, 2400, 0, 0.8, 'highpass'); this.noise(0.4, 0.55, 300, 0.02); this.tone(140, 0.25, 'triangle', 0.1, 0.5); }
        else if (arg === 'cable') { this.tone(900, 0.4, 'sawtooth', 0.08, 0.2); this.noise(0.15, 0.6, 3000, 0, 0.7, 'highpass'); }
        else if (arg === 'concrete') { this.noise(0.6, 0.8, 200, 0, 0.6); this.noise(0.4, 0.4, 1200, 0.05); }
        else if (arg === 'hydraulic') { this.noise(0.6, 0.5, 2500, 0, 0.5); this.metal(240, 0.7, 0.08); }
        else { this.metal(380 + Math.random() * 120, 0.9, 0.12); this.noise(0.1, 0.8, 3200, 0, 0.8, 'highpass'); this.noise(0.4, 0.4, 260, 0.03); }
        break;
      case 'collapse': this.noise(1.8, 0.9, 110, 0, 0.6); this.noise(1.2, 0.4, 500, 0.1); break;
      case 'impact': this.noise(0.3, Math.min(0.8, 0.2 + (arg || 0) * 0.08), 140, 0, 0.8); break;
      case 'splash': this.noise(0.9, 0.7, 700, 0, 0.5); this.noise(0.5, 0.4, 2400, 0.05, 0.6, 'highpass'); break;
      case 'horn': this.tone(110, 1.3, 'sawtooth', 0.09); this.tone(146, 1.3, 'sawtooth', 0.07); break;
      case 'lock': this.metal(420, 0.25, 0.06); this.noise(0.06, 0.4, 600); break;
      case 'arrive': this.tone(988, 0.08, 'triangle', 0.08); this.tone(1319, 0.14, 'triangle', 0.08, 1, 0.07); break;
      case 'success': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.38, 'triangle', 0.11, 1, i * 0.1)); break;
      case 'star': this.tone(1047 + (arg || 0) * 262, 0.4, 'triangle', 0.1); this.tone(2094 + (arg || 0) * 524, 0.3, 'sine', 0.04); break;
      case 'fail': [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.32, 'sawtooth', 0.05, 1, i * 0.14)); break;
      default: break;
    }
  }

  // continuous engine of a vehicle: s = { speed 0..1, load 0..1, vol 0..1 }
  engine(id, kind, s) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    let E = this.engines.get(id);
    if (!E) {
      if (s.vol <= 0.001) return;
      const heavy = /truck|bus|dump|heavy|tractor/.test(kind);
      const o = c.createOscillator(); o.type = 'sawtooth';
      const o2 = c.createOscillator(); o2.type = 'square';
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = heavy ? 380 : 700;
      const g = c.createGain(); g.gain.value = 0;
      const rn = c.createBufferSource(); rn.buffer = this.noiseBuf; rn.loop = true;
      const rf = c.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 500; rf.Q.value = 0.6;
      const rg = c.createGain(); rg.gain.value = 0;
      o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.master);
      rn.connect(rf).connect(rg).connect(this.master);
      o.start(); o2.start(); rn.start();
      E = { o, o2, lp, g, rg, rf, heavy };
      this.engines.set(id, E);
    }
    const base = E.heavy ? 32 : 55, f = base + s.speed * (E.heavy ? 50 : 110) + s.load * 12;
    E.o.frequency.setTargetAtTime(f, t, 0.08); E.o2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
    E.lp.frequency.setTargetAtTime((E.heavy ? 260 : 450) + s.load * 600 + s.speed * 400, t, 0.1);
    E.g.gain.setTargetAtTime(s.vol * (0.05 + s.load * 0.05), t, 0.1);
    E.rg.gain.setTargetAtTime(s.vol * Math.min(1, s.speed) * (s.bridge ? 0.09 : 0.05), t, 0.1);
    E.rf.frequency.setTargetAtTime(s.bridge ? 300 : 600, t, 0.2);
  }
  stopEngine(id) {
    const E = this.engines.get(id);
    if (!E || !this.ctx) return;
    const t = this.ctx.currentTime;
    E.g.gain.setTargetAtTime(0, t, 0.1); E.rg.gain.setTargetAtTime(0, t, 0.1);
    setTimeout(() => { try { E.o.stop(); E.o2.stop(); E.rf.disconnect(); } catch { /* stopped */ } }, 400);
    this.engines.delete(id);
  }
  stopAll() { for (const id of [...this.engines.keys()]) this.stopEngine(id); this.hydraulics(0); }

  // hum of moving cylinders
  hydraulics(level) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (!this.hyd && level > 0) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 88;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(lp).connect(g); n.connect(hp).connect(g); g.connect(this.master);
      o.start(); n.start();
      this.hyd = { o, n, g };
    }
    if (this.hyd) this.hyd.g.gain.setTargetAtTime(level * 0.05, t, 0.15);
  }

  close() { this.stopAll(); try { this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }
}
