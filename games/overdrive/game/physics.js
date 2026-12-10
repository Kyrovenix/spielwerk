// Arcade car physics on a track: heading and direction of travel are separate angles, so cars
// drift; height follows the road until the road falls away faster than gravity (ramps, crests).
// Fixed time step. No three.js; the renderer reads the state.
import { clamp, lerp, damp, wrapAngle, approach, TAU, sign } from '../util.js';

export const DT = 1 / 120;
export const G = 23;
const CAR_HW = 1.0; // half width for wall contact
const NITRO = {
  1: { boost: 0.55, top: 0.62, use: 0.3, col: 'blue' },
  2: { boost: 0.95, top: 1.0, use: 0.28, col: 'orange' },
  3: { boost: 1.45, top: 1.3, use: 0.42, col: 'violet' },
  4: { boost: 1.15, top: 0.9, use: 0.55, col: 'orange' }, // short burst from a double tap
};
export const NITRO_INFO = NITRO;

export class Car {
  constructor(track, stats, opts = {}) {
    this.track = track;
    this.stats = stats; // { vmax, vnit, accel, steer, grip, mass }
    this.id = opts.id ?? 0;
    this.isPlayer = !!opts.player;
    this.x = 0; this.y = 0; this.z = 0;
    this.yaw = 0; this.va = 0; this.speed = 0; this.vy = 0; this.yawRate = 0;
    this.px = 0; this.pz = 0; // push velocity from impacts
    this.ground = true; this.air = 0; this.airMax = 0; this.surfY = 0;
    this.s = 0; this.d = 0; this.i = -1; this.prevS = 0;
    this.nx = 0; this.ny = 1; this.nz = 0; // surface normal (smoothed)
    this.pitch = 0; this.roll = 0; this.leanRoll = 0; this.leanPitch = 0;
    this.stunt = null; // {kind, axis, ang, total, rate}
    this.spin = null; // ground 360
    this.drift = 0; this.driftT = 0; this.driftSteerOff = 0;
    this.nitro = 0.25; this.nLevel = 0; this.nT = 0; this.nStart = 0; this.nWindow = null; this.lastTap = -9; this.infinite = false;
    this.wreck = null; this.ghost = 0;
    this.wheelSpin = 0; this.steerVis = 0;
    this.events = [];
    this.time = 0;
    this.brakeT = -9; this.brakeHeld = false; this.lastBrakeTap = -9;
    this.wallT = 0; this.scrape = 0;
    this.wrongT = 0;
    this.finished = false; this.frozen = false;
    this.spike = 0; // slowed by a spike strip
    this.rampRef = null; this.onRamp = 0;
    this.lastHit = null;
  }

  place(s, d, speed = 0) {
    const f = this.track.frame(s), tr = this.track;
    this.s = tr.wrapS(s); this.prevS = this.s; this.d = d;
    this.x = f.px + f.rx * d; this.z = f.pz + f.rz * d;
    this.surfY = f.py + f.ry * d; this.y = this.surfY;
    this.yaw = this.va = Math.atan2(f.tx, f.tz);
    this.speed = speed; this.vy = 0; this.px = this.pz = 0; this.yawRate = 0;
    this.i = tr.idx(s); this.ground = true; this.air = 0; this.stunt = null; this.spin = null; this.drift = 0;
    this.nx = f.ux; this.ny = f.uy; this.nz = f.uz;
    this.wreck = null;
  }

  emit(type, data = {}) { this.events.push({ type, car: this, ...data }); }

