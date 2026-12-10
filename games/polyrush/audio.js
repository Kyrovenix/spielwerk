import { clamp } from './common.js';

// Everything is synthesized with WebAudio: engine, effects and a looping synthwave track.
const GEARS = [0, 13, 24, 35, 47, 60, 1e9];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// A minor: Am F C G | Am F G E (root notes as MIDI, chord as offsets)
const PROG = [
  [57, [0, 3, 7]], [53, [0, 4, 7]], [48, [0, 4, 7]], [55, [0, 4, 7]],
  [57, [0, 3, 7]], [53, [0, 4, 7]], [55, [0, 4, 7]], [52, [0, 4, 7]],
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicVol = 0.5;
    this.sfxVol = 0.8;
    this.mode = 'menu';
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(comp);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.sfxVol;
    this.sfx.connect(this.master);
    this.music = c.createGain();
    this.music.gain.value = this.musicVol * 0.55;
    this.music.connect(this.master);

    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.setupEngine();
    this.setupMusic();
  }

  setVolumes(music, sfx) {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.music.gain.setTargetAtTime(music * 0.55, t, 0.05);
    this.sfx.gain.setTargetAtTime(sfx, t, 0.05);
  }

  noiseSrc() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.loopStart = Math.random();
    return s;
  }

  setupEngine() {
    const c = this.ctx;
    this.eGain = c.createGain();
    this.eGain.gain.value = 0;
    this.eFilt = c.createBiquadFilter();
    this.eFilt.type = 'lowpass';
    this.eFilt.frequency.value = 600;
    this.eFilt.Q.value = 3;
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = (i / 255) * 2 - 1; curve[i] = Math.tanh(x * 2.2); }
    shaper.curve = curve;
    this.osc = [['sawtooth', 0.5, 1], ['square', 0.3, 0.5], ['sawtooth', 0.16, 2.01]].map(([type, g, mul]) => {
      const o = c.createOscillator();
      o.type = type;
      const gn = c.createGain();
      gn.gain.value = g;
      o.connect(gn);
      gn.connect(shaper);
      o.start();
      return { o, mul };
    });
    shaper.connect(this.eFilt);
    this.eFilt.connect(this.eGain);
    this.eGain.connect(this.sfx);

    const loopNoise = (type, freq, q) => {
      const s = this.noiseSrc();
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.sfx);
      s.start();
      return { g, f };
    };
    this.wind = loopNoise('highpass', 700, 0.5);
    this.skid = loopNoise('bandpass', 1900, 3);
    this.boostN = loopNoise('bandpass', 700, 1.4);
  }

  engine(st) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (!st.active) {
      this.eGain.gain.setTargetAtTime(0, t, 0.08);
      this.wind.g.gain.setTargetAtTime(0, t, 0.1);
      this.skid.g.gain.setTargetAtTime(0, t, 0.05);
      this.boostN.g.gain.setTargetAtTime(0, t, 0.05);
      return;
    }
    const v = Math.abs(st.speed);
    let gi = 0;
    while (v > GEARS[gi + 1]) gi++;
    const frac = clamp((v - GEARS[gi]) / ((GEARS[gi + 1] > 1e8 ? 75 : GEARS[gi + 1]) - GEARS[gi]), 0, 1);
    let f = 46 + frac * 88 + gi * 7;
    if (!st.grounded && st.throttle) f *= 1.12;
    for (const { o, mul } of this.osc) o.frequency.setTargetAtTime(f * mul, t, 0.035);
    this.eFilt.frequency.setTargetAtTime(280 + st.throttle * 1300 + frac * 900, t, 0.05);
    this.eGain.gain.setTargetAtTime(0.06 + st.throttle * 0.07 + Math.min(0.05, v / 2000), t, 0.06);
    this.wind.g.gain.setTargetAtTime(Math.min(0.3, (v / 95) ** 2 * 0.3), t, 0.1);
    const slip = st.grounded ? clamp((st.slip - 4) / 14, 0, 1) : 0;
    this.skid.g.gain.setTargetAtTime(slip * (st.ice ? 0.08 : 0.2), t, 0.04);
    this.skid.f.frequency.setTargetAtTime(st.ice ? 3200 : 1900, t, 0.1);
    this.boostN.g.gain.setTargetAtTime(st.boost ? 0.22 : 0, t, 0.05);
    this.boostN.f.frequency.setTargetAtTime(600 + v * 9, t, 0.1);
  }

  env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, to = null, delay = 0, bus = this.sfx, attack = 0.005 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    this.env(g, t, attack, vol, dur);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  burst(dur, { vol = 0.3, freq = 800, type = 'lowpass', q = 0.7, delay = 0, bus = this.sfx } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const s = this.noiseSrc();
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    this.env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  hit(s) { const v = clamp(s / 30, 0.15, 1); this.burst(0.22, { vol: 0.5 * v, freq: 500 + s * 20 }); this.tone(90, 0.15, { type: 'triangle', vol: 0.25 * v, to: 50 }); }
  land(s) { const v = clamp(s / 25, 0.1, 1); this.tone(110, 0.25, { vol: 0.45 * v, to: 42 }); this.burst(0.12, { vol: 0.18 * v, freq: 300 }); }
  jump() { this.tone(220, 0.35, { type: 'triangle', vol: 0.22, to: 880 }); }
  boost() { this.burst(0.5, { vol: 0.25, freq: 1400, type: 'bandpass', q: 1.2 }); }
  cp() { this.tone(1318.5, 0.25, { vol: 0.16 }); this.tone(1975.5, 0.4, { vol: 0.14, delay: 0.09 }); }
  fail() { this.tone(330, 0.3, { type: 'square', vol: 0.08, to: 165 }); }
  respawn() { this.tone(660, 0.18, { type: 'triangle', vol: 0.12, to: 990 }); }
  click() { this.tone(1800, 0.05, { vol: 0.06, type: 'triangle' }); }
  finish(medal) {
    const notes = [72, 76, 79, 84];
    notes.forEach((n, i) => this.tone(midi(n), 0.4, { type: 'square', vol: 0.09, delay: i * 0.11 }));
    if (medal >= 3) [88, 91].forEach((n, i) => this.tone(midi(n), 0.6, { type: 'triangle', vol: 0.12, delay: 0.5 + i * 0.12 }));
  }

  setupMusic() {
    const c = this.ctx;
    this.delay = c.createDelay(1);
    this.delay.delayTime.value = (60 / 118) * 0.75;
    const fb = c.createGain();
    fb.gain.value = 0.32;
    const wet = c.createGain();
    wet.gain.value = 0.35;
    this.delay.connect(fb); fb.connect(this.delay);
    this.delay.connect(wet); wet.connect(this.music);
    this.bpm = 118;
    this.step = 0;
    this.nextT = c.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  setMusicMode(m) { this.mode = m; }

  // Stops the music clock and releases the audio device (the game is being removed).
  close() {
    clearInterval(this.timer);
    this.timer = null;
    const c = this.ctx;
    this.ctx = null;
    if (c && c.state !== 'closed') c.close().catch(() => {});
  }

  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const sixteenth = 60 / this.bpm / 4;
    while (this.nextT < c.currentTime + 0.12) {
      this.playStep(this.step, this.nextT, sixteenth);
      this.nextT += sixteenth;
      this.step = (this.step + 1) % (16 * PROG.length);
    }
  }

  note(freq, t, dur, type, vol, { cutoff = 3000, toDelay = false, attack = 0.005 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = c.createGain();
    this.env(g, t, attack, vol, dur);
    o.connect(f); f.connect(g); g.connect(this.music);
    if (toDelay) g.connect(this.delay);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  playStep(step, t, sx) {
    const race = this.mode === 'race';
    const bar = Math.floor(step / 16), s = step % 16;
    const [root, chord] = PROG[bar];
    if (s === 0) {
      for (const off of chord) for (const det of [-6, 6]) {
        const c = this.ctx, o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midi(root + off + 12);
        o.detune.value = det;
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = race ? 1400 : 900;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.022, t + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + sx * 16);
        o.connect(f); f.connect(g); g.connect(this.music);
        o.start(t);
        o.stop(t + sx * 16 + 0.1);
      }
    }
    const arp = [0, 1, 2, 1, 0, 2, 1, 2];
    if (s % 2 === 0 || race) {
      const k = chord[arp[(s >> (race ? 0 : 1)) % arp.length]] + (s >= 8 ? 12 : 0);
      this.note(midi(root + 24 + k), t, sx * 0.9, 'square', race ? 0.035 : 0.025, { cutoff: race ? 3200 : 1800, toDelay: true });
    }
    if (race) {
      if ([0, 2, 3, 6, 8, 10, 11, 14].includes(s)) this.note(midi(root - 12 + (s === 14 ? 12 : 0)), t, sx * 0.85, 'sawtooth', 0.09, { cutoff: 520 });
      if (s % 4 === 0) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        this.env(g, t, 0.002, 0.45, 0.18);
        o.connect(g); g.connect(this.music);
        o.start(t); o.stop(t + 0.25);
      }
      if (s === 4 || s === 12) this.burst(0.16, { vol: 0.16, freq: 1800, type: 'bandpass', q: 0.8, delay: t - this.ctx.currentTime, bus: this.music });
      if (s % 2 === 1) this.burst(0.035, { vol: s % 4 === 3 ? 0.07 : 0.035, freq: 8000, type: 'highpass', delay: t - this.ctx.currentTime, bus: this.music });
    } else if (s === 0 || s === 8) {
      this.note(midi(root - 12), t, sx * 7, 'triangle', 0.07, { cutoff: 600, attack: 0.05 });
    }
  }
}
