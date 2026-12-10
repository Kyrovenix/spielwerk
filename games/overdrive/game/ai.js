// Drivers for bots, police and traffic. Each produces the same input the player gives.
import { clamp, lerp, wrapAngle, noise2, sign } from '../util.js';
import { STEP } from './track.js';

const _p = {}, _f = {}, _l = {};

function aimSteer(car, tr, s, d, k = 2.6) {
  const p = tr.toWorld(s, d, 0, _p);
  const a = wrapAngle(Math.atan2(p.x - car.x, p.z - car.z) - car.yaw);
  return clamp(-a * k, -1, 1);
}

// curvature magnitude and sign over a window ahead
function curveAhead(tr, s, from, to) {
  let mx = 0, sg = 0;
  for (let x = from; x <= to; x += 6) { const c = tr.curv[tr.idx(s + x)]; if (Math.abs(c) > mx) { mx = Math.abs(c); sg = Math.sign(c); } }
  return { mx, sg };
}

export class Bot {
  constructor(car, opts = {}) {
    this.car = car; this.tr = car.track;
    this.skill = opts.skill ?? 0.6; // 0..1
    this.aggr = opts.aggr ?? 0.4;
    this.stunts = opts.stunts ?? 0.5;
    this.seed = opts.seed ?? Math.random() * 1000;
    this.lane = (Math.random() - 0.5) * 0.7;
    this.route = new Map(); // divider -> side
    this.attackT = 0; this.attackTarget = null;
    this.nitroPlan = 0; this.t = 0;
    this.rubber = 1;
    this.mode = opts.mode || 'race'; // race | flee | police | traffic | lanes
    this.target = opts.target || null;
    this.cruise = opts.cruise || 25;
    this.laneD = opts.laneD ?? 0;
  }

  think(dt, ctx) {
    const c = this.car, tr = this.tr;
    this.t += dt;
    if (c.wreck || c.finished) return { steer: 0, throttle: c.finished ? 0.3 : 0 };
    if (this.mode === 'traffic') return this.traffic(dt, ctx);
    const v = c.speed, s = c.s;
    const hw = tr.hw[tr.idx(s)];
    // ---- where to drive: racing line + own lane + routes + ramps
    const look = 18 + v * 0.55;
    const cv = curveAhead(tr, s, 20, 20 + v * 1.4);
    let line = -cv.sg * Math.min(1, cv.mx * 90) * (hw - 3) * (0.4 + this.skill * 0.6);
    let dT = line + this.lane * hw * (0.6 + 0.3 * Math.sin(this.t * 0.3 + this.seed));
    // dividers ahead: pick a side once
    for (const dv of tr.dividersAt(s + 80)) {
      if (!this.route.has(dv)) this.route.set(dv, Math.random() < 0.5 ? -1 : 1);
      const ahead = tr.delta(s, dv.s0);
      if (ahead < 150 && tr.delta(s, dv.s1) > 0) { const sd = this.route.get(dv); dT = sd * (dv.hw + (hw - dv.hw) * 0.5); }
    }
    for (const dv of tr.dividersAt(s)) { const sd = this.route.get(dv) ?? Math.sign(c.d || 1); this.route.set(dv, sd); if (tr.delta(dv.s0, s) >= -5 && tr.delta(s, dv.s1) > 0) dT = sd * (dv.hw + (hw - dv.hw) * 0.5); }
    // ramps: some drivers aim for them
    for (const dist of [60, 120]) for (const r of tr.rampB[Math.floor(tr.wrapS(s + dist) / tr.bucket) % tr.nb]) {
      const ahead = tr.delta(s, r.s0);
      if (ahead > 0 && ahead < 130 && r.kind !== 'bump') {
        if (r.choice === undefined) r.choice = new Map();
        if (!r.choice.has(this)) r.choice.set(this, Math.random() < this.stunts);
        if (r.choice.get(this)) { const mid = (r.d0 + r.d1) / 2; tr.limits(r.s0, mid, _l); if (mid > _l.l && mid < _l.r) dT = mid; }
      }
    }
    // obstacles ahead: steer around
    for (const dist of [20, 45, 70]) for (const o of tr.obstaclesAt(s + dist)) {
      if (!o.alive) continue;
      const ahead = tr.delta(s, o.s); if (ahead < 0 || ahead > 75) continue;
      const need = o.r + (o.solid ? 2.6 : 1.4);
      if (Math.abs(o.d - dT) < need && (o.solid || this.skill > 0.5)) dT = o.d + (o.d > 0 ? -need - 0.5 : need + 0.5);
    }
    // traffic and rivals ahead: overtake
    if (ctx.cars) {
      for (const o of ctx.cars) {
        if (o === c || o.wreck || o.inactive) continue;
        const ds = tr.delta(s, o.s);
        if (ds > 2 && ds < 28 && Math.abs(o.d - dT) < 2.6 && o.speed < v + 3) dT = o.d + (o.d > 0 ? -3.4 : 3.4);
      }
    }
    // aggression: lean into a rival next to us
    if (this.attackT > 0) { this.attackT -= dt; if (this.attackTarget && !this.attackTarget.wreck) dT = this.attackTarget.d; }
    else if (ctx.targets && Math.random() < this.aggr * dt * 0.6) {
      for (const o of ctx.targets) { if (o === c || o.wreck) continue; const ds = tr.delta(s, o.s); if (Math.abs(ds) < 6 && Math.abs(o.d - c.d) < 5 && Math.abs(o.d - c.d) > 1.5) { this.attackT = 0.9; this.attackTarget = o; } }
    }
    tr.limits(s + look, dT, _l);
    dT = clamp(dT, _l.l + 1.6, _l.r - 1.6);
    // ---- police: chase a target
    if (this.mode === 'police' && this.target && !this.target.wreck) {
      const t = this.target, ds = tr.delta(s, t.s);
      const lead = clamp(ds, -10, 60);
      dT = clamp(t.d + (ds < 12 ? 0 : 0), _l.l + 1.2, _l.r - 1.2);
      const st = aimSteer(c, tr, s + Math.max(8, lead * 0.6 + v * 0.3), dT, ds < 15 ? 3.2 : 2.4);
      const inp = { steer: st, throttle: 1, brake: false, nitroTap: false, rubber: ds > 40 ? 1.12 : ds > 10 ? 1.06 : ds < -5 ? 0.9 : 1 };
      if (ds > 30 && c.nitro > 0.3 && c.nLevel === 0 && Math.random() < dt * 2) inp.nitroTap = true;
      return inp;
    }
    let steer = aimSteer(c, tr, s + look, dT);
    // ---- speed through corners: drift when needed, brake when far too fast
    const rate = c.stats.steer * (2.15 - 1.2 * Math.min(1.3, v / 85));
    const need = v * cv.mx * 1.05;
    let brake = false, drift = false;
    if (need > rate * 0.9 && v > 30) {
      if (need < rate * 1.45 || this.skill > 0.7) { drift = true; steer = clamp(steer * 1.3 + -cv.sg * 0.35, -1, 1); }
      else brake = true;
    }
    if (need > rate * 1.7) brake = true;
    // ---- nitro
    let nitroTap = false;
    const straight = cv.mx < 0.004;
    if (c.nLevel === 0 && straight && c.nitro > 0.42 - this.skill * 0.15 && Math.random() < dt * (0.6 + this.skill)) {
      nitroTap = true;
      if (c.nitro > 0.97 && Math.random() < this.skill * 0.5) { this.dbl = 0.12; }
    }
    if (this.dbl > 0) { this.dbl -= dt; if (this.dbl <= 0) { nitroTap = true; this.dbl = 0; } }
    if (c.nLevel === 1 && c.nWindow && c.nitro <= c.nWindow[1] - 0.02 && c.nitro >= c.nWindow[0] && Math.random() < this.skill * 0.12) nitroTap = true;
    if (c.nLevel && brake) nitroTap = false;
    return { steer, throttle: 1, brake, drift, nitroTap, rubber: this.rubber };
  }

