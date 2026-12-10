// A flight: the aircraft model of the design, the physics in fixed 1/240 s steps, cameras,
// animation of propellers, control surfaces and gear, damage and debris, smoke and spray,
// warnings, wind and turbulence, the running mission, challenges and the HUD data.
import * as THREE from 'three';
import { Craft, density } from './physics.js';
import { PART } from './parts.js';
import { buildAircraft, mergeStatic, disposeGroup, MAT } from './models.js';
import { AIRPORT, AIRPORTS, POIS, runwayStart, apronSpot, headingTo, rwLocal } from './terrain.js';
import { CHALLENGES } from './missions.js';
import { makeNoise } from './noise.js';
import { clamp, DEG, v3 } from './math.js';
import { fmtDist } from './ui.js';

const DT = 1 / 240;
const turb = makeNoise(31337);
const V = THREE.Vector3;

export class Flight {
  constructor(o) {
    this.o = o; // { world, terrain, design, load, start, weather, sound, settings, mission, onEvent }
    this.world = o.world; this.T = o.terrain; this.sound = o.sound;
    this.scene = o.world.scene;
    this.camera = new THREE.PerspectiveCamera(o.settings.fov || 65, 1, 0.25, 30000);
    this.camMode = 'chase';
    this.camDist = 1;
    this.orbit = { yaw: 0.6, pitch: 0.2, dist: 1 };
    this.look = { yaw: 0, pitch: 0 };
    this.acc = 0;
    this.t = 0;
    this.windDir = (o.windDir ?? 250) * DEG; // where the wind blows from
    this.wind = new V();
    this.stats = { maxAlt: 0, maxSpeed: 0, dist: 0, airDist: 0, glide: 0, climbLog: [], landings: 0, touchdowns: [], airborneOnce: false, takeoffFrom: null, fuelAtTakeoff: 0 };
    this.tele = {};
    this.challenges = new Set(o.challengesDone || []);
    this.discovered = o.discovered || {};
    this.ap = null; // autopilot { alt, hdg, spd }
    this.particles = [];
    this.debris = [];
    this.alerts = { stall: 0, pull: 0, over: 0 };
    this.crashed = false;
    this.paused = false;
    this.events = [];
    this.makeParticles();
    this.spawn(true);
  }

  // ---------- setup ----------
  spawn(first) {
    const o = this.o;
    if (this.craftObj) { this.scene.remove(this.craftObj); disposeGroup(this.craftObj); }
    for (const d of this.debris) { this.scene.remove(d.obj); disposeGroup(d.obj); }
    this.debris = [];
    this.craft = new Craft(o.design, o.load);
    const st = o.start;
    this.craft.placeOnGround(st.x, st.z, st.y, st.hdg, this.T);
    this.craft.ctl.throttle = 0;
    this.craft.ctl.flaps = 0;
    this.startPos = { x: st.x, z: st.z };
    // 3D model: one group per part, static meshes merged
    const obj = buildAircraft(o.design);
    for (const g of obj.children) mergeStatic(g);
    this.craftObj = new THREE.Group();
    this.inner = obj;
    this.craftObj.add(obj);
    obj.position.set(-this.craft.cg.x, -this.craft.cg.y, -this.craft.cg.z);
    this.scene.add(this.craftObj);
    this.parts = obj.userData.parts;
    // animation handles
    this.anim = [];
    for (const p of this.craft.M.parts) {
      const g = this.parts.get(p.id);
      if (!g) continue;
      for (const a of g.userData.anims || []) this.anim.push({ part: p, obj: a, kind: a.userData.anim, g });
    }
    for (const a of this.anim) a.obj.traverse?.((c) => { if (c.userData.anim) c.userData._base = { y: c.position.y, rx: c.rotation.x, ry: c.rotation.y }; });
    this.size = this.craft.boundRadius();
    this.orbit.dist = this.size * 2.4 + 4;
    this.crashed = false;
    this.crashT = 0;
    this.sinkT = 0;
    this.flipT = 0;
    this.lastGear = 1;
    this.camInit = true;
    this.cargoParts = this.craft.M.cargo.concat(this.craft.M.cabins).map((c) => c.part);
    this.lights = this.craft.M.lights;
    if (this.lights.length && !this.spot) {
      this.spot = new THREE.SpotLight('#fff3d6', 0, 900, 0.45, 0.5, 1.2);
      this.scene.add(this.spot, this.spot.target);
    }
    // engine kinds for the sound
    const kinds = {};
    for (const e of this.craft.M.engines) kinds[e.E.type === 'electric' ? 'electric' : e.E.type] = true;
    this.sound?.startFlight(kinds);
    this.t = 0;
    this.stats.airborneOnce = false;
    this.stats.fuelAtTakeoff = this.craft.fuel;
    this.stats.climbLog = [];
    this.stats.airDist = 0; this.stats.glide = 0; this.stats.liftoff = null;
    this.vt = null; this.vtolOk = false; this.chHold = {}; this.lastImpactT = -99;
    void first;
  }

