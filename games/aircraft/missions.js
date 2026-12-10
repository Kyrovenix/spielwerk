// Missions and challenges. Offers are generated per airport from a seed and the player's
// progress. A running mission is checked against the real flight state every frame: a
// delivery only counts when the aircraft stands still at the destination with its cargo,
// a race gate only when the aircraft flies through it, a photo only when the target is in
// the field of view of the on-board camera.
import { AIRPORTS, AIRPORT, POIS, POI, TOWNS, rwLocal, rwPoint, headingTo } from './terrain.js';
import { rng, hashStr, clamp } from './math.js';
import { distributePayload } from './physics.js';

const KM = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) / 1000;
const round50 = (v) => Math.max(50, Math.round(v / 50) * 50);

// ---------- race courses ----------
// gates: [x, z, height above ground]
export const COURSES = [
  { id: 'kueste', name: 'Küstenschlaufe', from: 'HFS', gates: [[-2600, 3400, 120], [-900, 4400, 90], [-300, 6300, 70], [-1900, 8100, 60], [-4200, 7400, 90], [-6400, 5600, 110], [-6100, 3500, 90], [-4700, 3300, 60]] },
  { id: 'tal', name: 'Talflug Lindental', from: 'LIN', gates: [[-6400, -2300, 120], [-5600, -3600, 160], [-4900, -5000, 200], [-4400, -6200, 220], [-3600, -5400, 260], [-3800, -3600, 220], [-5000, -2200, 150], [-6600, -1500, 80]] },
  { id: 'inseln', name: 'Inselslalom', from: 'MOE', gates: [[7000, 1900, 60], [5600, 3300, 50], [7400, 4600, 50], [9300, 4900, 70], [10300, 3500, 60], [10500, -1300, 90], [8800, -200, 60], [7700, 900, 40]] },
  { id: 'hafen', name: 'Hafenrunde', from: 'SUD', gates: [[3900, 8300, 80], [4700, 9300, 60], [4100, 10200, 50], [2300, 9800, 60], [500, 8800, 80], [800, 7600, 90], [1900, 8200, 50]] },
];
export const COURSE = Object.fromEntries(COURSES.map((c) => [c.id, c]));

// ---------- photo and measuring targets ----------
const PHOTO_SPOTS = [
  ...POIS.map((p) => ({ id: p.id, name: p.name, x: p.x, z: p.z })),
  ...TOWNS.map((t) => ({ id: 't' + t.id, name: t.name, x: t.x, z: t.z })),
  ...AIRPORTS.map((a) => ({ id: 'a' + a.id, name: a.name, x: a.x, z: a.z })),
];

