// Wabbelball physics: one fixed step of the 2D world (ball, two figures, net, walls, sand).
// Deterministic: only + − × ÷ and Math.sqrt, the same order of operations every time, no clock and
// no random numbers. The same inputs give the same states on every device and in every browser.
// The order of one step follows the original: figures move, ball moves, ball meets figures (left
// first, lower circle first), ball meets sand, walls and net, figures are kept inside their half.
import {
  FIELD_W, GROUND_Y, BLOB_GROUND_Y, BLOB_UPPER_OFF, BLOB_UPPER_R, BLOB_LOWER_OFF, BLOB_LOWER_R,
  BLOB_SPEED, BLOB_JUMP_V, BLOB_GRAVITY, BLOB_JUMP_BUFFER, BLOB_LAND_FX_V, BLOB_START_X,
  BALL_R, BALL_GRAVITY, BALL_HIT_SPEED, BALL_SERVE_Y, BALL_SERVE_X, BALL_GROUND_DAMP, BALL_SPIN, BALL_MAX_STEP,
  NET_X, NET_R, NET_TOP_Y, NET_PERP_KEEP, NET_PARA_KEEP, IN_LEFT, IN_RIGHT, IN_UP,
} from './constants.js';

// what happened in a step (bit mask, so the AI can simulate without creating objects)
export const HIT_L = 1, HIT_R = 2, M_GROUND = 4, M_WALL = 8, M_NET = 16, M_NET_TOP = 32;

const TAU = 6.283185307179586;
const SUM_LOW = BALL_R + BLOB_LOWER_R; // 64.5
const SUM_UP = BALL_R + BLOB_UPPER_R; // 56.5
const SUM_NET = BALL_R + NET_R; // 38.5
const MAX2 = BALL_MAX_STEP * BALL_MAX_STEP;

export function createPhysics() {
  return {
    ball: { x: BALL_SERVE_X[0], y: BALL_SERVE_Y, vx: 0, vy: 0, rot: 0, spin: BALL_SPIN },
    blobs: [newBlob(BLOB_START_X[0]), newBlob(BLOB_START_X[1])],
    valid: true, // the ball collides with the figures (false after a fault: a dead ball)
    running: false, // gravity acts on the ball (false while the serve ball hangs)
  };
}
const newBlob = (x) => ({ x, y: BLOB_GROUND_Y, vx: 0, vy: 0 });

export function copyPhysics(dst, s) {
  const a = dst.ball, b = s.ball;
  a.x = b.x; a.y = b.y; a.vx = b.vx; a.vy = b.vy; a.rot = b.rot; a.spin = b.spin;
  for (let i = 0; i < 2; i++) { const d = dst.blobs[i], o = s.blobs[i]; d.x = o.x; d.y = o.y; d.vx = o.vx; d.vy = o.vy; }
  dst.valid = s.valid; dst.running = s.running;
  return dst;
}
export const clonePhysics = (s) => copyPhysics(createPhysics(), s);

// Places the ball over the serving side, frozen until a figure touches it.
export function resetBall(p, side) {
  const b = p.ball;
  b.x = BALL_SERVE_X[side]; b.y = BALL_SERVE_Y; b.vx = 0; b.vy = 0;
  b.spin = side === 1 ? -BALL_SPIN : BALL_SPIN;
  p.valid = true; p.running = false;
}

export function resetBlobs(p) {
  for (let i = 0; i < 2; i++) { const o = p.blobs[i]; o.x = BLOB_START_X[i]; o.y = BLOB_GROUND_Y; o.vx = 0; o.vy = 0; }
}

export const onGround = (o) => o.y >= BLOB_GROUND_Y;

