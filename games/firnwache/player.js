// First-person movement: a box of 0.64 x 1.8 m (1.2 m crouched) sliding along the level's
// boxes, stepping up stairs and small ledges, with coyote time and a jump buffer. Crouch
// while sprinting to slide; jump or keep running at a ledge to climb onto it.
const R = 0.32, H_STAND = 1.8, H_CROUCH = 1.2, STEP = 0.5, EPS = 1e-4;
export const EYE_STAND = 1.66, EYE_CROUCH = 1.08;
const G = 18, JUMP = 5.7;

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.reset(world.playerStart);
  }

  reset(s) {
    this.pos.x = s.x; this.pos.y = s.y; this.pos.z = s.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = s.yaw; this.pitch = 0;
    this.h = H_STAND; this.crouch = 0; this.eye = EYE_STAND;
    this.grounded = true; this.coyote = 0; this.jumpBuf = 0;
    this.maxHp = s.maxHp || 100;
    this.hp = this.maxHp; this.alive = true;
    this.slideT = 0; this.slideCd = 0; this.sliding = false; this.crouchWas = false;
    this.mantleT = 0; this.mantle = null;
    this.bob = 0; this.bobAmp = 0; this.dip = 0; this.stride = 0;
    this.surface = 'snow';
    this.events = [];
  }

  hits(x, y, z, h) {
    return this.world.overlap(x - R, y + EPS, z - R, x + R, y + h, z + R);
  }

  // A ledge in front within reach: { top } or null. dir: horizontal facing.
  ledge(dir, reach) {
    const p = this.pos, qx = p.x + dir.x * (R + 0.32), qz = p.z + dir.z * (R + 0.32);
    let top = -Infinity;
    for (const c of this.world.colliders) {
      if (c.off || c.min[1] > p.y + reach + 0.2 || c.max[1] <= p.y + 0.05) continue;
      if (qx + 0.12 <= c.min[0] || qx - 0.12 >= c.max[0] || qz + 0.12 <= c.min[2] || qz - 0.12 >= c.max[2]) continue;
      if (c.max[1] > p.y + reach + 0.01) return null; // a wall too high: nothing to climb here
      if (c.max[1] > top) top = c.max[1];
    }
    if (top <= p.y + STEP) return null;
    const tx = p.x + dir.x * (R + 0.5), tz = p.z + dir.z * (R + 0.5);
    if (this.hits(tx, top + EPS, tz, H_CROUCH)) return null; // no room on top
    if (this.world.overlap(p.x - R, p.y + this.h, p.z - R, p.x + R, top + H_CROUCH, p.z + R)) return null; // head blocked
    return { top, x: tx, z: tz };
  }

  push(x, y, z) {
    this.vel.x += x; this.vel.y += y; this.vel.z += z;
    if (y > 0) this.grounded = false;
    this.mantle = null;
    this.slideT = 0;
  }

  // dt <= 1/60; wish: {x, z} world direction (length <= 1); flags: sprint, jump, crouch, fwd,
  // face {x, z} (looking direction), speedMul, slideMul
  update(dt, wish, f) {
    const p = this.pos, v = this.vel;
    const speedMul = f.speedMul || 1, slideMul = f.slideMul || 1;

    // climbing onto a ledge: up first, then forward
    if (this.mantle) {
      const m = this.mantle;
      m.t += dt / m.dur;
      const k = Math.min(1, m.t), up = Math.min(1, k / 0.6), fw = Math.max(0, (k - 0.45) / 0.55);
      const e = (x) => 1 - (1 - x) * (1 - x);
      p.y = m.y0 + (m.top - m.y0) * e(up);
      p.x = m.x0 + (m.x1 - m.x0) * e(fw);
      p.z = m.z0 + (m.z1 - m.z0) * e(fw);
      v.x = v.y = v.z = 0;
      this.dip = 0.08 * Math.sin(k * Math.PI);
      if (k >= 1) {
        this.mantle = null;
        this.grounded = true;
        if (this.hits(p.x, p.y, p.z, H_STAND)) this.h = H_CROUCH;
      }
      this.bobAmp += (0 - this.bobAmp) * Math.min(1, dt * 6);
      this.eye += ((this.h < H_STAND ? EYE_CROUCH : EYE_STAND) - this.eye) * Math.min(1, dt * 12);
      return;
    }

    const crouchEdge = !!f.crouch && !this.crouchWas;
    this.crouchWas = !!f.crouch;
    this.slideCd = Math.max(0, this.slideCd - dt);
    const hs0 = Math.hypot(v.x, v.z);
    // slide: crouch while sprinting
    if (crouchEdge && this.grounded && this.slideT <= 0 && this.slideCd <= 0 && (this.sprinting || hs0 > 6.2)) {
      const l = hs0 || 1;
      const sp = Math.max(hs0, 10.2) * (0.92 + slideMul * 0.08);
      v.x = (v.x / l) * sp; v.z = (v.z / l) * sp;
      this.slideT = 0.85 * slideMul;
      this.slideCd = 0.5;
      this.events.push({ type: 'slide' });
    }
    if (this.slideT > 0) {
      this.slideT -= dt;
      if (!f.crouch || hs0 < 3.2) this.slideT = 0;
    }
    this.sliding = this.slideT > 0;

    // crouch: shrink at once, stand up only with headroom
    const wantCrouch = !!f.crouch || this.sliding;
    if (wantCrouch) this.h = H_CROUCH;
    else if (this.h < H_STAND && !this.hits(p.x, p.y, p.z, H_STAND)) this.h = H_STAND;
    const crouched = this.h < H_STAND;
    this.crouch += ((crouched ? 1 : 0) - this.crouch) * Math.min(1, dt * 14);

    const sprint = f.sprint && !crouched && !f.ads && f.fwd > 0.3;
    this.sprinting = sprint && (Math.abs(v.x) + Math.abs(v.z) > 1);
    if (this.sliding) {
      // sliding: momentum with a little steering, slowing down over the slide
      const drag = Math.exp(-(this.grounded ? 1.5 : 0.4) * dt);
      v.x = v.x * drag + wish.x * 3 * dt;
      v.z = v.z * drag + wish.z * 3 * dt;
    } else {
      const speed = (crouched ? 2.7 : sprint ? 7.7 : f.ads ? 3.7 : 5.4) * speedMul;
      const k = this.grounded ? 1 - Math.exp(-13 * dt) : 1 - Math.exp(-2.6 * dt);
      v.x += (wish.x * speed - v.x) * k;
      v.z += (wish.z * speed - v.z) * k;
    }

    // jump: buffered for 0.12 s, allowed 0.1 s after walking off an edge
    if (f.jumpPressed) this.jumpBuf = 0.12;
    else this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.coyote = this.grounded ? 0.1 : Math.max(0, this.coyote - dt);
    // climb: a jump in front of a ledge up to 1.3 m, or running into one up to 1.85 m in the air
    if (f.face && f.fwd > 0.2 && (this.jumpBuf > 0 || (!this.grounded && f.fwd > 0.3 && v.y < 4))) {
      const L = this.ledge(f.face, this.grounded ? 1.3 : 1.85);
      if (L && f.fwd > 0.2) {
        this.mantle = { t: 0, dur: (0.2 + (L.top - p.y) * 0.11) / (0.7 + slideMul * 0.3), y0: p.y, top: L.top + EPS, x0: p.x, z0: p.z, x1: L.x, z1: L.z };
        this.jumpBuf = 0;
        this.slideT = 0;
        this.events.push({ type: 'mantle' });
        return;
      }
    }
    if (this.jumpBuf > 0 && this.coyote > 0 && (!crouched || this.sliding)) {
      if (this.sliding) { this.slideT = 0; if (!this.hits(p.x, p.y, p.z, H_STAND)) this.h = H_STAND; }
      v.y = JUMP;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuf = 0;
      this.events.push({ type: 'jump' });
    }
    v.y -= G * dt;

    const wasGrounded = this.grounded;
    this.moveH(0, v.x * dt);
    this.moveH(2, v.z * dt);
    this.moveV(v.y * dt);

    // stick to the ground when walking down stairs
    if (wasGrounded && !this.grounded && v.y <= 0) {
      const top = this.groundBelow(STEP + 0.05);
      if (top !== null) { p.y = top; v.y = 0; this.grounded = true; }
    }

    // head bob and footsteps
    const hs = Math.hypot(v.x, v.z);
    if (this.grounded && hs > 0.6 && !this.sliding) {
      this.bob += hs * dt * (sprint ? 1.25 : 1.6);
      this.bobAmp += (Math.min(1, hs / 5.4) - this.bobAmp) * Math.min(1, dt * 8);
      this.stride += hs * dt;
      const len = sprint ? 2.5 : crouched ? 1.5 : 1.95;
      if (this.stride > len) { this.stride = 0; this.events.push({ type: 'step', surface: this.surface, sprint, quiet: crouched }); }
    } else this.bobAmp += (0 - this.bobAmp) * Math.min(1, dt * 6);
    this.dip += (0 - this.dip) * Math.min(1, dt * 7);
    if (this.sliding) this.bobAmp *= 0.8;
    const eyeT = crouched ? EYE_CROUCH : EYE_STAND;
    this.eye += (eyeT - this.eye) * Math.min(1, dt * 12);
  }

  moveH(a, d) {
    if (d === 0) return;
    const p = this.pos, v = this.vel;
    const key = a === 0 ? 'x' : 'z';
    p[key] += d;
    for (let n = 0; n < 4; n++) {
      const c = this.hits(p.x, p.y, p.z, this.h);
      if (!c) return;
      // a low box: step on it (stairs, kerbs) if there is room above
      const rise = c.max[1] - p.y;
      if (this.grounded && rise > 0 && rise <= STEP && !this.hits(p.x, c.max[1] + EPS, p.z, this.h)) {
        p.y = c.max[1] + EPS;
        this.dip = Math.min(0.12, this.dip + rise * 0.18);
        continue;
      }
      if (d > 0) p[key] = c.min[a] - R - EPS; else p[key] = c.max[a] + R + EPS;
      v[key] = 0;
    }
  }

  moveV(d) {
    const p = this.pos, v = this.vel;
    const y0 = p.y;
    p.y += d;
    this.grounded = false;
    const list = this.world.overlapAll(p.x - R, p.y + EPS, p.z - R, p.x + R, p.y + this.h, p.z + R, this._tmp || (this._tmp = []));
    if (list.length) {
      if (d <= 0) {
        // land on the highest box we were above before this step
        let top = -Infinity, mat = null;
        for (const c of list) if (c.max[1] <= y0 + 0.02 && c.max[1] > top) { top = c.max[1]; mat = c.mat; }
        if (mat !== null) {
          const impact = -v.y;
          p.y = top + EPS;
          v.y = 0;
          this.grounded = true;
          this.surface = mat;
          if (impact > 4) { this.dip = Math.min(0.35, impact * 0.028); this.events.push({ type: 'land', s: impact, surface: mat }); }
          return;
        }
      } else {
        let bot = Infinity;
        for (const c of list) if (c.min[1] >= y0 + this.h - 0.02 && c.min[1] < bot) bot = c.min[1];
        if (bot < Infinity) { p.y = bot - this.h - EPS; v.y = Math.min(0, v.y); return; }
      }
    }
    if (d <= 0) {
      const top = this.groundBelow(0.02);
      if (top !== null) { p.y = top; v.y = Math.max(0, v.y); this.grounded = true; }
    }
  }

  // height of the ground within `depth` below the feet, or null
  groundBelow(depth) {
    const p = this.pos;
    let top = -Infinity, mat = null;
    for (const o of this.world.colliders) {
      if (o.off) continue;
      if (p.x + R > o.min[0] && p.x - R < o.max[0] && p.z + R > o.min[2] && p.z - R < o.max[2]) {
        const t = o.max[1];
        if (t <= p.y + 0.01 && t >= p.y - depth && t > top) { top = t; mat = o.mat; }
      }
    }
    if (mat === null) return null;
    this.surface = mat;
    return top + EPS;
  }

  damage(n) {
    if (!this.alive) return;
    this.hp = Math.max(0, this.hp - n);
    if (this.hp <= 0) this.alive = false;
  }
}
