// Game rules shared by all tables: balls and the trough, scoring with playfield multiplier
// and combos, missions, multiball with jackpots, ball save, extra balls, nudging and tilt,
// end-of-ball bonus and stuck-ball rescue. Each table adds its own rules (a subclass of
// TableRules) that reacts to its switches, targets, ramps and saucers.
// No DOM here: the game runs the same in the browser and in the tests.
import { World, TICK, BALL_R } from './engine.js';

export const MULTS = [1, 2, 3, 5, 10];
export const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "'");

// points for the plain playfield furniture; tables may change them
export const BASE = { bumper: 100, bumperLit: 250, sling: 10, rollover: 50, inlane: 100, outlane: 1000, target: 500, drop: 500, group: 5000, ramp: 1000, orbit: 1500, spinner: 100, saucer: 2500, mission: 10000, jackpot: 25000, skill: 20000 };

export class TableRules {
  constructor(g) { this.g = g; }
  get missions() { return []; }
  init() {}
  ballStart() {}
  onHit() {}
  onSwitch() {}
  onSpin() {}
  onRamp() {}
  onShot() {}
  onSaucer() { return null; }
  onFlipper() {}
  onMultiballEnd() {}
  tick() {}
  lamps() {}
}

export class Game {
  // T: built table definition, Rules: TableRules subclass, opts: { balls, save, mode }
  constructor(T, Rules, opts = {}) {
    this.T = T;
    this.world = new World(T);
    this.opts = { balls: 3, save: 10, ...opts };
    this.fx = []; // effects for audio and drawing: { type, ... }
    this.lamp = new Map(); // id -> 0 off, 1 on, 2 blink slow, 3 blink fast
    this.state = 'attract';
    this.rules = new Rules(this);
    this.missionDefs = this.rules.missions;
    this.input = { L: false, R: false, plunge: null };
    this.reset();
  }

  reset() {
    this.score = 0; this.ball = 0; this.ballsTotal = this.opts.balls; this.extraBalls = 0; this.extraLit = false;
    this.multIdx = 0; this.bonus = 0; this.bonusX = 1;
    this.combo = 0; this.comboT = 0; this.lastShot = null;
    this.mb = { active: false, count: 0, jackpots: 0, level: 1 };
    this.locked = 0;
    this.saveT = 0; this.saveUsed = false; this.saveGrace = 0;
    this.tiltMeter = 0; this.tilted = false; this.warnings = 0;
    this.queue = []; // balls waiting to be plunged automatically
    this.feed = []; // balls to eject from saucers: { s, t }
    this.time = 0; this.ballTime = 0;
    this.skill = null; this.skillT = 0;
    this.stats = { ramps: 0, jackpots: 0, multiballs: 0, maxCombo: 0, missions: 0, extraBalls: 0, skill: 0, balls: 0, tilts: 0, orbits: 0, spins: 0, nudges: 0, bumpers: 0 };
    this.missions = this.missionDefs.map((m) => ({ ...m, prog: 0, done: false, level: 1 }));
    this.missionRound = 1;
    this.endT = 0; this.overT = 0;
    this.cool = new Map();
    this.msgQ = [];
    for (const b of [...this.world.balls]) this.world.removeBall(b);
  }

  get mult() { return MULTS[this.multIdx]; }
  get ballsInPlay() { return this.world.balls.length + this.queue.length + this.feed.length; }

  // ---------- effects ----------
  sound(name, v = 1, x, y) { this.fx.push({ type: 'sound', name, v, x, y }); }
  popup(text, x, y, color) { this.fx.push({ type: 'popup', text, x, y, color }); }
  msg(text, sub = '', t = 1.6, big = false) { this.fx.push({ type: 'msg', text, sub, t, big }); }
  flash(color, k = 1) { this.fx.push({ type: 'flash', color, k }); }
  sparks(x, y, color, n = 10, sp = 1) { this.fx.push({ type: 'sparks', x, y, color, n, sp }); }

  // points: everything except the end-of-ball bonus counts with the playfield multiplier
  award(base, x, y, label, opts = {}) {
    if (this.tilted || this.state !== 'play') return 0;
    const pts = Math.round(base * (opts.noMult ? 1 : this.mult));
    this.score += pts;
    this.bonus += Math.round(base * (opts.bonusK ?? 0.1));
    if (label || pts >= 1000) this.popup((label ? label + ' ' : '') + fmt(pts), x, y, opts.color);
    return pts;
  }

