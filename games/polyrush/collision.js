// Triangle soup in a uniform 3D hash grid: short raycasts and sphere queries for the car.
export class CollisionWorld {
  constructor(cell = 8) {
    this.inv = 1 / cell;
    this._p = [];
    this._n = [];
    this._t = [];
    this._s = [];
    this._f = [];
    this.count = 0;
    this.tmp = [];
  }

  // a, b, c: [x,y,z]; n: [na, nb, nc] smooth vertex normals or null for the face normal;
  // flags bit 1 = magnetic road (the car never lets go there)
  add(a, b, c, n, type, surf, flags = 0) {
    this._p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    if (n) {
      this._n.push(n[0][0], n[0][1], n[0][2], n[1][0], n[1][1], n[1][2], n[2][0], n[2][1], n[2][2]);
    } else {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      this._n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    this._t.push(type);
    this._s.push(surf);
    this._f.push(flags);
    this.count++;
  }

  key(x, y, z) {
    return (x + 32768) * 4294967296 + (y + 32768) * 65536 + (z + 32768);
  }

  finalize() {
    const N = this.count;
    const P = (this.P = new Float32Array(this._p));
    this.N = new Float32Array(this._n);
    this.T = Uint8Array.from(this._t);
    this.S = Uint8Array.from(this._s);
    this.F = Uint8Array.from(this._f);
    const B = (this.B = new Float32Array(N * 6));
    this._p = this._n = this._t = this._s = this._f = null;
    this.grid = new Map();
    const inv = this.inv;
    for (let i = 0; i < N; i++) {
      const o = i * 9;
      const x0 = Math.min(P[o], P[o + 3], P[o + 6]), x1 = Math.max(P[o], P[o + 3], P[o + 6]);
      const y0 = Math.min(P[o + 1], P[o + 4], P[o + 7]), y1 = Math.max(P[o + 1], P[o + 4], P[o + 7]);
      const z0 = Math.min(P[o + 2], P[o + 5], P[o + 8]), z1 = Math.max(P[o + 2], P[o + 5], P[o + 8]);
      B.set([x0, y0, z0, x1, y1, z1], i * 6);
      for (let ix = Math.floor(x0 * inv); ix <= Math.floor(x1 * inv); ix++)
        for (let iy = Math.floor(y0 * inv); iy <= Math.floor(y1 * inv); iy++)
          for (let iz = Math.floor(z0 * inv); iz <= Math.floor(z1 * inv); iz++) {
            const k = this.key(ix, iy, iz);
            let l = this.grid.get(k);
            if (!l) this.grid.set(k, (l = []));
            l.push(i);
          }
    }
    this.stamp = new Uint32Array(N);
    this.sid = 0;
  }

  gather(x0, y0, z0, x1, y1, z1, out) {
    out.length = 0;
    let s = ++this.sid;
    if (s > 4e9) { this.stamp.fill(0); s = this.sid = 1; }
    const inv = this.inv;
    const ax = Math.floor(x0 * inv), bx = Math.floor(x1 * inv);
    const ay = Math.floor(y0 * inv), by = Math.floor(y1 * inv);
    const az = Math.floor(z0 * inv), bz = Math.floor(z1 * inv);
    for (let ix = ax; ix <= bx; ix++)
      for (let iy = ay; iy <= by; iy++)
        for (let iz = az; iz <= bz; iz++) {
          const l = this.grid.get(this.key(ix, iy, iz));
          if (!l) continue;
          for (let k = 0; k < l.length; k++) {
            const t = l[k];
            if (this.stamp[t] !== s) { this.stamp[t] = s; out.push(t); }
          }
        }
    return out;
  }

  // Möller–Trumbore against all triangles near the segment; fills res with the nearest hit.
  raycast(ox, oy, oz, dx, dy, dz, maxT, mask, res) {
    const ex = ox + dx * maxT, ey = oy + dy * maxT, ez = oz + dz * maxT;
    const list = this.gather(Math.min(ox, ex), Math.min(oy, ey), Math.min(oz, ez), Math.max(ox, ex), Math.max(oy, ey), Math.max(oz, ez), this.tmp);
    const P = this.P, T = this.T;
    let best = maxT, bi = -1, bu = 0, bv = 0;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      if (!(T[i] & mask)) continue;
      const o = i * 9;
      const e1x = P[o + 3] - P[o], e1y = P[o + 4] - P[o + 1], e1z = P[o + 5] - P[o + 2];
      const e2x = P[o + 6] - P[o], e2y = P[o + 7] - P[o + 1], e2z = P[o + 8] - P[o + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-9 && det < 1e-9) continue;
      const id = 1 / det;
      const tx = ox - P[o], ty = oy - P[o + 1], tz = oz - P[o + 2];
      const u = (tx * px + ty * py + tz * pz) * id;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * id;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * id;
      if (t >= 0 && t < best) { best = t; bi = i; bu = u; bv = v; }
    }
    if (bi < 0) return null;
    const N = this.N, o = bi * 9, w = 1 - bu - bv;
    let nx = N[o] * w + N[o + 3] * bu + N[o + 6] * bv;
    let ny = N[o + 1] * w + N[o + 4] * bu + N[o + 7] * bv;
    let nz = N[o + 2] * w + N[o + 5] * bu + N[o + 8] * bv;
    const l = Math.hypot(nx, ny, nz) || 1;
    res.t = best;
    res.x = ox + dx * best; res.y = oy + dy * best; res.z = oz + dz * best;
    res.nx = nx / l; res.ny = ny / l; res.nz = nz / l;
    res.surf = this.S[bi];
    res.flags = this.F[bi];
    res.type = T[bi];
    res.tri = bi;
    return res;
  }

  // Closest point on triangle i to p (Ericson, Real-Time Collision Detection 5.1.5).
  closest(px, py, pz, i, out) {
    const P = this.P, o = i * 9;
    const ax = P[o], ay = P[o + 1], az = P[o + 2];
    const bx = P[o + 3], by = P[o + 4], bz = P[o + 5];
    const cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) { out[0] = ax; out[1] = ay; out[2] = az; return; }
    const bpx = px - bx, bpy = py - by, bpz = pz - bz;
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { out[0] = bx; out[1] = by; out[2] = bz; return; }
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      const v = d1 / (d1 - d3);
      out[0] = ax + abx * v; out[1] = ay + aby * v; out[2] = az + abz * v; return;
    }
    const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) { out[0] = cx; out[1] = cy; out[2] = cz; return; }
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      out[0] = ax + acx * w; out[1] = ay + acy * w; out[2] = az + acz * w; return;
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      out[0] = bx + (cx - bx) * w; out[1] = by + (cy - by) * w; out[2] = bz + (cz - bz) * w; return;
    }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    out[0] = ax + abx * v + acx * w;
    out[1] = ay + aby * v + acy * w;
    out[2] = az + abz * v + acz * w;
  }
}
