'use strict';
// =====================================================================
//  Start, Renderer, Hauptschleife, Modi
// =====================================================================
const Main = {
  mode: 'title', renderer: null, scene: null, camera: null, canvas: null, clock: null, puffs: [],

  async start(msg) {
    this.canvas = document.getElementById('view');
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
    r.setSize(innerWidth, innerHeight);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.02, 140);
    this.scene.add(this.camera);
    this.workLight = new THREE.PointLight(0xfff2e2, 0, 3, 2);
    this.workLight.position.set(0.15, 0.2, 0.05);
    this.camera.add(this.workLight);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new TA.RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    msg && msg('Baue Möbel und Werkzeug …', 0.85);
    Models.init();
    World.init(this.scene);
    Player.init(this.camera, this.canvas);
    Workbench.init();
    UI.init();
    Game.init();
    this.setQuality(UI.settings.quality);
    r.shadowMap.enabled = UI.settings.shadows;
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', e => { if (['Space', 'Tab', 'F1', 'F8'].includes(e.code) && this.mode !== 'title') e.preventDefault(); });
    this.clock = new THREE.Clock();
    this.titleT = 0;
    msg && msg('Fertig!', 1);
    const boot = document.getElementById('boot');
    if (boot) { boot.classList.add('gone'); setTimeout(() => boot.remove(), 700); }
    UI.openTitle();
    this.setMode('title');
    this.loop();
  },
  setQuality(q) {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q || 1));
    this.renderer.setSize(innerWidth, innerHeight);
  },
  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    OS.fit();
  },
  setMode(m) {
    this.mode = m;
    document.body.dataset.mode = m;
    if (this.workLight) this.workLight.intensity = m === 'bench' ? 3.2 : 0;
    UI.updateCrosshair && UI.updateCrosshair();
    if (m !== 'fp') UI.setPrompt && UI.setPrompt(null);
  },
  dustPuff(point, color) {
    const n = 60;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = point.x; pos[i * 3 + 1] = point.y; pos[i * 3 + 2] = point.z; vel.push(new THREE.Vector3(U.rand(-1, 1), U.rand(-0.2, 1), U.rand(-1, 1)).multiplyScalar(U.rand(0.1, 0.45))); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: color ? new THREE.Color(color) : 0xb0a690, size: 0.012, transparent: true, opacity: 0.85, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.puffs.push({ pts, vel, t: 0 });
  },
  updatePuffs(dt) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]; p.t += dt;
      const a = p.pts.geometry.attributes.position;
      for (let k = 0; k < p.vel.length; k++) { a.array[k * 3] += p.vel[k].x * dt; a.array[k * 3 + 1] += p.vel[k].y * dt; a.array[k * 3 + 2] += p.vel[k].z * dt; p.vel[k].multiplyScalar(0.97); }
      a.needsUpdate = true;
      p.pts.material.opacity = Math.max(0, 0.85 * (1 - p.t / 1.8));
      if (p.t > 1.8) { this.scene.remove(p.pts); p.pts.geometry.dispose(); p.pts.material.dispose(); this.puffs.splice(i, 1); }
    }
  },
  loop() {
    requestAnimationFrame(() => this.loop());
    this.frame(Math.min(0.05, this.clock.getDelta()));
  },
  // Ein Bild weiterrechnen (auch zum Testen ohne Animationsschleife nutzbar)
  step(n, dt) { for (let i = 0; i < (n || 1); i++) this.frame(dt || 0.05); },
  frame(dt) {
    try {
      Tween.update(dt);
      if (this.mode === 'title') {
        this.titleT += dt;
        const a = -0.5 + Math.sin(this.titleT * 0.12) * 0.35;
        this.camera.position.set(2.6 + Math.sin(this.titleT * 0.1) * 0.4, 1.7, 2.2);
        this.camera.rotation.set(-0.12, 0.65 + a * 0.4, 0, 'YXZ');
        if (Game.s == null) World.setDayTime(9.5 * 60);
      }
      const paused = UI.modalOpen() || this.mode === 'title';
      if (Game.s && !paused) {
        Game.update(dt);
        if (typeof Store !== 'undefined') Store.update(dt);
        if (typeof Staff !== 'undefined' && Staff.update) Staff.update(dt);
      }
      if (this.mode === 'fp') Player.update(dt);
      Workbench.update(dt);
      if (Game.s) OS.tick(paused ? 0 : dt);
      for (const k in Game.views) Game.views[k].update(dt);
      World.update(dt);
      this.updatePuffs(dt);
    } catch (e) { const k = String(e && e.message); this._errs = this._errs || {}; if (!this._errs[k]) { this._errs[k] = 1; console.error(e); } }
    this.renderer.render(this.scene, this.camera);
  },
};

window.Main = Main;
