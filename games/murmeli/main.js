// Höhenrausch: Murmeli the marmot climbs one long way up, from a meadow island through rock,
// glacier and clouds to the summit cross. No checkpoints in the classic mode: a missed jump
// costs height. mount() builds the game into a container of the site and unmount() removes it
// with everything it started.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Level, makeMaterials, collect } from './level.js';
import { CLIMB, SUMMIT } from './levels.js';
import { Hero, HERO } from './hero.js';
import { Env } from './env.js';
import { Props } from './props.js';
import { simStep } from './sim.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { css as CSS, html as HTML } from './ui.js';
import { lb, profile } from '../../shared/net.js';
import { navMove, currentPad, padLabel } from '../../shared/gamepad.js';
import { useTheme } from '../../shared/ui/theme.js';

export const QUALITY = {
  low: { label: 'Niedrig', desc: 'Ohne Schatten und Leuchten, geringere Auflösung. Für Tablets und Handys.', low: true, shadows: false, shadowSize: 0, shadowRange: 0, pr: 0.85, maxPr: 1.25, bloom: false, particles: 300 },
  medium: { label: 'Mittel', desc: 'Echtzeitschatten und physikalische Materialien.', low: false, shadows: true, shadowSize: 2048, shadowRange: 22, pr: 1, maxPr: 1.5, bloom: false, particles: 600 },
  high: { label: 'Hoch', desc: 'Schärfere Schatten, volle Auflösung und Leuchten (Bloom). Für Gaming-PCs.', low: false, shadows: true, shadowSize: 4096, shadowRange: 26, pr: 1, maxPr: 2, bloom: true, msaa: 4, particles: 900 },
};

