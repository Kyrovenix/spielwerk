// Small vector math without three.js, so the design and flight model also run in tests
// outside the browser. Vectors are plain {x, y, z} objects, quaternions {x, y, z, w},
// 3x3 matrices arrays of 9 numbers in row-major order.

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const vset = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
export const vcopy = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const vclone = (a) => ({ x: a.x, y: a.y, z: a.z });
export const vadd = (o, a, b) => { o.x = a.x + b.x; o.y = a.y + b.y; o.z = a.z + b.z; return o; };
export const vsub = (o, a, b) => { o.x = a.x - b.x; o.y = a.y - b.y; o.z = a.z - b.z; return o; };
export const vscale = (o, a, s) => { o.x = a.x * s; o.y = a.y * s; o.z = a.z * s; return o; };
export const vadds = (o, a, b, s) => { o.x = a.x + b.x * s; o.y = a.y + b.y * s; o.z = a.z + b.z * s; return o; };
export const vdot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const vlen = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
export const vlen2 = (a) => a.x * a.x + a.y * a.y + a.z * a.z;
export const vdist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export function vcross(o, a, b) {
  const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x;
  o.x = x; o.y = y; o.z = z; return o;
}
export function vnorm(o, a) {
  const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  if (l > 1e-12) { o.x = a.x / l; o.y = a.y / l; o.z = a.z / l; } else { o.x = 0; o.y = 0; o.z = 0; }
  return o;
}
export const vlerp = (o, a, b, t) => { o.x = a.x + (b.x - a.x) * t; o.y = a.y + (b.y - a.y) * t; o.z = a.z + (b.z - a.z) * t; return o; };

// quaternions
export const q4 = (x = 0, y = 0, z = 0, w = 1) => ({ x, y, z, w });
export const qcopy = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; o.w = a.w; return o; };
export function qmul(o, a, b) {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  o.x = x; o.y = y; o.z = z; o.w = w; return o;
}
export function qnorm(o, a) {
  const l = Math.hypot(a.x, a.y, a.z, a.w) || 1;
  o.x = a.x / l; o.y = a.y / l; o.z = a.z / l; o.w = a.w / l; return o;
}
export function qaxis(o, ax, ay, az, ang) {
  const h = ang / 2, s = Math.sin(h), l = Math.hypot(ax, ay, az) || 1;
  o.x = (ax / l) * s; o.y = (ay / l) * s; o.z = (az / l) * s; o.w = Math.cos(h); return o;
}
export const qconj = (o, a) => { o.x = -a.x; o.y = -a.y; o.z = -a.z; o.w = a.w; return o; };
// rotate vector v by quaternion q
export function qrot(o, q, v) {
  const x = v.x, y = v.y, z = v.z;
  const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
  o.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y;
  o.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z;
  o.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
  return o;
}
// inverse rotation
export function qrotInv(o, q, v) {
  const c = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
  return qrot(o, c, v);
}
// integrate orientation with body angular velocity w (rad/s) over dt
export function qintegrate(q, w, dt) {
  const hx = w.x * dt * 0.5, hy = w.y * dt * 0.5, hz = w.z * dt * 0.5;
  const x = q.x, y = q.y, z = q.z, ww = q.w;
  q.x += ww * hx + y * hz - z * hy;
  q.y += ww * hy + z * hx - x * hz;
  q.z += ww * hz + x * hy - y * hx;
  q.w += -x * hx - y * hy - z * hz;
  return qnorm(q, q);
}
// rotation matrix (row-major 3x3) from quaternion
export function qmat(q, m = new Array(9)) {
  const { x, y, z, w } = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  m[0] = 1 - (yy + zz); m[1] = xy - wz; m[2] = xz + wy;
  m[3] = xy + wz; m[4] = 1 - (xx + zz); m[5] = yz - wx;
  m[6] = xz - wy; m[7] = yz + wx; m[8] = 1 - (xx + yy);
  return m;
}
export function qfromMat(m, o = q4()) {
  const tr = m[0] + m[4] + m[8];
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    o.w = 0.25 / s; o.x = (m[7] - m[5]) * s; o.y = (m[2] - m[6]) * s; o.z = (m[3] - m[1]) * s;
  } else if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
    o.w = (m[7] - m[5]) / s; o.x = 0.25 * s; o.y = (m[1] + m[3]) / s; o.z = (m[2] + m[6]) / s;
  } else if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
    o.w = (m[2] - m[6]) / s; o.x = (m[1] + m[3]) / s; o.y = 0.25 * s; o.z = (m[5] + m[7]) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
    o.w = (m[3] - m[1]) / s; o.x = (m[2] + m[6]) / s; o.y = (m[5] + m[7]) / s; o.z = 0.25 * s;
  }
  return qnorm(o, o);
}
// quaternion from yaw (about Y), pitch (about X), roll (about Z) applied in order Y, X, Z
export function qeuler(o, yaw, pitch, roll) {
  const a = qaxis(q4(), 0, 1, 0, yaw), b = qaxis(q4(), 1, 0, 0, pitch), c = qaxis(q4(), 0, 0, 1, roll);
  qmul(o, a, b); return qmul(o, o, c);
}

// 3x3 matrices
export const m3mulv = (o, m, v) => {
  const x = m[0] * v.x + m[1] * v.y + m[2] * v.z, y = m[3] * v.x + m[4] * v.y + m[5] * v.z, z = m[6] * v.x + m[7] * v.y + m[8] * v.z;
  o.x = x; o.y = y; o.z = z; return o;
};
export function m3inv(m, o = new Array(9)) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  let det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) det = 1e-12;
  const k = 1 / det;
  o[0] = A * k; o[1] = -(b * i - c * h) * k; o[2] = (b * f - c * e) * k;
  o[3] = B * k; o[4] = (a * i - c * g) * k; o[5] = -(a * f - c * d) * k;
  o[6] = C * k; o[7] = -(a * h - b * g) * k; o[8] = (a * e - b * d) * k;
  return o;
}
export function m3mul(a, b, o = new Array(9)) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  for (let k = 0; k < 9; k++) o[k] = r[k];
  return o;
}
export const m3T = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

// 4x4 affine transforms as { r: 3x3 (may include the mirror), t: {x,y,z} }
export function xform(p, q, mirror) {
  const r = qmat(q);
  if (mirror) { r[0] = -r[0]; r[3] = -r[3]; r[6] = -r[6]; } // local X flipped before rotation
  return { r, t: vclone(p) };
}
export const xpoint = (o, X, v) => { m3mulv(o, X.r, v); o.x += X.t.x; o.y += X.t.y; o.z += X.t.z; return o; };
export const xdir = (o, X, v) => m3mulv(o, X.r, v);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const DEG = Math.PI / 180;

// seeded random numbers
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