  // wind: weather base wind, gusts and turbulence, weaker near the ground
  windAt(x, y, z, out) {
    const w = this.o.weather;
    const g = this.T.mapHeight(x, z);
    const agl = Math.max(0, y - Math.max(0, g));
    const prof = clamp(Math.log(1 + agl / 0.3) / Math.log(1 + 300 / 0.3), 0.25, 1.15);
    const t = this.t;
    const gust = w.gust * (0.5 + 0.5 * turb.n2(t * 0.11, 3.7)) * (0.6 + 0.4 * Math.sin(t * 0.7));
    const s = (w.wind + gust) * prof;
    // wind blows towards windDir + 180
    out.x = -Math.sin(this.windDir) * s;
    out.z = Math.cos(this.windDir) * s;
    out.y = 0;
    if (w.turb > 0) {
      const k = w.turb * (agl < 600 ? 1 : 0.6);
      out.x += turb.n2(x / 140 + t * 0.6, z / 140) * 2.2 * k;
      out.y += turb.n2(x / 110 - t * 0.5, z / 110 + 50) * 1.6 * k;
      out.z += turb.n2(x / 140, z / 140 - t * 0.6) * 2.2 * k;
    }
    // thermals and ridge lift over sunny slopes, a bit
    return out;
  }

  // ---------- per frame ----------
  frame(dt, ctrl) {
    if (this.paused) return;
    const c = this.craft;
    // controls into the physics
    this.applyControls(dt, ctrl);
    this.acc += Math.min(dt, 0.1);
    const env = { terrain: this.T, wind: (x, y, z, o) => this.windAt(x, y, z, o) };
    let steps = 0;
    while (this.acc >= DT && steps < 24) {
      c.step(DT, env);
      this.acc -= DT; steps++;
      this.t += DT;
    }
    this.handleEvents();
    this.track(dt);
    this.updateVisuals(dt);
    this.updateCamera(dt, ctrl);
    this.updateParticles(dt);
    this.updateCrates(dt);
    this.updateSound();
  }

  applyControls(dt, u) {
    const c = this.craft, ctl = c.ctl;
    if (this.crashed) { ctl.throttle = Math.max(0, ctl.throttle - dt); return; }
    let pitch = u.pitch, roll = u.roll, yaw = u.yaw;
    const M = c.M;
    // autopilot
    if (this.ap) {
      const r = this.autopilot(dt);
      if (Math.abs(u.pitch) > 0.3 || Math.abs(u.roll) > 0.3) { this.setAutopilot(false); this.emit('toast', 'Autopilot aus: Steuereingabe'); }
      else { pitch = r.pitch; roll = r.roll; if (r.throttle != null) ctl.throttle = r.throttle; }
    }
    // fly-by-wire: commands become rates, the computer damps and holds
    if (M.feat.fbw && !this.ap) {
      const w = c.w;
      const qWant = pitch * 0.9, pWant = roll * 2.2, rWant = yaw * 0.5;
      const sp = clamp(c.out.ias / 60, 0.25, 1.5);
      pitch = clamp(pitch * 0.3 + (qWant - w.x) * 1.4 / sp, -1, 1);
      roll = clamp(roll * 0.3 + (pWant - -w.z) * 0.8 / sp, -1, 1);
      yaw = clamp(yaw * 0.6 + (rWant - -w.y) * 1.2 / sp, -1, 1);
      // wings level when the stick is centred
      if (Math.abs(u.roll) < 0.05) roll = clamp(roll - this.bank() * 0.02, -1, 1);
    }
    ctl.pitch = pitch; ctl.roll = roll; ctl.yaw = yaw;
    ctl.brake = u.brake;
    ctl.throttle = clamp(ctl.throttle + u.thrRate * dt + u.thrStep, 0, 1);
    ctl.trim = clamp(ctl.trim + u.trim * dt * 0.25, -0.5, 0.5);
    ctl.tilt = clamp(ctl.tilt + u.tilt * dt * 0.5, 0, 1);
    c.rcsHold = M.rcs.length > 0 && (this.tiltNow() > 0.3 || M.feat.fbw) && Math.abs(u.pitch) + Math.abs(u.roll) + Math.abs(u.yaw) < 0.05;
  }
  tiltNow() { return this.craft.tiltPos; }

  setAutopilot(on) {
    const c = this.craft;
    if (on) {
      if (!c.M.feat.autopilot) { this.emit('toast', 'Kein Autopilot an Bord.'); return; }
      if (c.out.onGround) { this.emit('toast', 'Der Autopilot lässt sich erst in der Luft einschalten.'); return; }
      this.ap = { alt: c.pos.y, hdg: this.heading(), spd: c.out.ias, nav: c.M.feat.avionik };
      this.sound?.play('ap');
      this.emit('toast', `Autopilot an: ${Math.round(this.ap.alt)} m, ${Math.round(this.ap.hdg)}°${this.ap.nav ? ', folgt dem Ziel' : ''}`);
    } else if (this.ap) { this.ap = null; this.sound?.play('apoff'); }
  }

  autopilot(dt) {
    const c = this.craft, ap = this.ap;
    if (ap.nav && this.targetPos) ap.hdg = headingTo(c.pos.x, c.pos.z, this.targetPos.x, this.targetPos.z);
    // heading -> bank -> roll
    let dh = ((ap.hdg - this.heading() + 540) % 360) - 180;
    const bankWant = clamp(dh * 1.2, -25, 25);
    const roll = clamp((bankWant - this.bank()) * 0.04 + c.w.z * 0.5, -0.6, 0.6);
    // altitude -> vertical speed -> pitch
    const vsWant = clamp((ap.alt - c.pos.y) * 0.15, -6, 6);
    const pitchWant = clamp((vsWant - c.vel.y) * 0.8 + 2, -10, 14);
    const pitch = clamp((pitchWant - this.pitchDeg()) * 0.06 - c.w.x * 0.8, -0.7, 0.7);
    // speed with avionics: auto throttle
    let throttle = null;
    if (ap.nav) throttle = clamp(c.ctl.throttle + (ap.spd - c.out.ias) * 0.02 * dt * 10, 0.05, 1);
    void dh;
    return { pitch, roll, throttle };
  }