  // ---------- nitro ----------
  tapNitro() {
    const t = this.time;
    const dbl = t - this.lastTap < 0.3;
    this.lastTap = t;
    if (this.wreck || this.frozen) return;
    if (dbl && (this.nitro >= 0.97 || this.infinite) && this.nLevel !== 3 && this.nT < 0.35) {
      this.nLevel = 3; this.nT = 0; this.nWindow = null; this.emit('shockwave'); return;
    }
    if (dbl && this.nLevel === 1 && this.nT < 0.35 && this.nitro > 0.2) { this.nLevel = 4; this.nT = 0; this.nWindow = null; this.emit('burst'); return; }
    if (this.nLevel === 1 && this.nWindow) {
      if (this.nitro <= this.nWindow[1] && this.nitro >= this.nWindow[0]) { this.nLevel = 2; this.nWindow = null; this.emit('perfectNitro'); }
      else if (this.nitro < this.nWindow[0]) this.nWindow = null;
      return;
    }
    if (this.nLevel === 0 && (this.nitro > 0.06 || this.infinite)) {
      this.nLevel = 1; this.nT = 0; this.nStart = this.nitro;
      this.nWindow = [Math.max(0, this.nitro - 0.36), Math.max(0, this.nitro - 0.22)];
      if (this.nitro < 0.3) this.nWindow = null;
      this.emit('nitro');
    }
  }
  addNitro(v) { if (!this.wreck) this.nitro = Math.min(1, this.nitro + v); }

