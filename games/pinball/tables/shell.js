// The cabinet every table shares: outer walls with the arched top, shooter lane with
// plunger and one-way gate, left and right orbit lanes, inlanes, outlanes, slingshots and
// the two main flippers. Tables add their own upper playfield on top of this.
// Coordinates in millimetres, y grows towards the player. The playfield is mirrored about
// x = 253; the shooter lane sits on the right outside the playfield.
import { arc, DEG } from '../engine.js';

export const W = 540, H = 1080, CX = 271, CY = 271, RO = 259;
export const MID = 253;
export const X = (x) => 2 * MID - x; // mirror
export const SHOOTER = { x: 512, y: 996 };

export function shell(o = {}) {
  const walls = [], posts = [], rollovers = [], sensors = [], gates = [], lamps = [];
  const wall = (pts, mat = 'wood', style = 'wall', extra = {}) => { const w = { pts, mat, style, ...extra }; walls.push(w); return w; };
  const post = (x, y, r = 5, mat = 'post', style = 'post') => { const p = { x, y, r, mat, style }; posts.push(p); return p; };

  // outer boundary: left side, arched top, outer wall of the shooter lane
  wall([[12, H], [12, CY], ...arc(CX, CY, RO, Math.PI, Math.PI * 2, 48).slice(1, -1), [530, CY], [530, H]], 'wood', 'outer');
  // shooter lane inner wall (also the right outer wall of the playfield)
  wall([[494, H], [494, 300]], 'wood', 'outer');
  post(494, 300, 3, 'metal', 'cap');
  // one-way gate at the top of the shooter lane: the plunged ball passes upwards, a ball
  // coming around the top from the left is turned into the right orbit lane
  gates.push({ id: 'shooterGate', a: [494, 300], b: [530, 275], oneWay: -1, style: 'gate' });
  sensors.push({ id: 'launch', a: [494, 880], b: [530, 880], dir: [0, -1] });
  sensors.push({ id: 'inPlay', a: [494, 282], b: [530, 257], dir: [0, -1] });

  // left orbit lane: down the outer wall, the mouth turns towards the left inlane
  const lInner = [[88, 560], [52, 450], [52, CY], ...arc(CX, CY, CX - 52, Math.PI, Math.PI + 56 * DEG, 10).slice(1)];
  wall(lInner, 'metal', 'rail');
  wall([[12, 450], [48, 560]], 'metal', 'rail');
  post(48, 560, 5); post(88, 560, 6);
  post(lInner[lInner.length - 1][0], lInner[lInner.length - 1][1], 5);
  // right orbit lane, mirrored (its outer side is the shooter lane wall)
  const rInner = [[X(88), 560], [X(52), 450], [X(52), CY], ...arc(CX, CY, X(52) - CX, Math.PI * 2, Math.PI * 2 - 60 * DEG, 10).slice(1)];
  wall(rInner, 'metal', 'rail');
  wall([[494, 450], [X(48), 560]], 'metal', 'rail');
  post(X(48), 560, 5); post(X(88), 560, 6);
  post(rInner[rInner.length - 1][0], rInner[rInner.length - 1][1], 5);
  sensors.push({ id: 'orbitL', a: [12, 380], b: [52, 380] });
  sensors.push({ id: 'orbitR', a: [X(52), 380], b: [494, 380] });

  // lower playfield: separators between inlane and outlane, slingshots, flippers
  const lower = (side) => {
    const f = side === 'L' ? (x) => x : X;
    post(f(48), 760, 5);
    // the inlane guide ends tangent to the flipper pivot, so the ball rolls straight onto the flipper
    wall([[f(48), 760], [f(48), 880], [f(154.2), 936]], 'metal', 'rail');
    rollovers.push({ id: 'out' + side, x: f(30), y: 830, r: 12, style: 'rollover' });
    rollovers.push({ id: 'in' + side, x: f(68), y: 820, r: 12, style: 'rollover' });
  };
  lower('L'); lower('R');
  const slings = [
    { id: 'slingL', pts: [[88, 785], [88, 855], [130, 884]], face: 2, kick: 950 },
    { id: 'slingR', pts: [[X(88), 785], [X(88), 855], [X(130), 884]], face: 2, kick: 950 },
  ];
  // the right triangle runs the other way round: keep the kicking face pointing inwards
  slings[1].pts = [slings[1].pts[0], slings[1].pts[2], slings[1].pts[1]]; slings[1].face = 0;

  const flippers = [
    { id: 'L', x: 155, y: 950, len: 76, rest: 30 * DEG, up: -22 * DEG },
    { id: 'R', x: X(155), y: 950, len: 76, rest: Math.PI - 30 * DEG, up: Math.PI + 22 * DEG },
  ];
  // apron: closes the area below the flippers visually; drained balls fall past
  const kickbacks = [];
  if (o.kickback) kickbacks.push({ id: 'kickback', a: [12, 905], b: [78, 905], hold: [30, 912], kick: [0, -2650] });

  return {
    W, H, gravity: o.gravity || 1300, drainY: 1036, drainMaxX: 494,
    walls, posts, rollovers, sensors, gates, slings, flippers, kickbacks, lamps,
    bumpers: [], targets: [], spinners: [], saucers: [], magnets: [], movers: [], ramps: [], doors: [],
    plunger: { x0: 494, x1: 530, y: 1012, travel: 62, vMax: 2950 },
    shooter: SHOOTER,
  };
}

// a ramp from a centre line: two walls (the first stretch also on the playfield layer, so
// the mouth has solid sides), entry across the mouth, a made switch and an exit line.
export function ramp(o) {
  const { path, width = 44, layer = 2 } = o;
  const left = [], right = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    left.push([path[i][0] + ty * width / 2, path[i][1] - tx * width / 2]);
    right.push([path[i][0] - ty * width / 2, path[i][1] + tx * width / 2]);
  }
  const p0 = path[0], p1 = path[1];
  const d0 = [p1[0] - p0[0], p1[1] - p0[1]], l0 = Math.hypot(d0[0], d0[1]);
  const pe = path[path.length - 1], pe0 = path[path.length - 2];
  const de = [pe[0] - pe0[0], pe[1] - pe0[1]], le = Math.hypot(de[0], de[1]);
  const mi = o.madeIndex ?? Math.floor(path.length / 2);
  const pm = path[mi], pm1 = path[mi + 1];
  const dm = [pm1[0] - pm[0], pm1[1] - pm[1]];
  const r = {
    id: o.id, name: o.name, layer, path, width, profile: o.profile, mat: o.mat || 'metal', style: o.style || 'plastic', color: o.color,
    walls: [left.slice(1), right.slice(1)],
    entry: [left[0], right[0]], entryDir: [d0[0] / l0, d0[1] / l0],
    exit: [left[left.length - 1], right[right.length - 1]], exitDir: [de[0] / le, de[1] / le],
    made: [left[mi], right[mi]], madeDir: dm, left, right, wireFrom: o.wireFrom, exitKick: o.exitKick, drag: o.drag,
  };
  // solid mouth: the first wall pieces exist on both layers
  r.mouthWalls = [[left[0], left[1]], [right[0], right[1]]];
  return r;
}