// One step. `ev` (optional array) receives event objects for sound, effects, rules and statistics.
export function stepPhysics(p, inL, inR, ev) {
  stepBlob(p.blobs[0], inL, 0, ev);
  stepBlob(p.blobs[1], inR, 1, ev);
  let m = 0;
  if (p.running) moveBall(p.ball);
  if (p.valid) {
    if (collideBlob(p, 0, ev)) m |= HIT_L;
    if (collideBlob(p, 1, ev)) m |= HIT_R;
  }
  m |= world(p.ball, ev);
  clampBlobs(p);
  spinBall(p);
  return m;
}

// The ball alone, flying freely (no figures): used by the AI and the trajectory tools.
export function stepBallFree(b) {
  moveBall(b);
  return world(b, null);
}

export function stepBlob(o, inp, side, ev) {
  let g = BLOB_GRAVITY;
  if (inp & IN_UP) {
    if (o.y >= BLOB_GROUND_Y) {
      o.vy = BLOB_JUMP_V;
      if (ev) ev.push({ t: 'jump', side, x: o.x });
    }
    g -= BLOB_JUMP_BUFFER;
  }
  o.vx = (inp & IN_RIGHT ? BLOB_SPEED : 0) - (inp & IN_LEFT ? BLOB_SPEED : 0);
  o.x += o.vx;
  o.y += 0.5 * g + o.vy;
  o.vy += g;
  if (o.y > BLOB_GROUND_Y) {
    if (ev && o.vy > BLOB_LAND_FX_V) ev.push({ t: 'land', side, x: o.x, v: o.vy });
    o.y = BLOB_GROUND_Y;
    o.vy = 0;
  }
}

function moveBall(b) {
  const s2 = b.vx * b.vx + b.vy * b.vy;
  if (s2 > MAX2) { const k = BALL_MAX_STEP / Math.sqrt(s2); b.vx *= k; b.vy *= k; }
  b.x += b.vx;
  b.y += 0.5 * BALL_GRAVITY + b.vy;
  b.vy += BALL_GRAVITY;
}

// Ball against one figure: lower circle first, then the upper one. The new direction points from
// the centre of the touched circle to the ball, the speed is always the same.
export function collideBlob(p, side, ev) {
  const o = p.blobs[side], b = p.ball;
  const dx = b.x - o.x;
  let cy = o.y + BLOB_LOWER_OFF, dy = b.y - cy, d2 = dx * dx + dy * dy, part = 0;
  if (!(d2 < SUM_LOW * SUM_LOW)) {
    cy = o.y - BLOB_UPPER_OFF; dy = b.y - cy; d2 = dx * dx + dy * dy; part = 1;
    if (!(d2 < SUM_UP * SUM_UP)) return false;
  }
  const d = Math.sqrt(d2);
  let nx = 0, ny = -1;
  if (d > 1e-9) { nx = dx / d; ny = dy / d; }
  let power = 0;
  if (ev) {
    const rx = o.vx - b.vx, ry = o.vy - b.vy;
    power = Math.sqrt(rx * rx + ry * ry) / 25;
    if (power > 1) power = 1;
  }
  b.vx = nx * BALL_HIT_SPEED;
  b.vy = ny * BALL_HIT_SPEED;
  b.x += b.vx;
  b.y += b.vy;
  if (ev) ev.push({ t: 'hit', side, part, power, x: b.x, y: b.y, nx, ny, bx: o.x, by: o.y, air: o.y < BLOB_GROUND_Y });
  return true;
}

