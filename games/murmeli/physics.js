// Collision for Murmeli: the level is made of oriented boxes and upright cylinders. The
// hero is two spheres (feet and head). Spheres are pushed out of shapes along the contact
// normal; walkable contacts push straight up, so the hero does not slide down slopes.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _l = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3();

export class Collider {
  // kind: 'box' (h = half extents) or 'cyl' (r = radius, hh = half height, upright in local space)
  constructor(kind, o = {}) {
    this.kind = kind;
    this.c = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.qi = new THREE.Quaternion();
    this.h = new THREE.Vector3();
    this.r = 0;
    this.hh = 0;
    this.br = 0; // bounding radius
    this.surf = o.surf || 'rock';
    this.obj = o.obj || null; // moving owner (platform, pad …)
    this.solid = o.solid !== false;
    this.hazard = !!o.hazard;
    this.on = true;
  }

  static box(cx, cy, cz, hx, hy, hz, q, o) {
    const c = new Collider('box', o);
    c.c.set(cx, cy, cz);
    c.h.set(hx, hy, hz);
    if (q) c.setQ(q);
    c.br = c.h.length();
    return c;
  }

  static cyl(cx, cy, cz, r, hh, q, o) {
    const c = new Collider('cyl', o);
    c.c.set(cx, cy, cz);
    c.r = r;
    c.hh = hh;
    if (q) c.setQ(q);
    c.br = Math.hypot(r, hh);
    return c;
  }

  setQ(q) { this.q.copy(q); this.qi.copy(q).invert(); }

  // world-space bounding box, for broad checks and the shadow camera
  aabb(out) {
    const e = this.br;
    out.min.set(this.c.x - e, this.c.y - e, this.c.z - e);
    out.max.set(this.c.x + e, this.c.y + e, this.c.z + e);
    return out;
  }
}

// Sphere (p, r) against one collider. On contact fills out.depth and the world normal
// out.nx/ny/nz (pointing from the shape to the sphere) and returns true.
export function sphereHit(col, p, r, out) {
  _l.subVectors(p, col.c);
  const reach = col.br + r;
  if (_l.x * _l.x + _l.y * _l.y + _l.z * _l.z > reach * reach) return false;
  _l.applyQuaternion(col.qi);
  if (col.kind === 'box') {
    const h = col.h;
    const cx = clamp(_l.x, -h.x, h.x), cy = clamp(_l.y, -h.y, h.y), cz = clamp(_l.z, -h.z, h.z);
    const dx = _l.x - cx, dy = _l.y - cy, dz = _l.z - cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > 1e-10) {
      if (d2 >= r * r) return false;
      const d = Math.sqrt(d2);
      _n.set(dx / d, dy / d, dz / d);
      out.depth = r - d;
    } else {
      // centre inside the box: leave through the nearest face
      const px = h.x - Math.abs(_l.x), py = h.y - Math.abs(_l.y), pz = h.z - Math.abs(_l.z);
      if (py <= px && py <= pz) { _n.set(0, _l.y >= 0 ? 1 : -1, 0); out.depth = py + r; }
      else if (px <= pz) { _n.set(_l.x >= 0 ? 1 : -1, 0, 0); out.depth = px + r; }
      else { _n.set(0, 0, _l.z >= 0 ? 1 : -1); out.depth = pz + r; }
    }
  } else {
    const R = col.r, hh = col.hh;
    const rad = Math.hypot(_l.x, _l.z);
    if (rad <= R && Math.abs(_l.y) <= hh) {
      const side = R - rad, cap = hh - Math.abs(_l.y);
      if (cap <= side || rad < 1e-6) { _n.set(0, _l.y >= 0 ? 1 : -1, 0); out.depth = cap + r; }
      else { _n.set(_l.x / rad, 0, _l.z / rad); out.depth = side + r; }
    } else {
      const k = rad > R ? R / rad : 1;
      const cx = _l.x * k, cz = _l.z * k, cy = clamp(_l.y, -hh, hh);
      const dx = _l.x - cx, dy = _l.y - cy, dz = _l.z - cz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r * r || d2 < 1e-12) return false;
      const d = Math.sqrt(d2);
      _n.set(dx / d, dy / d, dz / d);
      out.depth = r - d;
    }
  }
  _n.applyQuaternion(col.q);
  out.nx = _n.x; out.ny = _n.y; out.nz = _n.z;
  out.col = col;
  return true;
}

// Ray (origin o, unit direction d) against one collider: distance or -1.
export function rayHit(col, o, d, tmax) {
  _l.subVectors(o, col.c);
  // quick reject with the bounding sphere
  const b = _l.dot(d), c2 = _l.lengthSq() - col.br * col.br;
  if (c2 > 0 && b > 0) return -1;
  if (b * b - c2 < 0) return -1;
  _l.applyQuaternion(col.qi);
  _d.copy(d).applyQuaternion(col.qi);
  if (col.kind === 'box') {
    let t0 = 0, t1 = tmax;
    for (let a = 0; a < 3; a++) {
      const oa = a === 0 ? _l.x : a === 1 ? _l.y : _l.z, da = a === 0 ? _d.x : a === 1 ? _d.y : _d.z;
      const ha = a === 0 ? col.h.x : a === 1 ? col.h.y : col.h.z;
      if (Math.abs(da) < 1e-9) { if (oa < -ha || oa > ha) return -1; continue; }
      let tn = (-ha - oa) / da, tf = (ha - oa) / da;
      if (tn > tf) { const t = tn; tn = tf; tf = t; }
      if (tn > t0) t0 = tn;
      if (tf < t1) t1 = tf;
      if (t0 > t1) return -1;
    }
    return t0;
  }
  // upright cylinder: side, then the caps
  let best = -1;
  const R = col.r, hh = col.hh;
  const A = _d.x * _d.x + _d.z * _d.z, B = 2 * (_l.x * _d.x + _l.z * _d.z), C = _l.x * _l.x + _l.z * _l.z - R * R;
  if (C <= 0 && Math.abs(_l.y) <= hh) return 0;
  if (A > 1e-9) {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / (2 * A);
      if (t >= 0 && t <= tmax && Math.abs(_l.y + _d.y * t) <= hh) best = t;
    }
  }
  if (Math.abs(_d.y) > 1e-9) {
    for (const yc of [hh, -hh]) {
      const t = (yc - _l.y) / _d.y;
      if (t < 0 || t > tmax || (best >= 0 && t >= best)) continue;
      const x = _l.x + _d.x * t, z = _l.z + _d.z * t;
      if (x * x + z * z <= R * R) best = t;
    }
  }
  return best;
}

// All colliders of a level, with ray and sphere queries.
export class Space {
  constructor() { this.list = []; }
  add(c) { this.list.push(c); return c; }

  // nearest solid hit along the ray: {t, col} or null
  ray(o, d, tmax, out = {}, filter = null) {
    let best = tmax, hit = null;
    for (const c of this.list) {
      if (!c.on || !c.solid || (filter && !filter(c))) continue;
      const t = rayHit(c, o, d, best);
      if (t >= 0 && t < best) { best = t; hit = c; }
    }
    if (!hit) return null;
    out.t = best;
    out.col = hit;
    return out;
  }
}
