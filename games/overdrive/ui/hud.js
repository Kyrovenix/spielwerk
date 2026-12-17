// In-race display for one local player (one per splitscreen view).
import * as THREE from 'three';
import { fmtTime, esc, clamp } from '../util.js';
import { NITRO_INFO } from '../game/physics.js';
import { timeTargets, driftTargets } from '../data/career.js';

const NCOL = { 1: '#2a7bff', 2: '#ff9f1c', 3: '#b04bff', 4: '#ff6a2a' };
const NLAB = { 1: 'Nitro', 2: 'Perfekter Nitro', 3: 'Schockwelle', 4: 'Nitro-Stoss' };
const _v = new THREE.Vector3();

export class HUD {
  constructor(layer, race, e, view, settings, opts = {}) {
    this.race = race; this.e = e; this.view = view; this.set = settings; this.opts = opts;
    const el = this.el = document.createElement('div');
    el.className = 'ox-hud';
    el.innerHTML = `
      <div class="tl"><div class="pos" data-r="pos"></div><div><div class="lap" data-r="lap"></div><div class="tm" data-r="tm"></div></div></div>
      <div class="who" data-r="who"></div>
      <div class="tr" data-r="tr"></div>
      <canvas class="mm" data-r="mm" width="220" height="220"></canvas>
      <div class="br"><div class="nlab" data-r="nlab"></div><div class="nitro" data-r="nitro">${'<i></i>'.repeat(12)}<div class="win" data-r="win" hidden></div></div><div class="spd" data-r="spd">0<small>km/h</small></div></div>
      <div class="notes" data-r="notes"></div>
      <div class="tags" data-r="tags"></div>
      <div class="center" data-r="center"></div>
      <div class="warn" data-r="warn" hidden>Falsche Richtung</div>
      <div class="fps" data-r="fps"></div>`;
    layer.appendChild(el);
    this.r = {}; el.querySelectorAll('[data-r]').forEach((n) => (this.r[n.dataset.r] = n));
    this.segs = [...this.r.nitro.querySelectorAll('i')];
    this.cache = {};
    this.mm = this.r.mm.getContext('2d');
    this.buildMap();
    this.tags = [];
    if (!settings.minimap) this.r.mm.hidden = true;
    if (opts.label) { this.r.who.textContent = opts.label; this.r.who.style.setProperty('--pc', opts.color || '#fff'); }
    this.fpsT = 0; this.frames = 0;
  }

  place(rect, n) {
    const s = this.el.style;
    s.left = rect.x * 100 + '%'; s.width = rect.w * 100 + '%';
    s.top = (1 - rect.y - rect.h) * 100 + '%'; s.height = rect.h * 100 + '%';
    const h = (n === 1 ? 1 : n === 2 ? 0.74 : 0.6) * (this.set.hudScale || 1);
    s.setProperty('--h', h);
  }

  put(k, v) { if (this.cache[k] !== v) { this.cache[k] = v; this.r[k].innerHTML = v; } }