  // ---------- game flow ----------
  start() {
    this.reset();
    this.state = 'play';
    this.rules.init();
    this.nextBall();
    this.sound('start');
  }

  nextBall() {
    this.ball++;
    this.stats.balls++;
    this.multIdx = 0; this.bonus = 0; this.bonusX = 1;
    this.tiltMeter = 0; this.tilted = false; this.warnings = 0;
    this.world.tiltDead = false;
    for (const f of this.world.flippers) f.enabled = true;
    this.saveUsed = false; this.saveT = 0; this.ballTime = 0;
    this.rules.ballStart();
    this.serve(false);
    this.msg(this.ball === 1 ? 'KUGEL 1' : `KUGEL ${this.ball}`, this.ballsTotal > 1 ? `von ${this.ballsTotal}` : 'Herausforderung', 1.4);
  }

  // puts a ball onto the plunger; auto: launch it after a moment
  serve(auto, strength) {
    if (this.laneBusy()) { this.queue.push({ t: 0.4, strength }); return; }
    const S = this.T.shooter;
    const b = this.world.addBall(S.x, S.y);
    b.auto = auto ? { t: 0.55, strength: strength ?? 0.86 + Math.random() * 0.1 } : null;
    b.lane = true;
    if (!auto) { this.awaitLaunch = true; this.skillArm(); }
    return b;
  }
  laneBusy() { return this.world.balls.some((b) => this.inLane(b)); }
  inLane(b) { return b.x > 494 - 2 && b.y > 290 && !b.held; }

  skillArm() {
    const ids = this.rules.skillTargets?.() || [];
    this.skill = ids.length ? ids[Math.floor(Math.random() * ids.length)] : null;
    this.skillT = 0;
  }

  // ---------- input from the player ----------
  setFlipper(side, on) {
    const was = this.input[side];
    this.input[side] = on;
    if (on && !was && this.state === 'play') {
      if (!this.tilted) { this.sound('flipper', 1); this.rules.onFlipper(side); }
      else this.sound('flipperDead', 1);
    } else if (!on && was && this.state === 'play' && !this.tilted) this.sound('flipperUp', 0.6);
  }
  setPlunge(v) { this.input.plunge = v; }

  // dx, dy: velocity change of the balls in mm/s (direction the balls are pushed)
  nudge(dx, dy) {
    if (this.state !== 'play' || this.tilted) return false;
    this.world.nudge(dx, dy);
    this.stats.nudges++;
    this.tiltMeter += 1;
    this.sound('nudge', 1);
    if (this.tiltMeter >= 3.6) this.tilt();
    else if (this.tiltMeter >= 2.2) { this.warnings++; this.msg('VORSICHT', 'Noch ein Stoss und der Automat sperrt', 1.4); this.sound('warn'); }
    return true;
  }

  tilt() {
    this.tilted = true;
    this.stats.tilts++;
    this.world.tiltDead = true;
    for (const f of this.world.flippers) f.enabled = false;
    this.saveT = 0;
    this.msg('TILT', 'Flipper gesperrt bis zur nächsten Kugel', 3, true);
    this.sound('tilt');
    this.flash('#ff2a2a', 0.8);
  }

  // ---------- simulation ----------
  tick() {
    const W = this.world, dt = TICK;
    const inp = { ...this.input };
    // flippers stay down while tilted or between games
    if (this.state !== 'play') { inp.L = false; inp.R = false; for (const f of W.flippers) if (f.def?.side) inp[f.id] = false; }
    // extra flippers follow their side's button
    for (const f of W.flippers) if (f.def?.side) inp[f.id] = inp[f.def.side];
    // plunger: the player's pull, or the auto launcher
    let plunge = this.state === 'play' ? inp.plunge : null;
    for (const b of W.balls) {
      if (!b.auto) continue;
      b.auto.t -= dt;
      if (b.auto.t > 0) plunge = Math.min(1, (0.55 - b.auto.t) / 0.4) * b.auto.strength;
      else if (b.auto.t < -0.05) b.auto = null;
      else plunge = null;
    }
    inp.plunge = plunge;
    W.tick(inp);
    this.time += dt;
    if (this.state === 'play') { this.ballTime += dt; this.timers(dt); }
    for (const e of W.events) this.handle(e);
    W.events.length = 0;
    if (this.state === 'play') this.rescue(dt);
    this.rules.tick(dt);
    if (this.state === 'bonus') this.bonusTick(dt);
    this.lamps();
  }

