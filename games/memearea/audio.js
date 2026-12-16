// Sounds of Meme Area, all made with the Web Audio API while playing (no sound files, so no
// licenses to worry about and nothing to download). Effects and music have their own switch and
// volume. Music: a small groove that changes its mood with the phase of the game.
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI note -> Hz

export class Sound {
  constructor(settings) {
    this.s = { sfx: true, sfxVol: 0.8, music: true, musicVol: 0.35, ...settings };
    this.ctx = null; this.mood = null; this.timer = 0; this.step = 0; this.nextAt = 0;
    this.onVis = () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', this.onVis);
  }

  // the browser lets sound start only after a tap or a key: called on the first one
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(() => {}); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createDynamicsCompressor();
    this.master.threshold.value = -14; this.master.ratio.value = 4;
    this.master.connect(c.destination);
    this.fx = c.createGain(); this.fx.connect(this.master);
    this.mus = c.createGain(); this.mus.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.apply();
    if (this.mood) this.startMusic();
  }

  set(patch) { Object.assign(this.s, patch); this.apply(); }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.fx.gain.setTargetAtTime(this.s.sfx ? this.s.sfxVol * 0.9 : 0, t, 0.02);
    this.mus.gain.setTargetAtTime(this.s.music ? this.s.musicVol * 0.55 : 0, t, 0.15);
    if (this.s.music && this.mood && !this.timer) this.startMusic();
    if (!this.s.music) this.stopMusic();
  }

  // ---------- building blocks ----------
  tone(freq, { type = 'sine', at = 0, dur = 0.15, vol = 0.3, to = null, attack = 0.005, out = this.fx, filter = null } = {}) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) { const f = c.createBiquadFilter(); f.type = filter.type || 'lowpass'; f.frequency.setValueAtTime(filter.f, t); if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, t + dur); f.Q.value = filter.q || 1; o.connect(f); node = f; }
    node.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise({ at = 0, dur = 0.1, vol = 0.2, type = 'bandpass', f = 2000, to = null, q = 1, out = this.fx } = {}) {
    const c = this.ctx;
    const t = c.currentTime + at;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur); fl.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  // ---------- effects ----------
  play(name) {
    if (!this.ctx || !this.s.sfx || this.ctx.state !== 'running') return;
    const T = (f, o) => this.tone(f, o), N = (o) => this.noise(o);
    switch (name) {
      case 'click': T(880, { type: 'square', dur: 0.04, vol: 0.06, filter: { f: 3000 } }); break;
      case 'open': T(660, { type: 'triangle', dur: 0.08, vol: 0.12 }); T(990, { type: 'triangle', at: 0.05, dur: 0.1, vol: 0.1 }); break;
      case 'join': T(NOTE(84), { type: 'triangle', dur: 0.16, vol: 0.18 }); T(NOTE(91), { type: 'triangle', at: 0.09, dur: 0.26, vol: 0.16 }); break;
      case 'leave': T(NOTE(86), { type: 'triangle', dur: 0.14, vol: 0.14 }); T(NOTE(79), { type: 'triangle', at: 0.09, dur: 0.22, vol: 0.12 }); break;
      case 'tick': N({ f: 2600, q: 6, dur: 0.035, vol: 0.35 }); break;
      case 'tickLast': N({ f: 3600, q: 8, dur: 0.05, vol: 0.45 }); T(1760, { dur: 0.06, vol: 0.08 }); break;
      case 'go': N({ type: 'highpass', f: 600, to: 4000, dur: 0.35, vol: 0.18 }); [60, 64, 67, 72].forEach((n, i) => T(NOTE(n + 12), { type: 'sawtooth', dur: 0.4, vol: 0.06, attack: 0.01, at: i * 0.01, filter: { f: 2400, to: 900 } })); break;
      case 'reroll': for (let i = 0; i < 9; i++) T(NOTE(72 + i * 2), { type: 'square', at: i * 0.035, dur: 0.05, vol: 0.05, filter: { f: 3500 } }); N({ type: 'bandpass', f: 800, to: 5000, q: 2, dur: 0.32, vol: 0.12 }); break;
      case 'submit': N({ f: 1200, q: 1.5, dur: 0.06, vol: 0.35 }); T(NOTE(88), { dur: 0.5, vol: 0.18, at: 0.04 }); T(NOTE(95), { dur: 0.6, vol: 0.1, at: 0.08 }); break;
      case 'voteUp': T(440, { type: 'triangle', to: 990, dur: 0.14, vol: 0.2 }); T(NOTE(84), { at: 0.1, dur: 0.18, vol: 0.12 }); break;
      case 'voteDown': T(420, { type: 'sawtooth', to: 140, dur: 0.22, vol: 0.12, filter: { f: 1400, to: 300 } }); break;
      case 'voteMeh': T(620, { dur: 0.07, vol: 0.12 }); break;
      case 'buddy': [96, 100, 103, 108].forEach((n, i) => T(NOTE(n), { at: i * 0.05, dur: 0.25, vol: 0.08 })); N({ type: 'highpass', f: 6000, dur: 0.3, vol: 0.06 }); break;
      case 'gain': [83, 88].forEach((n, i) => T(NOTE(n), { type: 'square', at: i * 0.07, dur: i ? 0.3 : 0.08, vol: 0.07, filter: { f: 4000 } })); break;
      case 'loss': T(392, { type: 'sawtooth', to: 196, dur: 0.45, vol: 0.12, filter: { f: 900, to: 250, q: 4 } }); T(370, { type: 'sawtooth', to: 185, dur: 0.45, vol: 0.08, at: 0.02, filter: { f: 800, to: 220 } }); break;
      case 'reveal': N({ type: 'bandpass', f: 400, to: 3000, q: 1, dur: 0.6, vol: 0.18 }); break;
      case 'roundEnd': [72, 76, 79, 84].forEach((n, i) => T(NOTE(n), { type: 'triangle', at: i * 0.09, dur: 0.35, vol: 0.14 })); break;
      case 'gameEnd': for (let i = 0; i < 14; i++) N({ f: 300, type: 'lowpass', at: i * 0.05, dur: 0.06, vol: 0.18 }); [60, 64, 67, 72, 76].forEach((n, i) => T(NOTE(n + 12), { type: 'sawtooth', at: 0.75 + i * 0.02, dur: 0.9, vol: 0.05, filter: { f: 3000, to: 1200 } })); break;
      case 'win': [72, 76, 79, 84, 88, 91].forEach((n, i) => T(NOTE(n), { type: 'square', at: i * 0.09, dur: 0.22, vol: 0.06, filter: { f: 3500 } })); [84, 88, 91, 96].forEach((n) => T(NOTE(n), { type: 'triangle', at: 0.6, dur: 1.2, vol: 0.06 })); N({ type: 'highpass', f: 5000, at: 0.6, dur: 1.2, vol: 0.08 }); break;
      case 'error': T(150, { type: 'square', dur: 0.18, vol: 0.1, filter: { f: 900 } }); T(140, { type: 'square', at: 0.1, dur: 0.2, vol: 0.08, filter: { f: 800 } }); break;
      case 'notify': T(NOTE(84), { dur: 0.12, vol: 0.12 }); T(NOTE(91), { at: 0.08, dur: 0.25, vol: 0.1 }); break;
      case 'react': T(1200 + Math.random() * 600, { dur: 0.06, vol: 0.05 }); break;
      default:
    }
  }

  // ---------- music ----------
  setMood(mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!mood) { this.stopMusic(); return; }
    if (this.ctx && this.s.music) this.startMusic();
  }
  startMusic() {
    if (!this.ctx || this.timer) return;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 40);
  }
  stopMusic() { clearInterval(this.timer); this.timer = 0; }

  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const bpm = this.mood === 'vote' ? 116 : this.mood === 'create' ? 96 : 108;
    const sixteenth = 60 / bpm / 4;
    while (this.nextAt < c.currentTime + 0.15) {
      this.beat(this.step, this.nextAt);
      this.nextAt += sixteenth;
      this.step = (this.step + 1) % 64;
    }
  }

  beat(i, t) {
    const at = t - this.ctx.currentTime;
    const m = this.mood;
    // I – V – vi – IV in C, one chord per bar of 16 steps
    const bar = Math.floor(i / 16), s = i % 16;
    const roots = [48, 43, 45, 41];
    const chords = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]];
    const out = this.mus;
    const calm = m === 'create';
    // bass on 1, 7, 9, 12
    if ([0, 6, 8, 11].includes(s)) this.tone(NOTE(roots[bar] + (s === 11 ? 7 : 0)), { type: 'triangle', at, dur: 0.22, vol: calm ? 0.18 : 0.26, out, filter: { f: 900 } });
    // chords: short stabs on the offbeats, or soft pads while creating
    if (calm) {
      if (s === 0) chords[bar].forEach((n) => this.tone(NOTE(n), { type: 'sine', at, dur: 1.9, vol: 0.05, attack: 0.25, out }));
      if (s % 4 === 2) this.tone(NOTE(chords[bar][(s / 4 + bar) % 3 | 0] + 12), { type: 'sine', at, dur: 0.35, vol: 0.035, out });
    } else if (s % 4 === 2) chords[bar].forEach((n) => this.tone(NOTE(n), { type: 'square', at, dur: 0.11, vol: 0.022, out, filter: { f: 1800 } }));
    if (calm) return;
    // drums
    if (s % 4 === 0) this.tone(120, { at, to: 45, dur: 0.16, vol: 0.32, out });
    if (s === 4 || s === 12) this.noise({ at, f: 1800, q: 0.8, dur: 0.12, vol: 0.14, out });
    if (s % 2 === 1 || m === 'vote') this.noise({ at, type: 'highpass', f: 7000, dur: 0.03, vol: m === 'vote' ? 0.05 : 0.035, out });
    // a little melody in the last bar
    if (bar === 3 && m !== 'menu' && [0, 3, 6, 10].includes(s)) this.tone(NOTE([72, 74, 76, 79][[0, 3, 6, 10].indexOf(s)]), { type: 'triangle', at, dur: 0.18, vol: 0.05, out });
  }

  destroy() {
    this.stopMusic();
    document.removeEventListener('visibilitychange', this.onVis);
    try { this.ctx?.close(); } catch { /* gone */ }
    this.ctx = null;
  }
}
