// Flight model of Aircraft Assembly. A design is turned into a rigid body: the mass, centre of
// gravity and inertia come from every part; wings and control surfaces become lifting strips
// with their own position, area, lift slope (from the aspect ratio and sweep of their wing),
// stall and drag; fuselages, gear and pods get drag areas; engines produce thrust from power or
// thrust curves, use fuel or battery energy and blow on surfaces behind them; wheels, skids,
// floats and every corner of the airframe touch the ground. The same model gives the numbers
// shown in the hangar, so the estimates there and the real flight agree.
// Body frame = design frame moved to the centre of gravity: x right, y up, z back.
import { PART, PAX_KG, BURN, fuselageProfile } from './parts.js';
import { tpoint, tdir, liftAxes, wingPoint, partMatrix } from './design.js';
import { v3, vset, vcopy, vadd, vsub, vscale, vadds, vdot, vlen, vcross, vnorm, q4, qrot, qrotInv, qintegrate, qaxis, qmul, qmat, m3mulv, m3inv, clamp, lerp, smooth, DEG } from './math.js';

export const G = 9.81;
export const RHO0 = 1.225;
export const density = (h) => RHO0 * Math.exp(-Math.max(0, h) / 8500);
const tanh = Math.tanh;

// friction per ground surface: rolling, sideways (tyres), sliding (airframe)
export const SURFACES = {
  runway: { roll: 0.016, lat: 0.85, slide: 0.45, name: 'Asphalt' },
  gravel: { roll: 0.035, lat: 0.6, slide: 0.55, name: 'Kies' },
  grass: { roll: 0.055, lat: 0.6, slide: 0.5, name: 'Gras' },
  sand: { roll: 0.12, lat: 0.5, slide: 0.6, name: 'Sand' },
  snow: { roll: 0.03, lat: 0.25, slide: 0.08, name: 'Schnee' },
  rock: { roll: 0.06, lat: 0.7, slide: 0.65, name: 'Fels' },
  water: { roll: 0.4, lat: 0.6, slide: 0.3, name: 'Wasser' },
};

// ---------------- building the model ----------------
// load: { fuel 0..1, cargo kg, pax, damage {id: health} }
export function buildModel(design, load = {}) {
  const parts = [];
  const byId = new Map();
  for (const p of design.parts) {
    const T = PART[p.type];
    const X = partMatrix(p);
    const hp = load.damage && Number.isFinite(load.damage[p.id]) ? clamp(load.damage[p.id], 0, 1) : 1;
    const e = { id: p.id, type: p.type, T, X, hp, alive: true, parent: p.parent, sym: p.sym, color: p.color, idx: parts.length };
    parts.push(e);
    byId.set(p.id, e);
  }
  const M = { parts, byId, design, load: { fuel: load.fuel ?? 1, cargo: load.cargo || 0, pax: load.pax || 0 } };
  collect(M);
  // fill tanks and batteries
  const ff = clamp(M.load.fuel, 0, 1);
  for (const t of M.tanks) t.fuel = t.cap * ff;
  for (const b of M.batteries) b.charge = b.cap * (load.battery ?? 1);
  distributePayload(M);
  return M;
}

