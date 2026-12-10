// Factory Tycoon simulation: the map, buildings, belts, production, power, market, research,
// contracts and goals. Runs in fixed steps (TICK) independent of the frame rate and knows
// nothing about three.js, so it can be tested on its own.
import {
  MAP, PLOT, PLOTS, TICK, DAY_LEN, DX, DZ, ITEMS, ITEM, RECIPES, RECIPE, recipesFor, BUILDING, BUILDINGS,
  DEPOSITS, DEPOSIT_KEYS, depIdx, FUEL, RESEARCH, RES, GOALS, START, plotPrice, REFUND, UPKEEP,
} from './data.js';

export const GAP = 0.25;          // minimum distance of two items on a belt (in tiles)
export const SAVE_VERSION = 3;
const NI = ITEMS.length;
const KEEP = 200;                 // stock kept in the Zentrale before surplus is sold
const CLIENTS = ['Alpenbau Huber AG', 'Velowerk Frei', 'Uhrenmanufaktur Brunner', 'Seilbahnbau Gmür', 'Elektro Keller GmbH', 'Thurtaler Möbel', 'Robotik Lenz AG', 'FPV-Club Hinterthurgau', 'Bergbahnen Tannhorn', 'Werkstatt Ammann', 'Solarbau Rüegg', 'Maschinenbau Wiesli', 'Kraftwerke Seetal', 'Stadtwerk Grünau', 'Zahnradbahn Rigiberg', 'Bauhof Steiner'];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const idxOf = (x, z) => z * MAP + x;
const inMap = (x, z) => x >= 0 && z >= 0 && x < MAP && z < MAP;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ITEM_IDX = Object.fromEntries(ITEMS.map((it, i) => [it.id, i]));
const RAW = ITEMS.map((it) => !!it.raw);
const VAL = ITEMS.map((it) => it.v);

// local cell (lx, lz) of a footprint of size s, rotated r quarter turns clockwise
export function rotCell(lx, lz, s, r) {
  for (let k = 0; k < r; k++) { const t = lx; lx = s - 1 - lz; lz = t; }
  return [lx, lz];
}
// output port of a building: the cell inside it and the direction it faces
export function outPort(def, x, z, r) {
  const s = def.s;
  if (s === 1) return { cx: x, cz: z, dir: r };
  const [lx, lz] = rotCell(s >> 1, s - 1, s, r);
  return { cx: x + lx, cz: z + lz, dir: (2 + r) % 4 };
}
const HAS_OUT = new Set(['extract', 'craft', 'recycle', 'storage']);
const IN_SIDES = new Set(['craft', 'recycle', 'storage', 'sell', 'hq', 'burner']);

// Where goods go in and come out, as cells next to the building and the direction an item
// travels there: { out: [{ x, z, dir }], inp: [{ x, z, dir }] }. Used for the arrows on the map.
export function portsOf(def, x, z, r) {
  const k = def.kind, s = def.s, out = [], inp = [];
  if (k === 'belt' || k === 'pole' || k === 'wind' || k === 'solar' || k === 'battery') return { out, inp };
  if (s === 1) {
    const back = (r + 2) & 3, left = (r + 3) & 3, right = (r + 1) & 3;
    const cell = (d) => ({ x: x + DX[d], z: z + DZ[d] });
    const add = (list, d, travel) => list.push({ ...cell(d), dir: travel });
    if (k === 'splitter') { add(inp, back, r); for (const d of [left, r, right]) add(out, d, d); }
    if (k === 'merger') { add(inp, back, r); add(inp, left, right); add(inp, right, left); add(out, r, r); }
    if (k === 'sorter') { add(inp, back, r); for (const d of [left, r, right]) add(out, d, d); }
    if (k === 'arm') { add(inp, back, r); add(out, r, r); }
    return { out, inp };
  }
  let oc = null;
  if (HAS_OUT.has(k)) {
    const p = outPort(def, x, z, r);
    oc = { x: p.cx + DX[p.dir], z: p.cz + DZ[p.dir], dir: p.dir };
    out.push(oc);
  }
  if (IN_SIDES.has(k)) {
    for (let d = 0; d < 4; d++) for (let i = 0; i < s; i++) {
      const cx = d === 1 ? x + s - 1 : d === 3 ? x : x + i;
      const cz = d === 0 ? z : d === 2 ? z + s - 1 : z + i;
      const ox = cx + DX[d], oz = cz + DZ[d];
      if (oc && oc.x === ox && oc.z === oz) continue;
      inp.push({ x: ox, z: oz, dir: (d + 2) & 3 });
    }
  }
  return { out, inp };
}

export class Sim {
  constructor({ mode = 'tycoon', seed = (Math.random() * 2 ** 31) | 0 } = {}) {
    this.mode = mode;
    this.sandbox = mode === 'sandbox';
    this.seed = seed >>> 0;
    this.time = 0;
    this.money = this.sandbox ? 1e12 : START.money;
    this.grid = new Int32Array(MAP * MAP);
    this.dep = new Uint8Array(MAP * MAP);
    this.trees = new Uint8Array(MAP * MAP);
    this.plots = new Uint8Array(PLOTS * PLOTS);
    this.plotsBought = 0;
    this.ents = new Map();
    this.nextId = 1;
    this.belts = [];
    this.order = [];
    this.lists = {};
    this.dirtyLinks = true;
    this.dirtyPower = true;
    this.version = 0;          // bumps on every structural change (renderer rebuilds)
    this.treeVersion = 0;
    this.events = [];
    this.stock = new Float64Array(NI);
    this.sellMode = new Uint8Array(NI).fill(1);
    this.recent = new Float64Array(NI);
    this.marketEvent = null;
    this.nextMarketEvent = 240;
    this.done = new Set();
    this.research = null;      // { id, t }
    this.unlockB = new Set();
    this.unlockR = new Set();
    this.speedMul = 1; this.storageMul = 1; this.armMul = 1;
    this.goals = new Set();
    this.autoLine = 0;
    this.offers = [];
    this.contracts = [];
    this.contractSeq = 1;
    this.nextOffer = 20;
    this.nets = [];
    this.cover = new Int32Array(MAP * MAP).fill(-1);
    this.power = { prod: 0, cap: 0, demand: 0, sat: 1, stored: 0, storeCap: 0 };
    this.wind = 1; this.sun = 1; this.dayPhase = 0.3;
    this.st = {
      produced: new Float64Array(NI), sold: new Float64Array(NI), soldValue: 0, earned: 0, spent: 0,
      built: 0, playTime: 0, maxRate: 0, maxPower: 0, maxActive: 0, contractsDone: 0, items: 0,
    };
    // rolling minute in 12 buckets of 5 s: income, expense, produced, per item produced/consumed
    this.bucketT = 0; this.bucket = 0;
    this.bIn = new Float64Array(12); this.bOut = new Float64Array(12); this.bInv = new Float64Array(12); this.bProd = new Float64Array(12);
    this.bItem = Array.from({ length: 12 }, () => new Float64Array(NI));
    this.bUse = Array.from({ length: 12 }, () => new Float64Array(NI));
    this.hist = [];            // one sample per game minute for the charts
    this.histT = 0;
    this.activeCount = 0;
    this.rng = rng(this.seed ^ 0x9e3779b9);
    this.secT = 0;
    this.hq = null;
  }

  // ---------- new game ----------
  static create(mode, seed) {
    const s = new Sim({ mode, seed });
    s.generate();
    for (const [px, pz] of START.plots) s.plots[pz * PLOTS + px] = 1;
    if (s.sandbox) s.plots.fill(1);
    s.complete('basis', true);
    if (s.sandbox) for (const r of RESEARCH) s.complete(r.id, true);
    const c = MAP / 2 - 2;
    s.hq = s.addEnt('zentrale', c, c, 0, true);
    s.emitEvent('start');
    return s;
  }

