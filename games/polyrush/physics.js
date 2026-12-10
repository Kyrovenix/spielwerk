import * as THREE from 'three';
import { DT, SURF, CT, clamp, lerp, approach } from './common.js';
import { obstacleParts, obstacleRadius } from './obstacles.js';

// Arcade car: glued to the road by a ray, released when the road can no longer
// hold it (loop tops at low speed, crests at high speed), free flight otherwise.
export const P = {
  G: 20, rideH: 0.6, vmax: 70, accel: 18, brake: 36, revMax: 16, revAccel: 12, coast: 1.6,
  airDrag: 0.00045, overDrag: 0.45, stick: 8, boostAccel: 48, boostMax: 108, jump: 17,
};

// Per surface: lateral grip (m/s²), engine and brake factor, steering factor, rolling drag.
export const SURFP = [
  { grip: 72, acc: 1, brake: 1, yaw: 1, drag: 0 },
  { grip: 7, acc: 0.42, brake: 0.3, yaw: 0.85, drag: 0 },
  { grip: 42, acc: 0.6, brake: 0.8, yaw: 0.9, drag: 0.28 },
  { grip: 72, acc: 1, brake: 1, yaw: 1, drag: 0 },
  { grip: 72, acc: 1, brake: 1, yaw: 1, drag: 0 },
];

// Collision spheres in car space: [right, up, forward].
const SPH = [[-0.45, 0, 1.25], [0.45, 0, 1.25], [-0.45, 0, -1.25], [0.45, 0, -1.25]];
const SR = 0.55, REST = 0.12;

const V = () => new THREE.Vector3();
const _r = V(), _n = V(), _t = V(), _a = V(), _b = V();
const _bx = V(), _by = V(), _bz = V();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qy = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, surf: 0, type: 0, tri: -1 };
const cpt = [0, 0, 0];
const partsA = [], partsB = [];

// Maximum yaw rate (rad/s) at a given forward speed.
export const yawLimit = (v) => lerp(2.6, 1.45, clamp(v / P.vmax, 0, 1));

export function basisQuat(f, u, out) {
  _bx.crossVectors(f, u).normalize();
  _by.copy(u);
  _bz.copy(f).negate();
  _m.makeBasis(_bx, _by, _bz);
  return out.setFromRotationMatrix(_m);
}

export class Car {
  constructor(track) {
    this.track = track;
    this.world = track.world;
    this.p = V(); this.v = V(); this.f = V(); this.u = V();
    this.prevP = V(); this.prevN = V(); this.contactN = V();
    this.cand = [];
    this.reset(track.startPose);
  }

  reset(pose) {
    this.p.fromArray(pose.p);
    this.f.fromArray(pose.F);
    this.u.fromArray(pose.U);
    this.v.set(0, 0, 0);
    this.grounded = false; this.airTime = 0; this.kappa = 0; this.hasPrevN = false;
    this.detach = 0; this.cool = 0; this.steer = 0; this.slip = 0; this.surf = 0; this.boostT = 0; this.stuckT = 0;
    const u = this.u;
    if (this.world.raycast(this.p.x + u.x * 2, this.p.y + u.y * 2, this.p.z + u.z * 2, -u.x, -u.y, -u.z, 6, CT.ROAD, hit)) {
      this.u.set(hit.nx, hit.ny, hit.nz);
      this.p.set(hit.x, hit.y, hit.z).addScaledVector(this.u, P.rideH);
      this.grounded = true;
    }
    this.ortho();
    this.prevP.copy(this.p);
  }

  ortho() {
    this.f.addScaledVector(this.u, -this.f.dot(this.u));
    if (this.f.lengthSq() < 1e-6) {
      this.f.set(1, 0, 0).cross(this.u);
      if (this.f.lengthSq() < 1e-6) this.f.set(0, 0, 1).cross(this.u);
    }
    this.f.normalize();
  }

