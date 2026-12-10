// The world of Aircraft Assembly: a 24 x 24 km archipelago with a main island, a mountain range
// in the north, small islands in the east and a cargo port in the south. Everything here is
// plain data and maths (no three.js), so the flight model and the tests use exactly the same
// ground as the renderer: the height map, runways, surfaces, buildings and trees.
// World axes: x east, z south (north is -z), y up. Headings: 0 = north, 90 = east.
import { makeNoise } from './noise.js';
import { clamp, smooth, rng, lerp } from './math.js';

export const WORLD = 24000;
export const HALF = WORLD / 2;
export const N = 1025; // height samples per side
export const CELL = WORLD / (N - 1);
export const SEA = 0;

const noise = makeNoise(20261107);
const noise2 = makeNoise(7741);
const { fbm, ridged, n2 } = noise;

// ---------- airports ----------
// hdg: direction of the runway (deg from north), len/wid in m. hangar: the editor is available.
export const AIRPORTS = [
  { id: 'HFS', name: 'Flughafen Hafenstadt', type: 'intl', label: 'Internationaler Flughafen', x: -4300, z: 3300, hdg: 85, len: 2600, wid: 45, surface: 'asphalt', hangar: true, region: 'Hauptinsel' },
  { id: 'LIN', name: 'Regionalflugplatz Lindental', type: 'regional', label: 'Regionalflughafen', x: -6800, z: -1200, hdg: 160, len: 1300, wid: 30, surface: 'asphalt', hangar: true, region: 'Hauptinsel' },
  { id: 'HEU', name: 'Flugfeld Heuberg', type: 'small', label: 'Kleiner Flugplatz', x: 400, z: 1700, hdg: 20, len: 560, wid: 26, surface: 'grass', hangar: false, region: 'Hauptinsel' },
  { id: 'GLE', name: 'Bergflugplatz Gletschhorn', type: 'mountain', label: 'Bergflugplatz', x: -3200, z: -6900, hdg: 330, len: 480, wid: 22, surface: 'gravel', hangar: false, region: 'Bergregion' },
  { id: 'FEL', name: 'Altiport Felsenegg', type: 'mountain', label: 'Altiport', x: 2900, z: -5700, hdg: 60, len: 280, wid: 18, surface: 'gravel', hangar: false, region: 'Bergregion' },
  { id: 'MOE', name: 'Inselflugplatz Möwenriff', type: 'island', label: 'Insel-Flugplatz', x: 8200, z: 1000, hdg: 115, len: 800, wid: 26, surface: 'asphalt', hangar: false, region: 'Inselregion' },
  { id: 'SEE', name: 'Flugfeld Seehof', type: 'island', label: 'Graspiste auf der Insel', x: 9700, z: 5900, hdg: 175, len: 500, wid: 22, surface: 'grass', hangar: false, region: 'Inselregion' },
  { id: 'LAG', name: 'Wasserflugplatz Blaue Lagune', type: 'water', label: 'Wasserflugplatz', x: 6500, z: 6900, hdg: 40, len: 1100, wid: 120, surface: 'water', hangar: false, region: 'Inselregion' },
  // grass strips in the countryside for bush flying and quests
  { id: 'ALP', name: 'Alp Sonnmatt', type: 'field', label: 'Feldlandeplatz auf der Alp', x: -5200, z: -4300, hdg: 20, len: 520, wid: 22, surface: 'grass', hangar: false, region: 'Bergregion' },
  { id: 'HOF', name: 'Hof Talacker', type: 'field', label: 'Feldlandeplatz beim Bauernhof', x: -7600, z: 1800, hdg: 135, len: 540, wid: 22, surface: 'grass', hangar: false, region: 'Hauptinsel' },
  { id: 'WBU', name: 'Westbucht', type: 'field', label: 'Feldlandeplatz an der Küste', x: -9600, z: 3000, hdg: 170, len: 540, wid: 22, surface: 'grass', hangar: false, region: 'Hauptinsel' },
  { id: 'FOR', name: 'Forsthaus Tannegg', type: 'field', label: 'Waldlichtung', x: -1200, z: -2400, hdg: 250, len: 500, wid: 22, surface: 'grass', hangar: false, region: 'Hauptinsel' },
  { id: 'SUI', name: 'Südinsel', type: 'field', label: 'Graspiste auf der Insel', x: 9400, z: 9700, hdg: 100, len: 520, wid: 22, surface: 'grass', hangar: false, region: 'Inselregion' },
  { id: 'SUD', name: 'Frachtflughafen Südhafen', type: 'cargo', label: 'Frachtflughafen', x: 2600, z: 8600, hdg: 70, len: 2300, wid: 45, surface: 'asphalt', hangar: true, region: 'Industriegebiet' },
];
export const AIRPORT = Object.fromEntries(AIRPORTS.map((a) => [a.id, a]));
for (const a of AIRPORTS) {
  const t = (a.hdg * Math.PI) / 180;
  a.ux = Math.sin(t); a.uz = -Math.cos(t); // along the runway
  a.vx = Math.cos(t); a.vz = Math.sin(t); // across (to the right when looking along)
  a.elev = 0;
}
// local coordinates of a point relative to a runway: a along, b across
export function rwLocal(ap, x, z) {
  const dx = x - ap.x, dz = z - ap.z;
  return { a: dx * ap.ux + dz * ap.uz, b: dx * ap.vx + dz * ap.vz };
}
export function rwPoint(ap, a, b) { return { x: ap.x + ap.ux * a + ap.vx * b, z: ap.z + ap.uz * a + ap.vz * b }; }
// apron with hangars on the right side of the runway
export const APRON = { off: 95, depth: 160, len: 0.5 };