  generate() {
    const R = rng(this.seed);
    const c = MAP / 2;
    const blob = (kind, cx, cz, r, density = 1) => {
      const k = depIdx(kind), r2 = Math.ceil(r + 2);
      const ph = R() * 10, ph2 = R() * 10;
      for (let z = Math.floor(cz - r2); z <= cz + r2; z++) for (let x = Math.floor(cx - r2); x <= cx + r2; x++) {
        if (!inMap(x, z)) continue;
        if (Math.abs(x + 0.5 - c) < 3.5 && Math.abs(z + 0.5 - c) < 3.5) continue; // keep the Zentrale free
        const dx = x + 0.5 - cx, dz = z + 0.5 - cz, a = Math.atan2(dz, dx);
        const rr = r * (1 + 0.22 * Math.sin(a * 3 + ph) + 0.12 * Math.sin(a * 5 + ph2));
        if (dx * dx + dz * dz > rr * rr) continue;
        const i = idxOf(x, z);
        if (this.dep[i]) continue;
        if (density < 1 && R() > density) continue;
        this.dep[i] = k;
        if (kind === 'wald') this.trees[i] = 1;
      }
    };
    const j = () => (R() - 0.5) * 3;
    // start plots (tiles 48..79): every basic resource within reach
    blob('eisen', c - 8 + j(), c - 8 + j(), 2.7);
    blob('kupfer', c + 8 + j(), c - 9 + j(), 2.5);
    blob('stein', c - 9 + j(), c + 8 + j(), 2.3);
    blob('wald', c + 10 + j(), c + 9 + j(), 4.2, 0.85);
    blob('kohle', c - 13 + j(), c + 1 + j(), 1.9);
    blob('sand', c + 2 + j(), c + 13 + j(), 2);
    blob('eisen', c + 13 + j(), c + 2 + j(), 1.8);
    // the rest of the map
    const far = (minD) => {
      for (let t = 0; t < 60; t++) {
        const x = 6 + R() * (MAP - 12), z = 6 + R() * (MAP - 12);
        if (Math.hypot(x - c, z - c) >= minD) return [x, z];
      }
      return [6 + R() * (MAP - 12), 6 + R() * (MAP - 12)];
    };
    const spread = [['eisen', 5, 3.4], ['kupfer', 5, 3.2], ['stein', 4, 3], ['kohle', 5, 3.2], ['sand', 4, 3], ['oel', 3, 1.8], ['wald', 10, 6]];
    for (const [kind, n, r] of spread) for (let i = 0; i < n; i++) {
      const [x, z] = far(kind === 'oel' ? 22 : 20);
      blob(kind, x, z, r * (0.75 + R() * 0.5), kind === 'wald' ? 0.8 : 1);
    }
    // two oil wells within two plots of the start, so oil does not need the far corners
    for (let i = 0; i < 2; i++) {
      const a = R() * Math.PI * 2, d = 22 + R() * 6;
      blob('oel', c + Math.cos(a) * d, c + Math.sin(a) * d, 1.5);
    }
    // scattered single trees, few on the start plots
    for (let i = 0; i < 420; i++) {
      const x = (R() * MAP) | 0, z = (R() * MAP) | 0, k = idxOf(x, z);
      if (this.dep[k] || Math.hypot(x - c, z - c) < 9) continue;
      if (Math.abs(x + 0.5 - c) < 16 && Math.abs(z + 0.5 - c) < 16 && R() < 0.85) continue;
      this.trees[k] = 1;
      this.dep[k] = depIdx('wald');
    }
  }

  // ---------- events for the interface ----------
  emitEvent(type, data = {}) { this.events.push({ type, ...data }); if (this.events.length > 200) this.events.shift(); }

  // ---------- money ----------
  canPay(c) { return this.sandbox || this.money >= c; }
  pay(c, kind = 'build') {
    if (this.sandbox || c <= 0) return true;
    if (this.money < c) return false;
    this.money -= c;
    this.st.spent += c;
    this.bInv[this.bucket] += c; // investments: buildings, land, research
    this.spentBy = this.spentBy || {};
    this.spentBy[kind] = (this.spentBy[kind] || 0) + c;
    return true;
  }
  earn(c, kind = 'sale') {
    if (this.sandbox) { this.st.earned += c; return; }
    this.money += c;
    this.st.earned += c;
    this.bIn[this.bucket] += c;
    this.earnedBy = this.earnedBy || {};
    this.earnedBy[kind] = (this.earnedBy[kind] || 0) + c;
  }
  costOf(type) { return this.sandbox ? 0 : BUILDING[type].cost; }