// ---------- offers ----------
// prog: { missions, tier, cargoMax (kg the player can probably carry), seatsMax, caps:{camera,sensor,floats} }
export function generateOffers(apId, prog, seed) {
  const ap = AIRPORT[apId];
  const R = rng(hashStr(apId + ':' + seed));
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const others = AIRPORTS.filter((a) => a.id !== apId);
  const land = others.filter((a) => a.type !== 'water');
  const out = [];
  const lvl = clamp(prog.missions / 4, 0, 6);
  const id = () => apId + '-' + seed + '-' + out.length;
  const deliver = (type, to, kg, pax, extra = {}) => {
    const dist = KM(ap, to);
    const diff = (to.type === 'mountain' ? 1.6 : to.type === 'water' ? 1.4 : to.type === 'island' ? 1.15 : 1) * (extra.mult || 1);
    const reward = round50((350 + dist * 55 + kg * dist * 0.35 + pax * dist * 30) * diff);
    const vref = 45 + lvl * 8; // m/s that a typical aircraft of this stage flies
    const time = Math.round((dist * 1000) / vref * 1.8 + 150);
    return { id: id(), type, from: apId, to: to.id, kg, pax, dist, reward, time, req: { cargo: kg, seats: pax, floats: to.type === 'water', ...extra.req }, ...extra };
  };
  const goods = ['Post und Pakete', 'Ersatzteile', 'Medikamente', 'Frische Lebensmittel', 'Werkzeug', 'Zeitungen', 'Messgeräte', 'Blumen', 'Käse', 'Uhrenteile'];
  // cargo flights
  const cargoMax = Math.max(30, prog.cargoMax || 30);
  for (let i = 0; i < 2; i++) {
    const to = pick(land);
    const kg = Math.max(20, Math.round((cargoMax * (0.35 + R() * 0.6)) / 10) * 10);
    const g = pick(goods);
    out.push(deliver('cargo', to, Math.min(kg, cargoMax), 0, { title: `${g} nach ${to.name.split(' ').pop()}`, goods: g }));
  }
  if (lvl >= 1 && prog.cargoMax >= 300) { const to = pick(land); out.push(deliver('cargo', to, Math.round((cargoMax * 0.9) / 10) * 10, 0, { title: `Volle Ladung nach ${to.name.split(' ').pop()}`, mult: 1.1 })); }
  // passengers
  const seats = prog.seatsMax || 0;
  if (seats > 0) {
    const to = pick(land);
    const pax = Math.max(1, Math.min(seats, Math.round(seats * (0.5 + R() * 0.5))));
    out.push(deliver('pax', to, 0, pax, { title: `${pax} ${pax === 1 ? 'Fluggast' : 'Fluggäste'} nach ${to.name.split(' ').pop()}` }));
  } else out.push({ ...deliver('pax', pick(land), 0, 1, { title: 'Geschäftsreise mit einem Fluggast' }), locked: 'Braucht eine Passagierkabine (Forschung «Grössere Rümpfe»).' });
  // mountain supply
  const mtn = AIRPORTS.filter((a) => a.type === 'mountain' && a.id !== apId);
  if (mtn.length) { const to = pick(mtn); out.push(deliver('mountain', to, Math.min(cargoMax, 30 + Math.round(R() * 6) * 10), 0, { title: `Hüttenversorgung ${to.name.split(' ').pop()}`, mult: 1.15 })); }
  // precision landing
  { const to = pick(land.filter((a) => a.surface !== 'water')); out.push({ id: id(), type: 'precision', from: apId, to: to.id, reward: round50(1100 + KM(ap, to) * 40 + lvl * 150), time: 0, dist: KM(ap, to), req: {}, title: `Ziellandung ${to.name.split(' ').pop()}` }); }
  // race
  const course = COURSES.find((c) => c.from === apId) || pick(COURSES);
  out.push({ id: id(), type: 'race', from: course.from, to: null, course: course.id, reward: round50(1400 + lvl * 300), time: 0, dist: 0, req: {}, title: `Flugrennen: ${course.name}` });
  // exploration
  { const n = 2 + (R() < 0.5 ? 1 : 0); const pois = [...POIS].sort((a, b) => Math.hypot(a.x - ap.x, a.z - ap.z) - Math.hypot(b.x - ap.x, b.z - ap.z)).slice(0, 6); const sel = []; while (sel.length < n && pois.length) sel.push(pois.splice(Math.floor(R() * pois.length), 1)[0].id);
    out.push({ id: id(), type: 'explore', from: apId, to: null, targets: sel, reward: round50(500 + sel.length * 650 + lvl * 100), time: 0, dist: 0, req: {}, title: 'Erkundung: ' + sel.map((s) => POI[s].name).join(', ') }); }
  // aerial photos
  { const spots = [...PHOTO_SPOTS].sort(() => R() - 0.5).filter((s) => KM(s, ap) < 12).slice(0, 2 + (R() < 0.5 ? 1 : 0));
    const o = { id: id(), type: 'photo', from: apId, to: null, targets: spots.map((s) => s.id), reward: round50(700 + spots.length * 700), time: 0, dist: 0, req: { camera: true }, title: 'Luftbilder: ' + spots.map((s) => s.name).join(', ') };
    if (!prog.caps?.camera) o.locked = 'Braucht eine Bordkamera (Forschung «Bordsysteme»).';
    out.push(o); }
  // measuring flight
  if (lvl >= 1) {
    const pts = [];
    for (let i = 0; i < 4; i++) { const a = R() * Math.PI * 2, d = 2000 + R() * 4000; pts.push({ x: clamp(ap.x + Math.cos(a) * d, -11000, 11000), z: clamp(ap.z + Math.sin(a) * d, -11000, 11000), alt: 600 + Math.round(R() * 8) * 150 }); }
    const o = { id: id(), type: 'measure', from: apId, to: null, points: pts, reward: round50(1800 + lvl * 250), time: 0, dist: 0, req: { sensor: true }, title: 'Messflug: Wetterdaten in vier Höhen' };
    if (!prog.caps?.sensor) o.locked = 'Braucht ein Sensorpaket (Forschung «Bordsysteme»).';
    out.push(o);
  }
  // special jobs
  const specials = [];
  { const far = [...land].sort((a, b) => KM(b, ap) - KM(a, ap))[0]; specials.push(deliver('special', far, 20, 0, { special: 'range', mult: 1.9, title: `Nonstop-Kurier nach ${far.name.split(' ').pop()}`, req: { noLanding: true } })); }
  if (lvl >= 2) { const to = pick(land); specials.push(deliver('special', to, 1500, 0, { special: 'heavy', mult: 1.3, title: 'Schwertransport: 1,5 t Baumaterial' })); }
  specials.push(deliver('special', AIRPORT.LAG.id === apId ? AIRPORT.MOE : AIRPORT.LAG, 60, 0, { special: 'water', mult: 1.5, title: 'Post für die Blaue Lagune' }));
  { const to = pick(land.filter((a) => KM(a, ap) > 5)) || land[0]; const d = KM(ap, to); specials.push(deliver('special', to, 0, 0, { special: 'eco', mult: 1.6, fuelMax: Math.max(3, Math.round(d * 0.9)), title: `Sparflug nach ${to.name.split(' ').pop()}` })); }
  if (apId !== 'FEL') specials.push({ ...deliver('special', AIRPORT.LIN.id === apId ? AIRPORT.HFS : AIRPORT.LIN, 40, 0, { special: 'stol', mult: 2.2, title: 'Rettungsflug ab Altiport Felsenegg' }), from: 'FEL', startAt: 'FEL' });
  out.push(pick(specials));
  if (R() < 0.6) out.push(pick(specials));
  // de-duplicate ids and fill descriptions
  const seen = new Set();
  return out.filter((o) => { const k = o.type + (o.to || '') + (o.special || '') + (o.course || ''); if (seen.has(k)) return false; seen.add(k); return true; }).map((o, i) => ({ ...o, id: apId + '-' + seed + '-' + i, desc: describe(o) }));
}

