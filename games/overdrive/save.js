// The player's progress in this browser: money, cars, blueprints, upgrades, fuel, career,
// daily state and settings. Plus the economy rules (rewards, packs, level ups).
import { CARS, carById, CLASSES, bpFor, BP_TABLE, upgradeCost, partsFor, levelCap, MAX_LEVEL, STAT_KEYS, perf, fuelMax, fuelSecs, refuelCost, defaultPaint } from './data/cars.js';
import { EVENTS, CHAPTERS } from './data/career.js';
import { dailyFor, LOGIN, TASKS } from './data/daily.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { zurichDate, rngKit, clamp } from './util.js';

const KEY = 'overdrivex.v1';
const START_CAR = 'kz-raijin';

function fresh() {
  return {
    v: 1, game: 'overdrivex', created: Date.now(),
    credits: 30000, tokens: 100, xp: 0, level: 1,
    wild: { D: 2, C: 0, B: 0, A: 0, S: 0 }, parts: { D: 2, C: 0, B: 0, A: 0, S: 0 },
    cars: { [START_CAR]: { bp: 0, stars: 1, up: { top: 0, acc: 0, han: 0, nit: 0 }, paint: null, fuel: 6, fuelAt: Date.now() } },
    current: START_CAR,
    career: {}, daily: { day: '', runs: {}, prog: {}, claimed: {}, chest: false, freePack: false }, login: { lastDay: '', idx: 0 },
    stats: { races: 0, wins: 0, km: 0, kd: 0, rolls: 0, spins: 0, nitroT: 0, wrecked: 0, takedowns: 0, drift: 0, objects: 0, busted: 0, escaped: 0, online: 0, near: 0, perfect: 0, shock: 0, top: 0 },
    records: {}, best: {}, packs: 0, settings: { ...DEFAULT_SETTINGS }, seenTutorial: false,
  };
}

