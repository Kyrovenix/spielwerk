// One match on the screen: the simulation in fixed steps, the inputs of both sides, the pictures
// in between (interpolation), the looks of the figures, effects and sounds from the match events,
// statistics and the replay recording. Every mode uses it, the demo behind the menu too. Online
// matches give it a `driver` that runs the (predicted) match instead of stepping it here.
import { Match } from '../core/match.js';
import { FixedStepper } from '../core/loop.js';
import { createPhysics, copyPhysics } from '../core/physics.js';
import { BLOB_GROUND_Y, NET_X, TICK_RATE, GROUND_Y, BALL_R } from '../core/constants.js';
import { MatchStats } from '../core/stats.js';
import { Recorder } from '../core/replay.js';
import { BlobLook } from '../render/blob.js';
import { LOOKS } from '../render/scene.js';
import { COLORS, byId } from '../data/content.js';

const TAU = Math.PI * 2;
const blobView = () => ({ x: 0, y: BLOB_GROUND_Y, vx: 0, vy: 0, onGround: true });
// Corrections of a predicted online match fade out on the screen within a few frames (seconds per
// factor e). Larger corrections than SMOOTH_MAX pixels are shown at once.
const FADE_BLOB = 0.08, FADE_BALL = 0.06;
const SMOOTH_MAX = [150, 150, 220];

export class Session {
  // o: { rules, seed, training, hooks, sources: [src, src], cos: [{name, color, skin, kind}],
  //      ball, map, record, meta, me (side of the local player or -1), driver, sfx(name, opts),
  //      particles, onEvent(e, session), calm }
  constructor(o) {
    this.o = o;
    this.driver = o.driver || null;
    this.match = this.driver ? null : new Match(o.rules, { seed: o.seed, training: o.training, hooks: o.hooks });
    this.src = o.sources || [null, null];
    this.cos = o.cos;
    this.ballDesign = o.ball || 'classic';
    this.me = o.me ?? -1;
    this.looks = [new BlobLook(0), new BlobLook(1)];
    this.prev = createPhysics();
    copyPhysics(this.prev, this.m.p);
    this.view = { blobs: [blobView(), blobView()], ball: { x: 0, y: 0, rot: 0, live: true, visible: true } };
    this.stepper = new FixedStepper(() => this.step(), { maxSteps: 8 });
    this.paused = false;
    this.t = 0;
    this.age = 0;
    this.netWobble = 0;
    this.squash = null;
    this.dustT = 0;
    this.cam = { x: 400, y: 300, z: 1 };
    this.camGoal = null;
    this.intro = o.calm || o.noIntro ? 0 : 1.3;
    this.stats = new MatchStats();
    this.rec = o.record ? new Recorder(o.meta) : null;
    this.lastIn = [0, 0];
    this.sandCol = LOOKS[o.map]?.sand?.[1]?.[1] || '#e3c48a';
    this.calm = !!o.calm;
    this.ended = false;
    this.events = [];
    this.off = new Float64Array(6); // picture offsets after corrections: left figure, right figure, ball (x, y)
    this.interp(1);
  }

  get m() { return this.driver ? this.driver.m : this.match; }

  setSpeed(k) { this.stepper.speed = k; }
  pause(on) { this.paused = on; this.stepper.reset(); }

  // one simulation step
  step() {
    const m = this.m;
    copyPhysics(this.prev, m.p);
    let ev;
    if (this.driver) {
      ev = this.driver.step();
      const c = this.driver.takeCorrection?.();
      if (c) this.smooth(c);
    } else {
      const a = this.src[0] ? this.src[0].read(m, 0) & 7 : 0;
      const b = this.src[1] ? this.src[1].read(m, 1) & 7 : 0;
      this.lastIn[0] = a; this.lastIn[1] = b;
      if (this.rec) this.rec.input(m.s.tick + 1, a, b);
      if (this.instant && !this.instant.done) this.instant.keys.push(a, b);
      ev = m.step(a, b);
    }
    if (!ev) return;
    if (!this.driver || this.driver.confirmedStats !== false) this.stats.feed(ev, m);
    if (this.rec) this.rec.events(ev, m);
    this.handle(ev);
  }

  // The predicted match was corrected (d: old minus new position of both figures and the ball).
  // The picture stays where it was and the difference fades out (see frame), so nothing jumps.
  smooth(c) {
    const o = this.off;
    if (c.jump) { o.fill(0); return; }
    const d = c.d, P = this.prev, objs = [P.blobs[0], P.blobs[1], P.ball];
    for (let k = 0; k < 3; k++) {
      const dx = d[2 * k], dy = d[2 * k + 1];
      if (!dx && !dy) continue;
      const ox = o[2 * k] + dx, oy = o[2 * k + 1] + dy;
      if (Math.abs(ox) > SMOOTH_MAX[k] || Math.abs(oy) > SMOOTH_MAX[k]) { o[2 * k] = 0; o[2 * k + 1] = 0; continue; }
      objs[k].x -= dx; objs[k].y -= dy;
      o[2 * k] = ox; o[2 * k + 1] = oy;
    }
  }

