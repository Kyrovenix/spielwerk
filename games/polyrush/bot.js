import { DT, clamp } from './common.js';
import { P, SURFP } from './physics.js';
import { Race } from './race.js';

// Simple autopilot along the centerline. Used for the demo lap in the menu and for testing tracks.
export class Bot {
  constructor(track, care = 0.85) {
    this.t = track;
    this.i = 0;
    const S = track.samples;
    this.vsafe = new Float32Array(S.length);
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      const grip = SURFP[s.surf].grip * care * (1 + 1.2 * Math.abs(Math.sin(s.roll)));
      if (s.kh < 1e-4) { this.vsafe[i] = 200; continue; }
      const r = 1 / s.kh;
      // fastest speed at which the steering can still follow radius r
      let vy = (2.6 * r) / (1 + (1.15 * r) / P.vmax);
      if (vy > P.vmax) vy = 1.45 * r;
      this.vsafe[i] = Math.min(Math.sqrt(grip / s.kh), vy * 0.92);
    }
  }

  nearest(p, from, to) {
    const S = this.t.samples;
    let best = Infinity, bi = from;
    for (let j = Math.max(0, from); j < Math.min(S.length, to); j++) {
      const q = S[j].p, dx = q[0] - p.x, dy = q[1] - p.y, dz = q[2] - p.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; bi = j; }
    }
    return [bi, best];
  }

  input(car) {
    const S = this.t.samples, n = S.length;
    let [bi, d] = this.nearest(car.p, this.i - 10, this.i + 140);
    if (d > 900) [bi] = this.nearest(car.p, 0, n);
    this.i = bi;
    const sp = car.v.length();
    const look = 7 + sp * 0.3;
    let j = bi;
    while (j < n - 1 && S[j].s - S[bi].s < look) j++;
    const tp = S[j].p;
    const dx = tp[0] - car.p.x, dy = tp[1] - car.p.y, dz = tp[2] - car.p.z;
    const f = car.f, u = car.u;
    const rx = f.y * u.z - f.z * u.y, ry = f.z * u.x - f.x * u.z, rz = f.x * u.y - f.y * u.x;
    const fwd = dx * f.x + dy * f.y + dz * f.z, lat = dx * rx + dy * ry + dz * rz;
    const steer = clamp(Math.atan2(lat, Math.max(0.1, fwd)) * 2.8, -1, 1);
    let brake = false;
    const bd = P.brake * 0.75 * SURFP[car.surf].brake;
    for (let k = bi; k < n && S[k].s - S[bi].s < 170; k += 2) {
      const dd = S[k].s - S[bi].s, vs = this.vsafe[k];
      if (sp * sp > vs * vs + 2 * bd * dd) { brake = true; break; }
    }
    const fs = car.v.dot(car.f);
    return { throttle: brake ? 0 : 1, brake: brake && fs > 3 ? 1 : 0, steer };
  }
}

// Runs a whole race without rendering; returns time, falls and where it gave up.
export function runHeadless(track, maxSec = 240, opts = {}) {
  const race = new Race(opts.noObstacles ? { ...track, obstacles: [] } : track);
  const bot = new Bot(track);
  let falls = 0, hits = 0, slowT = 0, maxSp = 0;
  const steps = maxSec / DT;
  for (let k = 0; k < steps; k++) {
    race.step(bot.input(race.car));
    for (const e of race.events) {
      if (e.type === 'fall') falls++;
      if (e.type === 'hit') hits++;
    }
    race.events.length = 0;
    const sp = race.car.v.length();
    maxSp = Math.max(maxSp, sp);
    if (race.finished) return { ok: true, ms: Math.round(race.finishMs), falls, hits, maxKmh: Math.round(maxSp * 3.6) };
    slowT = sp < 1.5 && race.started ? slowT + DT : 0;
    if (slowT > 3) { race.respawn(); falls++; slowT = 0; }
    if (falls > 25) break;
  }
  const s = track.samples[bot.i];
  return { ok: false, falls, hits, at: Math.round(s.s), of: Math.round(track.length), p: race.car.p.toArray().map((v) => Math.round(v)) };
}
