// Firnwache: wave defence at an alpine station. mount() builds the game into a container
// of the site and unmount() removes it with everything it started.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { World, NIGHT, mulberry } from './world.js';
import { Player } from './player.js';
import { Arsenal, WEAPONS } from './weapons.js';
import { Robots, TYPES } from './enemies.js';
import { Fx } from './fx.js';
import { Sfx } from './audio.js';
import { FpsInput } from './input.js';
import { css as CSS, html as HTML } from './ui.js';
import { PERKS, CAT, freshMods, offers as perkOffers, iconSvg } from './perks.js';
import { Supply } from './supply.js';
import { Radar } from './radar.js';
import { fwDaily } from './daily.js';
import { lb, profile } from '../../shared/net.js';
import { useTheme } from '../../shared/ui/theme.js';

export const QUALITY = {
  low: { label: 'Niedrig', desc: 'Ohne Schatten, weniger Partikel, geringere Auflösung. Für Laptops und Tablets.', low: true, shadows: false, shadowSize: 0, pr: 0.75, maxPr: 1, bloom: false, particles: 500, terrain: 70, snow: 300, aniso: 2 },
  medium: { label: 'Mittel', desc: 'Echtzeitschatten, physikalische Materialien, Schneefall.', low: false, shadows: true, shadowSize: 2048, pr: 1, maxPr: 1.5, bloom: false, particles: 900, terrain: 110, snow: 900, aniso: 8 },
  high: { label: 'Hoch', desc: 'Schärfere Schatten, volle Auflösung, Leuchteffekte (Bloom) und mehr Partikel. Für Gaming-PCs.', low: false, shadows: true, shadowSize: 4096, pr: 1, maxPr: 2, bloom: true, msaa: 4, particles: 1400, terrain: 150, snow: 1600, aniso: 12 },
};

const KEY = 'firnwache.v1';
const DEF = { sens: 1, invert: false, fov: 95, quality: null, vol: 0.8, showFps: false, best: null, assist: null, autoFire: null, light: 'auto', radar: true, daily: null };

