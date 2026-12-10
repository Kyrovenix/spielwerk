// Game state and saves: credits, research, hangar, own aircraft, statistics, challenges and
// discoveries. Career and sandbox are stored separately in the browser (localStorage, like the
// other games of the site) with a backup of the previous save; export and import as a file.
import { PARTS, PART, TECH, TECH_BY, HANGAR_LEVELS, FUEL_PRICE, KWH_PRICE } from './parts.js';
import { Design } from './design.js';

const P = 'aircraftassembly';
export const SETTINGS_KEY = P + '.settings';
export const BEST_KEY = P + '.best';
export const START_MONEY = 12000;
export const REPAIR_RATE = 0.4;

function get(k) { try { return localStorage.getItem(k); } catch { return null; } }
function set(k, v) { localStorage.setItem(k, v); }
function del(k) { try { localStorage.removeItem(k); } catch { /* blocked */ } }

export function newState(mode) {
  return {
    game: 'aircraftassembly', v: 1, mode, created: new Date().toISOString(), savedAt: null,
    money: mode === 'sandbox' ? Infinity : START_MONEY,
    techs: mode === 'sandbox' ? TECH.map((t) => t.id) : ['basis'],
    hangar: 0,
    designs: [],
    active: null,
    location: 'HFS',
    missions: 0,
    offers: {},
    offerSeed: 1,
    challenges: {},
    discovered: {},
    visited: {},
    tutorial: { done: mode === 'sandbox', step: 0 },
    quests: {},
    stats: { flights: 0, flightTime: 0, distance: 0, cargo: 0, pax: 0, landings: 0, crashes: 0, maxAlt: 0, maxSpeed: 0, earned: 0, spent: 0, photos: 0, races: 0, gold: 0 },
    weather: 'clear', time: 10, timeFlow: 1,
  };
}

export class Career {
  constructor(state) {
    this.s = state;
    this.designs = (state.designs || []).map((d) => new Design(d));
  }
  static create(mode) { return new Career(newState(mode)); }
  get mode() { return this.s.mode; }
  get free() { return this.s.mode === 'sandbox'; }
  get money() { return this.s.money; }

  // ---------- money ----------
  canPay(v) { return this.free || this.s.money >= v - 0.01; }
  pay(v, what) {
    if (this.free || v <= 0) return true;
    if (this.s.money < v - 0.01) return false;
    this.s.money -= v;
    this.s.stats.spent += v;
    void what;
    return true;
  }
  earn(v) { if (this.free) return; this.s.money += v; this.s.stats.earned += v; }

  // ---------- research ----------
  hasTech(id) { return this.s.techs.includes(id); }
  unlocked(partId) { const p = PART[partId]; return !!p && (this.free || this.hasTech(p.tech)); }
  techState(id) {
    const t = TECH_BY[id];
    if (this.hasTech(id)) return { done: true };
    const st = this.s.stats, req = t.req || {};
    const checks = [];
    if (req.missions) checks.push({ ok: this.s.missions >= req.missions, text: `${Math.min(this.s.missions, req.missions)} / ${req.missions} Aufträge` });
    if (req.cargo) checks.push({ ok: st.cargo >= req.cargo, text: `${Math.min(Math.round(st.cargo), req.cargo)} / ${req.cargo} kg Fracht geliefert` });
    if (req.speed) checks.push({ ok: st.maxSpeed >= req.speed, text: `Höchsttempo ${Math.round(st.maxSpeed * 3.6)} / ${Math.round(req.speed * 3.6)} km/h` });
    if (req.techs) checks.push({ ok: this.s.techs.length - 1 >= req.techs, text: `${this.s.techs.length - 1} / ${req.techs} Forschungen` });
    // a tier needs at least one node of the tier below
    if (t.tier > 2 && !TECH.some((x) => x.tier === t.tier - 1 && this.hasTech(x.id))) checks.push({ ok: false, text: `Eine Forschung aus Stufe ${t.tier - 1}` });
    const ready = checks.every((c) => c.ok);
    return { done: false, ready, checks, afford: this.canPay(t.cost) };
  }
  research(id) {
    const t = TECH_BY[id], st = this.techState(id);
    if (st.done || !st.ready) return { ok: false, text: 'Die Voraussetzungen fehlen noch.' };
    if (!this.pay(t.cost, 'research')) return { ok: false, text: 'Nicht genug Credits.' };
    this.s.techs.push(id);
    return { ok: true, text: `${t.name} erforscht. Neue Bauteile sind im Hangar.` };
  }
  get tier() { let m = 1; for (const id of this.s.techs) m = Math.max(m, TECH_BY[id]?.tier || 1); return m; }