// ---------- places worth a visit ----------
export const POIS = [
  { id: 'leuchtturm', name: 'Leuchtturm Westkap', x: -10350, z: 4200, r: 450, kind: 'lighthouse', desc: 'Der älteste Leuchtturm der Inseln, ganz im Westen.' },
  { id: 'gipfel', name: 'Gipfel Hochfirst', x: 0, z: 0, r: 600, kind: 'summit', desc: 'Der höchste Punkt der Welt mit Gipfelkreuz.' },
  { id: 'gletschersee', name: 'Gletschersee', x: -6200, z: -9300, r: 600, kind: 'lake', desc: 'Türkiser See unter dem grossen Gletscher.' },
  { id: 'staumauer', name: 'Staumauer Lindensee', x: -8400, z: -4700, r: 500, kind: 'dam', desc: 'Betonmauer, die einen Bergsee aufstaut.' },
  { id: 'wrack', name: 'Schiffswrack', x: 4300, z: -2900, r: 400, kind: 'wreck', desc: 'Ein gestrandeter Frachter an der Ostküste.' },
  { id: 'krater', name: 'Vulkankrater Möwenriff', x: 9300, z: 2200, r: 500, kind: 'crater', desc: 'Der erloschene Krater im Norden der Insel.' },
  { id: 'bohrinsel', name: 'Bohrinsel Nordsee', x: 10400, z: -7500, r: 450, kind: 'rig', desc: 'Eine Förderplattform weit draussen im Meer.' },
  { id: 'windpark', name: 'Windpark Südkap', x: -1400, z: 9800, r: 600, kind: 'windfarm', desc: 'Zwölf Windräder auf den Klippen.' },
  { id: 'sternwarte', name: 'Sternwarte Kammegg', x: -7700, z: -6400, r: 450, kind: 'observatory', desc: 'Die Kuppel der Sternwarte auf einem Grat.' },
  { id: 'burg', name: 'Burgruine Falkenstein', x: -2800, z: -1500, r: 400, kind: 'castle', desc: 'Mauerreste auf einem Hügel über dem Tal.' },
  { id: 'wasserfall', name: 'Wasserfall Silberbach', x: 700, z: -3700, r: 450, kind: 'waterfall', desc: 'Ein Bach, der über eine Felswand stürzt.' },
  { id: 'atoll', name: 'Ringatoll', x: 6700, z: -5300, r: 550, kind: 'atoll', desc: 'Eine kreisrunde Insel mit Lagune.' },
];
export const POI = Object.fromEntries(POIS.map((p) => [p.id, p]));

// town and industry centres
export const TOWNS = [
  { id: 'hafenstadt', name: 'Hafenstadt', x: -1900, z: 7200, r: 1100, kind: 'town', elev: 12 },
  { id: 'lindental', name: 'Lindental', x: -6200, z: 400, r: 520, kind: 'village', elev: 0 },
  { id: 'seehof', name: 'Seehof', x: 9100, z: 6600, r: 380, kind: 'village', elev: 0 },
  { id: 'moewe', name: 'Möwenriff', x: 7400, z: 1700, r: 320, kind: 'village', elev: 0 },
  { id: 'industrie', name: 'Industriegebiet Südhafen', x: 4100, z: 9200, r: 850, kind: 'industry', elev: 7 },
];