  timers(dt) {
    if (this.saveT > 0) { this.saveT -= dt; if (this.saveT <= 0) { this.saveT = 0; this.saveGrace = 1.2; } }
    if (this.saveGrace > 0) this.saveGrace -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    this.tiltMeter = Math.max(0, this.tiltMeter - dt * 0.55);
    if (this.skill && !this.awaitLaunch) { this.skillT += dt; if (this.skillT > 5) this.skill = null; }
    // auto plunger queue
    if (this.queue.length && !this.laneBusy()) {
      const q = this.queue[0];
      q.t -= dt;
      if (q.t <= 0) { this.queue.shift(); this.serve(true, q.strength); }
    }
    // saucer feeds (multiball balls coming out of a scoop)
    for (let i = this.feed.length - 1; i >= 0; i--) {
      const f = this.feed[i];
      f.t -= dt;
      if (f.t <= 0) {
        this.feed.splice(i, 1);
        const s = f.s, e = s.eject || {};
        const b = this.world.addBall(e.x ?? s.x, e.y ?? s.y);
        this.world.eject(b, e.x != null ? { x: e.x, y: e.y } : s, e.angle ?? -Math.PI / 2, e.speed ?? 900);
        this.sound('eject');
      }
    }
  }

  // a ball that does not move gets shaken free; if that does not help it is replaced
  rescue(dt) {
    const W = this.world;
    for (const b of [...W.balls]) {
      if (b.held || this.inLane(b)) continue;
      // cradled on a raised flipper: the player holds it on purpose
      let cradled = false;
      for (const f of W.flippers) if (f.on && Math.hypot(b.x - f.x, b.y - f.y) < f.len + 24) cradled = true;
      if (cradled) { b.still = 0; continue; }
      if (b.still > 2.5 && !b.shaken) { b.shaken = true; W.shake(b, 420); this.sound('nudge', 0.5); }
      else if (b.still > 2.5 && b.shaken && b.still > 4.5) { W.shake(b, 900); b.shaken = 2; }
      if (b.still > 7) {
        // ball search failed: take it out and put a new one onto the plunger, no penalty
        W.removeBall(b);
        this.msg('KUGEL BEFREIT', 'Neue Kugel im Abschuss', 1.6);
        this.serve(this.mb.active, 0.9);
      }
      if (b.still < 0.1) b.shaken = false;
    }
  }

  handle(e) {
    const b = e.ball;
    switch (e.type) {
      case 'hit': return this.onHit(e);
      case 'switch': return this.onSwitch(e);
      case 'spin':
        this.stats.spins++;
        this.sound('spinner', 1);
        this.award(this.rules.spinValue?.() ?? BASE.spinner, null, null, null, { bonusK: 0.2 });
        this.rules.onSpin(e.id);
        return;
      case 'rampEnter': this.sound('rampStart', Math.min(1, e.v / 2500)); return;
      case 'rampFail': this.sound('rampFail', 0.6); return;
      case 'ramp': {
        const r = e.el;
        r.flash = 1;
        this.stats.ramps++;
        this.sound('ramp');
        this.rules.onRamp(r.id, e);
        return;
      }
      case 'rampExit': this.sound('rampDrop', 0.7); return;
      case 'saucer': {
        e.el.flash = 1;
        this.sound('saucer');
        const res = this.rules.onSaucer(e.id, b) || {};
        if (res.hold != null) b.held.t = res.hold;
        b.held.hidden = !!(e.el.eject && e.el.eject.x != null);
        return;
      }
      case 'saucerReady': {
        const s = e.el;
        const act = this.rules.onSaucerReady?.(s.id, b) || 'eject';
        if (act === 'lock') {
          this.world.removeBall(b);
          this.locked++;
          this.serve(true, 0.9);
        } else this.ejectFrom(s, b);
        return;
      }
      case 'kickback': this.sound('kickback'); return;
      case 'kickbackFire':
        e.el.lit = false;
        this.sound('kickbackFire');
        this.award(5000, b.x, b.y - 30, 'KICKBACK');
        return;
      case 'drain': return this.drain(b, false);
      case 'lost': return this.drain(b, true);
    }
  }

