// The hangar: a 3D construction view with orbit camera, part catalogue, placement preview
// (green = fits, red = does not), selection, moving, duplicating, turning, painting,
// symmetry, undo/redo and the live numbers of the design (mass, centre of gravity, lift,
// thrust, stability). Economy rules come from the host (main.js) through `host`.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PART, PARTS, CATS, TECH_BY } from './parts.js';
import { Design, partMatrix, tpoint, mirrorPlacement, trailingEdge } from './design.js';
import { analyze } from './physics.js';
import { buildPart, buildAircraft, applyTransform, ghostify, setGhost, highlight, unhighlight, PALETTE, partColor, renderIcons } from './models.js';
import { esc, fmt, fmtCr, fmtKg, fmtSpeed, fmtDur, ICON } from './ui.js';
import { TEMPLATES, buildTemplate } from './templates.js';
import { qaxis, qmul, q4 } from './math.js';

const V3 = THREE.Vector3;
const STEP90 = Math.PI / 2, STEP15 = Math.PI / 12;

export class Editor {
  constructor({ renderer, root, host, sound }) {
    this.renderer = renderer; this.root = root; this.host = host; this.sound = sound;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
    this.cam = { target: new V3(0, 0.5, 1.5), yaw: 0.75, pitch: 0.32, dist: 14, want: null };
    this.cam.want = { target: this.cam.target.clone(), yaw: this.cam.yaw, pitch: this.cam.pitch, dist: this.cam.dist };
    this.design = new Design();
    this.tool = 'select'; // select | place | move
    this.placeType = null;
    this.rot = [0, 0, 0, 1];
    this.sym = true;
    this.autoCtl = true;
    this.grid = 0.05;
    this.sel = null;
    this.paintColor = PALETTE[3];
    this.hoverPart = null;
    this.res = null;
    this.ray = new THREE.Raycaster();
    this.ptr = new THREE.Vector2();
    this.dirty = true;
    this.statsT = 0;
    this.group = null; // group being moved or duplicated
    this.ac = new AbortController();
    this.buildScene();
    this.buildUI();
    this.bindInput();
    this.load(this.design);
  }