  getState() {
    return {
      p: this.p.toArray(), v: this.v.toArray(), f: this.f.toArray(), u: this.u.toArray(),
      g: this.grounded, at: this.airTime, k: this.kappa, pn: this.hasPrevN ? this.prevN.toArray() : null,
      d: this.detach, c: this.cool, st: this.steer, b: this.boostT,
    };
  }

  setState(s) {
    this.p.fromArray(s.p); this.v.fromArray(s.v); this.f.fromArray(s.f); this.u.fromArray(s.u);
    this.grounded = s.g; this.airTime = s.at; this.kappa = s.k;
    this.hasPrevN = !!s.pn;
    if (s.pn) this.prevN.fromArray(s.pn);
    this.detach = s.d; this.cool = s.c; this.steer = s.st; this.boostT = s.b; this.stuckT = 0;
    this.prevP.copy(this.p);
  }

  quat(out) { return basisQuat(this.f, this.u, out); }

  step(inp, t, obstacles, ev) {
    const p = this.p, v = this.v, u = this.u;
    this.prevP.copy(p);
    const tgt = clamp(inp.steer || 0, -1, 1);
    const rate = tgt === 0 || Math.sign(tgt) !== Math.sign(this.steer) ? 9 : 5.5;
    this.steer = approach(this.steer, tgt, rate * DT);
    if (this.cool > 0) this.cool -= DT;
    if (this.boostT > 0) this.boostT -= DT;

    let h = null;
    const ox = p.x + u.x * 0.6, oy = p.y + u.y * 0.6, oz = p.z + u.z * 0.6;
    if (this.grounded) {
      h = this.world.raycast(ox, oy, oz, -u.x, -u.y, -u.z, 0.6 + P.rideH + 0.9, CT.ROAD, hit);
      if (!h || h.nx * u.x + h.ny * u.y + h.nz * u.z < 0.5) { this.grounded = false; this.hasPrevN = false; h = null; }
    } else if (this.cool <= 0) {
      const into = Math.max(0, -v.dot(u));
      h = this.world.raycast(ox, oy, oz, -u.x, -u.y, -u.z, 0.6 + P.rideH + 0.12 + into * DT * 1.5, CT.ROAD, hit);
      if (h) {
        _n.set(h.nx, h.ny, h.nz);
        if (_n.dot(u) > 0.35 && v.dot(_n) < 4) {
          const vn = v.dot(_n);
          if (vn < 0) {
            v.addScaledVector(_n, -vn);
            if (-vn > 6) ev.push({ type: 'land', s: -vn });
          }
          this.grounded = true; this.hasPrevN = false; this.kappa = 0; this.detach = 0; this.airTime = 0;
        } else h = null;
      }
    }
    if (this.grounded && h) this.ground(h, inp, ev);
    else this.air();
    p.addScaledVector(v, DT);
    this.collide(obstacles, t, ev);
  }

