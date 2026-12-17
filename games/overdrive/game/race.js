// One race: entrants (local players, bots, remote players, police, traffic), the rules of the
// mode, events for the HUD and sound, and the 3D view of it all.
import * as THREE from 'three';
import { Track, STEP } from './track.js';
import { Car, DT, collideCars, collideObstacles, G } from './physics.js';
import { Bot, DIFF, rubberBand, BOT_NAMES } from './ai.js';
import { ChaseCam, syncCar } from './camera.js';
import { buildWorld, updateWorld, disposeWorld } from '../gfx/world.js';
import { buildCar, buildTraffic, addLightBar, disposeCar, TRAFFIC_KINDS } from '../gfx/carmodel.js';
import { FX } from '../gfx/fx.js';
import { particleTex } from '../gfx/textures.js';
import { CARS, carById, perf, physStats, defaultPaint, rankOf } from '../data/cars.js';
import { ENVS, trackById } from '../data/tracks.js';
import { clamp, lerp, mulberry, hashStr, wrapAngle } from '../util.js';

export const MODES = {
  classic: { name: 'Klassisch', desc: 'Als Erster ins Ziel.' },
  elimination: { name: 'Eliminierung', desc: 'In regelmässigen Abständen fliegt der Letzte raus.' },
  knockdown: { name: 'Knockdown-Jagd', desc: 'So viele Gegner wie möglich rammen, bevor die Zeit abläuft.' },
  infected: { name: 'Infiziert', desc: 'Infizierte haben unbegrenzt Nitro, stecken andere beim Rammen an und explodieren, wenn ihr Zähler abläuft.' },
  timeattack: { name: 'Zeitangriff', desc: 'Allein gegen die Uhr. Jede Zehntel zählt.' },
  drift: { name: 'Drift-Wertung', desc: 'Punkte für lange, schnelle Drifts. Kombos multiplizieren.' },
  escape: { name: 'Polizei: Flucht', desc: 'Entkomm der Polizei bis ins Ziel. Achtung vor Sperren und Nagelbändern.' },
  pursuit: { name: 'Polizei: Jagd', desc: 'Du fährst Streife: Stoppe die Raser per Knockdown, bevor sie entkommen.' },
  duel: { name: 'Duell', desc: 'Eins gegen eins gegen einen Rivalen.' },
};

const NOTE = {
  knockdown: ['KNOCKDOWN', '#ff3b1f'], wrecked: ['GECRASHT', '#ff4d4d'], barrelRoll: ['BARREL ROLL', '#ffd23a'], flatSpin: ['360° IM FLUG', '#ffd23a'],
  spin360: ['360°', '#ffd23a'], near: ['KNAPP VORBEI', '#7fd6ff'], perfectNitro: ['PERFEKTER NITRO', '#ff9f1c'], shockwave: ['SCHOCKWELLE', '#c77dff'],
  burst: ['NITRO-STOSS', '#ff7a2a'], jump: ['SPRUNG', '#7fd6ff'], land: ['SAUBERE LANDUNG', '#7bd389'], drift: ['DRIFT', '#7fd6ff'], slip: ['WINDSCHATTEN', '#7fd6ff'],
  takedown: ['FESTNAHME', '#3a8dff'], copdown: ['STREIFE AUSGESCHALTET', '#ff3b1f'], spikes: ['NAGELBAND', '#ff4d4d'], busted: ['ERWISCHT', '#ff4d4d'],
  eliminated: ['ELIMINIERT', '#ff4d4d'], infected: ['INFIZIERT', '#5bff8a'], cured: ['GEHEILT', '#7fd6ff'], perfectStart: ['PERFEKTER START', '#ffd23a'],
  object: ['ZERLEGT', '#c8b08a'], traffic: ['VERKEHR ABGERÄUMT', '#ff9f1c'], roadblock: ['SPERRE DURCHBROCHEN', '#ff9f1c'],
};

export class Race {
  constructor(cfg, ctx) {
    // ctx: { renderer, settings, quality, audio, onEvent, hud }
    this.cfg = cfg; this.ctx = ctx;
    this.def = trackById(cfg.trackId);
    this.env = { ...ENVS[this.def.env], ...(cfg.envOverride || {}) };
    this.mode = cfg.mode || 'classic';
    this.track = new Track(this.def);
    this.rnd = mulberry(cfg.seed ?? hashStr(cfg.trackId + Date.now()));
    this.laps = this.track.closed ? (cfg.laps ?? this.def.laps ?? 2) : 1;
    if (this.mode === 'knockdown' || this.mode === 'drift') this.laps = this.track.closed ? 99 : 1;
    this.total = this.track.closed ? this.laps * this.track.len : this.track.finishS;
    this.phase = 'loading'; this.t = 0; this.raceT = 0; this.timeScale = 1; this.slowT = 0;
    this.entrants = []; this.traffic = []; this.police = []; this.roadblocks = []; this.spikes = [];
    this.events = [];
    this.timeLimit = cfg.timeLimit || (this.mode === 'knockdown' ? 100 : this.mode === 'drift' ? 90 : 0);
    this.elimEvery = 0; this.elimT = 0;
    this.heat = 1; this.policeT = 0;
    this.diff = DIFF[cfg.difficulty || 'normal'];
    this.acc = 0;
    this.results = null;
  }