  ejectFrom(s, b) {
    const e = s.eject || {};
    this.world.eject(b, e.x != null ? { x: e.x, y: e.y } : s, e.angle ?? -Math.PI / 2, e.speed ?? 900);
    this.sound('eject');
  }

  cooled(key, sec) {
    const t = this.world.t, last = this.cool.get(key);
    if (last != null && t - last < sec) return false;
    this.cool.set(key, t);
    return true;
  }

  onHit(e) {
    const el = e.el;
    switch (e.kind) {
      case 'bumper':
        if (!this.cooled(el.id + e.ball.id, 0.08)) return;
        el.flash = 1;
        this.stats.bumpers++;
        this.sound('bumper', 1, el.x, el.y);
        this.sparks(e.x, e.y, el.color || '#fff', 8, 1);
        if (this.rules.onBumper?.(el.id, e) !== false) this.award(BASE.bumper, el.x, el.y - 36);
        return;
      case 'sling':
        if (!e.kicked || !this.cooled(el.id, 0.1)) return;
        el.flash = 1;
        this.sound('sling');
        this.award(BASE.sling);
        this.rules.onHit(e);
        return;
      case 'target': case 'drop': {
        // only the front counts: the front faces along the segment's left normal
        const s = el.seg;
        if (e.nx * s.nx + e.ny * s.ny < 0.2) { this.sound('wood', Math.min(1, e.v / 1500)); return; }
        if (!this.cooled(el.id, 0.25)) return;
        el.flash = 1;
        if (e.kind === 'drop') { el.down = true; s.enabled = false; this.sound('drop'); }
        else this.sound('target', Math.min(1, e.v / 1200));
        this.rules.onTarget?.(el.id, el, e);
        return;
      }
      case 'flipper': this.sound('flipperHit', Math.min(1, e.v / 2500)); return;
      case 'plunger': return;
      case 'ball': this.sound('ballBall', Math.min(1, e.v / 1500)); return;
      default:
        if (e.kind === 'mover') { el.flash = 1; this.rules.onMover?.(el.id, el, e); }
        if (e.kind === 'gate') { this.sound('gate', 0.5); return; }
        if (e.v > 120) this.sound(e.snd || 'wood', Math.min(1, e.v / 2200));
        this.rules.onHit(e);
    }
  }

  onSwitch(e) {
    const id = e.id, b = e.ball;
    if (id === 'launch') { this.sound('launch', Math.min(1, b.speed / 2600)); return; }
    if (id === 'inPlay') {
      b.lane = false;
      if (this.awaitLaunch) {
        this.awaitLaunch = false;
        if (!this.saveUsed && this.opts.save > 0 && !this.mb.active) { this.saveT = this.opts.save; this.saveUsed = true; }
      }
      this.sound('gate', 0.5);
      return;
    }
    if (e.kind === 'spinner') { this.rules.onSwitch(id, e); return; }
    if (id === 'orbitL' || id === 'orbitR') {
      const up = e.my < 0;
      if (up) {
        b.orbit = { from: id, t: this.world.t };
        this.shot(id, e);
      } else if (b.orbit && b.orbit.from !== id && this.world.t - b.orbit.t < 3.5) {
        this.stats.orbits++;
        this.rules.onShot('loop', e);
        b.orbit = null;
      }
      return;
    }
    // rollovers
    if (e.kind === 'rollover') {
      this.sound('rollover', 1);
      const el = e.el;
      el.flash = 1;
      if (id === 'inL' || id === 'inR') this.award(BASE.inlane);
      else if (id === 'outL' || id === 'outR') { this.award(BASE.outlane); this.sound('outlane'); }
      else this.award(BASE.rollover);
      if (this.skill && this.skill === id && this.skillT < 5) {
        this.stats.skill++;
        this.award(BASE.skill, el.x, el.y - 30, 'SKILL SHOT', { color: '#ffe14d' });
        this.msg('SKILL SHOT', `${fmt(BASE.skill * this.mult)} Punkte`, 1.8, true);
        this.sound('skill');
        this.flash('#ffe14d', 0.5);
      }
      if (this.skill && el.group === 'lanes') this.skill = null;
      this.rules.onSwitch(id, e);
      return;
    }
    this.rules.onSwitch(id, e);
  }