  ground(h, inp, ev) {
    const p = this.p, v = this.v, f = this.f, u = this.u, G = P.G;
    const n = _n.set(h.nx, h.ny, h.nz);
    const S = SURFP[h.surf];
    this.surf = h.surf;
    this.airTime = 0;

    // Snap to the surface and turn the velocity into the new tangent plane (keeping speed).
    const sp0 = v.length();
    p.set(h.x, h.y, h.z).addScaledVector(n, P.rideH);
    const vn0 = v.dot(n);
    v.addScaledVector(n, -vn0);
    const lt = v.length();
    if (lt > 1e-4 && Math.abs(vn0) < 0.35 * sp0) v.multiplyScalar(sp0 / lt);
    u.copy(n);
    this.ortho();

    const spd = v.length();
    if (this.hasPrevN && spd > 1) {
      const k = -((n.x - this.prevN.x) * v.x + (n.y - this.prevN.y) * v.y + (n.z - this.prevN.z) * v.z) / spd / (spd * DT);
      this.kappa += (k - this.kappa) * 0.35;
    } else this.kappa = 0;
    this.prevN.copy(n);
    this.hasPrevN = true;

    let fs = v.dot(f);
    const yawMax = yawLimit(Math.abs(fs)) * S.yaw;
    const yr = -this.steer * yawMax * clamp(Math.abs(fs) / 5, 0, 1) * (fs < -0.5 ? -1 : 1);
    if (yr !== 0) {
      const a = yr * DT;
      _t.crossVectors(n, f);
      f.multiplyScalar(Math.cos(a)).addScaledVector(_t, Math.sin(a)).normalize();
    }
    const r = _r.crossVectors(f, n);

    const gn = G * n.y;
    v.x += n.x * gn * DT;
    v.y += (-G + n.y * gn) * DT;
    v.z += n.z * gn * DT;

    // Analog pedals (0..1). Both fully pressed = coast, as on the keyboard.
    const thr = clamp(+inp.throttle || 0, 0, 1), brk = clamp(+inp.brake || 0, 0, 1);
    const both = thr > 0.5 && brk > 0.5;
    fs = v.dot(f);
    if (!both && thr > 0.02 && thr >= brk) {
      if (fs < -0.5) v.addScaledVector(f, Math.min(-fs, P.brake * S.brake * thr * DT));
      else v.addScaledVector(f, P.accel * S.acc * thr * Math.max(0, 1 - (fs / P.vmax) ** 2) * DT);
    } else if (!both && brk > 0.02) {
      if (fs > 0.5) v.addScaledVector(f, -Math.min(fs, P.brake * S.brake * brk * DT));
      else if (fs > -P.revMax) v.addScaledVector(f, -P.revAccel * S.acc * brk * DT);
    } else if (fs !== 0) {
      v.addScaledVector(f, -Math.sign(fs) * Math.min(Math.abs(fs), P.coast * DT));
    }

    const sp = v.length();
    if (sp > 0.01) {
      const dec = P.airDrag * sp * sp + S.drag * sp + (sp > P.vmax ? P.overDrag * (sp - P.vmax) : 0);
      v.multiplyScalar(Math.max(0, 1 - (dec * DT) / sp));
    }
    if (h.surf === SURF.boost) {
      if (v.dot(f) < P.boostMax) v.addScaledVector(f, P.boostAccel * DT);
      if (this.boostT <= 0) ev.push({ type: 'boost' });
      this.boostT = 0.6;
    }

    const lat = v.dot(r);
    this.slip = Math.abs(lat);
    const md = S.grip * DT;
    v.addScaledVector(r, -clamp(lat, -md, md));

    if (h.surf === SURF.jump) {
      v.addScaledVector(n, P.jump - v.dot(n));
      this.grounded = false; this.hasPrevN = false; this.cool = 0.2;
      ev.push({ type: 'jump' });
      return;
    }

    // Normal force per mass: centripetal from the road's bend plus gravity into the road.
    // Magnetic road (wallrides) never lets go.
    const N = sp * sp * this.kappa + gn;
    if (!(h.flags & 1) && N < -P.stick) {
      if (++this.detach >= 3) { this.grounded = false; this.hasPrevN = false; this.cool = 0.12; }
    } else this.detach = 0;
  }

  air() {
    const v = this.v, f = this.f, u = this.u;
    this.airTime += DT;
    this.slip = 0;
    v.y -= P.G * DT;
    const sp = v.length();
    if (sp > 0.01) {
      const dec = P.airDrag * sp * sp + (sp > P.vmax ? P.overDrag * 0.5 * (sp - P.vmax) : 0);
      v.multiplyScalar(Math.max(0, 1 - (dec * DT) / sp));
    }
    const q = basisQuat(f, u, _q);
    if (this.steer) {
      _qy.setFromAxisAngle(UP, -this.steer * 1.6 * DT);
      q.premultiply(_qy);
    }
    _a.set(0, 0, -1).applyQuaternion(q);
    if (sp > 6 && v.dot(_a) > 0.3 * sp) _b.set(v.x, v.y * 0.5, v.z).normalize();
    else _b.copy(_a);
    _t.copy(UP).addScaledVector(_b, -_b.y);
    if (_t.lengthSq() > 1e-4) {
      _t.normalize();
      basisQuat(_b, _t, _qt);
      q.rotateTowards(_qt, 2.2 * DT);
    }
    f.set(0, 0, -1).applyQuaternion(q);
    u.set(0, 1, 0).applyQuaternion(q);
  }