  traffic(dt, ctx) {
    const c = this.car, tr = this.tr;
    const d = this.laneD;
    let throttle = c.speed < this.cruise ? 0.6 : 0;
    // keep distance to the car in front of us in this lane
    for (const o of ctx.cars || []) { if (o === c || o.wreck) continue; const ds = tr.delta(c.s, o.s); if (ds > 0 && ds < 18 && Math.abs(o.d - d) < 2) throttle = 0; }
    return { steer: aimSteer(c, tr, c.s + 14 + c.speed * 0.4, d, 2), throttle, brake: false, rubber: 1 };
  }
}

// difficulty presets for bots in an event
export const DIFF = {
  leicht: { skill: 0.25, aggr: 0.1, rubber: 0.6, rank: 0.88 },
  normal: { skill: 0.5, aggr: 0.3, rubber: 1, rank: 0.97 },
  schwer: { skill: 0.75, aggr: 0.55, rubber: 1.1, rank: 1.03 },
  legende: { skill: 0.95, aggr: 0.8, rubber: 1.2, rank: 1.08 },
};

// rubber band towards the human players: slower when far ahead, faster when far behind
export function rubberBand(bot, leadProgress, myProgress, strength) {
  const gap = leadProgress - myProgress; // > 0: player ahead of the bot
  const k = gap > 0 ? Math.min(0.1, gap / 450 * 0.1) : -Math.min(0.08, -gap / 500 * 0.08);
  bot.rubber = 1 + k * strength;
}

export const BOT_NAMES = ['Kestrel', 'NightVex', 'Mako_77', 'Ironclad', 'Zorya', 'Blitzwerk', 'Torque', 'Mirage', 'Vanta', 'Rook', 'Sable', 'Kitsune', 'Drift_King', 'Halcyon', 'Raptor', 'Nova9', 'Cinder', 'Volt', 'Ghost', 'Apex', 'Ronin', 'Saturn', 'Viper_X', 'Lumen', 'Talon', 'Onyx', 'Echo', 'Fury', 'Comet', 'Shade', 'Zenith', 'Bolt', 'Ember', 'Frost', 'Hydra', 'Jinx'];
