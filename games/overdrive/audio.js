// All sound is synthesised with Web Audio: engines with gears per engine type, tyres, wind,
// nitro, crashes, sirens, menu sounds and procedural music.
import { clamp, lerp } from './util.js';

const PROFILES = {
  v8: { cyl: 8, idle: 850, red: 7200, gears: [0, 0.28, 0.42, 0.56, 0.7, 0.84, 1.0], dist: 3.2, sub: 0.7, bright: 0.5, cut: 900, turbo: 0 },
  v10: { cyl: 10, idle: 1000, red: 8600, gears: [0, 0.26, 0.4, 0.54, 0.68, 0.82, 0.92, 1.0], dist: 2.4, sub: 0.35, bright: 0.85, cut: 1400, turbo: 0 },
  v12: { cyl: 12, idle: 1000, red: 9000, gears: [0, 0.25, 0.39, 0.53, 0.67, 0.8, 0.91, 1.0], dist: 1.8, sub: 0.3, bright: 1, cut: 1700, turbo: 0 },
  w16: { cyl: 16, idle: 900, red: 7000, gears: [0, 0.24, 0.38, 0.52, 0.66, 0.79, 0.9, 1.0], dist: 2.6, sub: 0.6, bright: 0.6, cut: 1100, turbo: 0.8 },
  i4t: { cyl: 4, idle: 900, red: 7600, gears: [0, 0.27, 0.42, 0.57, 0.72, 0.86, 1.0], dist: 2.8, sub: 0.25, bright: 0.7, cut: 1300, turbo: 1 },
  v6t: { cyl: 6, idle: 900, red: 7800, gears: [0, 0.26, 0.41, 0.55, 0.69, 0.83, 0.92, 1.0], dist: 2.5, sub: 0.35, bright: 0.75, cut: 1350, turbo: 0.9 },
  f6: { cyl: 6, idle: 950, red: 9200, gears: [0, 0.25, 0.4, 0.54, 0.68, 0.82, 0.92, 1.0], dist: 3, sub: 0.3, bright: 0.9, cut: 1500, turbo: 0 },
  ev: { ev: true },
};

