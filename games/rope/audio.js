// Rope Physics: sounds and music, all synthesized with Web Audio (no sound files). The context
// starts on the first touch or click, as mobile browsers require.
const SCALES = [
  [0, 2, 4, 7, 9], // valley: major pentatonic
  [0, 3, 5, 7, 10], // factory: minor pentatonic
  [0, 2, 4, 7, 11], // frozen: bright, open
  [0, 2, 3, 7, 8], // space: dark, wide
  [0, 1, 4, 5, 7], // temple: old, exotic
];
const ROOTS = [57, 50, 62, 45, 52];
const TEMPO = [96, 104, 84, 78, 90];
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.8; this.musicVol = 0.4;
    this.world = 0;
    this.musicOn = false;
    this.loops = new Map();
    this.next = 0; this.step = 0;
  }

  resume() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain(); this.master.connect(c.destination);
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
      this.comp.connect(this.master);
      this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.comp);
      this.mus = c.createGain(); this.mus.gain.value = this.musicVol * 0.5; this.mus.connect(this.comp);
      const len = c.sampleRate * 1.2;
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // a small room for the music
      this.verb = c.createConvolver();
      const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3; }
      this.verb.buffer = ir;
      const wet = c.createGain(); wet.gain.value = 0.35; this.verb.connect(wet); wet.connect(this.mus);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setVolumes(sfx, music) {
    this.sfxVol = sfx; this.musicVol = music;
    if (this.sfx) this.sfx.gain.value = sfx;
    if (this.mus) this.mus.gain.value = music * 0.5;
  }

  get ok() { return this.ctx && this.ctx.state === 'running'; }

  // ---------- building blocks ----------
  tone(freq, dur, type = 'sine', vol = 0.3, at = 0, glide = 0, dest = this.sfx) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * glide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }

  burst(dur, f0, f1, q = 1, vol = 0.3, type = 'bandpass', at = 0) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  // ---------- game sounds ----------
  cut(tension = 0) {
    const k = Math.min(1, tension / 40);
    this.burst(0.14, 5200, 1400, 1.4, 0.35);
    this.tone(1800 + k * 900, 0.05, 'triangle', 0.12);
    if (k > 0.2) this.tone(110 + k * 60, 0.18, 'sine', 0.18 * k, 0, 0.6);
  }
  swish() { this.burst(0.09, 1800, 3600, 0.8, 0.06); }
  hit(v, ma, mb) {
    const vol = Math.min(0.5, (v / 60) ** 1.2 * 0.6);
    if (vol < 0.02) return;
    const m = ma === 'rubber' || mb === 'rubber' ? 'rubber' : ma === 'metal' || mb === 'metal' || ma === 'steel' || mb === 'steel' ? 'metal' : ma === 'ice' || mb === 'ice' || ma === 'glass' || mb === 'glass' ? 'ice' : ma === 'stone' || mb === 'stone' ? 'stone' : 'wood';
    if (m === 'rubber') { this.tone(140 + Math.random() * 30, 0.16, 'sine', vol, 0, 0.55); this.burst(0.05, 900, 400, 1, vol * 0.4); }
    else if (m === 'metal') { for (const f of [420, 1130, 2240]) this.tone(f * (0.95 + Math.random() * 0.1), 0.4, 'sine', vol * 0.35); this.burst(0.04, 3000, 1500, 2, vol * 0.4); }
    else if (m === 'ice') { for (const f of [1900, 2870, 4100]) this.tone(f * (0.95 + Math.random() * 0.1), 0.25, 'sine', vol * 0.25); }
    else if (m === 'stone') { this.burst(0.12, 600, 120, 0.7, vol * 0.8, 'lowpass'); this.tone(70, 0.15, 'sine', vol * 0.6, 0, 0.7); }
    else { this.tone(190 + Math.random() * 60, 0.12, 'triangle', vol * 0.7, 0, 0.7); this.burst(0.06, 1400, 500, 1.2, vol * 0.5); }
  }
  star(n) {
    const base = [72, 76, 79][Math.min(2, n - 1)] || 72;
    [0, 4, 7, 12].forEach((s, i) => this.tone(mtof(base + s), 0.35, 'triangle', 0.16, i * 0.06));
    this.tone(mtof(base + 24), 0.6, 'sine', 0.06, 0.2);
  }
  win(stars) {
    const seq = [60, 64, 67, 72, 76, 79, 84];
    seq.forEach((m, i) => this.tone(mtof(m), 0.4, 'triangle', 0.14, i * 0.075));
    [60, 64, 67].forEach((m) => this.tone(mtof(m + 12), 1.4, 'sine', 0.08, 0.55));
    for (let i = 0; i < stars; i++) this.tone(mtof(84 + i * 3), 0.5, 'sine', 0.08, 0.9 + i * 0.25);
  }
  lose() { this.tone(330, 0.5, 'triangle', 0.18, 0, 0.5); this.tone(247, 0.6, 'triangle', 0.14, 0.18, 0.5); }
  pop() { this.burst(0.08, 3000, 600, 0.6, 0.45, 'highpass'); this.tone(90, 0.12, 'sine', 0.3, 0, 0.5); }
  click(on = true) { this.tone(on ? 1400 : 1000, 0.03, 'square', 0.08); this.tone(on ? 700 : 500, 0.05, 'triangle', 0.1, 0.035); }
  ui() { this.tone(880, 0.05, 'triangle', 0.06); }
  attach() { this.tone(500, 0.18, 'triangle', 0.14, 0, 1.8); this.burst(0.1, 2000, 4000, 1, 0.08); }
  shatter() { for (let i = 0; i < 6; i++) { this.tone(1800 + Math.random() * 3000, 0.3, 'sine', 0.08, i * 0.02); } this.burst(0.35, 6000, 1500, 0.8, 0.35, 'highpass'); }
  whoosh() { this.burst(0.35, 400, 2400, 1, 0.25); }
  spring() { this.tone(180, 0.35, 'sine', 0.25, 0, 3.2); this.burst(0.1, 2500, 800, 1, 0.12); }
  ring(ok) { if (ok) [0, 7].forEach((s, i) => this.tone(mtof(79 + s), 0.3, 'sine', 0.12, i * 0.07)); else this.tone(200, 0.2, 'square', 0.06); }

  // machine hums that run while a fan, belt or magnet is on
  loop(id, kind, on) {
    if (!this.ok) return;
    const c = this.ctx;
    let L = this.loops.get(id);
    if (on && !L) {
      const g = c.createGain(); g.gain.value = 0; g.connect(this.sfx);
      let src;
      if (kind === 'fan' || kind === 'gzone') {
        src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'fan' ? 700 : 300; f.Q.value = 0.6;
        src.connect(f); f.connect(g);
      } else {
        src = c.createOscillator(); src.type = kind === 'magnet' ? 'sine' : 'sawtooth'; src.frequency.value = kind === 'magnet' ? 60 : 48;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
        src.connect(f); f.connect(g);
      }
      src.start();
      g.gain.setTargetAtTime(kind === 'fan' ? 0.07 : 0.05, c.currentTime, 0.1);
      this.loops.set(id, { src, g });
    } else if (!on && L) {
      L.g.gain.setTargetAtTime(0, c.currentTime, 0.08);
      L.src.stop(c.currentTime + 0.5);
      this.loops.delete(id);
    }
  }
  stopLoops() { for (const id of [...this.loops.keys()]) this.loop(id, '', false); }

  // ---------- music ----------
  music(on, world = this.world) {
    this.musicOn = on; this.world = world;
    if (on && this.ok) this.next = Math.max(this.next, this.ctx.currentTime + 0.1);
  }

  // schedules the next notes; called every frame
  tick() {
    if (!this.musicOn || !this.ok || this.musicVol <= 0) return;
    const c = this.ctx, w = this.world;
    const beat = 60 / TEMPO[w], sc = SCALES[w], root = ROOTS[w];
    while (this.next < c.currentTime + 0.3) {
      const t = this.next, s = this.step;
      const bar = Math.floor(s / 8) % 4;
      const chordRoot = root + [0, 5, 3, 7][bar] - (bar === 2 ? 12 : 0);
      if (s % 8 === 0) {
        // soft pad: root, fifth, a scale tone
        for (const iv of [0, 7, sc[2] + 12]) this.pad(mtof(chordRoot - 12 + iv), beat * 8, t);
        this.bass(mtof(chordRoot - 24), beat * 2, t);
      }
      if (s % 8 === 4) this.bass(mtof(chordRoot - 24 + 7), beat * 2, t);
      // sparse plucks from the scale
      const r = Math.sin(s * 12.9898 + w * 78.233) * 43758.5453;
      const rr = r - Math.floor(r);
      if (rr < (w === 1 ? 0.55 : 0.4)) {
        const deg = Math.floor(rr * 100) % sc.length, oct = rr < 0.15 ? 24 : 12;
        this.pluck(mtof(root + sc[deg] + oct), t, w);
      }
      if (w === 1 && s % 2 === 0) this.tick2(t, s % 4 === 0 ? 0.05 : 0.025);
      this.step++;
      this.next += beat / 2;
    }
  }
  pad(f, dur, t) {
    const c = this.ctx;
    for (const det of [-6, 6]) {
      const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      fl.type = 'lowpass'; fl.frequency.value = 700; fl.Q.value = 0.3;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(fl); fl.connect(g); g.connect(this.mus); g.connect(this.verb);
      o.start(t); o.stop(t + dur + 0.1);
    }
  }
  bass(f, dur, t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + 0.05);
  }
  pluck(f, t, w) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = w === 3 ? 'sine' : 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (w === 2 ? 1.6 : 0.7));
    o.connect(g); g.connect(this.mus); g.connect(this.verb); o.start(t); o.stop(t + 1.7);
  }
  tick2(t, v) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 6000;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(this.mus); s.start(t, Math.random()); s.stop(t + 0.06);
  }

  close() { this.stopLoops(); try { this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }
}