  // ---------- setup ----------
  build() {
    const { renderer, quality } = this.ctx;
    this.world = buildWorld(this.track, this.env, quality, { renderer: renderer.r, envId: this.def.env });
    this.scene = this.world.scene;
    this.fx = new FX(this.scene, quality, this.env);
    const cfg = this.cfg;
    // humans first, then bots
    const hum = cfg.humans || [];
    const nBots = this.mode === 'timeattack' || this.mode === 'drift' && !cfg.bots ? 0 : this.mode === 'duel' ? 1 : this.mode === 'escape' ? 0 : this.mode === 'pursuit' ? 3 : (cfg.bots ?? 7);
    const names = [...BOT_NAMES].sort(() => this.rnd() - 0.5);
    hum.forEach((h, i) => this.addEntrant({ ...h, isHuman: true, humanIdx: h.remote ? -1 : this.entrants.filter((e) => e.isHuman && !e.remote).length }));
    const humRank = Math.max(...hum.map((h) => rankOf(perf(carById(h.carId), h.own))), 600);
    for (let b = 0; b < nBots; b++) {
      const pool = CARS.filter((c) => !cfg.botClass || c.cls === cfg.botClass);
      const car = cfg.botCars?.[b] ? carById(cfg.botCars[b]) : pool[Math.floor(this.rnd() * pool.length)];
      // bots match the strongest player's rank, scaled by difficulty
      const targetRank = (cfg.botRank || humRank) * this.diff.rank * (0.94 + this.rnd() * 0.1) * (this.mode === 'duel' ? 1.06 : 1);
      const own = fitOwn(car, targetRank);
      const paint = { ...defaultPaint(car), design: Math.floor(this.rnd() * 5), color: this.rnd() < 0.5 ? car.color : pick(this.rnd, ['#c8102e', '#2456ff', '#ffd60a', '#111111', '#ffffff', '#38b000', '#7209b7', '#ff7b00']) };
      const e = this.addEntrant({ name: this.mode === 'duel' ? (cfg.rival || 'Rivale') : names[b % names.length], carId: car.id, paint, own, isHuman: false, suspect: this.mode === 'pursuit' });
      e.bot = new Bot(e.car, { skill: clamp(this.diff.skill + (this.rnd() - 0.5) * 0.2 + (this.mode === 'duel' ? 0.15 : 0), 0, 1), aggr: this.diff.aggr * (0.5 + this.rnd()), stunts: 0.3 + this.rnd() * 0.5, seed: b * 77 });
    }
    // police officer mode: the player drives a patrol car
    if (this.mode === 'pursuit') for (const e of this.entrants) if (e.isHuman) { e.police = true; addLightBar(e.mesh); e.mesh.userData.siren.on = true; }
    this.placeGrid();
    // headlights for local players at night
    if (this.world.night || this.env.time === 'overcast') for (const e of this.humans()) {
      const L = new THREE.SpotLight(0xf4f2ff, this.world.night ? 1400 : 300, 160, 0.45, 0.55, 1.2);
      L.position.set(0, 0.9, 1.9); L.target.position.set(0, -1.5, 40); e.mesh.add(L, L.target); e.head = L;
    }
    // light flares
    if (this.world.night) for (const e of this.entrants) this.addFlares(e.mesh);
    // cameras
    for (const e of this.humans()) { e.camera = new THREE.PerspectiveCamera(this.ctx.settings.fov, 1, 0.1, 9000); e.chase = new ChaseCam(e.camera, this.ctx.settings); }
    if (this.mode === 'elimination') { const n = this.entrants.length; const est = this.total / 85; this.elimEvery = clamp(est / (n - 0.5), 9, 22); this.elimT = this.elimEvery + 4; }
    if (this.mode === 'infected') this.infectT = 6;
    if (this.mode === 'escape') this.spawnPolice(2, -45);
    if (cfg.traffic || this.mode === 'escape' || this.mode === 'pursuit') this.trafficOn = true;
    this.phase = cfg.online ? 'wait' : 'intro';
    this.t = 0;
    return this;
  }

  humans() { return this.entrants.filter((e) => e.isHuman && !e.remote); }

  addEntrant(o) {
    const car = carById(o.carId);
    const own = o.own || { stars: car.stars, up: {} };
    const p = perf(car, own);
    const stats = physStats(p, car);
    const pc = new Car(this.track, stats, { player: o.isHuman, id: this.entrants.length });
    pc.remote = !!o.remote;
    const mesh = buildCar(car, o.paint || defaultPaint(car), { detail: this.ctx.quality.carDetail, plate: o.isHuman ? (o.name || 'OX').toUpperCase().slice(0, 8) : undefined });
    if (this.ctx.quality.refl?.cars) mesh.traverse((m) => { if (m.isMesh) m.layers.enable(2); });
    this.scene.add(mesh);
    const e = { idx: this.entrants.length, name: o.name || 'Fahrer', isHuman: !!o.isHuman, remote: !!o.remote, peer: o.peer, humanIdx: o.humanIdx ?? -1, device: o.device, carDef: car, paint: o.paint, own, perf: p, car: pc, mesh, bot: null, lap: -1, progress: 0, finished: false, finishT: 0, place: 0, out: false, infected: 0, police: false, suspect: !!o.suspect, busted: false, bust: 0, wrecks: 0, nearState: new Map(), slip: 0, driftScore: 0, driftCombo: 0, driftChain: 0, st: { kd: 0, wrecked: 0, rolls: 0, spins: 0, flats: 0, near: 0, air: 0, drift: 0, perfect: 0, shock: 0, top: 0, objects: 0, takedowns: 0, nitroT: 0, jumps: 0 } };
    this.entrants.push(e);
    return e;
  }

