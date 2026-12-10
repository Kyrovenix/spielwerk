import * as THREE from 'three';
import { DT, lerp } from './common.js';
import { Car } from './physics.js';

export const GHOST_EVERY = 4; // one ghost frame every 4 physics ticks (30 Hz)
export const PROG_STEP = 10; // live delta resolution: one timing point every 10 m of track

// Follows a point along the track centerline: nearest sample in a window around the last one.
export class Progress {
  constructor(track) { this.S = track.samples; this.i = 0; }
  reset(i = 0) { this.i = i; }
  update(x, y, z) {
    const S = this.S, n = S.length;
    let best = Infinity, bi = this.i;
    const a = Math.max(0, this.i - 6), b = Math.min(n, this.i + 40);
    for (let j = a; j < b; j++) {
      const q = S[j].p, dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; bi = j; }
    }
    if (best > 900) { // lost (respawn, big jump): full search
      for (let j = 0; j < n; j++) {
        const q = S[j].p, dx = q[0] - x, dy = q[1] - y, dz = q[2] - z, d = dx * dx + dy * dy + dz * dz;
        if (d < best) { best = d; bi = j; }
      }
    }
    this.i = bi;
    return S[bi].s;
  }
}

// Time (ms) at which a recorded run first passed each PROG_STEP mark, from its ghost frames.
export function progressCurve(track, frames) {
  const pr = new Progress(track), out = [];
  const n = frames.length / 7;
  for (let k = 0; k < n; k++) {
    const s = pr.update(frames[k * 7], frames[k * 7 + 1], frames[k * 7 + 2]);
    const b = Math.floor(s / PROG_STEP);
    const ms = Math.round(k * GHOST_EVERY * DT * 1000);
    while (out.length <= b) out.push(ms);
  }
  return out;
}
const BRAKE = { throttle: 0, brake: 1, steer: 0 };
const _q = new THREE.Quaternion();

export class GhostRecorder {
  constructor() {
    this.buf = new Float32Array(7 * 4096);
    this.n = 0;
  }
  clear() { this.n = 0; }
  record(car) {
    if ((this.n + 1) * 7 > this.buf.length) {
      const nb = new Float32Array(this.buf.length * 2);
      nb.set(this.buf);
      this.buf = nb;
    }
    car.quat(_q);
    this.buf.set([car.p.x, car.p.y, car.p.z, _q.x, _q.y, _q.z, _q.w], this.n * 7);
    this.n++;
  }
  truncate(n) { this.n = Math.min(this.n, n); }
  frames() { return this.buf.slice(0, this.n * 7); }
}

export class GhostPlayer {
  constructor(frames) {
    this.f = frames;
    this.n = frames.length / 7;
    this.qa = new THREE.Quaternion();
    this.qb = new THREE.Quaternion();
  }
  // Writes the pose at a (fractional) physics tick; false once the ghost has finished.
  pose(tick, outP, outQ) {
    if (this.n < 2) return false;
    const x = tick / GHOST_EVERY;
    const i = Math.floor(x);
    const done = i >= this.n - 1;
    const a = done ? this.n - 1 : i, b = done ? this.n - 1 : i + 1, t = done ? 0 : x - i;
    const F = this.f, oa = a * 7, ob = b * 7;
    outP.set(lerp(F[oa], F[ob], t), lerp(F[oa + 1], F[ob + 1], t), lerp(F[oa + 2], F[ob + 2], t));
    this.qa.set(F[oa + 3], F[oa + 4], F[oa + 5], F[oa + 6]);
    this.qb.set(F[ob + 3], F[ob + 4], F[ob + 5], F[ob + 6]);
    outQ.slerpQuaternions(this.qa, this.qb, t);
    return !done || x - (this.n - 1) < 30;
  }
}