// ---------- the shape of the land ----------
const BLOBS = [
  { x: -3600, z: 1700, rx: 7400, rz: 7600, kind: 'main' },
  { x: -2400, z: -7400, rx: 9200, rz: 5600, kind: 'mountain' },
  { x: 3400, z: 8700, rx: 3400, rz: 2300, kind: 'south' },
  { x: 2600, z: -3200, rx: 2300, rz: 2900, kind: 'main' },
];
const ISLANDS = [
  { x: 8300, z: 1500, r: 1550, h: 230 },
  { x: 9600, z: 6000, r: 1150, h: 110 },
  { x: 10600, z: -1800, r: 650, h: 140 },
  { x: 6300, z: -600, r: 520, h: 90 },
  { x: 9400, z: 9700, r: 800, h: 120 },
  { x: 5400, z: 3500, r: 420, h: 60 },
  { x: 7600, z: 4300, r: 560, h: 80 },
  { x: 6700, z: -5300, r: 700, h: 25, atoll: true },
  { x: 10300, z: 3600, r: 400, h: 70 },
];

// signed land value: > 0 on land
function landValue(x, z) {
  const wx = x + 1300 * fbm(x / 3400 + 11, z / 3400, 4), wz = z + 1100 * fbm(x / 3400, z / 3400 + 7, 4);
  let L = -1;
  for (const b of BLOBS) {
    const d = Math.hypot((wx - b.x) / b.rx, (wz - b.z) / b.rz);
    L = Math.max(L, 1 - d);
  }
  // the east stays open sea for the islands
  L -= smooth((wx - 3600) / 2400) * 0.9 * (1 - smooth((wz - 7000) / 1500));
  return L;
}

function islandHeight(x, z) {
  let h = -999;
  for (const s of ISLANDS) {
    const wx = x + 160 * n2(x / 700 + s.x, z / 700), wz = z + 160 * n2(x / 700, z / 700 + s.z);
    const d = Math.hypot(wx - s.x, wz - s.z) / s.r;
    if (d > 1.6) continue;
    let v;
    if (s.atoll) { const ring = Math.abs(d - 0.75); v = s.h * (1 - ring / 0.22) - (d < 0.75 ? 8 : 0); if (ring > 0.22) v = d < 0.75 ? -6 : -30 * (d - 0.97); }
    else v = (1 - d) * (s.h * (0.55 + 0.45 * (1 - d))) + (d < 1 ? 18 * fbm(x / 400, z / 400, 3) * (1 - d) : 0);
    h = Math.max(h, v);
  }
  return h;
}

// natural height without airports (m)
function naturalHeight(x, z) {
  const L = landValue(x, z);
  let h;
  if (L > -0.02) {
    const coast = smooth(L / 0.09);
    // rolling hills of the main island
    const hills = 25 + 150 * (0.5 + 0.5 * fbm(x / 2600, z / 2600, 5)) * smooth(L / 0.3) + 40 * fbm(x / 900, z / 900, 3) * smooth(L / 0.2);
    // mountains: ridged noise that grows towards the north
    const north = smooth((-z - 2300) / 3600);
    let mtn = 0;
    if (north > 0) {
      const qx = x + 700 * fbm(x / 2600 - 5, z / 2600, 3), qz = z + 700 * fbm(x / 2600, z / 2600 + 9, 3);
      // broad massifs with ridges; the high frequencies stay small so peaks are not needles
      const r = ridged(qx / 4200 + 3.1, qz / 4200 - 1.7, 5, 2.0, 0.45);
      const big = 0.45 + 0.55 * smooth(0.5 + 0.8 * fbm(x / 8000 - 2, z / 8000 + 5, 2));
      const base = 0.5 + 0.5 * fbm(x / 5200 + 7, z / 5200 - 3, 3);
      mtn = north * (180 + 950 * base + 2750 * Math.pow(r, 1.7) * big) + north * 45 * fbm(x / 600, z / 600, 3);
      // a main valley from Lindental to the north: softer floor for the mountain airfield
      const vx = -4600 + 1800 * Math.sin(z / 2600);
      const valley = Math.exp(-(((x - vx) / 1300) ** 2));
      mtn *= 1 - 0.55 * valley * smooth((-z - 3000) / 3000);
    }
    h = coast * (hills + mtn) + (1 - coast) * lerp(-8, 3, smooth((L + 0.02) / 0.04));
  } else {
    h = -6 - 170 * smooth((-L - 0.02) / 0.35) + 10 * fbm(x / 1500, z / 1500, 2);
  }
  const ih = islandHeight(x, z);
  if (ih > -900) {
    const hh = ih > 0 ? ih : ih * 3;
    h = Math.max(h, hh > 0 ? hh : Math.max(h, hh));
  }
  return h;
}