export function describe(o) {
  const to = o.to ? AIRPORT[o.to] : null;
  switch (o.type) {
    case 'cargo': return `Bringe ${o.kg} kg ${o.goods ? o.goods : 'Fracht'} von ${AIRPORT[o.from].name} nach ${to.name} (${o.dist.toFixed(1)} km). Lande und halte an. Pünktlich in ${Math.round(o.time / 60)} min gibt es den vollen Lohn.`;
    case 'pax': return `Fliege ${o.pax} ${o.pax === 1 ? 'Fluggast' : 'Fluggäste'} sicher nach ${to.name} (${o.dist.toFixed(1)} km). Sanfte Kurven, wenig g-Kräfte und eine weiche Landung erhöhen den Lohn.`;
    case 'mountain': return `Versorgungsflug mit ${o.kg} kg nach ${to.name} auf ${to.elev} m. Kurze Piste, dünne Luft: plane den Anflug sorgfältig.`;
    case 'precision': return `Lande in ${to.name} so nah wie möglich am gelben Zielfeld 150 m hinter der Pistenschwelle und halte auf der Piste an.`;
    case 'race': return `Fliege durch alle Tore von «${COURSE[o.course].name}». Die Zeit läuft ab dem ersten Tor. Gold, Silber oder Bronze bestimmen den Lohn.`;
    case 'explore': return `Fliege zu: ${o.targets.map((t) => POI[t].name).join(', ')}. Es reicht, über den Ort zu fliegen (höchstens 800 m über Grund).`;
    case 'photo': return `Fotografiere mit der Bordkamera (P): ${o.targets.map((t) => PHOTO_SPOTS.find((s) => s.id === t)?.name).join(', ')}. Das Ziel muss im Bild der Kamera und näher als 2,5 km sein.`;
    case 'measure': return 'Fliege die vier Messpunkte an, jeweils in der angegebenen Höhe (±150 m). Das Sensorpaket misst beim Durchflug.';
    case 'special':
      if (o.special === 'range') return `Bringe dringende Dokumente nonstop nach ${to.name} (${o.dist.toFixed(1)} km). Jede Zwischenlandung beendet den Auftrag. Plane genug Treibstoff ein.`;
      if (o.special === 'heavy') return `Bringe 1500 kg nach ${to.name}. Dafür braucht es ein Flugzeug mit grossem Frachtraum und viel Auftrieb.`;
      if (o.special === 'water') return `Lande mit Schwimmern in der Lagune von ${to.name} und komme zum Stillstand. Ohne Schwimmer geht das nicht.`;
      if (o.special === 'eco') return `Fliege nach ${to.name} und verbrauche dabei höchstens ${o.fuelMax} kg Treibstoff (oder ${o.fuelMax * 0.9} kWh). Leichte, saubere Flugzeuge und wenig Schub helfen.`;
      if (o.special === 'stol') return `Start auf dem Altiport Felsenegg (280 m Piste, 1600 m hoch) mit Notfallmaterial nach ${to.name}. Das Flugzeug wird nach Felsenegg gebracht.`;
      return '';
    default: return '';
  }
}

export const TYPE_NAMES = { quest: 'Quest', cargo: 'Transport', pax: 'Passagiere', mountain: 'Bergmission', precision: 'Präzisionslandung', race: 'Flugrennen', explore: 'Erkundung', photo: 'Luftbild', measure: 'Messflug', special: 'Spezialauftrag' };

// Can the aircraft (analysis result) take this offer? Returns a reason or ''.
export function checkRequirements(o, a) {
  const r = o.req || {};
  if (o.locked) return o.locked;
  if (r.cargo && (a.cargoCap || 0) < r.cargo) return `Zu wenig Frachtraum: ${Math.round(a.cargoCap || 0)} von ${r.cargo} kg.`;
  if (r.seats && (a.seats || 0) < r.seats) return `Zu wenige Passagiersitze: ${a.seats || 0} von ${r.seats}.`;
  if (r.camera && !a.hasCamera) return 'Das Flugzeug hat keine Bordkamera.';
  if (r.sensor && !a.feat?.sensor) return 'Das Flugzeug hat kein Sensorpaket.';
  if (r.floats && !a.floats) return 'Für die Lagune braucht das Flugzeug Schwimmer.';
  if (o.type === 'quest' && r.cargo && (a.cargoCap || 0) < r.cargo) return `Zu wenig Frachtraum: ${Math.round(a.cargoCap || 0)} von ${r.cargo} kg.`;
  return '';
}

// ---------- running a mission ----------
export class MissionRun {
  constructor(offer, terrain) {
    this.o = offer;
    this.T = terrain;
    this.state = 'active';
    this.t = 0;
    this.started = false;
    this.done = new Set();
    this.gate = 0;
    this.comfort = { maxG: 1, minG: 1, bank: 0, touch: 0 };
    this.log = [];
    this.markers = [];
    this.photos = 0;
    this.touches = 0;
    this.firstTouch = null;
  }

  // sets up the markers in the world
  setup(world) {
    this.world = world;
    const o = this.o;
    if (o.type === 'quest') { this.qInit(); this.qMarkers(); return; }
    if (o.to) {
      const ap = AIRPORT[o.to];
      this.markers.push(world.addMarker('beacon', { x: ap.x, y: ap.elev, z: ap.z, r: 16, color: '#ffd23a' }));
      if (o.type === 'precision') {
        for (const s of [-1, 1]) {
          const a = s * (ap.len / 2 - 150), p = rwPoint(ap, a, 0);
          this.markers.push(world.addMarker('zone', { x: p.x, y: ap.elev, z: p.z, w: ap.wid * 0.9, l: 30, rot: -ap.hdg * Math.PI / 180, color: '#ffd23a' }));
        }
      }
    }
    if (o.type === 'race') {
      this.gates = COURSE[o.course].gates.map(([x, z, h], i, arr) => {
        const n = arr[(i + 1) % arr.length], p = arr[(i - 1 + arr.length) % arr.length];
        const g = Math.max(this.T.mapHeight(x, z), 0);
        const dir = Math.atan2(n[0] - p[0], n[1] - p[1]);
        return { x, z, y: g + h, r: 26, rot: dir, last: i === arr.length - 1 };
      });
      this.gateMarkers = this.gates.map((g, i) => world.addMarker('ring', { x: g.x, y: g.y, z: g.z, r: g.r, rot: g.rot, color: i === 0 ? '#ffd23a' : '#4cc3ff' }));
      this.markers.push(...this.gateMarkers);
    }
    if (o.type === 'explore') for (const id of o.targets) { const p = POI[id]; this.markers.push(world.addMarker('beacon', { x: p.x, y: Math.max(0, this.T.mapHeight(p.x, p.z)), z: p.z, r: 20, color: '#3fd18b' })); }
    if (o.type === 'photo') for (const id of o.targets) { const p = PHOTO_SPOTS.find((s) => s.id === id); this.markers.push(world.addMarker('beacon', { x: p.x, y: Math.max(0, this.T.mapHeight(p.x, p.z)), z: p.z, r: 24, color: '#e05a9c' })); }
    if (o.type === 'measure') for (const p of o.points) this.markers.push(world.addMarker('ring', { x: p.x, y: p.alt, z: p.z, r: 150, rot: 0, color: '#7b4fd6' }));
    this.markerIds = this.markers.slice();
  }
  cleanup() { if (this.world) for (const m of this.markers) this.world.removeMarker(m); this.markers = []; }