  // ---------- attitude helpers ----------
  fwd() { return new V(0, 0, -1).applyQuaternion(this.q3()); }
  q3() { const q = this.craft.q; return this._q || (this._q = new THREE.Quaternion()), this._q.set(q.x, q.y, q.z, q.w); }
  heading() { const f = this.fwd(); return ((Math.atan2(f.x, -f.z) / DEG) + 360) % 360; }
  pitchDeg() { const f = this.fwd(); return Math.atan2(f.y, Math.hypot(f.x, f.z)) / DEG; }
  bank() {
    const q = this.q3();
    const right = new V(1, 0, 0).applyQuaternion(q), up = new V(0, 1, 0).applyQuaternion(q);
    let b = Math.asin(clamp(-right.y, -1, 1)) / DEG;
    if (up.y < 0) b = (b >= 0 ? 180 : -180) - b;
    return b;
  }

  // ---------- events from the physics ----------
  handleEvents() {
    const c = this.craft;
    for (const e of c.events.splice(0)) {
      if (e.type === 'touchdown') {
        const vs = Math.max(0, -(c.lastVs ?? 0));
        const sp = c.out.tas;
        this.sound?.play(c.out.water ? 'thump' : 'touch', clamp(vs / 4, 0.2, 1.2));
        this.puff(c.pos, c.out.water ? 'splash' : c.groundType === 'runway' ? 'smoke' : 'dust', 6 + vs * 3);
        if (this.stats.airborneOnce) {
          this.touchdown = { vs, sp, t: this.t };
          this.stats.touchdowns.push({ vs, ap: c.groundAirport, x: c.pos.x, z: c.pos.z });
          if (vs > 0.3) this.emit('touchdown', { vs });
        }
      } else if (e.type === 'detach') {
        this.lastImpactT = this.t;
        this.sound?.play('break');
        this.detach(e.ids);
        const p = c.M.byId.get(e.part);
        this.emit('toast', `${PART[p.type].name} ist abgebrochen!`, 'bad');
      } else if (e.type === 'impact' && e.speed > 6) { this.sound?.play('thump', clamp(e.speed / 15, 0.3, 1)); this.lastImpactT = this.t; }
      else if (e.type === 'propstrike') { if (!this.propT || this.t - this.propT > 1) { this.emit('toast', 'Propeller berührt den Boden!', 'bad'); this.propT = this.t; } }
      else if (e.type === 'overg') this.alerts.over = 1;
      else if (e.type === 'overspeed') this.alerts.over = 2;
    }
  }

