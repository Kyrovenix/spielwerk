// Sound for the pinball tables, all synthesised with WebAudio: solenoids, rubber, metal and
// wood, bumpers, ramps, the rolling ball, jingles for the big moments and one generated
// music track per table. No audio files. A compressor keeps many hits at once from
// clipping, and a voice limit plus per-sound spacing keep it from turning into noise.
const SCALES = {
  neon: { root: 45, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-7, -3, 0]], bpm: 112, style: 'synth' },
  space: { root: 50, prog: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [2, 5, 9, 12]], bpm: 84, style: 'ambient' },
  jungle: { root: 48, prog: [[0, 3, 7], [5, 8, 12], [3, 7, 10], [-2, 2, 5]], bpm: 104, style: 'tribal' },
  turbo: { root: 40, prog: [[0, 7, 12], [-2, 5, 10], [-4, 3, 8], [-5, 2, 7]], bpm: 150, style: 'rock' },
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const GAP = { flipper: 20, flipperUp: 30, flipperHit: 25, bumper: 35, rubber: 30, metal: 30, wood: 35, plastic: 35, target: 40, rollover: 50, spinner: 30, bonusTick: 45, gate: 60, ballBall: 40, sling: 40, nudge: 80 };

export class Audio {
  constructor() {
    this.ctx = null; this.sfxVol = 0.8; this.musicVol = 0.5; this.muted = false;
    this.last = {}; this.voices = 0;
    this.theme = 'neon'; this.mode = 'off'; this.step = 0; this.nextT = 0; this.timer = null;
  }

