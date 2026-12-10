// The supply drop after each wave: a capsule falls out of the sky on retro rockets, lands
// at an open spot and puts three upgrades out on rings. Near the capsule the HUD shows all
// three with what they do; standing in a ring selects one, and a press of the use button
// (E, □ / X or the touch button) takes it. The others switch off.
import * as THREE from 'three';
import { CAT } from './perks.js';

const NEAR = 10; // metres from the capsule where the choice is shown
const RING_R = 2.8;

function holoTex(p) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  const col = CAT[p.cat].color;
  g.clearRect(0, 0, 256, 320);
  // disc with the icon
  g.fillStyle = 'rgba(8,14,22,0.72)';
  g.beginPath(); g.arc(128, 112, 92, 0, Math.PI * 2); g.fill();
  g.lineWidth = 7; g.strokeStyle = col;
  g.beginPath(); g.arc(128, 112, 92, 0, Math.PI * 2); g.stroke();
  g.save();
  g.translate(128 - 60, 112 - 60);
  g.scale(5, 5);
  g.lineWidth = 1.9; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#ffffff';
  g.stroke(new Path2D(p.icon));
  g.restore();
  // name plate
  g.font = '800 34px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(p.name.toUpperCase()).width + 30);
  g.fillStyle = 'rgba(8,14,22,0.8)';
  g.fillRect(128 - w / 2, 236, w, 50);
  g.fillStyle = col; g.fillRect(128 - w / 2, 282, w, 4);
  g.fillStyle = '#ffffff';
  g.fillText(p.name.toUpperCase(), 128, 262, 240);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function columnTex() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 128;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0.7)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

