// The bridge, the vehicles and the ships in 3D, drawn every frame straight from the particles of
// the running simulation: nothing here keeps its own idea of where a member is. Every member of
// the side view is a pair (left and right truss at z = ±TRUSS_Z); a road member is the deck slab
// with its two edge girders. Automatic cross girders and top bracing join both sides. Boxes and
// cylinders are instanced, so the whole bridge takes a handful of draw calls.
import * as THREE from 'three';
import { MATERIALS, DECK_W, TRUSS_Z } from './materials.js';
import { VEHICLES } from './vehicles.js';
import { stressColor } from './palette.js';
import { box, cyl, merge } from './world.js';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
const DEPTH = { road: 0, road2: 0, wood: 0.26, steel: 0.3, cable: 0.11, concrete: 0.75, hydraulic: 0.36 };

export class BridgeView {
  constructor(scene, sim, quality) {
    this.scene = scene;
    this.sim = sim;
    this.shadow = !!quality.shadow;
    this.root = new THREE.Group();
    scene.add(this.root);
    const cap = Math.max(64, sim.beams.length * 3 + 40);
    this.capBox = cap * 4 + sim.n * 3 + 64;
    this.capCyl = cap * 6 + sim.n * 2 + 64;
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
    cylGeo.rotateZ(Math.PI / 2); // along x
    this.geos = [boxGeo, cylGeo];
    this.mats = [new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.18 }), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.55 })];
    this.boxes = new THREE.InstancedMesh(boxGeo, this.mats[0], this.capBox);
    this.cyls = new THREE.InstancedMesh(cylGeo, this.mats[1], this.capCyl);
    for (const m of [this.boxes, this.cyls]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = this.shadow;
      m.frustumCulled = false;
      m.setColorAt(0, tmpC.set('#ffffff'));
      this.root.add(m);
    }
    this.auto = sim.auto;
    this.xbeamP = new Set();
    for (const id of sim.auto.xbeams) for (const p of sim.nodeParticles(id)) this.xbeamP.add(p);
    this.braceP = [];
    for (const id of sim.auto.braces) { const p = sim.nodeParticles(id)[0]; if (p != null) this.braceP.push(p); }
    this.jointKind = new Map();
    for (const n of sim.B.d.nodes.values()) for (const p of sim.nodeParticles(n.id)) this.jointKind.set(p, n.joint);
    this.vehicles = sim.vehicles.map((v) => this.makeVehicle(v));
    this.wheelMesh = this.makeWheels();
    this.ships = (sim.ships || []).map((sh) => this.makeShip(sh));
    this.marker = this.makeMarker();
    this.stress = false;
  }

  // ---------- per frame ----------
  update(time) {
    const s = this.sim, x = s.x, y = s.y;
    let nb = 0, nc = 0;
    const B = this.boxes, C = this.cyls, stress = this.stress;
    const put = (mesh, i, px, py, pz, ang, sx, sy, sz, col) => {
      tmpQ.setFromAxisAngle(Z, ang);
      tmpP.set(px, py, pz); tmpS.set(sx, sy, sz);
      tmpM.compose(tmpP, tmpQ, tmpS);
      mesh.setMatrixAt(i, tmpM);
      mesh.setColorAt(i, col);
    };
    const roadCol = new THREE.Color('#41464e'), road2Col = new THREE.Color('#383c43'), curb = new THREE.Color('#9aa0a8'), girder = new THREE.Color('#5d636b'), xb = new THREE.Color('#585e66'), mark = new THREE.Color('#f2c94c');
    const colOf = (b) => {
      if (stress && !b.piece) { const c = stressColor(b.util); return tmpC.setRGB(c[0], c[1], c[2]); }
      tmpC.set(b.m.color);
      if (b.piece) tmpC.multiplyScalar(0.7);
      return tmpC;
    };
    for (const b of s.beams) {
      if (b.broken) continue;
      const ax = x[b.a], ay = y[b.a], bx = x[b.b], by = y[b.b];
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
      if (L < 1e-4 || !Number.isFinite(L)) continue;
      const ang = Math.atan2(dy, dx), cx = (ax + bx) / 2, cy = (ay + by) / 2;
      let nx = -dy / L, ny = dx / L; // normal (up for a left-to-right member)
      const m = b.m;
      if (m.road) {
        // the driving surface is always on top, whichever end the player started the member at
        if (ny < 0) { nx = -nx; ny = -ny; }
        const th = m.thick, ox = nx * th * 0.5, oy = ny * th * 0.5;
        const sc = stress && !b.piece ? colOf(b).clone() : null;
        put(B, nb++, cx - ox, cy - oy, 0, ang, L + 0.04, th, DECK_W, sc || (m.id === 'road2' ? road2Col : roadCol));
        for (const sz of [-1, 1]) put(B, nb++, cx - nx * th * 0.9, cy - ny * th * 0.9, sz * TRUSS_Z, ang, L + 0.1, th * 1.6, 0.32, sc || girder);
        for (const sz of [-1, 1]) put(B, nb++, cx + nx * 0.1, cy + ny * 0.1, sz * (DECK_W / 2 - 0.12), ang, L, 0.2, 0.24, sc || curb);
        if (!b.piece && L > 1.2) put(B, nb++, cx + nx * 0.012, cy + ny * 0.012, 0, ang, L * 0.45, 0.01, 0.14, mark);
        continue;
      }
      const col = colOf(b);
      const d = DEPTH[m.id] ?? 0.3;
      if (m.cable) {
        // a slack cable sags in three pieces
        const sag = b.slack > 0.002 ? Math.sqrt(0.375 * L * b.slack) : 0;
        const pts = sag > 0.02 ? [0, 0.33, 0.67, 1].map((t) => [ax + dx * t, ay + dy * t - sag * 4 * t * (1 - t)]) : [[ax, ay], [bx, by]];
        for (let k = 0; k < pts.length - 1; k++) {
          const [px0, py0] = pts[k], [px1, py1] = pts[k + 1];
          const l2 = Math.hypot(px1 - px0, py1 - py0), a2 = Math.atan2(py1 - py0, px1 - px0);
          for (const sz of [-1, 1]) put(C, nc++, (px0 + px1) / 2, (py0 + py1) / 2, sz * TRUSS_Z, a2, l2, d * 0.5, d * 0.5, col);
        }
        continue;
      }
      if (m.hydraulic) {
        const barrel = (b.L0 * 0.55), bl = Math.min(barrel, L), t = bl / L;
        const rx0 = ax + dx * t * 0.5, ry0 = ay + dy * t * 0.5;
        const rodL = Math.max(0.1, L - bl + 0.3), rt = 1 - (rodL / L) / 2;
        for (const sz of [-1, 1]) {
          put(C, nc++, rx0, ry0, sz * TRUSS_Z, ang, bl, d * 0.55, d * 0.55, col);
          put(C, nc++, ax + dx * rt, ay + dy * rt, sz * TRUSS_Z, ang, rodL, d * 0.24, d * 0.24, stress && !b.piece ? col : tmpC.set(m.rod));
        }
        continue;
      }
      for (const sz of [-1, 1]) put(B, nb++, cx, cy, sz * TRUSS_Z, ang, L + d * 0.4, d, d * (m.id === 'concrete' ? 1 : 0.8), col);
    }
    // joints: pins on both trusses, cross girders under road nodes, bracing on high nodes
    const pin = new THREE.Color('#2a2e34'), hinge = new THREE.Color('#ffd23a'), split = new THREE.Color('#ff8a3d');
    for (let i = 0; i < s.n; i++) {
      const k = s.kind[i];
      if (k !== 0) continue;
      const j = this.jointKind.get(i);
      if (j == null) continue;
      const c = j === 'hinge' ? hinge : j === 'split' || j === 'splitR' ? split : pin;
      for (const sz of [-1, 1]) {
        tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
        tmpP.set(x[i], y[i], sz * TRUSS_Z); tmpS.set(0.42, 0.2, 0.2);
        tmpM.compose(tmpP, tmpQ, tmpS);
        C.setMatrixAt(nc, tmpM); C.setColorAt(nc++, c);
      }
    }
    for (const p of this.xbeamP) put(B, nb++, x[p], y[p] - 0.55, 0, 0, 0.32, 0.42, 2 * TRUSS_Z, xb);
    for (const p of this.braceP) put(B, nb++, x[p], y[p], 0, 0, 0.24, 0.24, 2 * TRUSS_Z, xb);
    B.count = Math.min(nb, this.capBox); C.count = Math.min(nc, this.capCyl);
    B.instanceMatrix.needsUpdate = true; C.instanceMatrix.needsUpdate = true;
    if (B.instanceColor) B.instanceColor.needsUpdate = true;
    if (C.instanceColor) C.instanceColor.needsUpdate = true;
    this.updateVehicles();
    this.updateShips();
    this.updateMarker(time);
  }

  // ---------- vehicles ----------
  makeVehicle(v) {
    const def = v.def, w = def.width;
    const groups = def.bodies.map((bd, k) => {
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(vehicleBody(def, bd, k, v.idx), this.mats[0].clone());
      this.mats.push(mesh.material);
      mesh.material.vertexColors = true;
      mesh.material.color.set('#ffffff');
      mesh.castShadow = this.shadow;
      g.add(mesh);
      g.visible = false;
      this.root.add(g);
      return g;
    });
    return { v, groups, w };
  }
  makeWheels() {
    let n = 0;
    for (const v of this.sim.vehicles) n += v.wheels.length * 2;
    const geo = new THREE.CylinderGeometry(1, 1, 1, 14);
    geo.rotateX(Math.PI / 2); // axis along z
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getY(i)); const hub = r < 0.6 && Math.abs(pos.getZ(i)) > 0.45; const c = hub ? [0.7, 0.72, 0.75] : [0.1, 0.1, 0.11]; col.set(c, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geos.push(geo);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    this.mats.push(mat);
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.castShadow = this.shadow;
    m.frustumCulled = false;
    m.count = 0;
    this.root.add(m);
    return m;
  }
  updateVehicles() {
    const s = this.sim;
    let n = 0;
    const W = this.wheelMesh;
    for (const vv of this.vehicles) {
      const v = vv.v, show = v.state !== 'queued' && v.state !== 'done';
      vv.groups.forEach((g, k) => {
        g.visible = show;
        if (!show) return;
        const p = s.bodyPose(v, k);
        g.position.set(p.x, p.y, 0);
        g.rotation.set(0, 0, p.a);
      });
      if (!show) continue;
      for (const wh of v.wheels) {
        const tw = vv.w / 2 - 0.25;
        for (const sz of [-1, 1]) {
          tmpQ.setFromAxisAngle(Z, -wh.spin);
          tmpP.set(s.x[wh.p], s.y[wh.p], sz * tw); tmpS.set(wh.r, wh.r, 0.34);
          tmpM.compose(tmpP, tmpQ, tmpS);
          W.setMatrixAt(n++, tmpM);
        }
      }
    }
    W.count = n;
    W.instanceMatrix.needsUpdate = true;
  }

  // ---------- ships ----------
  makeShip(sh) {
    const g = new THREE.Group();
    const water = this.sim.waterY ?? 0, top = sh.top, len = sh.kind === 'boat' ? 7 : sh.kind === 'tall' ? 30 : 22, beam = Math.min(sh.x1 - sh.x0 - 1, sh.kind === 'boat' ? 3 : 7);
    const parts = [];
    const hull = sh.kind === 'barge' ? [0.15, 0.25, 0.35] : sh.kind === 'tall' ? [0.25, 0.16, 0.1] : [0.92, 0.92, 0.9];
    parts.push(box(beam, 1.8, len, 0, water + 0.4, 0, hull));
    parts.push(box(beam * 0.92, 0.3, len * 0.96, 0, water + 1.45, 0, [0.62, 0.44, 0.28]));
    const mastH = top - water - 1.3;
    if (sh.kind === 'barge') {
      parts.push(box(beam * 0.8, Math.min(mastH, 3.2), len * 0.2, 0, water + 1.6 + Math.min(mastH, 3.2) / 2, len * 0.38, [0.92, 0.92, 0.9]));
      parts.push(box(beam * 0.85, 1.6, len * 0.55, 0, water + 2.3, -len * 0.1, [0.75, 0.25, 0.2]));
    } else {
      parts.push(cyl(0.14, mastH, 0, water + 1.4 + mastH / 2, 0, [0.85, 0.82, 0.75], 6));
      if (sh.kind === 'tall') { parts.push(cyl(0.12, mastH * 0.8, 0, water + 1.4 + mastH * 0.4, -len * 0.3, [0.85, 0.82, 0.75], 6)); parts.push(cyl(0.12, mastH * 0.8, 0, water + 1.4 + mastH * 0.4, len * 0.3, [0.85, 0.82, 0.75], 6)); }
      const sail = new THREE.BufferGeometry();
      const h0 = water + 2, h1 = top - 0.4;
      sail.setAttribute('position', new THREE.Float32BufferAttribute([0, h0, 0.3, 0, h1, 0.2, 0, h0, len * 0.42, 0, h0, -0.3, 0, h1, -0.2, 0, h0, -len * 0.3], 3));
      sail.computeVertexNormals();
      const cc = new Float32Array(18).fill(0.97);
      sail.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      parts.push(sail);
    }
    const mesh = new THREE.Mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
    this.geos.push(mesh.geometry); this.mats.push(mesh.material);
    mesh.castShadow = this.shadow;
    g.add(mesh);
    g.position.set((sh.x0 + sh.x1) / 2, 0, -200);
    g.visible = false;
    this.root.add(g);
    return { sh, g, len };
  }
  updateShips() {
    const t = this.sim.t;
    for (const s of this.ships) {
      const u = (t - s.sh.t0) / (s.sh.t1 - s.sh.t0);
      s.g.visible = u > -0.1 && u < 1.15;
      let z = -110 + 220 * Math.max(-0.1, Math.min(1.15, u));
      if (s.sh.hit) z = Math.min(z, -s.len / 2 - TRUSS_Z - 0.5);
      s.g.position.z = s.sh.stopZ ?? z;
      if (s.sh.hit && s.sh.stopZ == null) s.sh.stopZ = s.g.position.z;
      s.g.rotation.z = Math.sin(t * 1.3) * 0.015;
    }
  }

  // ---------- first failure marker ----------
  makeMarker() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    g.strokeStyle = '#ff3b30'; g.lineWidth = 10; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
    g.fillStyle = '#ff3b30'; g.font = '900 64px Archivo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 64, 68);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    this.mats.push(mat); this.tex = tex;
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.renderOrder = 10;
    this.root.add(sp);
    return sp;
  }
  updateMarker(time) {
    const ff = this.sim.firstFail;
    if (!ff || !this.showMarker) { this.marker.visible = false; return; }
    this.marker.visible = true;
    this.marker.position.set(ff.x, ff.y + 1.4, TRUSS_Z + 0.4);
    const k = 1.6 + Math.sin(time * 6) * 0.25;
    this.marker.scale.set(k, k, 1);
  }

  dispose() {
    this.scene.remove(this.root);
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.tex?.dispose();
    for (const vv of this.vehicles) for (const g of vv.groups) g.traverse((o) => o.geometry?.dispose());
    for (const s of this.ships) s.g.traverse((o) => o.geometry?.dispose());
    this.boxes.dispose(); this.cyls.dispose(); this.wheelMesh.dispose();
  }
}

