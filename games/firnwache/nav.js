// Flow fields on a 1 m grid: one Dijkstra from the player's cell tells every robot the
// next step toward the player. Ground robots and drones get separate grids, because
// drones fly over low walls and crates.
import { ARENA } from './world.js';

const S2 = Math.SQRT2;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, S2], [1, -1, S2], [-1, 1, S2], [-1, -1, S2]];
const DI = DIRS.map((d) => d[0]), DJ = DIRS.map((d) => d[1]), DW = DIRS.map((d) => d[2]);

export class FlowGrid {
  // blocks(c) decides whether a collider blocks this kind of mover; r: mover radius
  constructor(colliders, blocks, r) {
    const N = (this.N = ARENA * 2);
    this.o = -ARENA;
    this.blocked = new Uint8Array(N * N);
    this.dist = new Float32Array(N * N).fill(Infinity);
    for (const c of colliders) {
      if (c.dynamic || !blocks(c)) continue;
      const i0 = Math.max(0, Math.floor(c.min[0] - r - this.o)), i1 = Math.min(N - 1, Math.floor(c.max[0] + r - this.o));
      const j0 = Math.max(0, Math.floor(c.min[2] - r - this.o)), j1 = Math.min(N - 1, Math.floor(c.max[2] + r - this.o));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const cx = this.o + i + 0.5, cz = this.o + j + 0.5;
        if (cx > c.min[0] - r && cx < c.max[0] + r && cz > c.min[2] - r && cz < c.max[2] + r) this.blocked[j * N + i] = 1;
      }
    }
    // border cells
    for (let k = 0; k < N; k++) { this.blocked[k] = this.blocked[(N - 1) * N + k] = this.blocked[k * N] = this.blocked[k * N + N - 1] = 1; }
    this.heap = new Int32Array(N * N * 8);
    this.target = -1;
  }

  cell(x, z) {
    const i = Math.floor(x - this.o), j = Math.floor(z - this.o);
    if (i < 0 || j < 0 || i >= this.N || j >= this.N) return -1;
    return j * this.N + i;
  }

  center(c, out) {
    out.x = this.o + (c % this.N) + 0.5;
    out.z = this.o + Math.floor(c / this.N) + 0.5;
    return out;
  }

  free(c) { return c >= 0 && !this.blocked[c]; }

  // nearest free cell around (x, z), searching rings outward
  nearestFree(x, z, maxR = 8) {
    const N = this.N, i0 = Math.floor(x - this.o), j0 = Math.floor(z - this.o);
    for (let r = 0; r <= maxR; r++) {
      let best = -1, bd = Infinity;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue;
        if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const c = j * N + i;
        if (this.blocked[c]) continue;
        const d = (i + 0.5 + this.o - x) ** 2 + (j + 0.5 + this.o - z) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // Dijkstra from the target position over 8 neighbours, no cutting corners. Typed arrays
  // allocated once and a hand-inlined binary heap: this runs several times a second.
  build(x, z) {
    const t = this.nearestFree(x, z);
    if (t < 0) return;
    this.target = t;
    const N = this.N, D = this.dist, B = this.blocked, H = this.heap;
    const done = this.done || (this.done = new Uint8Array(N * N));
    D.fill(Infinity);
    done.fill(0);
    D[t] = 0;
    let n = 0;
    H[n++] = t;
    while (n > 0) {
      // pop the smallest
      const c = H[0];
      const last = H[--n];
      if (n > 0) {
        let i = 0;
        const dl = D[last];
        for (;;) {
          const l = i * 2 + 1;
          if (l >= n) break;
          const r = l + 1;
          const m = r < n && D[H[r]] < D[H[l]] ? r : l;
          if (D[H[m]] >= dl) break;
          H[i] = H[m];
          i = m;
        }
        H[i] = last;
      }
      if (done[c]) continue;
      done[c] = 1;
      const ci = c % N, cj = (c - ci) / N, dc = D[c];
      for (let k = 0; k < 8; k++) {
        const di = DI[k], dj = DJ[k];
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= N || j >= N) continue;
        const nc = j * N + i;
        if (B[nc] || done[nc]) continue;
        if (k >= 4 && (B[cj * N + i] || B[j * N + ci])) continue;
        const nd = dc + DW[k];
        if (nd < D[nc] && n < H.length) {
          D[nc] = nd;
          // push
          let q = n++;
          while (q > 0) {
            const pq = (q - 1) >> 1;
            if (D[H[pq]] <= nd) break;
            H[q] = H[pq];
            q = pq;
          }
          H[q] = nc;
        }
      }
    }
  }

  // Next cell toward the target from cell c (or -1).
  next(c) {
    if (c < 0 || this.target < 0) return -1;
    const N = this.N, D = this.dist, B = this.blocked;
    const ci = c % N, cj = (c / N) | 0;
    let best = -1, bd = D[c];
    for (const [di, dj] of DIRS) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const nc = j * N + i;
      if (B[nc]) continue;
      if (di && dj && (B[cj * N + i] || B[j * N + ci])) continue;
      if (D[nc] < bd) { bd = D[nc]; best = nc; }
    }
    return best;
  }

  // Walkable straight line between two points (sampled every half cell).
  line(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), steps = Math.ceil(len * 2);
    for (let k = 1; k < steps; k++) {
      const c = this.cell(ax + (dx * k) / steps, az + (dz * k) / steps);
      if (c < 0 || this.blocked[c]) return false;
    }
    return true;
  }
}