export class Save {
  constructor() { this.d = fresh(); this.listeners = new Set(); this.timer = 0; }
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && raw.game === 'overdrivex') {
        const f = fresh();
        this.d = { ...f, ...raw, settings: { ...f.settings, ...(raw.settings || {}) }, stats: { ...f.stats, ...(raw.stats || {}) }, wild: { ...f.wild, ...(raw.wild || {}) }, parts: { ...f.parts, ...(raw.parts || {}) }, daily: { ...f.daily, ...(raw.daily || {}) }, login: { ...f.login, ...(raw.login || {}) } };
        for (const id of Object.keys(this.d.cars)) if (!carById(id)) delete this.d.cars[id];
        if (!this.d.cars[this.d.current]) this.d.current = Object.keys(this.d.cars)[0] || START_CAR;
        if (!Object.keys(this.d.cars).length) this.d.cars[START_CAR] = fresh().cars[START_CAR];
      }
    } catch { /* storage blocked */ }
    this.ensureDay();
    return this;
  }
  save(now = false) {
    clearTimeout(this.timer);
    const w = () => { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* full or blocked */ } for (const f of this.listeners) f(); };
    if (now) w(); else this.timer = setTimeout(w, 250);
  }
  on(f) { this.listeners.add(f); } off(f) { this.listeners.delete(f); }
  reset() { this.d = { ...fresh(), settings: this.d.settings }; this.save(true); }

  // ---------- cars ----------
  own(id) { return this.d.cars[id] || null; }
  owned(id) { return (this.d.cars[id]?.stars || 0) > 0; }
  ownedList() { return CARS.filter((c) => this.owned(c.id)); }
  perfOf(id) { return perf(carById(id), this.own(id) || { stars: 1, up: {} }); }
  paintOf(id) { return { ...defaultPaint(carById(id)), ...(this.own(id)?.paint || {}) }; }
  setPaint(id, p) { const o = this.ensureCar(id); o.paint = { ...(o.paint || {}), ...p }; this.save(); }
  ensureCar(id) { return (this.d.cars[id] ||= { bp: 0, stars: 0, up: { top: 0, acc: 0, han: 0, nit: 0 }, paint: null, fuel: fuelMax(carById(id)), fuelAt: Date.now() }); }
  // blueprints: unlock automatically when enough are collected; returns {unlocked}
  addBp(id, n) {
    const car = carById(id); if (!car) return {};
    const o = this.ensureCar(id);
    o.bp += n;
    let unlocked = false;
    if (o.stars === 0 && o.bp >= BP_TABLE[car.cls][0]) { o.bp -= BP_TABLE[car.cls][0]; o.stars = 1; unlocked = true; o.fuel = fuelMax(car); }
    this.save();
    return { unlocked };
  }
  bpNeed(id) { const car = carById(id), o = this.own(id); const st = o?.stars || 0; return st >= car.stars ? null : bpFor(car, st); }
  canStarUp(id) { const car = carById(id), o = this.own(id); if (!o || o.stars >= car.stars || o.stars === 0) return false; return o.bp + this.d.wild[car.cls] >= bpFor(car, o.stars); }
  starUp(id) {
    const car = carById(id), o = this.own(id);
    if (!this.canStarUp(id)) return false;
    let need = bpFor(car, o.stars);
    const use = Math.min(o.bp, need); o.bp -= use; need -= use;
    this.d.wild[car.cls] -= need;
    o.stars++;
    this.save(); return true;
  }
  upgradeInfo(id, stat) {
    const car = carById(id), o = this.own(id); if (!o?.stars) return null;
    const lvl = o.up[stat] || 0, cap = levelCap(car, o.stars);
    if (lvl >= MAX_LEVEL) return { max: true, lvl, cap };
    return { lvl, cap, locked: lvl >= cap, cost: upgradeCost(car, lvl), parts: partsFor(lvl + 1), ok: lvl < cap && this.d.credits >= upgradeCost(car, lvl) && this.d.parts[car.cls] >= partsFor(lvl + 1) };
  }
  upgrade(id, stat) {
    const info = this.upgradeInfo(id, stat); if (!info?.ok) return false;
    const car = carById(id), o = this.own(id);
    this.d.credits -= info.cost; this.d.parts[car.cls] -= info.parts; o.up[stat] = (o.up[stat] || 0) + 1;
    this.save(); return true;
  }

  // ---------- fuel ----------
  fuel(id) {
    const car = carById(id), o = this.own(id); if (!o?.stars) return { n: 0, max: fuelMax(car), next: 0 };
    const max = fuelMax(car), per = fuelSecs(car) * 1000, now = Date.now();
    if (o.fuel >= max) { o.fuelAt = now; return { n: max, max, next: 0 }; }
    const gained = Math.floor((now - o.fuelAt) / per);
    if (gained > 0) { o.fuel = Math.min(max, o.fuel + gained); o.fuelAt += gained * per; if (o.fuel >= max) o.fuelAt = now; }
    return { n: o.fuel, max, next: o.fuel >= max ? 0 : per - (now - o.fuelAt) };
  }
  useFuel(id) { const f = this.fuel(id); if (f.n <= 0) return false; const o = this.own(id); if (o.fuel >= f.max) o.fuelAt = Date.now(); o.fuel--; this.save(); return true; }
  refuel(id) { const car = carById(id), c = refuelCost(car); if (this.d.credits < c) return false; this.d.credits -= c; const o = this.own(id); o.fuel = fuelMax(car); o.fuelAt = Date.now(); this.save(); return true; }

  // ---------- money and level ----------
  add(r) {
    // r: { credits, tokens, xp, wild: n | {cls:n}, parts: {cls:n}, bp: {car, n}, pack }
    const gained = [];
    if (r.credits) { this.d.credits += r.credits; }
    if (r.tokens) { this.d.tokens += r.tokens; }
    if (r.wild) { if (typeof r.wild === 'number') { const cls = CLASSES[Math.floor(Math.random() * 5)]; this.d.wild[cls] += r.wild; gained.push({ wild: cls, n: r.wild }); } else for (const [k, v] of Object.entries(r.wild)) this.d.wild[k] += v; }
    if (r.parts) for (const [k, v] of Object.entries(r.parts)) this.d.parts[k] += v;
    if (r.bp) { const u = this.addBp(r.bp.car, r.bp.n); if (u.unlocked) gained.push({ unlocked: r.bp.car }); }
    let levelUps = [];
    if (r.xp) levelUps = this.addXp(r.xp);
    this.save();
    return { gained, levelUps };
  }
  xpNeed(l = this.d.level) { return 500 + l * 220; }
  addXp(x) {
    this.d.xp += x; const ups = [];
    while (this.d.xp >= this.xpNeed()) {
      this.d.xp -= this.xpNeed(); this.d.level++;
      const rw = { credits: 4000 + this.d.level * 1200, tokens: 15 + (this.d.level % 5 === 0 ? 60 : 0) };
      this.d.credits += rw.credits; this.d.tokens += rw.tokens;
      if (this.d.level % 3 === 0) rw.pack = this.d.level % 6 === 0 ? 'pro' : 'standard';
      ups.push({ level: this.d.level, ...rw });
    }
    return ups;
  }

  // ---------- packs ----------
  openPack(kind, cls) {
    const r = rngKit(Date.now() ^ (this.d.packs * 7919));
    this.d.packs++;
    const cards = [];
    const bpCard = (classes, lo, hi) => { const pool = CARS.filter((c) => classes.includes(c.cls)); const car = r.pick(pool); const n = r.i(lo, hi); const u = this.addBp(car.id, n); cards.push({ type: 'bp', car: car.id, n, unlocked: u.unlocked, rare: car.cls === 'S' || car.cls === 'A' }); };
    const wildCard = (classes, n) => { const c = r.pick(classes); this.d.wild[c] += n; cards.push({ type: 'wild', cls: c, n, rare: c === 'S' }); };
    const partsCard = (classes, n) => { const c = r.pick(classes); this.d.parts[c] += n; cards.push({ type: 'parts', cls: c, n }); };
    const crCard = (n) => { this.d.credits += n; cards.push({ type: 'credits', n }); };
    if (kind === 'standard' || kind === 'free') { bpCard(['D', 'C'], 2, 4); bpCard(['D', 'C', 'B'], 1, 3); if (r.chance(0.5)) partsCard(['D', 'C'], 1); else crCard(r.i(3, 8) * 1000); }
    else if (kind === 'pro') { bpCard(['B', 'A'], 2, 4); bpCard(['C', 'B', 'A'], 2, 4); partsCard(['B', 'A'], r.i(1, 2)); if (r.chance(0.45)) wildCard(['B', 'A'], 2); else crCard(r.i(8, 15) * 1000); }
    else if (kind === 'elite') { bpCard(['S'], 3, 5); bpCard(['A', 'S'], 3, 5); bpCard(['A'], 2, 4); partsCard(['A', 'S'], 2); wildCard(['A', 'S'], r.i(2, 3)); }
    else if (kind === 'class') { const c = cls === 'any' || !cls ? r.pick(CLASSES) : cls; bpCard([c], 2, 4); bpCard([c], 2, 4); bpCard([c], 1, 3); partsCard([c], 1); }
    else if (kind === 'joker') { wildCard(['D', 'C'], 3); wildCard(['B', 'A'], 2); wildCard(['A', 'S'], 2); }
    this.save();
    return cards;
  }

  // ---------- career ----------
  careerStars(ch) { let s = 0; for (const e of EVENTS) if (!ch || e.chapter === ch) s += this.d.career[e.id]?.stars || 0; return s; }
  chapterOpen(ch) { const c = CHAPTERS.find((x) => x.id === ch); return !!c && this.careerStars() >= c.need; }
  setCareer(id, stars, extra = {}) { const c = (this.d.career[id] ||= { stars: 0 }); const before = c.stars; c.stars = Math.max(c.stars, stars); Object.assign(c, extra); this.save(); return before; }

  // ---------- daily ----------
  ensureDay() {
    const day = zurichDate(), D = this.d.daily;
    if (D.day !== day) { this.d.daily = { day, runs: {}, prog: {}, claimed: {}, chest: false, freePack: false }; }
    return this.d.daily;
  }
  today() { this.ensureDay(); return dailyFor(this.d.daily.day); }
  runsLeft(ev) { const D = this.ensureDay(); return Math.max(0, (ev.runs || 0) - (D.runs[ev.id] || 0)); }
  useRun(ev) { const D = this.ensureDay(); D.runs[ev.id] = (D.runs[ev.id] || 0) + 1; this.save(); }
  task(k, n) { const D = this.ensureDay(); D.prog[k] = (D.prog[k] || 0) + n; this.save(); }
  taskState() { const D = this.ensureDay(), t = this.today().tasks; return t.map((x) => ({ ...x, have: Math.min(x.n, D.prog[x.k] || 0), done: (D.prog[x.k] || 0) >= x.n, claimed: !!D.claimed[x.k] })); }
  claimTask(k) { const st = this.taskState().find((x) => x.k === k); if (!st || !st.done || st.claimed) return null; this.d.daily.claimed[k] = true; this.add(st.reward); return st.reward; }
  chestReady() { const st = this.taskState(); return st.every((x) => x.claimed) && !this.d.daily.chest; }
  claimChest() { if (!this.chestReady()) return null; this.d.daily.chest = true; const r = { tokens: 40, credits: 10000 }; this.add(r); return r; }
  loginReward() {
    const day = zurichDate(), L = this.d.login;
    if (L.lastDay === day) return null;
    const rw = LOGIN[L.idx % LOGIN.length];
    L.lastDay = day; L.idx++;
    return { day: (L.idx - 1) % LOGIN.length + 1, rw };
  }

  // ---------- after a race ----------
  stat(key, n) { this.d.stats[key] = (this.d.stats[key] || 0) + n; }
  summary() {
    return { stars: this.careerStars(), cars: this.ownedList().length, level: this.d.level, maxStars: EVENTS.length * 3, events: Object.values(this.d.career).filter((c) => c.stars > 0).length, records: this.d.records };
  }
}

// race rewards: credits and xp from place, mode and stunts
export function raceRewards(res, p, ev, cls) {
  const base = { D: 2200, C: 3600, B: 5400, A: 8000, S: 11500 }[cls || 'C'];
  const placeK = [1, 0.75, 0.6, 0.5, 0.42, 0.36, 0.3, 0.26][Math.min(7, Math.max(0, p.place - 1))];
  const st = p.st;
  const bonus = st.kd * 160 + st.rolls * 140 + st.flats * 120 + st.spins * 60 + st.near * 40 + st.perfect * 80 + st.shock * 120 + st.objects * 15 + st.takedowns * 300 + Math.round(st.drift * 0.4);
  let credits = Math.round((base * (res.total > 1 ? placeK : 0.7) + bonus) / 10) * 10;
  const xp = Math.round(60 + (res.total > 1 ? (res.total - p.place) * 12 : 30) + st.kd * 8 + st.rolls * 6 + st.near * 2 + st.takedowns * 15);
  return { credits, xp, bonus };
}