// flattening masks: airports and towns
function flatMask(ap, x, z) {
  const { a, b } = rwLocal(ap, x, z);
  const la = ap.len / 2 + 220, lbN = ap.wid / 2 + 120, lbP = ap.wid / 2 + APRON.off + APRON.depth + 40;
  const da = Math.max(0, Math.abs(a) - la);
  const db = b > 0 ? Math.max(0, b - lbP) : Math.max(0, -b - lbN);
  const d = Math.hypot(da, db);
  const fall = ap.type === 'mountain' ? 160 : ap.type === 'field' ? 220 : 320;
  return 1 - smooth(d / fall);
}

// mountain airfields go to the flattest spot near their planned position within a height band
function siteSearch(ap, lo, hi, radius) {
  let best = null, bs = 1e9;
  for (let dz = -radius; dz <= radius; dz += 150) for (let dx = -radius; dx <= radius; dx += 150) {
    const x = ap.x + dx, z = ap.z + dz;
    const h0 = naturalHeight(x, z);
    if (h0 < lo || h0 > hi) continue;
    let s = 0;
    for (let i = -3; i <= 3; i++) { const a = (ap.len / 2 + 120) * (i / 3); s += Math.abs(naturalHeight(x + ap.ux * a, z + ap.uz * a) - h0); s += 0.5 * Math.abs(naturalHeight(x + ap.vx * 90 * Math.sign(i || 1), z + ap.vz * 90 * Math.sign(i || 1)) - h0); }
    s += Math.hypot(dx, dz) * 0.01;
    if (s < bs) { bs = s; best = { x, z }; }
  }
  if (best) { ap.x = best.x; ap.z = best.z; }
}

let computed = false;
function prepare() {
  if (computed) return;
  computed = true;
  siteSearch(AIRPORT.GLE, 1150, 1750, 1800);
  siteSearch(AIRPORT.FEL, 1600, 2300, 1800);
  siteSearch(AIRPORT.ALP, 850, 1500, 1500);
  siteSearch(AIRPORT.HOF, 15, 400, 900);
  siteSearch(AIRPORT.WBU, 5, 90, 900);
  siteSearch(AIRPORT.FOR, 150, 900, 1200);
  siteSearch(AIRPORT.SUI, 5, 110, 500);
  for (const ap of AIRPORTS) {
    if (ap.type === 'water') { ap.elev = 0; continue; }
    // average of the natural ground along the runway, at least a few metres above the sea
    let s = 0, n = 0;
    for (let i = -4; i <= 4; i++) { const p = rwPoint(ap, (ap.len / 2) * (i / 4), 0); s += naturalHeight(p.x, p.z); n++; }
    ap.elev = Math.max(ap.type === 'island' || ap.type === 'cargo' || ap.type === 'intl' ? 6 : 4, Math.round(s / n));
  }
  for (const t of TOWNS) if (!t.elev) t.elev = Math.max(5, Math.round(naturalHeight(t.x, t.z)));
  const g = POI.gipfel;
  // the summit marker goes on the highest point found on a coarse grid
  let best = -1e9;
  for (let z = -11800; z < -3000; z += 120) for (let x = -11800; x < 6000; x += 120) { const h = naturalHeight(x, z); if (h > best) { best = h; g.x = x; g.z = z; } }
}

// height including flattened airports and towns
export function shapedHeight(x, z) {
  prepare();
  let h = naturalHeight(x, z);
  for (const ap of AIRPORTS) {
    if (ap.type === 'water') continue;
    const dx = x - ap.x, dz = z - ap.z;
    if (dx * dx + dz * dz > (ap.len / 2 + 900) ** 2) continue;
    const m = flatMask(ap, x, z);
    if (m > 0) h = lerp(h, ap.elev - 0.4, m);
  }
  for (const t of TOWNS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d > t.r * 1.5) continue;
    const m = 1 - smooth((d - t.r * 0.8) / (t.r * 0.6));
    if (m > 0 && h > -2) h = lerp(h, Math.max(h * 0.25 + t.elev * 0.75, 3), m * 0.85);
  }
  return h;
}

