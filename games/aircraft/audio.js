// Synthesised sounds: engines whose pitch and loudness follow rpm and throttle (piston buzz
// with propeller beat, turbine whine, electric hum), wind that grows with airspeed, rain,
// and short effects for gear, touchdowns, warnings and menus. No audio files are loaded.
export class Sound {
  constructor() { this.vol = 0.7; this.engVol = 0.8; this.ctx = null; this.last = {}; this.engines = null; }

  ensure() {
    if (this.ctx || this.failed) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.vol;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this.makeNoise(2);
    } catch { this.failed = true; this.ctx = null; }
    return this.ctx;
  }
  resume() { const c = this.ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setEngineVolume(v) { this.engVol = v; }

  makeNoise(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last; }
    return b;
  }
  noiseSrc() { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; return s; }

  // continuous layers for the flight: call startFlight(kinds) with the engine types present
  startFlight(kinds) {
    if (!this.ensure()) return;
    this.stopFlight();
    const c = this.ctx, t = c.currentTime;
    const L = { gain: c.createGain(), parts: [] };
    L.gain.gain.value = 0;
    L.gain.connect(this.master);
    const add = (n) => { L.parts.push(n); return n; };
    // piston: two detuned saws through a low pass, amplitude-modulated by the blade pass
    if (kinds.piston || kinds.turboprop) {
      const g = c.createGain(); g.gain.value = 0;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 0.7;
      const o1 = add(c.createOscillator()); o1.type = 'sawtooth';
      const o2 = add(c.createOscillator()); o2.type = 'square';
      const am = c.createGain(); am.gain.value = 0.6;
      const lfo = add(c.createOscillator()); lfo.type = 'sine';
      const lfoG = c.createGain(); lfoG.gain.value = 0.35;
      lfo.connect(lfoG).connect(am.gain);
      o1.connect(lp); o2.connect(lp); lp.connect(am).connect(g).connect(L.gain);
      const nz = add(this.noiseSrc()); const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.6;
      const ng = c.createGain(); ng.gain.value = 0; nz.connect(nf).connect(ng).connect(L.gain);
      L.prop = { g, lp, o1, o2, lfo, ng, nf, turbo: !!kinds.turboprop };
    }
    if (kinds.jet) {
      const nz = add(this.noiseSrc()); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.5;
      const g = c.createGain(); g.gain.value = 0; nz.connect(bp).connect(g).connect(L.gain);
      const rum = add(this.noiseSrc()); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
      const rg = c.createGain(); rg.gain.value = 0; rum.connect(lp).connect(rg).connect(L.gain);
      const wh = add(c.createOscillator()); wh.type = 'sine'; const wg = c.createGain(); wg.gain.value = 0; wh.connect(wg).connect(L.gain);
      L.jet = { g, bp, rg, wh, wg };
    }
    if (kinds.electric) {
      const o = add(c.createOscillator()); o.type = 'triangle'; const g = c.createGain(); g.gain.value = 0;
      const o2 = add(c.createOscillator()); o2.type = 'sine';
      o.connect(g); o2.connect(g); g.connect(L.gain);
      L.elec = { o, o2, g };
    }
    // wind
    const wn = add(this.noiseSrc()); const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.4;
    const wgain = c.createGain(); wgain.gain.value = 0; wn.connect(wf).connect(wgain).connect(L.gain);
    L.wind = { g: wgain, f: wf };
    const rn = add(this.noiseSrc()); const rf = c.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500;
    const rg2 = c.createGain(); rg2.gain.value = 0; rn.connect(rf).connect(rg2).connect(L.gain);
    L.rain = rg2;
    for (const p of L.parts) p.start(t);
    L.gain.gain.setTargetAtTime(1, t, 0.3);
    this.engines = L;
  }

  // s: { rpm 0..1, thr 0..1 per kind, tas m/s, rain 0..1, dist (camera distance), cockpit bool }
  updateFlight(s) {
    const L = this.engines;
    if (!L || !this.ctx) return;
    const t = this.ctx.currentTime, k = 0.08;
    const near = Math.max(0.12, 1 / (1 + Math.max(0, s.dist - 8) / 40)) * this.engVol;
    if (L.prop) {
      const r = s.prop.rpm, th = s.prop.thr;
      const f = L.prop.turbo ? 70 + 60 * r : 28 + 62 * r;
      L.prop.o1.frequency.setTargetAtTime(f, t, k);
      L.prop.o2.frequency.setTargetAtTime(f * 1.503, t, k);
      L.prop.lfo.frequency.setTargetAtTime(f * (L.prop.turbo ? 0.25 : 0.5), t, k);
      L.prop.lp.frequency.setTargetAtTime(380 + 1400 * th + 400 * r, t, k);
      L.prop.g.gain.setTargetAtTime((r > 0.02 ? 0.06 + 0.16 * th + 0.05 * r : 0) * near * (s.cockpit ? 0.8 : 1), t, k);
      L.prop.ng.gain.setTargetAtTime((L.prop.turbo ? 0.05 + 0.1 * r : 0.015 + 0.04 * th) * near * (r > 0.02 ? 1 : 0), t, k);
      L.prop.nf.frequency.setTargetAtTime(L.prop.turbo ? 2200 + 2500 * r : 700 + 900 * r, t, k);
    }
    if (L.jet) {
      const r = s.jet.rpm;
      L.jet.bp.frequency.setTargetAtTime(300 + 2400 * r, t, k);
      L.jet.g.gain.setTargetAtTime((0.03 + 0.18 * r) * near, t, k);
      L.jet.rg.gain.setTargetAtTime((0.05 + 0.3 * r * r + (s.jet.ab ? 0.25 : 0)) * near, t, k);
      L.jet.wh.frequency.setTargetAtTime(1800 + 4200 * r, t, k);
      L.jet.wg.gain.setTargetAtTime(0.012 * r * near, t, k);
    }
    if (L.elec) {
      const r = s.elec.rpm;
      L.elec.o.frequency.setTargetAtTime(180 + 900 * r, t, k);
      L.elec.o2.frequency.setTargetAtTime(360 + 1800 * r, t, k);
      L.elec.g.gain.setTargetAtTime(0.025 * r * near, t, k);
    }
    const w = Math.min(1, (s.tas / 90) ** 2);
    L.wind.g.gain.setTargetAtTime(w * (s.cockpit ? 0.12 : 0.22), t, 0.2);
    L.wind.f.frequency.setTargetAtTime(500 + 1600 * w, t, 0.2);
    L.rain.gain.setTargetAtTime(s.rain * 0.06, t, 0.5);
  }

  pauseFlight(on) { if (this.engines && this.ctx) this.engines.gain.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.1); }

  stopFlight() {
    const L = this.engines;
    if (!L || !this.ctx) { this.engines = null; return; }
    const t = this.ctx.currentTime;
    L.gain.gain.setTargetAtTime(0, t, 0.1);
    setTimeout(() => { for (const p of L.parts) { try { p.stop(); } catch { /* stopped */ } } L.gain.disconnect(); }, 500);
    this.engines = null;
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
  noise(dur, gain = 0.2, freq = 800, delay = 0, q = 0.8) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  play(kind, v = 1) {
    if (!this.ensure() || this.vol <= 0) return;
    const now = performance.now();
    if (now - (this.last[kind] || 0) < 70) return;
    this.last[kind] = now;
    switch (kind) {
      case 'click': this.tone(900, 0.05, 'triangle', 0.06); break;
      case 'place': this.noise(0.08, 0.3, 380); this.tone(160, 0.12, 'square', 0.06, 0.6); break;
      case 'remove': this.noise(0.2, 0.3, 700); this.tone(240, 0.18, 'sawtooth', 0.05, 0.4); break;
      case 'error': this.tone(190, 0.12, 'square', 0.07); this.tone(150, 0.14, 'square', 0.06, 1, 0.08); break;
      case 'coin': this.tone(988, 0.08, 'triangle', 0.12); this.tone(1319, 0.18, 'triangle', 0.12, 1, 0.07); break;
      case 'success': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.11, 1, i * 0.09)); break;
      case 'research': [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.28, 'sine', 0.1, 1, i * 0.08)); break;
      case 'fail': [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.06, 1, i * 0.14)); break;
      case 'gear': this.tone(90, 1.4, 'sawtooth', 0.04, 1.6); this.noise(1.4, 0.05, 300); this.noise(0.15, 0.2, 200, 1.35); break;
      case 'flaps': this.tone(140, 0.6, 'sawtooth', 0.03, 1.3); break;
      case 'touch': this.noise(0.25 + 0.2 * v, 0.12 + 0.25 * v, 1500, 0, 1.2); this.noise(0.18, 0.25 * v, 140); break;
      case 'thump': this.noise(0.3, 0.5 * Math.min(1, v), 120); break;
      case 'crash': this.noise(1.4, 0.7, 180); this.noise(0.9, 0.4, 900, 0.05); this.tone(60, 1.2, 'sawtooth', 0.15, 0.4); break;
      case 'break': this.noise(0.4, 0.5, 600); this.tone(300, 0.3, 'square', 0.06, 0.3); break;
      case 'stall': this.tone(430, 0.18, 'square', 0.07); break;
      case 'warn': this.tone(880, 0.12, 'sine', 0.1); this.tone(660, 0.16, 'sine', 0.1, 1, 0.14); break;
      case 'ring': this.tone(1175, 0.12, 'triangle', 0.12); this.tone(1568, 0.22, 'triangle', 0.12, 1, 0.08); break;
      case 'photo': this.noise(0.05, 0.4, 3000); this.noise(0.08, 0.3, 1800, 0.06); break;
      case 'ap': this.tone(660, 0.1, 'sine', 0.1); this.tone(990, 0.15, 'sine', 0.1, 1, 0.1); break;
      case 'apoff': this.tone(990, 0.1, 'sine', 0.1); this.tone(660, 0.18, 'sine', 0.1, 1, 0.1); break;
      default: break;
    }
  }
  close() { this.stopFlight(); try { this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }
}
