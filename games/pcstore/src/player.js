'use strict';
// =====================================================================
//  Spieler: Ego-Steuerung, Kollision, Anvisieren, Tragen
// =====================================================================
const Player = {
  pos: null, yaw: 0, pitch: -0.08, vel: null,
  eye: 1.65, radius: 0.28, speed: 2.3, runSpeed: 3.9,
  carrying: null,
  hover: null, hoverMesh: null,
  locked: false, dragLook: false, dragging: false,
  sens: 0.0022,
  bob: 0, active: false,
  raycaster: null,

  init(camera, canvas) {
    this.camera = camera; this.canvas = canvas;
    this.pos = new THREE.Vector3(0.2, 0, 1.4);
    this.vel = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 2.4;
    this.holder = new THREE.Object3D(); camera.add(this.holder);
    this.holder.position.set(0.05, -0.42, -0.72);
    camera.rotation.order = 'YXZ';

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && this.active && !this._releasing && Main.mode === 'fp') UI.openPause();
      this._releasing = false;
      UI.updateCrosshair();
    });
    document.addEventListener('pointerlockerror', () => this.lockFailed());
    window.addEventListener('mousemove', e => {
      if (!this.active) return;
      if (this.locked || (this.dragLook && this.dragging)) {
        this.yaw -= e.movementX * this.sens;
        this.pitch -= e.movementY * this.sens;
        this.pitch = U.clamp(this.pitch, -1.45, 1.4);
      }
    });
    canvas.addEventListener('mousedown', e => {
      if (!this.active) return;
      if (e.button === 2) { this.dragging = true; return; }
      if (e.button === 0) {
        if (!this.locked && !this.dragLook) { this.lock(true); return; }
        this.interact('e');
      }
    });
    window.addEventListener('mouseup', e => { if (e.button === 2) this.dragging = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      if (!this.active || UI.modalOpen()) return;
      if (e.code === 'KeyE') this.interact('e');
      else if (e.code === 'KeyF') this.interact('f');
      else if (e.code === 'KeyQ' && this.carrying) this.dropAnywhere();
    });
  },
  // fromClick: vom Spieler per Klick ausgelöst. Nur dann gilt ein Fehlschlag als „Mausfang geht hier nicht“.
  lock(fromClick) {
    if (this.dragLook) return;
    // Direkt nach Esc lehnt der Browser das Fangen ab bzw. gibt die Maus gleich wieder frei –
    // dann wartet das Spiel auf einen Klick ins Bild („Klick ins Bild, um weiterzuspielen“).
    if (!fromClick && performance.now() - (Keys.escT || 0) < 700) { UI.updateCrosshair(); return; }
    this._lockClick = !!fromClick;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => this.lockFailed());
    } catch (err) { this.lockFailed(); }
  },
  lockFailed() {
    if (this._lockFailT && performance.now() - this._lockFailT < 300) return;
    this._lockFailT = performance.now();
    if (this._lockClick) { this.dragLook = true; UI.toast('Mausfang nicht verfügbar – Umschauen mit gedrückter rechter Maustaste.', 'info'); }
    else UI.updateCrosshair();
  },
  unlock() {
    if (document.pointerLockElement) { this._releasing = true; document.exitPointerLock(); }
  },
  setActive(on) {
    this.active = on;
    UI.updateCrosshair && UI.updateCrosshair();
    if (!on) { this.hoverSet(null, null); UI.setPrompt(null); }
  },
  applyCamera() {
    const c = this.camera;
    c.position.set(this.pos.x, this.eye + Math.sin(this.bob) * 0.018, this.pos.z);
    c.rotation.set(this.pitch, this.yaw, 0);
  },
  collide(x, z) {
    const r = this.radius;
    for (const b of World.colliders) {
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) {
        // Herausschieben entlang der kleinsten Überlappung
        const dl = x - (b.x0 - r), dr = (b.x1 + r) - x, dn = z - (b.z0 - r), df = (b.z1 + r) - z;
        const m = Math.min(dl, dr, dn, df);
        if (m === dl) x = b.x0 - r; else if (m === dr) x = b.x1 + r; else if (m === dn) z = b.z0 - r; else z = b.z1 + r;
      }
    }
    return [x, z];
  },
  update(dt) {
    if (!this.active) return;
    const canMove = !UI.modalOpen();
    let fx = 0, fz = 0;
    if (canMove) {
      if (Keys.isDown('KeyW') || Keys.isDown('ArrowUp')) fz += 1;
      if (Keys.isDown('KeyS') || Keys.isDown('ArrowDown')) fz -= 1;
      if (Keys.isDown('KeyA') || Keys.isDown('ArrowLeft')) fx -= 1;
      if (Keys.isDown('KeyD') || Keys.isDown('ArrowRight')) fx += 1;
    }
    const len = Math.hypot(fx, fz);
    const sp = (Keys.isDown('ShiftLeft') || Keys.isDown('ShiftRight')) ? this.runSpeed : this.speed;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let tx = 0, tz = 0;
    if (len > 0) {
      fx /= len; fz /= len;
      tx = (-sy * fz + cy * fx) * sp;
      tz = (-cy * fz - sy * fx) * sp;
    }
    const k = 1 - Math.exp(-dt * 12);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.z += (tz - this.vel.z) * k;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    [nx, nz] = this.collide(nx, nz);
    this.pos.x = nx; this.pos.z = nz;
    const v = Math.hypot(this.vel.x, this.vel.z);
    if (v > 0.3) {
      const prev = this.bob;
      this.bob += dt * v * 3.6;
      if (Math.floor(prev / Math.PI) !== Math.floor(this.bob / Math.PI)) Sfx.play('step', { vol: 0.5 + v * 0.1 });
    } else this.bob *= 0.9;
    this.applyCamera();
    this.updateHover();
    if (this.carrying) {
      const o = this.carrying.obj;
      o.rotation.y = U.lerp(o.rotation.y, 0, 0.2);
    }
  },
  hoverSet(ia, mesh) {
    if (this.hover && this.hover !== ia && this.hover.onHover) this.hover.onHover(false);
    if (ia && ia !== this.hover && ia.onHover) ia.onHover(true);
    this.hover = ia; this.hoverMesh = mesh;
  },
  updateHover() {
    if (UI.modalOpen()) { this.hoverSet(null, null); UI.setPrompt(null); return; }
    this.raycaster.setFromCamera({ x: 0, y: 0 }, this.camera);
    this.raycaster.far = 2.6;
    const hits = this.raycaster.intersectObjects(World.iaMeshes, false);
    let found = null, fm = null, pr = null;
    for (const h of hits) {
      const ia = h.object.userData.ia;
      if (!ia) continue;
      if (this.carrying && ia.carry === this.carrying) continue;
      const p = ia.prompt ? ia.prompt() : null;
      if (p) { found = ia; fm = h.object; pr = p; break; }
    }
    this.hoverSet(found, fm);
    if (!pr && this.carrying) pr = { q: 'Fallen lassen' };
    UI.setPrompt(pr);
  },
  interact(key) {
    if (UI.modalOpen()) return;
    if (this.hover && this.hover.act) { this.hover.act(key); return; }
  },
  pickUp(c) {
    if (this.carrying) return;
    if (c.spot) { c.spot.holds = null; c.spot = null; }
    this.carrying = c;
    World.unregisterIA(c.obj);
    this.holder.add(c.obj);
    c.obj.position.set(0, 0, 0);
    const s = c.type === 'pc' ? 0.85 : 1;
    c.obj.scale.setScalar(s);
    if (c.type === 'pc') { c.obj.position.set(0, -0.15, -0.05); c.obj.rotation.set(0, Math.PI / 2, 0); }
    else c.obj.rotation.set(0, 0, 0);
    if (c.type === 'furn') { c.obj.scale.setScalar(0.38); c.obj.position.set(0, -0.22, -0.3); }
    c.obj.traverse(o => { o.castShadow = false; });
    Sfx.play('pickup');
    Bus.emit('pickup', c);
  },
  putDown(spot) {
    const c = this.carrying; if (!c) return;
    this.carrying = null;
    this.holder.remove(c.obj);
    World.place(c, spot);
    World.refreshCarryIA(c);
    c.obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (spot.ghost) spot.ghost.visible = false;
    Sfx.play('thud');
    Bus.emit('putdown', c, spot);
  },
  dropAnywhere() {
    // nächsten freien Bodenplatz suchen
    let best = null, bd = 1e9;
    for (const id in World.spots) {
      const s = World.spots[id];
      if (s.holds || !s.accepts.includes(this.carrying.type)) continue;
      const furnOk = s.kind === 'furn' && this.carrying.type === 'furn' && (typeof Staff === 'undefined' || !Staff.slotOk || Staff.slotOk(s, this.carrying));
      if (s.kind !== 'floor' && s.kind !== 'drop' && s.kind !== 'stage' && !furnOk) continue;
      const d = s.pos.distanceTo(new THREE.Vector3(this.pos.x, s.pos.y, this.pos.z));
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) { UI.toast('Kein freier Abstellplatz in der Nähe.', 'warn'); return; }
    this.putDown(best);
    UI.toast('Abgestellt: ' + (best.kind === 'drop' ? 'Lieferzone' : best.kind === 'stage' ? 'Wartebereich' : best.kind === 'furn' ? 'Möbelplatz' : 'Boden'), 'info');
  },
  serialize() { return { x: this.pos.x, z: this.pos.z, yaw: this.yaw, pitch: this.pitch }; },
  restore(o) { if (!o) return; this.pos.set(o.x, 0, o.z); this.yaw = o.yaw; this.pitch = o.pitch; },
};