  // ---------- hangar ----------
  get slots() { return this.free ? 30 : HANGAR_LEVELS[this.s.hangar].slots; }
  upgradeHangar() {
    const next = HANGAR_LEVELS[this.s.hangar + 1];
    if (!next) return { ok: false, text: 'Der Hangar ist schon am grössten.' };
    if (!this.pay(next.cost, 'hangar')) return { ok: false, text: 'Nicht genug Credits.' };
    this.s.hangar++;
    return { ok: true, text: `${next.name}: Platz für ${next.slots} Flugzeuge.` };
  }
  design(id) { return this.designs.find((d) => d.id === id) || null; }
  get activeDesign() { return this.design(this.s.active) || this.designs[0] || null; }

  // what changing a design to its new state costs: new parts are bought, removed parts are
  // sold back for 80 %
  editCost(d) {
    const value = d.value();
    const paid = d.paid || 0;
    const diff = value - paid;
    return diff >= 0 ? diff : diff * 0.8;
  }
  // locked parts in a design (sandbox designs imported into the career)
  lockedParts(d) { return this.free ? [] : [...new Set(d.parts.filter((p) => !this.unlocked(p.type)).map((p) => PART[p.type].name))]; }

  // stores a design: pays for new parts. Returns { ok, text }
  commit(d) {
    const locked = this.lockedParts(d);
    if (locked.length) return { ok: false, text: `Noch nicht erforscht: ${locked.join(', ')}.` };
    const cost = this.editCost(d);
    if (cost > 0 && !this.canPay(cost)) return { ok: false, text: `Es fehlen ${Math.ceil(cost - this.s.money)} Credits für die neuen Bauteile.` };
    const isNew = !this.design(d.id);
    if (isNew && this.designs.length >= this.slots) return { ok: false, text: `Der Hangar ist voll (${this.slots} Plätze). Verkaufe ein Flugzeug oder baue den Hangar aus.` };
    // selling parts back is not income from flying
    if (cost > 0) this.pay(cost, 'parts'); else if (cost < 0 && !this.free) this.s.money += -cost;
    d.paid = d.value();
    d.updated = new Date().toISOString();
    // repaired parts are paid separately; new parts are new
    for (const k of Object.keys(d.damage || {})) if (!d.get(k)) delete d.damage[k];
    const copy = d.clone();
    copy.id = d.id;
    copy.paid = d.paid;
    if (isNew) this.designs.push(copy); else this.designs[this.designs.findIndex((x) => x.id === d.id)] = copy;
    this.s.active = d.id;
    return { ok: true, cost, text: cost > 0 ? `Gespeichert. Neue Bauteile: ${Math.round(cost)} Cr.` : cost < 0 ? `Gespeichert. Ausgebaute Teile verkauft: +${Math.round(-cost)} Cr.` : 'Gespeichert.' };
  }
  sell(id) {
    const d = this.design(id);
    if (!d) return 0;
    const v = Math.round((d.paid || 0) * 0.8);
    if (!this.free) this.s.money += v;
    this.designs = this.designs.filter((x) => x.id !== id);
    if (this.s.active === id) this.s.active = this.designs[0]?.id || null;
    return v;
  }
  rename(id, name) { const d = this.design(id); if (d) d.name = String(name).slice(0, 40) || d.name; }

  repairCost(d) {
    let c = 0;
    for (const [id, h] of Object.entries(d.damage || {})) { const p = d.get(id); if (p && h < 1) c += (1 - h) * PART[p.type].price * REPAIR_RATE; }
    return Math.round(c);
  }
  repair(d) {
    const c = this.repairCost(d);
    if (!c) return { ok: true, text: 'Nichts zu reparieren.' };
    let text = `Repariert für ${c} Cr.`;
    if (!this.canPay(c)) {
      // the insurance pays what the account cannot, so a career never gets stuck
      const own = Math.max(0, Math.floor(this.s.money));
      this.pay(own, 'repair');
      text = `Repariert. Du zahlst ${own} Cr, die Versicherung übernimmt ${c - own} Cr.`;
    } else this.pay(c, 'repair');
    d.damage = {};
    const stored = this.design(d.id);
    if (stored && stored !== d) stored.damage = {};
    return { ok: true, text };
  }
  fuelCost(fuelKg, kwh) { return this.free ? 0 : Math.round(fuelKg * FUEL_PRICE + kwh * KWH_PRICE); }

  // ---------- statistics ----------
  stat(k, v) { this.s.stats[k] = (this.s.stats[k] || 0) + v; }
  statMax(k, v) { this.s.stats[k] = Math.max(this.s.stats[k] || 0, v); }