// Lifting groups: wing parts with parallel normals that are connected through each other or
// through their mirrored twin form one wing; its span and area give the aspect ratio.
function wingGroups(M) {
  const wings = M.parts.filter((p) => p.alive && p.T.kind === 'wing');
  const info = new Map();
  for (const w of wings) {
    const ax = liftAxes(w.T);
    info.set(w.id, { n: vnorm(v3(), tdir(w.X, ax.normal)), s: vnorm(v3(), tdir(w.X, ax.span)) });
  }
  const parent = new Map(wings.map((w) => [w.id, w.id]));
  const find = (a) => { while (parent.get(a) !== a) a = parent.get(a); return a; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  for (const w of wings) {
    const iw = info.get(w.id);
    const par = M.byId.get(w.parent);
    if (par && par.alive && par.T.kind === 'wing' && Math.abs(vdot(iw.n, info.get(par.id).n)) > 0.85) join(w.id, par.id);
    const tw = M.byId.get(w.sym);
    if (tw && tw.alive && tw.T.kind === 'wing' && Math.abs(vdot(iw.n, info.get(tw.id).n)) > 0.85) join(w.id, tw.id);
  }
  const groups = new Map();
  for (const w of wings) {
    const g = find(w.id);
    if (!groups.has(g)) groups.set(g, { parts: [], area: 0, min: 1e9, max: -1e9, n: info.get(w.id).n, s: info.get(w.id).s });
    const G2 = groups.get(g);
    G2.parts.push(w);
    const W = w.T.wing;
    G2.area += W.span * (W.cr + W.ct) / 2;
    // extent along the span direction of the group
    const a = tpoint(w.X, wingPoint(w.T, 0, 0)), b = tpoint(w.X, wingPoint(w.T, W.span, W.sweep));
    for (const p of [a, b]) { const d = vdot(p, G2.s); G2.min = Math.min(G2.min, d); G2.max = Math.max(G2.max, d); }
  }
  for (const g of groups.values()) {
    g.span = Math.max(0.5, g.max - g.min);
    // a single surface on a fuselage profits from the end plate
    const single = g.parts.length === 1 || g.parts.every((p) => !M.byId.get(p.sym));
    g.ar = Math.max(0.6, (g.span * g.span) / g.area * (single ? 1.6 : 1));
    for (const p of g.parts) p.group = g;
  }
  return [...groups.values()];
}

function liftSlope(ar, sweepHalf) {
  const t = Math.tan(sweepHalf);
  return (2 * Math.PI * ar) / (2 + Math.sqrt(ar * ar * (1 + t * t) + 4));
}

// collects strips, drag elements, engines, tanks, wheels and contact points from the alive parts
function collect(M) {
  const S = (M.strips = []), D = (M.drags = []), E = (M.engines = []);
  M.tanks = []; M.batteries = []; M.cargo = []; M.cabins = []; M.wheels = []; M.hull = [];
  M.chutes = []; M.airbrakes = []; M.cameras = []; M.lights = []; M.rcs = []; M.cockpits = [];
  M.feat = { autopilot: false, avionik: false, fbw: false, sensor: false };
  M.groups = wingGroups(M);
  const alive = M.parts.filter((p) => p.alive);
  for (const p of alive) {
    const T = p.T, X = p.X;
    const center = tpoint(X, T.center);
    // wings: strips along the span
    if (T.kind === 'wing') {
      const W = T.wing, g = p.group, ax = liftAxes(T);
      const n = vnorm(v3(), tdir(X, ax.normal)), s = vnorm(v3(), tdir(X, ax.span)), c = vnorm(v3(), tdir(X, [0, 0, -1]));
      const sweepHalf = Math.atan2(W.sweep + (W.ct - W.cr) / 2, W.span);
      const a = liftSlope(g.ar, sweepHalf);
      const stall = (W.stall + Math.max(0, 4 - g.ar) * 2.5) * DEG;
      const ns = clamp(Math.ceil(W.span / 1.25), 2, 7);
      for (let i = 0; i < ns; i++) {
        const f0 = i / ns, f1 = (i + 1) / ns, fm = (f0 + f1) / 2;
        const chord = W.cr + (W.ct - W.cr) * fm, le = -W.cr / 2 + W.sweep * fm;
        const area = W.span * (f1 - f0) * chord;
        const pos = tpoint(X, wingPoint(T, W.span * fm, le + chord * 0.25));
        S.push({ part: p, pos, n, s, c, area, chord, a, a0: W.a0 * DEG, stall, cd0: 0.0065 + 0.02 * (W.thick / W.cr), ar: g.ar, group: g, role: W.allMoving || null, maxDefl: (W.defl || 0) * DEG, sign: 0, k: 1, isCtrl: false, wash: 0 });
      }
      if (T.tank) M.tanks.push({ part: p, pos: tpoint(X, T.com), cap: T.tank.fuel, fuel: 0 });
    } else if (T.kind === 'control') {
      const C = T.control;
      const n = vnorm(v3(), tdir(X, [0, 1, 0])), s = vnorm(v3(), tdir(X, [1, 0, 0])), c = vnorm(v3(), tdir(X, [0, 0, -1]));
      const par = M.byId.get(p.parent);
      const g = par && par.group;
      const ar = g ? g.ar : 4;
      const a = liftSlope(ar, 0);
      const ns = C.span > 1.6 ? 2 : 1;
      for (let i = 0; i < ns; i++) {
        const fm = (i + 0.5) / ns - 0.5;
        const pos = tpoint(X, [C.span * fm, 0, C.chord * 0.3]);
        S.push({ part: p, pos, n, s, c, area: (C.span / ns) * C.chord, chord: C.chord, a, a0: 0, stall: 15 * DEG, cd0: 0.008, ar, group: g, role: C.role, maxDefl: C.defl * DEG, sign: 0, k: C.role === 'flap' ? 2.4 : 2.0, isCtrl: true, wash: 0 });
      }
    } else {
      const dd = T.dragData;
      if (dd) D.push({ part: p, pos: center, ax: [vnorm(v3(), tdir(X, [1, 0, 0])), vnorm(v3(), tdir(X, [0, 1, 0])), vnorm(v3(), tdir(X, [0, 0, 1]))], cd: { ...dd }, faces: T.faces });
    }
    if (T.kind === 'engine') {
      const e = T.engine;
      const dir = vnorm(v3(), tdir(X, [0, 0, -1]));
      const front = tpoint(X, [0, 0, T.box[0][2] + 0.1]);
      E.push({ part: p, pos: tpoint(X, [0, 0, 0]), front, dir, base: vcopy(v3(), dir), up: vnorm(v3(), tdir(X, [0, 1, 0])), E: e, spool: 0, ab: false, spin: p.X.r && detSign(p.X.r) < 0 ? -1 : 1, thrust: 0, power: 0, vi: 0, propR: e.prop ? e.prop / 2 : e.dia / 2, rpm: 0, flow: 0 });
    }
    if (T.tank && T.kind !== 'wing') M.tanks.push({ part: p, pos: center, cap: T.tank.fuel, fuel: 0 });
    if (T.battery) M.batteries.push({ part: p, pos: center, cap: T.battery.kwh, charge: 0 });
    if (T.cargo) M.cargo.push({ part: p, pos: center, cap: T.cargo, kg: 0 });
    if (T.seats) M.cabins.push({ part: p, pos: center, seats: T.seats, pax: 0 });
    if (T.cockpit) M.cockpits.push({ part: p, eye: tpoint(X, T.cockpit.eye), fwd: vnorm(v3(), tdir(X, [0, 0, -1])), up: vnorm(v3(), tdir(X, [0, 1, 0])) });
    if (T.kind === 'gear') addGear(M, p);
    if (T.kind === 'chute') M.chutes.push({ part: p, pos: tpoint(X, [0, 0.3, 0]), area: T.chute.area });
    if (T.kind === 'airbrake') M.airbrakes.push({ part: p, pos: center, area: T.brakeArea });
    if (T.kind === 'camera') M.cameras.push({ part: p, pos: center, dir: vnorm(v3(), tdir(X, rotX([0, 0, -1], T.cam.pitch * DEG))), up: vnorm(v3(), tdir(X, rotX([0, 1, 0], T.cam.pitch * DEG))), fov: T.cam.fov });
    if (T.kind === 'light') M.lights.push({ part: p, pos: center, dir: vnorm(v3(), tdir(X, [0, 0, -1])) });
    if (T.kind === 'rcs') M.rcs.push({ part: p, pos: center, force: T.rcs.force });
    if (T.kind === 'sensor') M.feat.sensor = true;
    if (p.type === 'autopilot') M.feat.autopilot = true;
    if (p.type === 'avionik') M.feat.avionik = true;
    if (p.type === 'fbw') M.feat.fbw = true;
    // airframe contact points: corners of the box (wheels have their own)
    if (T.kind !== 'gear') {
      const [mn, mx] = T.box;
      const pts = [];
      const sx = [mn[0], mx[0]], sy = [mn[1], mx[1]], sz = [mn[2], mx[2]];
      if (T.kind === 'wing' || T.kind === 'control') {
        // leading and trailing edge at root and tip
        if (T.kind === 'wing') {
          const W = T.wing;
          pts.push(wingPoint(T, 0.1, -W.cr / 2), wingPoint(T, 0.1, W.cr / 2), wingPoint(T, W.span, -W.cr / 2 + W.sweep), wingPoint(T, W.span, -W.cr / 2 + W.sweep + W.ct));
        } else pts.push([mn[0], 0, mx[2]], [mx[0], 0, mx[2]]);
      } else if (T.kind === 'engine' && T.engine.prop) {
        const r = T.engine.prop / 2, zf = mn[2] + 0.12;
        pts.push([0, -r, zf], [0, r, zf], [-r, 0, zf], [r, 0, zf], [0, -T.engine.dia / 2, mx[2]], [0, T.engine.dia / 2, mx[2]]);
      } else if (T.isFuselage && T.shape !== 'truss') {
        // the real cross section along the body, so tail cones and noses touch where they are
        for (const t of [0, 0.5, 1]) {
          const pr = fuselageProfile(T, t), z = -T.len / 2 + T.len * t;
          pts.push([pr.w / 2, pr.y, z], [-pr.w / 2, pr.y, z], [0, pr.y - pr.h / 2, z], [0, pr.y + pr.h / 2, z]);
          if (t !== 0.5) pts.push([pr.w * 0.35, pr.y - pr.h * 0.35, z], [-pr.w * 0.35, pr.y - pr.h * 0.35, z]);
        }
        if (T.cockpit) pts.push([0, T.box[1][1], 0]);
      } else {
        for (const x of sx) for (const y of sy) for (const z of sz) pts.push([x, y, z]);
      }
      for (const lp of pts) M.hull.push({ part: p, pos: tpoint(X, lp), prop: T.kind === 'engine' && !!T.engine.prop });
    }
  }
  // drag shielding: a fuselage face with a matching fuselage part directly in front or behind
  shieldFaces(M);
  // engines blowing on strips behind them
  for (const s of S) {
    s.wash = -1;
    for (let k = 0; k < E.length; k++) {
      const e = E[k];
      if (!e.E.prop) continue;
      const d = vsub(v3(), s.pos, e.front);
      const axial = -vdot(d, e.dir);
      if (axial < 0.2 || axial > 12) continue;
      const radial = vlen(vadds(v3(), d, e.dir, axial));
      if (radial < e.propR * 1.05) { s.wash = k; break; }
    }
  }
  // payload capacity
  M.cargoCap = M.cargo.reduce((a, c) => a + c.cap, 0);
  M.seats = M.cabins.reduce((a, c) => a + c.seats, 0);
  // mirrored engines spin the other way, so their torque cancels
  for (const e of E) e.spin = e.part.X ? (detSign(e.part.X.r) < 0 ? -1 : 1) : 1;
}

function rotX(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; }
function detSign(r) { return r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]); }

function addGear(M, p) {
  const T = p.T, X = p.X, g = T.gear;
  const top = tpoint(X, [0, 0, 0]);
  const down = vnorm(v3(), tdir(X, [0, -1, 0]));
  const fwd = vnorm(v3(), tdir(X, [0, 0, -1]));
  const base = { part: p, top, down, fwd, type: g.type, load: g.load, steer: (g.steer || 0) * DEG, brake: !!g.brake, retract: !!g.retract, rough: !!g.rough, comp: 0, onGround: false, spin: 0, rot: 0, steerNow: 0 };
  // spring: 15 cm of travel under the rated load, damping a bit below critical
  if (g.type === 'wheel') {
    const travel = Math.min(0.32, g.strut * 0.4);
    const k = (g.load * G) / (travel * 0.5);
    M.wheels.push({ ...base, strut: g.strut, r: g.r, travel, k, c: 1.1 * Math.sqrt(k * g.load), points: [[0, 0, 0]] });
  } else if (g.type === 'skid') {
    const k = (g.load * G) / 0.08;
    M.wheels.push({ ...base, strut: g.strut, r: 0.08, travel: 0.12, k, c: 1.2 * Math.sqrt(k * g.load), points: [[0, 0, -g.len / 2 + 0.2], [0, 0, g.len / 2 - 0.1]] });
  } else if (g.type === 'float') {
    const k = (g.load * G) / 0.06;
    M.wheels.push({ ...base, strut: g.strut, r: g.dia, dia: g.dia, len: g.len, vol: g.vol, travel: 0.08, k, c: 1.2 * Math.sqrt(k * g.load), points: [[0, 0, -g.len * 0.38], [0, 0, 0], [0, 0, g.len * 0.38]] });
  }
}

function shieldFaces(M) {
  const fus = M.drags.filter((d) => d.faces);
  for (const d of fus) {
    const p = d.part, T = p.T;
    for (const [key, sign] of [['zf', -1], ['zb', 1]]) {
      const sec = sign < 0 ? T.faces.front : T.faces.back;
      // the face point and its outward direction in design space
      const fp = tpoint(p.X, T.anchors[sign < 0 ? '-z' : '+z']);
      const out = vnorm(v3(), tdir(p.X, [0, 0, sign]));
      let covered = false;
      for (const o of fus) {
        if (o === d) continue;
        const oT = o.part.T;
        for (const [k2, s2] of [['-z', -1], ['+z', 1]]) {
          const op = tpoint(o.part.X, oT.anchors[k2]);
          const oo = vnorm(v3(), tdir(o.part.X, [0, 0, s2]));
          if (vlen(vsub(v3(), op, fp)) < 0.2 && vdot(oo, out) < -0.8) covered = true;
        }
      }
      // an engine on the face also hides most of it
      if (!covered) for (const e of M.engines) { const ep = tpoint(e.part.X, e.part.T.anchors[sign < 0 ? '+z' : '-z']); if (vlen(vsub(v3(), ep, fp)) < 0.25) covered = 'engine'; }
      if (covered === 'engine') d.cd[key] *= 0.35;
      else if (covered && sec) d.cd[key] *= 0.03;
      else if (covered) d.cd[key] *= 0.3;
    }
  }
}

