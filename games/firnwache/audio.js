// Synthesised sound: guns, robots and explosions are placed in 3D around the listener,
// with a short echo for the mountain valley. No sample files.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Sfx {
  constructor() {
    this.ctx = null;
    this.vol = 0.8;
    this.loops = new Set();
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = this.vol;
    // slow motion dulls everything through this filter
    this.slowF = c.createBiquadFilter();
    this.slowF.type = 'lowpass'; this.slowF.frequency.value = 20000; this.slowF.Q.value = 0.5;
    this.master.connect(this.slowF);
    this.slowF.connect(comp);
    // valley echo: a long, dark impulse response
    const len = Math.floor(c.sampleRate * 2.2), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / c.sampleRate;
        const slap = t > 0.32 && t < 0.42 ? 0.5 : 1;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / 2.2, 3.2) * 0.5 * slap;
      }
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vlp = c.createBiquadFilter();
    vlp.type = 'lowpass'; vlp.frequency.value = 2400;
    this.verbIn = c.createGain();
    this.verbIn.gain.value = 0.55;
    this.verbIn.connect(vlp); vlp.connect(this.verb); this.verb.connect(this.master);
    const n = c.sampleRate * 2;
    this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.startWind();
  }

  setVolume(v) {
    this.vol = v;
    if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  close() {
    for (const l of this.loops) l.stop();
    this.loops.clear();
    const c = this.ctx;
    this.ctx = null;
    if (c && c.state !== 'closed') c.close().catch(() => {});
  }

  // camera position and orientation
  listen(p, f, u) {
    const L = this.ctx?.listener;
    if (!L) return;
    if (L.positionX) {
      const t = this.ctx.currentTime;
      L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
      L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t);
      L.upX.setValueAtTime(u.x, t); L.upY.setValueAtTime(u.y, t); L.upZ.setValueAtTime(u.z, t);
    } else {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
  }

  // output node: in 3D at `pos`, or straight to the master bus
  out(pos, verb = 0.25) {
    const c = this.ctx;
    const g = c.createGain();
    if (pos) {
      const p = c.createPanner();
      p.panningModel = this.cheap ? 'equalpower' : 'HRTF'; // HRTF is costly on tablets
      p.distanceModel = 'inverse';
      p.refDistance = 4;
      p.rolloffFactor = 1.1;
      p.maxDistance = 200;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      g.connect(p);
      p.connect(this.master);
      g.panner = p;
    } else g.connect(this.master);
    if (verb > 0) { const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verbIn); }
    return g;
  }

  env(param, t, a, peak, dec) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    param.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  noiseHit(dest, { t = 0, dur = 0.1, vol = 0.5, type = 'bandpass', freq = 1200, q = 0.8, to = null } = {}) {
    const c = this.ctx, s = c.createBufferSource();
    s.buffer = this.noise;
    s.loopStart = 0; s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    this.env(g.gain, t, 0.002, vol, dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  tone(dest, { t = 0, dur = 0.1, vol = 0.3, type = 'sine', freq = 100, to = null, attack = 0.003 } = {}) {
    const c = this.ctx, o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    this.env(g.gain, t, attack, vol, dur);
    o.connect(g); g.connect(dest);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  // ---------- player ----------
  shot(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (kind === 'pistol') {
      const o = this.out(null, 0.35);
      this.noiseHit(o, { t, dur: 0.11, vol: 0.55, freq: 1500, q: 0.6 });
      this.tone(o, { t, dur: 0.09, vol: 0.5, freq: 170, to: 55 });
      this.noiseHit(o, { t, dur: 0.03, vol: 0.25, type: 'highpass', freq: 4000 });
    } else if (kind === 'rifle') {
      const o = this.out(null, 0.3);
      this.noiseHit(o, { t, dur: 0.085, vol: 0.5, freq: 1100, q: 0.7 });
      this.tone(o, { t, dur: 0.075, vol: 0.45, freq: 140, to: 48 });
      this.noiseHit(o, { t, dur: 0.025, vol: 0.22, type: 'highpass', freq: 5000 });
    } else if (kind === 'shotgun') {
      const o = this.out(null, 0.55);
      this.noiseHit(o, { t, dur: 0.32, vol: 0.75, type: 'lowpass', freq: 2600, to: 400, q: 0.5 });
      this.tone(o, { t, dur: 0.22, vol: 0.7, freq: 110, to: 32 });
      this.noiseHit(o, { t, dur: 0.04, vol: 0.3, type: 'highpass', freq: 3000 });
    }
  }

  pump() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.05);
    this.noiseHit(o, { t: t + 0.18, dur: 0.07, vol: 0.25, freq: 2200, q: 2 });
    this.tone(o, { t: t + 0.18, dur: 0.04, vol: 0.12, type: 'square', freq: 900, to: 500 });
    this.noiseHit(o, { t: t + 0.38, dur: 0.06, vol: 0.28, freq: 1800, q: 2 });
    this.tone(o, { t: t + 0.38, dur: 0.04, vol: 0.14, type: 'square', freq: 700, to: 1100 });
  }

  click(freq = 1600, vol = 0.18, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.out(null, 0);
    this.tone(o, { t, dur: 0.03, vol, type: 'square', freq, to: freq * 0.6 });
    this.noiseHit(o, { t, dur: 0.03, vol: vol * 0.8, freq: freq * 1.6, q: 3 });
  }

  reload(kind) {
    if (kind === 'shotgun') { this.click(1300, 0.16); return; }
    this.click(900, 0.16, 0.05);
    this.click(1400, 0.2, kind === 'rifle' ? 0.95 : 0.6);
    this.click(2000, 0.18, kind === 'rifle' ? 1.55 : 0.95);
  }

  empty() { this.click(2600, 0.12); }
  swap() { this.click(800, 0.1); this.click(1200, 0.08, 0.12); }

  step(surface, sprint, quiet) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    const v = (sprint ? 0.24 : 0.16) * (quiet ? 0.5 : 1);
    if (surface === 'metal' || surface === 'hazard') {
      this.tone(o, { t, dur: 0.12, vol: v * 0.7, type: 'triangle', freq: 220 + Math.random() * 60, to: 140 });
      this.noiseHit(o, { t, dur: 0.06, vol: v * 0.6, freq: 2400, q: 1.5 });
    } else if (surface === 'snow') {
      this.noiseHit(o, { t, dur: 0.13, vol: v, freq: 900 + Math.random() * 300, q: 0.9 });
      this.noiseHit(o, { t: t + 0.04, dur: 0.08, vol: v * 0.6, freq: 2600, q: 1.2 });
    } else {
      this.noiseHit(o, { t, dur: 0.07, vol: v * 0.9, freq: 1400, q: 1.1 });
    }
  }

  land(s) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.1), v = clamp(s / 12, 0.1, 0.6);
    this.noiseHit(o, { t, dur: 0.16, vol: v, type: 'lowpass', freq: 700 });
    this.tone(o, { t, dur: 0.14, vol: v * 0.6, freq: 90, to: 45 });
  }

  hitmark(crit) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    this.tone(o, { t, dur: 0.05, vol: crit ? 0.2 : 0.13, type: 'triangle', freq: crit ? 2300 : 1700, to: crit ? 2600 : 1500 });
  }

  killmark() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.1);
    this.tone(o, { t, dur: 0.12, vol: 0.16, type: 'triangle', freq: 1320 });
    this.tone(o, { t: t + 0.07, dur: 0.2, vol: 0.14, type: 'triangle', freq: 1980 });
  }

  hurt() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    this.tone(o, { t, dur: 0.18, vol: 0.32, freq: 120, to: 60, type: 'sine' });
    this.noiseHit(o, { t, dur: 0.12, vol: 0.2, type: 'lowpass', freq: 500 });
  }

  heartbeat() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    this.tone(o, { t, dur: 0.12, vol: 0.4, freq: 62, to: 40 });
    this.tone(o, { t: t + 0.2, dur: 0.12, vol: 0.3, freq: 58, to: 38 });
  }

  pickup(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.1);
    const notes = kind === 'med' ? [660, 880, 1320] : [520, 780, 1040];
    notes.forEach((f, i) => this.tone(o, { t: t + i * 0.06, dur: 0.14, vol: 0.13, type: 'triangle', freq: f }));
  }

  throwNade() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    this.noiseHit(o, { t, dur: 0.18, vol: 0.18, freq: 700, to: 1800, q: 0.7 });
  }

  bounce(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.05);
    this.tone(o, { t, dur: 0.06, vol: 0.25, type: 'triangle', freq: 600 + Math.random() * 200, to: 300 });
  }

  // ---------- world ----------
  enemyShot(pos, kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.3);
    if (kind === 'rocket') {
      this.noiseHit(o, { t, dur: 0.5, vol: 0.6, type: 'lowpass', freq: 1800, to: 300 });
      this.tone(o, { t, dur: 0.3, vol: 0.4, type: 'sawtooth', freq: 160, to: 70 });
    } else {
      this.tone(o, { t, dur: 0.16, vol: 0.32, type: 'sawtooth', freq: kind === 'drone' ? 1400 : 980, to: kind === 'drone' ? 260 : 200 });
      this.noiseHit(o, { t, dur: 0.06, vol: 0.25, freq: 3000, q: 1 });
    }
  }

  charge(pos, dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0);
    this.tone(o, { t, dur, vol: 0.12, type: 'sine', freq: 300, to: 1400, attack: dur * 0.8 });
  }

  impact(pos, mat) {
    if (!this.ctx || this.busy('_hits', 6, 0.05)) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.08);
    if (mat === 'robot') {
      this.tone(o, { t, dur: 0.07, vol: 0.22, type: 'square', freq: 1800 + Math.random() * 500, to: 900 });
    } else if (mat === 'metal' || mat?.startsWith?.('cont') || mat === 'hazard' || mat === 'tank') {
      this.tone(o, { t, dur: 0.12, vol: 0.12, type: 'triangle', freq: 2400 + Math.random() * 900, to: 1600 });
    } else this.noiseHit(o, { t, dur: 0.06, vol: 0.14, freq: 1800, q: 1 });
  }

  // at most a few blasts at once: a chain of barrels or robots would otherwise stack dozens
  // of voices in the same instant
  busy(key, max, win) {
    const now = this.ctx.currentTime, list = (this[key] = (this[key] || []).filter((t) => now - t < win));
    if (list.length >= max) return true;
    list.push(now);
    return false;
  }

  explosion(pos, big = 1) {
    if (!this.ctx || this.busy('_booms', 3, 0.12)) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.7);
    this.noiseHit(o, { t, dur: 0.9 * big, vol: 0.9, type: 'lowpass', freq: 1800, to: 120, q: 0.4 });
    this.tone(o, { t, dur: 0.7 * big, vol: 0.9, freq: 75, to: 24 });
    this.noiseHit(o, { t, dur: 0.08, vol: 0.5, type: 'highpass', freq: 2500 });
  }

  death(pos) {
    if (!this.ctx || this.busy('_deaths', 3, 0.12)) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.3);
    this.tone(o, { t, dur: 0.4, vol: 0.3, type: 'sawtooth', freq: 900, to: 80 });
    this.noiseHit(o, { t, dur: 0.35, vol: 0.45, type: 'lowpass', freq: 2200, to: 200 });
  }

  wave(start) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.6);
    if (start) {
      // two-tone alarm, as in a station
      for (let i = 0; i < 3; i++) {
        this.tone(o, { t: t + i * 0.55, dur: 0.24, vol: 0.18, type: 'square', freq: 660 });
        this.tone(o, { t: t + i * 0.55 + 0.27, dur: 0.24, vol: 0.18, type: 'square', freq: 495 });
      }
    } else {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(o, { t: t + i * 0.09, dur: 0.35, vol: 0.12, type: 'triangle', freq: f }));
    }
  }

  // looped hum of a drone that follows its position
  hum(pos) {
    if (!this.ctx || this.loops.size >= 8) return null;
    const c = this.ctx, o = this.out(pos, 0);
    const a = c.createOscillator(), b = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    a.type = 'sawtooth'; a.frequency.value = 118 + Math.random() * 20;
    b.type = 'sawtooth'; b.frequency.value = a.frequency.value * 1.51;
    f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.9;
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.06, c.currentTime, 0.2);
    a.connect(f); b.connect(f); f.connect(g); g.connect(o);
    a.start(); b.start();
    const node = o.panner;
    const loop = {
      set: (p) => {
        if (!this.ctx || !node) return;
        if (node.positionX) { const t = this.ctx.currentTime; node.positionX.setTargetAtTime(p.x, t, 0.05); node.positionY.setTargetAtTime(p.y, t, 0.05); node.positionZ.setTargetAtTime(p.z, t, 0.05); }
        else node.setPosition(p.x, p.y, p.z);
      },
      stop: () => {
        try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.05); a.stop(c.currentTime + 0.3); b.stop(c.currentTime + 0.3); } catch { /* closed */ }
        this.loops.delete(loop);
      },
    };
    this.loops.add(loop);
    return loop;
  }

  // ---------- update additions ----------
  setWind(k) {
    if (!this.windG) return;
    const t = this.ctx.currentTime;
    this.windG.gain.setTargetAtTime(0.05 + k * 0.32, t, 0.6);
    this.windF.Q.setTargetAtTime(0.6 + k * 1.4, t, 0.6);
  }

  setSlow(on) {
    if (!this.ctx) return;
    this.slowF.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, on ? 0.04 : 0.25);
  }

  rail() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.6);
    this.tone(o, { t, dur: 0.5, vol: 0.35, type: 'sawtooth', freq: 2400, to: 90 });
    this.tone(o, { t, dur: 0.35, vol: 0.7, freq: 95, to: 28 });
    this.noiseHit(o, { t, dur: 0.25, vol: 0.6, type: 'bandpass', freq: 3200, to: 500, q: 0.7 });
    this.tone(o, { t: t + 0.25, dur: 0.7, vol: 0.06, type: 'sine', freq: 600, to: 2200, attack: 0.5 }); // recharge whine
  }

  melee(hit) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.1);
    this.noiseHit(o, { t, dur: 0.14, vol: 0.22, freq: 900, to: 2400, q: 0.8 });
    if (hit) {
      this.tone(o, { t: t + 0.1, dur: 0.12, vol: 0.4, type: 'square', freq: 260, to: 90 });
      this.noiseHit(o, { t: t + 0.1, dur: 0.08, vol: 0.4, freq: 2600, q: 1.5 });
    }
  }

  slide() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    this.noiseHit(o, { t, dur: 0.6, vol: 0.22, type: 'bandpass', freq: 1600, to: 600, q: 0.7 });
  }

  mantle() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0);
    this.noiseHit(o, { t, dur: 0.1, vol: 0.2, freq: 700, q: 1 });
    this.tone(o, { t: t + 0.12, dur: 0.1, vol: 0.12, type: 'triangle', freq: 180, to: 120 });
  }

  slug(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.5);
    this.noiseHit(o, { t, dur: 0.12, vol: 0.7, type: 'highpass', freq: 1800 });
    this.tone(o, { t, dur: 0.4, vol: 0.45, type: 'sawtooth', freq: 1800, to: 120 });
  }

  // the sentinel's laser: a rising whine that stays where the sentinel is
  laser(pos, dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0);
    this.tone(o, { t, dur, vol: 0.16, type: 'triangle', freq: 500, to: 2600, attack: dur * 0.9 });
  }

  stun(pos) {
    if (!this.ctx || this.busy('_stuns', 3, 0.1)) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.1);
    for (let i = 0; i < 4; i++) this.noiseHit(o, { t: t + i * 0.07 + Math.random() * 0.03, dur: 0.04, vol: 0.3, type: 'highpass', freq: 3500 });
    this.tone(o, { t, dur: 0.3, vol: 0.12, type: 'square', freq: 120, to: 60 });
  }

  dropIncoming() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.5);
    this.tone(o, { t, dur: 1.6, vol: 0.12, type: 'sine', freq: 2200, to: 500 });
    this.noiseHit(o, { t, dur: 1.6, vol: 0.06, type: 'bandpass', freq: 3000, to: 900, q: 2 });
  }

  dropLand(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.6);
    this.tone(o, { t, dur: 0.5, vol: 0.8, freq: 70, to: 30 });
    this.noiseHit(o, { t, dur: 0.6, vol: 0.5, type: 'lowpass', freq: 900, to: 150 });
    this.noiseHit(o, { t: t + 0.5, dur: 0.9, vol: 0.12, type: 'highpass', freq: 2500 }); // hiss of the opening hatch
  }

  perk() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(null, 0.4);
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(o, { t: t + i * 0.05, dur: 0.4, vol: 0.09, type: 'triangle', freq: f }));
    this.noiseHit(o, { t, dur: 0.5, vol: 0.06, type: 'highpass', freq: 6000 });
  }

  // a two-note horn: the snowcat is about to ram
  horn(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.5);
    for (const [d, f] of [[0, 233], [0.45, 196]]) {
      this.tone(o, { t: t + d, dur: 0.38, vol: 0.28, type: 'sawtooth', freq: f, attack: 0.02 });
      this.tone(o, { t: t + d, dur: 0.38, vol: 0.18, type: 'square', freq: f * 1.5, attack: 0.02 });
    }
  }

  crash(pos, big = 1) {
    if (!this.ctx || this.busy('_crash', 3, 0.12)) return;
    const t = this.ctx.currentTime, o = this.out(pos, 0.3);
    this.noiseHit(o, { t, dur: 0.3 * big, vol: 0.5, type: 'lowpass', freq: 1400, to: 200 });
    this.tone(o, { t, dur: 0.15, vol: 0.25, type: 'square', freq: 300, to: 80 });
  }

  // looped diesel of the snowcat; set(p, rev) with rev 0 idle … 1 full throttle
  engine(pos) {
    if (!this.ctx) return null;
    const c = this.ctx, o = this.out(pos, 0.1);
    const a = c.createOscillator(), b = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    a.type = 'sawtooth'; a.frequency.value = 38;
    b.type = 'square'; b.frequency.value = 57;
    f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 2;
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.22, c.currentTime, 0.4);
    a.connect(f); b.connect(f); f.connect(g); g.connect(o);
    a.start(); b.start();
    const node = o.panner;
    const loop = {
      set: (p, rev) => {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        if (node.positionX) { node.positionX.setTargetAtTime(p.x, t, 0.05); node.positionY.setTargetAtTime(p.y, t, 0.05); node.positionZ.setTargetAtTime(p.z, t, 0.05); }
        else node.setPosition(p.x, p.y, p.z);
        a.frequency.setTargetAtTime(38 + rev * 46, t, 0.15);
        b.frequency.setTargetAtTime(57 + rev * 69, t, 0.15);
        f.frequency.setTargetAtTime(380 + rev * 900, t, 0.15);
      },
      stop: () => {
        try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.1); a.stop(c.currentTime + 0.6); b.stop(c.currentTime + 0.6); } catch { /* closed */ }
        this.loops.delete(loop);
      },
    };
    this.loops.add(loop);
    return loop;
  }

  startWind() {
    const c = this.ctx, s = c.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
    const g = (this.windG = c.createGain());
    g.gain.value = 0.05;
    this.windF = f;
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 0.07; lg.gain.value = 180;
    lfo.connect(lg); lg.connect(f.frequency);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(); lfo.start();
  }
}