  buildMap() {
    const tr = this.race.track, b = tr.bounds;
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) || 1;
    this.mapK = 180 / span; this.mapCx = (b.minX + b.maxX) / 2; this.mapCz = (b.minZ + b.maxZ) / 2;
    const p = new Path2D();
    for (let i = 0; i < tr.n; i += 4) { const [x, y] = this.mp(tr.px[i], tr.pz[i]); if (i === 0) p.moveTo(x, y); else p.lineTo(x, y); }
    if (tr.closed) p.closePath();
    this.path = p;
  }
  mp(x, z) { return [110 - (x - this.mapCx) * this.mapK, 110 - (z - this.mapCz) * this.mapK]; }

  note(text, color = '#fff', extra = '') {
    const n = document.createElement('div');
    n.className = 'note'; n.style.color = color;
    n.innerHTML = esc(text) + (extra ? `<small>${esc(extra)}</small>` : '');
    this.r.notes.appendChild(n);
    while (this.r.notes.children.length > 4) this.r.notes.firstChild.remove();
    setTimeout(() => n.remove(), 1700);
  }
  center(text, color = '#fff', pop = true) {
    const c = this.r.center; c.textContent = text; c.style.color = color;
    c.classList.remove('pop'); void c.offsetWidth; if (pop) c.classList.add('pop');
  }
  // connection line (online): own connection or players who are gone, with a countdown
  status(text) {
    if (!this.netEl) { this.netEl = document.createElement('div'); this.netEl.className = 'netmsg'; this.netEl.setAttribute('role', 'status'); this.el.appendChild(this.netEl); }
    this.netEl.hidden = !text;
    if (text && this.netEl.textContent !== text) this.netEl.textContent = text;
  }
  banner(text, color = '#fff') {
    const b = document.createElement('div'); b.className = 'fin'; b.textContent = text; b.style.color = color;
    this.el.appendChild(b); setTimeout(() => b.remove(), 3200);
  }

  update(dt, camera) {
    const race = this.race, e = this.e, c = e.car, set = this.set;
    // position, lap, time
    const racers = race.order?.length || race.entrants.length;
    const showPos = !['timeattack', 'drift', 'escape', 'pursuit', 'knockdown'].includes(race.mode);
    this.put('pos', showPos ? `${e.place || 1}<small>/${racers}</small>` : '');
    const lap = race.track.closed && !['knockdown', 'drift'].includes(race.mode) ? `Runde ${clamp(e.lap + 1, 1, race.laps)}/${race.laps}` : race.mode === 'knockdown' || race.mode === 'drift' ? `Restzeit ${Math.max(0, race.timeLimit - race.raceT).toFixed(0)} s` : `${Math.round(clamp(e.progress / race.total, 0, 1) * 100)} %`;
    this.put('lap', lap);
    this.put('tm', fmtTime((race.phase === 'race' || race.phase === 'finishing' ? (e.finished ? e.finishT : race.raceT) : 0) * 1000));
    // mode panel
    let tr = '';
    const m = race.mode;
    if (m === 'elimination') tr = `Eliminierung in<div class="big">${Math.max(0, race.elimT).toFixed(1)}</div>`;
    else if (m === 'knockdown') tr = `Knockdowns<div class="big">${e.st.kd}</div>`;
    else if (m === 'infected') tr = e.infected ? `<span style="color:#5bff8a">Infiziert</span><div class="big" style="color:#5bff8a">${e.infected.toFixed(1)}</div>` : `Infizierte: ${race.entrants.filter((x) => x.infected).length}`;
    else if (m === 'drift') tr = `Drift-Punkte<div class="big">${(e.driftScore + Math.round(e.driftChain * Math.max(1, e.driftCombo))).toLocaleString('de-CH')}</div>${e.driftChain > 0 ? `+${Math.round(e.driftChain)} ×${Math.max(1, e.driftCombo + 1)}` : e.driftCombo ? `Kombo ×${e.driftCombo}` : ''}`;
    else if (m === 'timeattack' && race.cfg.event) { const t = timeTargets(race.cfg.event, race.track.len); tr = `★★★ ${fmtTime(t[2] * 1000)}<br>★★ ${fmtTime(t[1] * 1000)}`; }
    else if (m === 'escape') tr = `Gefahr<div class="meter"><i style="width:${Math.round(e.bust * 100)}%"></i></div>Crashs ${e.wrecks}/3 · Streifen ${race.police.filter((p) => !p.out).length}`;
    else if (m === 'pursuit') { const sus = race.entrants.filter((x) => x.suspect); tr = `Festnahmen<div class="big">${e.st.takedowns}/${sus.length}</div>`; }
    else if (m === 'duel') { const r = race.entrants.find((x) => !x.isHuman); if (r) { const gap = (e.progress - r.progress); tr = `Abstand<div class="big" style="color:${gap >= 0 ? '#3fd18b' : '#ff5a4d'}">${gap >= 0 ? '+' : ''}${Math.round(gap)} m</div>`; } }
    this.put('tr', tr);
    // speed and nitro
    const kmh = set.kmh !== false;
    const sp = Math.round(c.speed * (kmh ? 3.6 : 2.237));
    this.put('spd', `${sp}<small>${kmh ? 'km/h' : 'mph'}</small>`);
    const n = c.infinite ? 1 : c.nitro, lvl = c.nLevel;
    const col = lvl ? NCOL[lvl] : (n >= 0.97 ? '#c77dff' : '#2a7bff');
    const on = Math.round(n * this.segs.length);
    const key = on + ':' + col;
    if (this.cache.nseg !== key) { this.cache.nseg = key; this.segs.forEach((s, i) => s.classList.toggle('on', i < on)); this.r.nitro.style.setProperty('--nc', col); }
    this.put('nlab', lvl ? NLAB[lvl] : n >= 0.97 ? '2× = Schockwelle' : '');
    this.r.nlab.style.setProperty('--nc', col);
    const w = c.nWindow;
    if (w && lvl === 1) { this.r.win.hidden = false; this.r.win.style.left = w[0] * 100 + '%'; this.r.win.style.width = (w[1] - w[0]) * 100 + '%'; } else this.r.win.hidden = true;
    this.r.warn.hidden = !e.wrongWay;
    // minimap
    if (set.minimap) {
      const g = this.mm; g.clearRect(0, 0, 220, 220);
      g.save(); g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineJoin = 'round'; g.stroke(this.path); g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,.65)'; g.stroke(this.path); g.restore();
      for (const o of race.entrants) {
        if (o.out || !o.mesh.visible) continue;
        const [x, y] = this.mp(o.car.x, o.car.z);
        g.fillStyle = o === e ? '#ff3b1f' : o.police ? '#3a8dff' : o.infected ? '#5bff8a' : o.isHuman ? '#ffd23a' : '#ffffff';
        g.beginPath(); g.arc(x, y, o === e ? 6 : 4, 0, 6.283); g.fill();
      }
    }
    // name tags for nearby rivals
    if (set.showNames && camera && race.phase !== 'intro') {
      const tags = [];
      for (const o of race.entrants) {
        if (o === e || o.out || o.block || !o.mesh.visible) continue;
        const d = Math.hypot(o.car.x - c.x, o.car.z - c.z);
        if (d > 140 || d < 6) continue;
        _v.set(o.car.x, o.car.y + 1.9, o.car.z).project(camera);
        if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
        tags.push({ o, x: (_v.x * 0.5 + 0.5) * 100, y: (1 - (_v.y * 0.5 + 0.5)) * 100, d });
      }
      tags.sort((a, b) => a.d - b.d);
      const html = tags.slice(0, 4).map((t) => `<div class="tag" style="left:${t.x.toFixed(1)}%;top:${t.y.toFixed(1)}%;opacity:${clamp(1.4 - t.d / 120, 0.2, 1).toFixed(2)}">${t.o.place && !t.o.police ? `<i>${t.o.place}</i>` : ''}${esc(t.o.police ? 'Polizei' : t.o.name)}</div>`).join('');
      if (html !== this.cache.tags) { this.cache.tags = html; this.r.tags.innerHTML = html; }
    }
    if (set.showFps) { this.frames++; this.fpsT += dt; if (this.fpsT > 0.5) { this.r.fps.textContent = Math.round(this.frames / this.fpsT) + ' fps'; this.frames = 0; this.fpsT = 0; } }
  }

  dispose() { this.el.remove(); }
}