  // ---------- main step ----------
  step(inp) {
    const dt = DT, st = this.stats, tr = this.track;
    this.time += dt;
    this.prevS = this.s;
    if (this.ghost > 0) this.ghost -= dt;
    if (this.wreck) { this.stepWreck(dt); return; }
    if (this.frozen) { this.speed = damp(this.speed, 0, 2, dt); }

    // --- input processing
    let steer = clamp(inp.steer || 0, -1, 1);
    const throttle = this.frozen ? 0 : clamp(inp.throttle ?? 1, 0, 1);
    const brake = !this.frozen && !!inp.brake;
    if (inp.nitroTap) this.tapNitro();
    // brake taps: double tap = 360
    if (brake && !this.brakeHeld) {
      if (this.time - this.lastBrakeTap < 0.3 && this.speed > 20 && !this.spin && !(this.stunt && this.stunt.kind === 'flat')) {
        if (this.ground) { this.spin = { ang: 0, dir: steer !== 0 ? -sign(steer) : (this.d > 0 ? 1 : -1), dur: 0.72 }; this.emit('spin360'); }
        else if (!this.stunt) { this.stunt = { kind: 'flat', ang: 0, total: TAU * (steer < 0 ? 1 : -1), rate: TAU / 0.8 }; }
        this.lastBrakeTap = -9;
      } else this.lastBrakeTap = this.time;
    }
    this.brakeHeld = brake;

    // --- track frame
    const pr = tr.project(this.x, this.z, this.i, _pr);
    this.i = pr.i; this.s = pr.s; this.d = pr.d;
    const f = tr.frame(this.s, _fr);
    const th = Math.atan2(f.tx, f.tz);
    const sf = tr.surface(this.s, this.d, _sf);
    const roadY = f.py + f.ry * this.d;
    const surfY = roadY + sf.h * f.uy;

    // --- drift state
    const v = this.speed;
    const wantDrift = (brake || inp.drift) && Math.abs(steer) > 0.25 && v > 22;
    if (this.drift === 0 && wantDrift && this.ground) { this.drift = sign(steer); this.driftT = 0; this.emit('driftStart'); }
    if (this.drift !== 0) {
      this.driftT += dt;
      if (Math.sign(steer) !== this.drift || Math.abs(steer) < 0.12 || !this.ground && this.driftT > 0.5) { if (Math.abs(steer) < 0.12 || Math.sign(steer) !== this.drift) this.drift = 0; }
      if (v < 15) this.drift = 0;
    }
    // --- steering
    const vk = clamp(v / 85, 0, 1.3);
    let rate = st.steer * (2.15 - 1.2 * vk);
    if (this.drift) rate *= 1.5;
    if (!this.ground) rate *= 0.35;
    const targetYawRate = -steer * rate * (inp.sens || 1);
    this.yawRate = damp(this.yawRate, targetYawRate, this.drift ? 7 : 12, dt);
    if (this.spin) {
      this.spin.ang += dt * TAU / this.spin.dur;
      if (this.spin.ang >= TAU) { this.spin = null; this.addNitro(0.22); this.emit('spinDone'); }
    }
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
    // grip: the direction of travel follows the heading
    const grip = this.drift ? 1.9 : this.ground ? st.grip : 0.25;
    let slip = wrapAngle(this.yaw - this.va);
    if (this.drift) {
      // hold a drift angle around 25-35 degrees
      const want = this.drift * -0.5;
      slip = wrapAngle(this.yaw - this.va);
      this.va = wrapAngle(this.va + slip * (1 - Math.exp(-grip * dt)));
      const cur = wrapAngle(this.yaw - this.va);
      if (Math.abs(cur) > 0.75) this.yaw = wrapAngle(this.va + Math.sign(cur) * 0.75);
      this.addNitro(0.12 * dt * clamp(Math.abs(cur) * 2, 0.4, 1.2) * clamp(v / 50, 0, 1));
    } else this.va = wrapAngle(this.va + slip * (1 - Math.exp(-grip * dt)));
    slip = wrapAngle(this.yaw - this.va);

    // --- nitro
    let boost = 0, topK = 0;
    if (this.nLevel) {
      const N = NITRO[this.nLevel];
      this.nT += dt;
      if (!this.infinite) this.nitro -= N.use * dt;
      boost = N.boost; topK = N.top;
      if (brake || this.nitro <= 0 || (this.nLevel === 4 && this.nT > 0.9) || (this.nLevel === 3 && this.nT > 3.2)) { this.nLevel = 0; this.nitro = Math.max(0, this.nitro); this.nWindow = null; this.emit('nitroEnd'); }
      if (this.nWindow && this.nitro < this.nWindow[0] - 0.02) this.nWindow = null;
    }
    // --- longitudinal
    const vmax = (st.vmax + (st.vnit - st.vmax) * topK) * (this.spike > 0 ? 0.55 : 1) * (inp.rubber || 1);
    let a = 0;
    if (this.ground) {
      if (v < vmax) a += st.accel * throttle * Math.max(0.12, 1 - Math.pow(v / vmax, 2.6)) * (1 + boost);
      else a -= (v - vmax) * 0.9;
      if (brake && !this.drift && !this.spin) a -= 26;
      if (this.drift) a -= v * 0.05 * Math.min(1, Math.abs(slip) * 1.5);
      if (this.spin) a -= v * 0.06;
      a -= 0.004 * v * v * 0.02 + 0.3;
    } else {
      a -= 0.002 * v * v * 0.02;
      if (boost) a += st.accel * 0.35 * boost;
    }
    if (this.spike > 0) this.spike -= dt;
    this.speed = Math.max(0, v + a * dt);

    // --- integrate horizontal motion
    const vx = Math.sin(this.va) * this.speed + this.px, vz = Math.cos(this.va) * this.speed + this.pz;
    this.x += vx * dt; this.z += vz * dt;
    const pd = Math.exp(-4 * dt); this.px *= pd; this.pz *= pd;

    // --- walls (road edges and dividers)
    tr.project(this.x, this.z, this.i, _pr);
    const lim = tr.limits(_pr.s, _pr.d, _lim);
    const rel = wrapAngle(this.va - th);
    let hitWall = 0;
    if (_pr.d > lim.r - CAR_HW) hitWall = 1;
    else if (_pr.d < lim.l + CAR_HW) hitWall = -1;
    if (hitWall) {
      const target = hitWall > 0 ? lim.r - CAR_HW : lim.l + CAR_HW;
      const pen = _pr.d - target;
      const rhx = -f.tz, rhz = f.tx, rl = Math.hypot(rhx, rhz) || 1;
      this.x -= (rhx / rl) * pen; this.z -= (rhz / rl) * pen;
      const into = hitWall > 0 ? -Math.sin(rel) : Math.sin(rel); // >0 means moving into the wall
      if (into > 0.01) {
        const ang = Math.abs(rel);
        const frontal = ang > 0.78 && ang < Math.PI - 0.78;
        if (frontal && this.speed > 32 && this.ghost <= 0 && this.ground) { this.crash('wall'); return; }
        this.speed *= 1 - 0.55 * Math.min(1, into * into * 1.4);
        this.va = wrapAngle(th + rel * 0.15);
        this.yaw = wrapAngle(this.yaw - (this.yaw - this.va) * 0.25);
        const bounce = into * this.speed * 0.18;
        this.px -= (rhx / rl) * bounce * hitWall; this.pz -= (rhz / rl) * bounce * hitWall;
        if (into * this.speed > 6) this.emit('wallHit', { force: into * this.speed, side: hitWall });
      }
      this.scrape = Math.min(1, this.speed / 50);
      this.wallT += dt;
      this.drift = 0;
    } else { this.scrape = 0; this.wallT = 0; }
    this.wallSide = hitWall;

    // --- vertical: follow the road, fly when it falls away
    const pr2 = tr.project(this.x, this.z, this.i, _pr);
    this.i = pr2.i; this.s = pr2.s; this.d = pr2.d;
    const f2 = tr.frame(this.s, _fr2);
    const sf2 = tr.surface(this.s, this.d, _sf);
    const surf2 = f2.py + f2.ry * this.d + sf2.h * f2.uy;
    this.surfY = surf2;
    if (this.ground) {
      const vyRoad = (surf2 - this.y) / dt;
      const ballistic = this.y + this.vy * dt;
      // launch: the surface drops below the ballistic path
      if (surf2 < ballistic - 0.06 && this.vy > -2 && this.speed > 18) {
        this.ground = false; this.air = 0; this.airMax = 0;
        this.y = ballistic;
        const ramp = this.rampRef;
        if (ramp && this.onRamp > 0.1) {
          this.vy = Math.max(this.vy, 4);
          const T = 2 * this.vy / G + 0.25;
          if (ramp.kind === 'roll') { this.stunt = { kind: 'roll', ang: 0, total: TAU * (ramp.twist > 0 ? 1 : -1), rate: TAU / Math.max(0.7, T * 0.82) }; this.emit('launch', { roll: true }); }
          else if (this.drift && !this.stunt) { this.stunt = { kind: 'flat', ang: 0, total: TAU * this.drift * -1, rate: TAU / Math.max(0.7, T * 0.85) }; this.emit('launch', { flat: true }); }
          else this.emit('launch', {});
        }
        this.drift = 0;
      } else {
        this.vy = clamp(vyRoad, -60, 60);
        this.y = surf2;
      }
      this.onRamp = sf2.ramp ? this.onRamp + dt : 0;
      this.rampRef = sf2.ramp || (this.onRamp > 0 ? this.rampRef : null);
      if (sf2.ramp && sf2.ramp.kind !== 'bump') this.rampRef = sf2.ramp;
    } else {
      this.vy -= G * dt;
      this.y += this.vy * dt;
      this.air += dt; this.airMax = Math.max(this.airMax, this.y - surf2);
      if (this.air > 0.3) this.addNitro(0.13 * dt);
      if (this.stunt) {
        this.stunt.ang += this.stunt.rate * dt * Math.sign(this.stunt.total);
        if (Math.abs(this.stunt.ang) >= Math.abs(this.stunt.total)) { this.stunt.done = true; this.stunt.ang = this.stunt.total; }
      }
      if (this.y <= surf2) {
        // landing
        const impact = -this.vy;
        this.y = surf2; this.ground = true; this.vy = 0;
        const st2 = this.stunt;
        if (st2) {
          const left = Math.abs(st2.total) - Math.abs(st2.ang);
          if (left < 0.9) { this.emit(st2.kind === 'roll' ? 'barrelRoll' : 'flatSpin'); this.addNitro(st2.kind === 'roll' ? 0.35 : 0.3); }
          else this.speed *= 0.85;
          this.stunt = null;
        }
        if (this.air > 0.9) { this.emit('land', { air: this.air, impact }); if (impact < 16) this.addNitro(0.06); }
        if (impact > 15) this.speed *= 0.96;
        this.air = 0; this.rampRef = null; this.onRamp = 0;
        // landing far off the road (cut a corner over a wall) puts you back
      }
    }
    // --- surface normal for the body (smoothed)
    let nx = f2.ux, ny = f2.uy, nz = f2.uz;
    if (this.ground && sf2.h > 0.01) {
      nx -= f2.tx * sf2.gs + f2.rx * sf2.gd; ny -= f2.ty * sf2.gs + f2.ry * sf2.gd; nz -= f2.tz * sf2.gs + f2.rz * sf2.gd;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    }
    if (!this.ground) { nx = 0; ny = 1; nz = 0; }
    const k = 1 - Math.exp(-(this.ground ? 14 : 2.5) * dt);
    this.nx += (nx - this.nx) * k; this.ny += (ny - this.ny) * k; this.nz += (nz - this.nz) * k;
    const nl = Math.hypot(this.nx, this.ny, this.nz); this.nx /= nl; this.ny /= nl; this.nz /= nl;
    // pitch in the air follows the trajectory
    const pitchT = this.ground ? 0 : clamp(Math.atan2(this.vy, Math.max(10, this.speed)) * 0.7, -0.5, 0.45);
    this.pitch = damp(this.pitch, pitchT, this.ground ? 10 : 3, dt);
    // body lean from cornering and braking
    this.leanRoll = damp(this.leanRoll, clamp(this.yawRate * this.speed * 0.0035, -0.07, 0.07), 6, dt);
    this.leanPitch = damp(this.leanPitch, clamp((brake ? 0.03 : 0) - (boost ? 0.02 : 0) - (a > 0 ? a * 0.0006 : 0), -0.04, 0.04), 6, dt);
    this.wheelSpin += this.speed * dt / 0.35;
    this.steerVis = damp(this.steerVis, steer * 0.42, 10, dt);
    this.slip = slip;

    // --- wrong way and fell off
    const relH = Math.abs(wrapAngle(this.yaw - Math.atan2(f2.tx, f2.tz)));
    this.wrongT = relH > 2.2 && this.speed > 5 ? this.wrongT + dt : 0;
    if (this.y < this.surfY - 25 || Math.abs(this.d) > f2.hw + 40) this.crash('fall');
  }

