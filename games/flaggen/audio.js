// Flaggenquiz: short, quiet sounds synthesized with Web Audio (no sound files). The context is
// created on the first touch or click, as mobile browsers require.
export class Sound {
  constructor() { this.ctx = null; this.on = true; this.vol = 0.55; }

  resume() {
    if (!this.on) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.vol;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 3;
        this.master.connect(comp); comp.connect(this.ctx.destination);
      } catch { this.ctx = null; return; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  get ok() { return this.on && this.ctx && this.ctx.state === 'running'; }

  tone(f, dur, { type = 'sine', vol = 0.12, at = 0, to = 0 } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  // two soft rising notes
  right() { this.tone(784, 0.16, { type: 'triangle', vol: 0.09 }); this.tone(1175, 0.28, { type: 'sine', vol: 0.08, at: 0.075 }); }
  // a short, low, falling note
  wrong() { this.tone(233, 0.26, { type: 'triangle', vol: 0.11, to: 175 }); this.tone(117, 0.22, { type: 'sine', vol: 0.07, at: 0.02 }); }
  // the end of a round: a calm chord, brighter for a good result
  done(good) {
    const notes = good ? [523, 659, 784, 1047] : [440, 523, 659];
    notes.forEach((f, i) => this.tone(f, 0.5, { type: 'sine', vol: 0.06, at: i * 0.07 }));
  }
  tick() { this.tone(1320, 0.04, { type: 'triangle', vol: 0.03 }); }
  flip() { this.tone(660, 0.07, { type: 'triangle', vol: 0.04, to: 880 }); }

  close() { try { this.ctx?.close(); } catch { /* closed */ } this.ctx = null; }
}
