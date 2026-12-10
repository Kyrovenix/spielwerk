// Murmeli, the marmot: the model, its animation and the movement. Heading convention of the
// whole game: yaw 0 looks along -z, forward = (sin yaw, 0, -cos yaw).
import * as THREE from 'three';
import { sphereHit } from './physics.js';

export const HERO = {
  run: 7.6, accel: 60, airAccel: 30, brake: 45, iceAccel: 9, iceBrake: 2.5,
  g: 32, fallMul: 1.38, maxFall: 30,
  jumpV: 11.4, jump2V: 10.4, cutV: 4.5,
  dashV: 15.5, dashT: 0.17, dashCool: 0.45,
  coyote: 0.12, buffer: 0.14,
  r1: 0.42, h1: 0.42, // feet sphere: radius, centre height
  r2: 0.34, h2: 0.95, // head sphere
  walkable: 0.64,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ---------- model ----------
function buildModel(Q) {
  const M = (color, o = {}) => (Q.low
    ? new THREE.MeshLambertMaterial({ color })
    : new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.85, metalness: 0, ...(o.e ? { emissive: o.e } : {}) }));
  const fur = M('#9b6a3e'), dark = M('#6b4528'), light = M('#e6c69c'), scarf = M('#d42a1f', { r: 0.7 });
  const black = new THREE.MeshBasicMaterial({ color: '#17110d' }), white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const tooth = M('#fbf6ea', { r: 0.4 }), nose = M('#3a2a22', { r: 0.5 });
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = shadow && Q.shadows;
    parent.add(m);
    return m;
  };
  const S = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
  // body pivot sits at the hip so squash and flips look right
  body.position.y = 0.5;
  add(body, S(0.5).scale(0.84, 0.98, 0.8), fur, 0, 0.02, 0);
  add(body, S(0.5, 16, 12).scale(0.6, 0.78, 0.5), light, 0, -0.03, -0.17, 0, 0, 0, false);
  add(body, new THREE.TorusGeometry(0.25, 0.065, 8, 22).rotateX(Math.PI / 2), scarf, 0, 0.36, -0.03);
  add(body, new THREE.BoxGeometry(0.12, 0.22, 0.04), scarf, 0.08, 0.22, 0.26, 0.2, 0, 0.15, false);
  const head = new THREE.Group();
  head.position.set(0, 0.5, -0.06);
  body.add(head);
  add(head, S(0.3).scale(1, 0.9, 0.95), fur, 0, 0, 0);
  add(head, S(0.15, 14, 10).scale(1.35, 0.8, 1), light, 0, -0.08, -0.21, 0, 0, 0, false);
  add(head, S(0.052, 10, 8), nose, 0, -0.02, -0.355, 0, 0, 0, false);
  add(head, new THREE.BoxGeometry(0.075, 0.07, 0.025), tooth, 0, -0.165, -0.32, 0, 0, 0, false);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = add(head, S(0.056, 12, 8), black, 0.12 * s, 0.07, -0.235, 0, 0, 0, false);
    add(e, S(0.018, 6, 4), white, -0.015 * s + 0.01, 0.022, -0.042, 0, 0, 0, false);
    eyes.push(e);
    add(head, S(0.075, 10, 8).scale(1, 1, 0.6), dark, 0.2 * s, 0.21, -0.01);
  }
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group();
    a.position.set(0.33 * s, 0.2, -0.12);
    body.add(a);
    add(a, new THREE.CapsuleGeometry(0.075, 0.16, 4, 10), fur, 0, -0.12, 0, 0, 0, 0, false);
    add(a, S(0.085, 10, 8), dark, 0, -0.26, 0, 0, 0, 0, false);
    a.rotation.z = 0.35 * s;
    arms.push(a);
    const l = new THREE.Group();
    l.position.set(0.21 * s, 0.24, 0.02);
    g.add(l);
    add(l, new THREE.CapsuleGeometry(0.1, 0.06, 4, 10), fur, 0, -0.1, 0);
    add(l, S(0.12, 12, 8).scale(1, 0.62, 1.45), dark, 0, -0.19, -0.06);
    legs.push(l);
  }
  const tail = new THREE.Group();
  tail.position.set(0, -0.22, 0.34);
  body.add(tail);
  add(tail, new THREE.CapsuleGeometry(0.095, 0.26, 4, 10), dark, 0, 0.12, 0.08, -0.7);
  return { g, body, head, eyes, arms, legs, tail, mats: [fur, dark, light, scarf, black, white, tooth, nose] };
}

// ---------- hero ----------
export class Hero {
  constructor(Q) {
    this.model = buildModel(Q);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.events = [];
    this._h = {};
    this._p = new THREE.Vector3();
    this.reset(new THREE.Vector3(), 0);
  }

  reset(p, yaw) {
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.grounded = true; this.ground = null; this.gny = 1;
    this.coyote = 0; this.buf = 0;
    this.canDouble = true; this.cut = false; this.jumping = false;
    this.dashT = 0; this.dashCd = 0; this.canDash = true; this.dashX = 0; this.dashZ = 0;
    this.inv = 0; this.flip = 0; this.squash = 0; this.phase = 0; this.blink = 2;
    this.airT = 0; this.stepT = 0;
  }