  crash(kind, by = null, dir = null) {
    if (this.wreck || this.ghost > 0 || this.finished) return false;
    const vx = Math.sin(this.va) * this.speed + this.px, vz = Math.cos(this.va) * this.speed + this.pz;
    const kick = dir ? 9 : 4;
    this.wreck = {
      t: 0, kind, by,
      vx: vx * 0.65 + (dir ? dir[0] * kick : 0), vz: vz * 0.65 + (dir ? dir[1] * kick : 0), vy: 6 + Math.random() * 5,
      wx: (Math.random() - 0.5) * 9, wy: (Math.random() - 0.5) * 6, wz: (Math.random() - 0.5) * 9,
      rx: 0, ry: 0, rz: 0, speedBefore: this.speed,
    };
    this.nLevel = 0; this.drift = 0; this.stunt = null; this.spin = null;
    this.emit('wrecked', { kind, by });
    return true;
  }

  stepWreck(dt) {
    const w = this.wreck, tr = this.track;
    w.t += dt;
    w.vy -= G * dt;
    this.x += w.vx * dt; this.y += w.vy * dt; this.z += w.vz * dt;
    w.rx += w.wx * dt; w.ry += w.wy * dt; w.rz += w.wz * dt;
    const pr = tr.project(this.x, this.z, this.i, _pr); this.i = pr.i; this.s = pr.s; this.d = pr.d;
    const f = tr.frame(this.s, _fr);
    const lim = tr.limits(this.s, this.d, _lim);
    if (this.d > lim.r - 0.6 || this.d < lim.l + 0.6) { w.vx *= -0.3; w.vz *= -0.3; const t = clamp(this.d, lim.l + 0.6, lim.r - 0.6); const rh = Math.hypot(-f.tz, f.tx) || 1; this.x += (-f.tz / rh) * (t - this.d); this.z += (f.tx / rh) * (t - this.d); this.d = t; }
    const sy = f.py + f.ry * this.d;
    if (this.y < sy + 0.5) { this.y = sy + 0.5; if (w.vy < 0) { w.vy *= -0.32; w.vx *= 0.72; w.vz *= 0.72; w.wx *= 0.6; w.wy *= 0.6; w.wz *= 0.6; if (Math.abs(w.vy) > 2) this.emit('wreckBounce', { force: Math.abs(w.vy) }); } }
    this.speed = Math.hypot(w.vx, w.vz);
    if (w.t > 2.1) this.respawn();
  }