  detach(ids) {
    // the broken branch falls off as debris
    const grp = new THREE.Group();
    const m = this.craftObj.matrixWorld.clone();
    for (const id of ids) {
      const g = this.parts.get(id);
      if (!g || !g.parent) continue;
      g.updateMatrixWorld(true);
      const wm = g.matrixWorld.clone();
      g.parent.remove(g);
      wm.decompose(g.position, g.quaternion, g.scale);
      grp.add(g);
    }
    void m;
    if (!grp.children.length) return;
    this.scene.add(grp);
    const c = this.craft;
    const vel = new V(c.vel.x, c.vel.y, c.vel.z).add(new V((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4));
    this.debris.push({ obj: grp, vel, spin: new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(3), t: 0, rest: false });
    this.puff(c.pos, 'smoke', 14);
  }

  // ---------- flight bookkeeping: challenges, mission, crash ----------
  track(dt) {
    const c = this.craft, o = c.out, st = this.stats;
    const gs = Math.hypot(c.vel.x, c.vel.z);
    this.groundSpeed = gs;
    if (!o.onGround && o.agl > 3) {
      if (!st.airborneOnce) { st.airborneOnce = true; st.takeoffFrom = c.groundAirport || null; st.fuelAtTakeoff = c.fuel; st.liftoff = { x: c.pos.x, z: c.pos.z, gs, t: this.t }; this.emit('takeoff'); }
      st.airDist += gs * dt;
      if (c.out.thrust < 1) st.glide += gs * dt; else st.glide = 0;
    } else if (o.onGround) { st.airDist = 0; st.glide = 0; }
    st.dist += gs * dt;
    st.maxAlt = Math.max(st.maxAlt, c.pos.y);
    if (!o.onGround) st.maxSpeed = Math.max(st.maxSpeed, o.tas);
    // climb over the last 90 s
    st.climbLog.push([this.t, c.pos.y]);
    while (st.climbLog.length && st.climbLog[0][0] < this.t - 90) st.climbLog.shift();
    let minY = Infinity; for (const [, y] of st.climbLog) minY = Math.min(minY, y);
    // stopped somewhere?
    const stopped = o.onGround && gs < 1.5;
    if (stopped && st.airborneOnce && !this.stopRecorded) {
      this.stopRecorded = true;
      this.stopAt = c.groundAirport;
      if (c.groundAirport) { st.landings++; this.emit('landed', { ap: c.groundAirport }); }
    }
    if (!o.onGround) this.stopRecorded = false;
    // vertical take-off: from standing on the ground up to 50 m without rolling faster than 30 km/h
    if (o.onGround) this.vt = gs < 1 ? { x: c.pos.x, z: c.pos.z, t: this.t, ok: true } : null;
    else if (this.vt && this.vt.ok) {
      if (gs > 8.4 || this.t - this.vt.t > 60 || c.vel.y < -3) this.vt.ok = false;
      else if (o.agl > 50 && Math.hypot(c.pos.x - this.vt.x, c.pos.z - this.vt.z) < 120) this.vtolOk = true;
    }
    const waterStop = stopped && o.water && c.M.wheels.some((w) => w.type === 'float') && st.airborneOnce;
    const cargoKg = c.M.cargo.reduce((a, x) => a + (x.part.alive ? x.kg : 0), 0);
    const T = this.tele = {
      tas: o.tas, alt: c.pos.y, onGround: o.onGround, climb90: c.pos.y - minY, landedAt: stopped && st.airborneOnce ? c.groundAirport : null, stoppedAt: stopped && st.airborneOnce ? c.groundAirport : null,
      onRunway: c.onRunway, cargo: cargoKg, takeoffFrom: st.takeoffFrom, fuelSinceTakeoff: st.fuelAtTakeoff - c.fuel, airT: c.stats.airT, mass: c.mass, glide: st.glide, waterStop, airDist: st.airDist, vtolOk: !!this.vtolOk,
      airportsVisited: Object.keys({ ...(this.o.visited || {}), ...(stopped && c.groundAirport && st.airborneOnce ? { [c.groundAirport]: 1 } : {}) }).length,
    };
    if (stopped && c.groundAirport && st.airborneOnce && this.o.visited) this.o.visited[c.groundAirport] = 1;
    // a challenge counts when its condition holds for a second, never right after a crash or hit
    const calm = !this.crashed && !c.destroyed && this.t - (this.lastImpactT ?? -99) > 2;
    this.chHold = this.chHold || {};
    for (const ch of CHALLENGES) {
      if (this.challenges.has(ch.id)) continue;
      if (calm && ch.check(T)) { this.chHold[ch.id] = (this.chHold[ch.id] || 0) + dt; if (this.chHold[ch.id] >= 1) { this.challenges.add(ch.id); this.emit('challenge', ch); } }
      else this.chHold[ch.id] = 0;
    }
    // discoveries
    for (const p of POIS) if (!this.discovered[p.id] && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < p.r && o.agl < 900) { this.discovered[p.id] = true; this.emit('discover', p); }
    // mission
    const lost = this.cargoParts.some((p) => !p.alive);
    const f = { craft: c, bank: this.bank(), agl: o.agl, touchdown: this.touchdown, crashed: this.crashed, groundSpeed: gs, airborneOnce: st.airborneOnce, cargoLost: lost, fuelUsed: c.stats.fuelUsed, energyUsed: c.stats.energyUsed };
    this.touchdown = null;
    if (this.o.mission) for (const ev of this.o.mission.update(dt, f)) this.emit('mission', ev);
    if (this.o.mission && this.o.mission.state !== 'active' && !this.missionReported) { this.missionReported = true; this.emit('missionEnd', this.o.mission); }
    this.targetPos = this.o.mission ? this.o.mission.target(c) : this.o.waypoint || null;
    // crash conditions
    if (!this.crashed) {
      const up = new V(0, 1, 0).applyQuaternion(this.q3());
      if (c.destroyed) this.crash(c.wreckReason);
      if (o.onGround && up.y < 0.25 && gs < 4) { this.flipT += dt; if (this.flipT > 2) this.crash('Das Flugzeug hat sich überschlagen.'); } else this.flipT = 0;
      const floats = c.M.wheels.some((w) => w.type === 'float' && w.part.alive);
      if (o.water && !floats && c.pos.y < 1.5) { this.sinkT += dt; if (this.sinkT > 3) this.crash('Notwasserung: das Flugzeug sinkt.'); } else this.sinkT = 0;
      const lostMass = c.M.parts.filter((p) => !p.alive).reduce((a, p) => a + p.T.mass, 0);
      const total = c.M.parts.reduce((a, p) => a + p.T.mass, 0);
      if (lostMass > total * 0.45) this.crash('Das Flugzeug ist auseinandergebrochen.');
    }
    // warnings
    this.alerts.stall = !o.onGround && o.stall > 0.35 && o.ias > 3 ? 1 : 0;
    const vs = c.vel.y;
    this.alerts.pull = !o.onGround && o.agl < 120 && vs < -Math.max(8, o.agl * 0.25) && this.stats.airborneOnce ? 1 : 0;
    if (this.alerts.over && this.t - (this.overT || 0) > 1.5) { this.overT = this.t; } else if (this.t - (this.overT || 0) > 1.5) this.alerts.over = 0;
    // gear sound
    if (c.ctl.gear !== this.lastGear) { this.lastGear = c.ctl.gear; if (c.M.wheels.some((w) => w.retract)) this.sound?.play('gear'); }
  }

  crash(reason) {
    if (this.crashed) return;
    this.crashed = true;
    this.crashReason = reason;
    this.sound?.play('crash');
    this.puff(this.craft.pos, 'fire', 30);
    this.emit('crash', { reason });
  }

  emit(type, data, kind) { this.o.onEvent?.(type, data, kind); }

  // ---------- visuals ----------
  updateVisuals(dt) {
    const c = this.craft;
    this.craftObj.position.set(c.pos.x, c.pos.y, c.pos.z);
    this.craftObj.quaternion.copy(this.q3());
    // the inner model follows a moving centre of gravity
    this.inner.position.set(-c.cg.x, -c.cg.y, -c.cg.z);
    const M = c.M;
    const wheelsById = new Map(M.wheels.map((w) => [w.part.id, w]));
    const stripByPart = new Map();
    for (const s of M.strips) if (s.role && !stripByPart.has(s.part.id)) stripByPart.set(s.part.id, s);
    const engByPart = new Map(M.engines.map((e) => [e.part.id, e]));
    for (const a of this.anim) {
      if (!a.part.alive) continue;
      const o = a.obj;
      switch (a.kind) {
        case 'prop': case 'fan': {
          const e = engByPart.get(a.part.id);
          if (!e) break;
          o.rotation.z -= dt * (e.rpm * (a.kind === 'fan' ? 140 : 110)) * (e.spin || 1);
          break;
        }
        case 'disc': { const e = engByPart.get(a.part.id); if (e) o.visible = e.rpm > 0.35; break; }
        case 'ctrl': case 'allmoving': {
          const s = stripByPart.get(a.part.id);
          if (!s) break;
          const ctl = c.ctl;
          let u = 0;
          if (s.role === 'pitch') u = clamp(ctl.pitch + ctl.trim, -1, 1); else if (s.role === 'roll') u = ctl.roll; else if (s.role === 'yaw') u = ctl.yaw; else if (s.role === 'flap') u = c.flapPos;
          const d = s.sign * u * s.maxDefl;
          o.rotation.x = a.kind === 'allmoving' ? -d : d;
          break;
        }
        case 'retract': {
          const w = wheelsById.get(a.part.id);
          o.rotation.x = (1 - c.gearPos) * -1.55;
          void w;
          break;
        }
        case 'shock': { const w = wheelsById.get(a.part.id); if (w) o.position.y = (o.userData._base?.y ?? o.position.y) + (w.comp || 0); break; }
        case 'steer': { const w = wheelsById.get(a.part.id); if (w) { o.rotation.y = -(w.steerNow || 0); const b = o.userData._base?.y; if (b != null) o.position.y = b + (w.comp || 0); } break; }
        case 'axle': { const w = wheelsById.get(a.part.id); if (w) { const b = o.userData._base?.y; if (b != null) o.position.y = b + (w.comp || 0); } break; }
        case 'wheel': { const w = wheelsById.get(a.part.id); if (w) o.rotation.x = -(w.rot || 0); break; }
        case 'airbrake': o.rotation.y = c.airbrakePos * 0.9; break;
        case 'nozzle': o.rotation.x = c.tiltPos * (PART[a.part.type].engine.tilt || 0) * DEG; break;
        case 'glow': { const e = engByPart.get(a.part.id); if (e) { o.material.emissiveIntensity = e.ab ? 3 : e.rpm * 0.6; o.scale.setScalar(e.ab ? 1.3 : 1); } break; }
        case 'lamp': o.material.emissiveIntensity = c.ctl.lights ? 2.5 : 0.2; break;
        default: break;
      }
    }
    // landing light
    if (this.spot) {
      const on = c.ctl.lights && M.lights.some((l) => l.part.alive);
      this.spot.intensity = on ? 900 : 0;
      if (on) {
        const l = M.lights.find((x) => x.part.alive);
        const p = new V(l.pos.x - c.cg.x, l.pos.y - c.cg.y, l.pos.z - c.cg.z).applyQuaternion(this.q3()).add(this.craftObj.position);
        const d = new V(l.dir.x, l.dir.y - 0.12, l.dir.z).applyQuaternion(this.q3());
        this.spot.position.copy(p);
        this.spot.target.position.copy(p).addScaledVector(d, 50);
      }
    }
    // smoke from damaged engines
    this.smokeT = (this.smokeT || 0) + dt;
    if (this.smokeT > 0.08) {
      this.smokeT = 0;
      for (const e of M.engines) if (e.part.alive && e.part.hp < 0.6 && e.spool > 0.05) {
        const p = new V(e.pos.x - c.cg.x, e.pos.y - c.cg.y, e.pos.z - c.cg.z).applyQuaternion(this.q3()).add(this.craftObj.position);
        this.spawnParticle(p, e.part.hp < 0.3 ? 'black' : 'grey', 1);
      }
      if (c.out.onGround && c.out.water && this.groundSpeed > 6) { const p = new V(c.pos.x, 0.3, c.pos.z); this.spawnParticle(p, 'splash', 1); }
    }
    // debris falls and comes to rest
    for (const d of this.debris) {
      if (d.rest) continue;
      d.t += dt;
      d.vel.y -= 9.81 * dt;
      d.vel.multiplyScalar(1 - 0.12 * dt);
      d.obj.position.addScaledVector(d.vel, dt);
      d.obj.rotation.x += d.spin.x * dt; d.obj.rotation.y += d.spin.y * dt; d.obj.rotation.z += d.spin.z * dt;
      const p = d.obj.children[0]?.getWorldPosition(new V());
      if (p) {
        const g = this.T.ground(p.x, p.z, {});
        if (p.y < g.h + 0.3) { d.obj.position.y += g.h + 0.3 - p.y; d.vel.y = Math.abs(d.vel.y) * 0.25; d.vel.x *= 0.5; d.vel.z *= 0.5; d.spin.multiplyScalar(0.5); if (d.vel.length() < 1) d.rest = true; }
      }
      if (d.t > 30) d.rest = true;
    }
  }

  // ---------- cameras ----------
  setCam(mode) {
    const modes = ['chase', 'orbit', 'side', 'onboard', 'cockpit'];
    if (mode === 'next') {
      const list = modes.filter((m) => m !== 'cockpit' && (m !== 'onboard' || this.craft.M.cameras.some((x) => x.part.alive)));
      mode = list[(list.indexOf(this.camMode) + 1) % list.length] || 'chase';
    }
    if (mode === 'cockpit' && this.camMode === 'cockpit') mode = 'chase';
    if (mode === 'cockpit' && !this.craft.M.cockpits.some((x) => x.part.alive)) mode = 'chase';
    this.camMode = mode;
    this.look.yaw = 0; this.look.pitch = 0;
    this.camInit = true;
    this.emit('camera', mode);
  }

  updateCamera(dt, u) {
    const c = this.craft, cam = this.camera;
    const q = this.q3();
    const pos = this.craftObj.position;
    const k = this.camInit ? 1 : 1 - Math.exp(-dt * 5);
    this.camInit = false;
    const size = this.size;
    if (u && u.lookDX != null) { this.look.yaw -= u.lookDX * 0.005; this.look.pitch = clamp(this.look.pitch - u.lookDY * 0.004, -1.3, 1.3); }
    if (this.camMode === 'chase') {
      const fwd = new V(0, 0, -1).applyQuaternion(q);
      const vel = new V(c.vel.x, c.vel.y, c.vel.z);
      const dir = vel.length() > 15 ? vel.normalize().lerp(fwd, 0.4).normalize() : fwd;
      const flat = new V(dir.x, 0, dir.z);
      if (flat.lengthSq() < 1e-4) flat.set(fwd.x, 0, fwd.z);
      flat.normalize();
      const d = (size * 2.1 + 5) * this.camDist;
      const h = size * 0.55 + 1.6 + d * 0.08;
      const yaw = this.look.yaw, pit = this.look.pitch;
      const back = flat.clone().applyAxisAngle(new V(0, 1, 0), yaw).multiplyScalar(-d * Math.cos(pit));
      const want = pos.clone().add(back).add(new V(0, h - dir.y * d * 0.6 + Math.sin(pit) * d, 0));
      const g = this.T.ground(want.x, want.z, {}).h;
      want.y = Math.max(want.y, g + 1.2);
      cam.position.lerp(want, k);
      const up = new V(0, 1, 0).lerp(new V(0, 1, 0).applyQuaternion(q), 0.25).normalize();
      cam.up.copy(up);
      cam.lookAt(pos.clone().addScaledVector(dir, size * 0.6).add(new V(0, size * 0.15, 0)));
      if (Math.abs(this.look.yaw) > 0.001 && !(u && u.dragging)) { this.look.yaw *= 1 - Math.min(1, dt * 1.5); this.look.pitch *= 1 - Math.min(1, dt * 1.5); }
    } else if (this.camMode === 'orbit') {
      const o = this.orbit;
      if (u && u.lookDX != null) { o.yaw -= u.lookDX * 0.006; o.pitch = clamp(o.pitch + u.lookDY * 0.005, -1.2, 1.45); this.look.yaw = 0; this.look.pitch = 0; }
      const d = o.dist * this.camDist;
      const want = new V(pos.x + Math.sin(o.yaw) * Math.cos(o.pitch) * d, pos.y + Math.sin(o.pitch) * d, pos.z + Math.cos(o.yaw) * Math.cos(o.pitch) * d);
      const g = this.T.ground(want.x, want.z, {}).h;
      want.y = Math.max(want.y, g + 1);
      cam.position.copy(want);
      cam.up.set(0, 1, 0);
      cam.lookAt(pos);
    } else if (this.camMode === 'side') {
      const fwd = new V(0, 0, -1).applyQuaternion(q); fwd.y = 0; fwd.normalize();
      const side = new V(-fwd.z, 0, fwd.x);
      const d = (size * 2.4 + 6) * this.camDist;
      const want = pos.clone().addScaledVector(side, d).add(new V(0, size * 0.3, 0));
      cam.position.lerp(want, this.camInit ? 1 : 1 - Math.exp(-dt * 8));
      cam.up.set(0, 1, 0);
      cam.lookAt(pos);
    } else if (this.camMode === 'cockpit' || this.camMode === 'onboard') {
      let eye, fwdL, upL;
      if (this.camMode === 'cockpit') {
        const cp = c.M.cockpits.find((x) => x.part.alive) || c.M.cockpits[0];
        eye = cp ? cp.eye : c.cg; fwdL = cp ? cp.fwd : { x: 0, y: 0, z: -1 }; upL = cp ? cp.up : { x: 0, y: 1, z: 0 };
      } else {
        const cm = c.M.cameras.find((x) => x.part.alive);
        if (!cm) { this.setCam('chase'); return; }
        eye = { x: cm.pos.x, y: cm.pos.y - 0.25, z: cm.pos.z }; fwdL = cm.dir; upL = cm.up;
      }
      const p = new V(eye.x - c.cg.x, eye.y - c.cg.y, eye.z - c.cg.z).applyQuaternion(q).add(pos);
      cam.position.copy(p);
      const f = new V(fwdL.x, fwdL.y, fwdL.z).applyQuaternion(q);
      const up = new V(upL.x, upL.y, upL.z).applyQuaternion(q);
      // look around inside the cockpit
      if (this.look.yaw || this.look.pitch) { f.applyAxisAngle(up, this.look.yaw); const r = new V().crossVectors(f, up).normalize(); f.applyAxisAngle(r, this.look.pitch); }
      cam.up.copy(up);
      cam.lookAt(p.clone().add(f));
    }
    const fov = this.camMode === 'onboard' ? (c.M.cameras[0]?.fov || 50) : this.o.settings.fov || 65;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.near = this.camMode === 'cockpit' ? 0.05 : 0.3;
    // the cockpit view hides the pilot
    for (const cp of c.M.cockpits) { const g = this.parts.get(cp.part.id); if (g) g.visible = this.camMode !== 'cockpit' || PART[cp.part.type].kind === 'seat' ? true : true; }
  }

  // ---------- particles (smoke, dust, spray, fire) ----------
  makeParticles() {
    const S = 64, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const x = cv.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    this.pTex = new THREE.CanvasTexture(cv);
    this.pPool = [];
  }
  spawnParticle(p, kind, n = 1) {
    for (let i = 0; i < n; i++) {
      let s = this.pPool.pop();
      if (!s) {
        if (this.particles.length > 260) return;
        s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.pTex, transparent: true, depthWrite: false }));
      }
      const col = { grey: '#8b8f96', black: '#2b2b2b', dust: '#b9a27e', splash: '#e8f4ff', smoke: '#d8dbe0', fire: '#ff8a2a' }[kind] || '#cccccc';
      s.material.color.set(col);
      s.material.opacity = kind === 'splash' ? 0.7 : 0.55;
      s.position.copy(p).add(new V((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2));
      s.scale.setScalar(kind === 'fire' ? 4 : 2);
      s.userData = { life: kind === 'fire' ? 2.5 : kind === 'splash' ? 1.2 : 3, t: 0, grow: kind === 'fire' ? 6 : kind === 'splash' ? 3 : 4, vy: kind === 'splash' ? 3 : 1.2, kind };
      this.scene.add(s);
      this.particles.push(s);
    }
  }
  puff(pos, kind, n) { const p = new V(pos.x, pos.y - this.size * 0.3, pos.z); this.spawnParticle(p, kind, Math.round(n)); }
  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const s = this.particles[i], u = s.userData;
      u.t += dt;
      s.position.y += u.vy * dt;
      s.scale.multiplyScalar(1 + dt * u.grow / Math.max(1, s.scale.x));
      s.material.opacity = Math.max(0, (1 - u.t / u.life) * (u.kind === 'splash' ? 0.7 : 0.55));
      if (u.kind === 'fire' && u.t > 0.6) s.material.color.lerp(new THREE.Color('#333333'), dt * 2);
      if (u.t > u.life) { this.scene.remove(s); this.particles.splice(i, 1); this.pPool.push(s); }
    }
  }

  updateSound() {
    if (!this.sound) return;
    const c = this.craft;
    const agg = (types) => { let rpm = 0, thr = 0, n = 0, ab = false; for (const e of c.M.engines) if (types.includes(e.E.type) && e.part.alive) { rpm = Math.max(rpm, e.rpm); thr = Math.max(thr, e.spool); n++; if (e.ab) ab = true; } return { rpm, thr, n, ab }; };
    const dist = this.camera.position.distanceTo(this.craftObj.position);
    this.sound.updateFlight({ prop: agg(['piston', 'turboprop']), jet: agg(['jet']), elec: agg(['electric']), tas: c.out.tas, rain: this.o.weather.rain || 0, dist, cockpit: this.camMode === 'cockpit' });
    if (this.alerts.stall) { this.stallT = (this.stallT || 0) + 1; if (this.stallT % 20 === 1) this.sound.play('stall'); } else this.stallT = 0;
    if (this.alerts.pull) { this.pullT = (this.pullT || 0) + 1; if (this.pullT % 40 === 1) this.sound.play('warn'); } else this.pullT = 0;
  }

  // ---------- HUD data ----------
  hudState(camera, w, h) {
    const c = this.craft, o = c.out;
    const hdg = this.heading();
    const fuelCap = c.fuelCap || 0, batCap = c.batCap || 0;
    const battery = batCap > 0 && !fuelCap;
    const fuelPct = battery ? (batCap ? c.charge / batCap : 0) : fuelCap ? c.fuel / fuelCap : 0;
    const vel = new V(c.vel.x, c.vel.y, c.vel.z);
    const fpa = vel.length() > 3 ? Math.atan2(vel.y, Math.hypot(vel.x, vel.z)) / DEG : NaN;
    let target = null;
    const tp = this.targetPos;
    if (tp) {
      const d = Math.hypot(tp.x - c.pos.x, tp.z - c.pos.z);
      const v = new V(tp.x, (tp.y || 0) + 30, tp.z).project(camera);
      const behind = v.z > 1;
      let sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      if (behind) { sx = w - sx; sy = h - sy; }
      const off = behind || sx < 0 || sx > w || sy < 0 || sy > h;
      target = { label: tp.label || 'Ziel', dist: fmtDist(d), screen: { x: sx, y: sy, off } };
    }
    const wv = this.windAt(c.pos.x, c.pos.y, c.pos.z, v3());
    const wdir = (Math.atan2(-wv.x, wv.z) / DEG + 360) % 360; // where the wind comes from
    const totalT = c.M.engines.reduce((a, e) => a + (e.E.thrust || 1), 0);
    void totalT;
    return {
      ias: o.ias, alt: c.pos.y, agl: o.agl, vsi: c.vel.y, pitch: this.pitchDeg(), bank: this.bank(), hdg, fpa, avionik: c.M.feat.avionik,
      bearing: tp ? headingTo(c.pos.x, c.pos.z, tp.x, tp.z) : null, throttle: c.ctl.throttle, thrustPct: c.M.engines.length ? c.M.engines.reduce((a, e) => a + e.spool, 0) / c.M.engines.length : 0,
      fuelPct, battery, flaps: c.flapPos, flapsText: ['0', '1', '2', '3'][Math.round(c.ctl.flaps * 3)] || '0', gearText: c.M.wheels.some((w) => w.retract) ? (c.gearPos > 0.98 ? 'AUS' : c.gearPos < 0.02 ? 'EIN' : '…') : 'FEST', gearCol: c.gearPos > 0.98 ? '#3fd18b' : c.gearPos < 0.02 ? '#a3b4cd' : '#ffd23a',
      trim: c.ctl.trim, brake: c.ctl.brake > 0.5, airbrake: c.airbrakePos > 0.1, ap: this.ap ? (this.ap.nav ? 'NAV' : 'HDG ALT') : null, tilt: c.M.engines.some((e) => e.E.tilt) ? c.tiltPos * 95 : null,
      g: o.gload, glim: c.glim, windSpeed: Math.hypot(wv.x, wv.z), windDir: wdir, vne: c.vne < 900 ? c.vne : null, vsWarn: this.alerts.stall || this.alerts.over === 2,
      x: c.pos.x, z: c.pos.z, targetPos: tp, target, camView: this.camMode === 'onboard', vs: o.onGround ? 0 : 0,
    };
  }

  // O: drop a crate on a parachute for the current quest stage
  drop() {
    const m = this.o.mission;
    if (!m) return { ok: false, text: 'Kein Auftrag mit Abwurf.' };
    const r = m.drop(this.craft, this.craft.out.agl);
    if (r.path) this.spawnCrate(r.path, r.ok);
    for (const e of r.events || []) this.emit('mission', e);
    return r;
  }
  spawnCrate(path, ok) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), new THREE.MeshStandardMaterial({ color: '#b5823c', roughness: 0.8 }));
    box.castShadow = true;
    g.add(box);
    const chute = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: ok ? '#ff8a1f' : '#e43d30', side: THREE.DoubleSide, roughness: 0.7 }));
    chute.position.y = 4.2; chute.scale.y = 0.6; chute.visible = false;
    g.add(chute);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 3.9, 3), new THREE.MeshBasicMaterial({ color: '#dddddd' })); l.position.set(sx * 1.1, 2.2, sz * 1.1); l.rotation.set(sz * 0.3, 0, -sx * 0.3); l.visible = false; l.userData.line = true; g.add(l); }
    g.position.set(path[0], path[1], path[2]);
    this.scene.add(g);
    (this.crates || (this.crates = [])).push({ g, chute, path, t: 0 });
    this.sound?.play('click');
  }
  updateCrates(dt) {
    for (const c of this.crates || []) {
      c.t += dt;
      const i = Math.min(Math.floor(c.t / 0.05), c.path.length / 3 - 1);
      c.g.position.set(c.path[i * 3], c.path[i * 3 + 1], c.path[i * 3 + 2]);
      const open = c.t > 1.5;
      c.chute.visible = open;
      for (const ch of c.g.children) if (ch.userData.line) ch.visible = open;
      if (i >= c.path.length / 3 - 1) { c.chute.scale.y = Math.max(0.05, c.chute.scale.y - dt * 0.6); c.chute.position.y = Math.max(0.5, c.chute.position.y - dt * 2); }
    }
  }

  photo() {
    const c = this.craft;
    const cams = c.M.cameras.filter((x) => x.part.alive).map((cm) => {
      const q = this.q3();
      const p = new V(cm.pos.x - c.cg.x, cm.pos.y - c.cg.y, cm.pos.z - c.cg.z).applyQuaternion(q).add(this.craftObj.position);
      const d = new V(cm.dir.x, cm.dir.y, cm.dir.z).applyQuaternion(q);
      return { pos: p, dir: d, fov: cm.fov };
    });
    if (!cams.length) return { ok: false, text: 'Keine Bordkamera an Bord.' };
    this.sound?.play('photo');
    this.flash = 1;
    if (!this.o.mission) return { ok: true, text: 'Foto gespeichert.' };
    const r = this.o.mission.photo(cams, this.o.hour ? this.o.hour() : 12);
    for (const e of r.events || []) this.emit('mission', e);
    return r;
  }

  // damage per part for the hangar after the flight
  damageReport() {
    const out = {};
    for (const p of this.craft.M.parts) if (!p.alive) out[p.id] = 0; else if (p.hp < 0.999) out[p.id] = Math.round(p.hp * 1000) / 1000;
    return out;
  }

  dispose() {
    this.sound?.stopFlight();
    if (this.craftObj) { this.scene.remove(this.craftObj); disposeGroup(this.craftObj); }
    for (const d of this.debris) this.scene.remove(d.obj);
    for (const s of this.particles) { this.scene.remove(s); s.material.dispose(); }
    for (const c of this.crates || []) this.scene.remove(c.g);
    for (const s of this.pPool) s.material.dispose();
    this.pTex?.dispose();
    if (this.spot) { this.scene.remove(this.spot, this.spot.target); this.spot.dispose?.(); }
  }
}

export function startFor(apId, mode) {
  const ap = AIRPORT[apId];
  if (mode === 'apron' && ap.surface === 'asphalt') return { ...apronSpot(ap), airport: apId };
  return { ...runwayStart(ap), airport: apId };
}
export { AIRPORTS, rwLocal, density, MAT };