// Aim assist. cone: degrees around the crosshair where it acts; slow: look speed over a
// target; pull: how fast the view follows a target (1/s); snap: cone for the turn toward a
// target when you start aiming; extra: metres added to the robots' body hit spheres;
// spread: factor on the weapon spread.
const ASSIST = {
  off: { key: 'off', cone: 0, slow: 1, pull: 0, snap: 0, extra: 0, spread: 1 },
  normal: { key: 'normal', cone: 5, slow: 0.6, pull: 2.5, snap: 8, extra: 0.12, spread: 0.85 },
  strong: { key: 'strong', cone: 9, slow: 0.45, pull: 6.5, snap: 12, extra: 0.3, spread: 0.6 },
};
const ASSIST_LABEL = { off: 'Aus', normal: 'Normal', strong: 'Stark' };
const DEVICE_LABEL = { touch: 'Touch', pad: 'Controller', kb: 'Maus' };
function loadSettings() {
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); if (r && typeof r === 'object') return { ...DEF, ...r }; } catch { /* blocked */ }
  return { ...DEF };
}
function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* blocked */ } }

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtNum = (n) => Math.round(n).toLocaleString('de-CH');
const D2R = Math.PI / 180;

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  let alive = true;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('fw');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ff6b2c', accentInk: '#1f0b00' });
  root.innerHTML = HTML;
  const $ = (id) => root.querySelector('#' + id);
  const later = (fn, ms) => setTimeout(() => { if (alive) fn(); }, ms);

  const set = loadSettings();
  // touch screen without mouse; also switched on by the first touch on the game (iPad with keyboard)
  let coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  if (!set.quality || !QUALITY[set.quality]) set.quality = coarse ? 'low' : 'medium';
  root.classList.toggle('touch', coarse);

  const sfx = new Sfx();
  sfx.setVolume(set.vol);
  const canvas = $('fw-gl');
  const input = new FpsInput(canvas, signal, () => input.locked || !ctx.isActive || ctx.isActive());
  let lockWorked = false;

  // ---------- renderer (once) ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.autoClear = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 9000);
  camera.rotation.order = 'YXZ';
  const vmScene = new THREE.Scene();
  const vmCam = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
  const vmHemi = new THREE.HemisphereLight('#dfe9ff', '#5a5f6a', 1.4);
  const vmSun = new THREE.DirectionalLight('#fff1dc', 2.2);
  vmSun.position.set(-0.6, 1, 0.4);
  vmScene.add(vmHemi, vmSun);

  let Q, scene, world, player, arsenal, robots, fx, supply, radar, lamp, composer = null;

  // Image-based light for robots and guns: sky above, bright snow below and the sun. Without
  // it, metal only reflects black. Rebuilt when the light of the day has changed noticeably.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 ground; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vD;
      void main() {
        vec3 d = normalize(vD); float h = d.y;
        vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, ground, smoothstep(0.0, -0.25, h));
        c += sunCol * pow(max(dot(d, sunDir), 0.0), 120.0) * 14.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), envMat));
  let envRT = null, envTod = -1, envStorm = 0;
  function updateEnv(force) {
    if (Q.low) return;
    if (!force && Math.abs(world.tod - envTod) < 0.08 && Math.abs((world.storm || 0) - envStorm) < 0.15) return;
    envTod = world.tod;
    envStorm = world.storm || 0;
    const u = envMat.uniforms, s = world.skyMat.uniforms;
    u.top.value.copy(s.top.value);
    u.hor.value.copy(s.hor.value);
    u.ground.value.copy(world.hemi.groundColor).multiplyScalar(0.55 + world.hemi.intensity * 0.35);
    u.sunDir.value.copy(world.sunDir);
    u.sunCol.value.copy(world.sun.color).multiplyScalar(world.sun.intensity * 0.35);
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0.02);
    vmScene.environment = envRT.texture;
    robots?.setEnv(envRT.texture);
    old?.dispose();
  }
  let barrels = [], pads = [], drops = [], nades = [];
  const S = { mode: 'title', wave: 0, phase: 'inter', interT: 0, score: 0, combo: 0, comboT: 0, kills: 0, shots: 0, hitShots: 0, time: 0,
    shake: 0, hurtT: 0, beatT: 0, dmgDirs: [], hitT: 0, hitCrit: false, killT: 0, todNow: 0, todWant: 0, deathT: 0, punch: 0, magnet: null, adsWas: false, title: 0, lastRun: null,
    // update: upgrades, daily mission, weather, slow motion
    mods: freshMods(), have: {}, perkList: [], daily: null, rng: Math.random, storm: 0, stormWant: 0, stormLast: false, slowT: 0, slowOn: false,
    sinceHurt: 99, adrenT: 0, lastUsed: false, invulnT: 0, lampManual: null, roll: 0, pick: null, waitPick: false, st: null, waveT: 0 };
  const today = () => fwDaily();

  function disposeObj(o) {
    o.traverse((x) => { x.geometry?.dispose(); if (x.material) { x.material.map?.dispose(); x.material.dispose(); } });
  }

  function disposeScene() {
    if (!scene) return;
    robots?.dispose();
    robots = null;
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { for (const k of ['map', 'emissiveMap']) m[k]?.dispose?.(); m.uniforms?.map?.value?.dispose?.(); m.dispose(); }
    });
    for (const l of [...sfx.loops]) l.stop();
    scene = null;
  }

  function build() {
    disposeScene();
    Q = QUALITY[set.quality];
    sfx.cheap = Q.low;
    renderer.shadowMap.enabled = Q.shadows;
    scene = new THREE.Scene();
    world = new World(scene, Q);
    if (Q.low) { envRT?.dispose(); envRT = null; vmScene.environment = null; envTod = -1; }
    else updateEnv(true);
    // explosive barrels are part of the level's colliders (switched off when they blow up)
    barrels = world.barrelDefs.map(([x, z]) => makeBarrel(x, z));
    pads = world.pads.map(makePad);
    drops = [];
    nades = [];
    player = new Player(world);
    if (!arsenal || arsenal.Q !== Q) { arsenal?.dispose(); arsenal = new Arsenal(Q, vmScene); }
    fx = new Fx(scene, Q);
    robots = new Robots(scene, Q, world, {
      sfx, fx, player, explode, hurtPlayer, hitBarrel, env: envRT?.texture || null,
      onKill: (e, how) => onKill(e, how),
      get rng() { return S.rng; },
      notify: (kind, e) => robotNews(kind, e),
      shake: (n) => { S.shake = Math.max(S.shake, n); input.rumble(Math.min(1, n), 0.5, 200); },
    });
    supply = new Supply(scene, Q, world, fx, sfx, {
      facing: (s) => Math.atan2(player.pos.x - s.x, player.pos.z - s.z),
      landed: (s) => { const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z); S.shake = Math.max(S.shake, Math.min(0.5, 6 / (d + 4))); },
    });
    radar = new Radar($('fw-radar'), world);
    // the flashlight: always in the scene (dark when off) so no shader has to recompile
    lamp = new THREE.SpotLight('#fff1dc', 0, 46, 0.4, 0.55, 1.4);
    scene.add(lamp, lamp.target);
    // compile every shader now (robots, rockets, tracers, guns) instead of stuttering in the fight
    const undo = robots.warmup(), undoS = supply.warmup();
    try { renderer.compile(scene, camera); renderer.compile(vmScene, vmCam); } catch { /* only a head start */ }
    undo(); undoS();
    composer = null;
    if (Q.bloom) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: Q.msaa || 0 });
      composer = new EffectComposer(renderer, rt);
      composer.addPass(new RenderPass(scene, camera));
      const vmPass = new RenderPass(vmScene, vmCam);
      vmPass.clear = false;
      vmPass.clearDepth = true;
      composer.addPass(vmPass);
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.45, 0.55, 0.92));
      composer.addPass(new OutputPass());
    }
    resize();
  }

  // ---------- level objects ----------
  const barrelGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.0, 16).translate(0, 0.5, 0);
  const bandGeo = new THREE.CylinderGeometry(0.385, 0.385, 0.16, 16).translate(0, 0.62, 0);
  function makeBarrel(x, z) {
    const m = Q.low ? new THREE.MeshLambertMaterial({ color: '#c0331f' }) : new THREE.MeshStandardMaterial({ color: '#c0331f', roughness: 0.5, metalness: 0.35 });
    const band = new THREE.MeshBasicMaterial({ color: '#f1f0ea' });
    const g = new THREE.Group();
    const body = new THREE.Mesh(barrelGeo, m);
    body.castShadow = body.receiveShadow = Q.shadows;
    g.add(body, new THREE.Mesh(bandGeo, band));
    g.position.set(x, 0, z);
    scene.add(g);
    const c = { min: [x - 0.38, 0, z - 0.38], max: [x + 0.38, 1.0, z + 0.38], mat: 'metal', dynamic: true };
    world.colliders.push(c);
    const b = { x, z, hp: 30, alive: true, pending: 0, g, c };
    c.barrel = b;
    return b;
  }
  function resetBarrels() { for (const b of barrels) { b.alive = true; b.hp = 30; b.pending = 0; b.deadT = 0; b.c.off = false; b.g.visible = true; } }

  function crossTex(bg, fg) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 64, 64);
    g.fillStyle = fg; g.fillRect(24, 10, 16, 44); g.fillRect(10, 24, 44, 16);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function itemMesh(kind, s = 1) {
    const g = new THREE.Group();
    if (kind === 'med') {
      const mat = new THREE.MeshLambertMaterial({ map: crossTex('#f3f3f0', '#d42a1f') });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.32 * s, 0.5 * s), mat));
    } else {
      const mat = Q.low ? new THREE.MeshLambertMaterial({ color: '#56623f' }) : new THREE.MeshStandardMaterial({ color: '#56623f', roughness: 0.7, metalness: 0.2 });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.62 * s, 0.34 * s, 0.4 * s), mat));
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.63 * s, 0.08 * s, 0.41 * s), new THREE.MeshBasicMaterial({ color: '#e7b72e' }));
      g.add(band);
    }
    return g;
  }
  function makePad(p) {
    const y = p.y || 0;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.kind === 'med' ? '#ff5a4a' : '#ffc23a').multiplyScalar(Q.bloom ? 2 : 1), transparent: true, opacity: 0.85 }));
    ring.position.set(p.x, y + 0.02, p.z);
    scene.add(ring);
    const item = itemMesh(p.kind);
    item.position.set(p.x, y + 0.7, p.z);
    item.traverse((o) => { o.castShadow = Q.shadows; });
    scene.add(item);
    return { ...p, y, ring, item, active: true, t: Math.random() * 6 };
  }
  function restock() { for (const p of pads) { p.active = true; p.item.visible = true; p.ring.material.opacity = 0.85; } }
  // on whatever is under the robot (a drone over a container drops onto its roof)
  function drop(kind, x, z, y = 0) {
    x = Math.max(-42, Math.min(42, x)); z = Math.max(-42, Math.min(42, z));
    const gy = world.groundAt(x, z, y + 0.5);
    const item = itemMesh(kind, 0.8);
    item.position.set(x, gy + 0.5, z);
    scene.add(item);
    drops.push({ kind, x, y: gy, z, item, ttl: 20, t: 0 });
  }

  // ---------- combat ----------
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Vector3();
  const eh = {}, wh = {};

  function explode(pos, o) {
    const { r, dmg, size = 1, source } = o;
    fx.explosion(pos, size, pos.y < 1.2);
    sfx.explosion(pos, size);
    const P = player.pos;
    const pd = Math.hypot(P.x - pos.x, P.y + 0.9 - pos.y, P.z - pos.z);
    S.shake = Math.max(S.shake, Math.min(1.1, (size * 14) / (pd + 4)));
    input.rumble(Math.min(1, size * 8 / (pd + 3)), 0.6, 260);
    for (const e of [...robots.list]) {
      if (!e.alive) continue;
      const cy = e.pos.y + (e.T.fly ? 0 : e.T.bound * 0.5);
      const d = Math.hypot(e.pos.x - pos.x, cy - pos.y, e.pos.z - pos.z) - e.T.r;
      if (d < r) {
        const k = Math.pow(1 - Math.max(0, d) / r, 0.7);
        const killer = source === 'robot' || source === 'rocket' || source === 'boss' ? 'friendly' : 'blast';
        const mult = source === 'rocket' ? 0.5 : killer === 'blast' ? S.mods.dmgMul : 1;
        if (robots.damage(e, dmg * k * mult, killer) && killer === 'blast') S.hitT = 0.15;
      }
    }
    if (player.alive && pd < r + 0.4) {
      const k = Math.pow(1 - Math.max(0, pd - 0.4) / r, 0.8);
      const own = source === 'grenade' || source === 'barrel' ? 0.55 : source === 'boss' ? 0.4 : 1;
      if (world.clear(pos.x, pos.y + 0.3, pos.z, P.x, P.y + 1.2, P.z) || pd < 2) hurtPlayer(dmg * k * own, pos);
    }
    for (const b of barrels) {
      if (!b.alive || b.pending) continue;
      if (Math.hypot(b.x - pos.x, 0.5 - pos.y, b.z - pos.z) < r * 0.8) hitBarrel(b, 999, 0.12 + Math.random() * 0.1);
    }
  }

  function hitBarrel(b, dmg, delay = 0.06) {
    if (!b.alive || b.pending) return;
    b.hp -= dmg;
    if (b.hp <= 0) b.pending = delay;
  }

  function hurtPlayer(dmg, from) {
    if (!player.alive || S.mode !== 'play' || S.invulnT > 0) return;
    dmg *= S.mods.taken;
    S.sinceHurt = 0;
    S.st.taken += Math.min(dmg, player.hp);
    // one lethal hit per wave is caught by the reserve
    if (S.mods.lastStand && !S.lastUsed && player.hp - dmg <= 0) {
      S.lastUsed = true;
      S.invulnT = 2;
      player.hp = 1;
      S.hurtT = 0.8;
      feed('Notreserve! 2 s geschützt', 0);
      sfx.hurt(); sfx.heartbeat();
      return;
    }
    player.damage(dmg);
    S.hurtT = 0.45;
    S.shake = Math.max(S.shake, Math.min(0.5, dmg / 40));
    sfx.hurt();
    input.rumble(Math.min(1, dmg / 25), 0.4, 160);
    if (from) {
      const ang = Math.atan2(from.x - player.pos.x, from.z - player.pos.z);
      S.dmgDirs.push({ ang, t: 1.3 });
      if (S.dmgDirs.length > 6) S.dmgDirs.shift();
    }
    if (!player.alive) die();
  }

  function onKill(e, how) {
    lastKillCheck(e);
    if (how === 'self' || how === 'friendly') {
      if (how === 'friendly' && e.type !== 'tick') feed(`${e.T.name} von Kollegen erwischt`, 0);
      else if (how === 'friendly') feed('Zecke überrollt', 0);
      return checkDrop(e);
    }
    S.kills++;
    S.st.waveKills++;
    S.combo = S.comboT > 0 ? S.combo + 1 : 1;
    S.comboT = S.mods.comboT;
    S.st.bestCombo = Math.max(S.st.bestCombo, S.combo);
    const mult = Math.min(S.mods.multCap, 1 + Math.floor((S.combo - 1) / 3));
    const crit = e.lastCrit && how === 'gun';
    const pts = Math.round(e.T.score * mult * (crit ? 1.5 : 1));
    S.score += pts;
    S.killT = 0.3;
    const wk = how === 'gun' ? arsenal.w.id : how === 'melee' ? 'melee' : 'blast';
    S.st.byW[wk] = (S.st.byW[wk] || 0) + 1;
    if (S.mods.leech && player.alive) player.hp = Math.min(player.maxHp, player.hp + S.mods.leech);
    if (S.mods.adren) S.adrenT = 2.5;
    sfx.killmark();
    input.rumble(0.3, 0.6, 90);
    if (e.T.boss) banner(`${e.T.name} zerstört`, `+${fmtNum(pts)} Punkte`, 3);
    else feed(`+${pts} ${e.T.name}${crit ? ' · präzise' : ''}`, mult);
    checkDrop(e);
  }
  // the last robot of a wave (or the snowcat) goes down in slow motion
  function lastKillCheck(e) {
    if (S.mode !== 'play') return;
    const left = robots.queue.length + robots.list.filter((x) => x.alive).length;
    if (e.T.boss) S.slowT = Math.max(S.slowT, 1.5);
    else if (left === 0 && S.phase === 'fight') S.slowT = Math.max(S.slowT, 0.7);
  }
  function checkDrop(e) {
    const r = Math.random() / S.mods.dropMul;
    const at = [e.pos.x, e.pos.z, e.pos.y];
    if (e.T.boss) { drop('ammo', at[0] + 1.5, at[1], 0); drop('med', at[0] - 1.5, at[1], 0); drop('ammo', at[0], at[1] + 1.5, 0); }
    else if (e.type === 'heavy' || r < 0.13) drop('ammo', ...at);
    else if (r < 0.24) drop('med', ...at);
  }

  function robotNews(kind, e) {
    if (kind === 'boss') {
      banner('Pistenraupe', 'Die Raupe der Station greift an. Wunder Punkt: der Motor hinten. Hupt sie, spring aus der Bahn.', 4.5);
      sfx.horn(e.pos);
    } else if (kind === 'turret') feed('Geschützturm zerstört', 0);
    else if (kind === 'stunned') feed('Raupe steckt fest · Motor offen', 0);
  }

  function fire() {
    const w = arsenal.w;
    S.shots++;
    camera.updateMatrixWorld();
    _o.copy(camera.position);
    _d.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _r.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _u.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const hs = Math.hypot(player.vel.x, player.vel.z);
    const A = S.assist || ASSIST.off;
    const spread = arsenal.spread(hs, player.grounded && !player.sliding, player.h < 1.7) * D2R * A.spread;
    // muzzle in world space, for tracers and light
    const ml = arsenal.muzzleLocal();
    const muzzle = _m.set(ml.x * 1.6, ml.y * 1.6, Math.max(-1.2, ml.z * 1.6)).applyMatrix4(camera.matrixWorld);
    let hitAny = false, crit = false, killed = false;
    for (let k = 0; k < w.pellets; k++) {
      const a = Math.random() * Math.PI * 2, s = Math.tan(spread * Math.sqrt(Math.random()));
      const d = _p.copy(_d).addScaledVector(_r, Math.cos(a) * s).addScaledVector(_u, Math.sin(a) * s).normalize();
      if (w.pierce) { const r = railShot(d, w, A, muzzle); hitAny = r.hit; crit = r.crit; killed = r.killed; continue; }
      const re = robots.raycast(_o, d, w.range, eh, A.extra);
      const rw = world.raycast(_o.x, _o.y, _o.z, d.x, d.y, d.z, re ? re.t : w.range, wh);
      let end;
      if (re && (!rw || re.t <= rw.t)) {
        let dmg = w.dmg * re.mult * S.mods.dmgMul * (re.crit ? S.mods.critMul : 1);
        if (w.falloff) { const [n0, n1, kmin] = w.falloff; dmg *= re.t <= n0 ? 1 : re.t >= n1 ? kmin : 1 - (1 - kmin) * (re.t - n0) / (n1 - n0); }
        end = _o.clone().addScaledVector(d, re.t);
        re.e.lastCrit = re.crit;
        if (robots.damage(re.e, dmg, 'gun', re.part)) killed = true;
        hitAny = true;
        crit = crit || re.crit;
        S.st.hits++; if (re.crit) S.st.crits++;
        fx.impact(end, { x: -d.x, y: -d.y, z: -d.z }, 'robot');
        if (re.armor) { fx.fizzle(end, '#8fd0ff'); }
        if (k === 0) sfx.impact(end, 'robot');
      } else if (rw) {
        end = new THREE.Vector3(rw.x, rw.y, rw.z);
        if (rw.c.barrel) hitBarrel(rw.c.barrel, w.dmg);
        else fx.impact(end, { x: rw.nx, y: rw.ny, z: rw.nz }, rw.mat);
        if (k === 0 && Math.random() < 0.5) sfx.impact(end, rw.mat);
      } else end = _o.clone().addScaledVector(d, w.range);
      if (w.tracerEvery && (S.shots % w.tracerEvery === 0 || w.pellets > 1) && k < 3) fx.tracer(muzzle, end);
    }
    if (hitAny) { S.hitShots++; S.hitT = 0.14; S.hitCrit = crit; if (!killed) sfx.hitmark(crit); }
    // recoil: most of it moves the aim, the rest is a camera kick that recovers
    const kick = w.kick * (1 - arsenal.ads * 0.35) * (player.h < 1.7 ? 0.8 : 1) * S.mods.recoilMul;
    player.pitch += kick * 0.55 * D2R;
    S.punch += kick * 0.45 * D2R;
    player.yaw += (Math.random() - 0.5) * w.kickYaw * D2R;
    S.shake = Math.max(S.shake, w.shake * 0.4);
    if (w.id === 'rail') sfx.rail(); else sfx.shot(w.id);
    if (w.id === 'shotgun') sfx.pump();
    fx.muzzle(muzzle, w.id === 'rail' ? '#7fd4ff' : '#ffb070', w.id === 'shotgun' ? 9 : w.id === 'rail' ? 10 : 5);
    fx.muzzleSmoke(muzzle, _d);
    input.rumble(w.id === 'shotgun' ? 0.7 : 0.25, w.id === 'shotgun' ? 0.5 : 0.35, w.id === 'shotgun' ? 120 : 50);
  }

  // The rail gun: one line through everything until a wall; each robot it passes takes a bit
  // less, and front armour only halves it.
  function railShot(d, w, A, muzzle) {
    const skip = new Set();
    const rw = world.raycast(_o.x, _o.y, _o.z, d.x, d.y, d.z, w.range, wh);
    const tmax = rw ? rw.t : w.range;
    let hit = false, crit = false, killed = false, k = 1;
    for (let n = 0; n < 12; n++) {
      const re = robots.raycast(_o, d, tmax, eh, A.extra, skip);
      if (!re) break;
      skip.add(re.e);
      const end = _o.clone().addScaledVector(d, re.t);
      const mult = re.armor ? Math.max(0.5, re.mult) : re.mult;
      re.e.lastCrit = re.crit;
      if (robots.damage(re.e, w.dmg * mult * k * S.mods.dmgMul * (re.crit ? S.mods.critMul : 1), 'gun', re.part)) killed = true;
      hit = true; crit = crit || re.crit;
      S.st.hits++; if (re.crit) S.st.crits++;
      fx.impact(end, { x: -d.x, y: -d.y, z: -d.z }, 'robot');
      fx.sparks(end, 12, '#7fd4ff');
      k *= 0.8;
    }
    const end = _o.clone().addScaledVector(d, tmax);
    if (rw) {
      if (rw.c.barrel) hitBarrel(rw.c.barrel, 999);
      else { fx.impact(end, { x: rw.nx, y: rw.ny, z: rw.nz }, rw.mat); fx.sparks(end, 10, '#7fd4ff'); }
    }
    fx.beam(muzzle, end, '#7fd4ff', 0.5, 0.045);
    return { hit, crit, killed };
  }

  // a shove with the gun: strong at arm's length, good against ticks and drones
  function melee() {
    _d.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const o = camera.position;
    let hit = 0;
    for (const e of robots.list) {
      if (!e.alive || e.emerge > 0.4) continue;
      const cy = e.pos.y + (e.T.fly ? 0 : Math.min(1.4, e.T.bound * 0.5));
      const dx = e.pos.x - o.x, dy = cy - o.y, dz = e.pos.z - o.z;
      const dist = Math.hypot(dx, dy, dz) - e.T.r;
      if (dist > 1.9) continue;
      const l = Math.hypot(dx, dy, dz) || 1;
      if ((dx * _d.x + dy * _d.y + dz * _d.z) / l < 0.55) continue;
      hit++;
      e.lastCrit = false;
      const p = new THREE.Vector3(e.pos.x - dx / l * e.T.r, cy, e.pos.z - dz / l * e.T.r);
      fx.sparks(p, 14);
      fx.impact(p, { x: -_d.x, y: -_d.y, z: -_d.z }, 'robot');
      if (!e.T.boss) { e.vel.x += _d.x * 7; e.vel.z += _d.z * 7; }
      robots.damage(e, 75 * S.mods.dmgMul, 'melee');
    }
    sfx.melee(hit > 0);
    if (hit) { S.hitT = 0.14; S.punch -= 0.6 * D2R; S.shake = Math.max(S.shake, 0.15); input.rumble(0.5, 0.4, 90); }
  }

  function throwNade() {
    sfx.throwNade();
    _d.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8).scale(1, 1.25, 1), new THREE.MeshLambertMaterial({ color: '#4b5a3c' }));
    m.castShadow = Q.shadows;
    scene.add(m);
    const p = camera.position.clone().addScaledVector(_d, 0.5);
    p.y -= 0.15;
    const v = _d.clone().multiplyScalar(15);
    v.y += 3.2;
    v.x += player.vel.x * 0.5; v.z += player.vel.z * 0.5;
    nades.push({ p, v, fuse: 1.9, m, age: 0 });
  }

  function updateNades(dt) {
    for (let i = nades.length - 1; i >= 0; i--) {
      const n = nades[i];
      n.age += dt;
      n.fuse -= dt;
      const steps = 3, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        n.v.y -= 18 * h;
        n.p.addScaledVector(n.v, h);
        const r = 0.08, p = n.p;
        const c = world.overlap(p.x - r, p.y - r, p.z - r, p.x + r, p.y + r, p.z + r);
        if (c) {
          const px = Math.min(p.x + r - c.min[0], c.max[0] - (p.x - r));
          const py = Math.min(p.y + r - c.min[1], c.max[1] - (p.y - r));
          const pz = Math.min(p.z + r - c.min[2], c.max[2] - (p.z - r));
          const sp = n.v.length();
          if (py <= px && py <= pz) { p.y += p.y < (c.min[1] + c.max[1]) / 2 ? -py : py; n.v.y *= -0.38; n.v.x *= 0.7; n.v.z *= 0.7; }
          else if (px < pz) { p.x += p.x < (c.min[0] + c.max[0]) / 2 ? -px : px; n.v.x *= -0.45; }
          else { p.z += p.z < (c.min[2] + c.max[2]) / 2 ? -pz : pz; n.v.z *= -0.45; }
          if (sp > 2.5) sfx.bounce(p);
        }
      }
      n.m.position.copy(n.p);
      n.m.rotation.x += dt * 9;
      // explodes on a robot it flies into
      let touch = false;
      if (n.age > 0.25) for (const e of robots.list) {
        const cy = e.pos.y + (e.T.fly ? 0 : e.T.bound * 0.5);
        if (Math.hypot(e.pos.x - n.p.x, cy - n.p.y, e.pos.z - n.p.z) < e.T.r + 0.35) { touch = true; break; }
      }
      if (n.fuse <= 0 || touch) {
        explode(n.p.clone(), { r: 6 * S.mods.nadeR, dmg: 150, size: 1.1 * Math.sqrt(S.mods.nadeR), source: 'grenade' });
        if (S.mods.emp) { robots.stunArea(n.p, 9 * S.mods.nadeR, 2.5); fx.flash(n.p, '#8fd0ff', 20, 0.4, 20); }
        scene.remove(n.m);
        n.m.geometry.dispose(); n.m.material.dispose();
        nades.splice(i, 1);
      }
    }
  }

  // ---------- run flow ----------
  function newRun(daily = false) {
    const D = daily ? today() : null;
    S.daily = D;
    S.rng = mulberry(D ? D.seed : (Math.random() * 2 ** 32) >>> 0);
    const mod = D?.mod.id;
    S.mods = freshMods();
    if (mod === 'glass') { S.mods.maxHp = 60; S.mods.dmgMul = 1.35; }
    S.have = {}; S.perkList = [];
    player.reset(world.playerStart);
    player.maxHp = player.hp = S.mods.maxHp;
    arsenal.reset(S.mods, mod === 'short' ? [true, false, true, false] : [true, true, true, false], mod === 'short' ? 2 : 1);
    robots.reset();
    supply.clear();
    radar.reset();
    for (const n of nades) scene.remove(n.m);
    nades = [];
    for (const d of drops) { scene.remove(d.item); disposeObj(d.item); }
    drops = [];
    resetBarrels();
    restock();
    const night = mod === 'night';
    Object.assign(S, { wave: 0, phase: 'inter', interT: 5, score: 0, combo: 0, comboT: 0, kills: 0, shots: 0, hitShots: 0, time: 0, shake: 0, hurtT: 0, dmgDirs: [], hitT: 0, killT: 0,
      todNow: night ? NIGHT : 0, todWant: night ? NIGHT : 0, deathT: 0, punch: 0, magnet: null,
      storm: 0, stormWant: 0, stormLast: false, slowT: 0, dropPending: null, sinceHurt: 99, adrenT: 0, lastUsed: false, invulnT: 0, lampManual: null, roll: 0, pick: null, waitPick: false, waveT: 0,
      st: { hits: 0, crits: 0, taken: 0, bestCombo: 0, byW: {}, waves: [], waveKills: 0 } });
    if (S.slowOn) { S.slowOn = false; sfx.setSlow(false); }
    world.setStorm(0);
    sfx.setWind(0);
    world.setTime(S.todNow, true);
    syncVmLight();
    updateEnv(true);
    if (D) banner(`Tageseinsatz · ${D.mod.name}`, D.mod.desc, 5);
    else banner('Stellung beziehen', 'Die erste Welle kommt gleich. Hol dir Munition an den gelben Ringen, Erste Hilfe an den roten.', 4.2);
    $('fw-feed').innerHTML = '';
    hud.key = ''; hud.perkKey = '';
  }

  function startWave() {
    S.wave++;
    S.phase = 'fight';
    S.waitPick = false;
    S.waveT = 0;
    S.st.waveKills = 0;
    S.lastUsed = false;
    const mod = S.daily?.mod.id, boss = S.wave % 5 === 0;
    robots.startWave(S.wave, { ticks: mod === 'ticks', heavy: mod === 'heavy' });
    // weather: now and then a snowstorm rolls over the pass (never with the snowcat)
    const storm = !boss && (mod === 'storm' ? S.wave >= 2 : S.wave >= 4 && !S.stormLast && S.rng() < 0.25);
    S.stormWant = storm ? 1 : 0;
    S.stormLast = storm;
    sfx.wave(true);
    const T = robots.queue.reduce((m, t) => ((m[t] = (m[t] || 0) + 1), m), {});
    const parts = ['groomer', 'heavy', 'sentinel', 'walker', 'mender', 'tick', 'drone'].filter((t) => T[t]).map((t) => `${T[t]} ${TYPES[t].name}`);
    banner(boss ? `Welle ${S.wave} · Boss` : `Welle ${S.wave}`, storm ? 'Schneesturm zieht auf. Achte auf die leuchtenden Augen.' : parts.join(' · '), storm ? 3.2 : 2.6);
  }

  function waveCleared() {
    S.phase = 'inter';
    S.interT = 14;
    S.waitPick = false;
    const bonus = 250 * S.wave;
    S.score += bonus;
    S.st.waves.push({ t: S.waveT, k: S.st.waveKills, boss: S.wave % 5 === 0 });
    S.stormWant = 0;
    sfx.wave(false);
    restock();
    resetBarrels();
    if (S.daily?.mod.id !== 'night') S.todWant = Math.min(NIGHT, S.wave / 8.5);
    // supply drop with upgrades somewhere open, not right on top of the player
    const n = S.daily?.mod.id === 'ration' ? 4 : 3;
    const list = perkOffers(S.have, S.wave + 1, S.rng, n);
    if (list.length) {
      const P = player.pos, sites = world.dropSites;
      const ok = sites.filter((t) => { const d = Math.hypot(t.x - P.x, t.z - P.z); return d > 9 && d < 30; });
      const pool = ok.length ? ok : sites;
      const site = pool[Math.floor(S.rng() * pool.length)];
      S.dropPending = { site, list, t: 1.4 };
      // no countdown: the next wave comes once an upgrade is taken (or on Enter)
      S.waitPick = true;
      banner(`Welle ${S.wave} gehalten`, `+${fmtNum(bonus)} Bonus · Versorgung im Anflug. Wähl ein Upgrade, dann geht es weiter.`, 3.4);
    } else banner(`Welle ${S.wave} gehalten`, `+${fmtNum(bonus)} Bonus · Vorräte aufgefüllt`, 3);
  }

  function takePerk(p) {
    if (S.phase === 'inter' && S.waitPick) { S.waitPick = false; S.interT = 3; }
    S.have[p.id] = (S.have[p.id] || 0) + 1;
    if (S.have[p.id] === 1) S.perkList.push(p.id);
    p.apply(S.mods);
    if (p.id === 'nades') arsenal.grenades = Math.min(S.mods.nadeMax, arsenal.grenades + 1);
    if (p.id === 'medic') { player.maxHp = S.mods.maxHp; player.hp = Math.min(player.maxHp, player.hp + 20); }
    if (p.id === 'rail') { arsenal.unlock(3); arsenal.select(3); }
    sfx.perk();
    input.rumble(0.3, 0.3, 120);
    banner(p.name, p.desc(S.have[p.id]), 2.6);
    hud.key = ''; hud.perkKey = '';
  }

  function die() {
    S.mode = 'dead';
    S.deathT = 0;
    input.unlock();
    supply.clear();
    if (S.slowOn) { S.slowOn = false; sfx.setSlow(false); }
    S.slowT = 0;
    const acc = S.shots ? S.hitShots / S.shots : 0;
    S.lastRun = { score: S.score, wave: S.wave, kills: S.kills, acc, time: S.time, daily: S.daily?.id || null };
    if (S.daily) {
      const prev = set.daily && set.daily.id === S.daily.id ? set.daily : null;
      S.lastRun.newBest = !prev || S.score > prev.score;
      if (S.lastRun.newBest && S.score > 0) { set.daily = { ...S.lastRun, id: S.daily.id }; saveSettings(set); }
      if (S.score > 0 && profile.name) lb.submitFwDaily?.(S.daily.id, S.lastRun, profile.name);
    } else {
      const prev = set.best;
      S.lastRun.newBest = !prev || S.score > prev.score;
      if (S.lastRun.newBest && S.score > 0) { set.best = { ...S.lastRun, at: new Date().toISOString() }; saveSettings(set); }
      if (S.score > 0 && profile.name) lb.submitFw(S.lastRun, profile.name);
    }
    later(showOver, 1700);
  }

  // ---------- screens ----------
  function setMode(m) {
    S.mode = m;
    $('fw-title').hidden = m !== 'title';
    $('fw-hud').hidden = !['play', 'pause', 'dead'].includes(m);
    $('fw-pause').hidden = m !== 'pause';
    $('fw-over').hidden = m !== 'over';
    $('fw-touch').hidden = !(coarse && m === 'play');
    if (m === 'play' && coarse) $('fwt-fire').classList.toggle('auto', autoFireOn());
    if (m === 'title') renderTitle();
    if (m === 'pause') renderPause();
  }

  const dailyBest = () => { const d = today(); return set.daily && set.daily.id === d.id ? set.daily : null; };

  function renderTitle() {
    const b = set.best;
    $('fw-best').innerHTML = b
      ? `<div><span class="fw-eyebrow">Bestwert</span><strong>${fmtNum(b.score)}</strong></div><div><span class="fw-eyebrow">Welle</span><strong>${b.wave}</strong></div><div><span class="fw-eyebrow">Abschüsse</span><strong>${b.kills}</strong></div>`
      : '<div><span class="fw-eyebrow">Noch kein Einsatz</span><strong>Welle 1 wartet</strong></div>';
    const pad = input.last === 'pad' || input.pad();
    $('fw-start-sub').textContent = coarse ? `Tippen zum Starten · Auto-Feuer ${autoFireOn() ? 'an' : 'aus'}` : pad ? 'A / ✕ zum Starten' : 'Klick fängt die Maus';
    const D = today(), db = dailyBest();
    $('fw-daily-t').textContent = `Tageseinsatz · ${D.mod.name}`;
    $('fw-daily-s').textContent = `${D.mod.desc} Für alle gleich, eigene Bestenliste.`;
    $('fw-daily-b').textContent = db ? `Heute: ${fmtNum(db.score)}` : 'Heute neu';
    $('fw-keys').innerHTML = pad
      ? '<kbd>L</kbd> laufen <kbd>R</kbd> zielen <kbd>R2</kbd> feuern <kbd>L2</kbd> anvisieren <kbd>✕/A</kbd> springen, klettern <kbd>○/B</kbd> ducken, rutschen <kbd>□/X</kbd> nachladen, Upgrade nehmen <kbd>△/Y</kbd> Waffe <kbd>R1</kbd> Granate <kbd>R3</kbd> Schlag'
      : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> laufen <kbd>Shift</kbd> sprinten <kbd>Leertaste</kbd> springen, klettern <kbd>C</kbd> ducken, im Sprint rutschen <kbd>R</kbd> nachladen <kbd>1</kbd>–<kbd>4</kbd> Waffe <kbd>G</kbd> Granate <kbd>V</kbd> Schlag <kbd>T</kbd> Lampe <kbd>E</kbd> Upgrade nehmen';
  }

  function perkListHtml() {
    if (!S.perkList.length) return '<p class="fw-hint">Noch keine Upgrades. Nach jeder Welle landet ein Abwurf mit drei zur Auswahl.</p>';
    return S.perkList.map((id) => {
      const p = PERKS.find((x) => x.id === id), n = S.have[id];
      return `<div><i style="--c:${CAT[p.cat].color}">${iconSvg(p, 16)}</i><strong>${esc(p.name)}${n > 1 ? ` ×${n}` : ''}</strong><span>${esc(p.desc(n))}</span></div>`;
    }).join('');
  }

  function renderPause() {
    $('fw-p-run').textContent = `${S.daily ? `Tageseinsatz · ${S.daily.mod.name} · ` : ''}Welle ${Math.max(1, S.wave)} · ${fmtNum(S.score)} Punkte`;
    $('fw-p-perks').innerHTML = perkListHtml();
  }

  function banner(t, s, dur = 2.5) {
    $('fw-banner-t').textContent = t;
    $('fw-banner-s').textContent = s || '';
    $('fw-banner').classList.add('show');
    S.bannerT = dur;
  }

  function feed(text, mult) {
    const el = document.createElement('div');
    el.innerHTML = esc(text) + (mult > 1 ? ` <em>×${mult}</em>` : '');
    const f = $('fw-feed');
    f.appendChild(el);
    while (f.children.length > 4) f.firstChild.remove();
    later(() => el.remove(), 1500);
  }

  const W_NAME = { pistol: 'Pistole', rifle: 'Sturmgewehr', shotgun: 'Schrotflinte', rail: 'Schienengewehr', melee: 'Schlag', blast: 'Explosionen' };
  let overTab = 'all';
  function showOver() {
    if (S.mode !== 'dead' && S.mode !== 'over') return;
    const r = S.lastRun, st = S.st, D = S.daily;
    if (S.mode === 'dead') overTab = D ? 'day' : 'all';
    const dayId = D ? D.id : today().id;
    const rows = overTab === 'day' ? (lb.fwDailyRows ? lb.fwDailyRows(dayId, dailyBest(), profile.name) : []) : lb.fwRows(set.best, profile.name);
    const rank = rows.findIndex((x) => x.me) + 1;
    const lbHtml = rows.length
      ? rows.slice(0, 8).map((x, i) => `<div class="${x.me ? 'me' : ''}"><span>${i + 1}.</span><span class="nm">${esc(x.name)}${x.me && x.localOnly && !profile.name ? '' : x.me ? ' (du)' : ''}</span><span class="w">W${x.wave}</span><span>${fmtNum(x.score)}</span></div>`).join('')
      : `<p class="fw-hint">${overTab === 'day' ? 'Heute hat noch niemand den Tageseinsatz gespielt.' : 'Noch keine Einträge.'}</p>`;
    const fav = Object.entries(st.byW).sort((a, b) => b[1] - a[1])[0];
    const maxT = Math.max(1, ...st.waves.map((w) => w.t));
    $('fw-over-card').innerHTML = `
      <span class="fw-eyebrow">${D ? `Tageseinsatz · ${esc(D.mod.name)}` : 'Station Firn'} · Welle ${r.wave}</span>
      <h2>Station gefallen</h2>
      ${r.newBest && r.score > 0 ? `<span class="fw-newbest">${D ? 'Neuer Tagesbestwert' : 'Neuer Bestwert'}</span>` : ''}
      <div class="fw-stats">
        <div><strong>${fmtNum(r.score)}</strong><span>Punkte</span></div>
        <div><strong>${r.wave}</strong><span>Welle</span></div>
        <div><strong>${r.kills}</strong><span>Abschüsse</span></div>
        <div><strong>${Math.round(r.acc * 100)}%</strong><span>Treffer</span></div>
        <div><strong>${st.hits ? Math.round((st.crits / st.hits) * 100) : 0}%</strong><span>Schwachstellen</span></div>
        <div><strong>${st.bestCombo}</strong><span>Längste Kette</span></div>
        <div><strong>${Math.round(st.taken)}</strong><span>Schaden erlitten</span></div>
        <div><strong>${fmtTime(r.time)}</strong><span>Zeit</span></div>
      </div>
      ${st.waves.length > 1 ? `<div><span class="fw-eyebrow">Dauer jeder Welle${fav ? ` · meiste Abschüsse: ${esc(W_NAME[fav[0]] || fav[0])} (${fav[1]})` : ''}</span><div class="fw-wavelog" style="margin-top:8px">${st.waves.map((w, i) => `<i class="${w.boss ? 'b' : ''}" style="height:${Math.max(8, (w.t / maxT) * 100)}%" title="Welle ${i + 1}: ${Math.round(w.t)} s, ${w.k} Abschüsse"></i>`).join('')}</div></div>` : ''}
      ${S.perkList.length ? `<div><span class="fw-eyebrow">Upgrades</span><div class="fw-perks" style="position:static;width:auto;margin-top:8px">${S.perkList.map((id) => { const p = PERKS.find((x) => x.id === id); return `<span style="--c:${CAT[p.cat].color}" title="${esc(p.name)}">${iconSvg(p, 15)}${S.have[id] > 1 ? `<b>${S.have[id]}</b>` : ''}</span>`; }).join('')}</div></div>` : ''}
      ${!profile.name && r.score > 0 ? `<form class="fw-name" id="fw-name-form"><input id="fw-name" maxlength="18" placeholder="Dein Name für die Bestenliste" autocomplete="nickname"><button class="fw-btn" type="submit" style="width:auto">Eintragen</button></form>` : ''}
      <div>
        <div class="fw-row" style="justify-content:space-between;align-items:center"><span class="fw-eyebrow">Bestenliste${rank ? ` · Platz ${rank} von ${rows.length}` : ''}</span>
          <div class="fw-tabs" role="group" aria-label="Bestenliste"><button type="button" data-t="all" aria-pressed="${overTab === 'all'}">Allzeit</button><button type="button" data-t="day" aria-pressed="${overTab === 'day'}">Heute</button></div></div>
        <div class="fw-lb" style="margin-top:8px">${lbHtml}</div><p class="fw-hint" style="margin-top:8px">${esc(lb.status().text)}</p>
      </div>
      <div class="fw-row">
        <button class="fw-btn primary" id="fw-again" type="button"><span class="lbl">Nochmal</span><small>${input.last === 'pad' ? '✕ / A' : 'Klick'}</small></button>
        <button class="fw-btn" id="fw-to-title" type="button"><span>Zum Titel</span></button>
      </div>`;
    setMode('over');
    $('fw-again').addEventListener('click', () => startRun(!!S.daily));
    $('fw-to-title').addEventListener('click', () => setMode('title'));
    root.querySelectorAll('#fw-over-card .fw-tabs button').forEach((b) => b.addEventListener('click', () => { overTab = b.dataset.t; showOver(); }));
    $('fw-name-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (profile.setName($('fw-name').value)) {
        if (S.lastRun.daily) lb.submitFwDaily?.(S.lastRun.daily, S.lastRun, profile.name);
        else lb.submitFw(S.lastRun, profile.name);
        showOver();
      }
    });
    if (input.last === 'pad') $('fw-again').focus();
  }

  function startRun(daily = false) {
    if (Q !== QUALITY[set.quality]) build();
    sfx.unlock();
    ctx.activate?.();
    if (!coarse && !input.free) input.lock();
    newRun(daily === true);
    setMode('play');
    ctx.onStart?.();
  }

  function pause() {
    if (S.mode !== 'play') return;
    if (S.slowOn) { S.slowOn = false; sfx.setSlow(false); }
    setMode('pause');
    input.unlock();
  }

  function resume() {
    sfx.unlock();
    if (!coarse && !input.free) input.lock();
    setMode('play');
  }

  input.onLock = (locked) => {
    if (locked) { lockWorked = true; hideNote(); return; }
    if (S.mode === 'play') pause();
  };
  input.onLockError = () => {
    if (lockWorked) {
      // the browser wants a short pause after leaving the lock: stay paused, click again
      if (S.mode === 'play') { setMode('pause'); }
      note('Kurz warten und nochmal auf «Weiter» klicken.', 2500);
      return;
    }
    input.free = true;
    note('Die Maus lässt sich hier nicht fangen. Bewege sie über dem Spiel zum Umsehen; am Rand dreht sich die Sicht weiter. Im Vollbild klappt das Fangen meistens.', 7000);
  };
  function note(text, ms) { const n = $('fw-note'); n.textContent = text; n.hidden = false; clearTimeout(note.t); note.t = later(hideNote, ms); }
  function hideNote() { $('fw-note').hidden = true; }

  // ---------- settings ----------
  function renderSettings() {
    $('fw-sens').value = set.sens; $('fw-sens-o').textContent = set.sens.toFixed(2);
    $('fw-fov').value = set.fov; $('fw-fov-o').textContent = `${set.fov}°`;
    $('fw-vol').value = set.vol; $('fw-vol-o').textContent = `${Math.round(set.vol * 100)} %`;
    $('fw-inv').checked = set.invert;
    $('fw-showfps').checked = set.showFps;
    $('fw-radar-on').checked = set.radar !== false;
    root.querySelectorAll('#fw-light button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === (set.light || 'auto'))));
    root.querySelectorAll('#fw-q button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === set.quality)));
    $('fw-q-desc').textContent = QUALITY[set.quality].desc + (S.mode === 'pause' ? ' Gilt ab dem nächsten Einsatz.' : '');
    root.querySelectorAll('#fw-assist button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v || null) === set.assist)));
    root.querySelectorAll('#fw-auto button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v === '' ? null : b.dataset.v === '1') === set.autoFire)));
    const dev = device(), ak = assistKey();
    $('fw-assist-desc').textContent = (set.assist ? '' : `Automatisch für ${DEVICE_LABEL[dev]}: ${ASSIST_LABEL[ak]}. `) + {
      off: 'Keine Hilfe, du zielst ganz selbst.',
      normal: 'Das Zielen bremst leicht über Gegnern und zieht beim Anvisieren sanft nach.',
      strong: 'Das Fadenkreuz folgt Gegnern in der Nähe, und Treffer werden grosszügiger gezählt. Gedacht für Touch.',
    }[ak];
    $('fw-auto-desc').textContent = (set.autoFire === null ? `Automatisch für ${DEVICE_LABEL[dev]}: ${autoFireOn() ? 'an' : 'aus'}. ` : '') + 'Die Waffe feuert von selbst, solange ein Gegner im Fadenkreuz ist.';
  }
  function openSettings() { renderSettings(); $('fw-settings').hidden = false; }
  function closeSettings() { $('fw-settings').hidden = true; }
  $('fw-sens').addEventListener('input', (e) => { set.sens = Number(e.target.value); saveSettings(set); renderSettings(); });
  $('fw-fov').addEventListener('input', (e) => { set.fov = Number(e.target.value); saveSettings(set); renderSettings(); });
  $('fw-vol').addEventListener('input', (e) => { set.vol = Number(e.target.value); sfx.setVolume(set.vol); saveSettings(set); renderSettings(); });
  $('fw-inv').addEventListener('change', (e) => { set.invert = e.target.checked; saveSettings(set); });
  $('fw-showfps').addEventListener('change', (e) => { set.showFps = e.target.checked; saveSettings(set); });
  $('fw-radar-on').addEventListener('change', (e) => { set.radar = e.target.checked; saveSettings(set); });
  root.querySelectorAll('#fw-light button').forEach((b) => b.addEventListener('click', () => { set.light = b.dataset.v; S.lampManual = null; saveSettings(set); renderSettings(); }));
  root.querySelectorAll('#fw-q button').forEach((b) => b.addEventListener('click', () => {
    if (set.quality === b.dataset.v) return;
    set.quality = b.dataset.v;
    saveSettings(set);
    if (S.mode === 'title') build();
    renderSettings();
  }));
  root.querySelectorAll('#fw-assist button').forEach((b) => b.addEventListener('click', () => { set.assist = b.dataset.v || null; saveSettings(set); renderSettings(); }));
  root.querySelectorAll('#fw-auto button').forEach((b) => b.addEventListener('click', () => {
    set.autoFire = b.dataset.v === '' ? null : b.dataset.v === '1';
    saveSettings(set);
    renderSettings();
    if (S.mode === 'title') renderTitle();
  }));
  $('fw-set-close').addEventListener('click', closeSettings);
  $('fw-open-set').addEventListener('click', openSettings);
  $('fw-lib').addEventListener('click', () => { location.hash = ''; });
  $('fw-p-set').addEventListener('click', openSettings);
  $('fw-start').addEventListener('click', () => startRun(false));
  $('fw-daily').addEventListener('click', () => startRun(true));
  $('fw-resume').addEventListener('click', resume);
  $('fw-p-restart').addEventListener('click', () => startRun(!!S.daily));
  $('fw-p-title').addEventListener('click', () => { robots.reset(); supply.clear(); world.setStorm(0); sfx.setWind(0); setMode('title'); });
  canvas.addEventListener('click', () => { if (S.mode === 'play' && !input.locked && !input.free && !coarse) input.lock(); }, { signal });
  // a controller that shows up: switch the hints on the title screen to it
  window.addEventListener('gamepadconnected', () => { input.last = 'pad'; if (S.mode === 'title') renderTitle(); }, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal });

  // ---------- touch ----------
  let touchWired = false;
  function enableTouch() {
    coarse = true;
    root.classList.add('touch');
    if (!touchWired) { touchWired = true; wireTouch(); }
    $('fw-touch').hidden = S.mode !== 'play';
    if (S.mode === 'title') renderTitle();
  }
  if (coarse) enableTouch();
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !coarse) { input.unlock(); enableTouch(); } }, { signal, capture: true });
  function wireTouch() {
    const T = input.touch;
    T.active = true;
    $('fw-touch').addEventListener('pointerdown', () => { input.last = 'touch'; }, { capture: true });
    const stick = $('fwt-stick'), base = stick.querySelector('.base'), knob = stick.querySelector('.knob');
    let sid = null, sx = 0, sy = 0;
    stick.addEventListener('pointerdown', (e) => {
      sid = e.pointerId; const r = stick.getBoundingClientRect(); sx = e.clientX; sy = e.clientY;
      stick.classList.add('on');
      base.style.left = knob.style.left = `${sx - r.left}px`; base.style.top = knob.style.top = `${sy - r.top}px`;
      try { stick.setPointerCapture(e.pointerId); } catch { /* gone */ }
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const r = stick.getBoundingClientRect();
      let dx = (e.clientX - sx) / 50, dy = (e.clientY - sy) / 50;
      const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      T.mx = dx; T.my = -dy;
      knob.style.left = `${sx - r.left + dx * 50}px`; knob.style.top = `${sy - r.top + dy * 50}px`;
    });
    const sEnd = (e) => { if (e.pointerId !== sid) return; sid = null; T.mx = T.my = 0; stick.classList.remove('on'); };
    stick.addEventListener('pointerup', sEnd); stick.addEventListener('pointercancel', sEnd);
    // look: drag on the right half, also while holding fire
    const looks = new Map();
    const lookDown = (e) => { looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* gone */ } };
    const lookMove = (e) => { const l = looks.get(e.pointerId); if (!l) return; T.lookDX += e.clientX - l.x; T.lookDY += e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; };
    const lookUp = (e) => looks.delete(e.pointerId);
    for (const el of [$('fwt-look'), $('fwt-fire')]) {
      el.addEventListener('pointerdown', lookDown); el.addEventListener('pointermove', lookMove);
      el.addEventListener('pointerup', lookUp); el.addEventListener('pointercancel', lookUp);
    }
    const fireB = $('fwt-fire');
    fireB.addEventListener('pointerdown', () => { T.fire = true; fireB.classList.add('on'); sfx.unlock(); });
    const fireUp = () => { T.fire = false; fireB.classList.remove('on'); };
    fireB.addEventListener('pointerup', fireUp); fireB.addEventListener('pointercancel', fireUp);
    const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); fn($(id)); });
    tap('fwt-ads', (b) => { T.ads = !T.ads; b.classList.toggle('on', T.ads); });
    tap('fwt-crouch', (b) => { T.crouch = !T.crouch; b.classList.toggle('on', T.crouch); });
    tap('fwt-jump', () => { T.jump = true; });
    tap('fwt-reload', () => { T.reload = true; });
    tap('fwt-swap', () => { T.cycle = true; });
    tap('fwt-nade', () => { T.grenade = true; });
    tap('fwt-melee', () => { T.melee = true; });
    tap('fwt-take', () => { T.use = true; });
    tap('fwt-next', () => { T.next = true; });
    tap('fwt-pause', () => pause());
  }

  // ---------- HUD ----------
  const hud = { key: '', perkKey: '', pickKey: '', bossKey: '', cross: $('fw-cross'), cx: null };
  function drawHud(dt) {
    const w = arsenal.w, s = arsenal.s;
    const key = [Math.ceil(player.hp), player.maxHp, s.mag, s.reserve, arsenal.cur, arsenal.owned.join(''), arsenal.grenades, S.mods.nadeMax, S.score, S.wave, S.phase, Math.ceil(S.interT), S.waitPick, supply.state, !!S.dropPending, device(), robots.remaining, S.comboT > 0 ? S.combo : 0, set.showFps ? fps : 0].join('|');
    if (key !== hud.key) {
      hud.key = key;
      $('fw-hp').textContent = Math.ceil(player.hp);
      const bar = $('fw-hpbar');
      bar.style.width = `${(player.hp / player.maxHp) * 100}%`;
      bar.classList.toggle('low', player.hp < 35);
      const mag = $('fw-mag');
      mag.textContent = s.mag;
      mag.classList.toggle('empty', s.mag === 0);
      $('fw-res').textContent = Number.isFinite(s.reserve) ? `/ ${s.reserve}` : '/ ∞';
      $('fw-wname').textContent = w.name;
      $('fw-slots').innerHTML = WEAPONS.map((x, i) => (arsenal.owned[i] ? `<b class="${i === arsenal.cur ? 'on' : ''}">${i + 1}</b>` : '')).join('') + Array.from({ length: S.mods.nadeMax }, (_, i) => `<i class="${i < arsenal.grenades ? '' : 'off'}"></i>`).join('');
      $('fw-score').textContent = fmtNum(S.score);
      const mult = Math.min(S.mods.multCap, 1 + Math.floor((S.combo - 1) / 3));
      const me = $('fw-mult');
      me.textContent = `×${mult}`;
      me.classList.toggle('on', S.comboT > 0 && mult > 1);
      if (S.phase === 'fight') {
        $('fw-wave').textContent = `Welle ${S.wave}`;
        $('fw-left').textContent = robots.remaining === 1 ? 'Noch 1 Gegner' : `${robots.remaining} Gegner übrig`;
      } else {
        $('fw-wave').textContent = S.wave ? `Welle ${S.wave + 1}` : 'Bereit machen';
        const nk = nextKey();
        $('fw-left').innerHTML = !S.waitPick ? `in ${Math.ceil(S.interT)} s · ${nk} sofort`
          : S.dropPending || supply.state === 'falling' ? `Versorgung im Anflug · ${nk} startet sofort`
          : `Wähl ein Upgrade · ${nk} startet ohne`;
      }
      const f = $('fw-fps');
      f.hidden = !set.showFps;
      if (set.showFps) f.textContent = `${fps} FPS · ${Q.label}`;
    }
    // upgrades in the corner
    const pk = S.perkList.map((id) => id + S.have[id]).join(',');
    if (pk !== hud.perkKey) {
      hud.perkKey = pk;
      $('fw-perks').innerHTML = S.perkList.map((id) => { const p = PERKS.find((x) => x.id === id); return `<span style="--c:${CAT[p.cat].color}" title="${esc(p.name)}">${iconSvg(p, 15)}${S.have[id] > 1 ? `<b>${S.have[id]}</b>` : ''}</span>`; }).join('');
    }
    // near the supply drop: all offers side by side, in the order they stand on screen; the
    // ring you stand in is selected and the use button takes it
    const list = S.pick?.list || null;
    let pick = '';
    if (list) {
      let nearest = null, nd = Infinity;
      for (const o of list) {
        _pv.set(o.x, o.y + 1.4, o.z).project(camera);
        o.sx = _pv.z > 1 ? (_pv.x < 0 ? -9 : 9) : _pv.x;
        const d = Math.hypot(player.pos.x - o.x, player.pos.z - o.z);
        if (d < nd) { nd = d; nearest = o; }
      }
      list.sort((a, b) => a.sx - b.sx);
      for (const o of list) o.nearest = o === nearest;
      pick = list.map((o) => o.offer.id + (o.inside ? '*' : o.nearest ? '+' : '')).join(',') + '|' + device() + '|' + S.waitPick;
    }
    if (pick !== hud.pickKey) {
      hud.pickKey = pick;
      const el = $('fw-pick');
      el.hidden = !list;
      if (list) {
        const inside = list.find((o) => o.inside);
        const card = (o) => {
          const p = o.offer, c = CAT[p.cat], n = (S.have[p.id] || 0) + 1;
          return `<div class="fw-pc${o.inside ? ' on' : ''}${o.nearest ? ' near' : ''}" style="--c:${c.color}"><span class="ic">${iconSvg(p, 24)}</span><strong>${esc(p.name)}</strong><small>${esc(c.name)}${p.max > 1 ? ` · Stufe ${n}/${p.max}` : ''}</small><p>${esc(p.desc(n))}</p>${o.inside ? `<span class="take">${touch ? 'Ausgewählt' : `${useKey()} nehmen`}</span>` : touch ? '<span class="take hint">In den Ring stellen</span>' : ''}</div>`;
        };
        const touch = device() === 'touch';
        const how = inside ? (touch ? `Tippe auf «Nehmen» für «${esc(inside.offer.name)}»` : `${useKey()} drücken, um «${esc(inside.offer.name)}» zu nehmen`) : 'Stell dich in einen Ring, um ein Upgrade auszuwählen';
        el.innerHTML = `<div class="row">${list.map(card).join('')}</div><span class="how">${how}${S.phase === 'inter' && S.waitPick ? '. Danach startet die nächste Welle.' : ''}</span>`;
      }
      if (touchWired) $('fwt-take').hidden = !(list && list.some((o) => o.inside));
    }
    if (touchWired) {
      const showNext = S.phase === 'inter' && S.waitPick;
      if ($('fwt-next').hidden === showNext) $('fwt-next').hidden = !showNext;
    }
    // boss
    const B = robots.boss;
    const bk = B ? `${Math.ceil((B.hp / B.max) * 200)}|${Math.ceil(Math.max(0, B.turretHp) / B.turretMax * 50)}|${B.mode}|${B.emerge > 0}` : '';
    if (bk !== hud.bossKey) {
      hud.bossKey = bk;
      $('fw-boss').hidden = !B;
      if (B) {
        $('fw-boss-hp').style.width = `${Math.max(0, B.hp / B.max) * 100}%`;
        $('fw-boss-tb').hidden = !(B.turretHp > 0);
        $('fw-boss-t').style.width = `${Math.max(0, B.turretHp / B.turretMax) * 100}%`;
        $('fw-boss-s').textContent = B.mode === 'stunned' ? 'Steckt fest · Motor hinten offen' : B.mode === 'rev' ? 'Hupt · aus der Bahn!' : B.mode === 'charge' ? 'Rammt!' : 'Wunder Punkt: Motor hinten';
      }
    }
    // flashlight hint when it is dark
    const dark = world.tod > 0.75 || S.storm > 0.5;
    const lampTxt = dark && !coarse ? `Lampe ${lamp.intensity > 0 ? 'an' : 'aus'} · ${input.last === 'pad' ? 'Steuerkreuz ↓' : 'T'}` : '';
    if (lampTxt !== hud.lamp) { hud.lamp = lampTxt; $('fw-lamp').hidden = !lampTxt; $('fw-lamp').textContent = lampTxt; }
    $('fw-radar-box').hidden = set.radar === false;
    if (set.radar !== false) radar.draw(dt, { player, robots, supply, storm: S.storm, pads });

    $('fw-vig').style.opacity = String(Math.min(1, Math.max(S.hurtT * 1.6, player.hp < 35 ? (35 - player.hp) / 35 * 0.8 : 0)));
    // crosshair, hit marker, damage directions
    const c = hud.cross, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = hud.cx || (hud.cx = c.getContext('2d'));
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    const spread = arsenal.spread(Math.hypot(player.vel.x, player.vel.z), player.grounded, player.h < 1.7) * D2R * (S.assist?.spread ?? 1);
    const gap = Math.max(4 * dpr, (Math.tan(spread) / Math.tan(camera.fov * D2R / 2)) * (H / 2));
    g.lineCap = 'round';
    // the crosshair stays while aiming: the gun sits beside the line of sight
    if (S.mode === 'play') {
      const a = arsenal.sprintT > 0.5 || arsenal.meleeT > 0 ? 0.25 : 0.95;
      const col = S.onTarget ? '255,86,60' : '255,255,255';
      g.strokeStyle = `rgba(0,0,0,${a * 0.5})`; g.lineWidth = 4 * dpr;
      const L = (8 - arsenal.ads * 2) * dpr;
      const lines = [[cx, cy - gap, cx, cy - gap - L], [cx, cy + gap, cx, cy + gap + L], [cx - gap, cy, cx - gap - L, cy], [cx + gap, cy, cx + gap + L, cy]];
      for (const l of lines) { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); }
      g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = 2 * dpr;
      for (const l of lines) { g.beginPath(); g.moveTo(l[0], l[1]); g.lineTo(l[2], l[3]); g.stroke(); }
      g.fillStyle = `rgba(0,0,0,${a * 0.5})`; g.fillRect(cx - 2 * dpr, cy - 2 * dpr, 4 * dpr, 4 * dpr);
      g.fillStyle = `rgba(${col},${a})`; g.fillRect(cx - dpr, cy - dpr, 2 * dpr, 2 * dpr);
      if (touchWired) $('fwt-fire').classList.toggle('on', input.touch.fire || !!S.autoFiring);
      // rail gun: the rails charge between shots
      if (w.id === 'rail' && arsenal.cool > 0) {
        const k = 1 - arsenal.cool / (60 / w.rpm);
        g.strokeStyle = 'rgba(127,212,255,0.85)'; g.lineWidth = 2 * dpr;
        g.beginPath(); g.arc(cx, cy, 22 * dpr, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g.stroke();
      }
    }
    if (S.hitT > 0) {
      const k = S.killT > 0 ? 1.4 : 1, r0 = 7 * dpr * k, r1 = 15 * dpr * k;
      g.strokeStyle = S.killT > 0 ? 'rgba(255,90,60,0.95)' : S.hitCrit ? 'rgba(255,220,90,0.95)' : 'rgba(255,255,255,0.95)';
      g.lineWidth = (S.killT > 0 ? 3 : 2) * dpr;
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.moveTo(cx + sx * r0, cy + sy * r0); g.lineTo(cx + sx * r1, cy + sy * r1); g.stroke(); }
    }
    const viewAng = Math.atan2(-Math.sin(player.yaw), -Math.cos(player.yaw));
    for (const d of S.dmgDirs) {
      const rel = d.ang - viewAng;
      const a = -rel - Math.PI / 2;
      g.strokeStyle = `rgba(255,60,40,${Math.min(1, d.t) * 0.85})`;
      g.lineWidth = 6 * dpr;
      g.beginPath(); g.arc(cx, cy, 90 * dpr, a - 0.3, a + 0.3); g.stroke();
    }
    // a sentinel paints you: a pulsing marker toward it, a ring when the laser is on you
    if (S.mode === 'play') {
      let painted = false;
      for (const t of robots.threats) {
        const ang = Math.atan2(t.x - player.pos.x, t.z - player.pos.z);
        const a = -(ang - viewAng) - Math.PI / 2;
        const pulse = 0.55 + 0.45 * Math.sin(S.time * (10 + t.k * 20));
        const R = 112 * dpr;
        g.fillStyle = `rgba(255,50,40,${(0.4 + t.k * 0.6) * pulse})`;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (R + 14 * dpr), cy + Math.sin(a) * (R + 14 * dpr));
        g.lineTo(cx + Math.cos(a + 0.09) * R, cy + Math.sin(a + 0.09) * R);
        g.lineTo(cx + Math.cos(a - 0.09) * R, cy + Math.sin(a - 0.09) * R);
        g.closePath(); g.fill();
        if (t.on) painted = Math.max(painted || 0, t.k);
      }
      if (painted) {
        g.strokeStyle = `rgba(255,50,40,${0.3 + painted * 0.6})`;
        g.lineWidth = 2 * dpr;
        g.setLineDash([6 * dpr, 5 * dpr]);
        g.beginPath(); g.arc(cx, cy, (40 - painted * 14) * dpr, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        g.font = `800 ${13 * dpr}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        g.textAlign = 'center';
        g.fillStyle = `rgba(255,80,60,${0.6 + 0.4 * Math.sin(S.time * 24)})`;
        g.fillText('ANVISIERT', cx, cy + 58 * dpr);
      }
      if (S.invulnT > 0) {
        g.strokeStyle = `rgba(79,210,255,${Math.min(1, S.invulnT) * 0.7})`;
        g.lineWidth = 3 * dpr;
        g.beginPath(); g.arc(cx, cy, 60 * dpr, 0, Math.PI * 2); g.stroke();
      }
    }
    S.hitT = Math.max(0, S.hitT - dt);
    S.killT = Math.max(0, S.killT - dt);
    S.dmgDirs = S.dmgDirs.filter((d) => (d.t -= dt) > 0);
    if (S.bannerT > 0 && (S.bannerT -= dt) <= 0) $('fw-banner').classList.remove('show');
  }

  // ---------- frame ----------
  function syncVmLight() {
    vmSun.color.copy(world.sun.color);
    vmSun.intensity = 0.6 + world.sun.intensity * 0.55;
    vmHemi.color.copy(world.hemi.color);
    vmHemi.groundColor.copy(world.hemi.groundColor);
    vmHemi.intensity = world.hemi.intensity * 1.2;
  }

  function step(dt, inp) {
    S.time += dt;
    S.waveT += dt;
    // look (slower when aiming) and aim assist: friction over a robot, the view following it,
    // a short turn toward it when you start aiming
    const A = (S.assist = ASSIST[assistKey()]);
    const zoom = 1 + (arsenal.w.adsZoom - 1) * arsenal.ads;
    let lx = inp.lookX / zoom, ly = inp.lookY / zoom;
    if (A.cone && player.alive) {
      const t = aimTarget(A.cone);
      if (t) {
        lx *= A.slow; ly *= A.slow;
        if (A === ASSIST.strong || inp.ads || inp.fire || S.autoFiring) {
          const k = 1 - Math.exp(-A.pull * dt), cap = 3.2 * dt;
          player.yaw += Math.max(-cap, Math.min(cap, t.yaw * k));
          player.pitch += Math.max(-cap, Math.min(cap, t.pitch * k));
        }
      }
      if (inp.ads && !S.adsWas) { const s = aimTarget(A.snap); if (s) S.magnet = { yaw: s.yaw, pitch: s.pitch, t: 0.14 }; }
    }
    S.adsWas = inp.ads;
    player.yaw -= lx;
    player.pitch = Math.max(-1.52, Math.min(1.52, player.pitch - ly));
    // a robot under the crosshair: the crosshair turns red, and auto-fire pulls the trigger
    S.onTarget = player.alive && onTarget(A.extra);
    S.autoFiring = S.onTarget && autoFireOn() && arsenal.switchTo < 0;
    const trigger = (inp.fire || S.autoFiring) && player.alive;
    if (S.magnet) {
      const m = S.magnet, k = Math.min(1, dt / m.t);
      player.yaw += m.yaw * k * 0.6; player.pitch += m.pitch * k * 0.6;
      m.t -= dt;
      if (m.t <= 0) S.magnet = null;
    }
    // weapons first (sprint ends when firing)
    if (inp.weapon >= 0 && arsenal.select(inp.weapon)) sfx.swap();
    if (inp.cycle === -2) { if (arsenal.select(arsenal.prev)) sfx.swap(); }
    else if (inp.cycle) { if (arsenal.select(arsenal.cycle(inp.cycle))) sfx.swap(); }
    if (inp.reload && !S.pick?.inside && arsenal.startReload()) sfx.reload(arsenal.w.id);
    // adrenaline after a kill: faster feet and a faster trigger
    S.adrenT = Math.max(0, S.adrenT - dt);
    arsenal.rateMul = S.adrenT > 0 ? 1.2 : 1;
    const sprinting = player.sprinting && !trigger;
    const evs = arsenal.update(dt, { fire: trigger, autoTrig: S.autoFiring, ads: inp.ads, grenade: inp.grenade, melee: inp.melee }, sprinting);
    for (const e of evs) {
      if (e.type === 'fire') fire();
      else if (e.type === 'melee') melee();
      else if (e.type === 'throw') throwNade();
      else if (e.type === 'empty') sfx.empty();
      else if (e.type === 'shell') sfx.reload('shotgun');
      else if (e.type === 'autoReload') { if (arsenal.startReload()) sfx.reload(arsenal.w.id); }
      else if (e.type === 'switched') hud.key = '';
    }
    // movement in sub-steps
    const fx0 = -Math.sin(player.yaw), fz0 = -Math.cos(player.yaw);
    const wish = { x: fx0 * inp.my + -fz0 * inp.mx, z: fz0 * inp.my + fx0 * inp.mx };
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const face = { x: fx0, z: fz0 };
    const speedMul = S.mods.speedMul * (S.adrenT > 0 ? 1.2 : 1);
    for (let i = 0; i < n; i++) player.update(dt / n, wish, { sprint: inp.sprint && !trigger, jumpPressed: inp.jump && i === 0, crouch: inp.crouch, ads: arsenal.ads > 0.5, fwd: inp.my, face, speedMul, slideMul: S.mods.slideMul });
    for (const e of player.events) {
      if (e.type === 'step') sfx.step(e.surface, e.sprint, e.quiet);
      else if (e.type === 'land') { sfx.land(e.s); S.shake = Math.max(S.shake, Math.min(0.3, e.s / 40)); }
      else if (e.type === 'slide') { sfx.slide(); fx.dust({ x: player.pos.x, y: player.pos.y, z: player.pos.z }, 6, 1.2, 0.8); }
      else if (e.type === 'mantle') sfx.mantle();
    }
    player.events.length = 0;
    updateNades(dt);

    // waves
    if (S.phase === 'inter') {
      if (!S.waitPick) S.interT -= dt;
      if ((!S.waitPick && S.interT <= 0) || inp.next) startWave();
    } else if (robots.remaining === 0) waveCleared();
    robots.update(dt, player, player.eye);
    S.todNow += (S.todWant - S.todNow) * Math.min(1, dt * 0.25);
    // the storm rolls in over a few seconds and clears more slowly
    S.storm += (S.stormWant - S.storm) * Math.min(1, dt * (S.stormWant > S.storm ? 0.35 : 0.2));
    if (Math.abs(S.storm - S.stormWant) < 0.003) S.storm = S.stormWant;
    world.setStorm(S.storm);
    sfx.setWind(S.storm);
    world.setTime(S.todNow);
    syncVmLight();
    updateEnv(false);

    // supply drop: the upgrade you stand in
    if (S.dropPending && (S.dropPending.t -= dt) <= 0) { supply.call(S.dropPending.site, S.dropPending.list); S.dropPending = null; }
    const sp = supply.update(dt, player, inp.use);
    S.pick = sp;
    if (sp.taken) takePerk(sp.taken);
    // healing and protection over time
    S.sinceHurt += dt;
    S.invulnT = Math.max(0, S.invulnT - dt);
    if (S.mods.regen && S.sinceHurt > 4 && player.alive && player.hp < S.mods.regen) player.hp = Math.min(S.mods.regen, player.hp + 6 * dt);
    // with the demolition upgrade, barrels come back
    if (S.mods.barrels) for (const b of barrels) {
      if (b.alive || b.pending) continue;
      b.deadT = (b.deadT || 0) + dt;
      if (b.deadT > 20 && Math.hypot(player.pos.x - b.x, player.pos.z - b.z) > 2) { b.alive = true; b.hp = 30; b.deadT = 0; b.c.off = false; b.g.visible = true; fx.dust({ x: b.x, y: 0, z: b.z }, 6, 1, 1); }
    }
    if (inp.light) S.lampManual = !lampOn();

    // barrels about to go off
    for (const b of barrels) {
      if (!b.alive || !b.pending) continue;
      b.pending -= dt;
      if (b.pending <= 0) {
        b.alive = false; b.c.off = true; b.g.visible = false;
        fx.debrisBurst({ x: b.x, y: 0.6, z: b.z }, '#c0331f', 8, 7, 0.2);
        explode(new THREE.Vector3(b.x, 0.6, b.z), { r: 5.5, dmg: 130 * (S.mods.barrels ? 1.6 : 1), size: 1.25, source: 'barrel' });
      }
    }
    // pickups
    const P = player.pos;
    for (const p of pads) {
      p.t += dt;
      p.item.position.y = p.y + 0.7 + Math.sin(p.t * 2.2) * 0.08;
      p.item.rotation.y += dt * 1.2;
      if (!p.active) continue;
      if (Math.hypot(P.x - p.x, P.z - p.z) < 1.2 && Math.abs(P.y - p.y) < 1.6 && take(p.kind, S.daily?.mod.id === 'ration' ? 0.5 : 1)) {
        p.active = false; p.item.visible = false; p.ring.material.opacity = 0.18;
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.ttl -= dt; d.t += dt;
      d.item.position.y = d.y + 0.45 + Math.sin(d.t * 3) * 0.06;
      d.item.rotation.y += dt * 1.6;
      d.item.visible = d.ttl > 4 || Math.floor(d.ttl * 6) % 2 === 0;
      const got = Math.hypot(P.x - d.x, P.z - d.z) < 1.1 && Math.abs(P.y - d.y) < 1.5 && take(d.kind, 1);
      if (got || d.ttl <= 0) { scene.remove(d.item); disposeObj(d.item); drops.splice(i, 1); }
    }
    S.comboT = Math.max(0, S.comboT - dt);
    S.hurtT = Math.max(0, S.hurtT - dt);
    if (player.hp < 30 && player.alive) { S.beatT -= dt; if (S.beatT <= 0) { sfx.heartbeat(); S.beatT = 0.9; } }
  }

  // k scales what a pickup gives (half on the daily «Sparration»)
  function take(kind, k = 1) {
    let heal = 0;
    if (kind === 'med') {
      if (player.hp >= player.maxHp) return false;
      heal = Math.round(S.mods.medHeal * k);
      player.hp = Math.min(player.maxHp, player.hp + heal);
    } else {
      if (!arsenal.wantsAmmo()) return false;
      arsenal.addAmmo(k);
      hud.key = '';
    }
    sfx.pickup(kind);
    feed(kind === 'med' ? `+${heal} Zustand` : k < 1 ? 'Etwas Munition' : 'Munition aufgefüllt', 0);
    return true;
  }

  // flashlight: on at dusk, at night and in a storm unless switched by hand
  function lampOn() {
    if (S.lampManual !== null) return S.lampManual;
    if (set.light === 'off') return false;
    return world.tod > 0.8 || S.storm > 0.55;
  }
  const _lf = new THREE.Vector3(), _lr = new THREE.Vector3();
  function placeLamp() {
    const on = (S.mode === 'play' || S.mode === 'pause') && lampOn();
    const want = on ? (Q.low ? 36 : 60) : 0;
    lamp.intensity += (want - lamp.intensity) * 0.35;
    if (lamp.intensity < 0.5 && !on) lamp.intensity = 0;
    _lf.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _lr.set(1, 0, 0).applyQuaternion(camera.quaternion);
    lamp.position.copy(camera.position).addScaledVector(_lr, 0.18).addScaledVector(_lf, 0.1);
    lamp.position.y -= 0.12;
    lamp.target.position.copy(camera.position).addScaledVector(_lf, 12);
    lamp.target.updateMatrixWorld();
  }

  function device() { return input.last === 'pad' ? 'pad' : coarse || input.last === 'touch' ? 'touch' : 'kb'; }
  // the button names for the hints, on the device in use
  function useKey() { const d = device(); return d === 'pad' ? `<kbd>${input.padKind === 'ps' ? '□' : 'X'}</kbd>` : d === 'touch' ? '«Nehmen»' : '<kbd>E</kbd>'; }
  function nextKey() { const d = device(); return d === 'pad' ? `<kbd>${input.padKind === 'ps' ? 'Create' : 'View'}</kbd>` : d === 'touch' ? '«Nächste Welle»' : '<kbd>Enter</kbd>'; }
  const _pv = new THREE.Vector3();
  function assistKey() { return set.assist || { touch: 'strong', pad: 'normal', kb: 'off' }[device()]; }
  function autoFireOn() { return set.autoFire === null || set.autoFire === undefined ? device() === 'touch' : !!set.autoFire; }

  // robot on the line of sight (body spheres widened by `extra`), in reach and not behind a wall
  const otE = {}, otW = {}, _f = new THREE.Vector3();
  function onTarget(extra) {
    const w = arsenal.w, cp = Math.cos(player.pitch), o = camera.position;
    _f.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
    const re = robots.raycast(o, _f, w.id === 'shotgun' ? 24 : Math.min(w.range, 80), otE, extra + 0.08);
    if (!re || re.e.emerge > 0.4) return false;
    return !world.raycast(o.x, o.y, o.z, _f.x, _f.y, _f.z, re.t, otW);
  }

  // nearest robot within `deg` of the crosshair: angles to turn toward it
  function aimTarget(deg) {
    let best = null, bd = deg * D2R;
    const e0 = camera.position;
    for (const e of robots.list) {
      if (!e.alive || e.emerge > 0.4) continue;
      const cy = e.pos.y + e.parts.hit[0].off[1];
      const dx = e.pos.x - e0.x, dy = cy - e0.y, dz = e.pos.z - e0.z;
      if (dx * dx + dz * dz > 80 * 80) continue;
      const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
      let dyaw = yaw - player.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const dp = pitch - player.pitch, a = Math.hypot(dyaw, dp);
      if (a < bd && world.clear(e0.x, e0.y, e0.z, e.pos.x, cy, e.pos.z)) { bd = a; best = { yaw: dyaw, pitch: dp }; }
    }
    return best;
  }

  function placeCamera(dt) {
    const p = player.pos;
    const bob = player.bob, amp = player.bobAmp * (1 - arsenal.ads * 0.8);
    camera.position.set(p.x + Math.cos(bob) * 0.025 * amp * Math.cos(player.yaw), p.y + player.eye - player.dip - Math.abs(Math.sin(bob)) * 0.045 * amp, p.z - Math.cos(bob) * 0.025 * amp * Math.sin(player.yaw));
    S.punch += (0 - S.punch) * Math.min(1, dt * 10);
    S.shake = Math.max(0, S.shake - dt * 2.2);
    const sh = S.shake * S.shake;
    S.roll += ((player.sliding ? 0.07 : 0) - S.roll) * Math.min(1, dt * 8);
    camera.rotation.set(player.pitch + S.punch + (Math.random() - 0.5) * sh * 0.05, player.yaw + (Math.random() - 0.5) * sh * 0.05, (Math.random() - 0.5) * sh * 0.03 + S.roll);
    const aspect = camera.aspect, zoom = 1 + (arsenal.w.adsZoom - 1) * arsenal.ads;
    const h = set.fov * D2R;
    camera.fov = (2 * Math.atan(Math.tan(h / 2) / aspect / zoom)) / D2R + (player.sprinting ? 3 : 0) + S.roll * 70;
    camera.updateProjectionMatrix();
  }

  function titleCamera(dt) {
    S.title += dt * 0.045;
    const a = S.title + 2.2, r = 34;
    camera.position.set(Math.cos(a) * r, 8.5 + Math.sin(S.title * 0.7) * 1.5, Math.sin(a) * r);
    camera.lookAt(0, 4.5, 0);
    camera.fov = 52;
    camera.updateProjectionMatrix();
  }

  function deathCamera(dt) {
    S.deathT += dt;
    const k = Math.min(1, S.deathT / 1.2);
    const p = player.pos;
    camera.position.set(p.x, p.y + Math.max(0.3, player.eye * (1 - k * 0.8)), p.z);
    camera.rotation.z = k * 0.9;
    camera.rotation.x = player.pitch * (1 - k) + k * 0.25;
  }

  let raf = 0, last = performance.now(), fps = 0, fN = 0, fT = 0;
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    fN++; fT += dt;
    if (fT >= 0.5) { fps = Math.round(fN / fT); fN = 0; fT = 0; }
    // slow motion after the last robot of a wave, counted in real time
    let k = 1;
    if (S.slowT > 0 && S.mode === 'play') { S.slowT -= dt; k = 0.3; }
    const slow = k < 1;
    if (slow !== S.slowOn) { S.slowOn = slow; sfx.setSlow(slow); }
    tick(dt * k);
  }

  function tick(dt, draw = true) {
    const inp = input.read(dt, set.sens, set.invert);
    if (S.mode === 'play') {
      if (inp.pause) { pause(); }
      else step(dt, inp);
      placeCamera(dt);
      arsenal.pose(dt, { x: inp.lookX * 800, y: inp.lookY * 800 }, player.bob, player.bobAmp, player.sprinting, player.crouch, S.time);
      drawHud(dt);
    } else if (S.mode === 'dead') {
      robots.update(dt, player, player.eye);
      deathCamera(dt);
      drawHud(dt);
    } else if (S.mode === 'title') {
      titleCamera(dt);
      if (inp.padPause || (inp.jump && input.last === 'pad')) startRun();
    } else if (S.mode === 'pause') {
      if (inp.padPause) resume();
    } else if (S.mode === 'over') {
      if (inp.jump && input.last === 'pad') startRun(!!S.daily);
    }
    arsenal.root.visible = S.mode === 'play' || S.mode === 'pause';
    placeLamp();
    world.update(dt, camera.position);
    fx.update(dt, world);
    fx.setScale(camera, renderer.getDrawingBufferSize(_size).y);
    // listener
    _d.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _u.set(0, 1, 0).applyQuaternion(camera.quaternion);
    sfx.listen(camera.position, _d, _u);
    if (draw) render();
  }
  const _size = new THREE.Vector2();

  function render() {
    if (composer) composer.render();
    else {
      renderer.clear();
      renderer.render(scene, camera);
      if (arsenal.root.visible) { renderer.clearDepth(); renderer.render(vmScene, vmCam); }
    }
  }

  function resize() {
    const w = root.clientWidth || 640, h = root.clientHeight || 360;
    const pr = Math.min(window.devicePixelRatio || 1, Q.maxPr) * Q.pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    vmCam.aspect = w / h;
    vmCam.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
  }
  const ro = new ResizeObserver(() => { if (alive && Q) resize(); });
  ro.observe(root);

  build();
  setMode('title');
  raf = requestAnimationFrame(frame);

  // dev hooks for tests in the console
  const dev = {
    S, get player() { return player; }, get robots() { return robots; }, get arsenal() { return arsenal; }, get world() { return world; },
    startRun, tick, newRun, setMode, startWave, input, get supply() { return supply; }, takePerk, PERKS, waveCleared, lamp: () => lamp, hurtPlayer,
    setQuality(q) { set.quality = q; build(); },
  };
  window.__firnwache = dev;

  return {
    unmount() {
      theme.release();
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort();
      ro.disconnect();
      input.unlock();
      sfx.close();
      disposeScene();
      envRT?.dispose();
      pmrem.dispose();
      envMat.dispose();
      vmScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.map?.dispose?.(); o.material.dispose(); } });
      renderer.dispose();
      renderer.forceContextLoss();
      style.remove();
      root.innerHTML = '';
      root.classList.remove('fw', 'touch');
      if (window.__firnwache === dev) delete window.__firnwache;
    },
  };
}