  respawn() {
    const tr = this.track, w = this.wreck;
    const s = tr.wrapS(this.s + 6);
    // pick a free lane: centre of the side we are on, away from dividers
    const lim = tr.limits(s, this.d, _lim);
    const d = clamp(this.d, lim.l + 2.5, lim.r - 2.5) * 0.6;
    this.place(s, d, Math.max(28, (w?.speedBefore || 40) * 0.55));
    this.ghost = 1.6;
    this.nitro = Math.max(this.nitro, 0.2);
    this.emit('respawn');
  }
}

const _pr = {}, _fr = {}, _fr2 = {}, _sf = {}, _lim = {};

// ---------- car to car ----------
const R = 1.06, OFF = 1.2;
function circles(c, out) {
  const sx = Math.sin(c.yaw), cz = Math.cos(c.yaw);
  out[0] = c.x + sx * OFF; out[1] = c.z + cz * OFF; out[2] = c.x - sx * OFF; out[3] = c.z - cz * OFF;
  return out;
}
const ca = [0, 0, 0, 0], cb = [0, 0, 0, 0];
// opts.kd(a, b, info) -> true when b may be knocked down by a
export function collideCars(cars, opts = {}) {
  const out = [];
  for (let i = 0; i < cars.length; i++) {
    const a = cars[i]; if (a.wreck || a.inactive) continue;
    for (let j = i + 1; j < cars.length; j++) {
      const b = cars[j]; if (b.wreck || b.inactive) continue;
      if (a.ghost > 0 || b.ghost > 0) continue;
      const dx0 = b.x - a.x, dz0 = b.z - a.z;
      if (dx0 * dx0 + dz0 * dz0 > 36) continue;
      // landing on someone
      if (Math.abs(a.y - b.y) > 0.9) {
        if (dx0 * dx0 + dz0 * dz0 < 5) {
          const top = a.y > b.y ? a : b, bot = top === a ? b : a;
          if (!top.ground && top.vy < -2 && !bot.remote) { if (opts.kd?.(top, bot, { type: 'land' }) !== false && bot.crash('crushed', top, [0, 0])) out.push({ type: 'knockdown', by: top, victim: bot, how: 'land' }); }
        }
        continue;
      }
      circles(a, ca); circles(b, cb);
      let best = null;
      for (let p = 0; p < 2; p++) for (let q = 0; q < 2; q++) {
        const dx = cb[q * 2] - ca[p * 2], dz = cb[q * 2 + 1] - ca[p * 2 + 1], d2 = dx * dx + dz * dz;
        if (d2 < (2 * R) ** 2 && (!best || d2 < best.d2)) best = { dx, dz, d2 };
      }
      if (!best) continue;
      const dist = Math.sqrt(best.d2) || 0.01, nx = best.dx / dist, nz = best.dz / dist, pen = 2 * R - dist;
      const ma = a.remote ? 1e9 : a.stats.mass, mb = b.remote ? 1e9 : b.stats.mass, tot = (a.remote ? 0 : 1 / ma) + (b.remote ? 0 : 1 / mb);
      if (!a.remote) { a.x -= nx * pen * (1 / ma) / tot; a.z -= nz * pen * (1 / ma) / tot; }
      if (!b.remote) { b.x += nx * pen * (1 / mb) / tot; b.z += nz * pen * (1 / mb) / tot; }
      const vax = Math.sin(a.va) * a.speed + a.px, vaz = Math.cos(a.va) * a.speed + a.pz;
      const vbx = Math.sin(b.va) * b.speed + b.px, vbz = Math.cos(b.va) * b.speed + b.pz;
      const vn = (vbx - vax) * nx + (vbz - vaz) * nz;
      if (vn >= 0) continue;
      const J = -(1.25) * vn / tot;
      const apply = (c, sgn, m) => {
        if (c.remote) return;
        const ix = sgn * J / m * nx, iz = sgn * J / m * nz;
        const dirx = Math.sin(c.va), dirz = Math.cos(c.va), along = ix * dirx + iz * dirz;
        c.speed = Math.max(0, c.speed + along * 0.9);
        c.px += (ix - along * dirx) * 0.9; c.pz += (iz - along * dirz) * 0.9;
        c.drift = 0;
      };
      apply(a, -1, ma); apply(b, 1, mb);
      const closing = -vn;
      // who hit whom
      const ra = vax * nx + vaz * nz, rb = -(vbx * nx + vbz * nz);
      const att = ra >= rb ? a : b, vic = att === a ? b : a;
      const hx = att === a ? nx : -nx, hz = att === a ? nz : -nz;
      const side = Math.abs(Math.sin(vic.yaw) * hz - Math.cos(vic.yaw) * hx); // 1 = hit on the side
      const power = (att.nLevel === 3 ? 2.4 : att.nLevel ? 1.45 : 1) * (att.spin ? 2 : 1) * clamp(att.stats.mass / vic.stats.mass, 0.7, 1.5);
      let kd = false;
      const vt = vic.track, vi = Math.max(0, vic.i);
      const lat = hx * -vt.tz[vi] + hz * vt.tx[vi]; // push towards the right (+d) when positive
      const nearWall = Math.abs(vic.d) > vt.hw[vi] - 2.4 && Math.sign(vic.d) === Math.sign(lat);
      if (closing * side * power > 11.5) kd = true;
      else if (closing * power > 21) kd = true;
      else if (nearWall && closing * side > 5.5) kd = true;
      out.push({ type: 'contact', a, b, force: closing, att, vic });
      if (kd && !vic.remote && opts.kd?.(att, vic, { type: 'ram', side, closing }) !== false) {
        if (vic.crash('knockdown', att, [hx, hz])) out.push({ type: 'knockdown', by: att, victim: vic, how: side > 0.5 ? 'side' : 'rear' });
      } else if (kd && vic.remote) out.push({ type: 'remoteHit', by: att, victim: vic, dir: [hx, hz] });
    }
  }
  return out;
}