// cargo and passengers are spread over the holds and cabins in proportion to their size
export function distributePayload(M) {
  let left = M.load.cargo;
  for (const c of M.cargo) { const share = M.cargoCap > 0 ? (c.cap / M.cargoCap) * M.load.cargo : 0; c.kg = Math.min(c.cap, share); left -= c.kg; }
  let pax = M.load.pax;
  for (const c of M.cabins) { c.pax = Math.min(c.seats, Math.round(M.seats > 0 ? (c.seats / M.seats) * M.load.pax : 0)); pax -= c.pax; }
  M.overload = left > 0.5 || pax > 0;
}

// mass, centre of gravity and inertia of the alive parts with fuel and payload
export function massProps(M) {
  let m = 0;
  const c = v3();
  const items = [];
  const push = (mass, pos, I, R) => { if (mass <= 0) return; items.push({ mass, pos, I, R }); m += mass; vadds(c, c, pos, mass); };
  for (const p of M.parts) {
    if (!p.alive) continue;
    push(p.T.mass, tpoint(p.X, p.T.com), p.T.inertia, p.X.r);
  }
  for (const t of M.tanks) if (t.part.alive) push(t.fuel, t.pos, null);
  for (const t of M.cargo) if (t.part.alive) push(t.kg, t.pos, null);
  for (const t of M.cabins) if (t.part.alive) push(t.pax * PAX_KG, t.pos, null);
  if (m <= 0) return { mass: 1, cg: v3(), I: [1, 0, 0, 0, 1, 0, 0, 0, 1], Iinv: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  vscale(c, c, 1 / m);
  const I = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (const it of items) {
    const r = vsub(v3(), it.pos, c);
    const mm = it.mass;
    I[0] += mm * (r.y * r.y + r.z * r.z); I[4] += mm * (r.x * r.x + r.z * r.z); I[8] += mm * (r.x * r.x + r.y * r.y);
    I[1] -= mm * r.x * r.y; I[2] -= mm * r.x * r.z; I[5] -= mm * r.y * r.z;
    if (it.I && it.R) {
      // R diag(I) R^T
      const R = it.R, d = it.I;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i * 3 + j] += R[i * 3] * d[0] * R[j * 3] + R[i * 3 + 1] * d[1] * R[j * 3 + 1] + R[i * 3 + 2] * d[2] * R[j * 3 + 2];
    }
  }
  I[3] = I[1]; I[6] = I[2]; I[7] = I[5];
  for (const k of [0, 4, 8]) I[k] = Math.max(I[k], m * 0.05);
  return { mass: m, cg: c, I, Iinv: m3inv(I) };
}

// signs of the control surfaces: which way each one has to move for a positive roll, pitch or yaw
const AXIS = { roll: { x: 0, y: 0, z: -1 }, pitch: { x: 1, y: 0, z: 0 }, yaw: { x: 0, y: -1, z: 0 } };
export function controlSigns(M, cg) {
  for (const s of M.strips) {
    if (!s.role || s.role === 'flap') { s.sign = s.role === 'flap' ? 1 : 0; continue; }
    const r = vsub(v3(), s.pos, cg);
    const tq = vcross(v3(), r, s.n);
    const d = vdot(tq, AXIS[s.role]);
    const scale = vlen(r) + 0.3;
    s.sign = Math.abs(d) < 0.04 * scale ? 0 : Math.sign(d);
  }
}

// lift and drag coefficients of a strip at angle of attack a (rad)
function coeffs(st, a, dCl) {
  const ae = a - st.a0;
  const as = st.stall;
  let cl, stalled = 0;
  const fp = 0.92 * Math.sin(2 * ae);
  const lin = st.a * ae;
  const abs = Math.abs(ae);
  if (abs <= as) cl = lin;
  else {
    stalled = smooth((abs - as) / (8 * DEG));
    const peak = st.a * as * Math.sign(ae);
    // drop from the peak to the flat plate value
    cl = lerp(peak * (1 - 0.25 * stalled), fp, stalled);
    if (abs > as + 8 * DEG) cl = fp;
  }
  cl += dCl * (1 - 0.5 * stalled);
  const cdi = (cl * cl) / (Math.PI * st.ar * 0.8);
  const cdfp = 1.8 * Math.sin(ae) ** 2;
  const cd = st.cd0 + lerp(cdi, cdfp, stalled) + Math.abs(dCl) * 0.04;
  return { cl, cd, stalled };
}

// ---------------- the flying aircraft ----------------
const _v = v3(), _w = v3(), _r = v3(), _f = v3(), _t = v3(), _a = v3(), _b = v3(), _n = v3(), _u = v3();

export class Craft {
  constructor(design, load = {}) {
    this.design = design;
    this.M = buildModel(design, load);
    this.pos = v3(); this.vel = v3(); this.q = q4(); this.w = v3();
    this.ctl = { pitch: 0, roll: 0, yaw: 0, throttle: 0, flaps: 0, gear: 1, brake: 0, airbrake: 0, trim: 0, chute: false, tilt: 0, lights: false };
    this.gearPos = 1; this.flapPos = 0; this.airbrakePos = 0; this.chutePos = 0; this.tiltPos = 0;
    this.t = 0;
    this.events = [];
    this.stats = { maxG: 0, minG: 0, fuelUsed: 0, energyUsed: 0, touchV: 0, groundContact: false, onGroundT: 0, airT: 0 };
    this.destroyed = false;
    this.wreckReason = '';
    this.out = { lift: 0, drag: 0, thrust: 0, aoa: 0, beta: 0, ias: 0, tas: 0, gload: 1, stall: 0, agl: 0, mainCL: 0, onGround: false, water: false };
    this.refresh(true);
  }

  refresh(first) {
    const mp = massProps(this.M);
    const old = this.cg;
    this.mass = mp.mass; this.cg = mp.cg; this.I = mp.I; this.Iinv = mp.Iinv;
    if (!first && old) {
      // keep the airframe in place when the centre of gravity moves
      const d = vsub(v3(), this.cg, old);
      const dw = qrot(v3(), this.q, d);
      vadd(this.pos, this.pos, dw);
      const wv = vcross(v3(), this.w, d);
      vadd(this.vel, this.vel, qrot(v3(), this.q, wv));
    }
    controlSigns(this.M, this.cg);
    // main wing: the group with the largest area
    let best = null;
    for (const g of this.M.groups) if (g.parts.some((p) => p.alive) && Math.abs(g.n.y) > 0.6 && (!best || g.area > best.area)) best = g;
    this.mainGroup = best;
    if (best) {
      let z = 0, a = 0;
      for (const s of this.M.strips) if (s.group === best && !s.isCtrl) { z += s.pos.z * s.area; a += s.area; }
      this.mainZ = a ? z / a : 0;
      this.mainChord = best.area / best.span;
      this.mainArea = best.area;
    }
    for (const s of this.M.strips) s.tail = best && s.group !== best && Math.abs(s.n.y) > 0.5 && s.pos.z > (this.mainZ ?? 0) + 0.5 * (this.mainChord || 1);
    this.massT = 0;
    this.fuelCap = this.M.tanks.reduce((a, t) => a + (t.part.alive ? t.cap : 0), 0);
    this.batCap = this.M.batteries.reduce((a, t) => a + (t.part.alive ? t.cap : 0), 0);
  }

  get fuel() { let f = 0; for (const t of this.M.tanks) if (t.part.alive) f += t.fuel; return f; }
  get charge() { let f = 0; for (const t of this.M.batteries) if (t.part.alive) f += t.charge; return f; }

  // places the aircraft standing on its gear (or resting on the ground) at x, z with heading hdg
  placeOnGround(x, z, groundY, hdg, terrain) {
    qaxis(this.q, 0, 1, 0, -hdg * DEG);
    vset(this.vel, 0, 0, 0); vset(this.w, 0, 0, 0);
    // lowest point of wheels and airframe below the centre of gravity
    let low = 0;
    for (const w of this.M.wheels) {
      for (const pt of w.points) {
        const b = vadds(v3(), vadd(v3(), w.top, rotPointLocal(w, pt)), w.down, w.strut + w.r);
        const y = b.y - this.cg.y - 0.0;
        const settle = w.type === 'wheel' ? w.travel * 0.35 : 0.02;
        low = Math.min(low, y + settle);
      }
    }
    for (const h of this.M.hull) low = Math.min(low, h.pos.y - this.cg.y);
    vset(this.pos, x, groundY - low + 0.02, z);
    // on water the floats sink to their waterline right away
    if (terrain && terrain.ground(x, z, {}).water) {
      const vol = this.M.wheels.reduce((a, w) => a + (w.type === 'float' ? w.vol : 0), 0);
      const dia = this.M.wheels.find((w) => w.type === 'float')?.dia || 0.5;
      if (vol > 0) this.pos.y -= clamp(this.mass / (1000 * vol), 0.05, 1) * dia;
    }
    this.gearPos = 1; this.ctl.gear = 1;
  }