  // One fixed step. move: world {x, z} (length ≤ 1).
  step(h, space, move, jumpPressed, jumpHeld, dashPressed) {
    const H = HERO, v = this.vel, ev = this.events;
    const wasGrounded = this.grounded;
    this.coyote = this.grounded ? H.coyote : this.coyote - h;
    this.buf = jumpPressed ? H.buffer : this.buf - h;
    this.dashCd -= h;
    this.inv = Math.max(0, this.inv - h);
    const surf = this.grounded && this.ground ? this.ground.surf : null;
    const ice = surf === 'ice';
    const ml = Math.hypot(move.x, move.z);

    // dash: a short burst straight ahead, gravity paused
    if (dashPressed && this.dashCd <= 0 && (this.grounded || this.canDash)) {
      let dx = move.x, dz = move.z;
      if (ml < 0.2) { dx = Math.sin(this.yaw); dz = -Math.cos(this.yaw); }
      const l = Math.hypot(dx, dz) || 1;
      this.dashX = dx / l; this.dashZ = dz / l;
      this.dashT = H.dashT;
      this.dashCd = H.dashCool;
      if (!this.grounded) this.canDash = false;
      this.yaw = Math.atan2(this.dashX, -this.dashZ);
      ev.push({ type: 'dash' });
    }

    if (this.dashT > 0) {
      this.dashT -= h;
      v.x = this.dashX * H.dashV; v.z = this.dashZ * H.dashV;
      v.y = Math.max(v.y, 0) * 0.5;
      if (this.dashT <= 0) { v.x *= 0.55; v.z *= 0.55; }
    } else {
      // run: accelerate toward the wished velocity
      const tx = move.x * H.run, tz = move.z * H.run;
      let a = this.grounded ? (ice ? H.iceAccel : H.accel) : H.airAccel;
      if (this.grounded && ml < 0.05) a = ice ? H.iceBrake : H.brake;
      const dx = tx - v.x, dz = tz - v.z, dl = Math.hypot(dx, dz), mx = a * h;
      if (dl <= mx) { v.x = tx; v.z = tz; } else { v.x += (dx / dl) * mx; v.z += (dz / dl) * mx; }
    }

    // jumps
    let jumped = false;
    if (this.buf > 0 && this.coyote > 0) {
      v.y = H.jumpV + (this.ground?.obj?.vy > 0 ? this.ground.obj.vy : 0);
      this.grounded = false; this.coyote = 0; this.buf = 0;
      this.canDouble = true; this.cut = false; this.jumping = true; jumped = true;
      this.squash = -0.25;
      ev.push({ type: 'jump' });
    } else if (jumpPressed && !this.grounded && this.coyote <= 0 && this.canDouble && this.dashT <= 0) {
      v.y = H.jump2V;
      this.canDouble = false; this.buf = 0; this.cut = false; this.jumping = true; jumped = true;
      this.flip = 1;
      ev.push({ type: 'jump2' });
    }
    // let go early: lower jump
    if (this.jumping && !jumpHeld && !this.cut && v.y > H.cutV) { v.y = H.cutV; this.cut = true; }
    if (v.y <= 0) this.jumping = false;

    if (this.dashT <= 0) {
      v.y -= H.g * (v.y < 0 ? H.fallMul : 1) * h;
      if (v.y < -H.maxFall) v.y = -H.maxFall;
    }

    const p = this.pos;
    p.x += v.x * h; p.y += v.y * h; p.z += v.z * h;
    const fallV = v.y;
    this.collide(space);
    // stick to the ground when walking off a small step or down a slope
    if (wasGrounded && !this.grounded && !jumped && v.y <= 0 && this.dashT <= 0) {
      const y0 = p.y;
      p.y -= 0.32;
      this.collide(space);
      if (!this.grounded) p.y = y0;
    }

    if (this.grounded) {
      this.canDash = true;
      this.canDouble = true;
      if (!wasGrounded) {
        ev.push({ type: 'land', v: -fallV, surf: this.ground?.surf });
        this.squash = Math.min(0.35, -fallV / 40);
        this.airT = 0;
      }
      // bounce pads throw you up
      const o = this.ground?.obj;
      if (o && o.kind === 'pad') {
        v.y = o.power;
        this.grounded = false;
        this.jumping = false;
        this.canDouble = true;
        this.squash = -0.3;
        o.hit?.();
        ev.push({ type: 'bounce' });
      }
    } else this.airT += h;

    // facing follows the motion
    const hs = Math.hypot(v.x, v.z);
    if (hs > 0.6 && this.dashT <= 0) {
      const ty = Math.atan2(v.x, -v.z);
      this.yaw += wrap(ty - this.yaw) * Math.min(1, h * 16);
    }
    // footsteps
    if (this.grounded && hs > 1.2) {
      this.stepT -= h * hs;
      if (this.stepT <= 0) { this.stepT = 1.6; ev.push({ type: 'step', surf }); }
    }
  }