// ---------- the sampled height map ----------
export class Terrain {
  constructor() {
    this.h = new Float32Array(N * N);
    this.ready = false;
  }
  // fills the height map in slices; onProgress(0..1); resolves when done
  build(onProgress, budgetMs = 30) {
    prepare();
    return new Promise((resolve) => {
      let row = 0;
      const step = () => {
        const t0 = Date.now();
        while (row < N && Date.now() - t0 < budgetMs) {
          const z = -HALF + row * CELL;
          for (let i = 0; i < N; i++) this.h[row * N + i] = shapedHeight(-HALF + i * CELL, z);
          row++;
        }
        onProgress?.(row / N);
        if (row < N) setTimeout(step, 0);
        else { this.finish(); resolve(this); }
      };
      step();
    });
  }
  buildSync() { prepare(); for (let r = 0; r < N; r++) { const z = -HALF + r * CELL; for (let i = 0; i < N; i++) this.h[r * N + i] = shapedHeight(-HALF + i * CELL, z); } this.finish(); return this; }
  finish() {
    this.erode(16);
    this.ready = true;
    this.layout = buildLayout(this);
  }

  // Thermal erosion: material slides down slopes steeper than about 37 degrees, which turns
  // noise spikes into ridges with scree slopes. Airport areas stay as they are.
  erode(iter) {
    const h = this.h, k = 0.45;
    // the angle of repose varies a little, so slopes are not all the same
    const tal = new Float32Array(N * N);
    for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) tal[j * N + i] = Math.tan(((39 + 7 * n2(i / 37, j / 37)) * Math.PI) / 180) * CELL;
    const keep = new Uint8Array(N * N);
    for (const ap of AIRPORTS) {
      if (ap.type === 'water') continue;
      const r = (ap.len / 2 + 600) / CELL, ci = Math.round((ap.x + HALF) / CELL), cj = Math.round((ap.z + HALF) / CELL);
      for (let j = Math.max(1, cj - r); j < Math.min(N - 1, cj + r); j++) for (let i = Math.max(1, ci - r); i < Math.min(N - 1, ci + r); i++) {
        if (flatMask(ap, -HALF + i * CELL, -HALF + j * CELL) > 0.2) keep[j * N + i] = 1;
      }
    }
    const nb = [1, -1, N, -N];
    for (let it = 0; it < iter; it++) {
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
        const c = j * N + i;
        if (keep[c]) continue;
        const hc = h[c];
        if (hc < 150) continue;
        const talus = tal[c];
        let best = -1, bd = talus;
        for (let q = 0; q < 4; q++) { const n = c + nb[q]; const d = hc - h[n]; if (d > bd && !keep[n]) { bd = d; best = n; } }
        if (best >= 0) { const m = (bd - talus) * k * 0.5; h[c] -= m; h[best] += m; }
      }
    }
  }

  // bilinear height of the map (no runways)
  mapHeight(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const k = j * N + i, h = this.h;
    // triangle split like the rendered mesh (diagonal from (i, j+1) to (i+1, j))
    if (tx + tz <= 1) return h[k] + (h[k + 1] - h[k]) * tx + (h[k + N] - h[k]) * tz;
    return h[k + N + 1] + (h[k + N] - h[k + N + 1]) * (1 - tx) + (h[k + 1] - h[k + N + 1]) * (1 - tz);
  }

  // ground for the flight model: height, normal and surface at (x, z)
  // out: { h, nx, ny, nz, type, water }
  ground(x, z, out = {}) {
    // runways and aprons are perfectly flat
    for (const ap of AIRPORTS) {
      if (ap.type === 'water') continue;
      const dx = x - ap.x, dz = z - ap.z;
      if (dx * dx + dz * dz > (ap.len / 2 + 400) ** 2) continue;
      const { a, b } = rwLocal(ap, x, z);
      if (Math.abs(a) <= ap.len / 2 + 30 && b >= -ap.wid / 2 - 30 && b <= ap.wid / 2 + APRON.off + APRON.depth) {
        out.h = ap.elev; out.nx = 0; out.ny = 1; out.nz = 0; out.water = false;
        const onRw = Math.abs(a) <= ap.len / 2 && Math.abs(b) <= ap.wid / 2;
        const apron = b > ap.wid / 2 + APRON.off - 10 && Math.abs(a) < ap.len * APRON.len / 2;
        const taxi = b > ap.wid / 2 && b < ap.wid / 2 + APRON.off && Math.abs(a - (-ap.len * 0.15)) < 12;
        out.type = onRw ? (ap.surface === 'asphalt' ? 'runway' : ap.surface) : (apron || taxi) && ap.surface === 'asphalt' ? 'runway' : 'grass';
        out.airport = ap.id; out.onRunway = onRw;
        return out;
      }
    }
    const h = this.mapHeight(x, z);
    const e = 3;
    const hx = this.mapHeight(x + e, z) - this.mapHeight(x - e, z), hz = this.mapHeight(x, z + e) - this.mapHeight(x, z - e);
    let nx = -hx / (2 * e), nz = -hz / (2 * e), ny = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    out.airport = null; out.onRunway = false;
    if (h < SEA) { out.h = SEA; out.nx = 0; out.ny = 1; out.nz = 0; out.type = 'water'; out.water = true; out.depth = SEA - h; return out; }
    out.h = h; out.nx = nx; out.ny = ny; out.nz = nz; out.water = false;
    out.type = surfaceType(x, z, h, ny);
    return out;
  }

  // top of a tree or building at (x, z), for collisions; 0 when there is none
  obstacleTop(x, z) {
    const L = this.layout;
    if (!L) return null;
    const key = Math.floor((x + HALF) / 200) * 1000 + Math.floor((z + HALF) / 200);
    const cell = L.grid.get(key);
    if (cell) for (const b of cell) {
      const dx = x - b.x, dz = z - b.z;
      const lx = dx * b.c + dz * b.s, lz = -dx * b.s + dz * b.c;
      if (Math.abs(lx) <= b.w / 2 && Math.abs(lz) <= b.d / 2) return { top: b.y + b.h, base: b.y, b };
    }
    const t = treeAt(x, z, this);
    if (t) { const g = this.mapHeight(t.x, t.z); if (Math.hypot(x - t.x, z - t.z) < t.r * 0.6) return { top: g + t.h, base: g, tree: t }; }
    return null;
  }
}

