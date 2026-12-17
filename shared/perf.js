// Automatic graphics quality for the games: keeps the frame rate near 60 per second by lowering
// (and, carefully, raising) the quality one step at a time. It only changes how the game is drawn,
// never how it plays.
//
// Rules (docs/designsystem.md, "Automatische Grafik"):
//   - Only while playing: menus, pauses, loading and a hidden tab do not count. After the start, a
//     pause, a hidden tab or a change of quality it waits SETTLE_MS before it measures again, so
//     loading and shader compilation never count.
//   - It measures over WINDOW_MS and uses the median frame time, so single hitches (a garbage
//     collection, a notification) do not count. Below LOW_FPS for a whole window: one step down.
//   - After every change it waits COOLDOWN_MS. A step down that did not help (the frame rate stayed
//     the same: a fixed limit of the screen or of the browser, e.g. 30 or 50 Hz, battery saver) is
//     taken back and nothing more is lowered.
//   - One step up only after RAISE_WINDOWS calm windows in a row well above the target with spare
//     time per frame; if that step is too slow it is taken back and raising stops for this session.
//   - Only when the player chose "automatic": a quality chosen by hand is never touched.
export const AUTO = {
  SETTLE_MS: 10000,
  WINDOW_MS: 6000,
  COOLDOWN_MS: 15000,
  LOW_FPS: 55, // below this for a whole window: too slow (a 60 Hz screen draws 60)
  HIGH_FPS: 59, // at or above this with spare time: room for more
  RAISE_WINDOWS: 3,
  HELPED: 1.06, // a step down must bring at least 6 % more frames, otherwise the limit is elsewhere
};

export class AutoQuality {
  // levels: names from low to high; level: the current one; apply(name): changes the quality;
  // enabled(): true while the player wants automatic quality; canRaise: may it go up again
  constructor({ levels, level, apply, enabled = () => true, canRaise = true, target = 60, now = () => performance.now(), onChange } = {}) {
    this.levels = levels;
    this.i = Math.max(0, levels.indexOf(level));
    this.apply = apply;
    this.enabled = enabled;
    this.canRaise = canRaise;
    this.target = target;
    this.now = now;
    this.onChange = onChange;
    this.reset(AUTO.SETTLE_MS);
    this.calm = 0;
    this.trial = null; // { dir, from, fps } after a change: did it help?
    this.raiseLocked = false;
    this.lowerLocked = false;
    this.tooSlow = new Set(); // levels that were measured too slow: never raised into again
    this.log = []; // what it did (for the fps display and tests)
  }

  get level() { return this.levels[this.i]; }

  // wait before measuring again (start, pause, hidden tab, quality change)
  reset(wait = AUTO.SETTLE_MS) {
    this.waitUntil = this.now() + wait;
    this.dts = [];
    this.work = [];
    this.winStart = 0;
  }

  // the game's own frame limit (e.g. a setting "30 fps"): the target follows it
  setTarget(fps) { this.target = Math.max(20, Math.min(60, fps || 60)); }

  // the game says what level is set now (the player changed it in the settings)
  sync(level) { const i = this.levels.indexOf(level); if (i >= 0 && i !== this.i) { this.i = i; this.trial = null; this.reset(AUTO.COOLDOWN_MS); } }

  // once per drawn frame. dt: seconds since the last frame; playing: the game runs (not in a menu,
  // not paused, not loading); workMs: time the frame took to compute and draw (optional)
  frame(dt, { playing = true, workMs = null } = {}) {
    const now = this.now();
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (!this.enabled() || !playing || hidden || !(dt > 0)) {
      if (!this.paused) { this.paused = true; }
      return null;
    }
    if (this.paused) { this.paused = false; this.reset(AUTO.SETTLE_MS); }
    if (now < this.waitUntil) return null;
    if (!this.winStart) this.winStart = now;
    // a frame longer than half a second is not a frame rate, it is a stall (tab switch, alert)
    if (dt < 0.5) { this.dts.push(dt); if (workMs != null) this.work.push(workMs); }
    if (now - this.winStart < AUTO.WINDOW_MS || this.dts.length < 30) return null;
    const res = this.judge();
    this.dts = []; this.work = []; this.winStart = now;
    return res;
  }

  judge() {
    const s = [...this.dts].sort((a, b) => a - b);
    const med = s[s.length >> 1];
    const fps = 1 / med;
    const w = [...this.work].sort((a, b) => a - b);
    const work = w.length ? w[w.length >> 1] : null;
    const low = Math.min(AUTO.LOW_FPS, this.target - 4);
    // the last change: did it help? (a step down that changed nothing means a fixed frame limit)
    if (this.trial) {
      const t = this.trial;
      this.trial = null;
      if (t.dir < 0 && fps < t.fps * AUTO.HELPED && fps < low) {
        this.lowerLocked = true;
        return this.change(+1, fps, 'Limit erkannt: zurück');
      }
      if (t.dir > 0 && fps < low) {
        this.raiseLocked = true;
        this.tooSlow.add(this.level);
        return this.change(-1, fps, 'zu langsam: zurück');
      }
    }
    if (fps < low && !this.lowerLocked && this.i > 0) { this.calm = 0; this.tooSlow.add(this.level); return this.change(-1, fps, 'zu langsam'); }
    const spare = work == null || work < (1000 / this.target) * 0.5;
    if (fps >= Math.min(AUTO.HIGH_FPS, this.target - 1) && spare) this.calm++; else this.calm = 0;
    if (this.canRaise && !this.raiseLocked && this.calm >= AUTO.RAISE_WINDOWS && this.i < this.levels.length - 1 && !this.tooSlow.has(this.levels[this.i + 1])) {
      this.calm = 0;
      return this.change(+1, fps, 'Reserve');
    }
    return { fps, level: this.level, change: 0 };
  }

  change(dir, fps, why) {
    this.i = Math.max(0, Math.min(this.levels.length - 1, this.i + dir));
    const name = this.levels[this.i];
    this.trial = why.includes('zurück') ? null : { dir, fps };
    this.log.push({ at: Math.round(this.now()), fps: Math.round(fps), level: name, why });
    if (this.log.length > 20) this.log.shift();
    try { this.apply(name); } catch (e) { console.warn(e); }
    this.onChange?.(name, dir, why);
    this.reset(AUTO.COOLDOWN_MS);
    return { fps, level: name, change: dir, why };
  }
}