export class Supply {
  constructor(scene, Q, world, fx, sfx, hooks = {}) {
    Object.assign(this, { scene, Q, world, fx, sfx, hooks });
    this.hdr = Q.bloom ? 1.8 : 1;
    const std = (c, r = 0.5, m = 0.3) => (Q.low ? new THREE.MeshLambertMaterial({ color: c }) : new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }));
    this.mats = { white: std('#d8dcdf', 0.5, 0.2), orange: std('#ff6b2c', 0.5, 0.15), dark: std('#2a2e35', 0.6, 0.5) };
    // the capsule, built once and reused
    const cap = (this.capsule = new THREE.Group());
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 1.7, 20).translate(0, 0.95, 0), this.mats.white);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.7, 20).translate(0, 2.15, 0), this.mats.orange);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.705, 0.705, 0.22, 20).translate(0, 0.45, 0), this.mats.orange);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.12, 20).translate(0, 0.06, 0), this.mats.dark);
    cap.add(body, nose, band, foot);
    this.panels = [];
    for (let i = 0; i < 3; i++) {
      // hatches that swing open when it has landed
      const hinge = new THREE.Group();
      const a = (i / 3) * Math.PI * 2;
      hinge.position.set(Math.sin(a) * 0.66, 0.2, Math.cos(a) * 0.66);
      hinge.rotation.y = a;
      const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.05).translate(0, 0.6, 0.02), this.mats.dark);
      hinge.add(pnl);
      cap.add(hinge);
      this.panels.push(hinge);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.4).translate(0, 0.3, 0.75), this.mats.orange);
      fin.rotation.y = a + Math.PI / 3;
      cap.add(fin);
    }
    cap.traverse((o) => { if (o.isMesh) { o.castShadow = Q.shadows; o.receiveShadow = Q.shadows; } });
    // retro rocket flame under it
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 14, 1, true).rotateX(Math.PI).translate(0, -1.0, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb04a').multiplyScalar(this.hdr * 1.4), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    cap.add(this.flame);
    cap.visible = false;
    scene.add(cap);
    // marker on the ground where it will land
    const colTex = columnTex();
    this.colTex = colTex;
    this.marker = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd23a').multiplyScalar(this.hdr), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.marker.visible = false;
    scene.add(this.marker);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 60, 12, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ map: colTex, color: new THREE.Color('#ffd23a').multiplyScalar(this.hdr), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beam.material.map.wrapT = THREE.ClampToEdgeWrapping;
    this.beam.visible = false;
    scene.add(this.beam);
    // three rings with a light column, a progress arc and a hologram
    this.rings = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.94, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      base.position.y = 0.03;
      const prog = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.14, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
      prog.position.y = 0.035;
      prog.geometry.setDrawRange(0, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 2.6, 28, 1, true).translate(0, 1.3, 0), new THREE.MeshBasicMaterial({ map: colTex, color: '#ffffff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const holo = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false }));
      holo.scale.set(1.3, 1.625, 1);
      holo.position.y = 1.75;
      g.add(base, prog, col, holo);
      g.visible = false;
      scene.add(g);
      this.rings.push({ g, base, prog, col, holo, offer: null, p: 0, fade: 0, x: 0, z: 0 });
    }
    this.state = 'idle';
    this.collider = null;
  }

  // everything visible for a moment so the renderer can compile it up front
  warmup() {
    const objs = [this.capsule, this.marker, this.beam, ...this.rings.map((r) => r.g)];
    for (const o of objs) { o.visible = true; o.userData.wy = o.position.y; o.position.y = -60; }
    this.flame.visible = true;
    const holo = this.rings[0].holo.material;
    holo.map = holoTex({ cat: 'off', icon: 'M4 4h16', name: '' });
    return () => { for (const o of objs) { o.visible = false; o.position.y = o.userData.wy; } holo.map.dispose(); holo.map = null; };
  }

  get active() { return this.state !== 'idle'; }
  // where the radar should point: the landing spot while there is something to take
  get target() { return this.state === 'falling' || this.state === 'open' ? this.site : null; }

  // drop at `site` {x, z} with these perk offers
  call(site, offers) {
    this.clear();
    this.site = { x: site.x, z: site.z };
    this.offers = offers;
    this.state = 'falling';
    this.y = 90;
    this.v = 34;
    this.t = 0;
    this.capsule.visible = true;
    this.capsule.position.set(site.x, this.y, site.z);
    this.capsule.rotation.y = Math.random() * Math.PI * 2;
    for (const p of this.panels) p.rotation.x = 0;
    this.marker.position.set(site.x, 0.04, site.z);
    this.marker.visible = true;
    this.beam.position.set(site.x, 0, site.z);
    this.beam.visible = true;
    this.sfx.dropIncoming();
  }

  clear() {
    this.state = 'idle';
    this.capsule.visible = false;
    this.marker.visible = false;
    this.beam.visible = false;
    for (const r of this.rings) { r.g.visible = false; r.offer = null; r.holo.material.map?.dispose(); r.holo.material.map = null; }
    if (this.collider) {
      const i = this.world.colliders.indexOf(this.collider);
      if (i >= 0) this.world.colliders.splice(i, 1);
      this.collider = null;
    }
  }

  land() {
    const s = this.site;
    this.state = 'open';
    this.t = 0;
    this.y = 0;
    this.capsule.position.y = 0;
    this.flame.visible = false;
    this.beam.visible = false;
    this.marker.visible = false;
    this.fx.dust({ x: s.x, y: 0, z: s.z }, 22, 3.5, 2.2);
    this.fx.flash({ x: s.x, y: 1.5, z: s.z }, '#ffb04a', 12, 0.3, 14);
    this.sfx.dropLand({ x: s.x, y: 1, z: s.z });
    this.hooks.landed?.(s);
    this.collider = { min: [s.x - 0.7, 0, s.z - 0.7], max: [s.x + 0.7, 2.4, s.z + 0.7], mat: 'metal', dynamic: true };
    this.world.colliders.push(this.collider);
    // rings around it, the first one facing where the player most likely comes from
    const n = this.offers.length, a0 = this.hooks.facing ? this.hooks.facing(s) : 0;
    this.rings.forEach((r, i) => {
      r.g.visible = i < n;
      if (i >= n) return;
      const o = this.offers[i], a = a0 + (i / n) * Math.PI * 2;
      r.offer = o;
      r.x = s.x + Math.sin(a) * RING_R; r.z = s.z + Math.cos(a) * RING_R;
      r.g.position.set(r.x, this.world.groundAt(r.x, r.z, 2), r.z);
      const c = new THREE.Color(CAT[o.cat].color);
      r.base.material.color.copy(c).multiplyScalar(this.hdr);
      r.prog.material.color.copy(c).multiplyScalar(this.hdr * 1.3);
      r.col.material.color.copy(c).multiplyScalar(this.hdr * 0.8);
      r.holo.material.map = holoTex(o);
      r.holo.material.color.setScalar(this.Q.bloom ? 1.25 : 1);
      r.holo.material.needsUpdate = true;
      r.p = 0; r.fade = 0;
      r.g.scale.setScalar(0.01);
    });
  }

  // use: the use button went down this frame. Returns { list: [{offer, x, z, inside}] while
  // the player is near, inside: the offer of the ring the player stands in, taken: offer }
  update(dt, player, use = false) {
    const out = { list: null, inside: null, taken: null };
    if (this.state === 'idle') return out;
    this.t += dt;
    const s = this.site;
    if (this.state === 'falling') {
      // free fall, then the retro rockets brake it for the last metres
      const brake = this.y < 16;
      this.v = brake ? Math.max(5, this.v - 75 * dt) : Math.min(40, this.v + 9 * dt);
      this.y -= this.v * dt;
      this.capsule.position.y = Math.max(0, this.y);
      this.flame.visible = brake;
      if (brake) {
        this.flame.scale.set(1, 0.7 + Math.random() * 0.5, 1);
        if (Math.random() < 0.6) this.fx.dust({ x: s.x, y: 0, z: s.z }, 2, 2.5 * (1 - this.y / 16), 1.2);
      } else if (Math.random() < 0.7) this.fx.smoke({ x: s.x, y: this.y + 2.4, z: s.z }, 0.8);
      const k = 0.5 + 0.5 * Math.sin(this.t * 8);
      this.marker.material.opacity = 0.4 + k * 0.5;
      this.marker.scale.setScalar(1 + (1 - Math.min(1, (90 - this.y) / 90)) * 1.5);
      if (this.y <= 0) this.land();
      return out;
    }
    // open: hatches swing out, the rings grow in
    const ok = Math.min(1, this.t / 0.6);
    for (const p of this.panels) p.rotation.x = ok * 1.9;
    if (this.t < 6 && Math.random() < dt * 12) this.fx.flare({ x: s.x, y: 2.4, z: s.z }, '#ffb04a');
    const P = player.pos;
    const list = [];
    for (const r of this.rings) {
      if (!r.offer) continue;
      if (r.fade > 0) {
        r.fade += dt;
        r.g.scale.setScalar(Math.max(0.001, 1 - r.fade / 0.4));
        if (r.fade > 0.4) { r.g.visible = false; r.offer = null; }
        continue;
      }
      const grow = Math.min(1, Math.max(0, (this.t - 0.4) / 0.4));
      r.g.scale.setScalar(Math.max(0.001, grow));
      r.holo.position.y = 1.75 + Math.sin(this.t * 2 + r.x) * 0.08;
      const d = Math.hypot(P.x - r.x, P.z - r.z);
      const inside = grow >= 1 && player.alive && d < 1.05 && Math.abs(P.y - r.g.position.y) < 1.6;
      // the outer ring closes around you when you stand in it: selected, not yet taken
      r.p += ((inside ? 1 : 0) - r.p) * Math.min(1, dt * 10);
      r.prog.geometry.setDrawRange(0, 6 * Math.round(48 * r.p));
      r.prog.material.opacity = 0.6 + 0.35 * Math.sin(this.t * 8);
      r.col.material.opacity = 0.35 + r.p * 0.4 + Math.sin(this.t * 5) * 0.05;
      list.push({ offer: r.offer, x: r.x, z: r.z, y: r.g.position.y, inside });
      if (inside) out.inside = r.offer;
      if (inside && use) {
        out.taken = r.offer;
        this.fx.sparks({ x: r.x, y: 1, z: r.z }, 24, CAT[r.offer.cat].color);
        this.fx.flash({ x: r.x, y: 1.5, z: r.z }, CAT[r.offer.cat].color, 10, 0.3, 10);
        for (const o of this.rings) if (o.offer) o.fade = 0.001;
        this.state = 'spent';
        break;
      }
    }
    if (this.state === 'spent') return out;
    if (Math.hypot(P.x - s.x, P.z - s.z) < NEAR && list.length) out.list = list;
    return out;
  }

  dispose() {
    this.clear();
    const all = [this.capsule, this.marker, this.beam, ...this.rings.map((r) => r.g)];
    for (const o of all) {
      this.scene.remove(o);
      o.traverse((x) => { x.geometry?.dispose(); if (x.material) { x.material.map?.dispose(); x.material.dispose(); } });
    }
    this.colTex.dispose();
  }
}
