'use strict';
// =====================================================================
//  Klänge – alles live per WebAudio erzeugt (keine Dateien)
// =====================================================================
const Sfx = {
  ctx: null, master: null, sfxGain: null, musicGain: null, noiseBuf: null,
  volume: 0.7, musicVol: 0.35, radioOn: false, _radio: null, _hum: null,

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 1; this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = this.musicVol; this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate * 2; const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
      return true;
    } catch (e) { return false; }
  },
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; },
  setMusic(v) { this.musicVol = v; if (this.musicGain) this.musicGain.gain.value = v; },
  t() { return this.ctx.currentTime; },
  env(g, t0, a, peak, dcy, sus) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t0 + a + dcy);
  },
  tone(freq, dur, o) {
    o = o || {};
    const c = this.ctx, t0 = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const g = c.createGain();
    this.env(g, t0, o.a || 0.005, (o.vol || 0.3), dur);
    osc.connect(g); g.connect(o.dest || this.sfxGain);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  noise(dur, o) {
    o = o || {};
    const c = this.ctx, t0 = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.filter || 'bandpass'; f.frequency.setValueAtTime(o.freq || 1000, t0); f.Q.value = o.q || 1;
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const g = c.createGain(); this.env(g, t0, o.a || 0.003, o.vol || 0.3, dur);
    src.connect(f); f.connect(g); g.connect(o.dest || this.sfxGain);
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  },
  play(name, o) {
    if (!this.ensure()) return;
    o = o || {};
    const v = o.vol == null ? 1 : o.vol;
    switch (name) {
      case 'step': this.noise(0.09, { freq: 380 + Math.random() * 160, q: 0.8, vol: 0.06 * v, filter: 'lowpass' }); break;
      case 'pickup': this.noise(0.22, { freq: 500, to: 1800, q: 1.2, vol: 0.12 }); break;
      case 'thud': this.tone(110, 0.18, { to: 45, vol: 0.35 }); this.noise(0.08, { freq: 300, filter: 'lowpass', vol: 0.2 }); break;
      case 'click': this.noise(0.025, { freq: 4200, q: 3, vol: 0.18 }); break;
      case 'ui': this.tone(1400, 0.04, { vol: 0.05, type: 'triangle' }); break;
      case 'latch': this.noise(0.02, { freq: 3000, q: 4, vol: 0.25 }); this.noise(0.03, { freq: 1800, q: 3, vol: 0.2, delay: 0.05 }); break;
      case 'screw': for (let i = 0; i < (o.n || 6); i++) this.noise(0.018, { freq: 5200 + Math.random() * 800, q: 6, vol: 0.14, delay: i * (o.gap || 0.06) }); break;
      case 'drill': this.tone(180, 0.32, { to: 240, type: 'sawtooth', vol: 0.06 }); this.noise(0.3, { freq: 2500, q: 2, vol: 0.06 }); break;
      case 'part': this.noise(0.12, { freq: 900, q: 1.5, vol: 0.18 }); this.tone(240, 0.08, { vol: 0.08, type: 'triangle', delay: 0.06 }); break;
      case 'insert': this.noise(0.05, { freq: 1500, q: 2, vol: 0.2 }); this.noise(0.03, { freq: 3500, q: 5, vol: 0.25, delay: 0.07 }); break;
      case 'cable': this.noise(0.03, { freq: 2600, q: 4, vol: 0.22 }); this.tone(300, 0.05, { vol: 0.08, delay: 0.02 }); break;
      case 'spray': this.noise(o.dur || 0.6, { freq: 6000, q: 0.6, vol: 0.12, filter: 'highpass' }); break;
      case 'paste': this.noise(0.25, { freq: 400, to: 200, q: 2, vol: 0.12 }); break;
      case 'wipe': this.noise(0.35, { freq: 1500, to: 900, q: 1, vol: 0.08 }); break;
      case 'press': this.noise(0.02, { freq: 2000, q: 4, vol: 0.2 }); break;
      case 'switch': this.noise(0.02, { freq: 2200, q: 3, vol: 0.25 }); this.tone(160, 0.04, { vol: 0.1 }); break;
      case 'beepShort': this.tone(1000, 0.16, { type: 'square', vol: 0.06, a: 0.002 }); break;
      case 'boot': this.tone(523, 0.5, { vol: 0.08, type: 'triangle' }); this.tone(784, 0.6, { vol: 0.07, type: 'triangle', delay: 0.14 }); this.tone(1047, 0.8, { vol: 0.06, type: 'sine', delay: 0.28 }); break;
      case 'error': this.tone(440, 0.25, { vol: 0.1, type: 'triangle' }); this.tone(330, 0.4, { vol: 0.1, type: 'triangle', delay: 0.12 }); break;
      case 'notify': this.tone(880, 0.12, { vol: 0.07 }); this.tone(1320, 0.18, { vol: 0.06, delay: 0.1 }); break;
      case 'cash': [1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.5, { vol: 0.06, delay: 0.05 + i * 0.03 })); this.noise(0.08, { freq: 3000, q: 1, vol: 0.12 }); break;
      case 'doorbell': this.tone(660, 0.6, { vol: 0.1 }); this.tone(523, 0.9, { vol: 0.1, delay: 0.45 }); break;
      case 'success': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, { vol: 0.06, type: 'triangle', delay: i * 0.08 })); break;
      case 'fail': this.tone(300, 0.3, { vol: 0.1, type: 'sawtooth', to: 150 }); break;
      case 'tape': this.noise(0.5, { freq: 1200, to: 2500, q: 1, vol: 0.1 }); break;
      case 'popup': this.tone(1200, 0.08, { vol: 0.05 }); this.tone(900, 0.1, { vol: 0.05, delay: 0.06 }); break;
    }
  },
  // Piepcodes: Muster wie 'L S S' (lang/kurz)
  beeps(pattern) {
    if (!this.ensure() || !pattern) return;
    let t = 0;
    for (const p of pattern.split(' ')) {
      const long = p === 'L';
      this.tone(1000, long ? 0.6 : 0.18, { type: 'square', vol: 0.05, a: 0.002, delay: t });
      t += (long ? 0.6 : 0.18) + 0.2;
    }
    return t;
  },
  // Dauerbrummen eines laufenden PCs
  hum(on, level) {
    if (!this.ensure()) return;
    if (on && !this._hum) {
      const c = this.ctx;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.sfxGain); src.start();
      this._hum = { src, f, g };
    }
    if (this._hum) {
      const lv = on ? (level || 0.5) : 0;
      this._hum.g.gain.setTargetAtTime(lv * 0.05, this.ctx.currentTime, 0.3);
      this._hum.f.frequency.setTargetAtTime(500 + lv * 900, this.ctx.currentTime, 0.3);
      if (!on) { const h = this._hum; this._hum = null; setTimeout(() => { try { h.src.stop(); } catch (e) {} }, 1200); }
    }
  },
  // Kleines Radio mit erzeugter Lo-Fi-Musik
  toggleRadio() {
    if (!this.ensure()) return;
    this.radioOn = !this.radioOn;
    if (this.radioOn) this.startRadio(); else this.stopRadio();
    UI.toast(this.radioOn ? 'Radio „Schraubfunk 88,4“ läuft.' : 'Radio aus.', 'info');
  },
  startRadio() {
    const c = this.ctx;
    const out = c.createGain(); out.gain.value = 0.9; out.connect(this.musicGain);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(out);
    const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];
    const bpm = 78, beat = 60 / bpm;
    const st = { out, lp, step: 0, next: c.currentTime + 0.1, timer: null };
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    const sched = () => {
      while (st.next < c.currentTime + 0.6) {
        const bar = Math.floor(st.step / 8), s8 = st.step % 8;
        const ch = chords[bar % chords.length];
        const t = st.next;
        if (s8 === 0) ch.forEach((m, i) => {
          const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 4);
          o.connect(g); g.connect(lp); o.start(t); o.stop(t + beat * 4 + 0.1);
        });
        if (s8 === 0 || s8 === 4) {
          const o = c.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
          const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
          o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
        }
        if (s8 === 2 || s8 === 6) {
          const src = c.createBufferSource(); src.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800;
          const g = c.createGain(); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
          src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + 0.2);
        }
        {
          const src = c.createBufferSource(); src.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
          const g = c.createGain(); g.gain.setValueAtTime(s8 % 2 ? 0.012 : 0.02, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
          src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + 0.06);
        }
        if (s8 % 2 === 0 && Math.random() < 0.55) {
          const m = ch[Math.floor(Math.random() * 4)] + 12 + (Math.random() < 0.3 ? 12 : 0);
          const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m);
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 0.9);
          o.connect(g); g.connect(lp); o.start(t); o.stop(t + beat);
        }
        st.step++; st.next += beat / 2;
      }
    };
    st.timer = setInterval(sched, 120); sched();
    this._radio = st;
  },
  stopRadio() {
    const st = this._radio; if (!st) return;
    clearInterval(st.timer);
    st.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    setTimeout(() => { try { st.out.disconnect(); } catch (e) {} }, 1500);
    this._radio = null;
  },
};
window.addEventListener('pointerdown', () => Sfx.ensure(), { once: false });
window.addEventListener('keydown', () => Sfx.ensure(), { once: false });