  // body point -> world
  toWorld(o, b) { qrot(o, this.q, b); o.x += this.pos.x; o.y += this.pos.y; o.z += this.pos.z; return o; }
  // design point -> world
  designToWorld(o, d) { vsub(o, d, this.cg); return this.toWorld(o, o); }

  // one fixed time step. env: { terrain, wind(x,y,z,out), time }
  step(dt, env) {
    if (this.destroyed && this.sunk) return;
    const M = this.M, ctl = this.ctl, q = this.q;
    this.t += dt;
    // actuators move with finite speed
    const mv = (cur, want, rate) => cur + clamp(want - cur, -rate * dt, rate * dt);
    const hasRetract = M.wheels.some((w) => w.retract && w.part.alive);
    this.gearPos = hasRetract ? mv(this.gearPos, ctl.gear, 0.25) : 1;
    this.flapPos = mv(this.flapPos, ctl.flaps, 0.35);
    this.airbrakePos = mv(this.airbrakePos, ctl.airbrake, 1.5);
    this.chutePos = ctl.chute && M.chutes.some((c) => c.part.alive) ? mv(this.chutePos, 1, 0.6) : mv(this.chutePos, 0, 2);
    this.tiltPos = mv(this.tiltPos, ctl.tilt, 0.5);

    const F = vset(_f, 0, 0, 0); // world force
    const Tq = vset(_t, 0, 0, 0); // body torque
    const rho = density(this.pos.y);
    // wind in body axes
    const wind = env.wind ? env.wind(this.pos.x, this.pos.y, this.pos.z, _a) : vset(_a, 0, 0, 0);
    const airW = vsub(_b, this.vel, wind); // velocity relative to air, world
    const airB = qrotInv(v3(), q, airW); // body
    const tas = vlen(airB);
    const agl = this.pos.y - (env.terrain ? env.terrain.ground(this.pos.x, this.pos.z, this._g || (this._g = {})).h : 0);

    // ---- engines ----
    let fuelNeed = 0, energyNeed = 0;
    const hasFuel = this.fuel > 0.01, hasCharge = this.charge > 0.001;
    let totalThrust = 0;
    for (const e of M.engines) {
      const EE = e.E;
      const alive = e.part.alive;
      const supply = EE.fuel === 'battery' ? hasCharge : hasFuel;
      const want = alive && supply ? clamp(ctl.throttle, 0, 1) : 0;
      const tc = Math.max(0.05, EE.spool * (want > e.spool ? 1 : 0.6));
      e.spool += (want - e.spool) * (1 - Math.exp(-dt / tc));
      const health = alive ? clamp(0.35 + 0.65 * e.part.hp, 0, 1) : 0;
      // direction (tilting nozzles)
      if (EE.tilt) {
        const a = this.tiltPos * EE.tilt * DEG;
        vnorm(e.dir, vadds(v3(), vscale(v3(), e.base, Math.cos(a)), e.up, -Math.sin(a)));
      }
      const Vaxial = Math.max(0, vdot(airB, e.dir));
      let T = 0;
      if (EE.type === 'jet') {
        const sig = Math.pow(rho / RHO0, 0.75);
        let Tmax = EE.thrust;
        e.ab = !!EE.ab && e.spool > 0.92 && want > 0.92;
        if (e.ab) Tmax = EE.ab;
        T = Tmax * e.spool * sig * (1 + 0.0007 * Vaxial) * health;
        const tsfc = e.ab ? EE.abTsfc : EE.tsfc;
        e.flow = ((tsfc * T) / 3600) * BURN;
        fuelNeed += e.flow * dt;
        e.rpm = e.spool;
      } else {
        const sig = rho / RHO0;
        const pf = EE.type === 'electric' ? 1 : EE.type === 'turboprop' ? Math.pow(sig, 0.8) : Math.max(0, 1.132 * sig - 0.132);
        const P = EE.power * e.spool * pf * health;
        const A = Math.PI * e.propR * e.propR;
        const eta = 0.82 * (1 - 0.6 * smooth((Vaxial - 105) / 95));
        const T0 = 0.8 * Math.cbrt(2 * rho * A * P * P);
        const Tv = (eta * P) / Math.max(Vaxial, 0.5);
        T = P > 1 ? 1 / Math.sqrt(1 / (T0 * T0) + 1 / (Tv * Tv)) : 0;
        e.power = P;
        e.vi = T > 0 ? (-Vaxial + Math.sqrt(Vaxial * Vaxial + (2 * T) / (rho * A))) / 2 : 0;
        if (EE.fuel === 'battery') { const pe = P / (EE.eff || 0.92); energyNeed += (pe / 3.6e6) * dt * BURN; e.flow = (pe / 1000) * BURN; }
        else { e.flow = (((EE.sfc * P) / 1000) / 3600) * BURN; fuelNeed += e.flow * dt; }
        // propeller torque rolls the aircraft against the propeller
        const Q = (0.45 * P) / (2 * Math.PI * 40);
        vadds(Tq, Tq, e.dir, -Q * e.spin);
        e.rpm = clamp(0.25 + 0.75 * e.spool + Vaxial / 400, 0, 1.2) * (P > 1 ? 1 : 0.15 * clamp(tas / 30, 0, 1));
      }
      e.thrust = T;
      totalThrust += T;
      const fB = vscale(_w, e.dir, T);
      const r = vsub(_r, e.pos, this.cg);
      vadd(Tq, Tq, vcross(v3(), r, fB));
      vadd(F, F, qrot(v3(), q, fB));
    }
    if (fuelNeed > 0) this.drain(M.tanks, 'fuel', fuelNeed);
    if (energyNeed > 0) this.drain(M.batteries, 'charge', energyNeed);
    this.stats.fuelUsed += fuelNeed; this.stats.energyUsed += energyNeed;

    // ---- lifting strips ----
    const fc = this.flapPos;
    const wvB = this.w;
    let mainCL = 0, mainArea = 0, liftN = 0, maxStall = 0, aoaMain = 0, aoaW = 0;
    const eps = this.mainGroup ? clamp((2 * (this.out.mainCL || 0)) / (Math.PI * this.mainGroup.ar), -0.25, 0.25) : 0;
    const geFactor = this.mainGroup ? clamp(1 - agl / (this.mainGroup.span * 0.9), 0, 1) : 0;
    for (const s of M.strips) {
      if (!s.part.alive) continue;
      const r = vsub(_r, s.pos, this.cg);
      // strip velocity through the air (body)
      const v = vadd(_v, airB, vcross(_w, wvB, r));
      if (s.wash >= 0) { const e = M.engines[s.wash]; if (e.part.alive) vadds(v, v, e.dir, e.vi * 1.6); }
      const vs = vdot(v, s.s);
      vadds(v, v, s.s, -vs);
      const V2 = vdot(v, v);
      if (V2 < 0.25) continue;
      const V = Math.sqrt(V2);
      let a = Math.atan2(-vdot(v, s.n), vdot(v, s.c));
      if (s.tail) a -= eps;
      let dCl = 0;
      const health = 0.3 + 0.7 * s.part.hp;
      if (s.role) {
        let u = 0;
        if (s.role === 'pitch') u = clamp(ctl.pitch + ctl.trim, -1, 1);
        else if (s.role === 'roll') u = ctl.roll;
        else if (s.role === 'yaw') u = ctl.yaw;
        else if (s.role === 'flap') u = fc;
        const defl = s.sign * u * s.maxDefl * health;
        if (s.isCtrl) dCl = s.a * s.k * Math.sin(defl) * 0.9;
        else a += defl; // all-moving surface
      }
      const c = coeffs(s, a, dCl);
      let cl = c.cl * health;
      if (geFactor > 0 && !s.tail && Math.abs(s.n.y) > 0.6) cl *= 1 + 0.12 * geFactor * geFactor;
      const qd = 0.5 * rho * V2 * s.area;
      // lift perpendicular to the flow in the plane of chord and normal
      vscale(_u, v, 1 / V);
      const ln = vadds(_n, s.n, _u, -vdot(s.n, _u));
      const ll = vlen(ln);
      if (ll > 1e-6) vscale(ln, ln, 1 / ll);
      const fB = vscale(_a, ln, qd * cl);
      vadds(fB, fB, _u, -qd * c.cd);
      vadd(Tq, Tq, vcross(_b, r, fB));
      const fw = qrot(_b, q, fB);
      vadd(F, F, fw);
      liftN += fB.y;
      if (s.group === this.mainGroup && !s.isCtrl) { mainCL += c.cl * s.area; mainArea += s.area; aoaMain += a * s.area; aoaW += s.area; }
      if (Math.abs(s.n.y) > 0.6 && !s.isCtrl) maxStall = Math.max(maxStall, c.stalled, Math.abs(a - s.a0) > s.stall * 0.85 ? 0.4 : 0);
    }
    this.out.mainCL = mainArea ? mainCL / mainArea : 0;

    // ---- drag of bodies, gear, brakes, parachute ----
    for (const d of M.drags) {
      if (!d.part.alive) continue;
      const r = vsub(_r, d.pos, this.cg);
      const v = vadd(_v, airB, vcross(_w, wvB, r));
      const V2 = vdot(v, v);
      if (V2 < 0.01) continue;
      const vx = vdot(v, d.ax[0]), vy = vdot(v, d.ax[1]), vz = vdot(v, d.ax[2]);
      const V = Math.sqrt(V2);
      let gearK = 1;
      if (d.part.T.kind === 'gear' && d.part.T.gear.retract) gearK = 0.04 + 0.96 * this.gearPos;
      const czd = vz < 0 ? d.cd.zf : d.cd.zb; // moving forward: front face meets the air
      const k = -0.5 * rho * gearK;
      const fB = vset(_a, 0, 0, 0);
      vadds(fB, fB, d.ax[0], k * d.cd.x * vx * Math.abs(vx));
      vadds(fB, fB, d.ax[1], k * d.cd.y * vy * Math.abs(vy));
      vadds(fB, fB, d.ax[2], k * czd * vz * Math.abs(vz));
      // skin friction
      if (d.cd.wet) vadds(fB, fB, v, -0.5 * rho * 0.0035 * d.cd.wet * V);
      vadd(Tq, Tq, vcross(_b, r, fB));
      vadd(F, F, qrot(_b, q, fB));
    }
    if (this.airbrakePos > 0.01) for (const b of M.airbrakes) if (b.part.alive) this.dragAt(F, Tq, b.pos, airB, rho, b.area * 1.2 * this.airbrakePos);
    if (this.chutePos > 0.01) for (const c of M.chutes) if (c.part.alive) this.dragAt(F, Tq, c.pos, airB, rho, c.area * 1.3 * this.chutePos * this.chutePos, true);

    // ---- reaction control ----
    if (M.rcs.length && (Math.abs(ctl.pitch) + Math.abs(ctl.roll) + Math.abs(ctl.yaw) > 0.02 || this.rcsHold)) {
      const want = vset(v3(), ctl.pitch * AXIS.pitch.x, 0, 0);
      vadds(want, want, AXIS.roll, ctl.roll);
      vadds(want, want, AXIS.yaw, ctl.yaw);
      if (this.rcsHold) { vadds(want, want, this.w, -1.2); }
      let used = 0;
      for (const u of M.rcs) {
        if (!u.part.alive) continue;
        const r = vsub(v3(), u.pos, this.cg);
        const f = vcross(v3(), want, r);
        const fl = vlen(f);
        if (fl < 1e-6) continue;
        vscale(f, f, (u.force * Math.min(1, vlen(want))) / fl);
        vadd(Tq, Tq, vcross(v3(), r, f));
        used += vlen(f);
      }
      const need = (used * 0.00002) * dt;
      if (need > 0 && hasFuel) this.drain(M.tanks, 'fuel', need);
    }

    // ---- gravity ----
    F.y -= this.mass * G;
    // ---- ground and water ----
    this.contacts(env, F, Tq, dt);

    // ---- integrate ----
    vadds(this.vel, this.vel, F, dt / this.mass);
    vadds(this.pos, this.pos, this.vel, dt);
    // angular: I w' = T - w x Iw
    const Iw = m3mulv(v3(), this.I, this.w);
    const gyro = vcross(v3(), this.w, Iw);
    const dw = m3mulv(v3(), this.Iinv, vsub(v3(), Tq, gyro));
    vadds(this.w, this.w, dw, dt);
    // numerical safety for absurd designs and violent crashes
    const vl = vlen(this.vel);
    if (!Number.isFinite(vl)) { vset(this.vel, 0, 0, 0); vset(this.w, 0, 0, 0); }
    else if (vl > 450) vscale(this.vel, this.vel, 450 / vl);
    const wl = vlen(this.w);
    if (wl > 12) vscale(this.w, this.w, 12 / wl);
    qintegrate(this.q, this.w, dt);

    // ---- outputs ----
    const o = this.out;
    o.tas = tas; o.agl = agl;
    o.ias = tas * Math.sqrt(rho / RHO0);
    o.aoa = aoaW ? aoaMain / aoaW : Math.atan2(-airB.y, -airB.z);
    o.beta = tas > 1 ? Math.asin(clamp(airB.x / tas, -1, 1)) : 0;
    o.thrust = totalThrust;
    o.stall = maxStall;
    const acc = vscale(v3(), F, 1 / this.mass);
    acc.y += G;
    const accB = qrotInv(v3(), q, acc);
    o.gload = accB.y / G;
    o.liftN = liftN;
    this.stats.maxG = Math.max(this.stats.maxG, o.gload);
    this.stats.minG = Math.min(this.stats.minG, o.gload);
    this.structural(dt, o);
    // fuel and payload change the centre of gravity
    this.massT += dt;
    if (this.massT > 0.25) { this.massT = 0; this.refresh(false); }
  }