  // ---------- land ----------
  ownedTile(x, z) { return inMap(x, z) && this.plots[((z / PLOT) | 0) * PLOTS + ((x / PLOT) | 0)] === 1; }
  plotBuyable(px, pz) {
    if (px < 0 || pz < 0 || px >= PLOTS || pz >= PLOTS || this.plots[pz * PLOTS + px]) return false;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const x = px + a, z = pz + b; return x >= 0 && z >= 0 && x < PLOTS && z < PLOTS && this.plots[z * PLOTS + x]; });
  }
  plotPrice() { return this.sandbox ? 0 : plotPrice(this.plotsBought); }
  buyPlot(px, pz) {
    if (!this.plotBuyable(px, pz)) return { ok: false, reason: 'Nur Grundstücke direkt neben deinem Land können gekauft werden.' };
    const p = this.plotPrice();
    if (!this.pay(p, 'land')) return { ok: false, reason: 'Nicht genug Geld.' };
    this.plots[pz * PLOTS + px] = 1;
    this.plotsBought++;
    this.version++;
    this.emitEvent('plot', { px, pz, price: p });
    return { ok: true };
  }
  ownedPlots() { let n = 0; for (const v of this.plots) n += v; return n; }

  // ---------- placement ----------
  at(x, z) { return inMap(x, z) ? this.ents.get(this.grid[idxOf(x, z)]) || null : null; }

  // which deposit an extractor at (x, z) would mine and how well (0..1)
  coverage(type, x, z) {
    const def = BUILDING[type];
    if (def.kind !== 'extract') return null;
    if (type === 'holzfaeller') {
      let n = 0;
      for (let zz = z - 2; zz < z + def.s + 2; zz++) for (let xx = x - 2; xx < x + def.s + 2; xx++) {
        if (!inMap(xx, zz) || (xx >= x && xx < x + def.s && zz >= z && zz < z + def.s)) continue;
        if (this.trees[idxOf(xx, zz)]) n++;
      }
      return { deposit: 'wald', recipe: 'r_holz', f: Math.min(1, n / 14), n, locked: false };
    }
    const counts = {};
    for (let zz = z; zz < z + def.s; zz++) for (let xx = x; xx < x + def.s; xx++) {
      if (!inMap(xx, zz)) continue;
      const d = DEPOSIT_KEYS[this.dep[idxOf(xx, zz)] - 1];
      if (d && def.deposit.includes(d)) counts[d] = (counts[d] || 0) + 1;
    }
    let best = null, bn = 0, lockedBest = null, ln = 0;
    for (const [d, n] of Object.entries(counts)) {
      const r = RECIPES.find((rr) => rr.m === type && rr.deposit === d);
      if (!r) continue;
      if (this.unlockR.has(r.id)) { if (n > bn) { bn = n; best = r; } } else if (n > ln) { ln = n; lockedBest = r; }
    }
    if (!best) return { deposit: lockedBest?.deposit || null, recipe: lockedBest?.id || null, f: 0, n: 0, locked: !!lockedBest };
    return { deposit: best.deposit, recipe: best.id, f: bn / (def.s * def.s), n: bn, locked: false };
  }

  // { ok, reason, cover, cost }
  canPlace(type, x, z, r = 0, ignoreId = 0) {
    const def = BUILDING[type];
    if (!def) return { ok: false, reason: 'Unbekanntes Gebäude' };
    if (!this.unlockB.has(type) && type !== 'zentrale') return { ok: false, reason: 'Noch nicht erforscht' };
    for (let zz = z; zz < z + def.s; zz++) for (let xx = x; xx < x + def.s; xx++) {
      if (!inMap(xx, zz)) return { ok: false, reason: 'Ausserhalb der Karte' };
      if (!this.ownedTile(xx, zz)) return { ok: false, reason: 'Grundstück gehört dir nicht. Kaufe es in der Landkarte (L).' };
      const e = this.grid[idxOf(xx, zz)];
      if (e && e !== ignoreId) {
        const o = this.ents.get(e);
        if (!(def.kind === 'belt' && o.def.kind === 'belt')) return { ok: false, reason: `Hier steht schon: ${o.def.name}` };
      }
    }
    if (def.kind === 'belt' && this.at(x, z)?.def.kind === 'belt' && !ignoreId) return { ok: true, cost: 0, redirect: true };
    let cover = null;
    if (def.kind === 'extract') {
      cover = this.coverage(type, x, z);
      if (cover.locked) return { ok: false, reason: `${DEPOSITS[cover.deposit].name}: Abbau muss zuerst erforscht werden`, cover };
      if (!cover.recipe || cover.f <= 0) {
        return { ok: false, reason: type === 'holzfaeller' ? 'Kein Wald in der Nähe' : `Muss auf ${def.deposit.filter((d) => this.unlockR.has(RECIPES.find((rr) => rr.m === type && rr.deposit === d)?.id)).map((d) => DEPOSITS[d].name).join(' oder ') || 'einem Vorkommen'} stehen`, cover };
      }
    }
    const cost = this.costOf(type);
    if (!ignoreId && !this.canPay(cost)) return { ok: false, reason: 'Nicht genug Geld', cover, cost };
    return { ok: true, cover, cost };
  }

  addEnt(type, x, z, r, free = false) {
    const def = BUILDING[type];
    const e = { id: this.nextId++, type, def, x, z, r: r & 3, s: def.s };
    this.initEnt(e);
    this.ents.set(e.id, e);
    this.stamp(e, e.id);
    if (def.kind === 'belt') this.belts.push(e);
    this.dirtyLinks = true;
    this.dirtyPower = true;
    this.version++;
    if (!free) this.st.built++;
    return e;
  }

  initEnt(e) {
    const k = e.def.kind;
    if (k === 'belt') { e.dir = e.r; e.items = []; e.curve = 0; }
    if (k === 'craft') { e.recipe = null; e.inb = {}; e.out = 0; e.prog = 0; e.working = false; const rs = recipesFor(e.type).filter((r) => this.unlockR.has(r.id)); if (rs.length === 1) e.recipe = rs[0].id; }
    if (k === 'extract') { e.recipe = null; e.out = 0; e.prog = 0; e.f = 0; }
    if (k === 'recycle') { e.inItem = -1; e.out = []; e.prog = 0; e.working = false; }
    if (k === 'storage') { e.q = []; }
    if (k === 'splitter' || k === 'merger' || k === 'sorter') { e.buf = null; e.rr = 0; e.filter = -1; e.last = -1; e.offer = 0; e.offerPrev = 0; }
    if (k === 'arm') { e.held = null; e.phase = 0; e.state = 0; e.filter = -1; }
    if (k === 'burner') { e.fuel = []; e.energy = 0; e.load = 0; }
    if (k === 'battery') { e.charge = 0; e.flow = 0; }
    e.status = 'ok';
    e.net = -1;
    e.sat = 0;
    e.anim = 0;
  }

  stamp(e, v) {
    for (let zz = e.z; zz < e.z + e.s; zz++) for (let xx = e.x; xx < e.x + e.s; xx++) this.grid[idxOf(xx, zz)] = v;
  }

  clearTrees(e) {
    let n = 0;
    for (let zz = e.z; zz < e.z + e.s; zz++) for (let xx = e.x; xx < e.x + e.s; xx++) {
      const i = idxOf(xx, zz);
      if (this.trees[i]) { this.trees[i] = 0; n++; }
    }
    if (n) this.treeVersion++;
  }

  setupExtractor(e) {
    if (e.def.kind !== 'extract') return;
    const c = this.coverage(e.type, e.x, e.z);
    e.recipe = c && !c.locked ? c.recipe : null;
    e.f = c && !c.locked ? c.f : 0;
  }

  place(type, x, z, r = 0) {
    const chk = this.canPlace(type, x, z, r);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    const def = BUILDING[type];
    if (def.kind === 'belt') return this.placeBelts([{ x, z, dir: r }], type);
    if (!this.pay(chk.cost)) return { ok: false, reason: 'Nicht genug Geld' };
    const e = this.addEnt(type, x, z, r);
    this.clearTrees(e);
    this.setupExtractor(e);
    this.refreshHolzfaeller();
    this.emitEvent('built', { id: e.id, type });
    return { ok: true, ent: e };
  }

  // Places or redirects a run of belts. Pays as far as the money goes.
  placeBelts(list, type) {
    const def = BUILDING[type];
    let placed = 0, cost = 0, failed = 0, reason = '';
    for (const { x, z, dir } of list) {
      const chk = this.canPlace(type, x, z, dir);
      if (!chk.ok) { failed++; reason = chk.reason; continue; }
      const o = this.at(x, z);
      if (o && o.def.kind === 'belt') {
        // a slower belt laid over a faster one only turns it
        const up = def.tier > o.def.tier;
        const diff = this.sandbox || !up ? 0 : def.cost - o.def.cost;
        if ((o.type === type || !up) && o.dir === dir) continue;
        if (!this.pay(diff)) { failed++; reason = 'Nicht genug Geld'; continue; }
        cost += diff;
        if (up) { o.type = type; o.def = def; }
        o.dir = o.r = dir;
        this.dirtyLinks = true; this.version++;
        placed++;
        continue;
      }
      const c = this.costOf(type);
      if (!this.pay(c)) { failed++; reason = 'Nicht genug Geld'; continue; }
      cost += c;
      const e = this.addEnt(type, x, z, dir);
      this.clearTrees(e);
      placed++;
    }
    if (placed) { this.refreshHolzfaeller(); this.emitEvent('built', { type, n: placed }); }
    return { ok: placed > 0, placed, cost, failed, reason };
  }

  refreshHolzfaeller() {
    if (this._lastTreeV === this.treeVersion) return;
    this._lastTreeV = this.treeVersion;
    for (const e of this.ents.values()) if (e.type === 'holzfaeller') this.setupExtractor(e);
  }

  // Everything a building holds goes back into the stock of the Zentrale.
  contents(e) {
    const out = new Map();
    const add = (t, n = 1) => { if (t != null && t >= 0) out.set(t, (out.get(t) || 0) + n); };
    const k = e.def.kind;
    if (k === 'belt') for (const it of e.items) add(it.t);
    if (k === 'craft') { for (const [t, n] of Object.entries(e.inb)) add(+t, n); if (e.recipe && e.out) add(this.outItem(e), e.out); if (e.working) { for (const [id, n] of Object.entries(RECIPE[e.recipe].in)) add(ITEM_IDX[id], n); } }
    if (k === 'extract' && e.out && e.recipe) add(this.outItem(e), e.out);
    if (k === 'recycle') { add(e.inItem); for (const t of e.out) add(t); }
    if (k === 'storage') for (const t of e.q) add(t);
    if (e.buf) add(e.buf.t);
    if (e.held) add(e.held.t);
    if (k === 'burner') for (const t of e.fuel) add(t);
    return out;
  }

  remove(id, refund = true) {
    const e = this.ents.get(id);
    if (!e || e.def.kind === 'hq') return { ok: false, reason: 'Die Zentrale kann nicht abgerissen werden.' };
    for (const [t, n] of this.contents(e)) this.stock[t] += n;
    this.stamp(e, 0);
    this.ents.delete(id);
    if (e.def.kind === 'belt') this.belts.splice(this.belts.indexOf(e), 1);
    const back = refund && !this.sandbox ? Math.round(e.def.cost * REFUND) : 0;
    if (back) { this.money += back; this.st.refunds = (this.st.refunds || 0) + back; }
    this.dirtyLinks = true; this.dirtyPower = true; this.version++;
    this.emitEvent('removed', { type: e.type, refund: back });
    return { ok: true, refund: back };
  }

  move(id, x, z, r) {
    const e = this.ents.get(id);
    if (!e || e.def.kind === 'hq') return { ok: false, reason: 'Kann nicht verschoben werden.' };
    const chk = this.canPlace(e.type, x, z, r, id);
    if (!chk.ok) return chk;
    if (e.def.kind === 'belt' && this.at(x, z) && this.at(x, z) !== e) return { ok: false, reason: 'Hier liegt schon ein Band.' };
    this.stamp(e, 0);
    e.x = x; e.z = z; e.r = r & 3;
    if (e.def.kind === 'belt') e.dir = e.r;
    this.stamp(e, e.id);
    this.clearTrees(e);
    this.setupExtractor(e);
    this.refreshHolzfaeller();
    this.dirtyLinks = true; this.dirtyPower = true; this.version++;
    this.emitEvent('moved', { id });
    return { ok: true };
  }

  rotate(id, d = 1) {
    const e = this.ents.get(id);
    if (!e || e.def.kind === 'hq') return false;
    e.r = (e.r + d + 4) & 3;
    if (e.def.kind === 'belt') e.dir = e.r;
    this.dirtyLinks = true; this.version++;
    return true;
  }

  setRecipe(id, rid) {
    const e = this.ents.get(id);
    if (!e || e.def.kind !== 'craft') return false;
    if (rid && (!RECIPE[rid] || RECIPE[rid].m !== e.type || !this.unlockR.has(rid))) return false;
    if (e.recipe === rid) return true;
    for (const [t, n] of this.contents(e)) this.stock[t] += n;
    e.recipe = rid; e.inb = {}; e.out = 0; e.prog = 0; e.working = false;
    this.version++;
    return true;
  }

  setFilter(id, t) {
    const e = this.ents.get(id);
    if (!e || !('filter' in e)) return false;
    e.filter = t == null ? -1 : t;
    this.version++;
    return true;
  }

  outItem(e) {
    const r = RECIPE[e.recipe];
    return r ? ITEM_IDX[Object.keys(r.out)[0]] : -1;
  }

  // ---------- links between belts and buildings ----------
  relink() {
    this.dirtyLinks = false;
    // belts: what lies in front, and whether they are drawn as a curve
    for (const b of this.belts) { b.next = null; b.nextB = null; b.entry = 0; b.curve = 0; b.feeds = 0; b.bad = null; }
    for (const b of this.belts) {
      const nx = b.x + DX[b.dir], nz = b.z + DZ[b.dir];
      const o = this.at(nx, nz);
      if (!o) continue;
      if (o.def.kind === 'belt') {
        if (o.dir === ((b.dir + 2) & 3)) continue; // head on
        b.next = o;
        o.feeds |= o.dir === b.dir ? 1 : ((b.dir - o.dir + 4) & 3) === 1 ? 2 : 4; // 1 back, 2 from the left, 4 from the right
      } else b.nextB = o;
    }
    for (const b of this.belts) {
      if (!(b.feeds & 1) && (b.feeds === 2 || b.feeds === 4)) b.curve = b.feeds === 2 ? 1 : 2;
    }
    for (const b of this.belts) {
      if (!b.next) continue;
      const o = b.next;
      b.entry = o.dir === b.dir ? 0 : o.curve ? 0 : 0.5;
    }
    // buildings with an output
    for (const e of this.ents.values()) {
      if (!HAS_OUT.has(e.def.kind)) { e.outT = null; continue; }
      const p = outPort(e.def, e.x, e.z, e.r);
      e.port = p;
      const tx = p.cx + DX[p.dir], tz = p.cz + DZ[p.dir];
      e.outCell = idxOf(clamp(tx, 0, MAP - 1), clamp(tz, 0, MAP - 1));
      const o = inMap(tx, tz) ? this.at(tx, tz) : null;
      if (!o || o === e) { e.outT = null; continue; }
      if (o.def.kind === 'belt') {
        if (o.dir === ((p.dir + 2) & 3)) { e.outT = null; continue; }
        e.outT = { belt: o, entry: o.dir === p.dir ? 0 : 0.5, dir: p.dir, from: idxOf(p.cx, p.cz) };
      } else e.outT = { ent: o, dir: p.dir, from: idxOf(p.cx, p.cz) };
    }
    for (const b of this.belts) {
      if (!b.nextB) continue;
      const o = b.nextB, from = idxOf(b.x, b.z);
      if (!this.canFeed(o, b.dir, from)) b.bad = HAS_OUT.has(o.def.kind) && o.outCell === from ? 'output' : 'noinput';
    }
    // update order: downstream belts first, so a full line moves as one
    const prev = new Map();
    for (const b of this.belts) if (b.next) { if (!prev.has(b.next)) prev.set(b.next, []); prev.get(b.next).push(b); }
    const seen = new Set(), order = [];
    for (const b of this.belts) if (!b.next) { seen.add(b); order.push(b); }
    for (let i = 0; i < order.length; i++) for (const p of prev.get(order[i]) || []) if (!seen.has(p)) { seen.add(p); order.push(p); }
    for (const b of this.belts) if (!seen.has(b)) order.push(b);
    this.order = order;
    // lists by kind
    const L = (this.lists = {});
    for (const e of this.ents.values()) (L[e.def.kind] || (L[e.def.kind] = [])).push(e);
  }

  // ---------- belts ----------
  // Inserts an item at position p (0..1) if there is room. items[0] is the front-most.
  beltInsert(b, it, p) {
    const a = b.items;
    let i = 0;
    while (i < a.length && a[i].p > p) i++;
    if (i > 0 && a[i - 1].p - p < GAP) return false;
    if (i < a.length && p - a[i].p < GAP) return false;
    if (a.length >= 4) return false;
    it.p = p; it.pp = p;
    a.splice(i, 0, it);
    return true;
  }
  beltRoom(b, p) {
    const a = b.items;
    for (const it of a) if (Math.abs(it.p - p) < GAP) return false;
    return a.length < 4;
  }

  stepBelts(dt) {
    for (const b of this.order) {
      const a = b.items;
      if (!a.length) continue;
      const v = b.def.speed * dt;
      // how far the front item may travel
      let lim;
      const n = b.next;
      if (n) {
        if (b.entry === 0) lim = 1 + (n.items.length ? n.items[n.items.length - 1].p - GAP : 1);
        else lim = this.beltRoom(n, 0.5) ? 1.5 : 1.2;
      } else lim = b.nextB ? 1 : 0.9;
      for (let i = 0; i < a.length; i++) {
        const it = a[i];
        it.pp = it.p;
        const max = i === 0 ? lim : a[i - 1].p - GAP;
        const np = Math.min(it.p + v, max);
        if (np > it.p) it.p = np;
      }
      const f = a[0];
      if (n) {
        if (b.entry === 0 && f.p >= 1) {
          a.shift();
          const pp = f.pp - 1, p = f.p - 1;
          n.items.push(f);
          f.p = p; f.pp = pp;
        } else if (b.entry !== 0 && f.p >= 1.5) {
          // side entry: the item reaches the middle of the other belt
          if (this.beltInsert(n, f, 0.5)) a.shift();
          else f.p = 1.5;
        }
      } else if (b.nextB && f.p >= 1) {
        if (this.accept(b.nextB, f.t, b.dir, idxOf(b.x, b.z), f)) { a.shift(); b.wait = 0; b.why = null; }
        else {
          // a lasting jam: wrong goods for this machine, or a belt into an output
          b.wait = (b.wait || 0) + dt;
          if (b.wait > 3) b.why = b.bad || (this.wouldTake(b.nextB, f.t) ? 'full' : 'wrong');
        }
      }
    }
  }

  // Can a belt pointing in direction dir from cell `from` deliver into e at all?
  canFeed(e, dir, from) {
    const k = e.def.kind;
    if (k === 'craft' || k === 'recycle' || k === 'storage') return from !== e.outCell;
    if (k === 'sell' || k === 'hq' || k === 'burner') return true;
    if (k === 'splitter' || k === 'sorter') return dir === e.r;
    if (k === 'merger') return dir !== ((e.r + 2) & 3);
    return false;
  }
  // Would e ever take item t (ignoring how full it is)?
  wouldTake(e, t) {
    const k = e.def.kind, id = ITEMS[t].id;
    if (k === 'craft') return e.recipe ? !!RECIPE[e.recipe].in[id] : RECIPES.some((r) => r.m === e.type && this.unlockR.has(r.id) && r.in[id]);
    if (k === 'recycle') return !RAW[t] && RECIPES.some((r) => r.out[id] && Object.keys(r.in).length);
    if (k === 'burner') return !!FUEL[id] && (e.type !== 'kraftwerk' || id === 'kohle' || id === 'oel');
    return true;
  }

  // ---------- buildings take items ----------
  // t: item index, dir: travel direction of the item, from: cell index of the giver
  accept(e, t, dir, from, obj) {
    const k = e.def.kind;
    if (HAS_OUT.has(k) && e.outCell != null && from === e.outCell) return false;
    switch (k) {
      case 'craft': {
        if (!e.recipe) {
          const r = RECIPES.find((rr) => rr.m === e.type && this.unlockR.has(rr.id) && rr.in[ITEMS[t].id]);
          if (!r) return false;
          e.recipe = r.id; this.version++;
        }
        const need = RECIPE[e.recipe].in[ITEMS[t].id];
        if (!need) return false;
        const have = e.inb[t] || 0;
        if (have >= need * 2 + 2) return false;
        e.inb[t] = have + 1;
        return true;
      }
      case 'recycle': {
        if (e.inItem >= 0 || RAW[t] || !RECIPES.some((r) => r.out[ITEMS[t].id] && Object.keys(r.in).length)) return false;
        e.inItem = t;
        return true;
      }
      case 'storage': {
        if (e.q.length >= e.def.cap * this.storageMul) return false;
        e.q.push(t);
        return true;
      }
      case 'sell': this.sell(t, 1, 'station'); return true;
      case 'hq': this.toHq(t); return true;
      case 'burner': {
        const ok = FUEL[ITEMS[t].id] && (e.type !== 'kraftwerk' || ITEMS[t].id === 'kohle' || ITEMS[t].id === 'oel');
        if (!ok || e.fuel.length >= 10) return false;
        e.fuel.push(t);
        return true;
      }
      case 'splitter': case 'sorter': {
        if (dir !== e.r || e.buf) return false;
        e.buf = obj || { t, p: 0.5, pp: 0.5 };
        e.buf.p = e.buf.pp = 0.5;
        return true;
      }
      case 'merger': {
        if (dir === ((e.r + 2) & 3)) return false;
        const side = 1 << dir;
        e.offer |= side;
        if (e.buf) return false;
        // take turns: the side that went last waits while another one is offering
        if (dir === e.last && (e.offerPrev & ~side)) return false;
        e.buf = obj || { t, p: 0.5, pp: 0.5 };
        e.buf.p = e.buf.pp = 0.5;
        e.last = dir;
        return true;
      }
      case 'belt': {
        // a building or arm drops onto the middle of a belt
        return this.beltInsert(e, obj || { t, p: 0.5, pp: 0.5 }, 0.5);
      }
      default: return false;
    }
  }

  // hand an item to whatever lies at cell (x, z) in direction dir
  giveTo(x, z, dir, it, fromIdx) {
    const o = this.at(x, z);
    if (!o) return false;
    if (o.def.kind === 'belt') {
      if (o.dir === ((dir + 2) & 3)) return false;
      const entry = o.dir === dir ? 0 : 0.5;
      if (entry === 0) {
        const a = o.items;
        if (a.length && a[a.length - 1].p < GAP) return false;
        if (a.length >= 4) return false;
        it.p = it.pp = 0;
        a.push(it);
        return true;
      }
      return this.beltInsert(o, it, 0.5);
    }
    return this.accept(o, it.t, dir, fromIdx, it);
  }

  pushOut(e, t) {
    const o = e.outT;
    if (!o) return false;
    const it = { t, p: 0, pp: 0 };
    if (o.belt) {
      const b = o.belt;
      if (o.entry === 0) {
        if (b.items.length >= 4 || (b.items.length && b.items[b.items.length - 1].p < GAP)) return false;
        b.items.push(it);
        return true;
      }
      return this.beltInsert(b, it, 0.5);
    }
    return this.accept(o.ent, t, o.dir, o.from, it);
  }

  // ---------- market ----------
  priceMul(t) {
    const it = ITEMS[t];
    let m = clamp(1 - 0.35 * (this.recent[t] / it.demand), 0.4, 1);
    if (this.marketEvent && this.marketEvent.t === t) m *= this.marketEvent.mul;
    return m;
  }
  price(t) { return VAL[t] * this.priceMul(t); }
  sell(t, n = 1, how = 'station') {
    let sum = 0;
    for (let k = 0; k < n; k++) { sum += this.price(t); this.recent[t] += 1; }
    this.earn(sum, 'sale');
    this.st.sold[t] += n;
    this.st.soldValue += sum;
    if (!RAW[t] && how !== 'manual') this.autoLine++;
    return sum;
  }
  sellStock(t, n) {
    n = Math.min(n, Math.floor(this.stock[t]));
    if (n <= 0) return 0;
    this.stock[t] -= n;
    return this.sell(t, n, 'manual');
  }

  toHq(t) {
    if (!RAW[t]) this.autoLine++;
    for (const c of this.contracts) {
      if (c.item === t && c.got < c.n) { c.got++; if (c.got >= c.n) this.finishContract(c); return; }
    }
    this.stock[t] += 1;
  }

  // ---------- contracts ----------
  makeOffer() {
    const R = this.rng;
    const pool = [];
    const avail = new Set();
    for (const r of RECIPES) if (this.unlockR.has(r.id)) for (const id of Object.keys(r.out)) avail.add(ITEM_IDX[id]);
    for (const t of avail) if (!this.offers.some((o) => o.item === t) && !this.contracts.some((o) => o.item === t)) pool.push(t);
    if (!pool.length) return null;
    // prefer processed goods; the newest products appear more often
    pool.sort((a, b) => VAL[b] - VAL[a]);
    const t = pool[Math.min(pool.length - 1, Math.floor(Math.pow(R(), 1.6) * pool.length))];
    const v = VAL[t];
    const n = clamp(Math.round((260 + Math.sqrt(this.st.earned) * 2.2) / v / 5) * 5 || 5, RAW[t] ? 40 : 5, 400);
    const mul = 1.7 + R() * 0.6;
    const o = {
      id: this.contractSeq++, item: t, n, reward: Math.round((n * v * mul) / 10) * 10, limit: Math.round(Math.max(360, Math.min(1500, n * 4 + 300)) / 60) * 60,
      client: CLIENTS[(R() * CLIENTS.length) | 0], got: 0, t: 0, expires: this.time + 900,
    };
    return o;
  }
  acceptOffer(id) {
    const i = this.offers.findIndex((o) => o.id === id);
    if (i < 0) return { ok: false };
    if (this.contracts.length >= 3) return { ok: false, reason: 'Höchstens drei Aufträge gleichzeitig.' };
    const o = this.offers.splice(i, 1)[0];
    o.t = 0;
    this.contracts.push(o);
    this.emitEvent('contract', { id: o.id });
    return { ok: true };
  }
  // goods on hand: the Zentrale plus all warehouses
  available(t) {
    if (this.dirtyLinks) this.relink();
    let n = Math.floor(this.stock[t]);
    for (const e of this.lists.storage || []) for (const x of e.q) if (x === t) n++;
    return n;
  }
  inStores(t) { return this.available(t) - Math.floor(this.stock[t]); }
  // takes n of t, the Zentrale first, then the warehouses; returns how many
  take(t, n) {
    if (this.dirtyLinks) this.relink();
    let got = Math.min(n, Math.floor(this.stock[t]));
    this.stock[t] -= got;
    for (const e of this.lists.storage || []) {
      if (got >= n) break;
      for (let i = e.q.length - 1; i >= 0 && got < n; i--) if (e.q[i] === t) { e.q.splice(i, 1); got++; }
    }
    return got;
  }
  deliverFromStock(id) {
    const c = this.contracts.find((o) => o.id === id);
    if (!c) return 0;
    const n = this.take(c.item, c.n - c.got);
    if (n <= 0) return 0;
    c.got += n;
    if (c.got >= c.n) this.finishContract(c);
    return n;
  }
  cancelContract(id) {
    const i = this.contracts.findIndex((o) => o.id === id);
    if (i < 0) return;
    const c = this.contracts.splice(i, 1)[0];
    this.stock[c.item] += c.got; // delivered goods come back
  }
  finishContract(c) {
    const i = this.contracts.indexOf(c);
    if (i >= 0) this.contracts.splice(i, 1);
    this.earn(c.reward, 'contract');
    this.st.contractsDone++;
    this.emitEvent('contractDone', { client: c.client, reward: c.reward, item: c.item, n: c.n });
  }

  // ---------- research ----------
  researchState(id) {
    const r = RES[id];
    if (this.done.has(id)) return 'done';
    if (this.research?.id === id) return 'running';
    if (!r.req.every((q) => this.done.has(q))) return 'locked';
    return 'open';
  }
  missingFor(id) {
    const r = RES[id], miss = [];
    if (!this.sandbox && this.money < r.cost) miss.push({ what: 'money', need: r.cost, have: this.money });
    for (const [k, n] of Object.entries(r.items)) { const h = this.available(ITEM_IDX[k]); if (h < n) miss.push({ what: k, need: n, have: h }); }
    return miss;
  }
  startResearch(id) {
    const r = RES[id];
    if (!r || this.researchState(id) !== 'open') return { ok: false, reason: 'Voraussetzungen fehlen.' };
    if (this.research) return { ok: false, reason: 'Es läuft bereits eine Forschung.' };
    const miss = this.missingFor(id);
    if (miss.length) return { ok: false, reason: 'Es fehlen noch Geld oder Produkte in der Zentrale oder den Lagerhäusern.' };
    this.pay(r.cost, 'research');
    for (const [k, n] of Object.entries(r.items)) this.take(ITEM_IDX[k], n);
    this.research = { id, t: 0 };
    this.emitEvent('researchStart', { id });
    return { ok: true };
  }
  cancelResearch() {
    if (!this.research) return;
    const r = RES[this.research.id];
    if (!this.sandbox) this.money += r.cost;
    for (const [k, n] of Object.entries(r.items)) this.stock[ITEM_IDX[k]] += n;
    this.research = null;
  }
  complete(id, quiet = false) {
    const r = RES[id];
    if (!r || this.done.has(id)) return;
    this.done.add(id);
    this.applyUnlock(r);
    if (!quiet) this.emitEvent('researchDone', { id });
    this.version++;
  }
  applyUnlock(r) {
    const u = r.unlock;
    for (const b of u.b || []) this.unlockB.add(b);
    for (const x of u.r || []) this.unlockR.add(x);
    if (u.speed) this.speedMul += u.speed;
    if (u.storage) this.storageMul = u.storage;
    if (u.arm) this.armMul = u.arm;
    // extractors standing on a deposit that just became minable start working
    if ((u.r || []).length) for (const e of this.ents.values()) if (e.def.kind === 'extract' && !e.recipe) this.setupExtractor(e);
  }

  // ---------- power ----------
  buildPower() {
    this.dirtyPower = false;
    const nodes = [];
    for (const e of this.ents.values()) if (e.def.area != null) nodes.push(e);
    const par = nodes.map((_, i) => i);
    const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const cx = (e) => e.x + e.s / 2, cz = (e) => e.z + e.s / 2;
    // nodes link to everything within reach; a wire is drawn for every link that joins two
    // parts of the grid and for the two nearest neighbours
    const wires = new Map();
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      const near = [];
      for (let j = 0; j < nodes.length; j++) {
        if (i === j) continue;
        const b = nodes[j];
        const d = Math.hypot(cx(a) - cx(b), cz(a) - cz(b));
        if (d <= Math.min(a.def.reach, b.def.reach)) near.push([d, j]);
      }
      near.sort((p, q) => p[0] - q[0]);
      near.forEach(([, j], k) => {
        const ri = find(i), rj = find(j);
        const key = i < j ? i + ':' + j : j + ':' + i;
        if (ri !== rj) { par[ri] = rj; wires.set(key, [a.id, nodes[j].id]); }
        else if (k < 2) wires.set(key, [a.id, nodes[j].id]);
      });
    }
    this.wires = [...wires.values()];
    const netOf = new Map();
    const nets = [];
    for (let i = 0; i < nodes.length; i++) {
      const r = find(i);
      if (!netOf.has(r)) { netOf.set(r, nets.length); nets.push({ id: nets.length, nodes: [], cons: [], prod: 0, cap: 0, demand: 0, sat: 1, stored: 0, storeCap: 0 }); }
      const n = nets[netOf.get(r)];
      n.nodes.push(nodes[i]);
      nodes[i].net = n.id;
    }
    // supply areas
    const cov = this.cover.fill(-1);
    for (const e of nodes) {
      const a = e.def.area;
      for (let z = e.z - a; z < e.z + e.s + a; z++) for (let x = e.x - a; x < e.x + e.s + a; x++) {
        if (!inMap(x, z)) continue;
        const k = idxOf(x, z);
        if (cov[k] < 0) cov[k] = e.net;
      }
    }
    for (const e of this.ents.values()) {
      if (e.def.area != null) continue;
      e.net = -1;
      if (e.def.kw <= 0) continue;
      for (let z = e.z; z < e.z + e.s && e.net < 0; z++) for (let x = e.x; x < e.x + e.s; x++) { const n = cov[idxOf(x, z)]; if (n >= 0) { e.net = n; break; } }
      if (e.net >= 0) nets[e.net].cons.push(e);
    }
    this.nets = nets;
    this.coverVersion = (this.coverVersion || 0) + 1;
  }

  // how much a machine wants this tick (kW)
  demandOf(e) {
    const k = e.def.kind, kw = e.def.kw;
    if (k === 'craft') return e.working || this.canStart(e) ? kw : 0;
    if (k === 'extract') return e.recipe && e.out < 4 ? kw : 0;
    if (k === 'recycle') return e.working || e.inItem >= 0 ? kw : 0;
    if (k === 'arm') return e.state !== 0 || e.held ? kw : kw * 0.2;
    if (k === 'sorter') return e.buf ? kw : 0;
    return 0;
  }

  stepPower(dt) {
    if (this.dirtyPower) this.buildPower();
    const P = this.power;
    P.prod = 0; P.cap = 0; P.demand = 0; P.stored = 0; P.storeCap = 0;
    let worst = 1;
    for (const n of this.nets) {
      let D = 0;
      for (const e of n.cons) { e.want = this.demandOf(e); D += e.want; }
      let ren = 0, burnCap = 0, batCap = 0;
      const burners = [], bats = [];
      for (const e of n.nodes) {
        const k = e.def.kind;
        if (k === 'wind') { e.out = 60 * this.wind; ren += e.out; }
        else if (k === 'solar') { e.out = 90 * this.sun; ren += e.out; }
        else if (k === 'burner') { if (e.energy > 0 || e.fuel.length) { burnCap += -e.def.kw; burners.push(e); } e.out = 0; }
        else if (k === 'battery') { bats.push(e); batCap += e.charge > 0 ? e.def.rate : 0; e.flow = 0; }
      }
      let supplied = Math.min(D, ren);
      let rest = D - supplied;
      // fuel only burns for what the renewables do not cover
      if (rest > 0 && burnCap > 0) {
        const share = Math.min(1, rest / burnCap);
        for (const e of burners) {
          const p = -e.def.kw * share;
          e.out = p;
          e.energy -= p * dt;
          while (e.energy <= 0 && e.fuel.length) e.energy += FUEL[ITEMS[e.fuel.shift()].id];
          if (e.energy < 0) e.energy = 0;
          supplied += p;
        }
        rest = D - supplied;
      }
      for (const e of burners) e.load = e.out / -e.def.kw;
      if (rest > 0.001 && bats.length) {
        for (const e of bats) {
          if (rest <= 0) break;
          const p = Math.min(rest, e.def.rate, e.charge / dt);
          e.charge -= p * dt; e.flow = -p; supplied += p; rest -= p;
        }
      } else {
        let surplus = ren - Math.min(D, ren);
        for (const e of bats) {
          if (surplus <= 0) break;
          const p = Math.min(surplus, e.def.rate, (e.def.cap - e.charge) / dt);
          if (p > 0) { e.charge += p * dt; e.flow = p; surplus -= p; }
        }
      }
      for (const e of bats) { n.stored += e.charge; n.storeCap += e.def.cap; }
      n.demand = D;
      n.prod = supplied;
      n.cap = ren + burnCap + batCap;
      n.sat = D > 0 ? Math.min(1, supplied / D) : 1;
      if (D > 0) worst = Math.min(worst, n.sat);
      for (const e of n.cons) e.sat = n.sat;
      P.prod += supplied; P.cap += n.cap; P.demand += D; P.stored += n.stored; P.storeCap += n.storeCap;
    }
    P.sat = worst;
    for (const e of this.ents.values()) if (e.def.kw > 0 && e.net < 0) e.sat = 0;
    if (P.prod > this.st.maxPower) this.st.maxPower = P.prod;
  }

  // ---------- machines ----------
  canStart(e) {
    if (!e.recipe) return false;
    const r = RECIPE[e.recipe];
    const outN = Object.values(r.out)[0];
    if (e.out + outN > Math.max(4, outN * 3)) return false;
    for (const [id, n] of Object.entries(r.in)) if ((e.inb[ITEM_IDX[id]] || 0) < n) return false;
    return true;
  }

  produced(t, n) {
    this.st.produced[t] += n;
    this.st.items += n;
    this.bProd[this.bucket] += n;
    this.bItem[this.bucket][t] += n;
  }

  stepMachines(dt) {
    const L = this.lists;
    let active = 0;
    for (const e of L.extract || []) {
      if (!e.recipe) { e.status = 'nodeposit'; continue; }
      const t = this.outItem(e);
      if (e.out > 0 && this.pushOut(e, t)) e.out--;
      if (e.out >= 4) { e.status = 'blocked'; continue; }
      if (e.sat <= 0) { e.status = e.net < 0 ? 'nonet' : 'nopower'; continue; }
      const r = RECIPE[e.recipe];
      e.prog += (dt * e.sat * e.f * this.speedMul) / r.t;
      e.anim += dt * e.sat;
      e.status = e.sat < 0.99 ? 'lowpower' : 'ok';
      active++;
      if (e.prog >= 1) { e.prog -= 1; e.out++; this.produced(t, 1); }
    }
    for (const e of L.craft || []) {
      if (!e.recipe) { e.status = 'norecipe'; continue; }
      const t = this.outItem(e);
      if (e.out > 0 && this.pushOut(e, t)) e.out--;
      if (!e.working) {
        if (this.canStart(e)) {
          const r = RECIPE[e.recipe];
          for (const [id, n] of Object.entries(r.in)) { const k = ITEM_IDX[id]; e.inb[k] -= n; this.bUse[this.bucket][k] += n; }
          e.working = true;
          e.prog = 0;
        } else {
          const r = RECIPE[e.recipe];
          e.status = e.out + Object.values(r.out)[0] > Math.max(4, Object.values(r.out)[0] * 3) ? 'blocked' : 'noinput';
          continue;
        }
      }
      if (e.sat <= 0) { e.status = e.net < 0 ? 'nonet' : 'nopower'; continue; }
      const r = RECIPE[e.recipe];
      e.prog += (dt * e.sat * this.speedMul) / r.t;
      e.anim += dt * e.sat;
      e.status = e.sat < 0.99 ? 'lowpower' : 'ok';
      active++;
      if (e.prog >= 1) {
        e.prog = 0; e.working = false;
        const n = Object.values(r.out)[0];
        e.out += n;
        this.produced(t, n);
      }
    }
    for (const e of L.recycle || []) {
      if (e.out.length && this.pushOut(e, e.out[0])) e.out.shift();
      if (!e.working) {
        if (e.inItem >= 0 && e.out.length < 8) { e.working = true; e.prog = 0; }
        else { e.status = e.out.length >= 8 ? 'blocked' : 'noinput'; continue; }
      }
      if (e.sat <= 0) { e.status = e.net < 0 ? 'nonet' : 'nopower'; continue; }
      e.prog += (dt * e.sat * this.speedMul) / 4;
      e.anim += dt * e.sat;
      e.status = 'ok';
      active++;
      if (e.prog >= 1) {
        const r = RECIPES.find((rr) => rr.out[ITEMS[e.inItem].id] && Object.keys(rr.in).length);
        const outN = r.out[ITEMS[e.inItem].id];
        for (const [id, n] of Object.entries(r.in)) {
          const exp = (n / outN) * 0.6;
          let k = Math.floor(exp) + (this.rng() < exp - Math.floor(exp) ? 1 : 0);
          while (k-- > 0) e.out.push(ITEM_IDX[id]);
        }
        e.inItem = -1; e.working = false; e.prog = 0;
      }
    }
    for (const e of L.storage || []) {
      if (e.q.length && e.outT && this.pushOut(e, e.q[0])) e.q.shift();
      e.status = 'ok';
    }
    for (const e of L.burner || []) e.status = e.energy > 0 || e.fuel.length ? (e.load > 0.01 ? 'ok' : 'idle') : 'nofuel';
    for (const e of L.wind || []) e.status = 'ok';
    for (const e of L.solar || []) e.status = this.sun > 0.02 ? 'ok' : 'idle';
    // nodes
    for (const e of L.splitter || []) {
      if (!e.buf) continue;
      const outs = [(e.r + 3) & 3, e.r, (e.r + 1) & 3];
      for (let k = 0; k < 3; k++) {
        const d = outs[(e.rr + k) % 3];
        if (this.giveTo(e.x + DX[d], e.z + DZ[d], d, e.buf, idxOf(e.x, e.z))) { e.buf = null; e.rr = (e.rr + k + 1) % 3; break; }
      }
    }
    for (const e of L.merger || []) {
      e.offerPrev = e.offer; e.offer = 0;
      if (e.buf && this.giveTo(e.x + DX[e.r], e.z + DZ[e.r], e.r, e.buf, idxOf(e.x, e.z))) e.buf = null;
    }
    for (const e of L.sorter || []) {
      if (!e.buf) { e.status = 'ok'; continue; }
      if (e.sat <= 0) { e.status = 'nopower'; continue; }
      e.status = 'ok';
      const match = e.filter < 0 || e.buf.t === e.filter;
      const outs = match ? [e.r] : [(e.r + 3) & 3, (e.r + 1) & 3];
      for (let k = 0; k < outs.length; k++) {
        const d = outs[(e.rr + k) % outs.length];
        if (this.giveTo(e.x + DX[d], e.z + DZ[d], d, e.buf, idxOf(e.x, e.z))) { e.buf = null; if (!match) e.rr = (e.rr + k + 1) % 2; break; }
      }
    }
    for (const e of L.arm || []) this.stepArm(e, dt);
    this.activeCount = active;
    if (active > this.st.maxActive) this.st.maxActive = active;
  }

  takeFrom(o, filter, armCell) {
    if (!o) return null;
    const k = o.def.kind;
    const ok = (t) => filter < 0 || t === filter;
    if (k === 'belt') {
      for (let i = 0; i < o.items.length; i++) if (ok(o.items[i].t)) return o.items.splice(i, 1)[0];
      return null;
    }
    if ((k === 'craft' || k === 'extract') && o.out > 0 && o.recipe) { const t = this.outItem(o); if (ok(t)) { o.out--; return { t, p: 0.5, pp: 0.5 }; } }
    if (k === 'recycle' && o.out.length && ok(o.out[0])) return { t: o.out.shift(), p: 0.5, pp: 0.5 };
    if (k === 'storage') { const i = o.q.findIndex(ok); if (i >= 0) return { t: o.q.splice(i, 1)[0], p: 0.5, pp: 0.5 }; }
    if (k === 'hq' && filter >= 0 && this.stock[filter] >= 1) { this.stock[filter] -= 1; return { t: filter, p: 0.5, pp: 0.5 }; }
    if ((k === 'splitter' || k === 'merger' || k === 'sorter') && o.buf && ok(o.buf.t)) { const b = o.buf; o.buf = null; return b; }
    return null;
  }

  stepArm(e, dt) {
    const sp = (dt * this.armMul * Math.max(0, e.sat)) / 0.55;
    if (e.sat <= 0) { e.status = 'nopower'; return; }
    e.status = 'ok';
    const bx = e.x - DX[e.r], bz = e.z - DZ[e.r];
    if (e.state === 0) {
      e.phase = Math.max(0, e.phase - sp);
      if (e.phase > 0) return;
      const it = this.takeFrom(this.at(bx, bz), e.filter, idxOf(e.x, e.z));
      if (it) { e.held = it; e.state = 1; } else e.status = 'noinput';
    } else if (e.state === 1) {
      e.phase = Math.min(1, e.phase + sp);
      if (e.phase >= 1) e.state = 2;
    } else if (e.state === 2) {
      if (this.giveTo(e.x + DX[e.r], e.z + DZ[e.r], e.r, e.held, idxOf(e.x, e.z))) { e.held = null; e.state = 0; }
      else e.status = 'blocked';
    }
    e.anim += dt;
  }

  // ---------- one step ----------
  step(dt = TICK) {
    if (this.dirtyLinks) this.relink();
    this.time += dt;
    this.st.playTime += dt;
    // day, sun and wind
    this.dayPhase = this.fixedDay ? 0.42 : (this.time / DAY_LEN + 0.34) % 1;
    const d = this.dayPhase;
    const el = d > 0.2 && d < 0.8 ? Math.sin(((d - 0.2) / 0.6) * Math.PI) : 0;
    this.sun = el > 0 ? Math.min(1, Math.pow(el, 0.7) * 1.08) : 0;
    const w = Math.sin(this.time / 97) * 0.45 + Math.sin(this.time / 233 + 1.3) * 0.35 + Math.sin(this.time / 541 + 2.1) * 0.2;
    this.wind = 0.5 + 0.42 * (w + 1); // 0.5..1.34 → 30..80 kW
    this.stepPower(dt);
    this.stepMachines(dt);
    this.stepBelts(dt);
    // market recovers
    const decay = Math.exp(-dt / 60);
    for (let i = 0; i < NI; i++) this.recent[i] *= decay;
    // once per second
    this.secT += dt;
    if (this.secT >= 1) { this.secT -= 1; this.second(); }
  }

  second() {
    // statistics buckets
    this.bucketT += 1;
    if (this.bucketT >= 5) {
      this.bucketT = 0;
      this.bucket = (this.bucket + 1) % 12;
      this.bIn[this.bucket] = 0; this.bOut[this.bucket] = 0; this.bInv[this.bucket] = 0; this.bProd[this.bucket] = 0;
      this.bItem[this.bucket].fill(0); this.bUse[this.bucket].fill(0);
    }
    this.histT += 1;
    if (this.histT >= 30) {
      this.histT = 0;
      this.hist.push({ t: Math.round(this.time), money: Math.round(this.sandbox ? 0 : this.money), inc: Math.round(this.incomePerMin()), exp: Math.round(this.expensePerMin()), inv: Math.round(this.investPerMin()), prod: Math.round(this.ratePerMin()), kw: Math.round(this.power.prod), worth: Math.round(this.worth()) });
      // keep two hours: after that every second point goes
      if (this.hist.length > 240) this.hist = this.hist.filter((_, i) => i % 2 === 0 || i > 200);
    }
    // upkeep
    if (!this.sandbox) {
      let c = 0;
      for (const e of this.ents.values()) c += e.def.cost;
      const u = (c * UPKEEP) / 60;
      this.money -= u;
      this.st.spent += u;
      this.bOut[this.bucket] += u;
      this.spentBy = this.spentBy || {};
      this.spentBy.upkeep = (this.spentBy.upkeep || 0) + u;
      this.upkeepPerMin = c * UPKEEP;
    }
    // surplus in the Zentrale
    for (let t = 0; t < NI; t++) {
      const m = this.sellMode[t];
      if (!m) continue;
      const keep = m === 2 ? 0 : KEEP;
      const n = Math.min(60, Math.floor(this.stock[t] - keep));
      if (n > 0) { this.stock[t] -= n; this.sell(t, n, 'hq'); }
    }
    // research
    if (this.research) {
      const r = RES[this.research.id];
      this.research.t += 1;
      if (this.research.t >= r.t) { const id = this.research.id; this.research = null; this.complete(id); }
    }
    // contracts
    for (const c of [...this.contracts]) {
      c.t += 1;
      if (c.t >= c.limit) {
        this.contracts.splice(this.contracts.indexOf(c), 1);
        this.stock[c.item] += c.got;
        this.emitEvent('contractFailed', { client: c.client, item: c.item });
      }
    }
    this.offers = this.offers.filter((o) => o.expires > this.time);
    this.nextOffer -= 1;
    if (this.nextOffer <= 0 && this.offers.length < 3) {
      const o = this.makeOffer();
      if (o) { this.offers.push(o); this.emitEvent('offer', { id: o.id }); }
      this.nextOffer = 90 + this.rng() * 90;
    }
    // market events
    this.nextMarketEvent -= 1;
    if (this.marketEvent && this.time > this.marketEvent.until) this.marketEvent = null;
    if (this.nextMarketEvent <= 0) {
      this.nextMarketEvent = 300 + this.rng() * 240;
      const avail = [];
      for (const r of RECIPES) if (this.unlockR.has(r.id)) for (const id of Object.keys(r.out)) if (!RAW[ITEM_IDX[id]]) avail.push(ITEM_IDX[id]);
      if (avail.length) {
        const t = avail[(this.rng() * avail.length) | 0];
        this.marketEvent = { t, mul: 1.5, until: this.time + 180 };
        this.emitEvent('market', { item: t });
      }
    }
    const rate = this.ratePerMin();
    if (rate > this.st.maxRate) this.st.maxRate = rate;
    this.checkGoals();
  }

  // ---------- goals ----------
  goalProgress(g) {
    switch (g.kind) {
      case 'produced': return this.st.produced[ITEM_IDX[g.item]];
      case 'sold': return this.st.soldValue;
      case 'auto': return this.autoLine > 0 ? 1 : 0;
      case 'rate': return this.st.maxRate;
      case 'active': return this.st.maxActive;
      case 'research': return this.done.has(g.id2) ? 1 : 0;
      case 'plots': return this.sandbox ? 0 : this.plotsBought;
      case 'power': return this.st.maxPower;
      case 'worth': return this.worth();
      default: return 0;
    }
  }
  checkGoals() {
    if (this.sandbox) return;
    for (const g of GOALS) {
      if (this.goals.has(g.id)) continue;
      if (this.goalProgress(g) >= g.n) {
        this.goals.add(g.id);
        if (g.reward) this.earn(g.reward, 'goal');
        this.emitEvent('goal', { id: g.id });
      }
    }
  }

  // ---------- figures ----------
  sumB(a) { let s = 0; for (const v of a) s += v; return s; }
  incomePerMin() { return this.sumB(this.bIn); }
  expensePerMin() { return this.sumB(this.bOut); }
  investPerMin() { return this.sumB(this.bInv); }
  profitPerMin() { return this.incomePerMin() - this.expensePerMin(); }
  ratePerMin() { return this.sumB(this.bProd); }
  itemRate(t) { let s = 0; for (const b of this.bItem) s += b[t]; return s; }
  itemUse(t) { let s = 0; for (const b of this.bUse) s += b[t]; return s; }
  worth() {
    let v = this.sandbox ? 0 : this.money;
    for (const e of this.ents.values()) v += e.def.cost * REFUND;
    for (let t = 0; t < NI; t++) v += this.stock[t] * VAL[t];
    v += this.plotsBought * 1000;
    return v;
  }
  onBelts() {
    const n = new Float64Array(NI);
    for (const b of this.belts) for (const it of b.items) n[it.t]++;
    return n;
  }
  inStorage() {
    const n = new Float64Array(NI);
    for (const e of this.lists.storage || []) for (const t of e.q) n[t]++;
    return n;
  }

  // ---------- save ----------
  serialize() {
    const ents = [];
    for (const e of this.ents.values()) {
      const o = [e.def.idx, e.x, e.z, e.r];
      const k = e.def.kind, x = {};
      if (k === 'belt') { if (e.items.length) x.i = e.items.map((it) => [it.t, Math.round(it.p * 1000) / 1000]); }
      else if (k === 'craft') { x.rc = e.recipe; x.ib = e.inb; x.o = e.out; x.pg = Math.round(e.prog * 1000) / 1000; x.w = e.working ? 1 : 0; }
      else if (k === 'extract') { x.o = e.out; x.pg = Math.round(e.prog * 1000) / 1000; }
      else if (k === 'recycle') { x.ii = e.inItem; x.oq = e.out; x.pg = e.prog; x.w = e.working ? 1 : 0; }
      else if (k === 'storage') { x.q = e.q; }
      else if (k === 'burner') { x.f = e.fuel; x.en = Math.round(e.energy); }
      else if (k === 'battery') { x.c = Math.round(e.charge); }
      if (e.buf) x.b = e.buf.t;
      if (e.held) { x.h = e.held.t; x.st = e.state; x.ph = e.phase; }
      if (e.filter != null && e.filter >= 0) x.fl = e.filter;
      if (Object.keys(x).length) o.push(x);
      ents.push(o);
    }
    return {
      v: SAVE_VERSION, game: 'factorytycoon', mode: this.mode, seed: this.seed, time: Math.round(this.time * 100) / 100,
      money: this.sandbox ? 0 : Math.round(this.money * 100) / 100, savedAt: new Date().toISOString(),
      plots: Array.from(this.plots).join(''), plotsBought: this.plotsBought,
      trees: rle(this.trees),
      ents, stock: Array.from(this.stock).map((v) => Math.round(v)), sellMode: Array.from(this.sellMode),
      recent: Array.from(this.recent).map((v) => Math.round(v * 10) / 10), marketEvent: this.marketEvent,
      done: [...this.done], research: this.research, goals: [...this.goals], autoLine: this.autoLine,
      offers: this.offers, contracts: this.contracts, contractSeq: this.contractSeq,
      st: { ...this.st, produced: Array.from(this.st.produced), sold: Array.from(this.st.sold) },
      hist: this.hist, earnedBy: this.earnedBy || {}, spentBy: this.spentBy || {}, nextId: this.nextId,
    };
  }

  static deserialize(d) {
    if (!d || typeof d !== 'object' || d.game !== 'factorytycoon') throw new Error('Kein Speicherstand von Factory Tycoon');
    d = migrate(d);
    const s = new Sim({ mode: d.mode === 'sandbox' ? 'sandbox' : 'tycoon', seed: d.seed >>> 0 });
    s.generate();
    s.time = +d.time || 0;
    if (!s.sandbox) s.money = Number.isFinite(+d.money) ? +d.money : START.money;
    const pl = String(d.plots || '');
    for (let i = 0; i < s.plots.length; i++) s.plots[i] = pl[i] === '1' ? 1 : 0;
    if (s.sandbox) s.plots.fill(1);
    s.plotsBought = d.plotsBought | 0;
    if (d.trees) { const t = unrle(d.trees, MAP * MAP); if (t) s.trees.set(t); }
    s.complete('basis', true);
    for (const id of d.done || []) if (RES[id]) s.complete(id, true);
    if (s.sandbox) for (const r of RESEARCH) s.complete(r.id, true);
    if (d.research && RES[d.research.id] && !s.done.has(d.research.id)) s.research = { id: d.research.id, t: +d.research.t || 0 };
    const okItem = (t) => Number.isInteger(t) && t >= 0 && t < NI;
    for (const o of d.ents || []) {
      try {
        const def = BUILDINGS[o[0]];
        if (!def) continue;
        const [, x, z, r, x2 = {}] = o;
        if (!inMap(x, z) || !inMap(x + def.s - 1, z + def.s - 1)) continue;
        let free = true;
        for (let zz = z; zz < z + def.s; zz++) for (let xx = x; xx < x + def.s; xx++) if (s.grid[idxOf(xx, zz)]) free = false;
        if (!free) continue;
        if (def.kind === 'hq' && s.hq) continue;
        const e = s.addEnt(def.id, x, z, r, true);
        const k = def.kind;
        if (k === 'hq') s.hq = e;
        if (k === 'belt' && Array.isArray(x2.i)) e.items = x2.i.filter((a) => okItem(a[0])).slice(0, 7).map(([t, p]) => ({ t, p: clamp(+p || 0, 0, 1.5), pp: clamp(+p || 0, 0, 1.5) })).sort((a, b) => b.p - a.p);
        if (k === 'craft') {
          if (x2.rc && RECIPE[x2.rc]?.m === def.id) e.recipe = x2.rc;
          e.inb = {};
          for (const [t, n] of Object.entries(x2.ib || {})) if (okItem(+t)) e.inb[+t] = Math.max(0, n | 0);
          e.out = Math.max(0, x2.o | 0); e.prog = clamp(+x2.pg || 0, 0, 1); e.working = !!x2.w && !!e.recipe;
        }
        if (k === 'extract') { e.out = Math.max(0, x2.o | 0); e.prog = clamp(+x2.pg || 0, 0, 1); }
        if (k === 'recycle') { e.inItem = okItem(x2.ii) ? x2.ii : -1; e.out = (x2.oq || []).filter(okItem); e.prog = clamp(+x2.pg || 0, 0, 1); e.working = !!x2.w && e.inItem >= 0; }
        if (k === 'storage') e.q = (x2.q || []).filter(okItem);
        if (k === 'burner') { e.fuel = (x2.f || []).filter(okItem).slice(0, 10); e.energy = Math.max(0, +x2.en || 0); }
        if (k === 'battery') e.charge = clamp(+x2.c || 0, 0, def.cap);
        if (okItem(x2.b)) e.buf = { t: x2.b, p: 0.5, pp: 0.5 };
        if (okItem(x2.h)) { e.held = { t: x2.h, p: 0.5, pp: 0.5 }; e.state = x2.st === 2 ? 2 : 1; e.phase = clamp(+x2.ph || 0, 0, 1); }
        if (okItem(x2.fl)) e.filter = x2.fl;
      } catch (err) { /* skip a broken entry, keep the rest */ }
    }
    if (!s.hq) {
      // a damaged save without the Zentrale: clear its place and build it again
      const c = MAP / 2 - 2;
      for (let zz = c; zz < c + 4; zz++) for (let xx = c; xx < c + 4; xx++) { const o = s.at(xx, zz); if (o) s.remove(o.id, false); }
      s.hq = s.addEnt('zentrale', c, c, 0, true);
    }
    for (const e of s.ents.values()) s.setupExtractor(e);
    const arr = (a, n, f) => { const out = new Float64Array(n); if (Array.isArray(a)) for (let i = 0; i < n; i++) out[i] = Math.max(0, +a[i] || 0); return f ? f(out) : out; };
    s.stock = arr(d.stock, NI);
    if (Array.isArray(d.sellMode)) for (let i = 0; i < NI; i++) s.sellMode[i] = d.sellMode[i] === 0 || d.sellMode[i] === 2 ? d.sellMode[i] : 1;
    s.recent = arr(d.recent, NI);
    if (d.marketEvent && okItem(d.marketEvent.t)) s.marketEvent = { t: d.marketEvent.t, mul: +d.marketEvent.mul || 1.5, until: +d.marketEvent.until || 0 };
    s.goals = new Set((d.goals || []).filter((g) => GOALS.some((x) => x.id === g)));
    s.autoLine = d.autoLine | 0;
    const okC = (c) => c && okItem(c.item) && c.n > 0;
    s.offers = (d.offers || []).filter(okC);
    s.contracts = (d.contracts || []).filter(okC).slice(0, 3);
    s.contractSeq = Math.max(d.contractSeq | 0, 1, ...s.offers.map((c) => c.id + 1), ...s.contracts.map((c) => c.id + 1));
    if (d.st) {
      for (const k of Object.keys(s.st)) if (typeof s.st[k] === 'number' && Number.isFinite(+d.st[k])) s.st[k] = +d.st[k];
      s.st.produced = arr(d.st.produced, NI);
      s.st.sold = arr(d.st.sold, NI);
      if (Number.isFinite(+d.st.refunds)) s.st.refunds = +d.st.refunds;
    }
    s.hist = Array.isArray(d.hist) ? d.hist.slice(-240) : [];
    s.earnedBy = d.earnedBy || {}; s.spentBy = d.spentBy || {};
    s.nextId = Math.max(s.nextId, d.nextId | 0);
    s.version++;
    return s;
  }
}

// older saves: fill in what later versions added
export function migrate(d) {
  d = { ...d };
  const v = d.v | 0;
  if (v < 2) { d.sellMode = d.sellMode || null; d.offers = d.offers || []; }
  if (v < 3) { d.hist = d.hist || []; }
  if (v > SAVE_VERSION) console.warn('Factory Tycoon: Speicherstand aus einer neueren Version');
  d.v = SAVE_VERSION;
  return d;
}

function rle(a) {
  let out = '', cur = a[0], n = 0;
  for (let i = 0; i <= a.length; i++) {
    if (i < a.length && a[i] === cur) { n++; continue; }
    out += cur + ':' + n + ',';
    cur = a[i]; n = 1;
  }
  return out;
}
function unrle(s, len) {
  const out = new Uint8Array(len);
  let i = 0;
  for (const part of String(s).split(',')) {
    if (!part) continue;
    const [v, n] = part.split(':').map(Number);
    if (!Number.isFinite(n)) return null;
    out.fill(v ? 1 : 0, i, Math.min(len, i + n));
    i += n;
  }
  return i === len ? out : null;
}
