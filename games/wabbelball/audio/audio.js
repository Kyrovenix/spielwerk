// Sounds, all made with the Web Audio API at runtime (no files). Four channels with their own
// volume: effects of the match, menu sounds, the surroundings of the beach, and the master
// volume above them. Every effect varies a little in pitch and loudness so repeated sounds do
// not tire. The audio context starts only after the first tap or key press (browser rule).
export class Audio {
  constructor() {
    this.ctx = null;
    this.v = { master: 0.8, sfx: 0.9, menu: 0.6, ambience: 0.5, mute: false };
    this.amb = null;
    this.ambId = null;
    this.last = new Map();
    this.noiseBuf = null;
  }

  // create (on a user gesture) or resume the context
  unlock() {
    try {
      if (!this.ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return false;
        const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
        comp.connect(c.destination);
        this.master = c.createGain(); this.master.connect(comp);
        this.bus = { sfx: c.createGain(), menu: c.createGain(), ambience: c.createGain() };
        for (const b of Object.values(this.bus)) b.connect(this.master);
        const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.apply();
        if (this.ambId) { const id = this.ambId; this.ambId = null; this.ambience(id); }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    } catch { return false; }
  }

  get running() { return !!this.ctx && this.ctx.state === 'running'; }

  setVolumes(s) {
    Object.assign(this.v, { master: s.master, sfx: s.sfx, menu: s.menu, ambience: s.ambience, mute: s.mute });
    this.apply();
  }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.v.mute ? 0 : this.v.master, t, 0.03);
    for (const k of ['sfx', 'menu', 'ambience']) this.bus[k].gain.setTargetAtTime(this.v[k], t, 0.05);
  }

  // ---------- building blocks ----------
  out(bus, pan = 0) {
    const c = this.ctx, g = c.createGain();
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.bus[bus]); }
    else g.connect(this.bus[bus]);
    return g;
  }

  tone(dest, { type = 'sine', f = 440, f2 = 0, t = 0, dur = 0.15, a = 0.005, vol = 0.3, curve = 'exp' }) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) curve === 'lin' ? o.frequency.linearRampToValueAtTime(f2, t0 + dur) : o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.02);
    return o;
  }

  noise(dest, { t = 0, dur = 0.2, a = 0.004, vol = 0.3, type = 'lowpass', f = 1200, f2 = 0, q = 0.8 }) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t;
    s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.02);
  }

  notes(dest, list, { type = 'triangle', step = 0.09, dur = 0.22, vol = 0.22, t = 0 } = {}) {
    list.forEach((f, i) => { if (f) this.tone(dest, { type, f, t: t + i * step, dur, vol, a: 0.006 }); });
  }

  // ---------- effects ----------
  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || name === 'none') return;
    // the same sound several times within 25 ms is played once
    const now = this.ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < 0.025) return;
    this.last.set(name, now);
    const r = (k) => 1 + (Math.random() - 0.5) * k;
    const vol = o.vol ?? 1;
    const ui = name.startsWith('ui-') || ['unlock', 'achievement', 'levelup', 'error'].includes(name);
    const d = this.out(ui ? 'menu' : 'sfx', o.pan || 0);
    const N = (m) => 440 * 2 ** ((m - 69) / 12);
    switch (name) {
      case 'jump':
        this.tone(d, { type: 'sine', f: 190 * r(0.1), f2: 470 * r(0.1), dur: 0.14, vol: 0.18 });
        this.noise(d, { dur: 0.08, vol: 0.05, f: 900, type: 'bandpass', q: 1.5 });
        break;
      case 'land':
        this.tone(d, { type: 'sine', f: 120 * r(0.1), f2: 55, dur: 0.16, vol: 0.32 * vol });
        this.noise(d, { dur: 0.14, vol: 0.12 * vol, f: 700 });
        break;
      case 'hit': {
        // the touches of one side rise in pitch: you hear the count
        const base = [0, 300, 360, 430, 500][Math.min(4, o.n || 1)] * r(0.06) * (o.part ? 1.08 : 1);
        this.tone(d, { type: 'triangle', f: base, f2: base * 0.55, dur: 0.13, vol: 0.38 * vol });
        this.tone(d, { type: 'sine', f: base * 2.02, dur: 0.06, vol: 0.08 * vol });
        this.noise(d, { dur: 0.05, vol: 0.18 * vol, f: 2600, type: 'bandpass', q: 1.2 });
        break;
      }
      case 'smash':
        this.tone(d, { type: 'sine', f: 160 * r(0.06), f2: 50, dur: 0.24, vol: 0.5 * vol });
        this.tone(d, { type: 'triangle', f: 620 * r(0.06), f2: 260, dur: 0.12, vol: 0.3 * vol });
        this.noise(d, { dur: 0.16, vol: 0.32 * vol, f: 3200, f2: 900, type: 'bandpass', q: 0.9 });
        break;
      case 'sand':
        this.noise(d, { dur: 0.32 * r(0.2), vol: (o.dead ? 0.12 : 0.26) * vol, f: 1300, f2: 300 });
        this.tone(d, { type: 'sine', f: 95 * r(0.1), f2: 45, dur: 0.2, vol: (o.dead ? 0.1 : 0.25) * vol });
        break;
      case 'wall':
        this.noise(d, { dur: 0.28, vol: 0.16 * vol, f: 2200, type: 'bandpass', q: 0.7, a: 0.01 });
        this.tone(d, { type: 'sine', f: 140, f2: 90, dur: 0.12, vol: 0.12 * vol });
        break;
      case 'net':
        this.noise(d, { dur: 0.3, vol: 0.2 * vol, f: 900, f2: 500, type: 'bandpass', q: 1.4, a: 0.01 });
        this.tone(d, { type: 'triangle', f: 110 * r(0.05), f2: 95, dur: 0.35, vol: 0.14 * vol });
        break;
      case 'netTop':
        this.tone(d, { type: 'sine', f: 1180 * r(0.04), dur: 0.35, vol: 0.16 * vol });
        this.tone(d, { type: 'sine', f: 1770 * r(0.04), dur: 0.22, vol: 0.07 * vol });
        this.noise(d, { dur: 0.1, vol: 0.1 * vol, f: 1400, type: 'bandpass', q: 2 });
        break;
      case 'whistle': {
        const o1 = this.tone(d, { type: 'sine', f: 2350, dur: 0.42, vol: 0.12, a: 0.02 });
        const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
        lfo.frequency.value = 28; lg.gain.value = 90; lfo.connect(lg); lg.connect(o1.frequency); lfo.start(); lfo.stop(this.ctx.currentTime + 0.45);
        break;
      }
      case 'count': this.tone(d, { type: 'sine', f: o.n ? 620 : 930, dur: 0.14, vol: 0.14 }); break;
      case 'point':
        if (o.good === false) this.notes(d, [N(72), N(67)], { vol: 0.14 });
        else this.notes(d, o.good ? [N(72), N(76), N(79)] : [N(74), N(79)], { vol: 0.16 });
        break;
      case 'sideout': this.notes(d, [N(69), N(71)], { vol: 0.12, type: 'sine', step: 0.07, dur: 0.14 }); break;
      case 'setWin': this.notes(d, o.good === false ? [N(67), N(65), N(64)] : [N(67), N(72), N(76), N(79)], { vol: 0.16, step: 0.11, dur: 0.3 }); break;
      case 'matchWin':
        this.notes(d, [N(72), N(76), N(79), N(84)], { vol: 0.17, step: 0.12, dur: 0.34 });
        this.notes(d, [N(60), N(64), N(67)], { type: 'sine', vol: 0.09, step: 0, dur: 1.1, t: 0.48 });
        break;
      case 'matchLose': this.notes(d, [N(67), N(64), N(60), N(55)], { vol: 0.13, step: 0.16, dur: 0.36, type: 'sine' }); break;
      case 'ui-move': this.tone(d, { type: 'sine', f: 1250 * r(0.03), dur: 0.035, vol: 0.05 }); break;
      case 'ui-ok': this.notes(d, [N(79), N(84)], { type: 'sine', vol: 0.09, step: 0.05, dur: 0.09 }); break;
      case 'ui-back': this.notes(d, [N(79), N(74)], { type: 'sine', vol: 0.08, step: 0.05, dur: 0.09 }); break;
      case 'ui-toggle': this.tone(d, { type: 'triangle', f: 880, dur: 0.05, vol: 0.06 }); break;
      case 'unlock': this.notes(d, [N(84), N(88), N(91), N(96)], { type: 'sine', vol: 0.09, step: 0.06, dur: 0.25 }); break;
      case 'achievement':
        this.notes(d, [N(76), N(83), N(88)], { type: 'sine', vol: 0.1, step: 0.08, dur: 0.5 });
        this.notes(d, [N(64), N(71)], { type: 'triangle', vol: 0.06, step: 0, dur: 0.7 });
        break;
      case 'levelup': this.notes(d, [N(72), N(76), N(79), N(84), N(88)], { vol: 0.13, step: 0.07, dur: 0.3 }); break;
      case 'error': this.tone(d, { type: 'square', f: 150, f2: 120, dur: 0.16, vol: 0.05 }); break;
      default: break;
    }
  }

  // ---------- surroundings of the beach ----------
  ambience(id) {
    if (id === this.ambId && this.amb) return;
    this.ambId = id;
    this.stopAmb();
    if (!this.ctx || !id) return;
    const c = this.ctx, out = c.createGain();
    out.gain.value = 0.0001;
    out.connect(this.bus.ambience);
    out.gain.setTargetAtTime(1, c.currentTime, 0.8);
    const nodes = [];
    const loop = (f, q, vol, lfoRate, depth, type = 'lowpass') => {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain(); g.gain.value = vol;
      const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = lfoRate; lg.gain.value = vol * depth;
      l.connect(lg); lg.connect(g.gain);
      s.connect(fl); fl.connect(g); g.connect(out);
      s.start(); l.start();
      nodes.push(s, l);
      return fl;
    };
    const P = {
      classic: { surf: 0.09, wind: 0.015, gulls: 0.5 }, tropical: { surf: 0.06, wind: 0.01, birds: 0.6 }, sunset: { surf: 0.08, wind: 0.012, gulls: 0.2 },
      morning: { surf: 0.05, wind: 0.008, gulls: 1 }, cloudy: { surf: 0.11, wind: 0.05, gulls: 0.1 }, night: { surf: 0.06, wind: 0.008, crickets: 1 },
    }[id] || { surf: 0.08, wind: 0.01 };
    loop(520, 0.5, P.surf, 0.13, 0.7);
    loop(1400, 0.4, P.surf * 0.35, 0.09, 0.8);
    if (P.wind) { const f = loop(700, 1.6, P.wind, 0.05, 0.9, 'bandpass'); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.07; lg.gain.value = 260; l.connect(lg); lg.connect(f.frequency); l.start(); nodes.push(l); }
    const timer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const t = Math.random();
      if (P.gulls && t < 0.08 * P.gulls) {
        const pan = (Math.random() - 0.5) * 1.4, d = c.createStereoPanner ? c.createStereoPanner() : null, g = c.createGain();
        g.gain.value = 0.05; if (d) { d.pan.value = pan; g.connect(d); d.connect(out); } else g.connect(out);
        for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) this.tone(g, { type: 'sine', f: 1500 + Math.random() * 300, f2: 900, dur: 0.22, vol: 0.6, t: i * 0.26, a: 0.03 });
      }
      if (P.birds && t > 0.9) for (let i = 0; i < 3; i++) this.tone(out, { type: 'sine', f: 2400 + i * 180, f2: 2900, dur: 0.07, vol: 0.02, t: i * 0.1 });
      if (P.crickets) for (let i = 0; i < 6; i++) this.tone(out, { type: 'sine', f: 4300 + Math.random() * 80, dur: 0.025, vol: 0.008, t: i * 0.06 + Math.random() * 0.02 });
    }, 600);
    this.amb = { out, nodes, timer };
  }

  stopAmb() {
    const a = this.amb;
    this.amb = null;
    if (!a) return;
    clearInterval(a.timer);
    try {
      const t = this.ctx.currentTime;
      a.out.gain.setTargetAtTime(0.0001, t, 0.3);
      for (const n of a.nodes) n.stop(t + 1.2);
      setTimeout(() => { try { a.out.disconnect(); } catch { /* gone */ } }, 1400);
    } catch { /* closed */ }
  }

  destroy() {
    this.stopAmb();
    this.ambId = null;
    try { this.ctx?.close(); } catch { /* closed */ }
    this.ctx = null;
  }
}