  dragAt(F, Tq, pos, airB, rho, cda, behind) {
    const r = vsub(v3(), pos, this.cg);
    const v = vadd(v3(), airB, vcross(v3(), this.w, r));
    const V = vlen(v);
    if (V < 0.1) return;
    const fB = vscale(v3(), v, -0.5 * rho * cda * V);
    // a parachute pulls from a point behind the attachment along the flow
    if (behind) vadds(r, r, v, -6 / V);
    vadd(Tq, Tq, vcross(v3(), r, fB));
    vadd(F, F, qrot(v3(), this.q, fB));
  }

  drain(list, key, amount) {
    let total = 0;
    for (const t of list) if (t.part.alive) total += t[key];
    if (total <= 0) return;
    const k = Math.min(1, amount / total);
    for (const t of list) if (t.part.alive) t[key] -= t[key] * k;
  }

  // wheels, skids, floats and airframe against ground, water and obstacles
  contacts(env, F, Tq, dt) {
    const T = env.terrain;
    if (!T) return;
    const M = this.M, q = this.q;
    const rad = this.radius || (this.radius = this.boundRadius());
    const g0 = T.ground(this.pos.x, this.pos.z, this._g0 || (this._g0 = {}));
    const clear = this.pos.y - g0.h > rad + 3;
    // obstacles (buildings and trees) are checked only when low
    const obst = this.pos.y - g0.h < rad + 60;
    let onGround = false, water = false, wheelsDown = 0;
    const gnd = this._gd || (this._gd = {});
    const P = v3(), V = v3(), r = v3(), N = v3(), fW = v3();
    if (!clear) {
      // ---- gear ----
      for (const w of M.wheels) {
        w.onGround = false;
        if (!w.part.alive) continue;
        const ext = w.retract ? this.gearPos : 1;
        if (ext < 0.5) { w.comp = 0; continue; }
        const steerA = w.steer ? this.steerAngle(w) : 0;
        w.steerNow = steerA;
        for (const lp of w.points) {
          // bottom of the wheel at full extension (design), then world
          const top = vadd(v3(), w.top, rotPointLocal(w, lp));
          const bot = vadds(v3(), top, w.down, w.strut + w.r);
          vsub(r, bot, this.cg);
          this.toWorld(P, r);
          T.ground(P.x, P.z, gnd);
          vset(N, gnd.nx, gnd.ny, gnd.nz);
          let pen = gnd.h - P.y;
          if (w.type === 'float' && gnd.water) { if (this.floatForce(w, P, r, gnd, F, Tq, dt, lp)) { onGround = true; water = true; } continue; }
          if (pen <= 0) continue;
          const downW = qrot(v3(), q, w.down);
          const cosA = Math.max(0.3, -vdot(downW, N));
          let comp = pen / cosA;
          // velocity of the contact point
          vadd(V, this.vel, qrot(v3(), q, vcross(v3(), this.w, r)));
          const vn = vdot(V, N);
          if (-vn > 0.5 && !w.onGround) this.impact(w.part, -vn, w.type === 'wheel' ? 3.6 : 3, w.type === 'wheel' ? 6.5 : 5.5);
          let Fn;
          if (comp > w.travel) {
            // bottomed out: the airframe takes the hit
            Fn = w.k * w.travel + w.k * 6 * (comp - w.travel) - w.c * 2 * vn;
            if (-vn > 2) this.impact(w.part, -vn, 1.5, 4);
          } else Fn = w.k * comp - w.c * vn;
          if (Fn <= 0) continue;
          w.comp = Math.min(comp, w.travel);
          w.onGround = true;
          onGround = true;
          wheelsDown++;
          const surf = SURFACES[gnd.type] || SURFACES.grass;
          // tyre directions on the ground plane
          const fwd = qrot(v3(), q, w.fwd);
          if (steerA) { const ax = qrot(v3(), q, w.down); rotateAround(fwd, ax, steerA); }
          vadds(fwd, fwd, N, -vdot(fwd, N)); vnorm(fwd, fwd);
          const lat = vcross(v3(), N, fwd);
          const vf = vdot(V, fwd), vl = vdot(V, lat);
          let muR, muL;
          if (w.type === 'wheel') {
            muR = (w.rough ? Math.min(surf.roll, 0.03) : surf.roll) + (w.brake ? this.ctl.brake * 0.7 * Math.min(1, surf.lat / 0.7) : 0);
            muL = surf.lat;
            w.spin = vf / w.r;
            w.rot += w.spin * dt;
          } else { muR = w.type === 'skid' ? surf.slide * 0.8 : surf.slide; muL = surf.slide * 1.4 + 0.2; }
          vscale(fW, N, Fn);
          vadds(fW, fW, fwd, -muR * Fn * tanh(vf / 0.12));
          vadds(fW, fW, lat, -muL * Fn * tanh(vl / 0.12));
          vadd(F, F, fW);
          const fB = qrotInv(v3(), q, fW);
          vadd(Tq, Tq, vcross(v3(), r, fB));
          if (Fn > w.load * G * 5) this.damage(w.part, (Fn / (w.load * G * 5) - 1) * dt * 2);
          if (gnd.water) water = true;
          this.groundType = gnd.type;
          this.groundAirport = gnd.airport;
          this.onRunway = gnd.onRunway;
        }
      }
      // ---- airframe ----
      const k = this.mass * G * 14, c = 2 * 0.6 * Math.sqrt(k * this.mass / 4);
      for (const h of M.hull) {
        if (!h.part.alive) continue;
        vsub(r, h.pos, this.cg);
        this.toWorld(P, r);
        T.ground(P.x, P.z, gnd);
        const pen = gnd.h - P.y;
        if (pen <= 0) continue;
        vset(N, gnd.nx, gnd.ny, gnd.nz);
        vadd(V, this.vel, qrot(v3(), q, vcross(v3(), this.w, r)));
        const vn = vdot(V, N);
        const vt = vadds(v3(), V, N, -vn);
        const vtl = vlen(vt);
        if (gnd.water) {
          water = true;
          // water: buoyancy of the hull and strong drag
          const sub = Math.min(pen, 1.2);
          const up = this.mass * G * 0.035 * sub / 0.3;
          if (-vn > 7) this.impact(h.part, -vn, 7, 16);
          vset(fW, 0, up - c * 0.3 * vn, 0);
          if (vtl > 0.1) vadds(fW, fW, vt, -Math.min(this.mass * 6, 180 * sub * vtl * vtl) / vtl);
          if (h.prop && pen > 0.06 && this.engineAt(h.part)?.spool > 0.2) { this.damage(h.part, dt * 1.5); this.event('propstrike'); }
        } else {
          if (-vn > 2.2) this.impact(h.part, -vn, 2.2, 9);
          const Fn = Math.max(0, k * Math.min(pen, 0.5) - c * vn);
          vscale(fW, N, Fn);
          const surf = SURFACES[gnd.type] || SURFACES.grass;
          if (vtl > 0.01) vadds(fW, fW, vt, (-surf.slide * Fn * tanh(vtl / 0.3)) / vtl);
          // scraping at speed wears the parts down; a turning propeller breaks
          if (vtl > 6) this.damage(h.part, dt * (vtl - 6) * 0.012 / Math.max(0.5, h.part.T.hp));
          if (h.prop) { const e = this.engineAt(h.part); if (e && e.spool > 0.15) { this.damage(h.part, dt * 3); this.event('propstrike'); } }
          onGround = true;
        }
        vadd(F, F, fW);
        const fB = qrotInv(v3(), q, fW);
        vadd(Tq, Tq, vcross(v3(), r, fB));
      }
    }
    // ---- buildings and trees ----
    if (obst) {
      for (const h of M.hull) {
        if (!h.part.alive) continue;
        vsub(r, h.pos, this.cg);
        this.toWorld(P, r);
        const ob = T.obstacleTop(P.x, P.z);
        if (!ob || P.y > ob.top || P.y < ob.base - 1) continue;
        vadd(V, this.vel, qrot(v3(), q, vcross(v3(), this.w, r)));
        const sp = vlen(V);
        if (ob.top - P.y < 1.2 && !ob.tree) {
          // on a roof: like the ground
          const pen = ob.top - P.y;
          const Fn = Math.max(0, this.mass * G * 14 * pen - 2 * Math.sqrt(this.mass * this.mass * G * 14 / 4) * 0.6 * V.y);
          vset(fW, -0.5 * Fn * tanh(V.x / 0.3), Fn, -0.5 * Fn * tanh(V.z / 0.3));
          if (-V.y > 3) this.impact(h.part, -V.y, 2.5, 9);
        } else {
          // hitting a wall or a tree: heavy damage and the point is stopped
          if (sp > 4) { this.impact(h.part, sp, ob.tree ? 6 : 3, ob.tree ? 30 : 16); this.event(ob.tree ? 'tree' : 'building'); }
          vscale(fW, V, -this.mass * (ob.tree ? 0.4 : 3));
        }
        vadd(F, F, fW);
        vadd(Tq, Tq, vcross(v3(), r, qrotInv(v3(), q, fW)));
      }
    }
    const o = this.out;
    if (onGround && !this.out.onGround) { this.stats.touchV = this.lastVs || 0; this.event('touchdown'); }
    o.onGround = onGround; o.water = water; o.wheelsDown = wheelsDown;
    if (!onGround) this.lastVs = this.vel.y;
    if (onGround) { this.stats.onGroundT += dt; this.stats.airT = 0; } else { this.stats.airT += dt; this.stats.onGroundT = 0; }
  }