export class AudioEngine {
  constructor() { this.ctx = null; this.vol = { master: 0.9, music: 0.55, sfx: 0.85, engine: 0.8 }; this.voices = new Set(); this.musicOn = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); } catch { return; }
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(this.comp);
    this.bus = { music: c.createGain(), sfx: c.createGain(), engine: c.createGain() };
    for (const b of Object.values(this.bus)) b.connect(this.master);
    // noise buffer
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // reverb-ish delay for music
    this.applyVolumes();
    if (this.pendingMusic) { const m = this.pendingMusic; this.pendingMusic = null; this.music(m); }
  }
  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.bus.music.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.05);
    this.bus.sfx.gain.setTargetAtTime(this.vol.sfx * 0.9, t, 0.05);
    this.bus.engine.gain.setTargetAtTime(this.vol.engine * 0.5, t, 0.05);
  }
  get ok() { return !!this.ctx && this.ctx.state === 'running'; }

  noiseSrc(loop = true) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = loop; s.loopStart = Math.random(); return s; }

  // ---------- engine voice ----------
  engine(profileName, opts = {}) {
    if (!this.ctx) return null;
    const v = new EngineVoice(this, PROFILES[profileName] || PROFILES.v8, opts);
    this.voices.add(v);
    return v;
  }

  // ---------- one shots ----------
  play(name, o = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime, out = this.bus.sfx;
    const g = c.createGain(); g.connect(o.pan != null && c.createStereoPanner ? this.pan(o.pan, out) : out);
    const vol = o.vol ?? 1;
    const env = (node, a, d, peak = 1) => { node.gain.setValueAtTime(0.0001, t); node.gain.exponentialRampToValueAtTime(peak * vol, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const osc = (type, f0, f1, dur, target = g) => { const o2 = c.createOscillator(); o2.type = type; o2.frequency.setValueAtTime(f0, t); if (f1) o2.frequency.exponentialRampToValueAtTime(f1, t + dur); o2.connect(target); o2.start(t); o2.stop(t + dur + 0.05); return o2; };
    const nz = (filterType, f0, f1, q, dur, target = g) => { const s = this.noiseSrc(false); const f = c.createBiquadFilter(); f.type = filterType; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q; s.connect(f); f.connect(target); s.start(t, Math.random()); s.stop(t + dur + 0.05); };
    switch (name) {
      case 'nitro': env(g, 0.02, 0.7, 0.55); nz('bandpass', 300, 2400, 1.2, 0.7); osc('sine', 90, 50, 0.4); break;
      case 'perfect': env(g, 0.01, 0.9, 0.6); nz('bandpass', 500, 3200, 1.5, 0.8); osc('triangle', 880, 1760, 0.25); break;
      case 'shockwave': { env(g, 0.01, 1.3, 1); osc('sine', 120, 28, 1.2); nz('lowpass', 3000, 200, 0.7, 1.0); const g2 = c.createGain(); g2.connect(out); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.35); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.6); nz('bandpass', 200, 4000, 2, 0.6, g2); break; }
      case 'crash': env(g, 0.005, 0.9, 1); nz('lowpass', 2600, 300, 0.8, 0.9); osc('sine', 70, 35, 0.4); for (const f of [523, 791, 1187]) osc('triangle', f * (0.95 + Math.random() * 0.1), f * 0.8, 0.6); break;
      case 'knock': env(g, 0.004, 1.2, 1); nz('lowpass', 3500, 200, 0.7, 1.1); osc('sine', 60, 25, 0.8); osc('sawtooth', 220, 60, 0.5); break;
      case 'thump': env(g, 0.004, 0.3, 0.8); osc('sine', 110, 40, 0.3); nz('lowpass', 800, 200, 0.5, 0.2); break;
      case 'hit': env(g, 0.003, 0.35, 0.6); nz('bandpass', 1400, 600, 1.2, 0.3); osc('square', 180, 90, 0.15); break;
      case 'break': env(g, 0.002, 0.3, 0.7); nz('highpass', 1500, 800, 0.8, 0.25); osc('square', 300, 120, 0.08); break;
      case 'land': env(g, 0.004, 0.35, 0.7); osc('sine', 80, 35, 0.3); nz('lowpass', 600, 150, 0.6, 0.3); break;
      case 'whoosh': env(g, 0.08, 0.5, 0.45); nz('bandpass', 400, 2200, 2, 0.6); break;
      case 'spikes': env(g, 0.002, 0.9, 0.7); nz('highpass', 3000, 6000, 0.5, 0.9); osc('square', 900, 200, 0.1); break;
      case 'count': env(g, 0.005, 0.18, 0.5); osc('square', 620, 0, 0.2); break;
      case 'go': env(g, 0.005, 0.5, 0.6); osc('square', 1240, 0, 0.5); osc('square', 1245, 0, 0.5); break;
      case 'tick': env(g, 0.002, 0.05, 0.18); osc('square', 1800, 1200, 0.05); break;
      case 'ok': env(g, 0.003, 0.14, 0.35); osc('triangle', 660, 990, 0.12); break;
      case 'back': env(g, 0.003, 0.14, 0.3); osc('triangle', 660, 330, 0.12); break;
      case 'error': env(g, 0.003, 0.25, 0.3); osc('square', 180, 140, 0.25); break;
      case 'buy': env(g, 0.003, 0.5, 0.4); [1046, 1318, 1568].forEach((f, i) => { const o3 = osc('triangle', f, 0, 0.12 + i * 0.08); o3.start; }); break;
      case 'reveal': env(g, 0.01, 0.7, 0.5); nz('bandpass', 800, 5000, 3, 0.4); osc('sine', 1568 * (o.rare ? 1.5 : 1), 0, 0.6); break;
      case 'level': env(g, 0.01, 1.4, 0.5); [523, 659, 784, 1046].forEach((f, i) => { const og = c.createGain(); og.connect(g); og.gain.setValueAtTime(0, t); og.gain.setValueAtTime(1, t + i * 0.12); og.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.5); const oo = c.createOscillator(); oo.type = 'square'; oo.frequency.value = f; oo.connect(og); oo.start(t); oo.stop(t + 1.4); }); break;
      case 'star': env(g, 0.005, 0.5, 0.45); osc('triangle', 1318, 2637, 0.4); break;
      case 'near': env(g, 0.05, 0.35, 0.4); nz('bandpass', 2400, 600, 3, 0.4); break;
      case 'roll': env(g, 0.1, 0.8, 0.35); nz('bandpass', 300, 1200, 4, 0.9); break;
      case 'explode': env(g, 0.005, 1.6, 1); nz('lowpass', 1800, 120, 0.7, 1.5); osc('sine', 70, 22, 1.4); break;
      case 'infect': env(g, 0.02, 0.8, 0.5); osc('sawtooth', 220, 440, 0.7); osc('sawtooth', 223, 445, 0.7); break;
    }
  }
  pan(p, out) { const s = this.ctx.createStereoPanner(); s.pan.value = clamp(p, -1, 1); s.connect(out); return s; }

  // ---------- continuous voices (tyres, wind, scrape, siren) ----------
  loop(kind) {
    if (!this.ctx) return null;
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = 0; g.connect(kind === 'siren' ? this.bus.sfx : this.bus.engine);
    let set;
    if (kind === 'siren') {
      const o = c.createOscillator(); o.type = 'square';
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
      o.connect(f); f.connect(g); o.start();
      let ph = 0;
      set = (vol, dt = 0.016) => { ph += dt; o.frequency.setTargetAtTime(Math.floor(ph / 0.62) % 2 ? 586 : 440, c.currentTime, 0.01); g.gain.setTargetAtTime(vol * 0.12, c.currentTime, 0.05); };
      return { set, stop: () => { try { o.stop(); } catch { } g.disconnect(); } };
    }
    const s = this.noiseSrc(true);
    const f = c.createBiquadFilter();
    if (kind === 'tyre') { f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 3.5; }
    else if (kind === 'wind') { f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 0.4; }
    else { f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 1.4; }
    s.connect(f); f.connect(g); s.start();
    set = (vol, pitch = 1) => { const t = c.currentTime; g.gain.setTargetAtTime(vol, t, 0.04); if (kind === 'tyre') f.frequency.setTargetAtTime(1300 + pitch * 700, t, 0.05); if (kind === 'wind') f.frequency.setTargetAtTime(300 + pitch * 1200, t, 0.1); };
    return { set, stop: () => { try { s.stop(); } catch { } g.disconnect(); } };
  }

  // ---------- music ----------
  music(style) {
    if (!this.ctx) { this.pendingMusic = style; return; }
    if (this.musicOn?.style === style) return;
    this.stopMusic();
    if (style == null) return;
    this.musicOn = new Music(this, style);
  }
  stopMusic() { if (this.musicOn) { this.musicOn.stop(); this.musicOn = null; } }
  setIntensity(v) { if (this.musicOn) this.musicOn.intensity = v; }

  close() { this.stopMusic(); for (const v of this.voices) v.stop(); this.voices.clear(); try { this.ctx?.close(); } catch { } this.ctx = null; }
}