  // where the navigation should point: { x, y, z, label }
  target(craft) {
    const o = this.o;
    if (this.state !== 'active') return null;
    if (o.type === 'quest') return this.qTarget(craft);
    if (o.type === 'race') { const g = this.gates[this.gate]; return g ? { x: g.x, y: g.y, z: g.z, label: `Tor ${this.gate + 1}/${this.gates.length}` } : null; }
    if (o.type === 'explore' || o.type === 'photo') {
      const left = o.targets.filter((t) => !this.done.has(t));
      if (!left.length) return null;
      const spots = left.map((t) => (o.type === 'explore' ? POI[t] : PHOTO_SPOTS.find((s) => s.id === t)));
      spots.sort((a, b) => Math.hypot(a.x - craft.pos.x, a.z - craft.pos.z) - Math.hypot(b.x - craft.pos.x, b.z - craft.pos.z));
      return { x: spots[0].x, y: Math.max(0, this.T.mapHeight(spots[0].x, spots[0].z)), z: spots[0].z, label: spots[0].name };
    }
    if (o.type === 'measure') {
      const i = o.points.findIndex((_, k) => !this.done.has('m' + k));
      if (i < 0) return null;
      const p = o.points[i];
      return { x: p.x, y: p.alt, z: p.z, label: `Messpunkt ${i + 1} · ${p.alt} m` };
    }
    if (o.to) { const ap = AIRPORT[o.to]; return { x: ap.x, y: ap.elev, z: ap.z, label: ap.name, ap: ap.id }; }
    return null;
  }

  objective() {
    const o = this.o;
    if (o.type === 'quest') return this.qObjective();
    if (o.type === 'race') return this.started ? `Tor ${Math.min(this.gate + 1, this.gates.length)} von ${this.gates.length}` : 'Fliege durch das erste Tor';
    if (o.type === 'explore') return `${this.done.size} von ${o.targets.length} Orten besucht`;
    if (o.type === 'photo') return `${this.done.size} von ${o.targets.length} Fotos · P löst aus`;
    if (o.type === 'measure') return `${this.done.size} von ${o.points.length} Messpunkten`;
    if (o.type === 'precision') return `Ziellandung in ${AIRPORT[o.to].name}`;
    const extra = o.special === 'eco' ? ` · max. ${o.fuelMax} kg` : o.special === 'range' ? ' · nonstop' : '';
    return `Landen in ${AIRPORT[o.to].name}${extra}`;
  }