  floatForce(w, P, r, gnd, F, Tq, dt, lp) {
    // a float is sampled at three points along its length
    const q = this.q;
    const depth = 0 - P.y; // P: lowest line of the float
    if (depth <= 0) return false;
    const sub = clamp(depth / w.dia, 0, 1);
    const vol = (w.vol / 3) * sub;
    const V = vadd(v3(), this.vel, qrot(v3(), q, vcross(v3(), this.w, r)));
    const fW = v3(0, 1000 * G * vol, 0);
    // damping of the bobbing and planing drag
    fW.y -= 2600 * sub * V.y * (w.len / 3);
    const fwd = qrot(v3(), q, w.fwd); fwd.y = 0; vnorm(fwd, fwd);
    const lat = v3(-fwd.z, 0, fwd.x);
    const vf = vdot(V, fwd), vl = vdot(V, lat);
    const wet = (w.len / 3) * w.dia * sub;
    // hydrodynamic lift lets the float plane up at speed
    fW.y += 0.5 * 1000 * 0.07 * wet * vf * vf * clamp(sub * 3, 0, 1);
    vadds(fW, fW, fwd, -0.5 * 1000 * 0.0045 * wet * vf * Math.abs(vf) - 60 * sub * vf);
    vadds(fW, fW, lat, -0.5 * 1000 * 0.6 * wet * vl * Math.abs(vl) - 400 * sub * vl);
    // water rudder: steering at low speed
    if (Math.abs(vf) < 12) {
      const yawF = this.ctl.yaw * 900 * sub * clamp(Math.abs(vf) / 3, 0.2, 1) * Math.sign(vf || 1);
      const rr = vsub(v3(), vadd(v3(), w.top, rotPointLocal(w, lp)), this.cg);
      if (rr.z > 0) vadds(fW, fW, lat, -yawF);
    }
    if (-V.y > 4.5) this.impact(w.part, -V.y, 4.5, 9);
    w.onGround = true;
    w.comp = 0;
    vadd(F, F, fW);
    vadd(Tq, Tq, vcross(v3(), r, qrotInv(v3(), q, fW)));
    this.groundType = 'water';
    this.groundAirport = gnd.airport || null;
    return true;
  }

  steerAngle(w) {
    const r = w.top.z - this.cg.z;
    const sp = vlen(this.vel);
    const k = clamp(1 - (sp - 8) / 30, 0.15, 1);
    // a wheel in front turns with the pedals, a tail wheel against them
    return this.ctl.yaw * w.steer * k * (r < 0 ? 1 : -1);
  }

  engineAt(part) { return this.M.engines.find((e) => e.part === part) || null; }

  boundRadius() {
    let r = 1;
    for (const h of this.M.hull) r = Math.max(r, vlen(vsub(v3(), h.pos, this.cg)));
    for (const w of this.M.wheels) r = Math.max(r, vlen(vsub(v3(), w.top, this.cg)) + w.strut + w.r);
    return r + 0.5;
  }

  // ---------- damage ----------
  impact(part, speed, safe, broken) {
    if (speed <= safe) return;
    const d = (speed - safe) / Math.max(0.5, broken - safe) / Math.max(0.5, part.T.hp);
    this.damage(part, d);
    if (d > 0.08) this.event('impact', { part: part.id, speed });
  }
  damage(part, d) {
    if (!part.alive || d <= 0) return;
    part.hp = Math.max(0, part.hp - d);
    if (part.hp <= 0) this.breakOff(part);
  }
  event(type, data) { if (this.events.length < 50) this.events.push({ type, t: this.t, ...data }); }