  placeGrid() {
    const tr = this.track, n = this.entrants.length;
    // humans start in the middle of the field, like a real grid fight
    const order = [...this.entrants];
    const hum = order.filter((e) => e.isHuman), bots = order.filter((e) => !e.isHuman);
    const slots = [];
    const mid = Math.max(0, Math.floor(n / 2) - Math.floor(hum.length / 2) - 1);
    let bi = 0;
    for (let k = 0; k < n; k++) slots.push(k >= mid && k < mid + hum.length ? hum[k - mid] : bots[bi++]);
    slots.forEach((e, k) => {
      const row = Math.floor(k / 3), col = k % 3;
      const base = tr.closed ? tr.len - 14 : tr.startS + 30;
      const s = base - row * 9 - (col === 1 ? 3 : 0);
      const hw = tr.hw[tr.idx(s)];
      const d = (col - 1) * Math.min(4.6, hw * 0.38);
      e.car.place(s, d, 0);
      e.lap = tr.closed ? -1 : 0;
      e.progress = this.progressOf(e);
      e.car.nitro = 0.3;
      e.car.frozen = true;
    });
    if (this.mode === 'pursuit') {
      // suspects get a head start
      for (const e of this.entrants) if (e.suspect) { e.car.place(tr.wrapS(e.car.s + 140 + this.rnd() * 30), e.car.d, 0); e.lap = tr.closed ? 0 : 0; }
    }
  }

  progressOf(e) { return this.track.closed ? e.lap * this.track.len + e.car.s : e.car.s; }