  // effects, sounds and moods of the events of one step
  handle(ev) {
    const m = this.m, sfx = this.o.sfx || (() => {}), fx = this.o.particles, L = this.looks;
    const pan = (x) => Math.max(-1, Math.min(1, (x - NET_X) / 520));
    for (const e of ev) {
      switch (e.t) {
        case 'jump':
          L[e.side].kick('jump');
          sfx('jump', { pan: pan(e.x) });
          fx?.sandBurst(e.x, 500, 0.25, this.sandCol);
          break;
        case 'land':
          L[e.side].kick('land', e.v);
          sfx('land', { pan: pan(e.x), vol: Math.min(1, e.v / 14) });
          fx?.sandBurst(e.x, 500, Math.min(1, e.v / 16), this.sandCol);
          break;
        case 'hit': {
          if (!e.counted) break;
          if (this.instant && !this.instant.done) { this.instant.hits++; this.instant.smash = e.air && e.ny > 0.15 && (e.side === 0 ? e.nx > 0.2 : e.nx < -0.2); }
          L[e.side].kick('hit', e.power);
          const toward = e.side === 0 ? e.nx > 0.2 : e.nx < -0.2;
          const smash = e.air && e.ny > 0.15 && toward;
          sfx(smash ? 'smash' : 'hit', { pan: pan(e.x), vol: 0.55 + e.power * 0.45, n: e.n, part: e.part });
          this.squash = { nx: e.nx, ny: e.ny, k: smash ? 0.2 : 0.12 };
          fx?.spark(e.x - e.nx * 31, e.y - e.ny * 31, e.nx, e.ny, smash ? 1 : 0.45, smash ? '#fff2b8' : '#ffffff');
          break;
        }
        case 'ground':
          if (e.counted || Math.abs(e.v) > 4) {
            sfx('sand', { pan: pan(e.x), vol: Math.min(1, Math.abs(e.v) / 12), dead: !m.p.valid });
            fx?.sandBurst(e.x, 500, Math.min(1, Math.abs(e.v) / 13), this.sandCol);
            this.squash = { nx: 0, ny: -1, k: Math.min(0.2, Math.abs(e.v) / 60) };
          }
          break;
        case 'wall': if (e.counted) sfx('wall', { pan: e.side ? 1 : -1, vol: Math.min(1, Math.abs(e.v) / 12) }); break;
        case 'net':
          if (e.counted) { sfx('net', { pan: 0, vol: Math.min(1, e.v / 12) }); this.netWobble = Math.min(1.4, e.v / 8); }
          break;
        case 'netTop':
          if (e.counted) { sfx('netTop', { pan: 0, vol: Math.min(1, e.v / 12) }); fx?.ring(e.x, e.y, 10, '#ffffff', 0.35); this.netWobble = 0.6; }
          break;
        case 'count':
          sfx('count', { n: e.n });
          if (m.s.setNo === 0 && m.s.tick < 10 && !this.greeted) { this.greeted = true; L[0].setMood('hello', 2.2); L[1].setMood('hello', 2.2); }
          break;
        case 'serve':
          if (this.o.onInstant && !this.driver) this.instant = { st: m.getState(), keys: [], hits: 1, smash: false, done: false };
          break;
        case 'serveReady':
          if (e.first) sfx('whistle', {});
          L[e.side].setMood('focus', 1.2);
          break;
        case 'point': {
          const w = e.winner, good = this.me < 0 ? null : w === this.me;
          const inst = this.instant;
          if (inst && !inst.done) {
            inst.done = true;
            const sec = (m.s.tick - e.start) / TICK_RATE;
            if (!e.matchWon && (inst.hits >= 10 || (inst.smash && e.reason === 'ground') || sec > 9)) this.o.onInstant?.(inst, e);
          }
          sfx(e.matchWon ? 'none' : e.sideout ? 'sideout' : 'point', { good, pan: w ? 0.4 : -0.4 });
          if (!e.matchWon) { L[w].setMood('happy', 1.6); L[1 - w].setMood('sad', 1.4); }
          if (e.scored && !this.calm) fx?.confetti(w ? 600 : 200, 470, this.confettiCols(w), e.setWon ? 40 : 12);
          break;
        }
        case 'setEnd':
          sfx('setWin', { good: this.me < 0 ? null : e.winner === this.me });
          break;
        case 'setStart':
          L[0].setMood('neutral', 0); L[1].setMood('neutral', 0);
          break;
        case 'matchEnd': {
          const w = e.winner;
          this.ended = true;
          L[w].setMood('win', 99); L[1 - w].setMood('lose', 99);
          sfx(this.me < 0 || w === this.me ? 'matchWin' : 'matchLose', {});
          if (!this.calm) { fx?.confetti(w ? 600 : 200, 430, this.confettiCols(w), 70); this.camGoal = { x: w ? 560 : 240, y: 360, z: 1.16 }; }
          break;
        }
        default: break;
      }
      this.o.onEvent?.(e, this);
    }
  }