const KEY = 'hoehenrausch.v1';
const DEF = { sens: 1, invert: false, follow: true, vol: 0.8, music: 0.45, quality: null, showFps: false, mode: 'hard', best: { h: 0, ms: null, easyMs: null }, save: null, edels: [], runs: 0 };
function loadSettings() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (r && typeof r === 'object') return { ...DEF, ...r, best: { ...DEF.best, ...(r.best || {}) } };
    // settings of the old jump and run carry over
    const o = JSON.parse(localStorage.getItem('murmeli.v1') || 'null');
    if (o && typeof o === 'object') return { ...DEF, best: { ...DEF.best }, sens: o.sens ?? 1, invert: !!o.invert, follow: o.follow !== false, vol: o.vol ?? 0.8, music: o.music ?? 0.45, quality: o.quality || null, showFps: !!o.showFps };
  } catch { /* blocked */ }
  return { ...DEF, best: { ...DEF.best } };
}
function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* blocked */ } }

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmtMs = (ms) => {
  if (ms == null || !isFinite(ms)) return '–';
  const t = Math.max(0, Math.round(ms / 10));
  const h = Math.floor(t / 360000), m = Math.floor(t / 6000) % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(Math.floor(t / 100) % 60).padStart(2, '0')}.${String(t % 100).padStart(2, '0')}`;
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// short help, shown while standing on the matching piece
const HINTS = {
  move: { kb: '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen · Maus schaut sich um · Nach oben geht es über die Heuballen', pad: 'Linker Stick laufen · rechter Stick Kamera · Nach oben geht es über die Heuballen', touch: 'Links ziehen zum Laufen · rechts wischen dreht die Kamera · Hoch über die Heuballen' },
  jump: { kb: '<kbd>Leertaste</kbd> springen. Länger drücken springt höher.', pad: '<kbd>✕ / A</kbd> springen. Länger drücken springt höher.', touch: '<b>Sprung</b> tippen. Länger halten springt höher.' },
  double: { kb: 'In der Luft nochmals <kbd>Leertaste</kbd>: Doppelsprung. Damit kommst du 3 m hoch.', pad: 'In der Luft nochmals <kbd>✕ / A</kbd>: Doppelsprung. Damit kommst du 3 m hoch.', touch: 'In der Luft nochmals <b>Sprung</b>: Doppelsprung. Damit kommst du 3 m hoch.' },
  dash: { kb: '<kbd>Shift</kbd> Spurt, auch in der Luft. Sprung, Doppelsprung, Spurt reicht am weitesten.', pad: '<kbd>□ / X</kbd> oder <kbd>R1</kbd> Spurt, auch in der Luft', touch: '<b>Spurt</b> schiesst dich nach vorn, auch in der Luft' },
  log: 'Über den Baumstamm balancieren. Nicht zu schnell.',
  chalet: 'Doppelsprung aufs Dach, über den First und hinten wieder abspringen.',
  mover: 'Spring auf das Floss und fahr mit. Abspringen, wenn es drüben ist.',
  stomp: 'Käfer: von oben draufspringen. Von der Seite kneifen sie und werfen dich hinunter.',
  bounce: 'Der Fliegenpilz wirft dich hoch. Oben nochmals springen!',
  spinner: 'Drehscheiben nehmen dich mit. Abspringen, wenn du zum nächsten Felsen schaust.',
  sweeper: 'Dem Balken ausweichen oder drüberspringen. Er wirft dich sonst hinunter.',
  crumble: 'Sandfarbene Steine und dünnes Eis brechen kurz nach der Landung weg. Nicht stehen bleiben!',
  lift: 'Der Lift fährt hoch und wieder runter. Oben abspringen.',
  spikes: 'Über die Stacheln springen.',
  ice: 'Eis ist rutschig: früh loslassen, damit du rechtzeitig stehst.',
  wind: 'Aufwind trägt dich hoch. Hineinlaufen, oben zur nächsten Insel steuern.',
};

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  let alive = true;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('mm');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ffb627', accentInk: '#231600' });
  root.innerHTML = HTML;
  const $ = (id) => root.querySelector('#' + id);
  const later = (fn, ms) => setTimeout(() => { if (alive) fn(); }, ms);

  const set = loadSettings();
  let coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  if (!set.quality || !QUALITY[set.quality]) set.quality = coarse ? 'low' : 'medium';
  if (set.mode !== 'easy') set.mode = 'hard';

  const sound = new Sound();
  sound.setVolume(set.vol);
  sound.setMusic(set.music);
  const canvas = $('mm-gl');
  const input = new Input(canvas, signal, () => input.locked || !ctx.isActive || ctx.isActive());
  input.playing = () => S.mode === 'play';

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 26000);

  let Q, scene, mats, level, env, props, hero, composer = null, baseY = 0;
  const S = {
    mode: 'title', t: 0, started: false, gems: 0, edels: [false, false, false, false, false], falls: 0, fallM: 0, maxH: 0, cp: null, done: false, doneT: 0,
    hint: null, hintKey: '', bannerT: 0, dropT: 0, streak: 0, streakT: 0, respawnT: 0, title: 0, result: null, zone: 0, zoneMax: 0, easy: false,
    peakY: 0, wasGrounded: true, saveT: 0, lbT: 0, newConfirm: 0,
  };
  const cam = { yaw: 0, pitch: 0.3, pe: 0.3, dist: 8, want: 8, tgt: new THREE.Vector3(), idle: 9, swing: 0 };
  const _ray = {}, _dir = new THREE.Vector3(), _size = new THREE.Vector2(), _look = new THREE.Vector3();

  const device = () => (input.last === 'pad' ? 'pad' : coarse || input.last === 'touch' ? 'touch' : 'kb');
  const height = () => (hero ? hero.pos.y - baseY : 0);

  // ---------- building the climb ----------
  function dispose() {
    if (!scene) return;
    level.dispose(); env.dispose(); props.dispose(); hero.dispose();
    for (const m of Object.values(mats)) { m.map?.dispose(); m.dispose(); }
    scene = null;
  }

  function build() {
    dispose();
    Q = QUALITY[set.quality];
    renderer.shadowMap.enabled = Q.shadows;
    scene = new THREE.Scene();
    mats = makeMaterials(Q);
    level = new Level(scene, Q, CLIMB, mats);
    baseY = level.spawnP.y;
    env = new Env(scene, Q, CLIMB.theme, level, CLIMB.zones.map((z, i) => ({ ...z, y: level.zones[i]?.y ?? z.y })));
    props = new Props(scene, Q, level, mats);
    props.setRelaxed(set.mode === 'easy');
    hero = new Hero(Q);
    scene.add(hero.model.g);
    composer = null;
    if (Q.bloom) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: Q.msaa || 0 });
      composer = new EffectComposer(renderer, rt);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.4, 0.5, 0.9));
      composer.addPass(new OutputPass());
    }
    buildMeter();
    resetRun(null);
    resize();
    try { renderer.compile(scene, camera); } catch { /* only a head start */ }
  }

  // a fresh run, or the saved one (sv)
  function resetRun(sv) {
    level.t = 0;
    level.resetDynamic();
    level.update(0, 0);
    for (const g of level.gems) g.taken = false;
    for (const e of level.edels) e.taken = false;
    for (const c of level.cps) c.active = false;
    for (const b of level.beetles) { b.alive = true; b.dead = 0; b.g.visible = true; b.g.scale.set(1, 1, 1); b.t = Math.random(); }
    $('mm-fade').classList.remove('on');
    Object.assign(S, { t: 0, started: false, gems: 0, edels: [false, false, false, false, false], falls: 0, fallM: 0, maxH: 0, cp: null, done: false, doneT: 0, hint: null, hintKey: '', streak: 0, streakT: 0, respawnT: 0, result: null, zone: 0, zoneMax: 0, easy: set.mode === 'easy', saveT: 0, lbT: 0 });
    let p = level.spawnP.clone(), yaw = level.spawnYaw;
    if (sv) {
      S.t = sv.t || 0; S.started = S.t > 0; S.falls = sv.falls | 0; S.fallM = sv.fallM || 0; S.maxH = sv.maxH || 0; S.easy = !!sv.easy;
      for (const i of sv.gems || []) if (level.gems[i]) { level.gems[i].taken = true; S.gems++; }
      (sv.edels || []).forEach((v, i) => { if (v && level.edels[i]) { level.edels[i].taken = true; S.edels[i] = true; } });
      if (sv.cp >= 0 && level.cps[sv.cp]) { for (const c of level.cps) if (c.idx <= sv.cp) c.active = true; S.cp = level.cps[sv.cp]; }
      p = new THREE.Vector3().fromArray(sv.p); yaw = sv.yaw || 0;
    }
    props.setRelaxed(S.easy);
    hero.reset(p, yaw);
    S.peakY = p.y; S.wasGrounded = true;
    S.zone = S.zoneMax = zoneAt(p.y);
    snapCamera(yaw);
    hud.key = '';
  }

  function snapCamera(yaw) {
    cam.yaw = yaw; cam.pitch = cam.pe = 0.32; cam.want = cam.dist = 8; cam.idle = 9;
    cam.tgt.copy(hero.pos).add(new THREE.Vector3(0, 1.2, 0));
  }

  const zoneAt = (y) => { let z = 0; for (let i = 0; i < level.zones.length; i++) if (y >= level.zones[i].y - 1) z = i; return z; };

  // ---------- saving the climb ----------
  function writeSave() {
    if (!hero || S.done || !S.started) return;
    const g = hero.ground;
    // only on solid, still ground: never on a raft or a stone that is about to fall
    if (!hero.grounded || (g && g.obj && g.obj.kind !== 'pad')) return;
    set.save = {
      v: 1, p: hero.pos.toArray().map((x) => Math.round(x * 100) / 100), yaw: Math.round(hero.yaw * 100) / 100, t: Math.round(S.t * 100) / 100,
      falls: S.falls, fallM: Math.round(S.fallM), maxH: Math.round(S.maxH * 10) / 10, easy: S.easy, cp: S.cp ? S.cp.idx : -1,
      gems: level.gems.map((x, i) => (x.taken ? i : -1)).filter((i) => i >= 0), edels: S.edels.slice(),
    };
    saveSettings(set);
  }

  function noteBest() {
    if (S.maxH > (set.best.h || 0) + 0.05) { set.best.h = Math.round(S.maxH * 10) / 10; saveSettings(set); }
  }

  // best height online, now and then (classic mode only)
  function pushHeight(force) {
    if (S.easy || !profile.name || S.lbT > 0 && !force) return;
    const mine = lb.myDoc()?.up;
    if (mine && (mine.h || 0) >= Math.floor(set.best.h)) return;
    S.lbT = 30;
    lb.submitUp({ h: Math.floor(set.best.h) }, profile.name);
  }

  // ---------- run flow ----------
  function startRun(fresh) {
    sound.unlock();
    ctx.activate?.();
    if (Q !== QUALITY[set.quality]) build();
    const sv = !fresh && set.save ? set.save : null;
    if (fresh || !sv) { set.save = null; saveSettings(set); }
    resetRun(sv);
    set.runs = (set.runs || 0) + (sv ? 0 : 1);
    if (!coarse) input.lock();
    setMode('play');
    sound.startSong(level.zones[S.zone]?.music ?? 0);
    const z = level.zones[S.zone];
    if (sv) banner('Weiter geht es', `${Math.round(height())} m · ${z ? z.name : ''}`, 2.2);
    else banner('Höhenrausch', S.easy ? 'Mit Rastplätzen · die Zeit läuft ab dem ersten Schritt' : 'Nur nach oben · die Zeit läuft ab dem ersten Schritt', 2.8);
    ctx.onStart?.();
    if (input.free && !coarse) mouseNote();
  }

  function mouseNote() {
    if (S.mouseNoted) return;
    S.mouseNoted = true;
    note('Die Maus lässt sich hier nicht fangen: Bewege sie einfach über dem Spiel, um dich umzusehen. Am Bildrand dreht die Kamera weiter. Q und E drehen sie auch.', 7500);
  }

  function respawn() {
    const c = S.easy ? S.cp : null;
    const p = c ? c.p.clone() : level.spawnP.clone();
    const yaw = c ? c.yaw : level.spawnYaw;
    hero.reset(p.add(new THREE.Vector3(0, 0.2, 0)), yaw);
    hero.inv = 1.0;
    S.peakY = hero.pos.y; S.wasGrounded = true;
    snapCamera(yaw);
    level.resetDynamic();
  }

  // short fade, then back (timed by the game clock, not by timers)
  function fadeRespawn() {
    if (S.respawnT > 0) return;
    S.respawnT = 0.6;
    $('mm-fade').classList.add('on');
  }
  function respawnTick(dt) {
    if (S.respawnT <= 0) return;
    const before = S.respawnT;
    S.respawnT -= dt;
    if (before > 0.3 && S.respawnT <= 0.3) respawn();
    if (before > 0.16 && S.respawnT <= 0.16) $('mm-fade').classList.remove('on');
  }

  // into the sea of fog
  function lost() {
    if (S.respawnT > 0) return;
    S.falls++;
    S.fallM += Math.max(0, S.peakY - baseY);
    sound.play('fall');
    input.rumble(0.7, 0.5, 300);
    showDrop(S.easy && S.cp ? 'Ins Nebelmeer' : 'Ganz nach unten', S.easy && S.cp ? 'Zurück zum letzten Rastplatz' : `${Math.round(Math.max(0, S.peakY - baseY))} m verloren`);
    fadeRespawn();
  }

  // a hard landing far below the highest point of the jump
  function landed() {
    const drop = S.peakY - hero.pos.y;
    if (drop > 9) {
      S.falls++;
      S.fallM += drop;
      sound.play('thud');
      input.rumble(Math.min(1, 0.3 + drop / 60), 0.4, 220);
      showDrop(`−${Math.round(drop)} m`, drop > 60 ? 'Autsch. Weiter geht es, nur nach oben.' : drop > 25 ? 'Das tat weh.' : 'Abgestürzt');
    }
  }

  function showDrop(t, s) {
    const d = $('mm-drop');
    d.innerHTML = `${esc(t)}<span>${esc(s)}</span>`;
    d.classList.add('show');
    S.dropT = 2.2;
  }

  function hurt() {
    sound.play('hurt');
    input.rumble(0.6, 0.4, 180);
  }

  function finish() {
    S.done = true;
    S.doneT = 0;
    const ms = Math.round(S.t * 1000);
    const edelN = S.edels.filter(Boolean).length;
    const key = S.easy ? 'easyMs' : 'ms';
    const prev = set.best[key];
    const newBest = prev == null || ms < prev;
    if (newBest) set.best[key] = ms;
    set.best.h = Math.max(set.best.h || 0, SUMMIT);
    set.edels = [0, 1, 2, 3, 4].map((i) => !!(set.edels?.[i] || S.edels[i]));
    set.save = null;
    saveSettings(set);
    S.result = { ms, gems: S.gems, total: level.gems.length, edel: edelN, falls: S.falls, fallM: Math.round(S.fallM), newBest, firstTime: prev == null, easy: S.easy };
    if (!S.easy && profile.name) lb.submitUp({ h: SUMMIT, ms, falls: S.falls }, profile.name);
    sound.play('goal');
    props.burst('goal', level.goalP);
    banner('Gipfel erreicht!', fmtMs(ms), 2.4);
    input.rumble(0.5, 0.8, 300);
    later(showDone, 2600);
  }

  // ---------- screens ----------
  function setMode(m) {
    S.mode = m;
    if (m !== 'title') camera.clearViewOffset();
    $('mm-title').hidden = m !== 'title';
    $('mm-hud').hidden = !['play', 'pause', 'done'].includes(m);
    $('mm-pause').hidden = m !== 'pause';
    $('mm-done').hidden = m !== 'done';
    $('mm-touch').hidden = !(coarse && m === 'play');
    if (m === 'title') {
      // Murmeli waits on the meadow for the title picture; a saved climb is restored on start
      if (hero) { hero.reset(level.spawnP.clone(), level.spawnYaw); S.zone = 0; sound.setBirds(true); }
      renderTitle();
      sound.stopSong();
    }
    if (m !== 'play') input.edgeX = input.edgeY = 0;
  }

  function renderTitle() {
    const sv = set.save;
    const b = set.best;
    $('mm-recs').innerHTML = `
      <div><strong>${b.h ? `${Math.round(b.h)} m` : '–'}</strong><span>Höchster Punkt</span></div>
      <div><strong>${fmtMs(b.ms)}</strong><span>Bestzeit</span></div>
      <div><strong>${set.edels.filter(Boolean).length} / 5</strong><span>Edelweiss</span></div>`;
    root.querySelectorAll('#mm-mode button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === (sv ? (sv.easy ? 'easy' : 'hard') : set.mode))));
    $('mm-mode').querySelectorAll('button').forEach((x) => { x.disabled = !!sv; });
    const easy = sv ? sv.easy : set.mode === 'easy';
    $('mm-mode-desc').textContent = sv
      ? `Dein Aufstieg läuft ${sv.easy ? 'mit Rastplätzen' : 'im klassischen Modus'}. Für einen anderen Modus starte neu.`
      : easy ? 'Fällst du ins Nebelmeer, geht es am letzten Rastplatz weiter. Zählt nicht für die Bestenliste.' : 'Keine Checkpoints: Wer fällt, landet tiefer und klettert von dort weiter. Zählt für die Bestenliste.';
    const dev = device();
    $('mm-start-l').textContent = sv ? `Weiter · ${Math.round(sv.p[1] - baseY)} m` : "Los geht's";
    $('mm-start-sub').textContent = dev === 'touch' ? '' : dev === 'pad' ? '✕ / A' : 'Enter';
    $('mm-new').hidden = !sv;
    S.newConfirm = 0;
    $('mm-new-l').textContent = 'Neuer Aufstieg';
    $('mm-keys').innerHTML = dev === 'pad'
      ? '<kbd>L</kbd> laufen <kbd>R</kbd> Kamera <kbd>✕/A</kbd> springen <kbd>□/X</kbd> Spurt <kbd>L1</kbd> Kamera hinter Murmeli <kbd>Options</kbd> Pause'
      : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen <kbd>Leertaste</kbd> springen <kbd>Shift</kbd> Spurt <kbd>Maus</kbd> Kamera <kbd>C</kbd> Kamera hinter Murmeli <kbd>Esc</kbd> Pause';
    if (dev === 'pad') later(() => { if (S.mode === 'title' && !root.contains(document.activeElement)) $('mm-start').focus(); }, 30);
  }

  function banner(t, s, dur = 2.4) {
    $('mm-banner-t').textContent = t;
    $('mm-banner-s').textContent = s || '';
    $('mm-banner').classList.add('show');
    S.bannerT = dur;
  }

  function note(text, ms) { const n = $('mm-note'); n.textContent = text; n.hidden = false; clearTimeout(note.t); note.t = later(() => { n.hidden = true; }, ms); }

  function pause() {
    if (S.mode !== 'play' || S.done) return;
    writeSave();
    noteBest();
    pushHeight(true);
    setMode('pause');
    input.unlock();
    const dev = device();
    $('mm-resume-sub').textContent = dev === 'pad' ? 'Options' : dev === 'touch' ? '' : 'Esc';
    $('mm-p-cp').hidden = !S.easy;
    $('mm-p-info').textContent = `${Math.round(height())} m · Höchster Punkt ${Math.round(S.maxH)} m · ${S.falls} ${S.falls === 1 ? 'Sturz' : 'Stürze'} · ${fmtMs(S.t * 1000)}`;
    $('mm-p-restart-l').textContent = 'Neuer Aufstieg';
    S.newConfirm = 0;
    if (dev === 'pad') $('mm-resume').focus();
  }
  function resume() {
    if (S.mode !== 'pause') return;
    sound.unlock();
    $('mm-settings').hidden = true;
    if (!coarse) input.lock();
    setMode('play');
  }

  function toTitle() {
    writeSave();
    noteBest();
    $('mm-settings').hidden = true;
    setMode('title');
  }

  // "new climb" asks once more when there is a saved one with real progress
  function askNew(labelId, go) {
    const sv = set.save || (S.mode === 'pause' ? { p: [0, hero.pos.y, 0] } : null);
    const h = sv ? sv.p[1] - baseY : 0;
    if (h > 20 && !S.newConfirm) {
      S.newConfirm = 1;
      $(labelId).textContent = `Wirklich von vorn? ${Math.round(h)} m gehen verloren`;
      $(labelId).closest('button').classList.add('warn');
      later(() => { S.newConfirm = 0; const l = $(labelId); if (l) { l.textContent = 'Neuer Aufstieg'; l.closest('button').classList.remove('warn'); } }, 3500);
      return;
    }
    S.newConfirm = 0;
    $(labelId).closest('button').classList.remove('warn');
    go();
  }

  function showDone() {
    if (S.mode !== 'play' || !S.result) return;
    const r = S.result;
    const rows = lb.upRows({ h: set.best.h, ms: set.best.ms }, profile.name);
    const rank = rows.findIndex((x) => x.me) + 1;
    const lbHtml = rows.length
      ? rows.slice(0, 8).map((x, i) => `<div class="${x.me ? 'me' : ''}"><span>${i + 1}.</span><span class="nm">${esc(x.name)}${x.me && !(x.localOnly && !profile.name) ? ' (du)' : ''}</span><span>${x.ms != null ? fmtMs(x.ms) : `${Math.round(x.h)} m`}</span></div>`).join('')
      : '<p class="mm-hint">Noch keine Einträge.</p>';
    $('mm-done-card').innerHTML = `
      <span class="mm-eyebrow">Höhenrausch · ${r.easy ? 'mit Rastplätzen' : 'klassisch'}</span>
      <h2>Gipfel erreicht</h2>
      ${r.newBest ? `<span class="mm-badge">${r.firstTime ? 'Zum ersten Mal oben!' : 'Neue Bestzeit'}</span>` : ''}
      <div class="mm-big">${fmtMs(r.ms)}</div>
      <div class="mm-stats">
        <div><strong>${r.falls}</strong><span>Stürze</span></div>
        <div><strong>${r.fallM} m</strong><span>Tiefer gefallen</span></div>
        <div><strong>${r.gems} / ${r.total}</strong><span>Bergkristalle</span></div>
        <div><strong>${r.edel} / 5</strong><span>Edelweiss</span></div>
      </div>
      ${r.easy ? '<p class="mm-hint">Mit Rastplätzen zählt der Aufstieg nicht für die Bestenliste. Schaffst du es auch klassisch?</p>' : ''}
      ${!profile.name && !r.easy ? '<form class="mm-name" id="mm-name-form"><input id="mm-name" maxlength="18" placeholder="Dein Name für die Bestenliste" autocomplete="nickname"><button class="mm-btn" type="submit" style="width:auto">Eintragen</button></form>' : ''}
      <div><span class="mm-eyebrow">Bestenliste${rank ? ` · Platz ${rank} von ${rows.length}` : ''}</span><div class="mm-lb">${lbHtml}</div><p class="mm-hint" style="margin-top:8px">${esc(lb.status().text)}</p></div>
      <div class="mm-row">
        <button class="mm-btn primary" id="mm-again" type="button"><span class="lbl">Nochmal hoch</span><small>${device() === 'pad' ? '✕ / A' : device() === 'touch' ? '' : 'Enter'}</small></button>
        <button class="mm-btn" id="mm-to-title" type="button"><span>Zum Titel</span></button>
      </div>`;
    input.unlock();
    setMode('done');
    $('mm-again').addEventListener('click', () => startRun(true));
    $('mm-to-title').addEventListener('click', () => setMode('title'));
    $('mm-name-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (profile.setName($('mm-name').value)) {
        lb.submitUp({ h: SUMMIT, ms: set.best.ms, falls: r.falls }, profile.name);
        S.mode = 'play';
        showDone();
      }
    });
    if (device() === 'pad') $('mm-again').focus();
  }

  // ---------- settings ----------
  function renderSettings() {
    $('mm-sens').value = set.sens; $('mm-sens-o').textContent = set.sens.toFixed(2);
    $('mm-vol').value = set.vol; $('mm-vol-o').textContent = `${Math.round(set.vol * 100)} %`;
    $('mm-mus').value = set.music; $('mm-mus-o').textContent = `${Math.round(set.music * 100)} %`;
    $('mm-inv').checked = set.invert;
    $('mm-follow').checked = set.follow;
    $('mm-showfps').checked = set.showFps;
    root.querySelectorAll('#mm-q button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === set.quality)));
    $('mm-q-desc').textContent = QUALITY[set.quality].desc + (S.mode === 'pause' ? ' Gilt ab dem nächsten Start.' : '');
    const p = currentPad();
    $('mm-pad-status').textContent = p ? `Controller: ${padLabel(p)}. ✕ springen, □ oder R1 Spurt, L1 Kamera hinter Murmeli, Options Pause.` : 'Kein Controller erkannt. Schliess einen an und drück eine Taste, dann taucht er hier auf.';
  }
  const openSettings = () => { renderSettings(); $('mm-settings').hidden = false; if (device() === 'pad') $('mm-set-close').focus(); };
  const closeSettings = () => { $('mm-settings').hidden = true; if (device() === 'pad') (S.mode === 'pause' ? $('mm-resume') : $('mm-start')).focus(); };
  $('mm-sens').addEventListener('input', (e) => { set.sens = Number(e.target.value); saveSettings(set); renderSettings(); });
  $('mm-vol').addEventListener('input', (e) => { set.vol = Number(e.target.value); sound.setVolume(set.vol); saveSettings(set); renderSettings(); });
  $('mm-mus').addEventListener('input', (e) => { set.music = Number(e.target.value); sound.setMusic(set.music); saveSettings(set); renderSettings(); });
  $('mm-inv').addEventListener('change', (e) => { set.invert = e.target.checked; saveSettings(set); });
  $('mm-follow').addEventListener('change', (e) => { set.follow = e.target.checked; saveSettings(set); });
  $('mm-showfps').addEventListener('change', (e) => { set.showFps = e.target.checked; saveSettings(set); hud.key = ''; });
  root.querySelectorAll('#mm-q button').forEach((b) => b.addEventListener('click', () => {
    if (set.quality === b.dataset.v) return;
    set.quality = b.dataset.v;
    saveSettings(set);
    if (S.mode === 'title') build();
    renderSettings();
  }));
  root.querySelectorAll('#mm-mode button').forEach((b) => b.addEventListener('click', () => {
    if (set.save) return;
    set.mode = b.dataset.v === 'easy' ? 'easy' : 'hard';
    saveSettings(set);
    props.setRelaxed(set.mode === 'easy');
    sound.play('click');
    renderTitle();
  }));
  $('mm-set-close').addEventListener('click', closeSettings);
  $('mm-open-set').addEventListener('click', openSettings);
  $('mm-lib').addEventListener('click', () => { location.hash = ''; });
  $('mm-p-set').addEventListener('click', openSettings);
  $('mm-start').addEventListener('click', () => startRun(false));
  $('mm-new').addEventListener('click', () => askNew('mm-new-l', () => startRun(true)));
  $('mm-resume').addEventListener('click', resume);
  $('mm-p-cp').addEventListener('click', () => { resume(); respawn(); });
  $('mm-p-restart').addEventListener('click', () => askNew('mm-p-restart-l', () => startRun(true)));
  $('mm-p-title').addEventListener('click', toTitle);
  canvas.addEventListener('click', () => { if (S.mode === 'play' && !input.locked && !coarse) input.lock(); }, { signal });
  input.onLock = (locked) => { if (!locked && S.mode === 'play' && !input.free) pause(); };
  input.onLockFailed = () => { if (S.mode === 'play' && !coarse) mouseNote(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.mode === 'play') pause(); else writeSave(); } }, { signal });
  window.addEventListener('pagehide', () => writeSave(), { signal });
  window.addEventListener('gamepadconnected', () => {
    input.last = 'pad';
    if (S.mode === 'title') renderTitle();
    if (!$('mm-settings').hidden) renderSettings();
  }, { signal });

  // ---------- touch ----------
  let touchWired = false;
  function enableTouch() {
    coarse = true;
    root.classList.add('touch');
    if (!touchWired) { touchWired = true; wireTouch(); }
    $('mm-touch').hidden = S.mode !== 'play';
    if (S.mode === 'title') renderTitle();
  }
  if (coarse) enableTouch();
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !coarse) { input.unlock(); enableTouch(); } }, { signal, capture: true });
  function wireTouch() {
    const T = input.touch;
    T.active = true;
    const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* gone */ } };
    // floating stick: appears under the thumb, follows it when it drags past the rim
    const stick = $('mmt-stick'), base = stick.querySelector('.base'), knob = stick.querySelector('.knob');
    const RAD = 62;
    let sid = null, bx = 0, by = 0;
    const place = (el, x, y) => { el.style.left = `${x}px`; el.style.top = `${y}px`; };
    stick.addEventListener('pointerdown', (e) => {
      if (sid !== null) return;
      e.preventDefault();
      sid = e.pointerId;
      const r = stick.getBoundingClientRect();
      bx = e.clientX - r.left; by = e.clientY - r.top;
      stick.classList.add('on');
      place(base, bx, by); place(knob, bx, by);
      cap(stick, e.pointerId);
      input.last = 'touch';
      sound.unlock();
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const r = stick.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      let dx = x - bx, dy = y - by, l = Math.hypot(dx, dy);
      if (l > RAD) { bx = x - (dx / l) * RAD; by = y - (dy / l) * RAD; dx = x - bx; dy = y - by; l = RAD; place(base, bx, by); }
      // small dead zone, then full range; a slight curve for fine steps on narrow logs
      const m = l < 8 ? 0 : Math.min(1, (l - 8) / (RAD - 8));
      const k = l > 0 ? (Math.pow(m, 1.25) / l) : 0;
      T.mx = dx * k; T.my = -dy * k;
      place(knob, bx + dx, by + dy);
    });
    const sEnd = (e) => { if (e.pointerId !== sid) return; sid = null; T.mx = T.my = 0; stick.classList.remove('on'); base.style.left = base.style.top = knob.style.left = knob.style.top = ''; };
    stick.addEventListener('pointerup', sEnd); stick.addEventListener('pointercancel', sEnd);
    // camera: drag on the right half; a quick double tap swings it behind Murmeli
    const looks = new Map(), look = $('mmt-look');
    let lastTap = 0;
    look.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 });
      cap(look, e.pointerId);
      input.last = 'touch';
    });
    look.addEventListener('pointermove', (e) => {
      const l = looks.get(e.pointerId);
      if (!l) return;
      const dx = e.clientX - l.x, dy = e.clientY - l.y;
      T.lookDX += dx; T.lookDY += dy;
      l.moved += Math.abs(dx) + Math.abs(dy);
      l.x = e.clientX; l.y = e.clientY;
    });
    const lUp = (e) => {
      const l = looks.get(e.pointerId);
      looks.delete(e.pointerId);
      if (!l || l.moved > 14 || performance.now() - l.t > 250) return;
      const now = performance.now();
      if (now - lastTap < 320) { T.recenter = true; lastTap = 0; } else lastTap = now;
    };
    look.addEventListener('pointerup', lUp); look.addEventListener('pointercancel', (e) => looks.delete(e.pointerId));
    // buttons: react on touch down, keep track per finger
    const jb = $('mmt-jump');
    let jid = null;
    jb.addEventListener('pointerdown', (e) => { e.preventDefault(); jid = e.pointerId; T.jump = true; T.jumpEdge = true; jb.classList.add('on'); cap(jb, e.pointerId); sound.unlock(); input.last = 'touch'; });
    const jUp = (e) => { if (e.pointerId !== jid) return; jid = null; T.jump = false; jb.classList.remove('on'); };
    jb.addEventListener('pointerup', jUp); jb.addEventListener('pointercancel', jUp);
    const db = $('mmt-dash');
    db.addEventListener('pointerdown', (e) => { e.preventDefault(); T.dash = true; db.classList.add('on'); input.last = 'touch'; });
    const dUp = () => db.classList.remove('on');
    db.addEventListener('pointerup', dUp); db.addEventListener('pointercancel', dUp); db.addEventListener('pointerleave', dUp);
    $('mmt-cam').addEventListener('pointerdown', (e) => { e.preventDefault(); T.recenter = true; });
    $('mmt-pause').addEventListener('pointerdown', (e) => { e.preventDefault(); pause(); });
    $('mm-touch').addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ---------- HUD ----------
  const hud = { key: '' };
  function buildMeter() {
    const m = $('mm-meter'), top = SUMMIT;
    m.innerHTML = level.zones.map((z) => `<i style="bottom:${(Math.max(0, z.y - baseY) / top) * 100}%"></i><em style="bottom:${(Math.max(0, z.y - baseY) / top) * 100}%">${esc(z.name)}</em>`).join('') + '<u id="mm-meter-best"></u><b id="mm-meter-me"></b>';
  }
  function drawHud(dt) {
    const h = Math.max(0, height());
    const key = [Math.floor(h), S.gems, S.edels.join(), Math.floor(S.t * 100), set.showFps ? fps : 0, S.hintKey, device(), S.zone, Math.floor(set.best.h)].join('|');
    if (key !== hud.key) {
      hud.key = key;
      $('mm-h').innerHTML = `${Math.floor(h)}<small>m</small>`;
      $('mm-best').textContent = set.best.h ? `Rekord ${Math.round(Math.max(set.best.h, S.maxH))} m` : '';
      $('mm-gems').textContent = S.gems;
      $('mm-gtot').textContent = `/ ${level.gems.length}`;
      root.querySelectorAll('#mm-edels svg').forEach((s, i) => s.classList.toggle('on', S.edels[i]));
      $('mm-time').textContent = fmtMs(S.t * 1000);
      $('mm-lvname').textContent = level.zones[S.zone]?.name || '';
      $('mm-meter-me').style.bottom = `${clamp(h / SUMMIT, 0, 1) * 100}%`;
      $('mm-meter-best').style.bottom = `${clamp(Math.max(set.best.h, S.maxH) / SUMMIT, 0, 1) * 100}%`;
      const f = $('mm-fps');
      f.hidden = !set.showFps;
      if (set.showFps) f.textContent = `${fps} FPS · ${Q.label}`;
      const hi = S.hintKey ? HINTS[S.hintKey] : null;
      const hb = $('mm-hint');
      if (hi) { hb.innerHTML = typeof hi === 'string' ? hi : hi[device()]; hb.classList.add('show'); } else hb.classList.remove('show');
    }
    if (S.bannerT > 0 && (S.bannerT -= dt) <= 0) $('mm-banner').classList.remove('show');
    if (S.dropT > 0 && (S.dropT -= dt) <= 0) $('mm-drop').classList.remove('show');
  }

  // ---------- camera ----------
  // Mouse: the camera only moves when you move it. Controller and touch: it also swings
  // behind Murmeli while running (setting). Looking down tilts the view up to the next
  // islands above; the camera stays above the ground and slides in front of obstacles.
  function updateCamera(dt, inp, playing) {
    const hs = Math.hypot(hero.vel.x, hero.vel.z);
    if (playing) {
      const look = Math.abs(inp.lookX) + Math.abs(inp.lookY);
      cam.yaw += inp.lookX;
      cam.pitch = clamp(cam.pitch + inp.lookY, -0.62, 1.3);
      cam.want = clamp(cam.want + inp.zoom * 0.7, 3.5, 15);
      cam.idle = look > 0.0005 ? 0 : cam.idle + dt;
      if (inp.recenter) cam.swing = 0.35;
      if (cam.swing > 0) {
        cam.swing -= dt;
        cam.yaw += wrap(hero.yaw - cam.yaw) * Math.min(1, dt * 9);
        cam.pitch += (0.3 - cam.pitch) * Math.min(1, dt * 6);
      } else if (set.follow && device() !== 'kb' && cam.idle > 0.7 && hs > 2 && hero.dashT <= 0) {
        const d = wrap(Math.atan2(hero.vel.x, -hero.vel.z) - cam.yaw);
        if (Math.abs(d) < 2.3) cam.yaw += d * Math.min(1, dt * 1.1) * Math.min(1, hs / HERO.run);
      }
    }
    const p = hero.pos;
    // vertical: lazy while jumping, but never losing a long fall
    const kxz = 1 - Math.exp(-12 * dt);
    const ky = 1 - Math.exp(-(hero.grounded ? 9 : 3.5 + Math.max(0, -hero.vel.y - 6) * 0.8) * dt);
    cam.tgt.x += (p.x - cam.tgt.x) * kxz;
    cam.tgt.z += (p.z - cam.tgt.z) * kxz;
    cam.tgt.y += (p.y + 1.2 - cam.tgt.y) * ky;
    if (cam.tgt.y < p.y + 0.4) cam.tgt.y = p.y + 0.4;
    if (cam.tgt.y > p.y + 3.5) cam.tgt.y = p.y + 3.5;
    // below 0.25 the camera does not sink under Murmeli's feet (the edge of the island would
    // hide it): it stays low and tilts the view up instead
    const lift = Math.max(0, 0.25 - cam.pitch) * 5;
    const filt = (c) => !c.noCam && !(c.obj && c.obj.kind === 'beetle');
    const peMin = Math.asin(clamp((p.y + 0.35 - cam.tgt.y) / Math.max(1, cam.want), -1, 1));
    let pe = Math.max(cam.pitch, peMin), hit = null;
    for (let k = 0; k < 5; k++) {
      const cp = Math.cos(pe);
      _dir.set(-Math.sin(cam.yaw) * cp, Math.sin(pe), Math.cos(cam.yaw) * cp);
      hit = level.space.ray(cam.tgt, _dir, cam.want + 0.4, _ray, filt);
      if (!hit || pe >= 0.45 || hit.t > cam.want * 0.75) break;
      pe = Math.min(0.45, pe + 0.16);
    }
    cam.pe += (pe - cam.pe) * Math.min(1, dt * (pe > cam.pe ? 12 : 3));
    const cp = Math.cos(cam.pe);
    _dir.set(-Math.sin(cam.yaw) * cp, Math.sin(cam.pe), Math.cos(cam.yaw) * cp);
    hit = level.space.ray(cam.tgt, _dir, cam.want + 0.4, _ray, filt);
    const d = hit ? Math.max(1.2, hit.t - 0.4) : cam.want;
    cam.dist = d < cam.dist ? d : cam.dist + (d - cam.dist) * Math.min(1, dt * 2.5);
    camera.position.copy(cam.tgt).addScaledVector(_dir, cam.dist);
    _look.copy(cam.tgt); _look.y += lift;
    camera.lookAt(_look);
    camera.fov = 60 + Math.min(6, Math.max(0, hs - HERO.run) * 0.8) + Math.min(8, Math.max(0, -hero.vel.y - 14) * 0.5);
    camera.updateProjectionMatrix();
  }

  function titleCamera(dt) {
    // on wide screens the picture moves right, so Murmeli stands beside the title card
    const w = root.clientWidth || 640, h = root.clientHeight || 360;
    if (w > 720) camera.setViewOffset(w, h, -w * 0.2, 0, w, h); else camera.clearViewOffset();
    S.title += dt * 0.25;
    // beside Murmeli, low: its profile in front, the climb rising behind it
    const c = level.spawnP, y0 = level.spawnYaw, fx = Math.sin(y0), fz = -Math.cos(y0);
    const sw = Math.sin(S.title) * 0.6;
    camera.position.set(c.x - fz * 5.2 - fx * (1.5 + sw), c.y + 1.1, c.z + fx * 5.2 - fz * (1.5 + sw));
    camera.lookAt(c.x + fx * 3.5, c.y + 3.2, c.z + fz * 3.5);
    camera.fov = 56;
    camera.updateProjectionMatrix();
  }

  function doneCamera(dt) {
    S.doneT += dt;
    const g = level.goalP, a = level.goalYaw + Math.PI * 0.8 + S.doneT * 0.3;
    const tgt = new THREE.Vector3(g.x, g.y + 2, g.z);
    // slowly around the summit cross, pulled in where rocks are in the way
    _dir.set(Math.sin(a), 0.42, -Math.cos(a)).normalize();
    const hit = level.space.ray(tgt, _dir, 13, _ray, (c) => !c.noCam);
    const want = tgt.clone().addScaledVector(_dir, hit ? Math.max(3, hit.t - 0.6) : 13);
    camera.position.lerp(want, Math.min(1, dt * 2));
    camera.lookAt(tgt);
  }

  // ---------- menus with controller and arrow keys ----------
  function activeLayer() {
    if (!$('mm-settings').hidden) return $('mm-settings');
    if (S.mode === 'title') return $('mm-title');
    if (S.mode === 'pause') return $('mm-pause');
    if (S.mode === 'done') return $('mm-done');
    return null;
  }
  function menuInput(inp) {
    const layer = activeLayer();
    if (!layer) return false;
    const a = document.activeElement, inside = a && layer.contains(a) && a !== document.body;
    if (inp.nav) {
      // sliders move with left and right
      if (inside && a.type === 'range' && (inp.nav === 'left' || inp.nav === 'right')) {
        a.value = String(Number(a.value) + (inp.nav === 'right' ? 1 : -1) * Number(a.step || 0.05));
        a.dispatchEvent(new Event('input', { bubbles: true }));
      } else navMove(layer, inp.nav);
      return true;
    }
    if (inp.ok && input.last === 'pad') {
      if (inside) { a.click(); return true; }
      return false;
    }
    if (inp.cancel && input.last === 'pad') {
      if (!$('mm-settings').hidden) closeSettings();
      else if (S.mode === 'pause') resume();
      return true;
    }
    return false;
  }

  // ---------- frame ----------
  let raf = 0, last = performance.now(), fps = 0, fN = 0, fT = 0, time = 0;
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    fN++; fT += dt;
    if (fT >= 0.5) { fps = Math.round(fN / fT); fN = 0; fT = 0; }
    tick(dt);
  }

  const move = { x: 0, z: 0 };
  function tick(dt, draw = true) {
    time += dt;
    const inp = input.read(dt, set.sens, set.invert);
    if (S.mode === 'play') {
      if (inp.pause && !S.done) { pause(); }
      else {
        // stick or keys relative to the camera
        const fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
        move.x = fx * inp.my + Math.cos(cam.yaw) * inp.mx;
        move.z = fz * inp.my + Math.sin(cam.yaw) * inp.mx;
        if (S.done) { move.x = move.z = 0; }
        if (inp.back && S.easy && !S.done && S.respawnT <= 0) respawn();
        if (!S.started && (Math.hypot(move.x, move.z) > 0.1 || inp.jump || inp.dash)) S.started = true;
        respawnTick(dt);
        const frozen = S.respawnT > 0.3;
        if (!frozen) {
          const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
          for (let i = 0; i < n; i++) {
            simStep(level, hero, h, { move, jump: i === 0 && inp.jump && !S.done, jumpHeld: inp.jumpHeld, dash: i === 0 && inp.dash && !S.done });
          }
        }
        if (S.started && !S.done) S.t += dt;
        // a little happy hop on the summit
        if (S.done && hero.grounded && Math.random() < dt * 1.5) { hero.vel.y = 7; hero.grounded = false; }
        handleEvents();
        collect(level, hero, S);
        S.hintKey = S.hint || '';
        handleEvents();
        trackHeight(dt);
        if (hero.pos.y < level.killY && !S.done) lost();
        updateCamera(dt, inp, !S.done);
        if (S.done) doneCamera(dt);
        drawHud(dt);
      }
    } else if (S.mode === 'title') {
      level.t += dt; level.update(level.t, dt);
      hero.vel.set(0, 0, 0);
      titleCamera(dt);
      if (!menuInput(inp) && inp.confirm) {
        const a = document.activeElement;
        if (!(a && root.contains(a) && (a.tagName === 'BUTTON' || a.tagName === 'INPUT'))) startRun(false);
      }
    } else if (S.mode === 'pause') {
      if (inp.pause) resume();
      else menuInput(inp);
    } else if (S.mode === 'done') {
      level.t += dt; level.update(level.t, dt);
      doneCamera(dt);
      if (!menuInput(inp) && inp.confirm && document.activeElement?.tagName !== 'INPUT' && !(document.activeElement && root.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON')) startRun(true);
    }
    if (S.streakT > 0) S.streakT -= dt; else S.streak = 0;
    hero.animate(dt, time);
    level.animate(dt, time);
    props.update(dt, time, hero, level.space);
    props.setScale(camera, renderer.getDrawingBufferSize(_size).y);
    env.update(dt, hero.pos, camera.position);
    sound.setWind(clamp(height() / SUMMIT, 0, 1), S.mode === 'play' ? clamp((-hero.vel.y - 12) / 18, 0, 1) : 0);
    if (draw) render();
  }

  // height, falls, the part of the climb, saving
  function trackHeight(dt) {
    const y = hero.pos.y, h = y - baseY;
    if (hero.grounded) {
      if (!S.wasGrounded) landed();
      S.peakY = y;
    } else if (y > S.peakY) S.peakY = y;
    S.wasGrounded = hero.grounded;
    if (h > S.maxH && hero.grounded) S.maxH = h;
    const z = zoneAt(y);
    if (z !== S.zone) {
      S.zone = z;
      sound.startSong(level.zones[z].music ?? z);
      sound.setBirds(z === 0);
      if (z > S.zoneMax) {
        S.zoneMax = z;
        const Z = level.zones[z];
        banner(Z.name, `${Math.round(Z.y - baseY)} m · ${Z.sub || ''}`, 3);
        sound.play('zone');
      }
    }
    if (S.lbT > 0) S.lbT -= dt;
    if ((S.saveT -= dt) <= 0) { S.saveT = 2; writeSave(); noteBest(); pushHeight(false); }
  }

  function handleEvents() {
    const ev = hero.events;
    for (const e of ev) {
      switch (e.type) {
        case 'jump': sound.play('jump'); props.burst('dust', hero.pos); break;
        case 'jump2': sound.play('jump2'); props.burst('ring', hero.pos); break;
        case 'dash': sound.play('dash'); props.burst('dash', hero.pos); input.rumble(0.2, 0.3, 80); break;
        case 'land': if (e.v > 7) { sound.play('land', e.v); props.burst('dust', hero.pos); } break;
        case 'step': sound.play('step', e.surf); break;
        case 'bounce': sound.play('bounce'); input.rumble(0.3, 0.5, 120); break;
        case 'stomp': sound.play('stomp'); props.burst('stomp', e.p); input.rumble(0.4, 0.5, 100); break;
        case 'hurt': hurt(); break;
        case 'gem': S.gems++; S.streak = S.streakT > 0 ? S.streak + 1 : 0; S.streakT = 1.4; sound.play('gem', S.streak); props.burst('gem', e.p); break;
        case 'edel': S.edels[e.idx] = true; sound.play('edel'); props.burst('edel', e.p); banner('Edelweiss!', `${S.edels.filter(Boolean).length} von 5 gefunden`, 2); break;
        case 'cp': if (S.easy) { S.cp = e.cp; sound.play('cp'); banner('Rastplatz', 'Nach einem Sturz ins Nebelmeer geht es hier weiter', 1.8); } break;
        case 'goal': if (!S.done) finish(); break;
        default: break;
      }
    }
    ev.length = 0;
    // crumbling rocks crack once
    for (const k of level.crumbles) if (k.cracked) { k.cracked = false; sound.play('crack'); }
  }

  function render() {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function resize() {
    const w = root.clientWidth || 640, h = root.clientHeight || 360;
    const pr = Math.min(window.devicePixelRatio || 1, Q.maxPr) * Q.pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
  }
  const ro = new ResizeObserver(() => { if (alive && Q) resize(); });
  ro.observe(root);

  build();
  setMode('title');
  sound.setBirds(true);
  raf = requestAnimationFrame(frame);

  // dev hooks for tests in the console
  const dev = {
    S, set, cam, camera, renderer, input, get scene() { return scene; }, get env() { return env; }, render, get hero() { return hero; }, get level() { return level; }, get props() { return props; },
    startRun, tick, build, setMode, finish, respawn, pause, resume, writeSave,
  };
  window.__hoehenrausch = dev;

  return {
    unmount() {
      theme.release();
      writeSave();
      noteBest();
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort();
      ro.disconnect();
      input.unlock();
      sound.close();
      dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      style.remove();
      root.innerHTML = '';
      root.classList.remove('mm', 'touch');
      if (window.__hoehenrausch === dev) delete window.__hoehenrausch;
    },
  };
}