// ---------- vehicle bodies, built from boxes with vertex colours ----------
const PAINT = [[0.85, 0.16, 0.14], [0.13, 0.4, 0.78], [0.95, 0.75, 0.1], [0.92, 0.92, 0.9], [0.18, 0.55, 0.32], [0.3, 0.32, 0.36], [0.95, 0.45, 0.1]];
function vehicleBody(def, bd, k, idx) {
  const w = def.width, P = [], glass = [0.15, 0.2, 0.26], dark = [0.12, 0.12, 0.13], light = [1, 0.95, 0.7], red = [0.8, 0.1, 0.08];
  const paint = PAINT[(idx * 3 + k) % PAINT.length];
  const x0 = bd.x0, x1 = bd.x1, L = x1 - x0, floor = 0.35 + Math.min(...bd.axles.map((a) => a.r)) * 0.6;
  const model = bd.model || def.model;
  const add = (w2, h, d, x, y, c) => P.push(box(d, h, w2, x, y, 0, c));
  if (model === 'car' || model === 'sport') {
    const h = bd.h, low = model === 'sport' ? 0.55 : 0.65;
    add(w, low, L, (x0 + x1) / 2, floor + low / 2, paint);
    add(w * 0.86, h - floor - low, L * 0.5, (x0 + x1) / 2 - L * 0.04, floor + low + (h - floor - low) / 2, glass);
    add(w * 0.88, 0.08, L * 0.48, (x0 + x1) / 2 - L * 0.04, h, paint);
    add(w * 0.7, 0.18, 0.06, x1, floor + low * 0.6, light);
    add(w * 0.7, 0.16, 0.06, x0, floor + low * 0.6, red);
  } else if (model === 'van') {
    add(w, bd.h - floor, L * 0.78, x0 + L * 0.39, floor + (bd.h - floor) / 2, [0.93, 0.93, 0.92]);
    add(w, bd.h * 0.62 - floor, L * 0.22, x1 - L * 0.11, floor + (bd.h * 0.62 - floor) / 2, paint);
    add(w * 0.9, 0.55, 0.08, x1 - L * 0.21, bd.h * 0.7, glass);
    add(w * 1.01, 0.5, L * 0.55, x0 + L * 0.35, bd.h * 0.55, paint);
  } else if (model === 'bus') {
    add(w, bd.h - floor, L, (x0 + x1) / 2, floor + (bd.h - floor) / 2, [0.95, 0.85, 0.15]);
    add(w * 1.01, 0.9, L * 0.92, (x0 + x1) / 2, bd.h * 0.68, glass);
    add(w * 0.9, 1.2, 0.08, x1, bd.h * 0.62, glass);
  } else if (model === 'truck' || model === 'dump') {
    const cab = 2.4;
    add(w, bd.h - floor - 0.2, cab, x1 - cab / 2, floor + (bd.h - floor - 0.2) / 2, paint);
    add(w * 0.9, 0.9, 0.08, x1, bd.h * 0.68, glass);
    if (model === 'truck') add(w, bd.h - floor + 0.2, L - cab - 0.3, x0 + (L - cab - 0.3) / 2, floor + (bd.h - floor + 0.2) / 2, [0.88, 0.88, 0.86]);
    else { add(w, 1.6, L - cab - 0.4, x0 + (L - cab - 0.4) / 2, floor + 1.2, [0.85, 0.55, 0.15]); add(w * 0.9, 0.5, L - cab - 0.8, x0 + (L - cab - 0.4) / 2, floor + 2.2, [0.55, 0.48, 0.4]); }
    add(w * 0.96, 0.25, L, (x0 + x1) / 2, floor, dark);
  } else if (model === 'tractor') {
    add(w * 0.6, 1.1, L * 0.62, x0 + L * 0.62, floor + 0.6, [0.2, 0.55, 0.25]);
    add(w * 0.9, 1.5, 1.6, x0 + 1.4, floor + 1.4, glass);
    add(w * 0.95, 0.12, 1.8, x0 + 1.4, floor + 2.2, [0.2, 0.55, 0.25]);
    P.push(cyl(0.08, 1, x1 - 0.8, floor + 1.6, 0, dark, 6));
  } else if (model === 'hay') {
    add(w, 0.3, L, (x0 + x1) / 2, floor + 0.1, [0.5, 0.35, 0.2]);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) add(w * 0.46, 1.1, L / 3 - 0.1, x0 + L * (i + 0.5) / 3, floor + 0.85 + j * 1.1, [0.85, 0.72, 0.35]);
    add(0.2, 0.2, Math.abs(bd.hitch[0] - x1) + 0.3, (bd.hitch[0] + x1) / 2, bd.hitch[1], dark);
  } else if (model === 'heavy') {
    add(w, bd.h - floor, 2.4, x1 - 1.2, floor + (bd.h - floor) / 2, [0.95, 0.65, 0.1]);
    add(w * 0.9, 1, 0.08, x1, bd.h * 0.7, glass);
    add(w * 0.8, 0.5, L - 2.4, x0 + (L - 2.4) / 2, floor + 0.4, dark);
    add(w * 0.2, 1.2, 0.3, x1 - 2.8, bd.h - 0.4, [0.95, 0.65, 0.1]);
  } else if (model === 'lowloader') {
    add(w, 0.35, L, (x0 + x1) / 2, floor + 0.15, [0.3, 0.32, 0.35]);
    add(w * 0.85, 2.8, L * 0.4, x0 + L * 0.45, floor + 1.75, [0.55, 0.58, 0.6]);
    for (let i = 0; i < 4; i++) P.push(cyl(0.18, 1.4, x0 + L * (0.3 + i * 0.06), floor + 3.8, 0, [0.85, 0.6, 0.2], 8));
    add(0.4, 0.4, x1 - bd.hitch[0] + 1.2, (bd.hitch[0] + x1) / 2, bd.hitch[1] - 0.1, dark);
  } else add(w, bd.h - floor, L, (x0 + x1) / 2, floor + (bd.h - floor) / 2, paint);
  return merge(P);
}