// breakables and solid obstacles on the road
export function collideObstacles(car, track) {
  if (car.wreck || !car.ground && car.y - car.surfY > 1.6) return null;
  const list = track.obstaclesAt(car.s);
  let ev = null;
  for (const o of list) {
    if (!o.alive) continue;
    if (o.wx === undefined) { const p = track.toWorld(o.s, o.d, 0); o.wx = p.x; o.wz = p.z; }
    const dx = o.wx - car.x, dz = o.wz - car.z, rr = o.r + 1.05;
    if (dx * dx + dz * dz > rr * rr) continue;
    if (!o.solid) {
      o.alive = false; o.brokeAt = car.time;
      car.speed *= 0.975; car.addNitro(0.025);
      ev = { type: 'break', o, car, vx: Math.sin(car.va) * car.speed, vz: Math.cos(car.va) * car.speed };
      continue;
    }
    // solid: head-on wrecks, glancing slides along
    const dist = Math.sqrt(dx * dx + dz * dz) || 0.01, nx = dx / dist, nz = dz / dist;
    const dirx = Math.sin(car.va), dirz = Math.cos(car.va);
    const into = dirx * nx + dirz * nz;
    if (into > 0.55 && car.speed > 26 && car.ghost <= 0) { car.crash('obstacle'); return { type: 'crashObstacle', o, car }; }
    const pen = rr - dist; car.x -= nx * pen; car.z -= nz * pen;
    if (into > 0) { car.speed *= 1 - 0.4 * into; car.px -= nx * car.speed * 0.15; car.pz -= nz * car.speed * 0.15; ev = { type: 'bump', o, car }; }
  }
  return ev;
}