// Sand, walls, the side of the net and the net top. Sand is checked on its own, the others in order.
function world(b, ev) {
  let m = 0;
  if (b.y + BALL_R > GROUND_Y) {
    const v = b.vy;
    b.vy = -b.vy;
    b.vx *= BALL_GROUND_DAMP; b.vy *= BALL_GROUND_DAMP;
    b.y = GROUND_Y - BALL_R;
    m |= M_GROUND;
    if (ev) ev.push({ t: 'ground', side: b.x > NET_X ? 1 : 0, x: b.x, v });
  }
  if (b.x - BALL_R <= 0 && b.vx < 0) {
    b.vx = -b.vx; b.x = BALL_R; m |= M_WALL;
    if (ev) ev.push({ t: 'wall', side: 0, x: b.x, y: b.y, v: b.vx });
  } else if (b.x + BALL_R >= FIELD_W && b.vx > 0) {
    b.vx = -b.vx; b.x = FIELD_W - BALL_R; m |= M_WALL;
    if (ev) ev.push({ t: 'wall', side: 1, x: b.x, y: b.y, v: -b.vx });
  } else if (b.y > NET_TOP_Y && Math.abs(b.x - NET_X) < SUM_NET) {
    const right = b.x - NET_X > 0;
    b.vx = -b.vx;
    b.x = NET_X + (right ? SUM_NET : -SUM_NET);
    m |= M_NET;
    if (ev) ev.push({ t: 'net', side: right ? 1 : 0, x: b.x, y: b.y, v: Math.abs(b.vx) });
  } else {
    const dx = NET_X - b.x, dy = NET_TOP_Y - b.y, d2 = dx * dx + dy * dy;
    if (d2 < SUM_NET * SUM_NET) {
      const d = Math.sqrt(d2);
      let nx = 0, ny = 1;
      if (d > 1e-9) { nx = dx / d; ny = dy / d; }
      const vn = nx * b.vx + ny * b.vy;
      let perp = vn * vn;
      let para = b.vx * b.vx + b.vy * b.vy - perp;
      perp *= NET_PERP_KEEP; para *= NET_PARA_KEEP;
      const speed = Math.sqrt(perp + para);
      const rx = b.vx - 2 * vn * nx, ry = b.vy - 2 * vn * ny;
      const rl = Math.sqrt(rx * rx + ry * ry);
      if (rl > 1e-9) { b.vx = (rx / rl) * speed; b.vy = (ry / rl) * speed; }
      b.x = NET_X - nx * SUM_NET;
      b.y = NET_TOP_Y - ny * SUM_NET;
      m |= M_NET_TOP;
      if (ev) ev.push({ t: 'netTop', side: b.x > NET_X ? 1 : 0, x: b.x, y: b.y, v: speed });
    }
  }
  return m;
}

function clampBlobs(p) {
  const L = p.blobs[0], R = p.blobs[1];
  if (L.x + BLOB_LOWER_R > NET_X - NET_R) L.x = NET_X - NET_R - BLOB_LOWER_R;
  if (R.x - BLOB_LOWER_R < NET_X + NET_R) R.x = NET_X + NET_R + BLOB_LOWER_R;
  if (L.x < 0) L.x = 0;
  if (R.x > FIELD_W) R.x = FIELD_W;
}

function spinBall(p) {
  const b = p.ball;
  if (!p.running) b.rot -= b.spin;
  else {
    const s = Math.sqrt(b.vx * b.vx + b.vy * b.vy) / 6;
    b.rot += b.vx > 0 ? BALL_SPIN * s : -BALL_SPIN * s;
  }
  if (b.rot < 0) b.rot += TAU;
  else if (b.rot >= TAU) b.rot -= TAU;
}

// Short fingerprint of a physics state for replays and online checks (FNV-1a over rounded values).
export function physicsHash(p, h = 2166136261) {
  const v = [p.ball.x, p.ball.y, p.ball.vx, p.ball.vy, p.blobs[0].x, p.blobs[0].y, p.blobs[0].vy, p.blobs[1].x, p.blobs[1].y, p.blobs[1].vy];
  for (const n of v) {
    let k = Math.round(n * 1000) | 0;
    for (let i = 0; i < 4; i++) { h ^= k & 255; h = Math.imul(h, 16777619) >>> 0; k >>= 8; }
  }
  h ^= (p.valid ? 1 : 0) | (p.running ? 2 : 0);
  return Math.imul(h, 16777619) >>> 0;
}