  collide(obstacles, t, ev) {
    const p = this.p, v = this.v, f = this.f, u = this.u, w = this.world;
    const r = _r.crossVectors(f, u);
    const mask = CT.WALL | CT.SOLID | (this.grounded ? 0 : CT.ROAD);
    const cand = w.gather(p.x - 2.2, p.y - 2.2, p.z - 2.2, p.x + 2.2, p.y + 2.2, p.z + 2.2, this.cand);
    const B = w.B, T = w.T, NN = w.N;
    let roadTouch = false, maxImpact = 0;
    for (let it = 0; it < 2; it++) {
      for (let si = 0; si < 4; si++) {
        const s = SPH[si];
        let cx = p.x + r.x * s[0] + u.x * s[1] + f.x * s[2];
        let cy = p.y + r.y * s[0] + u.y * s[1] + f.y * s[2];
        let cz = p.z + r.z * s[0] + u.z * s[1] + f.z * s[2];
        for (let k = 0; k < cand.length; k++) {
          const i = cand[k], ty = T[i];
          if (!(ty & mask)) continue;
          const o = i * 6;
          if (cx + SR < B[o] || cx - SR > B[o + 3] || cy + SR < B[o + 1] || cy - SR > B[o + 4] || cz + SR < B[o + 2] || cz - SR > B[o + 5]) continue;
          w.closest(cx, cy, cz, i, cpt);
          let nx = cx - cpt[0], ny = cy - cpt[1], nz = cz - cpt[2];
          const d2 = nx * nx + ny * ny + nz * nz;
          if (d2 >= SR * SR) continue;
          let d = Math.sqrt(d2);
          if (d < 1e-5) { nx = NN[i * 9]; ny = NN[i * 9 + 1]; nz = NN[i * 9 + 2]; d = 0; }
          else { nx /= d; ny /= d; nz /= d; }
          let pen = SR - d;
          if (this.grounded) {
            const dn = nx * u.x + ny * u.y + nz * u.z;
            if (dn > 0.7) continue;
            nx -= u.x * dn; ny -= u.y * dn; nz -= u.z * dn;
            const l = Math.hypot(nx, ny, nz);
            if (l < 1e-3) continue;
            nx /= l; ny /= l; nz /= l;
          }
          if (ty === CT.ROAD) { roadTouch = true; this.contactN.set(nx, ny, nz); }
          p.x += nx * pen; p.y += ny * pen; p.z += nz * pen;
          cx += nx * pen; cy += ny * pen; cz += nz * pen;
          const vn = v.x * nx + v.y * ny + v.z * nz;
          if (vn < 0) {
            v.x -= nx * vn * (1 + REST); v.y -= ny * vn * (1 + REST); v.z -= nz * vn * (1 + REST);
            v.multiplyScalar(1 - Math.min(0.2, -vn * 0.006));
            if (-vn > maxImpact) maxImpact = -vn;
          }
        }
      }
    }

    if (obstacles && obstacles.length) {
      for (const ob of obstacles) {
        const rad = ob._rad ?? (ob._rad = obstacleRadius(ob));
        const dx = p.x - ob.p[0], dy = p.y - ob.p[1], dz = p.z - ob.p[2];
        if (dx * dx + dy * dy + dz * dz > (rad + 3) * (rad + 3)) continue;
        obstacleParts(ob, t, partsA);
        obstacleParts(ob, t - DT, partsB);
        for (let k = 0; k < partsA.length; k++) maxImpact = Math.max(maxImpact, this.boxCollide(partsA[k], partsB[k], r));
      }
    }

    if (maxImpact > 4) ev.push({ type: 'hit', s: maxImpact });

    if (!this.grounded && roadTouch && v.lengthSq() < 16) {
      this.stuckT += DT;
      if (this.stuckT > 0.6) {
        this.u.copy(this.contactN);
        this.ortho();
        this.cool = 0;
        this.stuckT = 0;
      }
    } else this.stuckT = 0;
  }