  ensure() {
    if (this.ctx || this.failed) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const c = (this.ctx = new AC());
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.ratio.value = 6; this.comp.attack.value = 0.003; this.comp.release.value = 0.15;
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 1;
      this.comp.connect(this.master).connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.comp);
      this.mus = c.createGain(); this.mus.gain.value = this.musicVol * 0.55; this.mus.connect(this.comp);
      const n = c.sampleRate * 1.5, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
      // rolling ball: filtered noise whose level follows the ball speed
      const src = c.createBufferSource(); src.buffer = b; src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
      this.rollG = c.createGain(); this.rollG.gain.value = 0;
      src.connect(lp).connect(this.rollG).connect(this.sfx); src.start();
      this.rollF = lp;
    } catch { this.failed = true; this.ctx = null; }
    return this.ctx;
  }
  resume() { const c = this.ensure(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
  setVolumes(sfx, music) {
    this.sfxVol = sfx; this.musicVol = music;
    if (this.sfx) this.sfx.gain.value = sfx;
    if (this.mus) this.mus.gain.setTargetAtTime(this.mode === 'off' ? 0 : music * 0.55, this.ctx.currentTime, 0.1);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05); }

  // ---------- building blocks ----------
  voice(dur) {
    if (this.voices > 26) return false;
    this.voices++;
    setTimeout(() => { this.voices--; }, (dur + 0.05) * 1000);
    return true;
  }
  tone(f, dur, type = 'sine', gain = 0.2, slide = 0, delay = 0, dest = this.sfx) {
    const c = this.ctx, t = c.currentTime + delay;
    if (!this.voice(dur + delay)) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, gain = 0.2, freq = 1000, type = 'bandpass', q = 1, delay = 0, dest = this.sfx, sweep = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    if (!this.voice(dur + delay)) return;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.02);
  }
  chord(notes, dur, type, gain, delay = 0) { for (const n of notes) this.tone(mtof(n), dur, type, gain / Math.sqrt(notes.length), 0, delay); }
  arp(notes, step, dur, type, gain, delay = 0) { notes.forEach((n, i) => this.tone(mtof(n), dur, type, gain, 0, delay + i * step)); }

  // theme pitch for melodic effects
  get root() { return (SCALES[this.theme] || SCALES.neon).root + 24; }

  play(name, v = 1) {
    if (!this.ensure() || this.muted || this.sfxVol <= 0) return;
    const now = performance.now(), gap = GAP[name] ?? 50;
    if (now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    const R = this.root, k = Math.max(0.15, Math.min(1, v));
    switch (name) {
      case 'flipper': this.noise(0.045, 0.5, 1700, 'bandpass', 0.8); this.tone(140, 0.07, 'triangle', 0.35, 0.45); break;
      case 'flipperUp': this.noise(0.03, 0.18, 900, 'bandpass', 1); break;
      case 'flipperDead': this.noise(0.04, 0.12, 400, 'lowpass', 1); break;
      case 'flipperHit': this.noise(0.03, 0.35 * k, 2600, 'highpass', 0.7); this.tone(820, 0.04, 'triangle', 0.12 * k); break;
      case 'bumper': this.noise(0.06, 0.55, 900, 'bandpass', 0.9); this.tone(mtof(R + 7), 0.09, 'square', 0.14, 0.5); this.tone(mtof(R + 31), 0.12, 'sine', 0.08); break;
      case 'sling': this.noise(0.05, 0.5, 1300, 'bandpass', 1); this.tone(330, 0.08, 'square', 0.12, 0.5); break;
      case 'rubber': this.noise(0.04, 0.35 * k, 520, 'lowpass', 0.8); break;
      case 'metal': this.tone(2350 + Math.random() * 300, 0.07, 'sine', 0.09 * k); this.tone(3700, 0.05, 'sine', 0.05 * k); break;
      case 'ballBall': this.tone(3100, 0.05, 'sine', 0.12 * k); this.noise(0.02, 0.25 * k, 4000, 'highpass', 0.7); break;
      case 'wood': this.noise(0.05, 0.4 * k, 380, 'bandpass', 1.4); break;
      case 'plastic': this.noise(0.025, 0.3 * k, 2200, 'bandpass', 1.2); break;
      case 'gate': this.tone(2900, 0.03, 'sine', 0.06); break;
      case 'target': this.tone(720, 0.05, 'square', 0.1); this.noise(0.04, 0.35, 1200, 'bandpass', 1); break;
      case 'drop': this.noise(0.1, 0.55, 300, 'lowpass', 1); this.tone(200, 0.1, 'triangle', 0.2, 0.5); break;
      case 'rollover': this.tone(mtof(R + 12 + [0, 3, 7, 10, 12][Math.floor(Math.random() * 5)]), 0.07, 'sine', 0.14); break;
      case 'spinner': this.tone(2600, 0.018, 'square', 0.05); break;
      case 'launch': this.noise(0.25, 0.3 * k, 600, 'bandpass', 1.2, 0, this.sfx, 3); this.tone(90, 0.12, 'triangle', 0.3, 0.5); break;
      case 'rampStart': this.noise(0.35, 0.18 * k + 0.05, 300, 'bandpass', 2, 0, this.sfx, 4); break;
      case 'ramp': this.arp([R, R + 4, R + 7, R + 12], 0.06, 0.16, 'square', 0.09); break;
      case 'rampFail': this.tone(mtof(R + 7), 0.25, 'triangle', 0.08, 0.5); break;
      case 'rampDrop': this.tone(1900, 0.05, 'sine', 0.08); this.noise(0.08, 0.25, 700, 'bandpass', 1); break;
      case 'saucer': this.noise(0.12, 0.45, 220, 'lowpass', 1); this.tone(mtof(R - 12), 0.4, 'sawtooth', 0.06, 2); break;
      case 'eject': this.noise(0.08, 0.5, 260, 'lowpass', 1); this.tone(110, 0.1, 'triangle', 0.3, 0.6); break;
      case 'kickback': this.tone(mtof(R), 0.2, 'square', 0.08, 1.5); break;
      case 'kickbackFire': this.noise(0.1, 0.6, 300, 'lowpass', 1); this.tone(90, 0.15, 'triangle', 0.4, 0.5); break;
      case 'drain': this.noise(0.3, 0.3, 160, 'lowpass', 1); this.tone(mtof(R - 5), 0.5, 'sawtooth', 0.07, 0.5); break;
      case 'outlane': this.tone(mtof(R - 6), 0.3, 'sawtooth', 0.06); this.tone(mtof(R - 5), 0.3, 'sawtooth', 0.06); break;
      case 'ballSave': this.arp([R, R + 7, R + 12, R + 19], 0.07, 0.2, 'triangle', 0.12); break;
      case 'nudge': this.noise(0.12, 0.45, 120, 'lowpass', 1); break;
      case 'warn': this.tone(880, 0.12, 'square', 0.08); this.tone(880, 0.12, 'square', 0.08, 1, 0.18); break;
      case 'tilt': this.tone(110, 1.2, 'sawtooth', 0.14); this.tone(116, 1.2, 'sawtooth', 0.14); break;
      case 'skill': this.arp([R, R + 4, R + 7, R + 12, R + 16, R + 19, R + 24], 0.05, 0.25, 'square', 0.08); break;
      case 'combo': this.tone(mtof(R + 12 + Math.round(k * 12)), 0.15, 'square', 0.08, 1.5); break;
      case 'mult': this.arp([R + 12, R + 16, R + 19, R + 24], 0.07, 0.3, 'sawtooth', 0.07); break;
      case 'lit': this.tone(mtof(R + 19), 0.15, 'sine', 0.12); this.tone(mtof(R + 24), 0.25, 'sine', 0.12, 1, 0.12); break;
      case 'mission': this.chord([R, R + 4, R + 7], 0.3, 'square', 0.12); this.chord([R + 5, R + 9, R + 12], 0.3, 'square', 0.12, 0.25); this.chord([R + 7, R + 11, R + 14, R + 19], 0.7, 'square', 0.14, 0.5); break;
      case 'multiball':
        for (let i = 0; i < 6; i++) this.tone(i % 2 ? 660 : 880, 0.18, 'square', 0.07, 1, i * 0.18);
        this.arp([R, R + 7, R + 12, R + 19, R + 24], 0.08, 0.4, 'sawtooth', 0.08, 1.1);
        break;
      case 'jackpot': this.noise(0.8, 0.3, 400, 'bandpass', 1, 0, this.sfx, 8); this.chord([R, R + 4, R + 7, R + 12], 0.9, 'sawtooth', 0.2, 0.1); this.arp([R + 24, R + 28, R + 31, R + 36], 0.06, 0.3, 'square', 0.06, 0.1); break;
      case 'superJackpot': this.noise(1.2, 0.35, 300, 'bandpass', 1, 0, this.sfx, 10); this.chord([R, R + 4, R + 7, R + 12], 0.6, 'sawtooth', 0.2, 0.1); this.chord([R + 2, R + 6, R + 9, R + 14], 0.6, 'sawtooth', 0.2, 0.55); this.chord([R + 4, R + 7, R + 12, R + 16], 1.2, 'sawtooth', 0.22, 1); break;
      case 'extraBall': this.arp([R, R + 4, R + 7, R + 12, R + 7, R + 12, R + 16, R + 19, R + 24], 0.07, 0.25, 'square', 0.09); break;
      case 'bonusTick': this.tone(mtof(R + 24), 0.04, 'square', 0.05); break;
      case 'gameOver': this.arp([R + 12, R + 7, R + 3, R, R - 5], 0.18, 0.45, 'triangle', 0.13); break;
      case 'start': this.arp([R, R + 7, R + 12, R + 16, R + 19], 0.08, 0.25, 'square', 0.08); break;
      case 'click': this.tone(1100, 0.04, 'triangle', 0.06); break;
      default: break;
    }
  }

  // continuous rolling noise from the fastest ball on the playfield
  roll(speed, onRamp) {
    if (!this.rollG) return;
    const t = this.ctx.currentTime, k = Math.min(1, speed / 2500);
    this.rollG.gain.setTargetAtTime(this.muted ? 0 : k * k * (onRamp ? 0.22 : 0.14), t, 0.05);
    this.rollF.frequency.setTargetAtTime(onRamp ? 900 + k * 1400 : 260 + k * 500, t, 0.05);
  }

  // ---------- music ----------
  music(theme, mode) {
    if (!this.ensure()) return;
    this.theme = theme;
    const was = this.mode;
    this.mode = mode;
    const c = this.ctx;
    const target = mode === 'off' || mode === 'paused' ? 0 : mode === 'bonus' || mode === 'over' ? this.musicVol * 0.2 : mode === 'attract' ? this.musicVol * 0.35 : this.musicVol * 0.55;
    this.mus.gain.setTargetAtTime(target, c.currentTime, mode === 'paused' ? 0.05 : 0.4);
    if (mode === 'off') { clearInterval(this.timer); this.timer = null; return; }
    if (mode === 'paused') { clearInterval(this.timer); this.timer = null; return; }
    if (!this.timer) {
      if (was === 'off' || !this.nextT || this.nextT < c.currentTime) { this.nextT = c.currentTime + 0.08; }
      this.timer = setInterval(() => this.schedule(), 25);
    }
  }

  schedule() {
    const c = this.ctx;
    if (!c) return;
    const S = SCALES[this.theme] || SCALES.neon;
    const fast = this.mode === 'multiball';
    const bpm = S.bpm * (fast ? 1.08 : 1);
    const st = 60 / bpm / 4;
    while (this.nextT < c.currentTime + 0.12) {
      this.note(S, this.step, this.nextT, st, fast);
      this.nextT += st;
      this.step = (this.step + 1) % 256;
    }
  }

  // one 16th step of the theme's arrangement
  note(S, step, t, st, fast) {
    const c = this.ctx, d = t - c.currentTime;
    if (d < -0.02) return;
    const bar = Math.floor(step / 16) % S.prog.length, s16 = step % 16;
    const ch = S.prog[bar], R = S.root;
    const M = this.mus;
    const T = (f, dur, type, g, slide) => this.mtone(f, dur, type, g, d, slide);
    switch (S.style) {
      case 'synth':
        if (s16 % 4 === 0) this.kick(d, 0.5);
        if (s16 === 4 || s16 === 12) this.snare(d, 0.22);
        if (s16 % 2 === 0) this.hat(d, fast ? 0.06 : 0.04);
        if (fast && s16 % 2 === 1) this.hat(d, 0.03);
        if (s16 % 2 === 0) T(mtof(R - 12 + ch[0] + (s16 % 4 === 2 ? 12 : 0)), st * 1.8, 'sawtooth', 0.11);
        T(mtof(R + 12 + ch[s16 % ch.length] + (s16 >= 8 ? 12 : 0)), st * 0.9, 'square', fast ? 0.045 : 0.03);
        if (s16 === 0) for (const n of ch) T(mtof(R + n), st * 15, 'triangle', 0.035);
        if (fast && (s16 === 0 || s16 === 6 || s16 === 10)) T(mtof(R + 24 + ch[(s16 / 2) % ch.length | 0]), st * 3, 'sawtooth', 0.04);
        break;
      case 'ambient':
        if (s16 === 0) { this.kick(d, 0.25); for (const n of ch) T(mtof(R + n), st * 16, 'sine', 0.05); }
        if (s16 % 4 === 2) this.hat(d, 0.02);
        if ([0, 3, 6, 10, 13].includes(s16) && (step + bar) % 3 !== 1) T(mtof(R + 24 + ch[(s16 + bar) % ch.length]), st * 6, 'sine', 0.05);
        if (s16 === 8) T(mtof(R - 12 + ch[0]), st * 8, 'triangle', 0.08);
        if (fast && s16 % 2 === 0) T(mtof(R + 12 + ch[s16 / 2 % ch.length | 0]), st * 1.5, 'triangle', 0.04);
        if (fast && s16 % 4 === 0) this.kick(d, 0.3);
        break;
      case 'tribal':
        if ([0, 6, 8, 11].includes(s16)) this.tom(d, s16 === 0 ? 90 : 130, 0.35);
        if ([4, 12].includes(s16)) this.tom(d, 200, 0.2);
        this.hat(d, s16 % 2 ? 0.015 : 0.03);
        if (s16 % 4 === 0) T(mtof(R - 12 + ch[0]), st * 3, 'triangle', 0.1);
        if ([0, 2, 3, 7, 9, 10, 14].includes(s16)) T(mtof(R + 12 + ch[(s16 * 3 + bar) % ch.length] + (s16 > 8 ? 12 : 0)), st * 1.6, 'triangle', 0.06);
        if (fast && s16 % 2 === 0) this.tom(d, 160, 0.15);
        break;
      case 'rock':
        if (s16 % 4 === 0) this.kick(d, 0.55);
        if (s16 === 4 || s16 === 12) this.snare(d, 0.3);
        this.hat(d, s16 % 2 ? 0.02 : 0.04);
        if (s16 % 2 === 0) T(mtof(R - 12 + ch[0]), st * 1.7, 'sawtooth', 0.12);
        if (s16 === 0 || s16 === 8) for (const n of ch) T(mtof(R + 12 + n), st * 7, 'sawtooth', 0.03);
        if (fast || bar % 2 === 1) if ([0, 3, 6, 8, 11, 14].includes(s16)) T(mtof(R + 24 + ch[(s16 + bar) % ch.length]), st * 1.8, 'square', 0.04);
        break;
    }
    void M;
  }
  mtone(f, dur, type, gain, delay, slide) { this.tone(f, dur, type, gain, slide || 0, Math.max(0, delay), this.mus); }
  kick(d, g) { this.tone(150, 0.16, 'sine', g, 0.3, Math.max(0, d), this.mus); }
  snare(d, g) { this.noise(0.12, g, 1800, 'bandpass', 0.8, Math.max(0, d), this.mus); this.tone(220, 0.06, 'triangle', g * 0.4, 0.6, Math.max(0, d), this.mus); }
  hat(d, g) { this.noise(0.03, g, 8000, 'highpass', 0.7, Math.max(0, d), this.mus); }
  tom(d, f, g) { this.tone(f, 0.22, 'sine', g, 0.55, Math.max(0, d), this.mus); }

  close() { clearInterval(this.timer); this.timer = null; try { this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }
}