  // called every frame with the flight state; returns events [{type, text}]
  update(dt, f) {
    if (this.state !== 'active') return [];
    const ev = [];
    const o = this.o, c = f.craft;
    this.t += dt;
    const p = c.pos;
    // comfort for passengers
    if (!c.out.onGround) {
      this.comfort.maxG = Math.max(this.comfort.maxG, c.out.gload);
      this.comfort.minG = Math.min(this.comfort.minG, c.out.gload);
      this.comfort.bank = Math.max(this.comfort.bank, Math.abs(f.bank));
    }
    if (f.touchdown) {
      this.touches++;
      this.comfort.touch = Math.max(this.comfort.touch, f.touchdown.vs);
      if (!this.firstTouch && f.airborneOnce) this.firstTouch = { x: p.x, z: p.z, vs: f.touchdown.vs, ap: c.groundAirport };
      if (o.special === 'range' && f.airborneOnce && c.groundAirport !== o.to) { this.fail('Zwischenlandung: der Nonstop-Auftrag ist gescheitert.'); return ev; }
    }
    if (f.crashed) { this.fail('Absturz: der Auftrag ist gescheitert.'); return ev; }
    if (o.type === 'quest') return this.qUpdate(dt, f, ev);
    // cargo still on board?
    if ((o.kg || o.pax) && f.cargoLost) { this.fail('Fracht verloren: der Frachtraum ist abgebrochen.'); return ev; }
    if (o.type === 'race') {
      const g = this.gates[this.gate];
      if (g) {
        const d = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);
        if (d < g.r * 1.05) {
          if (!this.started) { this.started = true; this.raceT0 = this.t; }
          this.gateMarkers[this.gate].material.color.set('#3fd18b');
          this.gateMarkers[this.gate].material.opacity = 0.25;
          this.gate++;
          ev.push({ type: 'gate', text: this.gate >= this.gates.length ? 'Ziel!' : `Tor ${this.gate}` });
          if (this.gateMarkers[this.gate]) this.gateMarkers[this.gate].material.color.set('#ffd23a');
          if (this.gate >= this.gates.length) {
            const time = this.t - this.raceT0;
            const len = this.courseLength();
            const ref = len / 70; // gold at 252 km/h average
            const medal = time < ref ? 3 : time < ref * 1.35 ? 2 : time < ref * 1.8 ? 1 : 0;
            this.raceTime = time; this.medal = medal;
            this.complete([[`Zeit ${fmtT(time)}`, 0], [['Keine Medaille', 'Bronze', 'Silber', 'Gold'][medal], 0]], [0.45, 0.75, 1, 1.4][medal]);
          }
        }
      }
      return ev;
    }
    if (o.type === 'explore') {
      for (const id of o.targets) {
        if (this.done.has(id)) continue;
        const q = POI[id];
        if (Math.hypot(p.x - q.x, p.z - q.z) < q.r + 150 && f.agl < 800) { this.done.add(id); ev.push({ type: 'found', text: `${q.name} erreicht` }); }
      }
      if (this.done.size === o.targets.length) this.complete([['Alle Orte besucht', 0]], 1);
      return ev;
    }
    if (o.type === 'measure') {
      o.points.forEach((q, k) => {
        if (this.done.has('m' + k)) return;
        if (Math.hypot(p.x - q.x, p.z - q.z) < 180 && Math.abs(p.y - q.alt) < 150) { this.done.add('m' + k); ev.push({ type: 'found', text: `Messpunkt ${k + 1} erfasst` }); }
      });
      if (this.done.size === o.points.length) this.complete([['Alle Messwerte erfasst', 0]], 1);
      return ev;
    }
    if (o.type === 'photo') {
      if (this.done.size === o.targets.length) this.complete([[`${o.targets.length} Fotos`, 0]], 1);
      return ev;
    }
    // deliveries and landings: standing still at the destination
    if (o.to && c.out.onGround && f.groundSpeed < 2 && this.t > 3) {
      const ap = AIRPORT[o.to];
      let at = c.groundAirport === o.to;
      if (ap.type === 'water') { const l = rwLocal(ap, p.x, p.z); at = c.out.water && Math.abs(l.a) < ap.len / 2 + 150 && Math.abs(l.b) < ap.wid / 2 + 150; }
      if (at && f.airborneOnce) this.arrive(f);
    }
    return ev;
  }

  arrive(f) {
    const o = this.o;
    const lines = [];
    let k = 1;
    if (o.time) {
      if (this.t <= o.time) lines.push([`Pünktlich (${fmtT(this.t)} von ${fmtT(o.time)})`, 0]);
      else { k *= 0.6; lines.push([`Verspätet (${fmtT(this.t)} statt ${fmtT(o.time)})`, -40]); }
    }
    if (o.type === 'pax') {
      let score = 100;
      if (this.comfort.maxG > 1.8) score -= Math.min(40, (this.comfort.maxG - 1.8) * 40);
      if (this.comfort.minG < 0.3) score -= Math.min(30, (0.3 - this.comfort.minG) * 60);
      if (this.comfort.bank > 45) score -= Math.min(25, (this.comfort.bank - 45) * 0.8);
      if (this.comfort.touch > 2.5) score -= Math.min(30, (this.comfort.touch - 2.5) * 12);
      score = Math.max(0, Math.round(score));
      this.comfortScore = score;
      const m = 0.7 + score * 0.0045;
      k *= m;
      lines.push([`Komfort ${score} / 100`, Math.round((m - 1) * 100)]);
    }
    if (o.special === 'eco') {
      const used = f.fuelUsed + f.energyUsed * 0.9;
      if (used > o.fuelMax) { this.fail(`Zu viel verbraucht: ${used.toFixed(1)} statt höchstens ${o.fuelMax} kg.`); return; }
      lines.push([`Verbrauch ${used.toFixed(1)} kg`, 0]);
    }
    if (o.type === 'precision') {
      const ft = this.firstTouch;
      if (!ft || ft.ap !== o.to) { this.fail('Das Flugzeug hat nicht auf dieser Piste aufgesetzt.'); return; }
      const ap = AIRPORT[o.to];
      const l = rwLocal(ap, ft.x, ft.z);
      const d = Math.min(Math.abs(l.a - (-(ap.len / 2 - 150))), Math.abs(l.a - (ap.len / 2 - 150)));
      this.precision = d;
      const m = d < 10 ? 1.5 : d < 30 ? 1.2 : d < 60 ? 1 : Math.max(0.2, 1 - (d - 60) / 150);
      k *= m;
      lines.push([`Aufsetzpunkt ${Math.round(d)} m vom Ziel`, Math.round((m - 1) * 100)]);
    }
    const touch = this.firstTouch?.vs ?? 0;
    if (touch && touch < 1.2) { k *= 1.1; lines.push(['Butterweiche Landung', 10]); }
    else if (touch > 3.5) { k *= 0.85; lines.push(['Harte Landung', -15]); }
    this.complete(lines, k);
  }

  courseLength() { let L = 0; for (let i = 1; i < this.gates.length; i++) L += Math.hypot(this.gates[i].x - this.gates[i - 1].x, this.gates[i].y - this.gates[i - 1].y, this.gates[i].z - this.gates[i - 1].z); return L; }

  // P pressed: photographs every target inside the camera view
  photo(cams, hour) {
    if (this.o.type === 'quest') return this.qPhoto(cams, hour);
    if (this.o.type !== 'photo' || this.state !== 'active') return { ok: false, text: '' };
    let got = 0, near = null;
    for (const id of this.o.targets) {
      if (this.done.has(id)) continue;
      const s = PHOTO_SPOTS.find((x) => x.id === id);
      const ty = Math.max(0, this.T.mapHeight(s.x, s.z));
      for (const c of cams) {
        const dx = s.x - c.pos.x, dy = ty - c.pos.y, dz = s.z - c.pos.z, d = Math.hypot(dx, dy, dz);
        const cos = (dx * c.dir.x + dy * c.dir.y + dz * c.dir.z) / d;
        const ang = (Math.acos(clamp(cos, -1, 1)) * 180) / Math.PI;
        if (d < 2500 && ang < c.fov * 0.5) { this.done.add(id); got++; break; }
        if (!near || d < near.d) near = { d, ang, name: s.name };
      }
    }
    this.photos++;
    if (got) return { ok: true, text: `Foto gelungen (${this.done.size}/${this.o.targets.length})` };
    if (near) return { ok: false, text: near.d > 2500 ? `Zu weit weg: ${(near.d / 1000).toFixed(1)} km bis ${near.name}` : `${near.name} ist nicht im Bild (${Math.round(near.ang)}° daneben)` };
    return { ok: false, text: 'Kein Ziel im Bild.' };
  }

  // ---------------- quests ----------------
  qInit() {
    this.stage = 0;
    this.carry = 0; // kg of quest cargo on board
    this.people = 0;
    this.busy = 0;
    this.drops = 0;
    this.R = rng(hashStr(this.o.id + ':' + Date.now()));
    this.searched = new Set();
    this.foundIdx = null;
  }
  get st() { return this.o.stages[this.stage]; }
  spot(s) {
    if (s.at) { const ap = AIRPORT[s.at]; return { x: ap.x, y: ap.elev, z: ap.z, label: ap.name, ap: ap.id }; }
    if (s.do === 'drop') { const p = s.x === 'found' ? this.found : s; return p ? { x: p.x, y: Math.max(0, this.T.mapHeight(p.x, p.z)), z: p.z, label: s.name } : null; }
    if (s.do === 'fly') return { x: s.x, y: Math.max(0, this.T.mapHeight(s.x, s.z)), z: s.z, label: s.name };
    return null;
  }
  qMarkers() {
    if (!this.world) return;
    for (const m of this.markers) this.world.removeMarker(m);
    this.markers = [];
    const s = this.st;
    if (!s) return;
    const add = (kind, o) => this.markers.push(this.world.addMarker(kind, o));
    if (s.at) { const ap = AIRPORT[s.at]; add('beacon', { x: ap.x, y: ap.elev, z: ap.z, r: 16, color: s.do === 'load' || s.do === 'board' ? '#3fd18b' : '#ffd23a' }); }
    if (s.do === 'fly') add('beacon', { x: s.x, y: Math.max(0, this.T.mapHeight(s.x, s.z)), z: s.z, r: 24, color: '#4cc3ff' });
    if (s.do === 'search') {
      for (let i = 0; i < s.areas.length; i++) if (!this.searched.has(i)) { const a = s.areas[i]; add('beacon', { x: a.x, y: Math.max(0, this.T.mapHeight(a.x, a.z)), z: a.z, r: 60, h: 500, color: '#ffb547' }); }
    }
    if (s.do === 'drop') { const p = this.spot(s); if (p) { add('beacon', { x: p.x, y: p.y, z: p.z, r: 10, h: 700, color: '#ff6a5a' }); add('zone', { x: p.x, y: p.y + 0.5, z: p.z, w: s.r * 2, l: s.r * 2, color: '#ff6a5a' }); } }
    if (s.do === 'photo') for (const sp of s.spots) { const P = PHOTO_SPOTS.find((x) => x.id === sp.id); if (P && !this.done.has(sp.id)) add('beacon', { x: P.x, y: Math.max(0, this.T.mapHeight(P.x, P.z)), z: P.z, r: 24, color: '#e05a9c' }); }
    this.markerIds = this.markers.slice();
  }
  qTarget(craft) {
    const s = this.st;
    if (!s) return null;
    if (s.do === 'search') {
      const left = s.areas.map((a, i) => ({ ...a, i })).filter((a) => !this.searched?.has(a.i));
      left.sort((a, b) => Math.hypot(a.x - craft.pos.x, a.z - craft.pos.z) - Math.hypot(b.x - craft.pos.x, b.z - craft.pos.z));
      const a = left[0];
      return a ? { x: a.x, y: Math.max(0, this.T.mapHeight(a.x, a.z)), z: a.z, label: `Suchgebiet ${a.name}` } : null;
    }
    if (s.do === 'photo') {
      const left = s.spots.filter((x) => !this.done.has(x.id)).map((x) => PHOTO_SPOTS.find((y) => y.id === x.id)).filter(Boolean);
      left.sort((a, b) => Math.hypot(a.x - craft.pos.x, a.z - craft.pos.z) - Math.hypot(b.x - craft.pos.x, b.z - craft.pos.z));
      return left[0] ? { x: left[0].x, y: Math.max(0, this.T.mapHeight(left[0].x, left[0].z)), z: left[0].z, label: left[0].name } : null;
    }
    return this.spot(s);
  }
  qObjective() {
    const s = this.st;
    if (!s) return 'Fertig';
    const n = `${this.stage + 1}/${this.o.stages.length}: `;
    if (this.busy > 0) return n + `${{ load: 'Wird geladen', unload: 'Wird ausgeladen', board: 'Steigt ein', leave: 'Steigt aus', wait: 'Warten' }[s.do] || 'Bitte warten'} … ${Math.ceil(this.busy)} s`;
    const ap = s.at ? AIRPORT[s.at].name : '';
    switch (s.do) {
      case 'load': return n + `In ${ap} landen und anhalten: ${s.item} (${s.kg} kg) laden`;
      case 'unload': return n + `In ${ap} landen und anhalten: ${s.item} abliefern`;
      case 'board': return n + `In ${ap} landen: ${s.who} steigt ein`;
      case 'leave': return n + `In ${ap} landen: ${s.who} steigt aus`;
      case 'wait': return n + `In ${ap} landen und anhalten`;
      case 'fly': return n + `Über ${s.name} fliegen (unter ${s.agl} m über Grund)`;
      case 'search': return n + `Suchgebiete tief überfliegen (unter ${s.agl} m über Grund) · ${this.searched?.size || 0}/${s.areas.length}`;
      case 'drop': return n + `Über ${s.name} abwerfen mit O · ${this.drops}/${s.n} getroffen`;
      case 'photo': return n + `Fotografieren mit P: ${s.spots.map((x) => PHOTO_SPOTS.find((y) => y.id === x.id)?.name).join(', ')}${s.hours ? ` (zwischen ${s.hours[0]} und ${s.hours[1]} Uhr)` : ''}`;
      default: return n;
    }
  }
  qUpdate(dt, f, ev) {
    const s = this.st, c = f.craft, p = c.pos;
    if (!s) return ev;
    if (this.carry > 0 && f.cargoLost) { this.fail('Die Ladung ist mit dem Frachtraum abgebrochen.'); return ev; }
    if (this.o.time && this.t > this.o.time) { this.fail('Die Zeit ist abgelaufen.'); return ev; }
    const stopped = c.out.onGround && f.groundSpeed < 2;
    if (s.at) {
      const ap = AIRPORT[s.at];
      let at = c.groundAirport === s.at;
      if (ap.type === 'water') { const l = rwLocal(ap, p.x, p.z); at = c.out.water && Math.abs(l.a) < ap.len / 2 + 150 && Math.abs(l.b) < ap.wid / 2 + 150; }
      if (stopped && at) {
        if (this.busy <= 0 && !this.inStage) { this.busy = s.do === 'wait' ? s.s : 3; this.inStage = true; }
        this.busy -= dt;
        if (this.busy <= 0) {
          const M = c.M;
          if (s.do === 'load') { if (M.cargoCap < this.carry + s.kg) { this.fail(`Zu wenig Frachtraum für ${s.kg} kg.`); return ev; } this.carry += s.kg; }
          if (s.do === 'unload') this.carry = Math.max(0, this.carry - s.kg);
          if (s.do === 'board') { if (M.seats < this.people + s.pax) { this.fail('Es fehlen Sitzplätze.'); return ev; } this.people += s.pax; }
          if (s.do === 'leave') this.people = Math.max(0, this.people - s.pax);
          this.applyLoad(c);
          this.next(ev);
        }
      } else if (this.inStage && !stopped) { this.inStage = false; this.busy = 0; }
      return ev;
    }
    if (s.do === 'fly' && Math.hypot(p.x - s.x, p.z - s.z) < s.r && f.agl < s.agl) this.next(ev);
    if (s.do === 'search') {
      if (this.foundIdx == null) this.foundIdx = Math.floor(this.R() * s.areas.length);
      s.areas.forEach((a, i) => {
        if (this.searched.has(i) || Math.hypot(p.x - a.x, p.z - a.z) > 420 || f.agl > s.agl) return;
        this.searched.add(i);
        if (i === this.foundIdx) { this.found = { x: a.x + (this.R() - 0.5) * 200, z: a.z + (this.R() - 0.5) * 200 }; this.next(ev); }
        else { ev.push({ type: 'found', text: `${a.name}: niemand zu sehen.` }); this.qMarkers(); }
      });
    }
    return ev;
  }
  applyLoad(c) {
    c.M.load.cargo = this.carry;
    c.M.load.pax = this.people;
    distributePayload(c.M);
    c.refresh(false);
  }
  next(ev) {
    const s = this.st;
    if (s?.say) { const [who, ...rest] = s.say.split(': '); ev.push({ type: 'radio', who: rest.length ? who : this.o.giver?.name, text: rest.length ? rest.join(': ') : s.say }); }
    this.stage++;
    this.inStage = false; this.busy = 0; this.drops = 0;
    if (this.stage >= this.o.stages.length) { this.complete([['Alle Aufgaben erledigt', 0]], 1); return; }
    this.qMarkers();
  }
  // O pressed: drop a crate; returns where it will land so the flight can show it
  drop(c, agl) {
    const s = this.st;
    if (this.o.type !== 'quest' || !s || s.do !== 'drop') return { ok: false, text: 'Im Moment gibt es nichts abzuwerfen.' };
    const tgt = s.x === 'found' ? this.found : s;
    if (agl < 25) return { ok: false, text: 'Zu tief: der Fallschirm braucht mindestens 25 m.' };
    if (agl > 600) return { ok: false, text: 'Zu hoch: unter 600 m über Grund abwerfen.' };
    // the crate falls, the parachute opens after 1.5 s and slows it to 6 m/s
    let x = c.pos.x, y = c.pos.y, z = c.pos.z, vx = c.vel.x, vy = c.vel.y, vz = c.vel.z, t = 0;
    const path = [];
    while (t < 120) {
      const dtt = 0.05;
      t += dtt;
      if (t < 1.5) vy -= 9.81 * dtt;
      else { vy += (-6 - vy) * Math.min(1, dtt * 1.5); const k = Math.exp(-dtt / 2.5); vx *= k; vz *= k; }
      x += vx * dtt; y += vy * dtt; z += vz * dtt;
      if (path.length < 2400) path.push(x, y, z);
      if (y <= Math.max(0, this.T.mapHeight(x, z))) break;
    }
    const d = Math.hypot(x - tgt.x, z - tgt.z);
    const per = s.kg / s.n;
    this.carry = Math.max(0, this.carry - per);
    this.applyLoad(c);
    const hit = d <= s.r;
    if (hit) this.drops++;
    this.crates = (this.crates || 0) + 1;
    const res = { ok: hit, path, land: { x, y: Math.max(0, this.T.mapHeight(x, z)), z }, text: hit ? `Treffer! ${Math.round(d)} m vom Ziel (${this.drops}/${s.n})` : `Daneben: ${Math.round(d)} m vom Ziel` };
    if (this.drops >= s.n) { const ev = []; this.next(ev); res.events = ev; }
    else if (this.carry < per - 0.01) this.fail('Keine Kisten mehr übrig.');
    return res;
  }
  qPhoto(cams, hour) {
    const s = this.st;
    if (!s || s.do !== 'photo') return { ok: false, text: 'Im Moment wird kein Foto gebraucht.' };
    if (s.hours && !(hour >= s.hours[0] && hour <= s.hours[1])) return { ok: false, text: `Jana will das Licht zwischen ${s.hours[0]} und ${s.hours[1]} Uhr. Jetzt ist es ${Math.floor(hour)}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')} Uhr.` };
    let got = null, near = null;
    for (const sp of s.spots) {
      if (this.done.has(sp.id)) continue;
      const P = PHOTO_SPOTS.find((x) => x.id === sp.id);
      const ty = Math.max(0, this.T.mapHeight(P.x, P.z));
      for (const c of cams) {
        const dx = P.x - c.pos.x, dy = ty - c.pos.y, dz = P.z - c.pos.z, d = Math.hypot(dx, dy, dz);
        const ang = (Math.acos(clamp((dx * c.dir.x + dy * c.dir.y + dz * c.dir.z) / d, -1, 1)) * 180) / Math.PI;
        if (d < 2500 && ang < c.fov * 0.5) { this.done.add(sp.id); got = P; break; }
        if (!near || d < near.d) near = { d, ang, name: P.name };
      }
    }
    if (got) {
      const res = { ok: true, text: `Foto von ${got.name} gelungen` };
      if (s.spots.every((x) => this.done.has(x.id))) { const ev = []; this.next(ev); res.events = ev; } else this.qMarkers();
      return res;
    }
    if (near) return { ok: false, text: near.d > 2500 ? `Zu weit weg: ${(near.d / 1000).toFixed(1)} km bis ${near.name}` : `${near.name} ist nicht im Bild (${Math.round(near.ang)}° daneben)` };
    return { ok: false, text: 'Kein Ziel im Bild.' };
  }

  complete(lines, k) {
    if (this.state !== 'active') return;
    this.state = 'done';
    const base = this.o.reward;
    const reward = Math.round(base * k);
    this.result = { ok: true, lines: [['Grundlohn', base], ...lines.map(([t, pct]) => [t, pct])], reward, time: this.t };
  }
  fail(text) {
    if (this.state !== 'active') return;
    this.state = 'failed';
    this.result = { ok: false, text, reward: 0, time: this.t };
  }
}