  boxCollide(A, Bp, r) {
    const p = this.p, v = this.v, f = this.f, u = this.u;
    let impact = 0;
    for (let si = 0; si < 4; si++) {
      const s = SPH[si];
      const cx = p.x + r.x * s[0] + u.x * s[1] + f.x * s[2];
      const cy = p.y + r.y * s[0] + u.y * s[1] + f.y * s[2];
      const cz = p.z + r.z * s[0] + u.z * s[1] + f.z * s[2];
      const dx = cx - A.c[0], dy = cy - A.c[1], dz = cz - A.c[2];
      const lx = dx * A.ax[0] + dy * A.ax[1] + dz * A.ax[2];
      const ly = dx * A.ay[0] + dy * A.ay[1] + dz * A.ay[2];
      const lz = dx * A.az[0] + dy * A.az[1] + dz * A.az[2];
      const hx = A.h[0], hy = A.h[1], hz = A.h[2];
      if (Math.abs(lx) > hx + SR || Math.abs(ly) > hy + SR || Math.abs(lz) > hz + SR) continue;
      const qx = clamp(lx, -hx, hx), qy = clamp(ly, -hy, hy), qz = clamp(lz, -hz, hz);
      const wx = A.c[0] + A.ax[0] * qx + A.ay[0] * qy + A.az[0] * qz;
      const wy = A.c[1] + A.ax[1] * qx + A.ay[1] * qy + A.az[1] * qz;
      const wz = A.c[2] + A.ax[2] * qx + A.ay[2] * qy + A.az[2] * qz;
      let nx = cx - wx, ny = cy - wy, nz = cz - wz;
      const d = Math.hypot(nx, ny, nz);
      let pen;
      if (d < 1e-5) {
        const ox = hx - Math.abs(lx), oy = hy - Math.abs(ly), oz = hz - Math.abs(lz);
        let ax = A.ax, sg = Math.sign(lx) || 1, m = ox;
        if (oy < m) { ax = A.ay; sg = Math.sign(ly) || 1; m = oy; }
        if (oz < m) { ax = A.az; sg = Math.sign(lz) || 1; m = oz; }
        nx = ax[0] * sg; ny = ax[1] * sg; nz = ax[2] * sg;
        pen = m + SR;
      } else {
        if (d >= SR) continue;
        nx /= d; ny /= d; nz /= d;
        pen = SR - d;
      }
      const px0 = Bp.c[0] + Bp.ax[0] * qx + Bp.ay[0] * qy + Bp.az[0] * qz;
      const py0 = Bp.c[1] + Bp.ax[1] * qx + Bp.ay[1] * qy + Bp.az[1] * qz;
      const pz0 = Bp.c[2] + Bp.ax[2] * qx + Bp.ay[2] * qy + Bp.az[2] * qz;
      const bvx = (wx - px0) / DT, bvy = (wy - py0) / DT, bvz = (wz - pz0) / DT;
      p.x += nx * pen; p.y += ny * pen; p.z += nz * pen;
      const rel = (v.x - bvx) * nx + (v.y - bvy) * ny + (v.z - bvz) * nz;
      if (rel < 0) {
        v.x -= nx * rel * 1.35; v.y -= ny * rel * 1.35; v.z -= nz * rel * 1.35;
        impact = Math.max(impact, -rel);
      }
    }
    return impact;
  }
}