  // a destroyed part falls off together with everything attached to it
  breakOff(part) {
    const M = this.M;
    const ids = [part.id];
    for (let i = 0; i < ids.length; i++) for (const p of M.parts) if (p.parent === ids[i] && p.alive) ids.push(p.id);
    for (const id of ids) M.byId.get(id).alive = false;
    this.event('detach', { ids, part: part.id });
    // keep fuel, charge, payload and engine state of what is left
    const keep = new Map();
    for (const t of M.tanks) keep.set('t' + t.part.id + t.pos.z, t.fuel);
    for (const t of M.batteries) keep.set('b' + t.part.id, t.charge);
    for (const e of M.engines) keep.set('e' + e.part.id, e.spool);
    const root = M.parts[0];
    if (!root.alive || M.cockpits.length && M.cockpits.every((c) => !c.part.alive)) { this.destroyed = true; this.wreckReason = !root.alive ? 'Der Rumpf ist zerstört.' : 'Das Cockpit ist zerstört.'; }
    collect(M);
    for (const t of M.tanks) t.fuel = keep.get('t' + t.part.id + t.pos.z) ?? 0;
    for (const t of M.batteries) t.charge = keep.get('b' + t.part.id) ?? 0;
    for (const e of M.engines) e.spool = keep.get('e' + e.part.id) ?? 0;
    distributePayload(M);
    this.radius = 0;
    this.refresh(false);
  }

  // structural limits: load factor and speed
  structural(dt, o) {
    const M = this.M;
    let glim = 99, vne = 999;
    for (const p of M.parts) if (p.alive && p.T.kind === 'wing') { glim = Math.min(glim, p.T.wing.glim); vne = Math.min(vne, p.T.wing.vne); }
    this.glim = glim; this.vne = vne;
    const n = Math.abs(o.gload);
    if (n > glim && !o.onGround) {
      const d = (n - glim) * 0.35 * dt;
      for (const p of M.parts) if (p.alive && p.T.kind === 'wing') this.damage(p, d / p.T.hp);
      this.event('overg');
    }
    if (o.ias > vne) {
      const d = (o.ias / vne - 1) * 1.6 * dt;
      for (const p of M.parts) if (p.alive && (p.T.kind === 'control' || p.T.kind === 'wing')) this.damage(p, d / p.T.hp);
      this.event('overspeed');
    }
  }

  // world transform of a part for drawing: position and quaternion of the body
  partHealth() { const h = {}; for (const p of this.M.parts) h[p.id] = p.alive ? p.hp : 0; return h; }
}

// wheel sample points (skids and floats) in design space
function rotPointLocal(w, lp) {
  if (!lp[2]) return v3();
  return vscale(v3(), w.fwd, -lp[2]);
}
function rotateAround(v, axis, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = vcross(v3(), axis, v);
  const d = vdot(axis, v);
  v.x = v.x * c + k.x * s + axis.x * d * (1 - c);
  v.y = v.y * c + k.y * s + axis.y * d * (1 - c);
  v.z = v.z * c + k.z * s + axis.z * d * (1 - c);
  return v;
}

