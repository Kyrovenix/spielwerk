'use strict';
// =====================================================================
//  3D-Modelle: Materialien, PC-Teile, Gehäuse, Requisiten
//  Koordinaten Gehäuse: Ursprung unten Mitte, +y oben, +z vorne,
//  −x = Glasseite, +x = Mainboard-Trägerseite.
//  Koordinaten Mainboard: x von Hinterkante → Vorderkante, y unten → oben,
//  z aus der Platine heraus (Bauteilseite).
// =====================================================================

const MAT = {};
const GEO = {};
const CASE_DIM = { W: 0.23, H: 0.47, D: 0.46, TRAY_X: 0.085, MB_TOP: 0.445, MB_REAR: -0.218 };

const Models = {
  init() {
    const S = o => new THREE.MeshStandardMaterial(o);
    MAT.steelBlack = S({ color: 0x1d1f22, metalness: 0.55, roughness: 0.42 });
    MAT.steelWhite = S({ color: 0xe4e5e8, metalness: 0.25, roughness: 0.45 });
    MAT.steel = S({ color: 0x8e949a, metalness: 0.85, roughness: 0.34 });
    MAT.steelDark = S({ color: 0x4a4e54, metalness: 0.8, roughness: 0.4 });
    MAT.alu = S({ color: 0xc8ccd1, metalness: 0.9, roughness: 0.28 });
    MAT.aluFin = S({ color: 0xbfc4c9, metalness: 0.85, roughness: 0.35 });
    MAT.ihs = S({ color: 0xc5c9ce, metalness: 0.95, roughness: 0.22 });
    MAT.black = S({ color: 0x151619, metalness: 0.15, roughness: 0.62 });
    MAT.blackGloss = S({ color: 0x0e0f11, metalness: 0.3, roughness: 0.28 });
    MAT.plasticGrey = S({ color: 0x5c6066, metalness: 0.1, roughness: 0.55 });
    MAT.white = S({ color: 0xebecee, metalness: 0.05, roughness: 0.5 });
    MAT.nylon = S({ color: 0xece9df, metalness: 0, roughness: 0.6 });
    MAT.slot = S({ color: 0x1b1c1f, metalness: 0.1, roughness: 0.5 });
    MAT.gold = S({ color: 0xd8ad45, metalness: 1, roughness: 0.28 });
    MAT.copper = S({ color: 0xc8794a, metalness: 1, roughness: 0.32 });
    MAT.rubber = S({ color: 0x18181a, metalness: 0, roughness: 0.92 });
    MAT.cable = S({ color: 0x17181a, metalness: 0.05, roughness: 0.75 });
    MAT.cableRed = S({ color: 0x8c1d1d, roughness: 0.7 });
    MAT.screw = S({ color: 0xa4a9af, metalness: 1, roughness: 0.3 });
    MAT.screwBlack = S({ color: 0x232427, metalness: 0.8, roughness: 0.35 });
    MAT.substrate = S({ color: 0x245a3c, metalness: 0.2, roughness: 0.5 });
    MAT.pcbGreen = S({ color: 0x1f5c36, metalness: 0.15, roughness: 0.55 });
    MAT.pcbBlack = S({ color: 0x141619, metalness: 0.15, roughness: 0.5 });
    MAT.chip = S({ color: 0x111214, metalness: 0.2, roughness: 0.4 });
    MAT.paste = S({ color: 0x9da1a5, metalness: 0.3, roughness: 0.55 });
    MAT.pasteDry = S({ color: 0x8a8678, metalness: 0.1, roughness: 0.95 });
    MAT.glass = new THREE.MeshPhysicalMaterial({ color: 0x9aa7b3, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 });
    MAT.ghost = new THREE.MeshBasicMaterial({ color: 0x59e39b, transparent: true, opacity: 0.32, depthWrite: false });
    MAT.ghostBad = new THREE.MeshBasicMaterial({ color: 0xff5b5b, transparent: true, opacity: 0.3, depthWrite: false });
    MAT.ghostScrew = new THREE.MeshBasicMaterial({ color: 0xffc35a, transparent: true, opacity: 0.55, depthWrite: false });
    MAT.hit = new THREE.MeshBasicMaterial({ visible: false });
    MAT.ledOff = S({ color: 0x2a1a1a, roughness: 0.4 });
    MAT.ledRed = S({ color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 3 });
    MAT.ledGreen = S({ color: 0x40ff80, emissive: 0x30ff70, emissiveIntensity: 2.5 });
    MAT.ledWhite = S({ color: 0xffffff, emissive: 0xdde8ff, emissiveIntensity: 2.5 });
    MAT.ledAmber = S({ color: 0xffb020, emissive: 0xff9a10, emissiveIntensity: 3 });
    MAT.cap = S({ color: 0x2e2f33, metalness: 0.6, roughness: 0.35 });
    MAT.capBad = S({ color: 0x5a4632, metalness: 0.3, roughness: 0.7 });
    MAT.cardboard = S({ map: Tex.cardboard(), roughness: 0.92 });
    MAT.dust = new THREE.MeshStandardMaterial({ map: Tex.dust(), transparent: true, opacity: 0, roughness: 1, depthWrite: false });
    MAT.fabric = S({ color: 0x5b4b3c, roughness: 0.95 });
    MAT.fabricBlue = S({ color: 0x34495e, roughness: 0.95 });
    MAT.woodTop = S({ map: Tex.wood('bench'), roughness: 0.72 });
    MAT.woodDark = S({ map: Tex.wood('dark', [92, 62, 38]), roughness: 0.7 });
    MAT.mat = S({ color: 0x2c5b78, roughness: 0.85 });
    MAT.screenOff = S({ color: 0x050607, metalness: 0.2, roughness: 0.18 });
  },

  // ------------------------------------------------------------ Hilfen
  geo(key, make) { return GEO[key] || (GEO[key] = make()); },
  box(w, h, d) { return this.geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)); },
  rbox(w, h, d, r) { return this.geo(`rb${w}|${h}|${d}|${r}`, () => new TA.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01))); },
  cyl(rt, rb, h, seg) { return this.geo(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg || 20)); },
  mesh(geo, mat, x, y, z, parent, opts) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = !(opts && opts.noShadow);
    m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  },
  B(w, h, d, mat, x, y, z, parent, opts) { return this.mesh(this.box(w, h, d), mat, x, y, z, parent, opts); },
  RB(w, h, d, r, mat, x, y, z, parent) { return this.mesh(this.rbox(w, h, d, r), mat, x, y, z, parent); },
  // Zylinder entlang einer Achse ('x','y','z')
  C(r, h, mat, x, y, z, axis, parent, seg) {
    const m = this.mesh(this.cyl(r, r, h, seg), mat, x, y, z, parent);
    if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2;
    return m;
  },
  std(o) { return new THREE.MeshStandardMaterial(o); },
  colMat(hex, metal, rough) {
    const key = 'col' + hex + '|' + metal + '|' + rough;
    return MAT[key] || (MAT[key] = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), metalness: metal == null ? 0.3 : metal, roughness: rough == null ? 0.5 : rough }));
  },
  texMat(tex, o) { return new THREE.MeshStandardMaterial(Object.assign({ map: tex, transparent: true, roughness: 0.55, metalness: 0.1, depthWrite: false }, o || {})); },
  plane(w, h, mat, parent) {
    const m = new THREE.Mesh(this.geo(`p${w}|${h}`, () => new THREE.PlaneGeometry(w, h)), mat);
    if (parent) parent.add(m);
    return m;
  },
  anchor(parent, name, x, y, z, ry, rx, rz) {
    const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z);
    o.rotation.set(rx || 0, ry || 0, rz || 0); parent.add(o); return o;
  },
  role(obj, r) { obj.userData.role = r; obj.traverse(c => { c.userData.role = c.userData.role || r; }); return obj; },

  // ------------------------------------------------------------ Schrauben
  screw(kind) {
    const g = new THREE.Group();
    const mat = kind === 'black' ? MAT.screwBlack : MAT.screw;
    if (kind === 'thumb') {
      this.C(0.0055, 0.004, MAT.steelDark, 0, 0, 0.002, 'z', g, 14);
      this.C(0.0018, 0.008, MAT.steel, 0, 0, -0.004, 'z', g, 8);
    } else if (kind === 'spring') {
      this.C(0.0035, 0.0025, mat, 0, 0, 0.0012, 'z', g, 12);
      this.C(0.0028, 0.007, MAT.steelDark, 0, 0, -0.0035, 'z', g, 10);
    } else {
      this.C(0.0034, 0.0022, mat, 0, 0, 0.0011, 'z', g, 12);
      this.B(0.0045, 0.0007, 0.0006, MAT.black, 0, 0, 0.0023, g);
      this.B(0.0007, 0.0045, 0.0006, MAT.black, 0, 0, 0.0023, g);
      this.C(0.0015, 0.005, mat, 0, 0, -0.0025, 'z', g, 8);
    }
    g.traverse(c => { if (c.isMesh) c.castShadow = false; });
    return g;
  },

  // ------------------------------------------------------------ Kabel
  cable(points, radius, mat) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => p.clone ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
    const geo = new THREE.TubeGeometry(curve, Math.max(12, points.length * 10), radius, 8, false);
    const m = new THREE.Mesh(geo, mat || MAT.cable);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  },

  // ------------------------------------------------------------ Lüfter
  fan(def, opts) {
    opts = opts || {};
    const size = opts.size || 0.12, depth = opts.depth || 0.025;
    const g = new THREE.Group();
    const frameMat = this.colMat(opts.frame || (def && def.frame) || '#18191c', 0.1, 0.6);
    const bladeMat = this.colMat(opts.color || (def && def.color) || '#18191c', 0.1, 0.5);
    const key = 'fanframe' + size + depth;
    const fg = this.geo(key, () => {
      const s = size / 2, sh = new THREE.Shape();
      const r = 0.006;
      sh.moveTo(-s + r, -s); sh.lineTo(s - r, -s); sh.quadraticCurveTo(s, -s, s, -s + r); sh.lineTo(s, s - r); sh.quadraticCurveTo(s, s, s - r, s);
      sh.lineTo(-s + r, s); sh.quadraticCurveTo(-s, s, -s, s - r); sh.lineTo(-s, -s + r); sh.quadraticCurveTo(-s, -s, -s + r, -s);
      const hole = new THREE.Path(); hole.absarc(0, 0, s * 0.94, 0, Math.PI * 2, true); sh.holes.push(hole);
      const ge = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 28 });
      ge.translate(0, 0, -depth / 2);
      return ge;
    });
    this.mesh(fg, frameMat, 0, 0, 0, g);
    const rotor = new THREE.Group(); rotor.name = 'rotor'; g.add(rotor);
    this.C(size * 0.17, depth * 0.85, bladeMat, 0, 0, 0, 'z', rotor, 20);
    const hubLabel = this.plane(size * 0.3, size * 0.3, this.texMat(Tex.textLabel((def && Cat.brandName(def)) || 'FAN', { w: 256, h: 256, size: 40, fg: '#d9d9d9', bg: (def && def.color) || '#18191c' }), { transparent: false, depthWrite: true }), rotor);
    hubLabel.position.z = depth * 0.43; hubLabel.scale.setScalar(0.95);
    const bladeGeo = this.geo('blade' + size, () => {
      const sh = new THREE.Shape();
      const r0 = size * 0.16, r1 = size * 0.46;
      sh.moveTo(r0, -size * 0.04); sh.quadraticCurveTo((r0 + r1) / 2, -size * 0.09, r1, -size * 0.05);
      sh.quadraticCurveTo(r1 + size * 0.01, size * 0.05, r1 - size * 0.02, size * 0.09); sh.quadraticCurveTo((r0 + r1) / 2, size * 0.04, r0, size * 0.05);
      const ge = new THREE.ExtrudeGeometry(sh, { depth: 0.0012, bevelEnabled: false });
      return ge;
    });
    const nb = opts.blades || 7;
    for (let i = 0; i < nb; i++) {
      const b = this.mesh(bladeGeo, bladeMat, 0, 0, 0, rotor);
      b.rotation.z = (i / nb) * Math.PI * 2;
      b.rotateX(0.38);
    }
    for (let i = 0; i < 4; i++) {
      const st = this.B(size * 0.36, 0.003, 0.002, frameMat, 0, 0, -depth * 0.42, g);
      st.rotation.z = Math.PI / 4 + i * Math.PI / 2; st.position.x = Math.cos(st.rotation.z) * size * 0.27; st.position.y = Math.sin(st.rotation.z) * size * 0.27;
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) this.B(0.009, 0.009, depth + 0.001, MAT.rubber, sx * (size / 2 - 0.0045), sy * (size / 2 - 0.0045), 0, g);
    if (def && def.rgb) {
      const rm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x6a4cff, emissiveIntensity: 1.5, roughness: 0.4, transparent: true, opacity: 0.92 });
      const ring = new THREE.Mesh(this.geo('rgbring' + size, () => new THREE.TorusGeometry(size * 0.455, 0.0035, 8, 48)), rm);
      ring.position.z = depth / 2 - 0.002; ring.userData.rgb = true; g.add(ring);
      const hubR = new THREE.Mesh(this.geo('rgbhub' + size, () => new THREE.TorusGeometry(size * 0.18, 0.0025, 8, 32)), rm);
      hubR.position.z = depth / 2 - 0.001; hubR.userData.rgb = true; g.add(hubR);
    }
    g.userData.screwPts = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.userData.screwPts.push({ p: new THREE.Vector3(sx * size * 0.4375, sy * size * 0.4375, -depth / 2 - 0.001), n: new THREE.Vector3(0, 0, -1) });
    return g;
  },

  // ------------------------------------------------------------ CPU
  cpuLabelTex(def) {
    return Tex.label('cpu' + def.id, 256, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(40,42,46,0.85)';
      g.font = '700 30px Chakra Petch, Arial'; g.textAlign = 'left';
      const b = Cat.brandName(def).toUpperCase();
      g.fillText(b, 26, 64);
      g.font = '600 26px Chakra Petch, Arial';
      const nm = def.name.toUpperCase();
      const parts = nm.split(' ');
      g.fillText(parts.slice(0, Math.ceil(parts.length / 2)).join(' '), 26, 120);
      g.fillText(parts.slice(Math.ceil(parts.length / 2)).join(' '), 26, 152);
      g.font = '18px JetBrains Mono, monospace'; g.fillStyle = 'rgba(40,42,46,0.6)';
      g.fillText((def.id.length * 7919 % 99999).toString().padStart(5, '0') + 'MGK', 26, 196);
      g.fillText('DIFFUSED IN ' + (def.brand === 'amd' ? 'TAIWAN' : 'USA'), 26, 222);
    });
  },
  cpu(def, inst) {
    const g = new THREE.Group();
    const pk = (SOCKET[def.socket] || SOCKET.AM5).pkg;
    this.B(pk[0], pk[1], 0.0012, MAT.substrate, 0, 0, 0.0006, g);
    this.RB(pk[0] * 0.84, pk[1] * 0.84, 0.0032, 0.0015, MAT.ihs, 0, 0, 0.0028, g);
    const lbl = this.plane(pk[0] * 0.8, pk[1] * 0.8, this.texMat(this.cpuLabelTex(def)), g);
    lbl.position.z = 0.00445;
    const tri = new THREE.Mesh(this.geo('tri', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.005, 0); s.lineTo(0, 0.005); return new THREE.ShapeGeometry(s); }), MAT.gold);
    tri.position.set(-pk[0] / 2 + 0.0008, -pk[1] / 2 + 0.0008, 0.00125); g.add(tri);
    const paste = new THREE.Group(); paste.name = 'paste'; g.add(paste);
    const blob = this.C(0.011, 0.0009, MAT.paste, 0, 0, 0.0049, 'z', paste, 24); blob.name = 'pasteFresh';
    const smear = this.B(pk[0] * 0.7, pk[1] * 0.7, 0.0004, MAT.pasteDry, 0, 0, 0.0046, paste); smear.name = 'pasteOld';
    this.updateCpuPaste(g, inst ? inst.paste : 'none');
    return g;
  },
  updateCpuPaste(g, state) {
    const p = g.getObjectByName('paste'); if (!p) return;
    p.getObjectByName('pasteFresh').visible = state === 'fresh';
    p.getObjectByName('pasteOld').visible = state === 'dirty' || state === 'dry';
  },

  // ------------------------------------------------------------ RAM
  ram(def, inst) {
    const g = new THREE.Group();
    const L = 0.1333, Hh = def.bare ? 0.031 : 0.034;
    const pcbMat = def.bare ? MAT.pcbGreen : MAT.pcbBlack;
    this.B(0.0012, L, 0.031, pcbMat, 0, 0, 0.0155, g);
    this.B(0.0013, L * 0.93, 0.0032, MAT.gold, 0, 0, 0.0016, g);
    if (def.bare) {
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) this.B(0.0011, 0.011, 0.009, MAT.chip, s * 0.0012, -L / 2 + 0.012 + i * 0.0155, 0.016, g);
      const st = this.plane(0.04, 0.012, this.texMat(Tex.textLabel(Cat.brandName(def) + ' ' + def.gb + 'GB', { w: 256, h: 80, size: 30, fg: '#111', bg: '#f1f1f1' }), { transparent: false, depthWrite: true }), g);
      st.rotation.y = -Math.PI / 2; st.position.set(-0.0019, 0.02, 0.025);
    } else {
      const sp = this.colMat(def.color, 0.55, 0.38);
      for (const s of [-1, 1]) {
        const p = this.RB(0.0018, L - 0.002, Hh - 0.004, 0.0008, sp, s * 0.0016, 0, 0.004 + (Hh - 0.004) / 2, g);
        p.castShadow = true;
      }
      const lab = this.plane(0.07, 0.012, this.texMat(Tex.textLabel((Cat.brandName(def) + '  ' + def.mem).toUpperCase(), { w: 512, h: 90, size: 40, fg: def.color === '#e9eaec' ? '#333' : '#e8e8e8' })), g);
      lab.rotation.y = -Math.PI / 2; lab.position.set(-0.0027, -0.01, 0.022);
      if (def.rgb) {
        const rgb = this.B(0.0042, L - 0.008, 0.005, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9a6bff, emissiveIntensity: 1.6, transparent: true, opacity: 0.9 }), 0, 0, Hh + 0.0015, g);
        rgb.name = 'rgb'; rgb.userData.rgb = true;
      }
    }
    return g;
  },

  // ------------------------------------------------------------ GPU
  gpu(def, inst) {
    const g = new THREE.Group();
    const L = def.len, T = (def.slots || 2.2) * 0.0203, Hc = 0.125;
    this.B(L - 0.012, 0.0016, 0.108, MAT.pcbBlack, (L - 0.012) / 2 + 0.004, 0, 0.056, g);
    this.B(0.089, 0.0017, 0.009, MAT.gold, 0.0565, 0, -0.0045, g);
    const shroudMat = this.colMat(def.shroud || '#202226', 0.45, 0.4);
    const sh = this.RB(L, T - 0.004, Hc, 0.006, shroudMat, L / 2, -(T - 0.004) / 2 - 0.002, Hc / 2, g);
    sh.castShadow = true;
    const accMat = this.colMat(def.accent || '#5b6068', 0.6, 0.35);
    this.B(L * 0.92, 0.003, 0.004, accMat, L / 2, -T * 0.5, Hc + 0.0005, g);
    this.B(L * 0.5, 0.0035, 0.004, accMat, L * 0.62, -T + 0.003, Hc * 0.08, g);
    const bp = this.B(L - 0.004, 0.0024, 0.118, MAT.steelBlack, L / 2, 0.0021, Hc / 2 - 0.002, g);
    bp.castShadow = true;
    const bt = this.plane(L * 0.55, 0.02, this.texMat(Tex.textLabel(def.chip === 'nvidia' ? 'GEFORCE RTX' : def.chip === 'amd' ? 'RADEON' : 'ARC', { w: 512, h: 72, size: 44, fg: '#d6d8db' })), g);
    bt.rotation.x = -Math.PI / 2; bt.position.set(L * 0.55, 0.0034, 0.07);
    const side = this.plane(L * 0.42, 0.018, this.texMat(Tex.textLabel(Cat.brandName(def).toUpperCase(), { w: 512, h: 72, size: 46, fg: '#e8e8e8' })), g);
    side.position.set(L * 0.45, -T / 2, Hc + 0.0011);
    const nf = def.fans || 2;
    const fr = nf === 3 ? Math.min(0.046, (L - 0.03) / 6.3) : Math.min(0.05, (L - 0.03) / 4.3);
    g.userData.rotors = [];
    for (let i = 0; i < nf; i++) {
      const fx = 0.018 + fr + i * ((L - 0.036 - 2 * fr) / Math.max(1, nf - 1));
      const f = this.fan(null, { size: fr * 2.05, depth: 0.012, frame: def.shroud || '#202226', color: '#121315', blades: 9 });
      f.rotation.x = Math.PI / 2;
      f.position.set(nf === 1 ? L / 2 : fx, -T + 0.004, Hc / 2 - 0.002);
      g.add(f);
      g.userData.rotors.push(f.getObjectByName('rotor'));
    }
    const br = this.B(0.0012, T + 0.012, 0.12, MAT.steel, -0.0006, -(T + 0.012) / 2 + 0.008, 0.062, g);
    br.castShadow = true;
    for (let i = 0; i < 3; i++) this.B(0.002, 0.007, 0.017, MAT.black, -0.0016, -0.012, 0.02 + i * 0.024, g);
    this.B(0.002, 0.007, 0.012, MAT.black, -0.0016, -0.012, 0.094, g);
    // Stromanschlüsse an der Oberkante (+z)
    const pg = new THREE.Group(); pg.name = 'pwrSockets'; g.add(pg);
    const nSock = def.pin16 ? 1 : (def.pcie8 || 0);
    g.userData.pwrPts = [];
    for (let i = 0; i < nSock; i++) {
      const w = def.pin16 ? 0.019 : 0.019;
      const px = L * 0.7 + i * 0.022 - (nSock - 1) * 0.011;
      const s = this.B(w, def.pin16 ? 0.006 : 0.0086, 0.012, MAT.black, px, -0.012, Hc - 0.004, pg);
      this.role(s, 'port_gpuPwr');
      g.userData.pwrPts.push(new THREE.Vector3(px, -0.012, Hc + 0.004));
    }
    const dust = this.B(L * 0.96, 0.001, Hc * 0.95, MAT.dust.clone(), L / 2, -T - 0.001, Hc / 2, g, { noShadow: true });
    dust.name = 'dust';
    return g;
  },

  // ------------------------------------------------------------ Netzteil
  psuLabelTex(def) {
    return Tex.label('psu' + def.id, 512, 300, (g, w, h) => {
      g.fillStyle = '#e9e9e6'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#111'; g.font = '700 44px Chakra Petch, Arial'; g.fillText(Cat.brandName(def) || 'POWER', 24, 62);
      g.font = '600 30px Inter, Arial'; g.fillText(def.name, 24, 108);
      g.font = '22px JetBrains Mono, monospace'; g.fillStyle = '#333';
      const rows = [['+3.3V', '20A'], ['+5V', '20A'], ['+12V', Math.round((def.real || def.watt) / 12) + 'A'], ['-12V', '0.3A'], ['+5Vsb', '3A']];
      rows.forEach((r, i) => { g.fillText(r[0], 24 + i * 96, 168); g.fillText(r[1], 24 + i * 96, 198); });
      g.fillStyle = '#111'; g.font = '700 34px Inter, Arial'; g.fillText((def.real ? def.watt : def.watt) + ' W  ·  ' + def.eff, 24, 258);
    });
  },
  psu(def, inst) {
    const g = new THREE.Group();
    const L = def.len || 0.14;
    const body = this.RB(0.15, 0.086, L, 0.003, MAT.steelBlack, 0, 0, 0, g);
    body.castShadow = true;
    const lab = this.plane(0.11, 0.064, this.texMat(this.psuLabelTex(def), { transparent: false, depthWrite: true }), g);
    lab.rotation.y = -Math.PI / 2; lab.position.set(-0.0752, 0, 0);
    const grill = this.C(0.058, 0.002, this.texMat(Tex.meshFront('#1b1c1f'), { transparent: false, depthWrite: true }), 0, -0.0432, 0.005, 'y', g, 32);
    grill.castShadow = false;
    this.B(0.14, 0.078, 0.002, this.texMat(Tex.meshFront('#202124'), { transparent: false, depthWrite: true }), -0.004, 0, -L / 2 - 0.0005, g);
    const iec = this.B(0.03, 0.024, 0.006, MAT.black, 0.045, -0.016, -L / 2 - 0.002, g);
    this.role(iec, 'iec');
    const sw = new THREE.Group(); sw.name = 'switch'; sw.position.set(0.045, 0.018, -L / 2 - 0.003); g.add(sw);
    this.B(0.014, 0.022, 0.004, MAT.black, 0, 0, 0, sw);
    const rocker = this.B(0.011, 0.018, 0.004, MAT.plasticGrey, 0, 0, -0.002, sw); rocker.name = 'rocker';
    this.role(sw, 'psuSwitch');
    if (def.modular) for (let i = 0; i < 6; i++) this.B(0.018, 0.008, 0.002, MAT.black, -0.05 + (i % 3) * 0.03, -0.015 + Math.floor(i / 3) * 0.02, L / 2 + 0.0005, g);
    else this.C(0.012, 0.012, MAT.cable, 0.03, 0.01, L / 2 + 0.006, 'z', g, 12);
    const dust = this.B(0.13, 0.001, L * 0.9, MAT.dust.clone(), 0, -0.0442, 0, g, { noShadow: true }); dust.name = 'dust';
    return g;
  },

  // ------------------------------------------------------------ Laufwerke
  storage(def, inst) {
    const g = new THREE.Group();
    if (def.type === 'm2') {
      this.B(0.08, 0.022, 0.0012, MAT.pcbBlack, 0.04, 0, 0.0006, g);
      this.B(0.004, 0.02, 0.0013, MAT.gold, 0.002, 0, 0.0006, g);
      this.B(0.012, 0.012, 0.0016, MAT.chip, 0.018, 0, 0.002, g);
      this.B(0.014, 0.014, 0.0016, MAT.chip, 0.04, 0, 0.002, g);
      this.B(0.014, 0.014, 0.0016, MAT.chip, 0.06, 0, 0.002, g);
      const lab = this.plane(0.062, 0.02, this.texMat(Tex.textLabel(Cat.fullName(def).split('(')[0].trim(), { w: 512, h: 160, size: 40, fg: '#eaeaea', bg: def.brand === 'samsung' ? '#1a1a1c' : def.brand === 'wd' ? '#222' : '#2a2d33' }), { transparent: false, depthWrite: true }), g);
      lab.position.set(0.042, 0, 0.0029);
    } else if (def.type === 'sata') {
      const b = this.RB(0.07, 0.007, 0.1, 0.0015, this.colMat(def.brand === 'crucial' ? '#5b6168' : '#1c1d20', 0.6, 0.4), 0, 0, 0, g);
      b.castShadow = true;
      const lab = this.plane(0.06, 0.08, this.texMat(Tex.textLabel(Cat.brandName(def) + '\n' + def.name.split('(')[0].trim(), { w: 256, h: 340, size: 30, fg: '#eee' })), g);
      lab.rotation.x = -Math.PI / 2; lab.position.y = 0.0037;
      this.B(0.008, 0.004, 0.003, MAT.black, -0.016, 0, -0.051, g);
      this.B(0.016, 0.004, 0.003, MAT.black, 0.004, 0, -0.051, g);
      g.userData.ports = { data: new THREE.Vector3(-0.016, 0, -0.053), power: new THREE.Vector3(0.004, 0, -0.053) };
    } else {
      this.B(0.102, 0.02, 0.147, MAT.alu, 0, 0.003, 0, g);
      this.B(0.1, 0.006, 0.145, MAT.pcbGreen, 0, -0.01, 0, g);
      const lab = this.plane(0.085, 0.11, this.texMat(Tex.textLabel(Cat.brandName(def).toUpperCase() + '\n' + def.name.split('(')[0].trim(), { w: 256, h: 330, size: 28, fg: '#111', bg: '#f0efe9' }), { transparent: false, depthWrite: true }), g);
      lab.rotation.x = -Math.PI / 2; lab.position.set(0, 0.0131, 0.008);
      this.B(0.008, 0.005, 0.004, MAT.black, -0.02, -0.006, -0.0745, g);
      this.B(0.016, 0.005, 0.004, MAT.black, 0.004, -0.006, -0.0745, g);
      g.userData.ports = { data: new THREE.Vector3(-0.02, -0.006, -0.077), power: new THREE.Vector3(0.004, -0.006, -0.077) };
    }
    return g;
  },

  // ------------------------------------------------------------ CPU-Kühler
  cooler(def, inst) {
    const g = new THREE.Group();
    const finMat = this.colMat(def.color || '#c9ced3', 0.85, 0.35);
    g.userData.rotors = [];
    g.userData.screwPts = [];
    if (def.type === 'aio') {
      // Pumpe auf der CPU, Schläuche, Radiator oben im Gehäuse mit Lüftern
      const dark = this.colMat('#1b1c1f', 0.4, 0.45);
      this.B(0.05, 0.05, 0.004, MAT.copper, 0, 0, 0.002, g);
      const pump = this.RB(0.064, 0.064, 0.036, 0.008, dark, 0, 0, 0.022, g); pump.castShadow = true;
      const top = this.plane(0.05, 0.05, this.texMat(Tex.textLabel(Cat.brandName(def).toUpperCase(), { w: 256, h: 256, size: 38, fg: '#d8dde2', bg: '#141518' }), { transparent: false, depthWrite: true }), g);
      top.position.z = 0.0405;
      if (def.rgb) {
        const ring = this.C(0.03, 0.003, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8f5cff, emissiveIntensity: 1.8 }), 0, 0, 0.041, 'z', g, 28);
        ring.name = 'rgb'; ring.userData.rgb = true;
      }
      for (const fx of [-0.013, 0.013]) this.C(0.0055, 0.012, MAT.steelDark, fx, 0.034, 0.024, 'y', g, 12);
      const len = def.rad === 240 ? 0.275 : 0.395;
      const rx = -0.057 + len / 2, ry = 0.052, rz = 0.1055;
      const radMat = new THREE.MeshStandardMaterial({ map: Tex.label('radfins', 512, 64, (c, w, hh) => {
        c.fillStyle = '#202226'; c.fillRect(0, 0, w, hh);
        c.fillStyle = '#34373c'; for (let x = 0; x < w; x += 4) c.fillRect(x, 0, 2, hh);
      }), metalness: 0.6, roughness: 0.5 });
      const rad = this.B(len - 0.04, 0.027, 0.12, radMat, rx, ry, rz, g); rad.castShadow = true;
      for (const ex of [-1, 1]) this.B(0.022, 0.032, 0.124, dark, rx + ex * (len / 2 - 0.011), ry, rz, g);
      const nF = def.rad === 240 ? 2 : 3;
      for (let i = 0; i < nF; i++) {
        const f = this.fan(def, { color: '#18191c', frame: '#18191c' });
        f.rotation.x = -Math.PI / 2;
        f.position.set(rx + (i - (nF - 1) / 2) * 0.12, ry - 0.0135 - 0.0128, rz);
        g.add(f);
        g.userData.rotors.push(f.getObjectByName('rotor'));
      }
      for (const fx of [-0.013, 0.013]) {
        const tube = this.cable([[fx, 0.04, 0.024], [fx, 0.07, 0.05], [-0.03 + fx * 0.5, 0.05, 0.085 + fx * 2], [rx - len / 2 + 0.01, ry - 0.005, rz + fx * 2.3]], 0.0058, MAT.rubber);
        g.add(tube);
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.userData.screwPts.push({ p: new THREE.Vector3(sx * 0.036, sy * 0.036, 0.009), n: new THREE.Vector3(0, 0, 1), kind: 'spring' });
      const dust = this.B(len - 0.035, 0.029, 0.123, MAT.dust.clone(), rx, ry - 0.001, rz, g, { noShadow: true });
      dust.name = 'dust';
    } else if (def.type === 'stock') {
      const r = def.id === 'cool_laminar' ? 0.045 : 0.046;
      this.C(0.016, 0.008, MAT.copper, 0, 0, 0.004, 'z', g, 20);
      const fins = this.C(r, def.h - 0.02, this.colMat('#8d9399', 0.8, 0.4), 0, 0, 0.008 + (def.h - 0.02) / 2, 'z', g, 32);
      fins.castShadow = true;
      const shroud = this.C(r + 0.002, 0.012, MAT.black, 0, 0, def.h - 0.006, 'z', g, 32);
      shroud.castShadow = true;
      const f = this.fan(null, { size: r * 1.85, depth: 0.012, frame: '#111214', color: '#111214', blades: 7 });
      f.position.z = def.h - 0.004; g.add(f);
      g.userData.rotors.push(f.getObjectByName('rotor'));
      const lab = this.plane(r * 0.6, r * 0.6, this.texMat(Tex.textLabel(Cat.brandName(def), { w: 256, h: 256, size: 54, fg: '#e33', bg: '#111214' }), { transparent: false, depthWrite: true }), f.getObjectByName('rotor'));
      lab.position.z = 0.0065;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.userData.screwPts.push({ p: new THREE.Vector3(sx * 0.037, sy * 0.037, 0.012), n: new THREE.Vector3(0, 0, 1), kind: 'spring' });
    } else {
      const dual = def.type === 'dual';
      const h = def.h;
      this.B(0.042, 0.042, 0.006, MAT.copper, 0, 0, 0.003, g);
      this.B(0.05, 0.05, 0.008, MAT.steelBlack, 0, 0, 0.01, g);
      const stacks = dual ? [-0.033, 0.033] : [0];
      const sw = dual ? 0.042 : 0.052;
      const z0 = 0.04, z1 = h - 0.005;
      const nFins = Math.round((z1 - z0) / 0.0021);
      const finGeo = this.box(sw, 0.125, 0.0004);
      for (const sx of stacks) {
        const inst2 = new THREE.InstancedMesh(finGeo, finMat, nFins);
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < nFins; i++) { m4.makeTranslation(sx, 0, z0 + i * (z1 - z0) / (nFins - 1)); inst2.setMatrixAt(i, m4); }
        inst2.castShadow = true; inst2.receiveShadow = true; g.add(inst2);
        this.B(sw + 0.002, 0.127, 0.004, this.colMat(def.id === 'cool_nhd15g2' ? '#cfd3d6' : '#232427', 0.7, 0.35), sx, 0, h - 0.002, g);
        for (const py of [-0.04, -0.015, 0.015, 0.04]) {
          const hp = this.C(0.003, h - 0.012, MAT.copper, sx, py, 0.006 + (h - 0.012) / 2, 'z', g, 10);
          hp.castShadow = true;
        }
      }
      const fanX = dual ? 0 : sw / 2 + 0.0135;
      const f = this.fan(def, { frame: def.fanFrame || (def.fanColor || '#18191c'), color: def.fanColor || '#18191c' });
      f.rotation.y = -Math.PI / 2;
      f.position.set(fanX, 0, z0 + (z1 - z0) / 2 + 0.002);
      g.add(f);
      g.userData.rotors.push(f.getObjectByName('rotor'));
      if (dual) {
        const f2 = this.fan(def, { frame: def.fanFrame || (def.fanColor || '#18191c'), color: def.fanColor || '#18191c' });
        f2.rotation.y = -Math.PI / 2; f2.position.set(0.033 + sw / 2 + 0.0135, 0, z0 + (z1 - z0) / 2 + 0.002); g.add(f2);
        g.userData.rotors.push(f2.getObjectByName('rotor'));
      }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.userData.screwPts.push({ p: new THREE.Vector3(sx * 0.031, sy * 0.031, 0.016), n: new THREE.Vector3(0, 0, 1), kind: 'spring' });
      const dust = this.B(dual ? 0.12 : 0.056, 0.128, h - 0.04, MAT.dust.clone(), 0, 0, z0 + (h - 0.04) / 2, g, { noShadow: true });
      dust.name = 'dust'; dust.scale.set(1.02, 1.02, 1);
    }
    return g;
  },

  // ------------------------------------------------------------ CMOS-Batterie
  cmos() {
    const g = new THREE.Group();
    this.C(0.01, 0.0032, MAT.alu, 0, 0, 0.0028, 'z', g, 24);
    const l = this.plane(0.012, 0.006, this.texMat(Tex.textLabel('CR2032', { w: 256, h: 128, size: 60, fg: '#333' })), g);
    l.position.z = 0.0045;
    return g;
  },

  // ------------------------------------------------------------ Mainboard
  mbLayout(def) {
    const Hmb = def.form === 'mATX' ? 0.244 : 0.305;
    const P2 = (a, b) => new THREE.Vector2(a / 1000, Hmb - b / 1000);
    const atx = def.form !== 'mATX';
    const L = {
      Hmb, W: 0.244,
      cpu: P2(95, 72),
      ram: [148, 157, 170, 179].slice(0, def.ramSlots || 4).map(a => P2(a, 86.5)),
      gpu: P2(0, 168),
      m2: [P2(60, 140), P2(60, 200)].slice(0, def.m2 || 1),
      cmos: P2(166, 192),
      atx24: P2(236, 110), eps8: P2(23, 8), cpuFan: P2(128, 9),
      fanF0: P2(238, 58), fanF1: P2(238, 72), fanR: P2(48, 9),
      sata: atx ? [P2(238, 246), P2(238, 258)] : [P2(238, 206), P2(238, 218)],
      fpanel: P2(214, (atx ? 305 : 244) - 10),
      leds: P2(226, 52), qcode: P2(222, 30), argb: P2(238, 44),
      screws: atx
        ? [[6, 6], [122, 6], [236, 6], [6, 158], [124, 158], [236, 160], [6, 299], [122, 299], [236, 299]].map(p => P2(p[0], p[1]))
        : [[6, 6], [122, 6], [236, 6], [6, 238], [122, 238], [236, 238]].map(p => P2(p[0], p[1])),
    };
    return L;
  },
  mb(def, inst) {
    const g = new THREE.Group();
    const L = this.mbLayout(def);
    g.userData.layout = L;
    const pcbTex = Tex.pcb(def.pcb || 'black', U.hash(def.id) % 50);
    const pcbMat = new THREE.MeshStandardMaterial({ map: pcbTex, metalness: 0.15, roughness: 0.5 });
    const pcb = this.B(L.W, L.Hmb, 0.0016, pcbMat, L.W / 2, L.Hmb / 2, -0.0008, g);
    pcb.castShadow = true;
    const sink = this.colMat(def.sink || '#3b3f45', 0.75, 0.35);
    const acc = this.colMat(def.accent || '#9aa1a8', 0.8, 0.3);
    const io = this.B(0.03, 0.15, 0.038, sink, 0.016, L.Hmb - 0.082, 0.019, g); io.castShadow = true;
    this.B(0.031, 0.06, 0.004, acc, 0.016, L.Hmb - 0.05, 0.039, g);
    const v1 = this.B(0.02, 0.09, 0.028, sink, 0.044, L.Hmb - 0.076, 0.014, g); v1.castShadow = true;
    const v2 = this.B(0.075, 0.02, 0.024, sink, 0.095, L.Hmb - 0.026, 0.012, g); v2.castShadow = true;
    this.B(0.075, 0.003, 0.0035, acc, 0.095, L.Hmb - 0.016, 0.0245, g);
    // Rückseite I/O (sichtbar hinten)
    for (let i = 0; i < 6; i++) this.B(0.002, 0.014, 0.008, i % 2 ? MAT.steel : MAT.black, -0.0005, L.Hmb - 0.03 - i * 0.02, 0.012 + (i % 3) * 0.009, g);
    // Kondensatoren (VRM)
    g.userData.caps = [];
    for (let i = 0; i < 4; i++) {
      const c = this.C(0.0035, 0.008, MAT.cap, 0.058 + i * 0.009, L.Hmb - 0.128, 0.004, 'z', g, 12);
      g.userData.caps.push(c);
    }
    // Sockel
    const sock = new THREE.Group(); sock.name = 'socket'; sock.position.set(L.cpu.x, L.cpu.y, 0); g.add(sock);
    const pk = (SOCKET[def.socket] || SOCKET.AM5).pkg;
    const sp = SOCKET[def.socket] || SOCKET.AM5;
    if (sp.pga) {
      this.B(0.05, 0.05, 0.006, MAT.nylon, 0, 0, 0.003, sock);
    } else {
      this.B(pk[0] + 0.012, pk[1] + 0.016, 0.004, MAT.black, 0, 0, 0.002, sock);
      const lp = new THREE.Group(); lp.name = 'loadplate'; lp.position.set(0, pk[1] / 2 + 0.008, 0.0045); sock.add(lp);
      const fw = pk[0] + 0.01, fh = pk[1] + 0.012;
      this.B(fw, 0.004, 0.0008, MAT.steel, 0, -0.002, 0, lp);
      this.B(fw, 0.004, 0.0008, MAT.steel, 0, -fh + 0.002, 0, lp);
      this.B(0.004, fh, 0.0008, MAT.steel, -fw / 2 + 0.002, -fh / 2, 0, lp);
      this.B(0.004, fh, 0.0008, MAT.steel, fw / 2 - 0.002, -fh / 2, 0, lp);
    }
    // Hebel
    const lev = new THREE.Group(); lev.name = 'lever'; lev.position.set(pk[0] / 2 + 0.009, -pk[1] / 2 - 0.008, 0.004); sock.add(lev);
    const rod = this.C(0.0012, 0.058, MAT.steel, 0, 0.029, 0, 'y', lev, 8);
    this.C(0.0012, 0.008, MAT.steel, -0.004, 0.058, 0, 'x', lev, 8);
    this.B(0.012, 0.064, 0.012, MAT.hit, 0, 0.03, 0, lev);
    this.role(lev, 'lever');
    // Zielflächen für CPU und Kühler (nur aktiv, wenn man das passende Teil hält)
    this.role(this.B(0.056, 0.056, 0.014, MAT.hit, L.cpu.x, L.cpu.y, 0.007, g), 'slot_cpu');
    this.role(this.B(0.12, 0.13, 0.16, MAT.hit, L.cpu.x, L.cpu.y, 0.085, g), 'slot_cooler');
    // Halterung für Kühler (Bohrungen als Rahmen)
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) this.C(0.0035, 0.0012, MAT.steelDark, L.cpu.x + sx * 0.031, L.cpu.y + sy * 0.031, 0.0006, 'z', g, 12);
    // RAM-Slots
    L.ram.forEach((p, i) => {
      this.B(0.0068, 0.142, 0.0078, i % 2 ? MAT.slot : this.colMat('#6c7076', 0.2, 0.5), p.x, p.y, 0.0039, g);
      const lt = new THREE.Group(); lt.name = 'latch_ram' + i; lt.position.set(p.x, p.y + 0.0712, 0.002); g.add(lt);
      this.B(0.0066, 0.006, 0.011, MAT.plasticGrey, 0, 0.002, 0.0055, lt);
      this.B(0.012, 0.012, 0.016, MAT.hit, 0, 0.003, 0.007, lt);
      this.role(lt, 'latch_ram' + i);
      const tgt = this.B(0.008, 0.134, 0.034, MAT.hit, p.x, p.y, 0.022, g);
      this.role(tgt, 'slot_ram' + i);
    });
    // PCIe
    const pcie = this.B(0.089, 0.0076, 0.011, MAT.steel, L.gpu.x + 0.0565, L.gpu.y, 0.0055, g);
    pcie.castShadow = true;
    const pl = new THREE.Group(); pl.name = 'latch_pcie'; pl.position.set(L.gpu.x + 0.104, L.gpu.y, 0.004); g.add(pl);
    this.B(0.009, 0.0068, 0.008, MAT.plasticGrey, 0.004, 0, 0.004, pl);
    this.B(0.016, 0.014, 0.016, MAT.hit, 0.005, 0, 0.006, pl);
    this.role(pl, 'latch_pcie');
    const gtgt = this.B(0.2, 0.05, 0.12, MAT.hit, L.gpu.x + 0.11, L.gpu.y - 0.022, 0.07, g);
    this.role(gtgt, 'slot_gpu');
    if (def.form !== 'mATX') this.B(0.025, 0.0062, 0.008, MAT.slot, 0.03, L.Hmb - 0.232, 0.004, g);
    // M.2
    L.m2.forEach((p, i) => {
      this.B(0.0045, 0.024, 0.004, MAT.black, p.x - 0.002, p.y, 0.002, g);
      this.C(0.0022, 0.0035, MAT.gold, p.x + 0.0805, p.y, 0.0018, 'z', g, 10);
      const tgt = this.B(0.084, 0.026, 0.008, MAT.hit, p.x + 0.042, p.y, 0.004, g);
      this.role(tgt, 'slot_m2_' + i);
    });
    const chip = this.B(0.045, 0.04, 0.012, sink, 0.192, L.Hmb - (def.form === 'mATX' ? 0.2 : 0.245), 0.006, g); chip.castShadow = true;
    this.B(0.03, 0.006, 0.0025, acc, 0.192, L.Hmb - (def.form === 'mATX' ? 0.2 : 0.245), 0.0125, g);
    // CMOS-Halter
    this.C(0.0112, 0.0018, MAT.black, L.cmos.x, L.cmos.y, 0.0009, 'z', g, 24);
    const ct = this.B(0.026, 0.026, 0.01, MAT.hit, L.cmos.x, L.cmos.y, 0.004, g);
    this.role(ct, 'slot_cmos');
    // Anschlüsse
    const port = (key, w, h, d, p) => { const m = this.B(w, h, d, MAT.nylon, p.x, p.y, d / 2, g); this.role(m, 'port_' + key); return m; };
    port('atx24', 0.0105, 0.052, 0.016, L.atx24);
    port('eps8', 0.0186, 0.0088, 0.013, L.eps8);
    port('cpuFan', 0.0105, 0.005, 0.007, L.cpuFan);
    port('fan_f0', 0.0105, 0.005, 0.007, L.fanF0);
    port('fan_f1', 0.0105, 0.005, 0.007, L.fanF1);
    port('fan_r', 0.0105, 0.005, 0.007, L.fanR);
    L.sata.forEach((p, i) => { const m = this.B(0.008, 0.0075, 0.012, MAT.black, p.x, p.y, 0.006, g); this.role(m, 'port_sataD' + i); });
    const fp = this.B(0.013, 0.0065, 0.007, MAT.black, L.fpanel.x, L.fpanel.y, 0.0035, g); this.role(fp, 'port_fpanel');
    const ar = this.B(0.0085, 0.0045, 0.007, this.colMat('#e8e4d8', 0, 0.6), L.argb.x, L.argb.y, 0.0035, g); this.role(ar, 'port_argb');
    // Debug-LEDs / Q-Code
    g.userData.leds = {};
    if (def.debug === 'leds' || def.debug === 'qcode') {
      ['cpu', 'dram', 'vga', 'boot'].forEach((k, i) => {
        const m = this.B(0.0028, 0.0018, 0.0012, MAT.ledOff, L.leds.x, L.leds.y - i * 0.0045, 0.0006, g, { noShadow: true });
        g.userData.leds[k] = m;
      });
      const lt = this.plane(0.012, 0.018, this.texMat(Tex.textLabel('CPU\nDRAM\nVGA\nBOOT', { w: 128, h: 192, size: 26, fg: '#cfd3d6', align: 'left' })), g);
      lt.position.set(L.leds.x + 0.0085, L.leds.y - 0.007, 0.0004);
    }
    if (def.debug === 'qcode') {
      const c = Tex.canvas(128, 64);
      const t = Tex.tex(c, { clamp: true });
      const q = this.plane(0.012, 0.006, new THREE.MeshBasicMaterial({ map: t }), g);
      q.position.set(L.qcode.x, L.qcode.y, 0.0035);
      this.B(0.014, 0.008, 0.003, MAT.black, L.qcode.x, L.qcode.y, 0.0015, g);
      g.userData.qcode = { canvas: c, tex: t };
    }
    // Aufdruck
    const name = this.plane(0.08, 0.016, this.texMat(Tex.textLabel(def.name.split(' ').slice(0, 3).join(' '), { w: 512, h: 100, size: 46, fg: '#d9dde1' })), g);
    name.position.set(0.15, L.Hmb - (def.form === 'mATX' ? 0.228 : 0.28), 0.0004);
    // Schraubpunkte
    g.userData.screwPts = L.screws.map(p => ({ p: new THREE.Vector3(p.x, p.y, 0.0022), n: new THREE.Vector3(0, 0, 1) }));
    // Ankerpunkte
    this.anchor(g, 'anchor_cpu', L.cpu.x, L.cpu.y, 0.0045);
    this.anchor(g, 'anchor_cooler', L.cpu.x, L.cpu.y, 0.0095);
    L.ram.forEach((p, i) => this.anchor(g, 'anchor_ram' + i, p.x, p.y, 0.0045));
    this.anchor(g, 'anchor_gpu', L.gpu.x, L.gpu.y, 0.011);
    L.m2.forEach((p, i) => this.anchor(g, 'anchor_m2_' + i, p.x, p.y, 0.002));
    this.anchor(g, 'anchor_cmos', L.cmos.x, L.cmos.y, 0);
    return g;
  },
  setLeds(mbObj, state) {
    const leds = mbObj.userData.leds || {};
    for (const k in leds) leds[k].material = state && state[k] ? (state[k] === 'green' ? MAT.ledGreen : MAT.ledAmber) : MAT.ledOff;
  },
  setQcode(mbObj, code) {
    const q = mbObj.userData.qcode; if (!q) return;
    const g = q.canvas.getContext('2d');
    g.fillStyle = '#070707'; g.fillRect(0, 0, 128, 64);
    if (code) { g.fillStyle = '#ff3a2a'; g.font = '700 50px JetBrains Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(code, 64, 34); }
    q.tex.needsUpdate = true;
  },

  // ------------------------------------------------------------ Gehäuse
  pcCase(def) {
    const g = new THREE.Group();
    const { W, H, D } = CASE_DIM;
    const white = def.color === 'white';
    const st = white ? MAT.steelWhite : MAT.steelBlack;
    const inner = white ? this.colMat('#d7d9dc', 0.3, 0.5) : this.colMat('#16171a', 0.5, 0.5);
    // Rechte Seite (Trägerseite außen)
    this.B(0.0015, H, D, st, W / 2 - 0.00075, H / 2, 0, g).userData.paint = 'side';
    // Mainboard-Träger innen
    const tray = this.B(0.0015, H - 0.03, D - 0.06, inner, CASE_DIM.TRAY_X + 0.004, H / 2 + 0.005, -0.01, g);
    tray.castShadow = false;
    for (const gz of [0.045, 0.045]) this.B(0.002, 0.08, 0.018, MAT.rubber, CASE_DIM.TRAY_X + 0.003, 0.32, gz, g);
    this.B(0.002, 0.014, 0.08, MAT.rubber, CASE_DIM.TRAY_X + 0.003, 0.125, -0.02, g);
    // Deckel & Boden
    const top = this.B(W, 0.002, D, st, 0, H - 0.001, 0, g); top.userData.paint = 'top';
    const topMesh = this.B(W * 0.7, 0.0005, D * 0.6, this.texMat(Tex.meshFront(white ? '#d9dadd' : '#202226'), { transparent: false, depthWrite: true }), 0, H + 0.0003, -0.02, g);
    topMesh.castShadow = false; topMesh.userData.paint = 'top'; topMesh.userData.paintTex = true;
    this.B(W, 0.002, D, st, 0, 0.001, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.B(0.04, 0.012, 0.03, MAT.rubber, sx * 0.08, -0.006, sz * 0.18, g);
    // Front
    const fstyle = def.front || 'mesh';
    const frontTex = fstyle === 'plain' ? null : Tex.meshFront(white ? '#e8e9eb' : '#1a1b1e');
    const front = this.B(W, H, 0.014, frontTex ? this.texMat(frontTex, { transparent: false, depthWrite: true, roughness: 0.7 }) : st, 0, H / 2, D / 2 - 0.007, g);
    front.castShadow = true; front.userData.paint = 'front'; front.userData.paintTex = !!frontTex;
    this.B(W + 0.002, 0.012, 0.016, st, 0, H - 0.006, D / 2 - 0.007, g).userData.paint = 'front';
    this.B(W + 0.002, 0.012, 0.016, st, 0, 0.006, D / 2 - 0.007, g).userData.paint = 'front';
    const brand = this.plane(0.06, 0.012, this.texMat(Tex.textLabel(Cat.brandName(def).toUpperCase(), { w: 512, h: 100, size: 56, fg: white ? '#4a4c50' : '#c9cdd2' })), g);
    brand.position.set(0, 0.03, D / 2 + 0.0012);
    // Power-Knopf oben vorne
    const pb = new THREE.Group(); pb.name = 'powerButton'; pb.position.set(0.04, H + 0.001, D / 2 - 0.035); g.add(pb);
    this.C(0.0065, 0.004, MAT.steelDark, 0, 0.002, 0, 'y', pb, 20);
    const ring = this.C(0.0072, 0.001, MAT.ledOff, 0, 0.0035, 0, 'y', pb, 20); ring.name = 'pwrLed';
    this.B(0.025, 0.012, 0.025, MAT.hit, 0, 0.004, 0, pb);
    this.role(pb, 'powerButton');
    for (let i = 0; i < 2; i++) this.B(0.009, 0.002, 0.004, MAT.black, -0.02 + i * 0.014, H + 0.001, D / 2 - 0.035, g);
    // Rückwand
    const rz = -D / 2 + 0.00075;
    this.B(W, 0.17, 0.0015, st, 0, H - 0.085, rz, g);
    this.B(0.07, 0.2, 0.0015, st, -0.08, 0.2, rz, g);
    this.B(0.035, 0.2, 0.0015, st, 0.098, 0.2, rz, g);
    for (let i = 0; i < 7; i++) {
      const sy = CASE_DIM.MB_TOP - 0.168 + 0.009 - i * 0.0203;
      if (sy < 0.115) break;
      const cv = this.B(0.105, 0.017, 0.0012, st, 0.025, sy - 0.01, rz - 0.001, g);
      cv.name = 'slotcover' + i;
    }
    this.B(W, 0.016, 0.0015, st, 0, 0.108, rz, g);
    // Netzteil-Rahmen unten hinten
    this.B(0.004, 0.1, 0.17, inner, -0.08, 0.052, -0.14, g);
    // Laufwerkskäfig
    const cage = new THREE.Group(); cage.name = 'cage'; g.add(cage);
    for (const cx of [-0.073, 0.058]) this.B(0.0015, 0.1, 0.15, st, cx, 0.052, 0.135, cage);
    for (const cy of [0.009, 0.054, 0.099]) this.B(0.132, 0.0015, 0.15, st, -0.0075, cy, 0.135, cage);
    // Linkes Seitenteil (Glas)
    const panel = new THREE.Group(); panel.name = 'panelL'; g.add(panel);
    if (def.glass) {
      const gl = this.B(0.004, H - 0.006, D - 0.006, MAT.glass, -W / 2 + 0.002, H / 2, 0, panel, { noShadow: true });
      gl.castShadow = false; gl.renderOrder = 2;
    } else {
      this.B(0.0015, H, D, st, -W / 2 + 0.00075, H / 2, 0, panel).userData.paint = 'frame';
    }
    for (const yy of [0.004, H - 0.004]) this.B(0.005, 0.008, D, st, -W / 2 + 0.0025, yy, 0, panel).userData.paint = 'frame';
    for (const zz of [-D / 2 + 0.004, D / 2 - 0.004]) this.B(0.005, H, 0.008, st, -W / 2 + 0.0025, H / 2, zz, panel).userData.paint = 'frame';
    this.B(0.01, H, 0.03, MAT.hit, -W / 2, H / 2, 0, panel);
    this.role(panel, 'panel');
    // Ankerpunkte
    this.anchor(g, 'anchor_psu', 0, 0.052, -D / 2 + 0.003);
    this.anchor(g, 'anchor_drive0', -0.008, 0.0225, 0.135);
    this.anchor(g, 'anchor_drive1', -0.008, 0.0675, 0.135);
    this.anchor(g, 'anchor_fan_f0', 0, 0.205, D / 2 - 0.028, Math.PI);
    this.anchor(g, 'anchor_fan_f1', 0, 0.335, D / 2 - 0.028, Math.PI);
    this.anchor(g, 'anchor_fan_r', -0.022, 0.372, -D / 2 + 0.0145, Math.PI);
    this.anchor(g, 'anchor_led', -0.095, H - 0.012, 0.01);
    // Schraubpunkte im Gehäuse (Position + Blickrichtung des Kopfes)
    const v = (x, y, z) => new THREE.Vector3(x, y, z);
    g.userData.screwSets = {
      panel: [{ p: v(-W / 2 + 0.008, 0.11, -D / 2 - 0.002), n: v(0, 0, -1), kind: 'thumb' }, { p: v(-W / 2 + 0.008, 0.36, -D / 2 - 0.002), n: v(0, 0, -1), kind: 'thumb' }],
      psu: [[-0.064, 0.014], [0.064, 0.014], [-0.064, 0.09], [0.064, 0.09]].map(a => ({ p: v(a[0], a[1], -D / 2 - 0.0012), n: v(0, 0, -1), kind: 'black' })),
      gpu: [0, 1].map(i => ({ p: v(-0.032, CASE_DIM.MB_TOP - 0.168 + 0.008 - i * 0.0203, -D / 2 - 0.0012), n: v(0, 0, -1), kind: 'black' })),
      drive0: [0.1, 0.17].map(z => ({ p: v(-0.075, 0.0225, z), n: v(-1, 0, 0), kind: 'normal' })),
      drive1: [0.1, 0.17].map(z => ({ p: v(-0.075, 0.0675, z), n: v(-1, 0, 0), kind: 'normal' })),
    };
    return g;
  },

  ledStrip(def) {
    const g = new THREE.Group();
    this.B(0.01, 0.006, 0.36, MAT.black, 0, 0, 0, g);
    const lm = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, emissive: 0x6a4cff, emissiveIntensity: 1.4, roughness: 0.3, transparent: true, opacity: 0.95 });
    const dif = this.B(0.007, 0.003, 0.354, lm, 0, -0.0045, 0, g, { noShadow: true }); dif.userData.rgb = true;
    this.B(0.008, 0.006, 0.012, this.colMat('#e8e4d8', 0, 0.6), 0, 0, -0.186, g);
    g.userData.port = new THREE.Vector3(0, 0, -0.194);
    return g;
  },

  // ------------------------------------------------------------ allgemeine Vorschau eines Teils
  part(def, inst) {
    switch (def.cat) {
      case 'cpu': return this.cpu(def, inst);
      case 'ram': return this.ram(def, inst);
      case 'gpu': return this.gpu(def, inst);
      case 'psu': return this.psu(def, inst);
      case 'storage': return this.storage(def, inst);
      case 'cooler': return this.cooler(def, inst);
      case 'fan': return this.fan(def);
      case 'mb': return this.mb(def, inst);
      case 'case': return this.pcCase(def);
      case 'cmos': return this.cmos();
      case 'led': return this.ledStrip(def);
      case 'furn': if (typeof Staff !== 'undefined' && Staff.furnModel) return Staff.furnModel(def); return new THREE.Group();
      default: {
        const g = new THREE.Group();
        this.RB(0.08, 0.05, 0.03, 0.004, this.colMat(def.cat === 'tool' ? '#d9822b' : '#3d6fb3', 0.2, 0.5), 0, 0, 0, g);
        return g;
      }
    }
  },

  // ------------------------------------------------------------ Requisiten
  cardboardBox(w, h, d, label, sub) {
    const g = new THREE.Group();
    const mat = label ? new THREE.MeshStandardMaterial({ map: Tex.cardboard(label, sub), roughness: 0.92 }) : MAT.cardboard;
    const sideMat = MAT.cardboard;
    const m = new THREE.Mesh(this.box(w, h, d), [sideMat, sideMat, sideMat, sideMat, mat, sideMat]);
    m.position.y = h / 2; m.castShadow = true; m.receiveShadow = true; g.add(m);
    this.B(w * 0.18, 0.0015, d + 0.002, this.colMat('#d6be82', 0.1, 0.4), 0, h + 0.0006, 0, g, { noShadow: true });
    return g;
  },
  monitor(w) {
    w = w || 0.6;
    const g = new THREE.Group();
    const hgt = w * 0.5625;
    this.RB(0.22, 0.012, 0.16, 0.004, MAT.blackGloss, 0, 0.006, 0, g);
    this.B(0.04, 0.2, 0.02, MAT.black, 0, 0.11, -0.03, g);
    const frame = this.RB(w + 0.02, hgt + 0.02, 0.03, 0.004, MAT.black, 0, 0.2 + hgt / 2, -0.02, g);
    frame.castShadow = true;
    const scr = new THREE.Mesh(this.geo('scr' + w, () => new THREE.PlaneGeometry(w, hgt)), MAT.screenOff);
    scr.position.set(0, 0.2 + hgt / 2, -0.0045); g.add(scr);
    g.userData.screen = scr;
    const led = this.B(0.004, 0.002, 0.002, MAT.ledWhite, w / 2 - 0.02, 0.2 - 0.004, -0.005, g, { noShadow: true });
    g.userData.led = led;
    return g;
  },
  keyboard() {
    const g = new THREE.Group();
    this.RB(0.44, 0.018, 0.135, 0.004, MAT.black, 0, 0.009, 0, g);
    const keys = this.plane(0.42, 0.12, this.texMat(Tex.label('keys', 512, 160, (c, w, h) => {
      c.fillStyle = '#18191b'; c.fillRect(0, 0, w, h);
      for (let r = 0; r < 5; r++) for (let k = 0; k < 18; k++) { c.fillStyle = '#2b2d31'; c.fillRect(6 + k * 28, 6 + r * 30, 24, 26); }
    }), { transparent: false, depthWrite: true }), g);
    keys.rotation.x = -Math.PI / 2; keys.position.y = 0.0185;
    return g;
  },
  mouse() {
    const g = new THREE.Group();
    const m = this.RB(0.062, 0.035, 0.11, 0.015, MAT.black, 0, 0.0175, 0, g);
    m.scale.y = 0.8;
    return g;
  },
};