const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- challenges ----------
// check(t): t = telemetry of the current flight; returns true when reached
export const CHALLENGES = [
  { id: 'speed200', name: 'Schnell wie der Wind', desc: 'Erreiche 200 km/h Fluggeschwindigkeit.', reward: 1500, check: (t) => t.tas >= 200 / 3.6 && !t.onGround },
  { id: 'alt3000', name: 'Höhenflug', desc: 'Steige auf 3000 m über Meer.', reward: 2000, check: (t) => t.alt >= 3000 },
  { id: 'climb', name: 'Steigflug', desc: 'Gewinne 1000 m Höhe in höchstens 90 Sekunden.', reward: 3000, check: (t) => t.climb90 >= 1000 },
  { id: 'heavy', name: 'Schwertransport', desc: 'Lande mit mindestens 1500 kg Fracht an Bord auf einem Flugplatz.', reward: 5000, check: (t) => t.landedAt && t.cargo >= 1500 },
  { id: 'short', name: 'Kurz und knapp', desc: 'Lande auf dem Altiport Felsenegg und halte auf der Piste an.', reward: 3000, check: (t) => t.stoppedAt === 'FEL' && t.onRunway },
  { id: 'eco', name: 'Sparflug', desc: 'Starte in Hafenstadt und lande in Südhafen mit höchstens 8 kg Treibstoffverbrauch.', reward: 2500, check: (t) => t.stoppedAt === 'SUD' && t.takeoffFrom === 'HFS' && t.fuelSinceTakeoff <= 8 },
  { id: 'light', name: 'Federleicht', desc: 'Fliege eine Minute lang mit einem Flugzeug, das höchstens 500 kg wiegt.', reward: 2000, check: (t) => t.airT >= 60 && t.mass <= 500 },
  { id: 'glide', name: 'Segelflug', desc: 'Gleite 4 km weit ohne Schub, ohne den Boden zu berühren.', reward: 2500, check: (t) => t.glide >= 4000 },
  { id: 'water', name: 'Wasserung', desc: 'Lande mit Schwimmern auf dem Wasser und komme zum Stillstand.', reward: 2000, check: (t) => t.waterStop },
  { id: 'long', name: 'Langstrecke', desc: 'Fliege 50 km am Stück, ohne zu landen.', reward: 4000, check: (t) => t.airDist >= 50000 },
  { id: 'speed400', name: 'Überflieger', desc: 'Erreiche 400 km/h Fluggeschwindigkeit.', reward: 6000, check: (t) => t.tas >= 400 / 3.6 && !t.onGround },
  { id: 'vtol', name: 'Senkrechtstart', desc: 'Hebe ab und steige auf 50 m über Grund, ohne schneller als 30 km/h über den Boden zu fahren.', reward: 8000, check: (t) => t.vtolOk },
  { id: 'allports', name: 'Rundreise', desc: 'Lande auf allen neun Flugplätzen der Inseln.', reward: 6000, check: (t) => t.airportsVisited >= 9 },
];
export const CHALLENGE = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