// ---------------- numbers for the hangar ----------------
// Everything is estimated from the same strips and engines the flight model uses.
export function analyze(design, load = {}) {
  const res = { parts: design.parts.length, issues: [], level: 0 };
  if (!design.parts.length) { res.level = 2; res.issues.push({ lvl: 2, t: 'Noch keine Bauteile.' }); return res; }
  const M = buildModel(design, load);
  const mp = massProps(M);
  const m = mp.mass, W = m * G, cg = mp.cg;
  controlSigns(M, cg);
  res.mass = m; res.cg = cg;
  res.empty = M.parts.reduce((a, p) => a + p.T.mass, 0);
  res.fuelCap = M.tanks.reduce((a, t) => a + t.cap, 0);
  res.fuel = M.tanks.reduce((a, t) => a + t.fuel, 0);
  res.batCap = M.batteries.reduce((a, t) => a + t.cap, 0);
  res.cargoCap = M.cargoCap; res.seats = M.seats;
  res.cockpit = M.cockpits.length > 0;
  res.hasCamera = M.cameras.length > 0;
  res.feat = M.feat;
  // horizontal lifting surfaces
  let S = 0, clmax = 0, cl5 = 0, dLda = 0, xnum = 0;
  let main = null;
  for (const g of M.groups) if (Math.abs(g.n.y) > 0.6 && (!main || g.area > main.area)) main = g;
  let mainZ = 0, mainA = 0;
  for (const s of M.strips) if (main && s.group === main && !s.isCtrl) { mainZ += s.pos.z * s.area; mainA += s.area; }
  mainZ = mainA ? mainZ / mainA : 0;
  const mac = main ? main.area / main.span : 1;
  const deda = main ? clamp((2 * liftSlope(main.ar, 0)) / (Math.PI * main.ar), 0, 0.7) : 0;
  let flapGain = 0;
  for (const s of M.strips) {
    const ny = Math.abs(s.n.y);
    if (ny < 0.6) continue;
    if (s.isCtrl) { if (s.role === 'flap') flapGain += s.a * s.k * Math.sin(s.maxDefl) * 0.9 * s.area * 0.6; continue; }
    S += s.area * ny;
    clmax += s.area * ny * s.a * (s.stall - s.a0) * 0.92;
    cl5 += s.area * ny * s.a * (5 * DEG - s.a0);
    const tail = main && s.group !== main && s.pos.z > mainZ + 0.5 * mac;
    const eff = s.a * s.area * ny * (tail ? 1 - deda : 1) * (s.role === 'pitch' ? 1 : 1);
    dLda += eff; xnum += eff * s.pos.z;
  }
  res.wingArea = S;
  res.span = main ? main.span : 0;
  res.ar = main ? main.ar : 0;
  res.mac = mac;
  const CLmax = S > 0 ? clmax / S : 0;
  const CLmaxF = S > 0 ? (clmax + flapGain) / S : 0;
  res.clmax = CLmax;
  res.cl5 = S > 0 ? cl5 / S : 0;
  res.vs = S > 0 && CLmax > 0.1 ? Math.sqrt((2 * W) / (RHO0 * S * CLmax)) : Infinity;
  res.vsFlaps = S > 0 && CLmaxF > 0.1 ? Math.sqrt((2 * W) / (RHO0 * S * CLmaxF)) : Infinity;
  res.vto = Math.min(res.vs, res.vsFlaps) * 1.18;
  // neutral point (z, positive back) and static margin
  res.np = dLda > 0 ? xnum / dLda : 0;
  res.sm = dLda > 0 ? (res.np - cg.z) / mac - 0.03 : -1;
  // thrust
  let T0 = 0, P = 0, jetT = 0, fuelEng = 0, batEng = 0;
  const thrustAt = (V, thr = 1) => {
    let T = 0;
    for (const e of M.engines) {
      const EE = e.E;
      if (EE.type === 'jet') T += (EE.ab ? Math.max(EE.thrust, EE.thrust) : EE.thrust) * thr * (1 + 0.0007 * V) * Math.abs(vdot(e.dir, { x: 0, y: 0, z: -1 }));
      else {
        const Pp = EE.power * thr, A = Math.PI * e.propR * e.propR;
        const eta = 0.82 * (1 - 0.6 * smooth((V - 105) / 95));
        const t0 = 0.8 * Math.cbrt(2 * RHO0 * A * Pp * Pp), tv = (eta * Pp) / Math.max(V, 0.5);
        T += (1 / Math.sqrt(1 / (t0 * t0) + 1 / (tv * tv))) * Math.max(0, -e.dir.z);
      }
    }
    return T;
  };
  for (const e of M.engines) {
    if (e.E.type === 'jet') jetT += e.E.thrust; else P += e.E.power;
    if (e.E.fuel === 'battery') batEng++; else fuelEng++;
  }
  T0 = thrustAt(0);
  res.thrust = T0; res.power = P; res.jetThrust = jetT;
  res.tw = W > 0 ? T0 / W : 0;
  // drag: zero-lift drag area from parts and strips, induced drag from the main wing
  let cdA = 0;
  for (const s of M.strips) cdA += s.cd0 * s.area;
  for (const d of M.drags) {
    let k = 1;
    if (d.part.T.kind === 'gear' && d.part.T.gear.retract) k = 0.04;
    cdA += (Math.abs(d.ax[2].z) * (d.cd.zf) + Math.abs(d.ax[0].z) * d.cd.x + Math.abs(d.ax[1].z) * d.cd.y) * k + (d.cd.wet ? 0.0035 * d.cd.wet : 0);
  }
  res.cdA = cdA;
  const span = main ? main.span : 1;
  const dragAt = (V, rho = RHO0) => { const q = 0.5 * rho * V * V; return q * cdA + (S > 0 ? (W * W) / (q * Math.PI * 0.8 * span * span) : 1e9); };
  let vmax = 0, best = -1e9, vbest = 0;
  for (let V = Math.max(10, res.vs * 1.05); V < 420; V += 1) {
    const ex = thrustAt(V) - dragAt(V);
    if (ex > 0) vmax = V;
    const roc = (ex * V) / W;
    if (roc > best) { best = roc; vbest = V; }
  }
  res.vmax = vmax; res.climb = Math.max(0, best); res.vy = vbest;
  // fuel use at 70 % thrust
  let flow = 0, epow = 0;
  for (const e of M.engines) {
    const EE = e.E;
    if (EE.type === 'jet') flow += ((EE.tsfc * EE.thrust * 0.7) / 3600) * BURN;
    else if (EE.fuel === 'battery') epow += ((EE.power * 0.7) / (EE.eff || 0.92)) * BURN;
    else flow += (((EE.sfc * EE.power * 0.7) / 1000) / 3600) * BURN;
  }
  res.flow = flow;
  const tF = flow > 0 ? res.fuel / flow : Infinity;
  const tB = epow > 0 ? (res.batCap * 3.6e6) / epow : Infinity;
  res.endurance = M.engines.length ? Math.min(tF, tB) : 0;
  // cruise speed at 70 %
  let vc = 0;
  for (let V = Math.max(10, res.vs * 1.1); V < 420; V += 1) if (thrustAt(V, 0.7) > dragAt(V)) vc = V;
  res.vcruise = vc;
  res.range = res.endurance * vc;
  // take-off run: integrate along the runway with half the lift until rotation speed
  let x = 0, v = 0, tt = 0, ok = res.vto < 200;
  while (ok && v < res.vto && tt < 240) {
    const L = W * 0.6 * (v / res.vto) ** 2;
    const a = (thrustAt(v) - 0.5 * RHO0 * v * v * cdA - 0.02 * Math.max(0, W - L)) / m;
    if (a <= 0.01 && v < res.vto) { ok = false; break; }
    v += a * 0.1; x += v * 0.1; tt += 0.1;
  }
  res.toDist = ok ? x : Infinity;

  // gear and stance
  const gears = M.wheels;
  const wheels = gears.filter((w) => w.type === 'wheel');
  res.gear = gears.length;
  res.floats = gears.filter((w) => w.type === 'float').length;
  res.gearLoad = gears.reduce((a, w) => a + w.load, 0);
  // ground contact points: lowest points must hold the centre of gravity
  const pts = [];
  for (const w of gears) for (const lp of w.points) { const b = vadds(v3(), vadd(v3(), w.top, rotPointLocal(w, lp)), w.down, w.strut + w.r); pts.push(b); }
  let low = Infinity;
  for (const p of pts) low = Math.min(low, p.y);
  let hullLow = Infinity;
  for (const h of M.hull) hullLow = Math.min(hullLow, h.pos.y);
  const support = pts.filter((p) => p.y < low + 0.25);
  res.stance = 'none';
  if (support.length >= 2) {
    const zs = support.map((p) => p.z), xs = support.map((p) => p.x);
    const zmin = Math.min(...zs), zmax = Math.max(...zs), xmin = Math.min(...xs), xmax = Math.max(...xs);
    if (cg.z > zmin + 0.05 && cg.z < zmax - 0.05 && cg.x > xmin && cg.x < xmax) res.stance = 'tricycle';
    else if (cg.z <= zmin + 0.05 || cg.z >= zmax - 0.05) res.stance = 'tips';
    // tail dragger: main wheels ahead of the centre of gravity, the tail rests on a small wheel
    if (res.stance === 'tips' && hullLow > low - 0.01) res.stance = 'tips';
  }
  // propeller clearance at rest
  res.propClear = true;
  for (const e of M.engines) if (e.E.prop) {
    const bottom = e.front.y - e.propR;
    if (Number.isFinite(low) && bottom < low + 0.08 && res.stance !== 'none') res.propClear = false;
  }
  res.bellyLow = hullLow < low - 0.02;
  // directional stability: vertical surfaces behind the centre of gravity
  let vv = 0, vside = 0;
  for (const s of M.strips) if (Math.abs(s.n.x) > 0.6 && !s.isCtrl) { vv += s.a * s.area * Math.abs(s.n.x) * (s.pos.z - cg.z); vside += s.area; }
  res.vtail = S > 0 ? vv / (S * span) : 0;
  const roles = { roll: 0, pitch: 0, yaw: 0, flap: 0 };
  for (const s of M.strips) if (s.role && s.sign !== 0) roles[s.role] += s.area * (s.isCtrl ? s.k : 1);
  for (const s of M.strips) if (s.role === 'flap') roles.flap += s.area;
  res.roles = roles;
  res.engines = M.engines.length;
  res.rcs = M.rcs.length;
  const tilt = M.engines.some((e) => e.E.tilt);
  res.vtol = tilt;
  // balance left/right
  res.asym = Math.abs(cg.x);

  // ---------- rating ----------
  const I = res.issues;
  const add = (lvl, t) => I.push({ lvl, t });
  if (!res.cockpit) add(2, 'Kein Cockpit oder Pilotensitz.');
  if (!M.engines.length) add(2, 'Kein Antrieb. Ohne Motor kommt das Flugzeug nicht vom Boden.');
  if (fuelEng && !res.fuelCap) add(2, 'Ein Motor braucht Treibstoff, aber es gibt keinen Tank.');
  if (batEng && !res.batCap) add(2, 'Ein Elektromotor braucht einen Akku.');
  if (S <= 0.2) add(2, 'Keine Flügel: kein Auftrieb.');
  else if (res.vs > 85) add(2, `Viel zu wenig Flügelfläche: Abhebegeschwindigkeit über ${Math.round(res.vto * 3.6)} km/h.`);
  else if (res.vs > 52 && !tilt) add(1, `Hohe Abhebegeschwindigkeit (${Math.round(res.vto * 3.6)} km/h): braucht eine lange Piste.`);
  if (M.engines.length && S > 0.2 && !tilt) {
    if (!Number.isFinite(res.toDist)) add(2, 'Zu wenig Schub für den Start: das Flugzeug erreicht die Abhebegeschwindigkeit nicht.');
    else if (res.toDist > 2200) add(2, `Startstrecke rund ${Math.round(res.toDist)} m: länger als jede Piste.`);
    else if (res.toDist > 1100) add(1, `Lange Startstrecke: rund ${Math.round(res.toDist)} m.`);
  }
  if (tilt && res.thrust < W * 1.05) {
    const tiltT = M.engines.filter((e) => e.E.tilt).reduce((a, e) => a + e.E.thrust, 0);
    if (tiltT < W * 1.05) add(1, 'Die Schwenktriebwerke tragen das Gewicht nicht: kein Senkrechtstart möglich.');
  }
  if (S > 0.2) {
    if (!roles.pitch) add(2, 'Kein Höhenruder: die Nase lässt sich nicht heben.');
    if (res.sm < -0.02) add(res.feat.fbw ? 1 : 2, `Schwerpunkt hinter dem Neutralpunkt: instabil um die Querachse${res.feat.fbw ? ' (der Fly-by-Wire-Rechner gleicht aus)' : ''}.`);
    else if (res.sm < 0.04) add(1, 'Sehr knappe Längsstabilität: reagiert nervös.');
    else if (res.sm > 0.45) add(1, 'Stark kopflastig: das Höhenruder muss viel arbeiten.');
    if (!roles.roll) add(1, 'Keine Querruder: Kurven nur mit dem Seitenruder.');
    if (res.vtail < 0.006) add(res.vtail < 0.001 ? 2 : 1, res.vtail < 0.001 ? 'Keine Seitenflosse hinter dem Schwerpunkt: das Flugzeug dreht sich quer zur Flugrichtung.' : 'Kleine Seitenflosse: das Flugzeug pendelt um die Hochachse.');
    if (!roles.yaw) add(1, 'Kein Seitenruder.');
  }
  if (!gears.length && !res.bellyLow) add(2, 'Kein Fahrwerk.');
  else if (!gears.length) add(2, 'Kein Fahrwerk: das Flugzeug liegt auf dem Bauch.');
  else if (res.floats === 0) {
    if (res.stance === 'none') add(2, 'Das Fahrwerk steht nicht stabil: mindestens zwei Räder nebeneinander und eines vorne oder hinten.');
    if (res.bellyLow) add(2, 'Der Rumpf hängt tiefer als die Räder.');
    if (!res.propClear) add(2, 'Der Propeller berührt den Boden: Fahrwerk höher oder Motor höher setzen.');
    if (res.gearLoad < m * 0.95) add(1, 'Das Fahrwerk ist für dieses Gewicht zu schwach.');
  }
  if (res.asym > 0.18) add(1, 'Der Schwerpunkt liegt seitlich: das Flugzeug hängt auf eine Seite.');
  if (M.overload) add(1, 'Die Ladung passt nicht vollständig ins Flugzeug.');
  res.level = I.reduce((a, i) => Math.max(a, i.lvl), 0);
  res.verdict = ['Voraussichtlich stabil und flugfähig', 'Flugfähig, aber schwierig', 'Wahrscheinlich nicht flugfähig'][res.level];
  return res;
}
