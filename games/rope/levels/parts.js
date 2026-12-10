// Building blocks for the level data: small functions that return plain level objects, so the
// worlds read like a construction kit. Units: 1 = 1 dm.

// Kugli hanging from an anchor. ids: ball `id`, rope `${id}r`, anchor `${id}a`
export const hang = (id, ax, ay, len, o = {}) => [
  { t: 'anchor', id: `${id}a`, x: ax, y: ay },
  { t: 'ball', id, x: ax, y: ay - len, main: true, ...o },
  { t: 'rope', id: `${id}r`, a: `${id}a`, b: id },
];

// a weight (crate) hanging from an anchor at (x, ay), its top `drop` below the anchor
export const weight = (id, x, ay, drop, mat = 'stone', size = 0.9) => [
  { t: 'anchor', id: `${id}a`, x, y: ay },
  { t: 'crate', id, x, y: ay - drop - size / 2, w: size, h: size, mat },
  { t: 'rope', id: `${id}r`, a: `${id}a`, b: { id, p: [0, size / 2] } },
];

// A drawbridge: a plank standing on the hinge (px, py), leaning slightly to the side it falls
// to (dir 1 = right, -1 = left), held by a rope from its top to the anchor (ax, ay).
// Cut `${id}r` and it falls flat. Its top surface lies at py + 0.15 once it is down.
// down: the angle it turns to (1.6 lets its far end dip slightly; π/2 lies exactly level)
export const drawbridge = (id, px, py, len, dir, ax, ay, mat = 'wood', down = 1.6) => {
  const lean = 0.2;
  return [
    { t: 'plank', id, x: px + dir * Math.sin(lean) * len / 2, y: py + Math.cos(lean) * len / 2, w: 0.3, h: len, a: -dir * lean, pivot: [px, py], limit: dir > 0 ? [-down, 0] : [0, down], mat },
    { t: 'anchor', id: `${id}a`, x: ax, y: ay },
    { t: 'rope', id: `${id}r`, a: `${id}a`, b: { id, p: [0, len / 2 - 0.1] } },
  ];
};

// A switch flap: a plank hinged at (px, py), reaching out to the right (side 1) or left (-1)
// at angle `up` (radians, measured as the plank's tilt), held there by a rope to (ax, ay).
// Cut `${id}r` and it drops to the tilt `down`.
export const flap = (id, px, py, len, side, up, down, ax, ay, mat = 'wood') => {
  const a = side > 0 ? up : Math.PI - up;
  const cx = px + Math.cos(a) * len / 2, cy = py + Math.sin(a) * len / 2;
  const tilt = side > 0 ? up : -up, tiltDown = side > 0 ? down : -down;
  return [
    { t: 'plank', id, x: cx, y: cy, w: len, h: 0.3, a: tilt, pivot: [px, py], limit: [Math.min(tilt, tiltDown), Math.max(tilt, tiltDown)], mat },
    { t: 'anchor', id: `${id}a`, x: ax, y: ay },
    { t: 'rope', id: `${id}r`, a: `${id}a`, b: { id, p: [side * (len / 2 - 0.15), 0.15] } },
  ];
};

// A seesaw: base and plank turning about (x, y); tilt > 0 means the left end is down.
export const seesaw = (id, x, y, w, tilt, o = {}) => [
  { t: 'poly', pts: [[x - 0.7, 0.3], [x + 0.7, 0.3], [x, y - 0.15]], mat: o.baseMat || 'wood' },
  { t: 'plank', id, x, y, w, h: 0.3, a: tilt, pivot: [x, y], limit: [-Math.abs(tilt), Math.abs(tilt)], lips: 0.35, ...o.plank },
];

// a container standing on a ledge of the same width
export const cupOnLedge = (x, y, w = 2.8, o = {}) => [
  { t: 'block', x, y: y - 0.22, w: w + 0.4, h: 0.45, mat: o.mat },
  { t: 'goal', x, y, w, h: o.h ?? 1.3, mat: o.mat, flare: o.flare ?? 0.5 },
];

// a heavy ball (not Kugli) hanging from an anchor at (x, ay), its top `drop` below the anchor:
// it lands on a single point, so a seesaw it falls on always throws the same way
export const weightBall = (id, x, ay, drop, mat = 'steel', r = 0.45) => [
  { t: 'anchor', id: `${id}a`, x, y: ay },
  { t: 'ball', id, x, y: ay - drop - r, r, mat },
  { t: 'rope', id: `${id}r`, a: `${id}a`, b: id },
];
