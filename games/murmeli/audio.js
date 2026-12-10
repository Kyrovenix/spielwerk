// Sound for Höhenrausch, all synthesised: effects, wind (stronger the higher and the faster
// you fall) and birds, and a small waltz in 3/4 that changes with each part of the climb.
// No sample files.
import { mulberry } from './level.js';

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// per level: tonic (MIDI), chords as scale degrees (major scale), tempo
const SONGS = [
  { root: 67, prog: [0, 3, 4, 0, 5, 3, 4, 0], bpm: 116 },
  { root: 62, prog: [0, 4, 5, 3, 0, 4, 3, 4], bpm: 108 },
  { root: 64, prog: [5, 3, 0, 4, 5, 3, 4, 4], bpm: 104 },
  { root: 65, prog: [0, 5, 3, 4, 0, 5, 1, 4], bpm: 98 },
  { root: 69, prog: [5, 3, 0, 4, 5, 1, 3, 4], bpm: 92 },
];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const degree = (root, d) => root + MAJOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

export class Sound {
  constructor() {
    this.ctx = null;
    this.vol = 0.8;
    this.musicVol = 0.45;
    this.song = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = this.vol;
    this.master.connect(comp);
    this.fx = c.createGain(); this.fx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = this.musicVol; this.mus.connect(this.master);
    // short room for the music and the bells
    const len = Math.floor(c.sampleRate * 1.6), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * 0.4; }
    this.verb = c.createConvolver(); this.verb.buffer = ir;
    this.verbIn = c.createGain(); this.verbIn.gain.value = 0.3;
    this.verbIn.connect(this.verb); this.verb.connect(this.master);
    const n = c.sampleRate * 2;
    this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.wind();
    this.timer = setInterval(() => this.tick(), 60);
  }

  setVolume(v) { this.vol = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  setMusic(v) { this.musicVol = v; if (this.ctx) this.mus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }

  close() {
    clearInterval(this.timer);
    const c = this.ctx;
    this.ctx = null;
    if (c && c.state !== 'closed') c.close().catch(() => {});
  }

  env(param, t, a, peak, dec) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    param.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  tone(dest, { t, dur = 0.12, vol = 0.2, type = 'sine', f = 440, to = null, a = 0.004, lp = 0, verb = 0 }) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dur);
    this.env(g.gain, t, a, vol, dur);
    let x = o;
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); x = fl; }
    x.connect(g); g.connect(dest);
    if (verb) { const s = c.createGain(); s.gain.value = verb; g.connect(s); s.connect(this.verbIn); }
    o.start(t); o.stop(t + a + dur + 0.05);
  }

  hiss(dest, { t, dur = 0.1, vol = 0.2, type = 'bandpass', f = 1200, q = 0.8, to = null }) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    this.env(g.gain, t, 0.004, vol, dur);
    s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ---------- effects ----------
  play(kind, x = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, o = this.fx;
    switch (kind) {
      case 'jump': this.tone(o, { t, dur: 0.14, vol: 0.16, type: 'triangle', f: 330, to: 620 }); this.hiss(o, { t, dur: 0.08, vol: 0.06, f: 2400 }); break;
      case 'jump2': this.tone(o, { t, dur: 0.18, vol: 0.15, type: 'triangle', f: 520, to: 980 }); this.hiss(o, { t, dur: 0.22, vol: 0.08, f: 900, to: 3000, q: 0.6 }); break;
      case 'dash': this.hiss(o, { t, dur: 0.22, vol: 0.2, f: 600, to: 2600, q: 0.7 }); this.tone(o, { t, dur: 0.12, vol: 0.06, type: 'sine', f: 220, to: 120 }); break;
      case 'land': this.hiss(o, { t, dur: 0.09, vol: Math.min(0.22, 0.05 + x * 0.008), type: 'lowpass', f: 500 }); break;
      case 'step': this.hiss(o, { t, dur: 0.045, vol: 0.05, f: x === 'snow' ? 900 : x === 'wood' ? 700 : 1500, q: 1.2 }); if (x === 'wood') this.tone(o, { t, dur: 0.05, vol: 0.04, type: 'triangle', f: 180 }); break;
      case 'gem': {
        const f = 1046 * Math.pow(2, Math.min(12, x) / 12);
        this.tone(o, { t, dur: 0.16, vol: 0.12, type: 'sine', f, verb: 0.4 });
        this.tone(o, { t: t + 0.05, dur: 0.22, vol: 0.08, type: 'sine', f: f * 1.5, verb: 0.4 });
        break;
      }
      case 'edel': [784, 988, 1175, 1568].forEach((f, i) => this.tone(o, { t: t + i * 0.08, dur: 0.4, vol: 0.12, type: 'triangle', f, verb: 0.5 })); break;
      case 'bounce': this.tone(o, { t, dur: 0.3, vol: 0.2, type: 'sine', f: 180, to: 520 }); this.tone(o, { t, dur: 0.22, vol: 0.08, type: 'triangle', f: 360, to: 900 }); break;
      case 'stomp': this.tone(o, { t, dur: 0.12, vol: 0.18, type: 'square', f: 240, to: 90, lp: 1500 }); this.hiss(o, { t, dur: 0.1, vol: 0.14, type: 'lowpass', f: 900 }); break;
      case 'hurt': this.tone(o, { t, dur: 0.25, vol: 0.18, type: 'sawtooth', f: 420, to: 160, lp: 1800 }); break;
      case 'fall': this.tone(o, { t, dur: 0.7, vol: 0.12, type: 'sine', f: 900, to: 160 }); break;
      case 'thud': this.tone(o, { t, dur: 0.35, vol: 0.22, type: 'sine', f: 140, to: 50 }); this.hiss(o, { t, dur: 0.25, vol: 0.2, type: 'lowpass', f: 700 }); break;
      case 'zone': this.bell(t, 0.3); this.bell(t + 0.18, 0.8); this.bell(t + 0.36, 1.3); break;
      case 'crack': this.hiss(o, { t, dur: 0.18, vol: 0.18, f: 2200, q: 2 }); this.hiss(o, { t: t + 0.07, dur: 0.12, vol: 0.12, f: 1300, q: 2 }); break;
      case 'cp': this.bell(t, 0); this.bell(t + 0.22, 0.6); break;
      case 'goal': this.horn(t); break;
      case 'click': this.tone(o, { t, dur: 0.04, vol: 0.06, type: 'triangle', f: 1400 }); break;
      default: break;
    }
  }

  // cow bell: metallic partials, quick decay
  bell(t, v) {
    const c = this.ctx, g = c.createGain(), fl = c.createBiquadFilter();
    fl.type = 'bandpass'; fl.frequency.value = 1400; fl.Q.value = 0.9;
    fl.connect(g); g.connect(this.fx);
    const s = c.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(this.verbIn);
    this.env(g.gain, t, 0.002, 0.3, 0.5);
    for (const f of [540, 800, 1088 + v * 40]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f * (1 + v * 0.06); o.connect(fl); o.start(t); o.stop(t + 0.6); }
  }

  // alphorn: natural notes of one long tube, soft attack, a little vibrato
  horn(t) {
    const c = this.ctx, base = 87.3;
    const notes = [[4, 0, 0.5], [5, 0.45, 0.45], [6, 0.85, 0.5], [8, 1.3, 1.5]];
    for (const [hN, at, dur] of notes) {
      const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = base * hN;
      lfo.frequency.value = 5; lg.gain.value = base * hN * 0.006; lfo.connect(lg); lg.connect(o.frequency);
      fl.type = 'lowpass'; fl.frequency.value = 1100; fl.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(0.16, t + at + 0.09);
      g.gain.setValueAtTime(0.16, t + at + dur - 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur + 0.25);
      o.connect(fl); fl.connect(g); g.connect(this.fx);
      const s = c.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(this.verbIn);
      o.start(t + at); lfo.start(t + at); o.stop(t + at + dur + 0.3); lfo.stop(t + at + dur + 0.3);
    }
  }

  // ---------- ambience ----------
  wind() {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    s.buffer = this.noise; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = 380; f.Q.value = 0.5;
    g.gain.value = 0.035;
    lfo.frequency.value = 0.06; lg.gain.value = 160; lfo.connect(lg); lg.connect(f.frequency);
    s.connect(f); f.connect(g); g.connect(this.fx);
    s.start(); lfo.start();
    this.windGain = g;
    this.windF = f;
  }

  // wind louder with height (k 0…1) and roaring while falling fast (rush 0…1)
  setWind(k, rush) {
    if (!this.ctx || !this.windGain) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.03 + k * 0.035 + rush * 0.22, t, rush > 0.05 ? 0.08 : 0.4);
    this.windF.Q.setTargetAtTime(0.5 + rush * 0.6, t, 0.2);
  }

  setBirds(on) { this.birds = on; }

  // ---------- music ----------
  startSong(i) {
    if (this.song && this.song.i === i) return;
    if (!this.ctx) { this.wantSong = i; return; }
    this.song = { ...SONGS[i % SONGS.length], i, rnd: mulberry(100 + i), beat: 0, next: this.ctx.currentTime + 0.3 };
    this.song.mel = this.melody(this.song);
  }

  stopSong() { this.song = null; }

  // a melody of 8 bars, built once per level from chord tones and steps between them
  melody(S) {
    const r = S.rnd, out = [];
    let cur = 4;
    for (let bar = 0; bar < 8; bar++) {
      const ch = S.prog[bar], tones = [ch, ch + 2, ch + 4];
      for (let b = 0; b < 3; b++) {
        if (b === 0) cur = tones[Math.floor(r() * 3)] + 7 * (r() < 0.2 ? 1 : 0);
        else if (r() < 0.65) cur += r() < 0.5 ? 1 : -1;
        else cur = tones[Math.floor(r() * 3)];
        cur = Math.max(0, Math.min(11, cur));
        const rest = b === 2 && r() < 0.25;
        const eighth = !rest && r() < 0.2;
        out.push({ d: cur, rest, eighth });
      }
    }
    return out;
  }

  tick() {
    const c = this.ctx;
    if (!c) return;
    if (this.wantSong !== undefined) { const w = this.wantSong; this.wantSong = undefined; this.startSong(w); }
    // birds now and then on the meadows
    if (this.birds && Math.random() < 0.012) {
      const t = c.currentTime + 0.05, f = 2400 + Math.random() * 1600;
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(this.fx, { t: t + i * 0.11, dur: 0.07, vol: 0.025, type: 'sine', f, to: f * (1.2 + Math.random() * 0.3), verb: 0.3 });
    }
    const S = this.song;
    if (!S || this.musicVol <= 0.001) return;
    const spb = 60 / S.bpm;
    while (S.next < c.currentTime + 0.25) {
      const t = S.next, beat = S.beat % 24, bar = Math.floor(beat / 3), b = beat % 3;
      const ch = S.prog[bar], o = this.mus;
      // oom-pah-pah
      if (b === 0) {
        const bass = degree(S.root - 24, ch + (Math.floor(S.beat / 3) % 2 ? 4 : 0));
        this.tone(o, { t, dur: 0.35, vol: 0.2, type: 'triangle', f: NOTE(bass), lp: 600 });
      } else {
        for (const k of [0, 2, 4]) this.tone(o, { t, dur: 0.16, vol: 0.035, type: 'square', f: NOTE(degree(S.root - 12, ch + k)), lp: 1100 });
      }
      // melody, played on every second time through with an echo an octave up
      const m = S.mel[beat];
      if (!m.rest) {
        const f = NOTE(degree(S.root, m.d));
        this.tone(o, { t, dur: m.eighth ? 0.18 : 0.34, vol: 0.075, type: 'triangle', f, lp: 2600, verb: 0.35 });
        if (m.eighth) this.tone(o, { t: t + spb / 2, dur: 0.16, vol: 0.06, type: 'triangle', f: NOTE(degree(S.root, m.d + 1)), lp: 2600, verb: 0.35 });
        if (Math.floor(S.beat / 24) % 2) this.tone(o, { t: t + 0.01, dur: 0.2, vol: 0.02, type: 'sine', f: f * 2, verb: 0.5 });
      }
      S.beat++;
      S.next += spb;
    }
  }
}