class EngineVoice {
  constructor(A, P, opts) {
    this.A = A; this.P = P; const c = A.ctx;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.panner = c.createStereoPanner ? c.createStereoPanner() : null;
    if (this.panner) { this.out.connect(this.panner); this.panner.connect(A.bus.engine); } else this.out.connect(A.bus.engine);
    this.gear = 1; this.rpm = P.idle || 1000; this.shiftT = 0; this.onShift = opts.onShift;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 1.2; this.lp.connect(this.out);
    if (P.ev) {
      this.o1 = c.createOscillator(); this.o1.type = 'sine'; this.o2 = c.createOscillator(); this.o2.type = 'triangle';
      this.g1 = c.createGain(); this.g2 = c.createGain(); this.g2.gain.value = 0.25;
      this.o1.connect(this.g1); this.o2.connect(this.g2); this.g1.connect(this.lp); this.g2.connect(this.lp);
      this.o1.start(); this.o2.start();
    } else {
      const ws = c.createWaveShaper(); const curve = new Float32Array(1024), k = P.dist;
      for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * k) / Math.tanh(k); }
      ws.curve = curve; ws.connect(this.lp);
      this.o1 = c.createOscillator(); this.o1.type = 'sawtooth';
      this.o2 = c.createOscillator(); this.o2.type = 'square';
      this.o3 = c.createOscillator(); this.o3.type = 'sawtooth';
      this.g1 = c.createGain(); this.g1.gain.value = 0.5; this.g2 = c.createGain(); this.g2.gain.value = P.sub * 0.6; this.g3 = c.createGain(); this.g3.gain.value = P.bright * 0.25;
      this.o1.connect(this.g1); this.o2.connect(this.g2); this.o3.connect(this.g3);
      for (const g of [this.g1, this.g2, this.g3]) g.connect(ws);
      // rasp
      this.ns = A.noiseSrc(true); this.nf = c.createBiquadFilter(); this.nf.type = 'bandpass'; this.nf.Q.value = 2; this.ng = c.createGain(); this.ng.gain.value = 0.06;
      this.ns.connect(this.nf); this.nf.connect(this.ng); this.ng.connect(ws);
      // amplitude flutter from firing order
      this.lfo = c.createOscillator(); this.lfo.type = 'sine'; this.lfoG = c.createGain(); this.lfoG.gain.value = 0.18; this.lfo.connect(this.lfoG); this.lfoG.connect(this.g1.gain);
      this.o1.start(); this.o2.start(); this.o3.start(); this.ns.start(); this.lfo.start();
      if (P.turbo) { this.tb = c.createOscillator(); this.tb.type = 'sine'; this.tbg = c.createGain(); this.tbg.gain.value = 0; this.tb.connect(this.tbg); this.tbg.connect(this.out); this.tb.start(); }
    }
    this.lastThrottle = 0;
  }
  // speed m/s, vmax m/s, throttle 0..1, nitro level, vol 0..1, pan -1..1
  update(dt, speed, vmax, throttle, nitro, vol, pan = 0) {
    const c = this.A.ctx, t = c.currentTime, P = this.P;
    if (this.panner) this.panner.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.05);
    const v = clamp(speed / Math.max(10, vmax), 0, 1.25);
    if (P.ev) {
      const f = 180 + v * 2100;
      this.o1.frequency.setTargetAtTime(f, t, 0.03); this.o2.frequency.setTargetAtTime(f * 1.5, t, 0.03);
      this.lp.frequency.setTargetAtTime(1500 + v * 5000, t, 0.05);
      this.out.gain.setTargetAtTime(vol * (0.12 + 0.25 * throttle + v * 0.1 + (nitro ? 0.1 : 0)), t, 0.05);
      return;
    }
    // gears
    const G = P.gears, n = G.length - 1;
    let g = this.gear;
    const lo = G[g - 1], hi = G[g];
    let k = (v - lo) / Math.max(0.01, hi - lo);
    if (k > 0.98 && g < n) { this.gear = g + 1; this.shiftT = 0.12; this.onShift?.(true); }
    else if (k < 0.25 && g > 1) { this.gear = g - 1; this.onShift?.(false); }
    g = this.gear; k = clamp((v - G[g - 1]) / Math.max(0.01, G[g] - G[g - 1]), 0, 1.05);
    let rpm = P.idle + (P.red - P.idle) * (0.32 + 0.68 * k);
    if (speed < 3) rpm = P.idle + throttle * 900;
    if (this.shiftT > 0) { this.shiftT -= dt; rpm *= 0.92; }
    this.rpm += (rpm - this.rpm) * Math.min(1, dt * 18);
    const f0 = this.rpm / 60 * P.cyl / 2;
    this.o1.frequency.setTargetAtTime(f0, t, 0.015); this.o2.frequency.setTargetAtTime(f0 / 2, t, 0.015); this.o3.frequency.setTargetAtTime(f0 * 2.01, t, 0.015);
    this.lfo.frequency.setTargetAtTime(this.rpm / 60 / 2, t, 0.02);
    this.nf.frequency.setTargetAtTime(f0 * 3, t, 0.03);
    this.lp.frequency.setTargetAtTime(P.cut * (0.6 + throttle * 0.8 + (nitro ? 0.6 : 0)) + f0 * 2, t, 0.03);
    this.out.gain.setTargetAtTime(vol * (0.16 + 0.3 * throttle + (nitro ? 0.12 : 0)), t, 0.04);
    if (this.tb) {
      const boost = throttle * clamp((this.rpm - P.idle) / (P.red - P.idle), 0, 1);
      this.tb.frequency.setTargetAtTime(2600 + boost * 3600, t, 0.05);
      this.tbg.gain.setTargetAtTime(vol * boost * 0.022 * P.turbo, t, 0.08);
      if (this.lastThrottle > 0.6 && throttle < 0.2) this.A.play('whoosh', { vol: 0.25 * vol });
    }
    this.lastThrottle = throttle;
  }
  stop() {
    const c = this.A.ctx; if (!c) return;
    for (const o of [this.o1, this.o2, this.o3, this.ns, this.lfo, this.tb]) { try { o?.stop(); } catch { } }
    try { this.out.disconnect(); } catch { }
    this.A.voices.delete(this);
  }
}