  // a major shot (ramp, orbit, scoop): counts for the combo
  shot(name, e) {
    if (this.comboT > 0 && this.lastShot) this.combo++;
    else this.combo = 1;
    this.comboT = 4;
    this.lastShot = name;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.combo);
    if (this.combo >= 2) {
      this.fx.push({ type: 'combo', n: this.combo });
      this.sound('combo', Math.min(1, this.combo / 6));
    }
    if (name === 'orbitL' || name === 'orbitR') this.rules.onShot(name, e);
    return this.combo;
  }

  // ---------- multipliers, missions, multiball, extra ball ----------
  multUp() {
    if (this.multIdx >= MULTS.length - 1) { this.award(25000, null, null, 'MAX'); return; }
    this.multIdx++;
    this.msg(`${this.mult}× MULTIPLIKATOR`, 'Alle Punkte zählen mehr bis zum Kugelverlust', 1.8, true);
    this.sound('mult');
    this.flash('#ffffff', 0.3);
  }

  mission(id, n = 1) {
    const m = this.missions.find((x) => x.id === id);
    if (!m || m.done || this.tilted || this.state !== 'play') return;
    m.prog = Math.min(m.goal, m.prog + n);
    this.fx.push({ type: 'mission', id, prog: m.prog, goal: m.goal });
    if (m.prog >= m.goal) {
      m.done = true;
      this.stats.missions++;
      this.award(BASE.mission * this.missionRound, null, null, null);
      this.msg('MISSION ERFÜLLT', m.name, 2.2, true);
      this.sound('mission');
      this.flash(this.T.theme?.accent2 || '#fff', 0.5);
      this.multUp();
      this.rules.onMission?.(id);
      if (this.missions.every((x) => x.done)) {
        this.award(100000 * this.missionRound, null, null, 'ALLE MISSIONEN');
        this.msg('ALLE MISSIONEN', `Runde ${this.missionRound + 1} beginnt`, 2.6, true);
        this.missionRound++;
        for (const x of this.missions) { x.done = false; x.prog = 0; x.goal = Math.ceil(x.goal * (x.grow ?? 1.5)); }
        this.fx.push({ type: 'allMissions' });
      }
    }
  }
  get activeMission() { return this.missions.find((m) => !m.done) || null; }

  lightExtra() {
    if (this.extraLit) return;
    this.extraLit = true;
    this.msg('EXTRAKUGEL LEUCHTET', this.rules.extraHint || '', 1.8);
    this.sound('lit');
  }
  collectExtra(x, y) {
    if (!this.extraLit) return false;
    this.extraLit = false;
    this.extraBalls++;
    this.stats.extraBalls++;
    this.msg('EXTRAKUGEL', 'Du spielst diese Kugel nochmals', 2.4, true);
    this.sound('extraBall');
    this.flash('#ff9a3d', 0.6);
    this.popup('EXTRAKUGEL', x, y, '#ff9a3d');
    return true;
  }

  // n extra balls into play: from a saucer (feed) or through the plunger lane
  startMultiball(n, opts = {}) {
    if (this.state !== 'play' || this.tilted) return;
    this.mb.active = true; this.mb.count++; this.mb.jackpots = 0; this.mb.level = 1;
    this.stats.multiballs++;
    for (let i = 0; i < n; i++) {
      if (opts.saucer) this.feed.push({ s: opts.saucer, t: 0.6 + i * 0.7 });
      else this.queue.push({ t: 0.25 + i * 0.5, strength: 0.9 + Math.random() * 0.08 });
    }
    this.saveT = Math.max(this.saveT, opts.save ?? 15);
    this.msg(opts.name || 'MULTIBALL', 'Jackpots sind beleuchtet', 2.6, true);
    this.sound('multiball');
    this.flash(this.T.theme?.accent || '#fff', 0.8);
    this.fx.push({ type: 'music', mode: 'multiball' });
  }
  addABall() {
    if (!this.mb.active) return;
    this.queue.push({ t: 0.2, strength: 0.92 });
    this.msg('ADD-A-BALL', '', 1.4);
    this.sound('lit');
  }
  jackpot(base = BASE.jackpot, x, y, label = 'JACKPOT') {
    const pts = this.award(base * this.mb.level, x, y, null);
    this.mb.jackpots++;
    this.stats.jackpots++;
    this.msg(label, fmt(pts), 2.2, true);
    this.sound(label === 'JACKPOT' ? 'jackpot' : 'superJackpot');
    this.flash('#ffe14d', 0.9);
    this.fx.push({ type: 'jackpot', x, y });
    return pts;
  }
  endMultiball() {
    this.mb.active = false;
    this.rules.onMultiballEnd();
    this.msg('MULTIBALL VORBEI', `${this.mb.jackpots} Jackpots`, 1.6);
    this.fx.push({ type: 'music', mode: 'normal' });
  }

  // ---------- ball loss ----------
  drain(b, lost) {
    const W = this.world;
    W.removeBall(b);
    if (this.state !== 'play') return;
    if (lost) {
      // left the table through a gap: never the player's fault
      if (this.ballsInPlay === 0) { this.msg('KUGEL NEU EINGESETZT', '', 1.4); this.serve(this.mb.active, 0.9); }
      return;
    }
    this.sound('drain');
    // ball save: the ball comes back through the plunger lane
    if ((this.saveT > 0 || this.saveGrace > 0) && !this.tilted) {
      this.msg('KUGEL GERETTET', '', 1.6, true);
      this.sound('ballSave');
      this.serve(true, 0.88 + Math.random() * 0.08);
      return;
    }
    const left = this.ballsInPlay;
    if (this.mb.active && left <= 1) this.endMultiball();
    if (left > 0) return;
    this.endBall();
  }

  endBall() {
    this.state = 'bonus';
    this.input.L = false; this.input.R = false; this.input.plunge = null;
    const total = this.tilted ? 0 : this.bonus * this.bonusX;
    this.bonusInfo = { base: this.bonus, x: this.bonusX, total, shown: 0, t: 0, tilted: this.tilted };
    this.endT = 0;
    this.saveT = 0; this.combo = 0; this.comboT = 0;
    this.fx.push({ type: 'bonus', info: this.bonusInfo });
    this.fx.push({ type: 'music', mode: 'bonus' });
  }

  bonusTick(dt) {
    const B = this.bonusInfo;
    B.t += dt;
    const dur = 1.6;
    const k = Math.min(1, Math.max(0, (B.t - 0.4) / dur));
    const shown = Math.round(B.total * k);
    if (shown !== B.shown && Math.floor(B.t * 14) !== Math.floor((B.t - dt) * 14)) this.sound('bonusTick', 0.5);
    B.shown = shown;
    if (B.t > dur + 1.1) {
      this.score += B.total;
      this.state = 'play';
      if (this.extraBalls > 0) {
        this.extraBalls--;
        this.ball--;
        this.msg('NOCHMALS', 'Extrakugel', 1.6, true);
        this.sound('extraBall');
        this.nextBall();
      } else if (this.ball >= this.ballsTotal) this.gameOver();
      else this.nextBall();
    }
  }

  gameOver() {
    this.state = 'over';
    this.overT = 0;
    this.awaitLaunch = false;
    this.fx.push({ type: 'over' });
    this.fx.push({ type: 'music', mode: 'over' });
    this.sound('gameOver');
    this.msg('GAME OVER', fmt(this.score), 4, true);
  }

  // ---------- lamps ----------
  lamps() {
    const L = this.lamp;
    L.clear();
    if (this.state === 'attract' || this.state === 'over') return;
    for (let i = 1; i < MULTS.length; i++) L.set('mx' + MULTS[i], this.multIdx >= i ? 1 : this.multIdx === i - 1 ? 0 : 0);
    this.missions.forEach((m, i) => L.set('m' + (i + 1), m.done ? 1 : m === this.activeMission && m.prog > 0 ? 2 : 0));
    L.set('extra', this.extraLit ? 3 : 0);
    L.set('shoot', this.saveT > 0 ? (this.saveT < 3 ? 3 : 2) : this.extraBalls > 0 ? 1 : 0);
    if (this.T.kickbacks?.length) L.set('kickLit', this.T.kickbacks[0].lit ? 1 : 0);
    this.rules.lamps(L);
  }
}