  // ---------- scene ----------
  buildScene() {
    const s = this.scene;
    // soft reflections for glass and metal
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    s.environment = this.env;
    s.background = new THREE.Color('#1a2230');
    s.fog = new THREE.Fog('#1a2230', 60, 160);
    const hemi = new THREE.HemisphereLight('#dfe9f7', '#3a3226', 1.05);
    s.add(hemi);
    const key = new THREE.DirectionalLight('#fff3e0', 2.6);
    key.position.set(14, 22, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 70;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    s.add(key);
    const fill = new THREE.DirectionalLight('#9cc2ff', 0.7);
    fill.position.set(-12, 8, -14);
    s.add(fill);
    // light from below for the underside view
    this.underLight = new THREE.DirectionalLight('#e3ecf7', 0);
    this.underLight.position.set(6, -14, 4);
    s.add(this.underLight);
    this.hemi = hemi;
    // hangar floor with painted lines
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#525b66'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`; x.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 6, 2 + Math.random() * 6); }
    x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(128, 128), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    this.floor = floor;
    // yellow work area marking
    const mark = new THREE.Mesh(new THREE.RingGeometry(9.6, 9.8, 96), new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.55 }));
    mark.rotation.x = -Math.PI / 2; mark.position.y = 0.01;
    this.mark = mark;
    s.add(mark);
    // hangar walls with ribs and windows
    const hall = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: '#3b4654', roughness: 0.9 });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#2a323d', roughness: 0.7, metalness: 0.4 });
    const winMat = new THREE.MeshStandardMaterial({ color: '#9fc7ef', emissive: '#7fb2e6', emissiveIntensity: 0.55, roughness: 0.3 });
    const W = 64, H = 22;
    for (const [px, pz, ry] of [[0, -W / 2, 0], [-W / 2, 0, Math.PI / 2], [W / 2, 0, -Math.PI / 2]]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat);
      w.position.set(px, H / 2, pz); w.rotation.y = ry;
      hall.add(w);
      for (let i = -3; i <= 3; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.4), winMat);
        win.position.set(px + (ry ? 0 : i * 8.5), 15, pz + (ry ? i * 8.5 * (ry > 0 ? 1 : -1) : 0));
        win.rotation.y = ry;
        win.position.add(new V3(Math.sin(ry) * 0.05, 0, Math.cos(ry) * 0.05));
        hall.add(win);
      }
    }
    for (let i = -4; i <= 4; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, W), ribMat);
      rib.position.set(i * 8, H - 0.5, 0);
      hall.add(rib);
      for (const sx of [-1, 1]) { const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, H, 0.6), ribMat); col.position.set(sx * (W / 2 - 0.4), H / 2, i * 7.5); hall.add(col); }
    }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshStandardMaterial({ color: '#232a34', roughness: 1 }));
    roof.rotation.x = Math.PI / 2; roof.position.y = H;
    hall.add(roof);
    // hanging lamps
    for (const [lx, lz] of [[-8, -6], [8, -6], [-8, 8], [8, 8]]) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 0.5, 16), new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#fff1c8', emissiveIntensity: 1.2 }));
      lamp.position.set(lx, H - 3, lz);
      hall.add(lamp);
    }
    // tool carts and a workbench for scale
    const bench = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1.2), new THREE.MeshStandardMaterial({ color: '#b5412f', roughness: 0.6 }));
    bench.position.set(-14, 0.5, -10); bench.castShadow = true; bench.receiveShadow = true;
    hall.add(bench);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4, 6), new THREE.MeshStandardMaterial({ color: '#3d6fa5', roughness: 0.7 }));
    shelf.position.set(-W / 2 + 1.2, 2, -8);
    hall.add(shelf);
    s.add(hall);
    // aircraft root and markers
    this.craftRoot = new THREE.Group();
    s.add(this.craftRoot);
    this.markers = new THREE.Group();
    s.add(this.markers);
    const cgM = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 12), new THREE.MeshBasicMaterial({ color: '#ffd23a', depthTest: false }));
    ball.renderOrder = 10;
    cgM.add(ball);
    const half = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 12, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#111', depthTest: false }));
    half.renderOrder = 11;
    cgM.add(half);
    const half2 = half.clone(); half2.rotation.y = Math.PI; half2.rotation.x = Math.PI; cgM.add(half2);
    this.cgMarker = cgM;
    const npM = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 24), new THREE.MeshBasicMaterial({ color: '#4cc3ff', depthTest: false }));
    npM.renderOrder = 10;
    this.npMarker = npM;
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), new THREE.MeshBasicMaterial({ color: '#ffd23a', transparent: true, opacity: 0.6, depthTest: false }));
    stand.renderOrder = 9;
    this.cgStand = stand;
    this.markers.add(cgM, npM, stand);
    this.ghost = new THREE.Group();
    s.add(this.ghost);
  }

  // ---------- UI ----------
  buildUI() {
    const el = document.createElement('div');
    el.className = 'aa-ed';
    el.innerHTML = `
      <div class="aa-ed-top aa-panel">
        <input class="aa-ed-name" id="aa-ed-name" maxlength="40" aria-label="Name des Flugzeugs">
        <div class="aa-ed-money" id="aa-ed-money"></div>
        <div class="aa-ed-tools">
          <button class="aa-ib" data-act="new" title="Neues Flugzeug">${ICON.plus}</button>
          <button class="aa-ib" data-act="templates" title="Vorlagen">${ICON.blueprint}</button>
          <button class="aa-ib" data-act="undo" title="Rückgängig (Strg+Z)">${ICON.undo}</button>
          <button class="aa-ib" data-act="redo" title="Wiederholen (Strg+Y)">${ICON.redo}</button>
          <button class="aa-ib on" data-act="sym" title="Symmetrie (X)">${ICON.mirror}</button>
          <button class="aa-ib on" data-act="autoctl" title="Ruder und Klappen automatisch an neue Flügel bauen">R+</button>
          <span class="aa-sep"></span>
          <button class="aa-ib" data-view="front" title="Vorderansicht (1)">V</button>
          <button class="aa-ib" data-view="side" title="Seitenansicht (2)">S</button>
          <button class="aa-ib" data-view="top" title="Draufsicht (3)">O</button>
          <button class="aa-ib" data-view="back" title="Rückansicht (4)">H</button>
          <button class="aa-ib" data-view="iso" title="Schrägansicht (5)">${ICON.cube}</button>
          <button class="aa-ib" data-view="under" title="Von unten (6)">U</button>
        </div>
        <div class="aa-ed-right">
          <button class="aa-btn" data-act="save">${ICON.save}<span>Speichern</span></button>
          <button class="aa-btn pri" data-act="fly">${ICON.plane}<span>Testflug</span></button>
          <button class="aa-ib" data-act="menu" title="Hangar">${ICON.menu}</button>
        </div>
      </div>
      <div class="aa-ed-cat aa-panel">
        <div class="aa-ed-tabs" id="aa-ed-tabs"></div>
        <div class="aa-ed-items" id="aa-ed-items"></div>
      </div>
      <div class="aa-ed-stats aa-panel" id="aa-ed-stats"></div>
      <div class="aa-ed-sel aa-panel" id="aa-ed-sel" hidden></div>
      <div class="aa-ed-place aa-panel" id="aa-ed-place" hidden></div>
      <div class="aa-ed-hint" id="aa-ed-hint"></div>
      <div class="aa-tip" id="aa-ed-tip" hidden></div>`;
    this.root.appendChild(el);
    this.el = el;
    this.$ = (id) => el.querySelector('#' + id);
    this.cat = 'cockpit';
    this.renderTabs();
    const on = (t, ev, f) => t.addEventListener(ev, f, { signal: this.ac.signal });
    on(el, 'click', (e) => this.onClick(e));
    on(this.$('aa-ed-name'), 'input', (e) => { this.design.name = e.target.value.slice(0, 40) || 'Flugzeug'; this.host.changed?.(); });
    on(this.$('aa-ed-name'), 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); });
    on(this.$('aa-ed-items'), 'pointerover', (e) => { const b = e.target.closest('[data-part]'); if (b) this.showTip(b.dataset.part, b); });
    on(this.$('aa-ed-items'), 'pointerout', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest?.('[data-part]')) this.$('aa-ed-tip').hidden = true; });
  }

  renderTabs() {
    this.$('aa-ed-tabs').innerHTML = CATS.map((c) => `<button class="${c.id === this.cat ? 'on' : ''}" data-cat="${c.id}">${esc(c.name)}</button>`).join('');
    this.renderItems();
  }

  renderItems() {
    const icons = this.icons || {};
    const list = PARTS.filter((p) => p.cat === this.cat);
    this.$('aa-ed-items').innerHTML = list.map((p) => {
      const ok = this.host.unlocked(p.id);
      const tech = TECH_BY[p.tech];
      const sel = this.tool === 'place' && this.placeType === p.id;
      return `<button class="aa-item${sel ? ' on' : ''}${ok ? '' : ' locked'}" data-part="${p.id}">
        ${icons[p.id] ? `<img src="${icons[p.id]}" alt="">` : '<span class="ph"></span>'}
        <span class="n">${esc(p.name)}</span>
        <span class="m">${ok ? `${this.host.free ? '' : `<b>${fmtCr(p.price)}</b> · `}${fmtKg(p.mass)}` : `${ICON.lock} ${esc(tech ? tech.name : '')}`}</span>
      </button>`;
    }).join('');
  }

  showTip(type, anchor) {
    const T = PART[type], tip = this.$('aa-ed-tip');
    const rows = [['Masse', fmtKg(T.mass)], ['Preis', fmtCr(T.price)]];
    if (T.wing) rows.push(['Spannweite', fmt(T.wing.span, 1) + ' m'], ['Fläche', fmt((T.wing.span * (T.wing.cr + T.wing.ct)) / 2, 1) + ' m²'], ['Belastbar bis', fmt(T.wing.glim, 1) + ' g · ' + fmtSpeed(T.wing.vne)]);
    if (T.engine) rows.push(T.engine.thrust ? ['Schub', fmt(T.engine.thrust / 1000, 1) + ' kN' + (T.engine.ab ? ` (${fmt(T.engine.ab / 1000, 0)} kN Nachbrenner)` : '')] : ['Leistung', fmt(T.engine.power / 1000, 0) + ' kW'], ['Energie', T.engine.fuel === 'battery' ? 'Akku' : 'Treibstoff']);
    if (T.tank) rows.push(['Treibstoff', fmtKg(T.tank.fuel)]);
    if (T.battery) rows.push(['Akku', fmt(T.battery.kwh, 0) + ' kWh']);
    if (T.cargo) rows.push(['Fracht', fmtKg(T.cargo)]);
    if (T.seats) rows.push(['Sitze', T.seats]);
    if (T.gear) rows.push(['Traglast', fmtKg(T.gear.load)]);
    if (T.control) rows.push(['Ausschlag', '±' + T.control.defl + '°']);
    const ok = this.host.unlocked(type);
    tip.innerHTML = `<b>${esc(T.name)}</b><p>${esc(T.desc)}</p><dl>${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(String(b))}</dd>`).join('')}</dl>${ok ? '' : `<p class="bad">Gesperrt: Forschung «${esc(TECH_BY[T.tech]?.name || '')}»</p>`}`;
    tip.hidden = false;
    const r = anchor.getBoundingClientRect(), rr = this.root.getBoundingClientRect();
    tip.style.left = Math.min(rr.width - 290, r.right - rr.left + 8) + 'px';
    tip.style.top = Math.max(8, Math.min(rr.height - tip.offsetHeight - 8, r.top - rr.top)) + 'px';
  }

  ensureIcons() {
    if (this.icons) return;
    try { this.icons = renderIcons(this.renderer, PARTS.map((p) => p.id), 96, this.env); } catch (e) { console.warn(e); this.icons = {}; }
    this.renderItems();
  }

  onClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    this.sound?.play('click');
    if (t.dataset.cat) { this.cat = t.dataset.cat; this.renderTabs(); return; }
    if (t.dataset.part) {
      if (!this.host.unlocked(t.dataset.part)) { this.host.toast(`Noch gesperrt. Erforsche «${TECH_BY[PART[t.dataset.part].tech].name}».`, 'bad'); return; }
      this.startPlace(t.dataset.part);
      return;
    }
    if (t.dataset.view) { this.view(t.dataset.view); return; }
    if (t.dataset.color) { this.applyColor(t.dataset.color, e.shiftKey); return; }
    const a = t.dataset.act;
    if (!a) return;
    if (a === 'undo') this.undo();
    else if (a === 'redo') this.redo();
    else if (a === 'sym') this.toggleSym();
    else if (a === 'autoctl') { this.autoCtl = !this.autoCtl; t.classList.toggle('on', this.autoCtl); this.host.toast(this.autoCtl ? 'Neue Flügel bekommen ihre Ruder automatisch.' : 'Ruder werden nicht mehr automatisch angebaut.'); }
    else if (a === 'new') this.host.confirm('Neues Flugzeug', 'Alle Bauteile dieses Entwurfs werden entfernt. Gespeicherte Flugzeuge bleiben erhalten.', 'Leeren', () => { this.design.remember(); this.design.parts = []; this.select(null); this.rebuild(); });
    else if (a === 'templates') this.host.templates();
    else if (a === 'save') this.host.save();
    else if (a === 'fly') this.host.fly();
    else if (a === 'menu') this.host.menu();
    else if (a === 'delete') this.deleteSel();
    else if (a === 'dup') this.duplicate();
    else if (a === 'move') this.moveSel();
    else if (a === 'rotY' || a === 'rotX' || a === 'rotZ') this.rotate(a, e.shiftKey ? STEP90 : STEP15);
    else if (a === 'nudge') this.nudge(JSON.parse(t.dataset.d));
    else if (a === 'paintall') this.applyColor(this.selColor || this.paintColor, true);
    else if (a === 'cancel') this.setTool('select');
    else if (a === 'grid') { this.grid = this.grid ? 0 : 0.05; this.renderPlaceBar(); }
    else if (a === 'prot') { this.rotPlace(t.dataset.ax, e.shiftKey ? STEP15 : STEP90); }
  }

  // ---------- tools ----------
  setTool(tool) {
    this.tool = tool;
    if (tool !== 'place' && tool !== 'move') { this.clearGhost(); this.placeType = null; this.group = null; this.$('aa-ed-place').hidden = true; }
    this.renderItems();
    this.hint();
  }

  startPlace(type) {
    if (this.tool === 'move') this.cancelMove();
    this.select(null);
    this.tool = 'place';
    this.placeType = type;
    this.rot = [0, 0, 0, 1];
    this.group = null;
    this.makeGhost(type);
    this.renderItems();
    this.renderPlaceBar();
    this.hint();
    this.updatePreview();
  }

  renderPlaceBar() {
    const bar = this.$('aa-ed-place');
    const T = this.group ? PART[this.group.rootType] : PART[this.placeType];
    if (!T) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = `<span class="t">${this.group ? (this.group.dup ? 'Kopie platzieren' : 'Verschieben') : esc(T.name)}</span>
      <button class="aa-btn" data-act="prot" data-ax="y" title="Um die Hochachse drehen (R, mit Shift 15°)">${ICON.rotate}<span>Hochachse</span></button>
      <button class="aa-btn" data-act="prot" data-ax="x" title="Um die Querachse drehen (T, mit Shift 15°)">${ICON.rotate}<span>Querachse</span></button>
      <button class="aa-btn" data-act="prot" data-ax="z" title="Um die Längsachse drehen (E, mit Shift 15°)">${ICON.rotate}<span>Längsachse</span></button>
      <button class="aa-btn${this.grid ? ' on' : ''}" data-act="grid" title="Am 5-cm-Raster ausrichten">Raster</button>
      <button class="aa-btn" data-act="cancel">Fertig</button>`;
  }

  rotPlace(ax, ang) {
    const q = qaxis(q4(), ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0, ang);
    const cur = { x: this.rot[0], y: this.rot[1], z: this.rot[2], w: this.rot[3] };
    const r = qmul(q4(), q, cur);
    this.rot = [r.x, r.y, r.z, r.w];
    this.sound?.play('click');
    this.updatePreview();
  }

  toggleSym() {
    this.sym = !this.sym;
    this.el.querySelector('[data-act="sym"]').classList.toggle('on', this.sym);
    this.host.toast(this.sym ? 'Symmetrie an: Teile abseits der Mitte werden gespiegelt.' : 'Symmetrie aus.');
    this.updatePreview();
  }

  hint() {
    let t = '';
    if (!this.design.parts.length) t = 'Wähle links ein Cockpit oder ein Rumpfteil als erstes Bauteil.';
    else if (this.tool === 'place') t = PART[this.placeType]?.kind === 'control' ? 'Fahre über die Hinterkante eines Flügels oder Leitwerks und klicke. Rechtsklick oder Esc beendet.' : 'Klicke auf eine Fläche des Flugzeugs. Grün: passt, rot: geht nicht. R / T / E dreht, Rechtsklick oder Esc beendet.';
    else if (this.tool === 'move') t = 'Klicke, wo das Teil hin soll. Esc bricht ab.';
    else if (this.sel) t = 'Pfeiltasten und Bild↑/↓ schieben das Teil, Entf entfernt es mit allem, was daran hängt.';
    else t = 'Klicke ein Bauteil an, um es zu bearbeiten. Rechte Maustaste dreht die Ansicht, Mausrad zoomt, mittlere Taste oder Shift + Rechtsklick verschiebt, Taste 6 oder «U» zeigt das Flugzeug von unten.';
    this.$('aa-ed-hint').textContent = t;
  }

  makeGhost(type, group) {
    this.clearGhost();
    const mk = () => {
      if (group) {
        const g = new THREE.Group();
        for (const it of group.items) { const p = buildPart(it.type); g.add(p); p.userData.rel = it.rel; }
        return ghostify(g);
      }
      return ghostify(buildPart(type));
    };
    this.ghostA = mk();
    this.ghostB = mk();
    this.ghost.add(this.ghostA, this.ghostB);
    this.ghostA.visible = this.ghostB.visible = false;
  }
  clearGhost() {
    for (const g of [this.ghostA, this.ghostB]) if (g) this.ghost.remove(g);
    this.ghostA = this.ghostB = null;
  }

  // ---------- selection ----------
  select(id) {
    if (this.sel) for (const pid of this.selIds()) { const g = this.parts.get(pid); if (g) unhighlight(g); }
    this.sel = id && this.design.get(id) ? id : null;
    if (this.sel) for (const pid of this.selIds()) { const g = this.parts.get(pid); if (g) highlight(g, pid === this.sel ? '#ffd23a' : '#ffb340', pid === this.sel ? 0.45 : 0.25); }
    this.renderSel();
    this.hint();
  }
  selIds() {
    const p = this.design.get(this.sel);
    if (!p) return [];
    return p.sym ? [p.id, p.sym] : [p.id];
  }

  renderSel() {
    const box = this.$('aa-ed-sel');
    const p = this.design.get(this.sel);
    if (!p) { box.hidden = true; return; }
    const T = PART[p.type];
    const sub = this.design.subtree(p.id).length - 1;
    const health = this.design.damage?.[p.id];
    this.selColor = partColor(p);
    box.hidden = false;
    box.innerHTML = `
      <div class="hd"><b>${esc(T.name)}</b><span class="dim">${fmtKg(T.mass)} · ${fmtCr(T.price)}${p.sym ? ' · gespiegelt' : ''}${sub ? ` · ${sub} Teile hängen daran` : ''}${health != null && health < 1 ? ` · <span class="bad">${Math.round(health * 100)} % intakt</span>` : ''}</span></div>
      <div class="row">
        <button class="aa-btn" data-act="move" title="Verschieben (M)">${ICON.move}<span>Verschieben</span></button>
        <button class="aa-btn" data-act="dup" title="Duplizieren (Strg+D)">${ICON.copy}<span>Duplizieren</span></button>
        <button class="aa-btn" data-act="rotY" title="15° um die Hochachse, Shift: 90°">${ICON.rotate}<span>Hoch</span></button>
        <button class="aa-btn" data-act="rotX" title="15° um die Querachse, Shift: 90°">${ICON.rotate}<span>Quer</span></button>
        <button class="aa-btn" data-act="rotZ" title="15° um die Längsachse, Shift: 90°">${ICON.rotate}<span>Längs</span></button>
        <button class="aa-btn warnb" data-act="delete" title="Entfernen (Entf)">${ICON.trash}<span>Entfernen</span></button>
      </div>
      <div class="row nudge">
        <span class="dim">Schieben</span>
        <button class="aa-ib" data-act="nudge" data-d="[0,0,-0.05]" title="Nach vorne (↑)">↑</button>
        <button class="aa-ib" data-act="nudge" data-d="[0,0,0.05]" title="Nach hinten (↓)">↓</button>
        <button class="aa-ib" data-act="nudge" data-d="[-0.05,0,0]" title="Nach links (←)">←</button>
        <button class="aa-ib" data-act="nudge" data-d="[0.05,0,0]" title="Nach rechts (→)">→</button>
        <button class="aa-ib" data-act="nudge" data-d="[0,0.05,0]" title="Nach oben (Bild↑)">▲</button>
        <button class="aa-ib" data-act="nudge" data-d="[0,-0.05,0]" title="Nach unten (Bild↓)">▼</button>
      </div>
      <div class="row pal">${PALETTE.map((c) => `<button class="sw${c === this.selColor ? ' on' : ''}" data-color="${c}" style="--c:${c}" title="Farbe (Shift: alle Teile)"></button>`).join('')}
        <label class="sw custom" title="Eigene Farbe"><input type="color" id="aa-ed-col" value="${this.selColor}"></label>
        <button class="aa-btn" data-act="paintall" title="Diese Farbe auf alle Teile">Alle</button></div>`;
    box.querySelector('#aa-ed-col').addEventListener('input', (e) => this.applyColor(e.target.value, false), { signal: this.ac.signal });
  }

  applyColor(c, all) {
    if (!this.sel && !all) return;
    this.design.remember();
    this.design.setColor(this.sel || this.design.root?.id, c, all);
    this.selColor = c;
    this.rebuild(true);
  }

  // ---------- edits ----------
  rebuild(keepSel) {
    const sel = keepSel ? this.sel : null;
    if (this.aircraft) this.craftRoot.remove(this.aircraft);
    this.aircraft = buildAircraft(this.design);
    this.parts = this.aircraft.userData.parts;
    this.craftRoot.add(this.aircraft);
    this.sel = null;
    if (sel && this.design.get(sel)) this.select(sel); else this.renderSel();
    this.dirty = true;
    this.host.changed?.();
    this.hint();
  }

  load(design) {
    this.design = design;
    this.$('aa-ed-name').value = design.name;
    this.select(null);
    this.setTool('select');
    this.rebuild();
    this.updateStats(true);
    this.frameAll(true);
  }

  undo() { if (this.design.doUndo()) { this.rebuild(); this.sound?.play('remove'); } }
  redo() { if (this.design.doRedo()) { this.rebuild(); this.sound?.play('place'); } }

  deleteSel() {
    const p = this.design.get(this.sel);
    if (!p) return;
    const n = this.design.subtree(p.id).length + (p.sym ? this.design.subtree(p.sym).length : 0);
    const go = () => { this.design.remember(); this.design.remove(p.id); this.select(null); this.rebuild(); this.sound?.play('remove'); };
    if (p === this.design.root && this.design.parts.length > 1) this.host.confirm('Ganzes Flugzeug entfernen?', 'Das erste Bauteil trägt alle anderen. Wenn es entfernt wird, ist der Entwurf leer.', 'Alles entfernen', go);
    else if (n > 3) this.host.confirm('Teil entfernen?', `Mit diesem Teil werden ${n} Bauteile entfernt (alles, was daran hängt).`, 'Entfernen', go);
    else go();
  }

  duplicate() {
    const p = this.design.get(this.sel);
    if (!p || p === this.design.root) { this.host.toast('Das erste Bauteil lässt sich nicht duplizieren.'); return; }
    const g = this.design.group(p.id);
    g.dup = true;
    this.beginGroup(g, p);
  }

  moveSel() {
    const p = this.design.get(this.sel);
    if (!p || p === this.design.root) { this.host.toast('Das erste Bauteil bleibt im Ursprung. Verschiebe die anderen Teile.'); return; }
    const g = this.design.group(p.id);
    g.dup = false;
    g.before = this.design.snapshot();
    // the branch (and its mirrored twin) leaves the aircraft while it is carried
    this.design.remember();
    const removed = new Set(this.design.subtree(p.id));
    if (p.sym) for (const x of this.design.subtree(p.sym)) removed.add(x);
    this.design.parts = this.design.parts.filter((x) => !removed.has(x.id));
    for (const x of this.design.parts) if (x.sym && removed.has(x.sym)) x.sym = null;
    this.rebuild();
    this.beginGroup(g, p);
  }

  beginGroup(g, p) {
    this.select(null);
    this.tool = 'move';
    this.group = g;
    this.placeType = g.rootType;
    // keep the rotation of the root part
    this.rot = p.m ? mirrorPlacement(p).q.slice() : p.q.slice();
    this.makeGhost(null, g);
    this.renderPlaceBar();
    this.hint();
    this.updatePreview();
  }

  cancelMove() {
    if (this.tool === 'move' && this.group && !this.group.dup && this.group.before) {
      this.design.parts = JSON.parse(this.group.before);
      this.design.undo.pop();
      this.rebuild();
    }
    this.setTool('select');
  }

  rotate(a, ang) {
    const ax = a === 'rotY' ? [0, 1, 0] : a === 'rotX' ? [1, 0, 0] : [0, 0, 1];
    const q = qaxis(q4(), ax[0], ax[1], ax[2], ang);
    const r = this.design.nudge(this.sel, null, [q.x, q.y, q.z, q.w]);
    if (!r.ok) { this.host.toast(r.reason, 'bad'); this.sound?.play('error'); return; }
    this.rebuild(true);
    this.sound?.play('click');
  }

  nudge(d) {
    if (!this.sel) return;
    const r = this.design.nudge(this.sel, d, null);
    if (!r.ok) { this.host.toast(r.reason, 'bad'); this.sound?.play('error'); return; }
    this.rebuild(true);
  }

  // ---------- placement ----------
  pick(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ptr.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ptr, this.camera);
    if (!this.aircraft) return null;
    const hits = this.ray.intersectObject(this.aircraft, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.partId) o = o.parent;
      if (!o) continue;
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new V3(0, 1, 0);
      // into design space (the aircraft root only moves up)
      const inv = new THREE.Matrix4().copy(this.aircraft.matrixWorld).invert();
      const p = h.point.clone().applyMatrix4(inv);
      return { id: o.userData.partId, point: [p.x, p.y, p.z], normal: [n.x, n.y, n.z] };
    }
    return null;
  }

  updatePreview() {
    if ((this.tool !== 'place' && this.tool !== 'move') || !this.ghostA) return;
    const hit = this.lastHit;
    const type = this.placeType;
    let res;
    if (this.group) {
      const r0 = this.design.place(type, hit, this.rot, { sym: false, grid: this.grid });
      if (r0 && r0.p) {
        const gp = this.design.placeGroup(this.group, r0, this.sym, null);
        res = { ...r0, gp, valid: !!r0.valid && gp.valid, reason: gp.reason || r0.reason };
      } else res = r0;
    } else res = this.design.place(type, hit, this.rot, { sym: this.sym, grid: this.grid });
    this.res = res;
    const show = !!res && !!res.p && (!!hit || !this.design.parts.length);
    this.ghostA.visible = show;
    this.ghostB.visible = false;
    if (!show) { this.tipPlace(null); return; }
    const place = (g, pl, items) => {
      if (items) { g.children.forEach((c, i) => applyTransform(c, items[i])); g.position.set(0, 0, 0); g.quaternion.identity(); g.scale.set(1, 1, 1); }
      else applyTransform(g, pl);
      setGhost(g, res.valid);
    };
    if (this.group && res.gp) {
      place(this.ghostA, null, res.gp.items);
      if (res.gp.twins) { this.ghostB.visible = true; place(this.ghostB, null, res.gp.twins); }
    } else {
      place(this.ghostA, res);
      if (res.twin) { this.ghostB.visible = true; place(this.ghostB, res.twin); }
    }
    this.tipPlace(res);
  }

  tipPlace(res) {
    const h = this.$('aa-ed-hint');
    if (!res) { this.hint(); return; }
    if (!res.valid) { h.innerHTML = `<span class="bad">${esc(res.reason || 'Passt hier nicht.')}</span>`; return; }
    const T = PART[this.placeType];
    const cost = this.group ? 0 : T.price * (res.twin ? 2 : 1);
    h.innerHTML = `${esc(T.name)}${res.twin ? ' (mit Gegenstück)' : ''}${cost && !this.host.free ? ` · ${fmtCr(cost)}` : ''} · Klicken zum Befestigen`;
  }

  commitPlace() {
    const res = this.res;
    if (!res || !res.valid) { this.sound?.play('error'); if (res?.reason) this.host.toast(res.reason, 'bad'); return; }
    if (this.group) {
      const parentId = res.parent;
      if (this.group.dup) this.design.remember();
      this.design.addGroup(res.gp, parentId);
      const dup = this.group.dup;
      this.group = null;
      this.rebuild();
      this.setTool('select');
      this.sound?.play('place');
      if (!dup) this.host.toast('Verschoben.');
      return;
    }
    this.design.remember();
    const ids = this.design.add(res, null);
    const extra = this.autoCtl ? this.autoControls(ids[0]) : [];
    this.rebuild();
    this.sound?.play('place');
    if (extra.length) this.host.toast(`Automatisch angebaut: ${extra.join(', ')}`);
    this.host.placed?.(this.placeType, ids);
    // the first part: switch straight to the next useful category
    if (this.design.parts.length === 1) { this.setTool('select'); this.cat = PART[this.design.root.type].kind === 'cockpit' || PART[this.design.root.type].cockpit ? 'rumpf' : 'cockpit'; this.renderTabs(); this.frameAll(); }
    this.updatePreview();
  }

  // a new wing gets its moving parts right away: ailerons (and flaps) on main wings,
  // elevators on horizontal tails, rudders on fins; the symmetric twin gets them too
  autoControls(wingId) {
    const w = this.design.get(wingId);
    if (!w) return [];
    const T = PART[w.type];
    if (T.kind !== 'wing' || T.wing.allMoving) return [];
    if (this.design.parts.some((p) => p.parent === wingId && PART[p.type].kind === 'control')) return [];
    const pick = (list) => list.find((id) => this.host.unlocked(id));
    const big = T.wing.span >= 3 || T.wing.cr >= 2.4;
    const plan = [];
    if (T.vertical) plan.push([pick(big ? ['seitenruder_gross', 'seitenruder'] : ['seitenruder']), 0.45]);
    else if (/hoehenleitwerk/.test(T.id)) plan.push([pick(big ? ['hoehenruder_gross', 'hoehenruder'] : ['hoehenruder']), 0.5]);
    else {
      plan.push([pick(T.wing.span >= 6 ? ['querruder_gross', 'querruder'] : ['querruder']), 0.8]);
      if (T.wing.span >= 3.4) plan.push([pick(T.wing.span >= 6 ? ['landeklappe_gross', 'landeklappe'] : ['landeklappe']), 0.28]);
    }
    const names = [];
    for (const [type, frac] of plan) {
      if (!type) continue;
      const te = trailingEdge(w);
      const pt = [te.a.x + (te.b.x - te.a.x) * frac, te.a.y + (te.b.y - te.a.y) * frac, te.a.z + (te.b.z - te.a.z) * frac];
      const res = this.design.place(type, { id: w.id, point: pt, normal: [0, 1, 0] }, null, { sym: this.sym && !!w.sym });
      if (res && res.valid) { this.design.add(res, null); names.push(PART[type].name); }
    }
    return names;
  }

  // ---------- input ----------
  bindInput() {
    const c = this.renderer.domElement;
    const on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { ...o, signal: this.ac.signal });
    let drag = null;
    const touches = new Map();
    on(c, 'contextmenu', (e) => { if (this.active) e.preventDefault(); });
    on(c, 'pointerdown', (e) => {
      if (!this.active) return;
      this.host.activate?.();
      c.setPointerCapture?.(e.pointerId);
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) drag = { mode: 'pinch' };
        else drag = { mode: 'touch', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
        return;
      }
      const mode = e.button === 2 ? (e.shiftKey ? 'pan' : 'orbit') : e.button === 1 ? 'pan' : 'click';
      drag = { mode, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
      if (mode !== 'click') e.preventDefault();
    });
    on(c, 'pointermove', (e) => {
      if (!this.active) return;
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        const prev = touches.get(e.pointerId);
        if (touches.size === 2 && drag?.mode === 'pinch') {
          const pts = [...touches.values()];
          const d0 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const pts2 = [...touches.values()];
          const d1 = Math.hypot(pts2[0].x - pts2[1].x, pts2[0].y - pts2[1].y);
          if (d0 > 10) this.zoom(d0 / d1);
          this.pan((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2);
          return;
        }
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (drag?.mode === 'touch') {
          const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8;
          if (moved && this.tool !== 'place' && this.tool !== 'move') { this.orbit(e.clientX - drag.x, e.clientY - drag.y); drag.orbiting = true; }
          if (this.tool === 'place' || this.tool === 'move') { this.lastHit = this.pick(e.clientX, e.clientY); this.updatePreview(); }
          drag.x = e.clientX; drag.y = e.clientY;
        }
        return;
      }
      if (drag && drag.mode === 'orbit') { this.orbit(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; return; }
      if (drag && drag.mode === 'pan') { this.pan(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; return; }
      if (drag && drag.mode === 'click' && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6 && this.tool === 'select') { drag.mode = 'orbit'; }
      // hover
      this.lastPtr = { x: e.clientX, y: e.clientY };
      const hit = this.pick(e.clientX, e.clientY);
      this.lastHit = hit;
      if (this.tool === 'place' || this.tool === 'move') this.updatePreview();
      else this.hover(hit ? hit.id : null);
    });
    const up = (e) => {
      if (!this.active) return;
      if (e.pointerType === 'touch') {
        touches.delete(e.pointerId);
        if (drag?.mode === 'touch' && !drag.orbiting && performance.now() - drag.t < 450) this.tap(e.clientX, e.clientY);
        if (!touches.size) drag = null;
        return;
      }
      if (drag && drag.mode === 'click' && e.button === 0) this.tap(e.clientX, e.clientY);
      if (drag && drag.mode === 'orbit' && e.button === 2 && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5 && (this.tool === 'place' || this.tool === 'move')) {
        if (this.tool === 'move') this.cancelMove(); else this.setTool('select');
      }
      drag = null;
    };
    on(c, 'pointerup', up);
    on(c, 'pointercancel', up);
    on(c, 'wheel', (e) => { if (!this.active) return; e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    on(window, 'keydown', (e) => this.key(e));
  }

  tap(x, y) {
    const hit = this.pick(x, y);
    this.lastHit = hit;
    if (this.tool === 'place' || this.tool === 'move') { this.updatePreview(); this.commitPlace(); return; }
    this.select(hit ? hit.id : null);
    if (hit) this.sound?.play('click');
  }

  hover(id) {
    if (this.hoverPart === id) return;
    this.hoverPart = id;
    this.renderer.domElement.style.cursor = id ? 'pointer' : '';
  }

  key(e) {
    if (!this.active || !this.host.isActive()) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const k = e.code;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k === 'KeyZ') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (ctrl && k === 'KeyY') { e.preventDefault(); this.redo(); return; }
    if (ctrl && k === 'KeyD') { e.preventDefault(); this.duplicate(); return; }
    if (ctrl && k === 'KeyS') { e.preventDefault(); this.host.save(); return; }
    if (ctrl) return;
    if (k === 'Escape') {
      if (this.tool === 'move') { this.cancelMove(); e.preventDefault(); return; }
      if (this.tool === 'place') { this.setTool('select'); e.preventDefault(); return; }
      if (this.sel) { this.select(null); e.preventDefault(); return; }
      return;
    }
    if (this.tool === 'place' || this.tool === 'move') {
      if (k === 'KeyR') this.rotPlace('y', e.shiftKey ? STEP15 : STEP90);
      if (k === 'KeyT') this.rotPlace('x', e.shiftKey ? STEP15 : STEP90);
      if (k === 'KeyE') this.rotPlace('z', e.shiftKey ? STEP15 : STEP90);
    } else if (this.sel) {
      const s = e.shiftKey ? 0.25 : 0.05;
      const map = { ArrowUp: [0, 0, -s], ArrowDown: [0, 0, s], ArrowLeft: [-s, 0, 0], ArrowRight: [s, 0, 0], PageUp: [0, s, 0], PageDown: [0, -s, 0] };
      if (map[k]) { e.preventDefault(); this.nudge(map[k]); return; }
      if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); this.deleteSel(); return; }
      if (k === 'KeyM') this.moveSel();
      if (k === 'KeyR') this.rotate('rotY', e.shiftKey ? STEP90 : STEP15);
      if (k === 'KeyT') this.rotate('rotX', e.shiftKey ? STEP90 : STEP15);
      if (k === 'KeyE') this.rotate('rotZ', e.shiftKey ? STEP90 : STEP15);
    }
    if (k === 'KeyX') this.toggleSym();
    if (k === 'Digit1' || k === 'Numpad1') this.view('front');
    if (k === 'Digit2' || k === 'Numpad3') this.view('side');
    if (k === 'Digit3' || k === 'Numpad7') this.view('top');
    if (k === 'Digit4') this.view('back');
    if (k === 'Digit5') this.view('iso');
    if (k === 'Digit6') this.view('under');
    if (k === 'KeyF') this.frameAll();
  }

  // ---------- camera ----------
  orbit(dx, dy) { this.cam.want.yaw -= dx * 0.006; this.cam.want.pitch = Math.max(-1.45, Math.min(1.5, this.cam.want.pitch + dy * 0.005)); }
  pan(dx, dy) {
    const w = this.cam.want, k = w.dist * 0.0016;
    const right = new V3(Math.cos(w.yaw), 0, -Math.sin(w.yaw));
    const up = new V3(0, 1, 0);
    w.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    w.target.y = Math.max(-6, Math.min(20, w.target.y));
    w.target.x = Math.max(-50, Math.min(50, w.target.x));
    w.target.z = Math.max(-50, Math.min(50, w.target.z));
  }
  zoom(f) { this.cam.want.dist = Math.max(2.5, Math.min(70, this.cam.want.dist * f)); }
  view(v) {
    const w = this.cam.want;
    const P = { front: [0, 0.08], side: [Math.PI / 2, 0.06], top: [0, 1.5], back: [Math.PI, 0.12], iso: [0.75, 0.38], under: [0.6, -1.15] }[v];
    w.yaw = P[0] + (v === 'front' ? Math.PI : 0); w.pitch = P[1];
    if (v === 'front') w.yaw = Math.PI;
    if (v === 'back') w.yaw = 0;
    this.frameAll(false, true);
  }
  frameAll(snap, keepAngles) {
    const b = this.design.bounds();
    const off = this.aircraft ? this.aircraft.position.y : 0;
    const c = new V3((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2 + off, (b.min[2] + b.max[2]) / 2);
    const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 2);
    const w = this.cam.want;
    w.target.copy(c);
    w.dist = Math.max(5, size * 1.45);
    if (!keepAngles && snap) { w.yaw = 0.75; w.pitch = 0.32; }
    if (snap) { this.cam.target.copy(w.target); this.cam.dist = w.dist; this.cam.yaw = w.yaw; this.cam.pitch = w.pitch; }
  }

  // ---------- numbers ----------
  updateStats(force) {
    const a = analyze(this.design, this.host.loadout ? this.host.loadout(this.design) : { fuel: this.design.fuel });
    this.stats = a;
    // rest the aircraft on the floor: lowest point of wheels or airframe
    if (this.aircraft) {
      const b = new THREE.Box3().setFromObject(this.aircraft);
      const lift = -b.min.y + (this.aircraft.position.y || 0);
      this.aircraft.position.y = Number.isFinite(lift) ? Math.max(0.05, lift) : 1;
      this.craftRoot.updateMatrixWorld(true);
    }
    const off = this.aircraft ? this.aircraft.position.y : 0;
    const show = this.design.parts.length > 0 && a.cg;
    this.markers.visible = !!show;
    if (show) {
      this.cgMarker.position.set(a.cg.x, a.cg.y + off, a.cg.z);
      this.npMarker.position.set(0, a.cg.y + off, a.np);
      this.npMarker.visible = a.wingArea > 0.2;
      this.cgStand.position.set(a.cg.x, (a.cg.y + off) / 2, a.cg.z);
      this.cgStand.scale.y = Math.max(0.01, a.cg.y + off);
    }
    this.renderStats();
    this.host.statsChanged?.(a);
    void force;
  }

  renderStats() {
    const a = this.stats;
    const box = this.$('aa-ed-stats');
    if (!a || !this.design.parts.length) { box.innerHTML = '<div class="aa-ed-empty">Noch leer. Beginne mit einem Cockpit.</div>'; return; }
    const lvl = ['good', 'warn', 'bad'][a.level];
    const cost = this.host.costInfo ? this.host.costInfo(this.design) : null;
    const v = (x, f) => (Number.isFinite(x) ? f(x) : '–');
    box.innerHTML = `
      <div class="aa-rate ${lvl}"><i></i><div><b>${esc(a.verdict)}</b>${a.issues.length ? `<ul>${a.issues.map((i) => `<li class="${['good', 'warn', 'bad'][i.lvl]}">${esc(i.t)}</li>`).join('')}</ul>` : '<small>Die Flugphysik hat das letzte Wort: teste es.</small>'}</div></div>
      <dl class="aa-kv">
        <dt>Gesamtmasse</dt><dd>${fmtKg(a.mass)}</dd>
        <dt>davon Treibstoff</dt><dd>${fmtKg(a.fuel)} / ${fmtKg(a.fuelCap)}</dd>
        ${a.batCap ? `<dt>Akku</dt><dd>${fmt(a.batCap, 0)} kWh</dd>` : ''}
        <dt>Schwerpunkt</dt><dd>${fmt(a.cg.z - this.design.bounds().min[2], 2)} m ab Bug · Marge ${a.wingArea > 0.2 ? fmt(a.sm * 100, 0) + ' %' : '–'}</dd>
        <dt>Flügelfläche</dt><dd>${fmt(a.wingArea, 1)} m² · Spannweite ${fmt(a.span, 1)} m</dd>
        <dt>Auftrieb (150 km/h, 5°)</dt><dd>${a.wingArea > 0.2 ? fmtKg((0.5 * 1.225 * (150 / 3.6) ** 2 * a.wingArea * a.cl5) / 9.81) : '–'}</dd>
        <dt>${a.jetThrust && !a.power ? 'Schub' : 'Standschub'}</dt><dd>${fmt(a.thrust / 1000, 1)} kN${a.power ? ` · ${fmt(a.power / 1000, 0)} kW` : ''}</dd>
        <dt>Schub / Gewicht</dt><dd>${fmt(a.tw, 2)}</dd>
        <dt>Abhebegeschwindigkeit</dt><dd>${v(a.vto, fmtSpeed)}</dd>
        <dt>Startstrecke</dt><dd>${Number.isFinite(a.toDist) ? fmt(a.toDist, 0) + ' m' : '–'}</dd>
        <dt>Höchstgeschwindigkeit</dt><dd>${a.vmax ? fmtSpeed(a.vmax) : '–'}</dd>
        <dt>Steigrate</dt><dd>${a.climb ? fmt(a.climb, 1) + ' m/s' : '–'}</dd>
        <dt>Flugzeit (70 %)</dt><dd>${a.endurance && Number.isFinite(a.endurance) ? fmtDur(a.endurance) : '–'}</dd>
        <dt>Reichweite</dt><dd>${a.range && Number.isFinite(a.range) ? fmt(a.range / 1000, 0) + ' km' : '–'}</dd>
        <dt>Zuladung</dt><dd>${a.cargoCap ? fmtKg(a.cargoCap) + ' Fracht' : ''}${a.cargoCap && a.seats ? ' · ' : ''}${a.seats ? a.seats + ' Sitze' : ''}${!a.cargoCap && !a.seats ? '–' : ''}</dd>
      </dl>
      <label class="aa-fuel">Tankfüllung <input type="range" min="0" max="100" step="5" value="${Math.round(this.design.fuel * 100)}" id="aa-ed-fuel"><span>${Math.round(this.design.fuel * 100)} %</span></label>
      ${cost ? `<div class="aa-cost ${cost.ok ? '' : 'bad'}">${esc(cost.text)}</div>` : ''}
      <div class="aa-legend"><span><i class="cg"></i>Schwerpunkt</span><span><i class="np"></i>Neutralpunkt</span></div>`;
    box.querySelector('#aa-ed-fuel').addEventListener('input', (e) => { this.design.fuel = +e.target.value / 100; e.target.nextElementSibling.textContent = e.target.value + ' %'; clearTimeout(this.fuelT); this.fuelT = setTimeout(() => this.updateStats(), 120); }, { signal: this.ac.signal });
  }

  // ---------- frame ----------
  resize(w, h) { this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix(); }

  frame(dt) {
    const c = this.cam, w = c.want, k = 1 - Math.exp(-dt * 10);
    c.target.lerp(w.target, k);
    c.yaw += (w.yaw - c.yaw) * k;
    c.pitch += (w.pitch - c.pitch) * k;
    c.dist += (w.dist - c.dist) * k;
    const cp = Math.cos(c.pitch);
    this.camera.position.set(c.target.x + Math.sin(c.yaw) * cp * c.dist, c.target.y + Math.sin(c.pitch) * c.dist, c.target.z + Math.cos(c.yaw) * cp * c.dist);
    // below the floor the floor fades out, so the underside stays visible
    const under = this.camera.position.y < 0.15;
    if (under !== this.underView) {
      this.underView = under; this.floor.visible = !under; if (this.mark) this.mark.visible = !under;
      this.underLight.intensity = under ? 2.2 : 0;
      this.hemi.groundColor.set(under ? '#8a96a6' : '#3a3226');
      this.scene.background.set(under ? '#2a3546' : '#1a2230');
    }
    this.camera.lookAt(c.target);
    if (this.dirty) { this.dirty = false; this.statsT = 0.06; }
    if (this.statsT > 0) { this.statsT -= dt; if (this.statsT <= 0) this.updateStats(); }
    // markers pulse a little
    const s = 1 + 0.08 * Math.sin(performance.now() / 300);
    this.cgMarker.scale.setScalar(s);
    // the ghost follows the aircraft when it is lifted onto its gear
    this.ghost.position.y = this.aircraft ? this.aircraft.position.y : 0;
  }

  dispose() {
    this.ac.abort();
    this.el.remove();
    this.scene.traverse((o) => { if (o.isMesh && o.geometry && !o.geometry.parameters?.cached) { /* shared geometries stay cached */ } });
  }
}

export { TEMPLATES, buildTemplate, partMatrix, tpoint };