// procedural electronic music: kick, snare, hats, bass, pads and an arpeggio
const KEYS = [57, 52, 50, 55, 53, 48, 59, 56];
const PROGS = [[0, -4, 3, -2], [0, 5, -4, -5], [0, -2, -4, -5], [0, 3, -2, 5]];
class Music {
  constructor(A, style) {
    this.A = A; this.style = style; this.intensity = 0.5;
    const c = A.ctx;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(A.bus.music);
    this.out.gain.setTargetAtTime(1, c.currentTime, 0.8);
    this.duck = c.createGain(); this.duck.connect(this.out);
    this.delay = c.createDelay(1); this.delay.delayTime.value = 0.375; this.fb = c.createGain(); this.fb.gain.value = 0.32; this.delay.connect(this.fb); this.fb.connect(this.delay); this.delay.connect(this.duck);
    this.menu = style === 'menu';
    this.bpm = this.menu ? 104 : 128 + ((style * 7) % 4) * 4;
    this.key = KEYS[(this.menu ? 3 : style) % KEYS.length];
    this.prog = PROGS[(this.menu ? 1 : style) % PROGS.length];
    this.step = 0; this.next = c.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }
  mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  schedule() {
    const c = this.A.ctx; if (!c) return;
    const spb = 60 / this.bpm / 4;
    while (this.next < c.currentTime + 0.12) { this.play16(this.step, this.next, spb); this.step++; this.next += spb; }
  }
  play16(s, t, spb) {
    const c = this.A.ctx, bar = Math.floor(s / 16), st = s % 16;
    const chord = this.prog[bar % 4], root = this.key + chord - 24;
    const I = this.intensity, menu = this.menu;
    const minor = [0, 3, 7, 10, 12];
    // kick on beats
    if (st % 4 === 0 && !(menu && st === 8 && bar % 2)) { this.kick(t); this.duckAt(t); }
    if (!menu && (st === 4 || st === 12)) this.snare(t, 0.5);
    if (menu && st === 12) this.snare(t, 0.25);
    if (st % 2 === 1 || (!menu && I > 0.6)) this.hat(t, st % 4 === 2 ? 0.16 : 0.08);
    // bass: offbeat eighths
    if (st % 2 === 0 && !(st % 4 === 0 && menu)) this.bass(t, this.mtof(root + (st === 14 ? 7 : 0)), spb * 1.6);
    // pad on bar start
    if (st === 0) this.pad(t, [root + 24, root + 24 + 3 + (chord === 3 || chord === 5 ? 1 : 0), root + 31, root + 34].map((m) => this.mtof(m)), spb * 16);
    // arp
    if ((I > 0.35 || menu) && st % (menu ? 2 : 1) === 0) {
      const n = minor[(s * 3 + bar) % 5];
      this.lead(t, this.mtof(root + 36 + n), spb * 0.9, menu ? 0.05 : 0.04 + I * 0.04);
    }
  }
  env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  kick(t) { const c = this.A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); this.env(g, t, 0.002, 0.3, 0.9); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.35); }
  snare(t, v) { const c = this.A.ctx, s = this.A.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8; this.env(g, t, 0.002, 0.18, v); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + 0.25); const o = c.createOscillator(), g2 = c.createGain(); o.frequency.value = 190; this.env(g2, t, 0.002, 0.1, v * 0.5); o.connect(g2); g2.connect(this.out); o.start(t); o.stop(t + 0.15); }
  hat(t, v) { const c = this.A.ctx, s = this.A.noiseSrc(false), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = 7500; this.env(g, t, 0.001, 0.05, v); s.connect(f); f.connect(g); g.connect(this.duck); s.start(t, Math.random()); s.stop(t + 0.08); }
  bass(t, f, d) { const c = this.A.ctx, o = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(300 + this.intensity * 900, t); fl.frequency.exponentialRampToValueAtTime(120, t + d); fl.Q.value = 6; this.env(g, t, 0.005, d, 0.32); o.connect(fl); fl.connect(g); g.connect(this.duck); o.start(t); o.stop(t + d + 0.05); }
  pad(t, fs, d) { const c = this.A.ctx; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900 + this.intensity * 1600; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + d * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d); fl.connect(g); g.connect(this.duck); for (const f of fs) for (const det of [-6, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + d + 0.05); } }
  lead(t, f, d, v) { const c = this.A.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 2500 + this.intensity * 3000; this.env(g, t, 0.004, d, v); o.connect(fl); fl.connect(g); g.connect(this.duck); g.connect(this.delay); o.start(t); o.stop(t + d + 0.05); }
  duckAt(t) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setValueAtTime(0.35, t); g.linearRampToValueAtTime(1, t + 0.22); }
  stop() { clearInterval(this.timer); const c = this.A.ctx; if (c) { this.out.gain.setTargetAtTime(0, c.currentTime, 0.3); setTimeout(() => { try { this.out.disconnect(); } catch { } }, 1500); } }
}
