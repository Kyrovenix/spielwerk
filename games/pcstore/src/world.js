'use strict';
// =====================================================================
//  Welt: Garage, Möbel, Licht, Ablageplätze, Interaktionen
// =====================================================================
const World = {
  scene: null,
  iaMeshes: [],     // Meshes, die der Spieler anvisieren kann
  colliders: [],    // {x0,x1,z0,z1}
  spots: {},        // Ablageplätze
  carry: [],        // tragbare Objekte (Pakete, PCs)
  screens: {},
  lights: {},
  shelfGroup: null,

  init(scene) {
    this.scene = scene;
    const M = Models;
    const root = new THREE.Group(); root.name = 'garage'; scene.add(root);
    this.root = root;

    // ---------------- Boden & Außenbereich
    const floorMat = new THREE.MeshStandardMaterial({ map: Tex.concrete(), bumpMap: Tex.concreteBump(), bumpScale: 0.6, roughness: 0.86, metalness: 0.02 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
    const grassMat = new THREE.MeshStandardMaterial({ map: Tex.grass(), roughness: 1 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), grassMat);
    grass.rotation.x = -Math.PI / 2; grass.position.set(0, -0.01, 20); grass.receiveShadow = true; root.add(grass);
    const asphMat = new THREE.MeshStandardMaterial({ map: Tex.asphalt(), roughness: 0.95 });
    const drive = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 7), asphMat);
    drive.rotation.x = -Math.PI / 2; drive.position.set(0, -0.004, 6.5); drive.receiveShadow = true; root.add(drive);
    const street = new THREE.Mesh(new THREE.PlaneGeometry(80, 7), new THREE.MeshStandardMaterial({ map: Tex.asphalt(), color: 0x9a9a9a, roughness: 0.95 }));
    street.rotation.x = -Math.PI / 2; street.position.set(0, -0.006, 13.5); street.receiveShadow = true; root.add(street);
    for (let i = -6; i <= 6; i++) M.B(1.6, 0.005, 0.15, M.colMat('#e9e6da', 0, 0.8), i * 4, 0.0, 13.5, root, { noShadow: true });

    // ---------------- Wände
    const wallMat = new THREE.MeshStandardMaterial({ map: Tex.plaster('#d8d2c6'), roughness: 0.92 });
    const lowMat = new THREE.MeshStandardMaterial({ map: Tex.plaster('#6f7d74'), roughness: 0.85 });
    const brickMat = new THREE.MeshStandardMaterial({ map: Tex.brick(), roughness: 0.95 });
    const wall = (w, h, d, x, y, z, mat) => { const m = M.B(w, h, d, mat || wallMat, x, y, z, root); m.castShadow = true; return m; };
    wall(8.4, 2.9, 0.2, 0, 1.45, -3.1);
    wall(0.2, 2.9, 6.4, -4.1, 1.45, 0);
    this.rightWall = wall(0.2, 2.9, 6.4, 4.1, 1.45, 0);
    wall(2.7, 2.9, 0.2, -2.75, 1.45, 3.1);
    wall(2.7, 2.9, 0.2, 2.75, 1.45, 3.1);
    wall(2.8, 0.6, 0.2, 0, 2.6, 3.1);
    // Sockelfarbe
    M.B(8.0, 1.0, 0.01, lowMat, 0, 0.5, -2.995, root, { noShadow: true });
    M.B(0.01, 1.0, 6.0, lowMat, -3.995, 0.5, 0, root, { noShadow: true });
    this.rightLow = M.B(0.01, 1.0, 6.0, lowMat, 3.995, 0.5, 0, root, { noShadow: true });
    this.mats = { wallMat, lowMat, brickMat };
    M.B(2.6, 1.0, 0.01, lowMat, -2.7, 0.5, 2.995, root, { noShadow: true });
    M.B(2.6, 1.0, 0.01, lowMat, 2.7, 0.5, 2.995, root, { noShadow: true });
    // Außenhaut
    M.B(2.72, 2.95, 0.02, brickMat, -2.76, 1.47, 3.21, root);
    M.B(2.72, 2.95, 0.02, brickMat, 2.76, 1.47, 3.21, root);
    M.B(2.8, 0.62, 0.02, brickMat, 0, 2.62, 3.21, root);
    M.B(0.02, 2.95, 6.6, brickMat, -4.21, 1.47, 0, root);
    this.rightBrick = M.B(0.02, 2.95, 6.6, brickMat, 4.21, 1.47, 0, root);
    M.B(9.0, 0.12, 7.0, M.colMat('#3a3d42', 0.3, 0.7), 0, 2.98, 0, root);
    // Decke
    const ceil = M.B(8.0, 0.05, 6.0, new THREE.MeshStandardMaterial({ map: Tex.plaster('#bdb8ae'), roughness: 0.95 }), 0, 2.88, 0, root);
    ceil.castShadow = false;
    for (let i = -3; i <= 3; i++) M.B(0.12, 0.1, 6.0, M.colMat('#8a7a64', 0.05, 0.8), i * 1.15, 2.81, 0, root);
    // Rolltor oben
    M.B(2.95, 0.32, 0.34, M.colMat('#9ca2a8', 0.7, 0.4), 0, 2.56, 2.82, root);
    for (const sx of [-1, 1]) M.B(0.06, 2.3, 0.08, M.colMat('#8c9298', 0.8, 0.35), sx * 1.43, 1.15, 2.96, root);

    // ---------------- Kollisionen der Wände
    this.colliders.push(
      { x0: -4.3, x1: 4.3, z0: -3.4, z1: -3.0 }, { x0: -4.4, x1: -4.0, z0: -3.4, z1: 3.3 }, { x0: 4.0, x1: 4.4, z0: -3.4, z1: 3.3 },
      { x0: -4.4, x1: -1.4, z0: 3.0, z1: 3.25 }, { x0: 1.4, x1: 4.4, z0: 3.0, z1: 3.25 },
      { x0: -5.4, x1: -5.0, z0: 3.0, z1: 10.0 }, { x0: 5.0, x1: 5.4, z0: 3.0, z1: 10.0 }, { x0: -5.4, x1: 5.4, z0: 9.6, z1: 10.0 },
      { x0: -5.4, x1: -4.2, z0: 3.0, z1: 3.3 }, { x0: 4.2, x1: 5.4, z0: 3.0, z1: 3.3 });
    this.colRight = this.colliders.find(c => c.x0 === 4.0 && c.x1 === 4.4);
    this.colHedgeR = this.colliders.find(c => c.x0 === 5.0 && c.x1 === 5.4);
    this.colStubR = this.colliders.find(c => c.x0 === 4.2 && c.x1 === 5.4);
    this.colFence = this.colliders.find(c => c.z0 === 9.6);

    // ---------------- Licht
    const hemi = new THREE.HemisphereLight(0xdfe8f2, 0x5a5046, 0.4);
    scene.add(hemi); this.lights.hemi = hemi;
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
    sun.position.set(5, 9, 14); sun.target.position.set(0, 0, 0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target); this.lights.sun = sun;
    this.lights.lamps = [];
    for (const lx of [-1.6, 1.6]) {
      const lg = new THREE.Group(); lg.position.set(lx, 2.74, -0.6); root.add(lg);
      M.B(1.3, 0.05, 0.16, M.colMat('#d9dbdd', 0.4, 0.5), 0, 0.03, 0, lg);
      const tube = M.C(0.016, 1.2, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e8, emissiveIntensity: 2.2 }), 0, -0.01, 0, 'x', lg, 12);
      tube.castShadow = false;
      const pl = new THREE.PointLight(0xfff3e0, 5, 0, 2);
      pl.position.set(0, -0.15, 0); lg.add(pl);
      this.lights.lamps.push(pl);
    }
    const lampOverBench = new THREE.PointLight(0xfff3e0, 2.2, 0, 2);
    lampOverBench.position.set(-1.4, 2.5, -2.2); root.add(lampOverBench);

    // ---------------- Werkbank
    const bench = new THREE.Group(); bench.position.set(-1.4, 0, -2.58); root.add(bench);
    const benchTop = M.B(2.1, 0.05, 0.8, MAT.woodTop, 0, 0.875, 0, bench);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.B(0.05, 0.85, 0.05, M.colMat('#3b4a5c', 0.6, 0.45), sx * 1.0, 0.425, sz * 0.36, bench);
    M.B(2.0, 0.03, 0.72, M.colMat('#3b4a5c', 0.6, 0.45), 0, 0.18, 0, bench);
    M.B(2.0, 0.08, 0.04, M.colMat('#3b4a5c', 0.6, 0.45), 0, 0.81, 0.38, bench);
    M.B(1.25, 0.004, 0.62, MAT.mat, 0.35, 0.902, 0.02, bench);
    // Schubladenblock
    const dr = new THREE.Group(); dr.position.set(0.62, 0, 0); bench.add(dr);
    M.B(0.6, 0.62, 0.7, M.colMat('#b9402f', 0.5, 0.45), 0, 0.5, 0, dr);
    for (let i = 0; i < 4; i++) { M.B(0.58, 0.003, 0.005, M.colMat('#4a1c16', 0.3, 0.6), 0, 0.27 + i * 0.15, 0.352, dr); M.B(0.2, 0.012, 0.02, MAT.steel, 0, 0.34 + i * 0.15, 0.36, dr); }
    this.colliders.push({ x0: -2.5, x1: -0.3, z0: -3.0, z1: -2.13 });
    // Lochwand + Werkzeuge
    const peg = M.plane(2.1, 1.05, new THREE.MeshStandardMaterial({ map: Tex.pegboard(), roughness: 0.85 }), root);
    peg.position.set(-1.4, 1.62, -2.985); peg.receiveShadow = true;
    const tools = new THREE.Group(); tools.position.set(-1.4, 1.62, -2.97); root.add(tools);
    const handleCols = ['#d8322b', '#e7a91c', '#2d6cc0', '#2e9a58', '#d8322b'];
    for (let i = 0; i < 5; i++) {
      const sd = new THREE.Group(); sd.position.set(-0.85 + i * 0.09, 0.1, 0.03); tools.add(sd);
      M.C(0.012, 0.1, M.colMat(handleCols[i], 0.1, 0.4), 0, 0, 0, 'y', sd, 10);
      M.C(0.0035, 0.12 - i * 0.008, MAT.steel, 0, -0.11 + i * 0.004, 0, 'y', sd, 8);
    }
    const pliers = new THREE.Group(); pliers.position.set(-0.3, 0.12, 0.03); tools.add(pliers);
    for (const s of [-1, 1]) { const a = M.B(0.018, 0.17, 0.008, M.colMat('#cc2b26', 0.1, 0.5), s * 0.014, -0.02, 0, pliers); a.rotation.z = s * 0.12; }
    M.B(0.03, 0.06, 0.012, MAT.steel, 0, 0.08, 0, pliers);
    const mm = M.RB(0.09, 0.17, 0.04, 0.008, M.colMat('#f2c018', 0.1, 0.5), 0.05, 0.05, 0.03, tools);
    M.B(0.06, 0.045, 0.002, M.colMat('#9fb29a', 0.1, 0.3), 0.05, 0.09, 0.051, tools);
    this.toolProps = {};
    const pt = M.RB(0.12, 0.08, 0.035, 0.006, M.colMat('#1f2a36', 0.3, 0.5), 0.3, 0.12, 0.025, tools);
    M.B(0.07, 0.03, 0.002, M.colMat('#7ee08f', 0.1, 0.3), 0.3, 0.13, 0.043, tools);
    this.toolProps.psutest = pt;
    const pc = M.B(0.1, 0.06, 0.012, MAT.pcbGreen, 0.55, 0.12, 0.02, tools);
    this.toolProps.postcard = pc;
    const dl = new THREE.Group(); dl.position.set(0.78, 0.05, 0.05); tools.add(dl);
    M.RB(0.07, 0.2, 0.06, 0.01, M.colMat('#2f7d3a', 0.2, 0.5), 0, 0, 0, dl);
    M.C(0.012, 0.09, MAT.steel, 0, 0.13, 0.02, 'z', dl, 10);
    this.toolProps.drill = dl;
    // Tischlampe
    const lamp = new THREE.Group(); lamp.position.set(-0.55, 0.9, -2.85); root.add(lamp);
    M.C(0.07, 0.025, MAT.black, 0, 0.012, 0, 'y', lamp, 20);
    const arm1 = M.C(0.008, 0.5, MAT.steel, 0, 0.26, 0.05, 'y', lamp, 8); arm1.rotation.x = 0.35;
    const arm2 = M.C(0.008, 0.42, MAT.steel, -0.12, 0.6, 0.18, 'y', lamp, 8); arm2.rotation.z = 1.05;
    const head = M.mesh(new THREE.ConeGeometry(0.07, 0.12, 20, 1, true), M.colMat('#e3e3df', 0.3, 0.5), -0.32, 0.66, 0.28, lamp);
    head.rotation.z = 0.9; head.material.side = THREE.DoubleSide;
    const spot = new THREE.SpotLight(0xfff2de, 14, 0, 0.75, 0.6, 2);
    spot.position.set(-0.33, 0.62, 0.3); lamp.add(spot);
    spot.target.position.set(-0.5, 0.0, 0.32); lamp.add(spot.target);
    spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0005; spot.shadow.normalBias = 0.01;
    spot.shadow.camera.near = 0.05; spot.shadow.camera.far = 3;
    this.lights.benchSpot = spot;
    // Mehrfachsteckdose
    const ps = new THREE.Group(); ps.position.set(-1.6, 0.905, -2.88); root.add(ps);
    M.RB(0.32, 0.04, 0.06, 0.008, MAT.white, 0, 0.02, 0, ps);
    for (let i = 0; i < 4; i++) M.C(0.012, 0.003, MAT.plasticGrey, -0.12 + i * 0.07, 0.04, 0, 'y', ps, 14);
    M.B(0.02, 0.01, 0.012, MAT.ledRed, 0.145, 0.04, 0, ps);
    this.powerStrip = ps;
    // Werkbank-Monitor
    const mon = M.monitor(0.58); mon.position.set(-2.12, 0.9, -2.74); mon.rotation.y = 0.18; root.add(mon);
    const kb = M.keyboard(); kb.position.set(-2.05, 0.9, -2.33); kb.rotation.y = 0.12; root.add(kb);
    const ms = M.mouse(); ms.position.set(-1.72, 0.9, -2.3); root.add(ms);
    this.screens.bench = this.makeScreen(mon.userData.screen, 640, 360);
    this.benchMonitor = mon;
    // Ablageplatz Werkbank
    this.addSpot('bench', 'bench', -1.08, 0.904, -2.56, Math.PI / 2, ['pc', 'box']);

    // ---------------- Büro-Schreibtisch (links)
    const desk = new THREE.Group(); desk.position.set(-3.6, 0, 0.25); root.add(desk);
    M.B(0.72, 0.04, 1.5, MAT.woodDark, 0, 0.74, 0, desk);
    for (const sz of [-1, 1]) M.B(0.66, 0.72, 0.04, MAT.steelBlack, 0, 0.36, sz * 0.7, desk);
    const om = M.monitor(0.62); om.position.set(-3.88, 0.76, 0.25); om.rotation.y = Math.PI / 2; root.add(om);
    const okb = M.keyboard(); okb.position.set(-3.48, 0.76, 0.25); okb.rotation.y = Math.PI / 2; root.add(okb);
    const oms = M.mouse(); oms.position.set(-3.45, 0.76, 0.72); oms.rotation.y = Math.PI / 2; root.add(oms);
    this.screens.office = this.makeScreen(om.userData.screen, 640, 360);
    this.officeMonitor = om;
    const mug = M.C(0.04, 0.09, M.colMat('#e9a22a', 0.1, 0.5), -3.42, 0.805, -0.3, 'y', root, 18);
    // Büro-PC unter dem Tisch
    const ocase = M.pcCase(CATALOG.case_4000d);
    ocase.position.set(-3.72, 0, 0.82); ocase.rotation.y = Math.PI / 2; root.add(ocase);
    const ofan = M.fan(CATALOG.fan_p12); ofan.position.set(0, 0.25, 0.1); ocase.add(ofan);
    // Stuhl
    const chair = new THREE.Group(); chair.position.set(-2.95, 0, 0.25); chair.rotation.y = -Math.PI / 2; root.add(chair);
    M.RB(0.5, 0.08, 0.48, 0.03, MAT.fabricBlue, 0, 0.48, 0, chair);
    M.RB(0.48, 0.55, 0.07, 0.03, MAT.fabricBlue, 0, 0.82, 0.22, chair);
    M.C(0.025, 0.36, MAT.steel, 0, 0.27, 0, 'y', chair, 10);
    for (let i = 0; i < 5; i++) { const leg = M.B(0.3, 0.025, 0.035, MAT.black, 0, 0.06, 0, chair); leg.rotation.y = i * Math.PI * 2 / 5; leg.position.x = Math.cos(-i * Math.PI * 2 / 5) * 0.14; leg.position.z = Math.sin(-i * Math.PI * 2 / 5) * 0.14; }
    this.colliders.push({ x0: -4.0, x1: -3.22, z0: -0.52, z1: 1.02 }, { x0: -3.25, x1: -2.68, z0: -0.05, z1: 0.55 });

    // ---------------- Lagerregal (rechts)
    const shelf = new THREE.Group(); shelf.position.set(3.68, 0, -0.85); root.add(shelf);
    const postM = M.colMat('#2f5fa0', 0.6, 0.45), boardM = M.colMat('#b8bcc0', 0.6, 0.45);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.B(0.035, 1.95, 0.035, postM, sx * 0.24, 0.975, sz * 0.98, shelf);
    this.shelfLevels = [0.12, 0.58, 1.04, 1.5, 1.92];
    for (const y of this.shelfLevels) M.B(0.5, 0.02, 2.0, boardM, 0, y, 0, shelf);
    this.shelfGroup = new THREE.Group(); shelf.add(this.shelfGroup);
    this.shelf = shelf;
    this.colliders.push({ x0: 3.38, x1: 4.0, z0: -1.9, z1: 0.2 });
    const shelfHit = M.B(0.55, 1.95, 2.0, MAT.hit, 0, 0.975, 0, shelf);
    this.registerIA(shelfHit, { id: 'shelf', prompt: () => (Player.carrying ? (Player.carrying.type === 'ware' ? { e: 'Ware zurücklegen' } : null) : { e: 'Lager ansehen', f: Store.unlocked() ? 'Ware für Kunden entnehmen' : null }), act: k => { if (Player.carrying && Player.carrying.type === 'ware') { if (k === 'e') Store.returnWare(Player.carrying); return; } if (k === 'e') UI.openStorage(); else if (k === 'f' && Store.unlocked()) Store.pickWare(); } });

    // ---------------- Packtisch (hinten rechts)
    const pack = new THREE.Group(); pack.position.set(1.5, 0, -2.62); root.add(pack);
    M.B(1.5, 0.045, 0.72, MAT.woodTop, 0, 0.84, 0, pack);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) M.B(0.045, 0.82, 0.045, MAT.steel, sx * 0.7, 0.41, sz * 0.31, pack);
    M.B(1.4, 0.02, 0.64, MAT.steel, 0, 0.22, 0, pack);
    for (let i = 0; i < 6; i++) M.B(0.6, 0.008, 0.45, MAT.cardboard, -0.35, 0.235 + i * 0.009, 0.05, pack);
    const tape = new THREE.Group(); tape.position.set(0.5, 0.863, -0.2); pack.add(tape);
    M.B(0.14, 0.06, 0.06, M.colMat('#cc3b2b', 0.2, 0.5), 0, 0.03, 0, tape);
    M.C(0.04, 0.05, M.colMat('#c9a45c', 0.1, 0.6), 0, 0.07, 0, 'x', tape, 18);
    const printer = M.RB(0.18, 0.1, 0.16, 0.01, MAT.white, -0.55, 0.91, -0.18, pack);
    const packSign = M.plane(0.8, 0.22, M.texMat(Tex.textLabel('VERSAND', { w: 512, h: 140, size: 84, fg: '#26323d', bg: '#f0c346' }), { transparent: false, depthWrite: true }), root);
    packSign.position.set(1.5, 1.65, -2.985);
    this.addSpot('pack', 'pack', 1.45, 0.865, -2.6, Math.PI / 2, ['pc', 'box']);
    this.colliders.push({ x0: 0.7, x1: 2.3, z0: -3.0, z1: -2.22 });

    // ---------------- Abstellregal für PCs (rechts vorne)
    const st = new THREE.Group(); st.position.set(3.65, 0, 2.07); root.add(st);
    for (const sz of [-1, 1]) M.B(0.5, 0.48, 0.04, M.colMat('#55606b', 0.5, 0.5), 0, 0.24, sz * 0.88, st);
    M.B(0.52, 0.04, 1.8, MAT.woodDark, 0, 0.46, 0, st);
    M.B(0.5, 0.03, 1.76, M.colMat('#55606b', 0.5, 0.5), 0, 0.1, 0, st);
    const stSign = M.plane(0.9, 0.2, M.texMat(Tex.textLabel('WARTEBEREICH', { w: 512, h: 120, size: 60, fg: '#f0f0f0', bg: '#2d3a46' }), { transparent: false, depthWrite: true }), root);
    stSign.position.set(3.985, 1.2, 2.07); stSign.rotation.y = -Math.PI / 2;
    ['stage0', 'stage1', 'stage2'].forEach((id, i) => this.addSpot(id, 'stage', 3.62, 0.48, 1.47 + i * 0.6, 0, ['pc', 'box', 'ware']));
    this.colliders.push({ x0: 3.38, x1: 4.0, z0: 1.17, z1: 2.97 });

    // ---------------- Bodenplätze innen & Lieferzone außen
    [[1.9, 2.45], [2.55, 2.45], [1.9, 1.8], [2.55, 1.8]].forEach((p, i) => this.addSpot('floor' + i, 'floor', p[0], 0, p[1], 0, ['box', 'pc']));
    [[-0.95, 3.75], [0, 3.75], [0.95, 3.75], [-0.95, 4.5], [0, 4.5], [0.95, 4.5]].forEach((p, i) => this.addSpot('drop' + i, 'drop', p[0], 0, p[1], 0, ['box', 'pc']));
    const dropMark = M.plane(3.1, 1.6, M.texMat(Tex.label('dropzone', 512, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(240,195,70,0.85)'; g.lineWidth = 10; g.setLineDash([28, 18]); g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = 'rgba(240,195,70,0.85)'; g.font = '700 40px Chakra Petch, Arial'; g.textAlign = 'center'; g.fillText('LIEFERZONE', w / 2, h - 30);
    })), root);
    dropMark.rotation.x = -Math.PI / 2; dropMark.position.set(0, 0.003, 4.15);

    // ---------------- Elektroschrott
    const bin = new THREE.Group(); bin.position.set(2.75, 0, -2.6); root.add(bin);
    const binM = M.colMat('#3c7a3f', 0.2, 0.6);
    M.B(0.6, 0.04, 0.5, binM, 0, 0.02, 0, bin);
    for (const sx of [-1, 1]) M.B(0.02, 0.6, 0.5, binM, sx * 0.29, 0.3, 0, bin);
    for (const sz of [-1, 1]) M.B(0.6, 0.6, 0.02, binM, 0, 0.3, sz * 0.24, bin);
    const binL = M.plane(0.5, 0.14, M.texMat(Tex.textLabel('ELEKTROSCHROTT', { w: 512, h: 140, size: 54, fg: '#fff', bg: '#2f6a32' }), { transparent: false, depthWrite: true }), bin);
    binL.position.set(0, 0.45, 0.252);
    const binHit = M.B(0.62, 0.65, 0.52, MAT.hit, 0, 0.32, 0, bin);
    this.registerIA(binHit, { id: 'bin', prompt: () => (Player.carrying ? null : { e: 'Elektroschrott & Altteile' }), act: k => { if (k === 'e') UI.openScrap(); } });
    this.colliders.push({ x0: 2.42, x1: 3.08, z0: -2.88, z1: -2.32 });

    // ---------------- Haustür (Feierabend)
    const door = new THREE.Group(); door.position.set(-3.985, 0, -1.9); door.rotation.y = Math.PI / 2; root.add(door);
    M.B(1.02, 2.12, 0.04, M.colMat('#e6e2d8', 0.1, 0.6), 0, 1.06, 0.01, door);
    M.B(0.92, 2.04, 0.05, M.colMat('#8a5d3b', 0.1, 0.55), 0, 1.03, 0.02, door);
    M.C(0.012, 0.12, MAT.steel, 0.36, 1.0, 0.06, 'x', door, 10);
    const doorSign = M.plane(0.5, 0.12, M.texMat(Tex.textLabel('ZUM HAUS', { w: 512, h: 120, size: 64, fg: '#3a2a1c', bg: '#efe8da' }), { transparent: false, depthWrite: true }), door);
    doorSign.position.set(0, 1.65, 0.05);
    const doorHit = M.B(0.95, 2.05, 0.2, MAT.hit, 0, 1.03, 0.05, door);
    this.registerIA(doorHit, { id: 'door', prompt: () => (Player.carrying ? null : { e: 'Feierabend machen (schlafen)' }), act: k => { if (k === 'e') Game.askSleep(); } });

    // ---------------- Kühlschrank, Radio, Sofa, Deko
    const fr = new THREE.Group(); fr.position.set(-3.1, 0, -2.66); root.add(fr);
    M.RB(0.6, 0.88, 0.6, 0.02, M.colMat('#e9ecee', 0.2, 0.4), 0, 0.44, 0, fr);
    M.B(0.02, 0.3, 0.03, MAT.steel, 0.24, 0.62, 0.31, fr);
    this.colliders.push({ x0: -3.42, x1: -2.78, z0: -2.98, z1: -2.34 });
    const radio = new THREE.Group(); radio.position.set(-3.1, 0.88, -2.7); radio.rotation.y = 0.25; root.add(radio);
    M.RB(0.34, 0.18, 0.12, 0.02, M.colMat('#7b2f25', 0.2, 0.5), 0, 0.09, 0, radio);
    M.C(0.05, 0.01, MAT.black, -0.08, 0.09, 0.062, 'z', radio, 20);
    M.B(0.12, 0.05, 0.01, M.colMat('#d8c79c', 0.1, 0.4), 0.08, 0.11, 0.062, radio);
    M.C(0.004, 0.25, MAT.steel, 0.14, 0.3, 0, 'y', radio, 6);
    const radioHit = M.B(0.36, 0.2, 0.15, MAT.hit, 0, 0.1, 0, radio);
    this.registerIA(radioHit, { id: 'radio', prompt: () => (Player.carrying ? null : { e: Sfx.radioOn ? 'Radio ausschalten' : 'Radio einschalten' }), act: k => { if (k === 'e') Sfx.toggleRadio(); } });
    const sofa = new THREE.Group(); sofa.position.set(-3.55, 0, 2.2); sofa.rotation.y = Math.PI / 2; root.add(sofa);
    M.RB(1.7, 0.42, 0.8, 0.05, MAT.fabric, 0, 0.25, 0, sofa);
    M.RB(1.7, 0.45, 0.2, 0.05, MAT.fabric, 0, 0.62, -0.32, sofa);
    for (const sx of [-1, 1]) M.RB(0.18, 0.55, 0.8, 0.05, MAT.fabric, sx * 0.85, 0.35, 0, sofa);
    M.RB(0.42, 0.38, 0.12, 0.05, M.colMat('#c9a227', 0, 0.9), -0.45, 0.6, -0.16, sofa).rotation.x = -0.2;
    this.colliders.push({ x0: -4.0, x1: -3.1, z0: 1.3, z1: 3.05 });
    const ext = new THREE.Group(); ext.position.set(-1.65, 0, 2.85); root.add(ext);
    M.C(0.075, 0.48, M.colMat('#c1121f', 0.3, 0.4), 0, 0.3, 0, 'y', ext, 18);
    M.B(0.05, 0.08, 0.05, MAT.black, 0, 0.58, 0, ext);
    // Poster
    const poster1 = M.plane(0.62, 0.87, new THREE.MeshStandardMaterial({ map: Tex.poster('oc', (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#13233a'); gr.addColorStop(1, '#3a1430'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f0a43a'; g.lineWidth = 6; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w / 2, h * 0.42, 40 + i * 22, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      g.fillStyle = '#f0a43a'; g.font = '700 62px Chakra Petch, Arial'; g.textAlign = 'center'; g.fillText('OVERCLOCK', w / 2, h * 0.7); g.fillText('YOUR DREAMS', w / 2, h * 0.79);
      g.fillStyle = '#c8d3df'; g.font = '24px Inter, Arial'; g.fillText('5,0 GHz sind nur der Anfang', w / 2, h * 0.88);
    }), roughness: 0.6 }), root);
    poster1.position.set(-3.985, 1.75, 2.2); poster1.rotation.y = Math.PI / 2;
    const poster2 = M.plane(0.6, 0.84, new THREE.MeshStandardMaterial({ map: Tex.poster('lan', (g, w, h) => {
      g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6452b'; g.fillRect(0, 0, w, h * 0.32);
      g.fillStyle = '#fff'; g.font = '700 70px Chakra Petch, Arial'; g.textAlign = 'center'; g.fillText('LAN-PARTY', w / 2, h * 0.2);
      g.fillStyle = '#26323d'; g.font = '600 36px Inter, Arial'; g.fillText('Turnhalle Nord', w / 2, h * 0.45); g.fillText('Sa · 18 Uhr', w / 2, h * 0.53);
      g.font = '26px Inter, Arial'; g.fillText('Bring dein eigenes Kabel mit!', w / 2, h * 0.66);
      g.fillStyle = '#26323d'; for (let i = 0; i < 6; i++) g.fillRect(70 + i * 64, h * 0.75, 44, 90);
    }), roughness: 0.6 }), root);
    poster2.position.set(0.55, 1.65, -2.985);
    // Wanduhr
    const clockTexC = Tex.canvas(256, 256);
    this.clock = { canvas: clockTexC, tex: Tex.tex(clockTexC, { clamp: true }), last: -1 };
    const clk = M.C(0.17, 0.035, M.colMat('#2b2d31', 0.4, 0.5), 0.0, 2.25, -2.97, 'z', root, 32);
    const face = M.plane(0.31, 0.31, new THREE.MeshStandardMaterial({ map: this.clock.tex, roughness: 0.4 }), root);
    face.position.set(0.0, 2.25, -2.95);
    // Fenster rechts oben
    const win = M.plane(1.4, 0.55, new THREE.MeshBasicMaterial({ color: 0xbfe0ff }), root);
    win.position.set(3.99, 2.25, -0.75); win.rotation.y = -Math.PI / 2; this.windowMesh = win;
    M.B(0.06, 0.62, 0.05, MAT.white, 3.975, 2.25, -1.47, root); M.B(0.06, 0.62, 0.05, MAT.white, 3.975, 2.25, -0.03, root);
    M.B(0.06, 0.05, 1.5, MAT.white, 3.975, 2.53, -0.75, root); M.B(0.08, 0.05, 1.5, MAT.white, 3.97, 1.97, -0.75, root);

    // ---------------- Umgebung (Häuser, Bäume, Zaun)
    const hc = ['#d9cbb2', '#c9d2d9', '#e3d7c4', '#bfc8b4'];
    for (let i = 0; i < 7; i++) {
      const hx = -24 + i * 8, hz = 21 + (i % 2) * 2;
      const house = new THREE.Group(); house.position.set(hx, 0, hz); root.add(house);
      M.B(6, 4.5, 6, M.colMat(hc[i % 4], 0, 0.9), 0, 2.25, 0, house);
      const roof = M.mesh(new THREE.ConeGeometry(4.8, 2.4, 4), M.colMat('#7c3b2e', 0, 0.85), 0, 5.7, 0, house); roof.rotation.y = Math.PI / 4;
      for (const wx of [-1.6, 1.6]) M.B(1.0, 1.1, 0.05, M.colMat('#5e7d96', 0.3, 0.2), wx, 2.6, -3.01, house);
    }
    for (let i = 0; i < 9; i++) {
      const tx = U.rand(-30, 30), tz = U.rand(17, 32);
      if (Math.abs(tx) < 6) continue;
      const tr = new THREE.Group(); tr.position.set(tx, 0, tz); root.add(tr);
      M.C(0.18, 2.2, M.colMat('#5a4330', 0, 0.9), 0, 1.1, 0, 'y', tr, 8);
      M.mesh(new THREE.SphereGeometry(1.6, 12, 10), M.colMat('#3f6a34', 0, 0.9), 0, 3.2, 0, tr);
    }
    for (const sx of [-1, 1]) {
      const hedge = M.B(0.6, 1.1, 6.6, M.colMat('#3d6331', 0, 0.95), sx * 5.2, 0.55, 6.6, root);
      if (sx === 1) this.hedgeR = hedge;
    }
    const mailbox = new THREE.Group(); mailbox.position.set(2.9, 0, 9.0); root.add(mailbox);
    M.C(0.03, 1.0, MAT.steelDark, 0, 0.5, 0, 'y', mailbox, 8);
    M.RB(0.3, 0.2, 0.4, 0.04, M.colMat('#d4a21c', 0.3, 0.4), 0, 1.08, 0, mailbox);

    scene.fog = new THREE.Fog(0xcfe0ee, 30, 75);
    this.setDayTime(8 * 60);
  },

  makeScreen(mesh, w, h) {
    const c = Tex.canvas(w, h);
    const t = Tex.tex(c, { clamp: true });
    const mat = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
    mesh.material = mat;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); t.needsUpdate = true;
    return { mesh, canvas: c, ctx: g, tex: t, w, h };
  },

  // ------------------------------------------------------------ Interaktion
  registerIA(mesh, ia) {
    mesh.userData.ia = ia;
    mesh.traverse(c => { if (c.isMesh) { c.userData.ia = ia; if (!this.iaMeshes.includes(c)) this.iaMeshes.push(c); } });
  },
  unregisterIA(obj) {
    obj.traverse(c => { const i = this.iaMeshes.indexOf(c); if (i >= 0) this.iaMeshes.splice(i, 1); });
  },

  addSpot(id, kind, x, y, z, rotY, accepts) {
    const M = Models;
    const size = kind === 'drop' || kind === 'floor' ? [0.6, 0.5, 0.6] : [0.55, 0.5, 0.5];
    const hit = M.B(size[0], size[1], size[2], MAT.hit, x, y + size[1] / 2, z, this.root);
    const spot = { id, kind, pos: new THREE.Vector3(x, y, z), rotY, accepts, holds: null, hit };
    this.spots[id] = spot;
    const ghost = M.B(0.5, 0.004, 0.5, new THREE.MeshBasicMaterial({ color: 0x59e39b, transparent: true, opacity: 0.35, depthWrite: false }), x, y + 0.004, z, this.root, { noShadow: true });
    ghost.visible = false; spot.ghost = ghost;
    this.registerIA(hit, {
      id: 'spot:' + id, spot,
      prompt: () => {
        const c = Player.carrying;
        if (!c || spot.holds) return null;
        if (!accepts.includes(c.type)) return null;
        return { e: 'Hier abstellen' };
      },
      act: (k) => { if ((k === 'e' || k === 'f') && Player.carrying && !spot.holds) Player.putDown(spot); },
      onHover: (on) => { ghost.visible = on && !!Player.carrying && !spot.holds; },
    });
    return spot;
  },
  freeSpot(kind) {
    for (const id in this.spots) { const s = this.spots[id]; if (s.kind === kind && !s.holds) return s; }
    return null;
  },
  place(c, spot) {
    if (c.spot) c.spot.holds = null;
    c.spot = spot; spot.holds = c;
    if (c.obj.parent !== this.root) this.root.add(c.obj);
    c.obj.position.copy(spot.pos);
    c.obj.rotation.set(0, spot.rotY + (c.type === 'box' ? 0 : 0), 0);
    c.obj.scale.setScalar(1);
    Bus.emit('placed', c, spot);
  },

  // Tragbares Objekt anlegen
  addCarry(c, spotId) {
    // c: { id, type: 'box'|'pc', obj, data }
    c.id = c.id || U.uid('c');
    this.carry.push(c);
    const ia = {
      id: 'carry:' + c.id, carry: c,
      prompt: () => this.carryPrompt(c),
      act: k => this.carryAct(c, k),
    };
    this.registerIA(c.obj, ia);
    c.ia = ia;
    const spot = spotId ? this.spots[spotId] : null;
    if (spot) this.place(c, spot);
    return c;
  },
  removeCarry(c) {
    const i = this.carry.indexOf(c); if (i >= 0) this.carry.splice(i, 1);
    if (c.spot) c.spot.holds = null;
    c.spot = null;
    this.unregisterIA(c.obj);
    if (c.obj.parent) c.obj.parent.remove(c.obj);
  },
  refreshCarryIA(c) { this.unregisterIA(c.obj); this.registerIA(c.obj, c.ia); },
  carryPrompt(c) {
    if (Player.carrying) return null;
    const sp = c.spot ? c.spot.kind : '';
    if (c.type === 'box') {
      return { e: c.data.kind === 'pc' ? 'Auspacken (' + (c.data.label || 'PC') + ')' : c.data.kind === 'furn' ? 'Auspacken: ' + (c.data.label || 'Möbel') : 'Auspacken: Teile einlagern', f: 'Tragen' };
    }
    if (c.type === 'ware') return { e: 'Ware zurück ins Lager', f: 'Tragen' };
    if (c.type === 'furn') return Staff.furnPrompt(c);
    if (c.type === 'pc') {
      if (sp === 'bench') return { e: 'An der Werkbank arbeiten', f: 'Tragen' };
      if (sp === 'pack') return { e: 'Verpacken & versenden', f: 'Tragen' };
      return { e: 'Auf die Werkbank stellen', f: 'Tragen' };
    }
    return null;
  },
  carryAct(c, k) {
    if (Player.carrying) return;
    if (k === 'f') { Player.pickUp(c); return; }
    if (k !== 'e') return;
    if (c.type === 'box') { Game.unpackBox(c); return; }
    if (c.type === 'ware') { Store.returnWare(c); return; }
    if (c.type === 'furn') { Staff.furnAct(c, k); return; }
    if (c.type === 'pc') {
      const sp = c.spot ? c.spot.kind : '';
      if (sp === 'bench') Workbench.enter(c);
      else if (sp === 'pack') Game.shipPC(c);
      else {
        const b = this.spots.bench;
        if (b.holds) { UI.toast('Die Werkbank ist belegt.', 'warn'); return; }
        this.place(c, b); Sfx.play('thud');
      }
    }
  },

  // ------------------------------------------------------------ Lager-Regal füllen
  refreshShelf() {
    if (typeof Store !== 'undefined' && Store.refreshShelf) setTimeout(() => Store.refreshShelf(), 0);
    const g = this.shelfGroup; if (!g) return;
    while (g.children.length) g.remove(g.children[0]);
    const inv = Game.inventoryList ? Game.inventoryList() : [];
    const byCat = {};
    for (const p of inv) { const d = CATALOG[p.def]; if (!d) continue; (byCat[d.cat] = byCat[d.cat] || []).push(p); }
    const colors = { cpu: '#2b5fa8', mb: '#3b3f45', ram: '#7d2bd1', gpu: '#1e1f22', storage: '#2d8f6a', psu: '#2a2a2a', cooler: '#a8adb3', fan: '#202224', case: '#b08455', cmos: '#d8d8d8' };
    const sizes = { cpu: [0.12, 0.05, 0.12], mb: [0.3, 0.07, 0.3], ram: [0.16, 0.04, 0.06], gpu: [0.35, 0.09, 0.16], storage: [0.12, 0.04, 0.1], psu: [0.2, 0.11, 0.18], cooler: [0.16, 0.18, 0.14], fan: [0.14, 0.04, 0.14], case: [0.3, 0.38, 0.46], cmos: [0.06, 0.02, 0.04] };
    const order = ['gpu', 'mb', 'psu', 'cpu', 'ram', 'storage', 'cooler', 'fan', 'cmos'];
    let level = 1, zc = -0.9;
    for (const cat of order) {
      const items = byCat[cat]; if (!items) continue;
      const n = Math.min(items.length, 8);
      const s = sizes[cat];
      for (let i = 0; i < n; i++) {
        if (zc + s[2] > 0.95) { level++; zc = -0.9; if (level >= this.shelfLevels.length) break; }
        const y0 = this.shelfLevels[level] + 0.01;
        const stackH = Math.floor(i / 1) % 1;
        const b = Models.RB(s[0], s[1], s[2], 0.004, Models.colMat(colors[cat], 0.2, 0.6), 0, y0 + s[1] / 2 + stackH * s[1], zc + s[2] / 2, g);
        b.castShadow = true;
        zc += s[2] + 0.02;
      }
      if (level >= this.shelfLevels.length) break;
    }
    // Gehäuse-Kartons auf dem untersten Boden
    const cases = byCat.case || [];
    cases.slice(0, 4).forEach((p, i) => {
      const bx = Models.cardboardBox(0.28, 0.4, 0.44, Cat.brandName(CATALOG[p.def]), 'Gehäuse');
      bx.position.set(0, this.shelfLevels[0] + 0.01, -0.75 + i * 0.48); g.add(bx);
    });
  },

  // ------------------------------------------------------------ Tageszeit
  setDayTime(min) {
    const h = min / 60;
    // Tageslichtkurve: 6–21 Uhr
    let day = 0;
    if (h >= 6 && h <= 21) day = Math.sin(Math.PI * (h - 6) / 15);
    day = U.clamp(day, 0, 1);
    const dusk = U.clamp(1 - Math.abs(h - 19.5) / 1.6, 0, 1) * (h > 17 ? 1 : 0) + U.clamp(1 - Math.abs(h - 6.8) / 1.0, 0, 1) * (h < 9 ? 1 : 0);
    const sun = this.lights.sun;
    sun.intensity = 0.15 + day * 2.6;
    sun.color.setRGB(1, U.lerp(0.95, 0.7, dusk), U.lerp(0.88, 0.5, dusk));
    const ang = Math.PI * U.clamp((h - 6) / 15, 0, 1);
    sun.position.set(Math.cos(ang) * 10, 2 + Math.sin(ang) * 9, 13);
    this.lights.hemi.intensity = 0.12 + day * 0.5;
    const sky = new THREE.Color().setRGB(U.lerp(0.04, 0.62, day), U.lerp(0.06, 0.78, day), U.lerp(0.12, 0.93, day));
    if (dusk > 0) sky.lerp(new THREE.Color(0.95, 0.55, 0.35), dusk * 0.55);
    if (this.scene) { this.scene.background = sky; this.scene.fog.color.copy(sky); }
    if (this.windowMesh) this.windowMesh.material.color.copy(sky).multiplyScalar(1.1);
  },
  drawClock(min) {
    const c = this.clock; if (!c) return;
    const m = Math.floor(min);
    if (m === c.last) return; c.last = m;
    const g = c.canvas.getContext('2d'); const w = 256;
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#26323d';
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.save(); g.translate(128, 128); g.rotate(a); g.fillRect(-3, -112, 6, i % 3 ? 14 : 24); g.restore(); }
    const hh = (m / 60) % 12, mm = m % 60;
    const hand = (ang, len, wd, col) => { g.save(); g.translate(128, 128); g.rotate(ang); g.fillStyle = col; g.fillRect(-wd / 2, -len, wd, len + 12); g.restore(); };
    hand(hh / 12 * Math.PI * 2, 62, 9, '#26323d');
    hand(mm / 60 * Math.PI * 2, 92, 6, '#26323d');
    g.fillStyle = '#d6452b'; g.beginPath(); g.arc(128, 128, 7, 0, Math.PI * 2); g.fill();
    c.tex.needsUpdate = true;
  },
  setToolProps(tools) {
    for (const k in this.toolProps) this.toolProps[k].visible = !!tools[k];
  },
  update(dt) {
    if (typeof Game !== 'undefined' && Game.s) this.drawClock(Game.s.time.min);
  },
};