  confettiCols(side) {
    const c = byId(COLORS, this.cos[side].color);
    return [c.base, c.light, '#ffffff', '#ffd23a'];
  }

  // Advance by `dt` seconds of real time and prepare the picture.
  frame(dt) {
    dt = Math.min(0.1, Math.max(0, dt));
    const o = this.off, kb = Math.exp(-dt / FADE_BLOB), kc = Math.exp(-dt / FADE_BALL);
    for (let i = 0; i < 6; i++) { o[i] *= i < 4 ? kb : kc; if (Math.abs(o[i]) < 0.05) o[i] = 0; }
    if (!this.paused) {
      // an online player runs its clock a little faster or slower to stay on time with the authority
      if (this.driver?.speed) this.stepper.speed = this.driver.speed();
      this.stepper.advance(dt);
      this.t += dt;
    }
    this.age += dt;
    this.interp(this.paused ? 1 : this.stepper.alpha);
    const vdt = this.paused ? 0 : dt * Math.min(1, this.stepper.speed * 1.2);
    const v = this.view;
    for (let i = 0; i < 2; i++) this.looks[i].update(vdt, v.blobs[i], v.ball, this.calm);
    // a little sand when running
    this.dustT += vdt;
    if (this.dustT > 0.05) {
      this.dustT = 0;
      for (const b of v.blobs) if (b.onGround && b.vx) this.o.particles?.runDust(b.x, 500, Math.sign(b.vx), this.sandCol);
    }
    this.o.particles?.update(vdt);
    this.netWobble *= Math.exp(-vdt * 5);
    if (this.squash) { this.squash.k *= Math.exp(-vdt * 22); if (this.squash.k < 0.004) this.squash = null; }
    this.camera(dt);
  }

  camera(dt) {
    const c = this.cam;
    if (this.calm) { c.x = 400; c.y = 300; c.z = 1; return; }
    let g = { x: 400, y: 300, z: 1 };
    if (this.intro > 0) {
      this.intro = Math.max(0, this.intro - dt);
      const k = this.intro / 1.3, e = k * k * (3 - 2 * k);
      g = { x: 400, y: 300 + 40 * e, z: 1 + 0.14 * e };
      Object.assign(c, g);
      return;
    }
    if (this.camGoal) g = this.camGoal;
    const k = Math.min(1, dt * 2.2);
    c.x += (g.x - c.x) * k; c.y += (g.y - c.y) * k; c.z += (g.z - c.z) * k;
  }

  // positions between the last two steps (plus the fading offsets of corrections)
  interp(a) {
    const P0 = this.prev, P1 = this.m.p, v = this.view, off = this.off;
    for (let i = 0; i < 2; i++) {
      const b0 = P0.blobs[i], b1 = P1.blobs[i], o = v.blobs[i];
      const snap = Math.abs(b1.x - b0.x) > 60 || Math.abs(b1.y - b0.y) > 60;
      if (snap) { off[2 * i] = 0; off[2 * i + 1] = 0; }
      o.x = (snap ? b1.x : b0.x + (b1.x - b0.x) * a) + off[2 * i];
      o.y = Math.min(BLOB_GROUND_Y, (snap ? b1.y : b0.y + (b1.y - b0.y) * a) + off[2 * i + 1]);
      o.vx = b1.vx; o.vy = b1.vy; o.onGround = b1.y >= BLOB_GROUND_Y;
    }
    const q0 = P0.ball, q1 = P1.ball, b = v.ball;
    const snap = Math.abs(q1.x - q0.x) > 120 || Math.abs(q1.y - q0.y) > 120;
    if (snap) { off[4] = 0; off[5] = 0; }
    b.x = (snap ? q1.x : q0.x + (q1.x - q0.x) * a) + off[4];
    b.y = Math.min(GROUND_Y - BALL_R, (snap ? q1.y : q0.y + (q1.y - q0.y) * a) + off[5]);
    let dr = q1.rot - q0.rot;
    if (dr > Math.PI) dr -= TAU; else if (dr < -Math.PI) dr += TAU;
    b.rot = snap ? q1.rot : q0.rot + dr * a;
    b.live = P1.valid;
    b.visible = q1.y > -1500;
  }

  // what the renderer needs for one picture
  picture(extra = {}) {
    const s = this.m.s;
    const showNames = this.o.names !== false && (s.phase === 'count' || (s.phase === 'serve' && s.tick < TICK_RATE * 6));
    return {
      t: this.age,
      cam: this.cam,
      blobs: this.view.blobs,
      ball: this.view.ball,
      looks: this.looks,
      cos: this.cos,
      ballDesign: this.ballDesign,
      squash: this.calm ? null : this.squash,
      netWobble: this.calm ? 0 : this.netWobble,
      markers: showNames ? this.cos.map((c) => c.tag || c.name) : null,
      ...extra,
    };
  }
}

// An input source driven by the AI.
export const aiSource = (ai) => ({ kind: 'ai', ai, read: (m) => ai.input(m) });