  collide(space) {
    const H = HERO, p = this.pos, v = this.vel, hit = this._h, c = this._p;
    this.grounded = false;
    this.ground = null;
    for (let it = 0; it < 3; it++) {
      let any = false;
      for (const col of space.list) {
        if (!col.on || !col.solid) continue;
        // feet
        c.set(p.x, p.y + H.h1, p.z);
        if (sphereHit(col, c, H.r1, hit)) {
          any = true;
          if (hit.ny > H.walkable) {
            p.y += Math.min(hit.depth / hit.ny, hit.depth * 2.5);
            if (v.y < 0) v.y = 0;
            this.grounded = true;
            this.ground = col;
            this.gny = hit.ny;
          } else this.push(hit, v);
        }
        // head
        c.set(p.x, p.y + H.h2, p.z);
        if (sphereHit(col, c, H.r2, hit)) {
          any = true;
          if (hit.ny > H.walkable) { hit.ny = 0; const l = Math.hypot(hit.nx, hit.nz); if (l > 1e-4) { hit.nx /= l; hit.nz /= l; this.push(hit, v); } }
          else this.push(hit, v);
        }
      }
      if (!any) break;
    }
  }

  push(hit, v) {
    const p = this.pos;
    p.x += hit.nx * hit.depth; p.y += hit.ny * hit.depth; p.z += hit.nz * hit.depth;
    const vn = v.x * hit.nx + v.y * hit.ny + v.z * hit.nz;
    if (vn < 0) { v.x -= hit.nx * vn; v.y -= hit.ny * vn; v.z -= hit.nz * vn; }
  }

  // knocked back by a hazard
  knock(fromX, fromZ, power = 7) {
    const dx = this.pos.x - fromX, dz = this.pos.z - fromZ, l = Math.hypot(dx, dz) || 1;
    this.vel.set((dx / l) * power, 8.5, (dz / l) * power);
    this.grounded = false;
    this.dashT = 0;
    this.jumping = false;
    this.inv = 1.3;
  }

  // ---------- animation ----------
  animate(dt, time) {
    const m = this.model, v = this.vel, hs = Math.hypot(v.x, v.z);
    m.g.position.copy(this.pos);
    m.g.rotation.y = -this.yaw;
    m.g.visible = this.inv <= 0 || Math.floor(this.inv * 14) % 2 === 0;
    this.squash += (0 - this.squash) * Math.min(1, dt * 10);
    let sy = 1 - this.squash, bodyRx = 0, bob = 0;
    if (this.grounded) {
      const k = Math.min(1, hs / HERO.run);
      this.phase += dt * (4 + hs * 1.45);
      const s = Math.sin(this.phase);
      m.legs[0].rotation.x = s * 0.9 * k;
      m.legs[1].rotation.x = -s * 0.9 * k;
      m.arms[0].rotation.x = -s * 0.8 * k;
      m.arms[1].rotation.x = s * 0.8 * k;
      bob = Math.abs(Math.cos(this.phase)) * 0.07 * k;
      bodyRx = -0.12 * k;
      if (hs < 0.3) sy += Math.sin(time * 2.2) * 0.018; // breathing
      m.tail.rotation.x = Math.sin(this.phase * 0.5) * 0.25 * k;
    } else {
      // legs tucked, arms up
      const up = v.y > 0 ? 1 : 0.4;
      m.legs[0].rotation.x += (-0.6 - m.legs[0].rotation.x) * Math.min(1, dt * 12);
      m.legs[1].rotation.x += (0.3 - m.legs[1].rotation.x) * Math.min(1, dt * 12);
      for (const a of m.arms) a.rotation.x += (-2.2 * up - a.rotation.x) * Math.min(1, dt * 10);
      sy += clamp(v.y / 60, -0.08, 0.12);
      m.tail.rotation.x += (0.6 - m.tail.rotation.x) * Math.min(1, dt * 6);
    }
    if (this.dashT > 0) bodyRx = -0.7;
    // double jump: a front flip
    if (this.flip > 0) { this.flip = Math.max(0, this.flip - dt * 2.6); bodyRx -= (1 - this.flip) * Math.PI * 2; if (this.flip === 0) bodyRx = 0; }
    m.body.rotation.x += (bodyRx - m.body.rotation.x) * (this.flip > 0 ? 1 : Math.min(1, dt * 12));
    const sx = 1 / Math.sqrt(Math.max(0.5, sy));
    m.body.scale.set(sx, sy, sx);
    m.body.position.y = 0.5 + bob;
    // blink now and then
    this.blink -= dt;
    const shut = this.blink < 0.12;
    if (this.blink < 0) this.blink = 2 + Math.random() * 3;
    for (const e of m.eyes) e.scale.y = shut ? 0.15 : 1;
  }

  dispose() {
    this.model.g.traverse((o) => { o.geometry?.dispose(); });
    for (const m of this.model.mats) m.dispose();
  }
}