export function surfaceType(x, z, h, ny) {
  if (h < 2.2) return 'sand';
  if (h > 2250 - 220 * fbm(x / 800, z / 800, 2)) return ny > 0.62 ? 'snow' : 'rock';
  if (ny < 0.68 || (h > 1800 && ny < 0.84)) return 'rock';
  for (const t of TOWNS) if (Math.hypot(x - t.x, z - t.z) < t.r * 0.85) return t.kind === 'industry' ? 'runway' : 'grass';
  return 'grass';
}

// ---------- trees ----------
// One candidate tree per 34 m cell, kept when the forest mask allows it.
export const TREE_CELL = 34;
function forestMask(x, z, h) {
  if (h < 4 || h > 1900) return 0;
  const f = noise2.fbm(x / 1700, z / 1700, 4) + 0.35 * noise2.n2(x / 340, z / 340);
  let m = smooth((f - 0.02) / 0.25);
  m *= 1 - smooth((h - 1500) / 400);
  for (const ap of AIRPORTS) { const dx = x - ap.x, dz = z - ap.z; if (dx * dx + dz * dz < (ap.len / 2 + 700) ** 2) { if (flatMask(ap, x, z) > 0.02) return 0; } }
  for (const t of TOWNS) { const d = Math.hypot(x - t.x, z - t.z); if (d < t.r * 1.05) return 0; }
  for (const r of ROADS) if (nearRoad(r, x, z, 24)) return 0;
  return m;
}
const thash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// the tree in the cell of (x, z), or null
export function treeAt(x, z, terrain) {
  const i = Math.floor((x + HALF) / TREE_CELL), j = Math.floor((z + HALF) / TREE_CELL);
  return treeInCell(i, j, terrain);
}
const treeCache = new Map();
export function treeInCell(i, j, terrain) {
  const key = i * 100000 + j;
  if (treeCache.has(key)) return treeCache.get(key);
  const r1 = thash(i, j), r2 = thash(i + 7, j - 3), r3 = thash(i - 11, j + 5);
  const x = -HALF + (i + 0.15 + r1 * 0.7) * TREE_CELL, z = -HALF + (j + 0.15 + r2 * 0.7) * TREE_CELL;
  const h = terrain ? terrain.mapHeight(x, z) : shapedHeight(x, z);
  let t = null;
  const m = forestMask(x, z, h);
  if (m > 0 && r3 < m * 0.92) {
    const conifer = h > 450 || noise2.n2(x / 900, z / 900) > 0.15;
    t = { x, z, h: (conifer ? 15 : 12) + r3 * 9 + (h > 1200 ? -5 : 0), r: conifer ? 3.6 : 4.8, conifer, y: h };
  }
  if (treeCache.size > 400000) treeCache.clear();
  treeCache.set(key, t);
  return t;
}