  addFlares(mesh) {
    const u = mesh.userData;
    const mk = (pos, col, size) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: particleTex('flare'), color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.position.copy(pos); s.scale.setScalar(size); u.body.add(s); return s; };
    u.flares = [...u.lightPos.head.map((p) => mk(p, new THREE.Color(1.1, 1.1, 1.25), 0.9)), ...u.lightPos.tail.map((p) => mk(p, new THREE.Color(1.6, 0.1, 0.06), 0.6))];
  }

  // ---------- police and traffic ----------
  spawnPolice(n, ahead) {
    const target = this.humans()[0]; if (!target) return;
    const pool = CARS.filter((c) => c.cls === target.carDef.cls && ['gt', 'muscle', 'ev', 'super'].includes(c.arch));
    for (let k = 0; k < n; k++) {
      const car = pool[Math.floor(this.rnd() * pool.length)] || target.carDef;
      const e = this.addEntrant({ name: 'Polizei', carId: car.id, paint: { ...defaultPaint(car), design: 5, color: '#1b2a6b', accent: '#3a8dff', finish: 'solid' }, own: fitOwn(car, target.perf.rank * (0.98 + this.heat * 0.03)), isHuman: false });
      e.police = true; e.copUnit = true;
      addLightBar(e.mesh); e.mesh.userData.siren.on = true;
      e.bot = new Bot(e.car, { mode: 'police', target: target.car, skill: 0.5 + this.heat * 0.08, aggr: 1 });
      const s = this.track.wrapS(target.car.s + ahead - k * 12);
      e.car.place(s, (k % 2 ? 3 : -3), Math.max(20, target.car.speed * 0.9));
      e.lap = target.lap; e.progress = this.progressOf(e);
      if (this.world.night) this.addFlares(e.mesh);
      this.police.push(e);
    }
  }
  spawnRoadblock(s) {
    const tr = this.track, hw = tr.hw[tr.idx(s)];
    const gap = (this.rnd() < 0.5 ? -1 : 1) * hw * 0.55;
    const target = this.humans()[0];
    const car = target.carDef;
    const block = { s, cars: [], spike: null };
    for (const d of [-hw * 0.7, -hw * 0.2, hw * 0.3, hw * 0.75]) {
      if (Math.abs(d - gap) < 3.5) continue;
      const e = this.addEntrant({ name: 'Sperre', carId: car.id, paint: { ...defaultPaint(car), design: 5, color: '#1b2a6b', accent: '#3a8dff', finish: 'solid' }, own: { stars: 1, up: {} }, isHuman: false });
      e.police = true; e.block = true; e.car.stats = { ...e.car.stats, mass: 4200 };
      addLightBar(e.mesh); e.mesh.userData.siren.on = true;
      e.car.place(s, d, 0); e.car.yaw = e.car.va = e.car.yaw + Math.PI / 2 * (this.rnd() < 0.5 ? 1 : -1);
      e.car.frozen = true; e.lap = target.lap;
      block.cars.push(e);
    }
    if (this.rnd() < 0.65) {
      block.spike = { s: s - 8, d0: gap - 2.4, d1: gap + 2.4, hit: new Set() };
      const g = new THREE.BoxGeometry(4.8, 0.08, 0.5);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.3 }));
      const p = tr.toWorld(s - 8, gap, 0.04), f = tr.frame(s - 8);
      m.position.set(p.x, p.y, p.z); m.rotation.y = Math.atan2(f.tx, f.tz); this.scene.add(m); block.spike.mesh = m;
    }
    this.roadblocks.push(block);
  }
  updateTraffic(dt) {
    const hum = this.humans(); if (!hum.length || !this.trafficOn) return;
    const lead = hum.reduce((a, b) => (b.progress > a.progress ? b : a));
    const back = hum.reduce((a, b) => (b.progress < a.progress ? b : a));
    const tr = this.track, want = Math.round(10 * (this.ctx.quality.density || 1));
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      const ahead = tr.delta(lead.car.s, t.car.s), behind = tr.delta(back.car.s, t.car.s);
      if (behind < -120 || ahead > 1100 || t.car.wreck && t.car.wreck.t > 1.8) { this.scene.remove(t.mesh); this.fx.removeCar(t.mesh); this.traffic.splice(i, 1); }
    }
    while (this.traffic.length < want) {
      const s = tr.wrapS(lead.car.s + 260 + this.rnd() * 650);
      if (!tr.closed && s > tr.finishS - 40) break;
      const hw = tr.hw[tr.idx(s)], lanes = [-0.68, -0.22, 0.22, 0.68];
      let d = lanes[Math.floor(this.rnd() * 4)] * hw * 0.95;
      const lim = tr.limits(s, d, {}); if (d < lim.l + 2 || d > lim.r - 2) d = (lim.l + lim.r) / 2;
      const kind = TRAFFIC_KINDS[Math.floor(this.rnd() * TRAFFIC_KINDS.length)];
      const col = pick(this.rnd, [0xf2f2f2, 0x1a1a1a, 0x8a8f96, 0x9b1d20, 0x1d3557, 0x2a6f4b, 0xc9b27c, 0x5b6c8a]);
      const mesh = buildTraffic(kind, col);
      this.scene.add(mesh);
      const car = new Car(tr, { vmax: 30, vnit: 30, accel: 5, steer: 1, grip: 10, mass: kind === 'van' ? 2600 : kind === 'suv' ? 2100 : 1500 }, {});
      car.place(s, d, 18 + this.rnd() * 10);
      const e = { traffic: true, car, mesh, bot: new Bot(car, { mode: 'traffic', laneD: d, cruise: 17 + this.rnd() * 12 }), name: 'Verkehr' };
      this.traffic.push(e);
    }
  }

  // ---------- main loop ----------
  update(dtReal, inputs) {
    // inputs: array per local human
    this.t += dtReal;
    const hum = this.humans();
    if (this.slowT > 0) { this.slowT -= dtReal; this.timeScale = lerp(this.timeScale, 0.32, 0.2); } else this.timeScale = lerp(this.timeScale, 1, 1 - Math.exp(-6 * dtReal));
    const dt = dtReal * this.timeScale;
    if (this.phase === 'intro') {
      if (this.t > (this.ctx.settings.startCam ? 2.4 : 0.1)) { this.phase = 'countdown'; this.t = 0; this.emit({ type: 'countdown', n: 3 }); this.lastCount = 3; }
      hum.forEach((e) => { if (this.t < 0.05 && this.ctx.settings.startCam) e.chase.play({ kind: 'start', dur: 2.4 + 3 }); });
    } else if (this.phase === 'countdown') {
      const n = 3 - Math.floor(this.t);
      if (n !== this.lastCount && n > 0) { this.lastCount = n; this.emit({ type: 'countdown', n }); }
      // perfect start: press nitro or gas right at GO
      hum.forEach((e, i) => { const inp = inputs[i] || {}; if ((inp.nitroTap || inp.gasHeld) && this.t > 2.75) e.startPress = this.t; if (inp.nitroTap && this.t < 2.6) e.falseStart = true; });
      if (this.t >= 3) {
        this.phase = 'race'; this.raceT = 0; this.emit({ type: 'go' });
        for (const e of this.entrants) { e.car.frozen = !!e.block; }
        hum.forEach((e) => { if (e.startPress && !e.falseStart) { e.car.speed = 24; e.car.nitro = Math.min(1, e.car.nitro + 0.3); e.car.tapNitro(); this.note(e, 'perfectStart'); } });
        for (const e of this.entrants) e.car.ghost = Math.max(e.car.ghost, 0);
      }
    } else if (this.phase === 'race' || this.phase === 'finishing') this.raceT += dt;
    if (this.phase === 'race' || this.phase === 'finishing' || this.phase === 'countdown' || this.phase === 'intro') this.simulate(dt, inputs);
    return dt;
  }

  simulate(dt, inputs) {
    this.acc += dt;
    const racing = this.phase === 'race' || this.phase === 'finishing';
    let steps = 0;
    const all = this.entrants.filter((e) => !e.out && !e.remote);
    const ctxBot = { cars: [...this.entrants.filter((e) => !e.out).map((e) => e.car), ...this.traffic.map((t) => t.car)], targets: this.humans().map((e) => e.car) };
    const hum = this.humans();
    const leadP = hum.length ? Math.max(...hum.map((e) => e.progress)) : 0;
    const strength = (this.diff.rubber || 1) * (this.cfg.online ? 0.5 : 1);
    while (this.acc >= DT && steps < 10) {
      this.acc -= DT; steps++;
      for (const e of all) {
        let inp;
        if (e.isHuman) {
          inp = inputs[e.humanIdx] || {};
          if (steps > 1) inp = { ...inp, nitroTap: false, camTap: false, respawnTap: false };
          if (e.finished) inp = { steer: e.autoSteer || 0, throttle: 0.5 };
          if (this.ctx.settings.steerAssist && !e.finished) inp = this.assist(e, inp);
          if (e.car.speed > 55 && this.ctx.settings.autoDrift && !e.car.drift && Math.abs(inp.steer) > 0.8) inp = { ...inp, drift: true };
          inp.sens = this.ctx.settings.steerSens || 1;
          if (e.slip > 0.4) inp.rubber = 1.03;
          if (inp.respawnTap && racing && !e.car.wreck) e.car.respawn();
        } else if (e.bot) {
          if (steps === 1) { if (!e.police) rubberBand(e.bot, leadP, e.progress, strength); e.lastInp = e.bot.think(DT * steps, ctxBot); }
          inp = { ...e.lastInp, nitroTap: steps === 1 && e.lastInp?.nitroTap };
        } else inp = { steer: 0, throttle: 0 };
        if (!racing) inp = { steer: 0, throttle: 0, nitroTap: false };
        e.car.step(inp);
        const ob = collideObstacles(e.car, this.track);
        if (ob) this.onObstacle(e, ob);
      }
      for (const t of this.traffic) { t.car.step(t.bot.think(DT, ctxBot)); }
      if (racing || this.phase === 'countdown') {
        const cars = [...this.entrants.filter((e) => !e.out).map((e) => e.car), ...this.traffic.map((t) => t.car)];
        const hits = collideCars(cars, { kd: (a, b, info) => this.mayKnock(a, b, info) });
        for (const h of hits) this.onHit(h);
      }
      for (const e of this.entrants) this.track_(e);
    }
    if (steps >= 10) this.acc = 0;
    // events of every car
    for (const e of this.entrants) { for (const ev of e.car.events) this.onCarEvent(e, ev); e.car.events.length = 0; }
    for (const t of this.traffic) t.car.events.length = 0;
    if (racing) this.rules(dt);
  }

  // lane assist: the car steers itself, the player picks lanes with left/right
  assist(e, inp) {
    const c = e.car, tr = this.track;
    if (!e.assistLane) e.assistLane = 0;
    if (inp.steer > 0.6 && !e.assistHeld) { e.assistLane = Math.min(1, e.assistLane + 1); e.assistHeld = true; }
    else if (inp.steer < -0.6 && !e.assistHeld) { e.assistLane = Math.max(-1, e.assistLane - 1); e.assistHeld = true; }
    else if (Math.abs(inp.steer) < 0.3) e.assistHeld = false;
    if (!e.assistBot) e.assistBot = new Bot(c, { skill: 0.75, aggr: 0, stunts: 1 });
    e.assistBot.lane = e.assistLane * 0.55;
    const b = e.assistBot.think(DT, { cars: [] });
    return { ...inp, steer: b.steer, drift: inp.brake || b.drift, brake: false };
  }

  mayKnock(att, vic, info) {
    const a = this.byCar(att), v = this.byCar(vic);
    if (this.raceT < 4) return false; // no pile-ups off the line
    if (!a?.isHuman && !v?.isHuman && !att.nLevel && info.type === 'ram' && info.side < 0.5) return false;
    if (v?.block) return info.closing > 26;
    if (this.mode === 'escape' && v?.isHuman && a?.police) return info.closing > 9;
    if (v?.isHuman && !a?.isHuman && this.cfg.difficulty === 'leicht') return false;
    if (v?.traffic || !v) return true;
    return true;
  }
  byCar(c) { return this.entrants.find((e) => e.car === c) || this.traffic.find((t) => t.car === c) || null; }

  track_(e) {
    const c = e.car, tr = this.track;
    if (tr.closed) {
      const a = c.prevS, b = c.s;
      if (a > tr.len * 0.75 && b < tr.len * 0.25) e.lap++;
      else if (b > tr.len * 0.75 && a < tr.len * 0.25) e.lap--;
    }
    e.progress = this.progressOf(e);
    if (!e.finished && this.phase !== 'countdown' && this.phase !== 'intro' && e.progress >= this.total && !['knockdown', 'drift'].includes(this.mode) || (!e.finished && ['knockdown', 'drift'].includes(this.mode) && !this.track.closed && c.s >= this.track.finishS)) {
      if (['knockdown', 'drift'].includes(this.mode)) { c.place(this.track.startS + 20, 0, c.speed); return; }
      this.finish(e);
    }
  }

  finish(e) {
    if (e.finished) return;
    e.finished = true; e.finishT = this.raceT;
    if (e.suspect && this.mode === 'pursuit') { e.escaped = true; this.emit({ type: 'escaped', e }); }
    if (e.isHuman && !e.remote) { this.emit({ type: 'finish', e }); e.chase?.play({ kind: 'finish', dur: 99 }); }
  }

  // ---------- mode rules ----------
  rules(dt) {
    const hum = this.humans(), tr = this.track;
    // positions
    const racers = this.entrants.filter((e) => !e.police && !e.block && !e.copUnit);
    racers.sort((a, b) => (a.out !== b.out ? (a.out ? 1 : -1) : a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? a.finishT - b.finishT : b.progress - a.progress));
    racers.forEach((e, i) => (e.place = i + 1));
    this.order = racers;
    this.trafficT = (this.trafficT || 0) + dt;
    if (this.trafficT > 0.5) { this.trafficT = 0; this.updateTraffic(dt); }
    // slipstream and near misses for players
    for (const e of hum) {
      if (e.finished || e.car.wreck) continue;
      let slipping = false;
      for (const o of [...this.entrants, ...this.traffic]) {
        if (o === e || o.out || o.car.wreck) continue;
        const ds = tr.delta(e.car.s, o.car.s), dd = Math.abs(o.car.d - e.car.d);
        if (ds > 4 && ds < 24 && dd < 1.8 && !o.traffic) slipping = true;
        const k = o.idx ?? o;
        const st = e.nearState.get(k) || 0;
        if (Math.abs(ds) < 2.5 && dd > 2.25 && dd < 3.9 && e.car.speed - o.car.speed > 10 && !st) { e.nearState.set(k, 1); e.car.addNitro(0.06); e.st.near++; this.note(e, 'near'); }
        if (Math.abs(ds) > 12 && st) e.nearState.delete(k);
      }
      e.slip = slipping ? Math.min(1, e.slip + dt * 1.2) : Math.max(0, e.slip - dt * 2);
      if (e.slip > 0.4) { e.car.addNitro(0.07 * dt); if (!e.slipNoted) { e.slipNoted = true; this.note(e, 'slip'); } } else if (e.slip < 0.05) e.slipNoted = false;
      e.st.top = Math.max(e.st.top, e.car.speed);
      if (e.car.nLevel) e.st.nitroT += dt;
      // drift scoring
      if (e.car.drift && e.car.ground) {
        const pts = dt * e.car.speed * Math.min(1, Math.abs(e.car.slip) * 2) * 4;
        e.driftChain += pts; e.st.drift += e.car.speed * dt; e.driftHold = 0.6;
      } else if (e.driftChain > 0) {
        e.driftHold -= dt;
        if (e.driftHold <= 0 || e.car.wreck) {
          if (!e.car.wreck) { e.driftCombo = Math.min(5, e.driftCombo + 1); e.driftScore += Math.round(e.driftChain * e.driftCombo); if (e.driftChain > 60) this.note(e, 'drift', Math.round(e.driftChain * e.driftCombo)); }
          else e.driftCombo = 0;
          e.driftChain = 0;
        }
      }
      if (e.car.wreck) e.driftCombo = 0;
      if (e.car.wrongT > 2.5 && !e.car.wreck) { e.wrongWay = true; if (e.car.wrongT > 6) { e.car.respawn(); e.car.wrongT = 0; } } else e.wrongWay = false;
    }
    // time limit
    if (this.timeLimit && this.raceT >= this.timeLimit) for (const e of hum) if (!e.finished) this.finish(e);
    // elimination
    if (this.mode === 'elimination') {
      this.elimT -= dt;
      if (this.elimT <= 0) {
        const alive = this.order.filter((e) => !e.out && !e.finished);
        if (alive.length > 1) {
          const last = alive[alive.length - 1];
          last.out = true; last.finished = true; last.finishT = 1e6 - this.raceT;
          this.fx.explosion(last.car.x, last.car.y, last.car.z);
          last.car.crash('eliminated'); last.mesh.visible = false; last.car.inactive = true;
          this.emit({ type: 'eliminated', e: last });
          for (const h of hum) if (h !== last) this.note(h, 'eliminated', last.name);
          if (last.isHuman) { this.note(last, 'eliminated'); last.chase?.play({ kind: 'orbit', dur: 99 }); }
          if (alive.length - 1 === 1) this.finish(alive[0]);
        }
        this.elimT = this.elimEvery;
      }
    }
    // infected
    if (this.mode === 'infected') {
      if (this.infectT > 0) { this.infectT -= dt; if (this.infectT <= 0) { const alive = this.order.filter((e) => !e.finished); for (const e of alive.slice(-2)) this.infect(e, null); } }
      for (const e of this.entrants) {
        if (!e.infected) continue;
        e.infected -= dt;
        if (e.infected <= 0) {
          e.infected = 0; e.car.infinite = false; this.setInfectedLook(e, false);
          if (!e.finished) { this.fx.explosion(e.car.x, e.car.y, e.car.z); e.car.crash('overload'); }
          if (e.isHuman) this.note(e, 'cured');
        }
      }
      if (this.raceT > 8 && !this.entrants.some((e) => e.infected) && this.rnd() < dt * 0.25) { const alive = this.order.filter((e) => !e.finished); if (alive.length) this.infect(alive[alive.length - 1], null); }
    }
    // police: escape
    if (this.mode === 'escape') {
      const p = hum[0];
      if (p && !p.finished) {
        this.heat = 1 + Math.min(4, this.raceT / 25);
        this.policeT += dt;
        if (this.policeT > 14 && this.police.filter((c) => !c.out).length < 2 + Math.floor(this.heat)) { this.policeT = 0; this.spawnPolice(1, -160); }
        // roadblocks ahead
        const nextBlock = this.roadblocks.length ? this.roadblocks[this.roadblocks.length - 1].s : p.car.s + 200;
        if (tr.delta(p.car.s, nextBlock) < 250 && (tr.closed || nextBlock + 700 < tr.finishS - 100) && this.raceT > 8) this.spawnRoadblock(tr.wrapS(Math.max(nextBlock, p.car.s) + 650 + this.rnd() * 300));
        // spikes
        for (const b of this.roadblocks) if (b.spike) {
          for (const e of [...this.entrants]) { if (e.police || e.out || b.spike.hit.has(e)) continue; const ds = tr.delta(b.spike.s, e.car.s); if (Math.abs(ds) < 1.5 && e.car.d > b.spike.d0 && e.car.d < b.spike.d1 && e.car.ground) { b.spike.hit.add(e); e.car.spike = 3.5; if (e.isHuman) { this.note(e, 'spikes'); this.emit({ type: 'spikes', e }); } } }
        }
        // bust meter
        const close = this.police.some((c) => !c.out && !c.car.wreck && Math.hypot(c.car.x - p.car.x, c.car.z - p.car.z) < 9);
        if (close && p.car.speed < 20) p.bust = Math.min(1, p.bust + dt / 2.6); else p.bust = Math.max(0, p.bust - dt / 3);
        if (p.bust >= 1 || p.wrecks >= 3) { p.busted = true; this.note(p, 'busted'); this.finish(p); p.finishT = 1e6; this.emit({ type: 'busted', e: p }); }
      }
    }
    if (this.mode === 'pursuit') {
      const sus = this.entrants.filter((e) => e.suspect);
      if (sus.every((e) => e.busted || e.finished)) for (const h of hum) if (!h.finished) this.finish(h);
    }
    // everyone done?
    if (hum.length && hum.every((e) => e.finished) && this.phase === 'race') { this.phase = 'finishing'; this.endT = 0; }
    if (this.phase === 'finishing') { this.endT += dt / Math.max(0.2, this.timeScale); if (this.endT > 2.2 && !this.results) this.makeResults(); }
  }

  infect(e, by) {
    if (e.infected || e.finished) return;
    e.infected = 22; e.car.infinite = true; e.car.nitro = 1;
    this.setInfectedLook(e, true);
    if (by) by.infected += 8;
    if (e.isHuman) this.note(e, 'infected');
    this.emit({ type: 'infected', e, by });
  }
  setInfectedLook(e, on) {
    const m = e.mesh.userData.paintMat;
    m.emissive = new THREE.Color(on ? 0x2aff6a : 0x000000); m.emissiveIntensity = on ? 0.35 : 0;
  }

  // ---------- events ----------
  emit(ev) { this.events.push(ev); this.ctx.onEvent?.(ev, this); }
  note(e, key, extra) { const [text, color] = NOTE[key] || [key, '#fff']; this.emit({ type: 'note', e, key, text, color, extra }); }

  onCarEvent(e, ev) {
    const c = e.car;
    switch (ev.type) {
      case 'barrelRoll': e.st.rolls++; this.note(e, 'barrelRoll'); break;
      case 'flatSpin': e.st.flats++; this.note(e, 'flatSpin'); break;
      case 'spinDone': e.st.spins++; this.note(e, 'spin360'); break;
      case 'perfectNitro': e.st.perfect++; this.note(e, 'perfectNitro'); break;
      case 'shockwave': e.st.shock++; this.note(e, 'shockwave'); this.fx.ring(c.x, c.y, c.z, 0xb04bff, 26, 0.8); this.shockwave(e); break;
      case 'burst': this.note(e, 'burst'); break;
      case 'launch': e.st.jumps++; break;
      case 'land': e.st.air = Math.max(e.st.air, ev.air); if (ev.air > 1.4) this.note(e, 'jump', ev.air.toFixed(1) + ' s'); this.fx.dust(c.x, c.surfY, c.z, 10, this.env.terrain.base); break;
      case 'wrecked': e.st.wrecked++; e.wrecks++; if (ev.by) { const a = this.byCar(ev.by); if (a && a !== e) this.knocked(a, e); } if (e.isHuman && !e.remote) { this.note(e, 'wrecked'); e.chase?.play({ kind: 'wreck', target: c, dur: 2.0 }); } break;
      case 'wallHit': break;
    }
    this.emit({ type: 'car', e, ev });
  }

  knocked(a, v) {
    if (a.isHuman) {
      a.st.kd++;
      if (v.police && this.mode === 'escape') { this.note(a, 'copdown'); v.out = true; setTimeout(() => { v.mesh.visible = false; v.car.inactive = true; }, 2500); }
      else if (v.suspect && this.mode === 'pursuit') { a.st.takedowns++; v.busted = true; v.finished = true; v.finishT = 1e6; this.note(a, 'takedown', v.name); setTimeout(() => { v.mesh.visible = false; v.car.inactive = true; v.out = true; }, 2600); }
      else this.note(a, 'knockdown', v.name);
      a.car.addNitro(0.3);
      if (this.ctx.settings.kdCam && this.humans().length === 1 && !this.cfg.online) { this.slowT = 0.9; a.chase?.play({ kind: 'kd', target: v.car, dur: 1.15 }); }
    }
    if (this.mode === 'infected' && a.infected) this.infect(v, a);
    this.emit({ type: 'knockdown', a, v });
  }

  shockwave(e) {
    // the blast shoves cars close by
    for (const o of [...this.entrants, ...this.traffic]) {
      if (o === e || o.out || o.car.wreck || o.remote) continue;
      const dx = o.car.x - e.car.x, dz = o.car.z - e.car.z, d = Math.hypot(dx, dz);
      if (d < 9) { o.car.px += dx / d * 14; o.car.pz += dz / d * 14; if (d < 5 && o.car.crash('shockwave', e.car, [dx / d, dz / d])) { if (o.traffic) { if (e.isHuman) this.note(e, 'traffic'); } } }
    }
  }

  onHit(h) {
    if (h.type === 'knockdown') {
      const v = this.byCar(h.victim), a = this.byCar(h.by);
      if (v?.traffic) { if (a?.isHuman) { a.car.addNitro(0.12); this.note(a, 'traffic'); } this.emit({ type: 'trafficHit', a, v }); }
      if (v?.block && a?.isHuman) this.note(a, 'roadblock');
    } else if (h.type === 'contact') {
      this.emit({ type: 'contact', h });
      // driving into traffic head on wrecks the player
      const at = this.byCar(h.att), vi = this.byCar(h.vic);
      if (vi?.traffic && at?.isHuman && h.force > 24) { const rel = Math.abs(wrapAngle(at.car.yaw - vi.car.yaw)); if (rel < 0.5 && h.force > 30) at.car.crash('traffic'); }
      if (this.mode === 'infected' && at?.infected && vi && !vi.infected && !vi.traffic && h.force > 6) this.infect(vi, at);
    } else if (h.type === 'remoteHit') this.emit({ type: 'remoteHit', h, victim: this.byCar(h.victim) });
  }

  onObstacle(e, ob) {
    if (ob.type === 'break') {
      const info = this.world.breakables.info.get(ob.o.id);
      this.world.breakables.hide(ob.o.id);
      this.fx.debrisBurst(e.car.x, e.car.surfY, e.car.z, ob.vx, ob.vz, info?.color || 0xaa7744, ob.o.kind === 'cone' ? 4 : 9);
      if (e.isHuman) { e.st.objects++; if (e.st.objects % 3 === 1) this.note(e, 'object'); }
      this.emit({ type: 'break', e, o: ob.o });
      // respawn breakables a while later
      setTimeout(() => { ob.o.alive = true; this.world?.breakables.show(ob.o.id); }, 25000);
    } else if (ob.type === 'crashObstacle') this.emit({ type: 'crashObstacle', e });
    else if (ob.type === 'bump') this.emit({ type: 'bump', e });
  }

  makeResults() {
    const hum = this.humans();
    const order = [...this.entrants.filter((e) => !e.police && !e.copUnit && !e.block)];
    order.sort((a, b) => (a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? a.finishT - b.finishT : b.progress - a.progress));
    this.results = {
      mode: this.mode, track: this.def, laps: this.laps,
      order: order.map((e, i) => ({ place: i + 1, name: e.name, car: e.carDef.name, time: e.finished && e.finishT < 1e5 ? e.finishT : null, human: e.isHuman, remote: e.remote, out: e.out, busted: e.busted })),
      players: hum.map((e) => ({ name: e.name, place: order.indexOf(e) + 1, time: e.finishT, st: e.st, driftScore: e.driftScore, busted: e.busted, escaped: this.mode === 'escape' ? !e.busted : undefined, takedowns: e.st.takedowns, suspects: this.entrants.filter((s) => s.suspect).length, out: e.out, carId: e.carDef.id })),
      total: order.length,
    };
    this.phase = 'done';
    this.emit({ type: 'results', results: this.results });
  }

  // ---------- view ----------
  renderFrame(dt, renderer) {
    const hum = this.humans();
    for (const e of this.entrants) {
      if (e.remote && (e.track?.ready || e.netState)) applyRemote(e, dt);
      syncCar(e.mesh, e.car, dt);
      if (!e.mesh.visible) continue;
      this.fx.car(e.car, e.mesh, dt);
      const u = e.mesh.userData;
      // brake lights and sirens
      u.tailMat.emissiveIntensity = (e.car.brakeHeld || e.car.drift ? 4 : 1.4) * (this.world.night ? 1.6 : 1);
      u.headMat.emissiveIntensity = this.world.night ? 2.2 : 1.4;
      if (u.siren?.on) { const ph = Math.floor(this.t * 8) % 2; u.siren.mA.emissiveIntensity = ph ? 6 : 0.2; u.siren.mB.emissiveIntensity = ph ? 0.2 : 6; }
      if (e.infected) u.paintMat.emissiveIntensity = 0.25 + 0.2 * Math.sin(this.t * 10);
    }
    for (const t of this.traffic) { syncCar(t.mesh, t.car, dt); t.mesh.userData.headMat.emissiveIntensity = this.world.night ? 3 : 0.6; }
    this.fx.update(dt, hum[0]?.camera);
    // cameras
    for (const e of hum) {
      e.chase.lookBack = !!e.lookBack;
      e.chase.update(dt, e.car, this.world);
      if (e.car.wreck && !e.chase.shot) e.chase.play({ kind: 'wreck', target: e.car, dur: 1.6 });
    }
    // reflections for local players (the first two)
    hum.forEach((e, i) => {
      if (i > 1) { e.mesh.userData.paintMat.envMap = null; return; }
      const tex = renderer.updateCube(i, this.scene, new THREE.Vector3(e.car.x, e.car.y + 1.1, e.car.z), e.mesh);
      const u = e.mesh.userData;
      if (tex && u.paintMat.envMap !== tex) { u.paintMat.envMap = tex; u.paintMat.needsUpdate = true; }
    });
    // per view effects
    const views = renderer.views;
    hum.forEach((e, i) => {
      const v = views[i]; if (!v) return;
      const c = e.car, lv = c.nLevel;
      const col = lv === 3 ? 0xc77dff : lv === 2 || lv === 4 ? 0xffb04a : 0x9fd2ff;
      renderer.setFx(v, {
        radial: lv ? (lv === 3 ? (c.nT < 0.6 ? 0.03 : 0.02) : lv === 2 || lv === 4 ? 0.016 : 0.011) : clamp((c.speed - 75) / 60, 0, 1) * 0.006,
        lines: lv ? (lv === 3 ? 0.65 : 0.42) : clamp((c.speed - 90) / 40, 0, 1) * 0.22,
        lineCol: v.fx.lineCol.set(col), rain: this.env.rain ? 1 : 0,
        flash: Math.max(0, (v.fx.flash || 0) - dt * 3), fade: this.phase === 'done' ? Math.min(0.45, (v.fx.fade || 0) + dt) : 0,
      });
    });
    renderer.render(this.scene, this.env, dt, (v) => {
      const e = hum[v.i];
      if (e) updateWorld(this.world, dt / Math.max(1, hum.length), v.camera, e.mesh.position);
      if (v.chain) v.chain.renderPass.camera = v.camera;
    });
  }

  dispose() {
    this.fx?.dispose();
    for (const e of this.entrants) disposeCar(e.mesh);
    if (this.world) disposeWorld(this.world);
    this.world = null;
  }
}