  // ---------- saving ----------
  serialize() {
    const s = { ...this.s, designs: this.designs.map((d) => d.toJSON()), savedAt: new Date().toISOString() };
    if (s.money === Infinity) s.money = -1;
    return s;
  }
  static deserialize(d) {
    if (!d || d.game !== 'aircraftassembly') throw new Error('foreign');
    const base = newState(d.mode === 'sandbox' ? 'sandbox' : 'career');
    const s = { ...base, ...d, stats: { ...base.stats, ...(d.stats || {}) }, tutorial: { ...base.tutorial, ...(d.tutorial || {}) } };
    if (s.mode === 'sandbox') { s.money = Infinity; s.techs = TECH.map((t) => t.id); }
    s.techs = (s.techs || ['basis']).filter((t) => TECH_BY[t]);
    if (!s.techs.includes('basis')) s.techs.unshift('basis');
    return new Career(s);
  }
}

export const saveKey = (mode) => `${P}.${mode === 'sandbox' ? 'sandbox' : 'career'}`;

export function writeSave(career) {
  const k = saveKey(career.mode);
  let json;
  try { json = JSON.stringify(career.serialize()); } catch { return { ok: false, error: 'Der Spielstand konnte nicht erstellt werden.' }; }
  const prev = get(k);
  try {
    if (prev) { try { set(k + '.bak', prev); } catch { del(k + '.bak'); } }
    set(k, json);
  } catch {
    del(saveKey('career') + '.bak'); del(saveKey('sandbox') + '.bak');
    try { set(k, json); } catch { return { ok: false, error: 'Der Browser-Speicher ist voll oder gesperrt. Exportiere den Spielstand als Datei.' }; }
  }
  if (career.mode === 'career') {
    try {
      const best = JSON.parse(get(BEST_KEY) || 'null') || {};
      const s = career.s;
      const nb = { earned: Math.max(best.earned || 0, Math.round(s.stats.earned)), missions: Math.max(best.missions || 0, s.missions), tier: Math.max(best.tier || 1, career.tier), money: Math.round(s.money), designs: career.designs.length, techs: s.techs.length, at: new Date().toISOString() };
      set(BEST_KEY, JSON.stringify(nb));
    } catch { /* ignore */ }
  }
  return { ok: true, size: json.length };
}

export function readSave(mode) {
  const k = saveKey(mode);
  const raw = get(k);
  if (!raw) return { career: null };
  try { return { career: Career.deserialize(JSON.parse(raw)) }; }
  catch {
    try { if (!get(k + '.broken')) set(k + '.broken', raw); } catch { /* full */ }
    const bak = get(k + '.bak');
    if (bak) { try { return { career: Career.deserialize(JSON.parse(bak)), note: 'Der letzte Spielstand war beschädigt. Die Sicherung davor wurde geladen.' }; } catch { /* broken too */ } }
    return { career: null, note: 'Der Spielstand ist beschädigt und konnte nicht geladen werden. Eine Kopie wurde aufbewahrt.' };
  }
}
export function saveMeta(mode) {
  const raw = get(saveKey(mode));
  if (!raw) return null;
  try { const d = JSON.parse(raw); return { savedAt: d.savedAt, money: d.money, missions: d.missions || 0, designs: (d.designs || []).length, techs: (d.techs || []).length }; } catch { return { broken: true }; }
}
export function deleteSave(mode) { del(saveKey(mode)); del(saveKey(mode) + '.bak'); }

export function exportFile(career) {
  const blob = new Blob([JSON.stringify(career.serialize())], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `aircraft-assembly-${career.mode}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function importFile() {
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return reject(new Error('Keine Datei'));
      if (f.size > 8e6) return reject(new Error('Die Datei ist zu gross.'));
      const r = new FileReader();
      r.onload = () => { try { resolve(Career.deserialize(JSON.parse(String(r.result)))); } catch { reject(new Error('Keine gültige Spielstand-Datei von Aircraft Assembly.')); } };
      r.onerror = () => reject(new Error('Die Datei konnte nicht gelesen werden.'));
      r.readAsText(f);
    };
    inp.click();
  });
}

// a design as a short text code that can be copied between modes and players
export function designCode(d) {
  const j = JSON.stringify({ n: d.name, p: d.parts.map((p) => [p.id, p.type, p.p, p.q, p.m, p.parent, p.sym, p.color]) });
  return 'AA1:' + btoa(unescape(encodeURIComponent(j)));
}
export function designFromCode(code) {
  const s = String(code).trim();
  if (!s.startsWith('AA1:')) throw new Error('Kein Bauplan-Code von Aircraft Assembly.');
  const j = JSON.parse(decodeURIComponent(escape(atob(s.slice(4)))));
  const d = new Design({ name: j.n, parts: j.p.map(([id, type, p, q, m, parent, sym, color]) => ({ id, type, p, q, m, parent, sym, color })) });
  d.id = 'a' + Date.now().toString(36);
  d.paid = 0;
  return d;
}

export const PART_COUNT = PARTS.length;
