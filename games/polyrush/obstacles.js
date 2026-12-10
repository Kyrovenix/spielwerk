// Moving obstacles as oriented boxes, defined as pure functions of race time so that
// checkpoint rewinds and ghosts see exactly the same motion.

const TAU = Math.PI * 2;

function part(c, ax, ay, az, h, look) {
  return { c, ax, ay, az, h, look };
}
const comb = (o, terms) => {
  const r = [o[0], o[1], o[2]];
  for (const [v, s] of terms) { r[0] += v[0] * s; r[1] += v[1] * s; r[2] += v[2] * s; }
  return r;
};

export function obstacleRadius(ob) {
  if (ob.kind === 'spinner') return (ob.arm ?? ob.w / 2 - 1.2) + 2;
  if (ob.kind === 'pendulum') return (ob.len ?? 9) + 3;
  if (ob.kind === 'slider') return (ob.range ?? ob.w * 0.32) + 3;
  return ob.w / 2 + 3;
}

// Fills out[] with collision parts; look: visual style key for the renderer.
export function obstacleParts(ob, t, out) {
  out.length = 0;
  const X = ob.R, Y = ob.U, Z = [-ob.F[0], -ob.F[1], -ob.F[2]], O = ob.p;
  const ph = ob.phase ?? 0;
  if (ob.kind === 'spinner') {
    const th = (ob.speed ?? 1.1) * t + ph;
    const c = Math.cos(th), s = Math.sin(th);
    const ax = comb([0, 0, 0], [[X, c], [Z, -s]]);
    const az = comb([0, 0, 0], [[X, s], [Z, c]]);
    const arm = ob.arm ?? ob.w / 2 - 1.2;
    out.push(part(comb(O, [[Y, 0.85]]), ax, Y, az, [arm, 0.6, 0.45], 'bar'));
  } else if (ob.kind === 'pendulum') {
    const L = ob.len ?? 9, amp = ob.amp ?? 1.05, per = ob.period ?? 2.6;
    const th = amp * Math.sin((TAU * t) / per + ph);
    const c = Math.cos(th), s = Math.sin(th);
    const pivot = comb(O, [[Y, L + 1.35]]);
    const head = comb(pivot, [[X, s * L], [Y, -c * L]]);
    const ax = comb([0, 0, 0], [[X, c], [Y, s]]);
    const ay = comb([0, 0, 0], [[X, -s], [Y, c]]);
    out.push(part(head, ax, ay, Z, [1.5, 1.15, 1.2], 'hammer'));
  } else if (ob.kind === 'slider') {
    const range = ob.range ?? ob.w * 0.32, per = ob.period ?? 3.2;
    const off = range * Math.sin((TAU * t) / per + ph);
    out.push(part(comb(O, [[X, off], [Y, 1.05]]), X, Y, Z, [ob.size ?? 1.7, 1.05, 1.7], 'block'));
  } else if (ob.kind === 'barrier') {
    out.push(part(comb(O, [[Y, (ob.h ?? 2.4) / 2]]), X, Y, Z, [ob.w / 2, (ob.h ?? 2.4) / 2, 0.6], 'barrier'));
  }
  return out;
}

// Static decoration that belongs to an obstacle (gantries, hubs); returned once for the renderer.
export function obstacleFrame(ob) {
  const X = ob.R, Y = ob.U, O = ob.p;
  if (ob.kind === 'pendulum') {
    const L = ob.len ?? 9, half = ob.w / 2 + 1.6;
    return {
      posts: [comb(O, [[X, -half], [Y, (L + 1.6) / 2]]), comb(O, [[X, half], [Y, (L + 1.6) / 2]])],
      postH: L + 1.6,
      beam: comb(O, [[Y, L + 1.6]]),
      beamW: half * 2 + 0.8,
      pivot: comb(O, [[Y, L + 1.35]]),
      len: L,
    };
  }
  if (ob.kind === 'spinner') return { hub: comb(O, [[Y, 0.9]]) };
  return null;
}