// upgrade levels that put a car near a target rank (bots)
export function fitOwn(car, targetRank) {
  let best = { stars: 1, up: {} }, bd = Infinity;
  for (let s = 1; s <= car.stars; s++) for (let l = 0; l <= 12; l++) {
    const own = { stars: s, up: { top: l, acc: l, han: l, nit: l } };
    const r = perf(car, own).rank, d = Math.abs(r - targetRank);
    if (d < bd) { bd = d; best = own; }
  }
  return best;
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// remote cars: shown from the interpolation buffer (game/netinterp.js) when there is one, otherwise
// (older pages) they follow the newest state smoothly
function applyRemote(e, dt) {
  const c = e.car;
  const s = e.track?.ready ? e.track.sample(performance.now()) : null;
  if (s) {
    // the buffer is already smooth; a short blend only hides a switch between curve and driving on
    const far = Math.hypot(s.x - c.x, s.z - c.z) > 12;
    const k = far ? 1 : 1 - Math.exp(-40 * dt);
    c.x += (s.x - c.x) * k; c.y += (s.y - c.y) * k; c.z += (s.z - c.z) * k;
    c.yaw += wrapAngle(s.yaw - c.yaw) * k; c.va = c.yaw; c.speed = s.v; c.nLevel = s.n; c.surfY = s.y;
  } else {
    const s0 = e.netState;
    const k = 1 - Math.exp(-12 * dt);
    c.x += (s0.x - c.x) * k; c.y += (s0.y - c.y) * k; c.z += (s0.z - c.z) * k;
    c.yaw += wrapAngle(s0.yaw - c.yaw) * k; c.va = c.yaw; c.speed = s0.v; c.nLevel = s0.n; c.surfY = s0.y;
    // drive on along the heading until the next update arrives (at most a quarter of a second)
    if ((s0.age = (s0.age || 0) + dt) < 0.25) { s0.x += Math.sin(s0.yaw) * s0.v * dt; s0.z += Math.cos(s0.yaw) * s0.v * dt; }
  }
  const pr = c.track.project(c.x, c.z, c.i, {}); c.i = pr.i; c.prevS = c.s; c.s = pr.s; c.d = pr.d;
  c.wheelSpin += c.speed * dt / 0.35;
  c.nx = 0; c.ny = 1; c.nz = 0; c.ground = true;
}