// ---------- roads ----------
export const ROADS = [
  { pts: [[-4000, 3500], [-3300, 4600], [-2500, 5900], [-1900, 7000]] },
  { pts: [[-1900, 7000], [-400, 7600], [1200, 8000], [2300, 8350], [3800, 8900]] },
  { pts: [[-4000, 3500], [-4600, 2100], [-5600, 900], [-6200, 400], [-6600, -700]] },
  { pts: [[-6200, 400], [-5200, -1600], [-4600, -3600], [-4200, -5600]] },
  { pts: [[-2900, 5600], [-1200, 4000], [300, 2000]] },
];
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function nearRoad(r, x, z, d) {
  for (let i = 0; i < r.pts.length - 1; i++) if (segDist(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < d) return true;
  return false;
}

// ---------- buildings (shared by renderer and collisions) ----------
// b: { x, z, w, d, h, y (base), rot, kind, color }
function buildLayout(T) {
  const R = rng(9001);
  const list = [];
  const add = (b) => { b.c = Math.cos(b.rot || 0); b.s = Math.sin(b.rot || 0); list.push(b); return b; };
  const gh = (x, z) => T.mapHeight(x, z);
  // airports: hangars, terminal, tower along the apron
  for (const ap of AIRPORTS) {
    if (ap.type === 'water') {
      // dock and hut on the shore next to the lagoon
      const p = rwPoint(ap, -ap.len * 0.2, ap.wid / 2 + 150);
      add({ x: p.x, z: p.z, w: 16, d: 10, h: 6, y: Math.max(0.5, gh(p.x, p.z)), rot: -ap.hdg * Math.PI / 180, kind: 'hut' });
      continue;
    }
    const rot = -ap.hdg * Math.PI / 180;
    const big = ap.type === 'intl' || ap.type === 'cargo';
    if (ap.type === 'field') {
      // a barn and a shed beside the strip
      const p = rwPoint(ap, -ap.len * 0.25, ap.wid / 2 + 45), q = rwPoint(ap, -ap.len * 0.25 + 22, ap.wid / 2 + 40);
      add({ x: p.x, z: p.z, w: 16, d: 11, h: 7, y: ap.elev, rot, kind: 'hut', ap: ap.id });
      add({ x: q.x, z: q.z, w: 7, d: 6, h: 4, y: ap.elev, rot, kind: 'hut', ap: ap.id });
      continue;
    }
    const n = big ? 5 : ap.type === 'regional' ? 3 : 1;
    const back = ap.wid / 2 + APRON.off + APRON.depth - (big ? 28 : 18);
    for (let i = 0; i < n; i++) {
      const a = -ap.len * 0.22 + i * (big ? 70 : 52);
      const p = rwPoint(ap, a, back);
      add({ x: p.x, z: p.z, w: big ? 60 : 38, d: big ? 46 : 30, h: big ? 18 : 11, y: ap.elev, rot, kind: 'hangar', ap: ap.id, main: i === 0 && ap.hangar });
    }
    if (ap.type !== 'mountain') {
      const p = rwPoint(ap, ap.len * 0.12, back - 6);
      add({ x: p.x, z: p.z, w: big ? 160 : 50, d: big ? 40 : 22, h: big ? 16 : 8, y: ap.elev, rot, kind: ap.type === 'cargo' ? 'warehouse' : 'terminal', ap: ap.id });
      const tp = rwPoint(ap, ap.len * (big ? 0.3 : 0.22), back - 10);
      add({ x: tp.x, z: tp.z, w: 9, d: 9, h: big ? 42 : 20, y: ap.elev, rot, kind: 'tower', ap: ap.id });
    } else {
      const p = rwPoint(ap, ap.len * 0.15, ap.wid / 2 + 60);
      add({ x: p.x, z: p.z, w: 14, d: 10, h: 7, y: ap.elev, rot, kind: 'hut', ap: ap.id });
    }
  }
  // towns: blocks on a rotated grid
  for (const t of TOWNS) {
    const rot = t.kind === 'industry' ? 0.33 : (t.x * 0.001) % 1;
    const c = Math.cos(rot), s = Math.sin(rot);
    const step = t.kind === 'town' ? 44 : t.kind === 'industry' ? 90 : 36;
    const n = Math.ceil(t.r / step);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const lx = i * step, lz = j * step;
      const d = Math.hypot(lx, lz);
      if (d > t.r * (0.75 + 0.2 * R())) continue;
      if (t.kind !== 'industry' && (i % 4 === 0 || j % 5 === 0)) continue; // streets
      if (t.kind === 'industry' && (i % 3 === 0)) continue;
      if (R() < (t.kind === 'town' ? 0.12 : 0.35)) continue;
      const x = t.x + lx * c - lz * s, z = t.z + lx * s + lz * c;
      const g = gh(x, z);
      if (g < 1.5) continue;
      const centre = 1 - d / t.r;
      let w, dd, h, kind;
      if (t.kind === 'industry') {
        kind = R() < 0.25 ? 'tank' : 'warehouse';
        w = kind === 'tank' ? 22 : 50 + R() * 25; dd = kind === 'tank' ? 22 : 34 + R() * 20; h = kind === 'tank' ? 16 : 10 + R() * 8;
      } else {
        kind = centre > 0.55 && t.kind === 'town' && R() < 0.5 ? 'tower' : 'house';
        w = kind === 'tower' ? 20 + R() * 8 : 11 + R() * 9; dd = kind === 'tower' ? 20 + R() * 8 : 10 + R() * 8;
        h = kind === 'tower' ? 22 + R() * 38 * centre : 6 + R() * 6;
      }
      add({ x, z, w, d: dd, h, y: g - 0.5, rot, kind, color: R() });
    }
  }
  // container stacks and cranes in the port
  const port = TOWNS.find((t) => t.kind === 'industry');
  const containers = [];
  for (let k = 0; k < 14; k++) {
    const x = port.x + 300 + (k % 2) * 46, z = port.z - 650 + Math.floor(k / 2) * 90;
    const g = gh(x, z);
    if (g < 1) continue;
    const st = add({ x, z, w: 26, d: 60, h: 2.6 * (2 + (k % 3)), y: g, rot: 0, kind: 'containers', seed: k });
    containers.push(st);
  }
  for (let k = 0; k < 4; k++) {
    const x = port.x + 420, z = port.z - 560 + k * 180;
    const g = gh(x, z);
    if (g < 0.5) continue;
    add({ x, z, w: 14, d: 24, h: 46, y: g, rot: 0, kind: 'crane' });
  }
  // landmarks
  for (const p of POIS) {
    const g = Math.max(0, gh(p.x, p.z));
    const L = { lighthouse: [10, 10, 32], dam: [260, 22, 60], observatory: [26, 26, 20], castle: [60, 40, 18], rig: [60, 60, 55], wreck: [24, 120, 16] }[p.kind];
    if (!L) continue;
    add({ x: p.x, z: p.z, w: L[0], d: L[1], h: L[2], y: p.kind === 'rig' ? 0 : p.kind === 'dam' ? g - 30 : g, rot: p.kind === 'wreck' ? 0.7 : p.kind === 'dam' ? 0.4 : 0, kind: p.kind });
  }
  // wind farm
  const wf = POI.windpark;
  for (let k = 0; k < 12; k++) {
    const x = wf.x - 900 + k * 160, z = wf.z + 120 * Math.sin(k * 0.9);
    const g = gh(x, z);
    if (g < 3) continue;
    add({ x, z, w: 6, d: 6, h: 70, y: g, rot: 0, kind: 'windturbine', blade: k * 0.7 });
  }
  // collision grid of 200 m cells
  const grid = new Map();
  for (const b of list) {
    const r = Math.hypot(b.w, b.d) / 2 + 2;
    for (let gx = Math.floor((b.x - r + HALF) / 200); gx <= Math.floor((b.x + r + HALF) / 200); gx++)
      for (let gz = Math.floor((b.z - r + HALF) / 200); gz <= Math.floor((b.z + r + HALF) / 200); gz++) {
        const key = gx * 1000 + gz;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(b);
      }
  }
  return { buildings: list, grid };
}

prepare();

// distance helpers
export const dist2d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function headingTo(fx, fz, tx, tz) { return ((Math.atan2(tx - fx, -(tz - fz)) * 180) / Math.PI + 360) % 360; }

// the start position at the threshold of a runway: point, heading
export function runwayStart(ap, reverse = false) {
  if (ap.type === 'water') {
    const p = rwPoint(ap, (reverse ? 1 : -1) * (ap.len / 2 - 120), 0);
    return { x: p.x, z: p.z, y: 0, hdg: (ap.hdg + (reverse ? 180 : 0)) % 360 };
  }
  const p = rwPoint(ap, (reverse ? 1 : -1) * (ap.len / 2 - 40), 0);
  return { x: p.x, z: p.z, y: ap.elev, hdg: (ap.hdg + (reverse ? 180 : 0)) % 360 };
}
// a parking spot on the apron in front of the main hangar
export function apronSpot(ap) {
  const p = rwPoint(ap, -ap.len * 0.22, ap.wid / 2 + APRON.off + 40);
  return { x: p.x, z: p.z, y: ap.elev, hdg: (ap.hdg + 270) % 360 };
}