export function encodeGhost(frames) {
  const n = frames.length / 7;
  const buf = new ArrayBuffer(n * 20);
  const dv = new DataView(buf);
  for (let i = 0; i < n; i++) {
    const o = i * 7, b = i * 20;
    dv.setFloat32(b, frames[o], true);
    dv.setFloat32(b + 4, frames[o + 1], true);
    dv.setFloat32(b + 8, frames[o + 2], true);
    for (let k = 0; k < 4; k++) dv.setInt16(b + 12 + k * 2, Math.round(Math.max(-1, Math.min(1, frames[o + 3 + k])) * 32767), true);
  }
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function decodeGhost(b64) {
  try {
    const s = atob(b64);
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
    const dv = new DataView(bytes.buffer);
    const n = Math.floor(bytes.length / 20);
    const out = new Float32Array(n * 7);
    for (let i = 0; i < n; i++) {
      const o = i * 7, b = i * 20;
      out[o] = dv.getFloat32(b, true);
      out[o + 1] = dv.getFloat32(b + 4, true);
      out[o + 2] = dv.getFloat32(b + 8, true);
      for (let k = 0; k < 4; k++) out[o + 3 + k] = dv.getInt16(b + 12 + k * 2, true) / 32767;
    }
    return out;
  } catch {
    return null;
  }
}

// One attempt on one track: timing, checkpoints, ghost recording. Respawning puts the car
// back on the last checkpoint at a standstill while the clock keeps running.
export class Race {
  constructor(track) {
    this.track = track;
    this.car = new Car(track);
    this.events = [];
    this.ghost = new GhostRecorder();
    this.prog = new Progress(track);
    this.reset();
  }

  reset() {
    this.car.reset(this.track.startPose);
    this.tick = 0;
    this.started = false;
    this.finished = false;
    this.finishMs = null;
    this.cpHit = [];
    this.cpTimes = [];
    this.lastCp = null;
    this.ghost.clear();
    this.ghost.record(this.car);
    this.teleported = true;
    this.prog.reset(0);
    this.progT = [];
    this.progB = -1;
  }

  get timeMs() { return this.finished ? this.finishMs : this.tick * DT * 1000; }

  step(inp) {
    if (this.finished) inp = BRAKE;
    else if (!this.started) {
      if (!(inp.throttle > 0.05) && !(inp.brake > 0.05)) return;
      this.started = true;
    }
    const car = this.car;
    car.step(inp, (this.tick + 1) * DT, this.track.obstacles, this.events);
    this.tick++;
    if (this.finished) return;
    this.checkGates();
    if (this.finished) return;
    if (this.tick % GHOST_EVERY === 0) this.ghost.record(car);
    if (this.tick % 2 === 0) {
      const b = Math.floor(this.prog.update(car.p.x, car.p.y, car.p.z) / PROG_STEP);
      if (b > this.progB && b - this.progB < 8) {
        const ms = this.tick * DT * 1000;
        while (this.progT.length <= b) this.progT.push(ms);
        this.progB = b;
      } else if (b > this.progB) this.progB = b; // skipped ahead (should not happen): no timing
    }
    if (car.p.y < this.track.killY || (car.airTime > 5 && car.v.y < -20)) {
      this.events.push({ type: 'fall' });
      this.respawn();
    }
  }

  checkGates() {
    const gates = this.track.gates, a = this.car.prevP, b = this.car.p;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const sa = (a.x - g.p[0]) * g.F[0] + (a.y - g.p[1]) * g.F[1] + (a.z - g.p[2]) * g.F[2];
      const sb = (b.x - g.p[0]) * g.F[0] + (b.y - g.p[1]) * g.F[1] + (b.z - g.p[2]) * g.F[2];
      if (!(sa < 0 && sb >= 0)) continue;
      const fr = sa / (sa - sb);
      const x = lerp(a.x, b.x, fr) - g.p[0], y = lerp(a.y, b.y, fr) - g.p[1], z = lerp(a.z, b.z, fr) - g.p[2];
      const lat = x * g.R[0] + y * g.R[1] + z * g.R[2];
      const up = x * g.U[0] + y * g.U[1] + z * g.U[2];
      if (Math.abs(lat) > g.w / 2 + 1.5 || up < -3 || up > 12) continue;
      const ms = (this.tick - 1 + fr) * DT * 1000;
      if (g.type === 'cp') {
        if (this.cpHit.includes(i)) continue;
        this.cpHit.push(i);
        this.cpTimes.push(ms);
        this.lastCp = i;
        this.events.push({ type: 'cp', gate: i, ms, n: this.cpHit.length });
      } else if (g.type === 'finish') {
        if (this.cpHit.length >= this.track.cpCount) {
          this.finished = true;
          this.finishMs = Math.round(ms);
          this.ghost.record(this.car);
          this.events.push({ type: 'finish', ms: this.finishMs });
          return;
        }
        this.events.push({ type: 'missed', left: this.track.cpCount - this.cpHit.length });
      }
    }
  }

  // Back to the last checkpoint, standing still, facing along the track. The clock keeps
  // running and passed checkpoints stay passed. Without a checkpoint this is a full restart.
  respawn() {
    if (this.finished) return;
    if (this.lastCp == null) { this.reset(); return; }
    const g = this.track.gates[this.lastCp];
    this.car.reset({ p: [g.p[0] + g.U[0] * 0.6, g.p[1] + g.U[1] * 0.6, g.p[2] + g.U[2] * 0.6], F: g.F, U: g.U });
    this.teleported = true;
    this.prog.reset(g.idx);
  }
}
