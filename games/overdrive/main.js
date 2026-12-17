// Overdrive X as a module of the site: mount() builds the game into a container, unmount()
// removes it again with everything it started (loop, sound, listeners, WebGL).
import * as THREE from 'three';
import { Renderer } from './gfx/renderer.js';
import { Garage } from './gfx/garage.js';
import { Race, fitOwn, MODES } from './game/race.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { Save, raceRewards } from './save.js';
import { UI, compactPaint, expandPaint } from './ui/menus.js';
import { HUD } from './ui/hud.js';
import { CSS } from './ui/style.js';
import { Online, decodeState } from './net.js';
import { RemoteTrack } from './game/netinterp.js';
import { GFX_PRESETS, qualityOf } from './settings.js';
import { carById, perf, CARS } from './data/cars.js';
import { trackById, ENVS } from './data/tracks.js';
import { starsFor } from './data/career.js';
import { Track } from './game/track.js';
import { lb, profile, cleanName, shownName } from '../../shared/net.js';
import { clamp, dayId, esc } from './util.js';
import { useTheme } from '../../shared/ui/theme.js';

const PCOL = ['#ff3b1f', '#3fb6ff', '#3fd18b', '#ffd23a'];
const RECONNECT_MS = 15000; // a player whose connection broke has this long to come back
const SILENT_MS = 2500; // no new car state for this long: the connection counts as interrupted
const LOAD_MS = 30000; // a player who has not started yet may take this long to load the track
const TIPS = [
  'Tippe Nitro im gelben Fenster ein zweites Mal: Perfekter Nitro.',
  'Volle Nitroleiste? Zweimal tippen löst die Schockwelle aus und schiebt Gegner weg.',
  'Bremse zweimal kurz: 360°-Dreher. Er füllt Nitro und rammt Gegner aus dem Weg.',
  'Gedrehte Rampen werfen dich in eine Barrel Roll. Landen bringt viel Nitro.',
  'Seitlich rammen oder gegen die Wand drücken: so gelingen Knockdowns.',
  'Fahr im Windschatten hinter einem Gegner, dann lädt sich Nitro von selbst.',
  'Driften lädt Nitro. Bremse antippen und einlenken, solange du lenkst, driftest du weiter.',
  'Tanks füllen sich von selbst. Wechsle zwischendurch das Auto.',
  'Joker passen auf jedes Auto ihrer Klasse.',
];

export function mount(root, ctx = {}) {
  const ac = new AbortController();
  const signal = ac.signal;
  let alive = true;
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  root.classList.add('ox');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ff3b1f', accentInk: '#ffffff' });
  root.innerHTML = '<div class="ox-hudl"></div><div class="ox-touch"><button class="l">◀</button><button class="r">▶</button><button class="d">Drift</button><button class="n">Nitro</button><button class="p">II</button></div><div class="ox-boot"><div><div class="ox-logo">OVER<b>DRIVE</b> <i>X</i></div><div class="ox-load"><i></i></div><p>Lädt Motoren, Strecken und Lack …</p></div></div>';
  const hudLayer = root.querySelector('.ox-hudl'), touchEl = root.querySelector('.ox-touch'), bootEl = root.querySelector('.ox-boot');
  const loadBar = bootEl.querySelector('.ox-load i');

  const save = new Save().load();
  const set = save.d.settings;
  const input = new Input(signal, () => (ctx.isActive ? ctx.isActive() : true));
  const audio = new AudioEngine();
  const net = new Online();
  audio.setVolumes(set);
  let renderer = null, garage = null, ui = null;
  let state = 'boot', race = null, meta = null, huds = [], voices = [], loops = null, paused = false, pauseEl = null;
  let raf = 0, last = performance.now(), acc = 0;

  const app = {
    save, set, input, audio, net, gpu: '',
    playerName: () => cleanName(profile.name) || 'Fahrer',
    setName(v) { return profile.setName(v); },
    onStart() { audio.unlock(); audio.music('menu'); dailyLogin(); },
    setGarageMode, refreshGarageCar, startRace, startOnline, retry, leaveResults, changeSetting,
  };

  // ---------- size ----------
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);
  function resize() {
    const w = root.clientWidth || 1, h = root.clientHeight || 1;
    root.style.setProperty('--u', (Math.min(w / 1600, h / 900) * 10).toFixed(3) + 'px');
    renderer?.resize(w, h);
    huds.forEach((hd, i) => hd.place(renderer.views[i].rect, huds.length));
  }

  // ---------- boot ----------
  async function boot() {
    try {
      renderer = new Renderer(root);
      root.insertBefore(renderer.r.domElement, root.firstChild);
      try { const gl = renderer.r.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); app.gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL).replace(/^ANGLE \(|\)$/g, '').replace(/ Direct3D.*$/, '') : ''; } catch { /* hidden */ }
      if (!save.d.seenTutorial) { autoPreset(); }
      renderer.setQuality(qualityOf(set));
      resize();
      loadBar.style.width = '35%';
      await frame0();
      garage = new Garage(renderer, qualityOf(set));
      renderer.setViews([garage.camera]);
      setGarageMode('hub', save.d.current);
      loadBar.style.width = '80%';
      await frame0();
      ui = new UI(app, root);
      ui.go('title', {}, false);
      bootEl.remove();
      state = 'menu';
      lb.init();
      root.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);
      raf = requestAnimationFrame(loop);
      if (ctx.intent === 'daily') { audio.unlock(); ui.home(); ui.go('daily'); }
    } catch (err) {
      console.error(err);
      bootEl.querySelector('p').textContent = 'WebGL konnte nicht gestartet werden. Probier einen aktuellen Browser oder aktiviere die Hardwarebeschleunigung.';
    }
  }
  const frame0 = () => new Promise((r) => setTimeout(r, 30));
  function autoPreset() {
    // pick a starting preset from the graphics card name
    const g = (app.gpu || '').toLowerCase();
    let p = 'high';
    if (/rtx\s*(40|50|30[89])|rx\s*(7[89]|9[0-9])|radeon pro w7/.test(g)) p = 'ultra';
    else if (/intel|uhd|iris|mali|adreno|apple m1|swiftshader|llvmpipe/.test(g)) p = 'medium';
    Object.assign(set, GFX_PRESETS[p]); set.gfxPreset = p;
    save.d.seenTutorial = true; save.save();
  }

  // ---------- garage ----------
  function setGarageMode(mode, carId) {
    if (!garage || state === 'race' || state === 'loading') return;
    if (mode == null) return;
    garage.setMode(mode);
    const id = carId || save.d.current;
    const car = carById(id);
    if (car) garage.setCar(car, save.owned(id) ? save.paintOf(id) : { ...save.paintOf(id) });
  }
  function refreshGarageCar(id, rebuild) {
    if (!garage) return;
    if (rebuild) { garage.carId = null; }
    garage.setCar(carById(id), save.paintOf(id));
  }

  // ---------- settings ----------
  function changeSetting(k, v) {
    set[k] = v;
    if (k === 'gfxPreset' && GFX_PRESETS[v]) Object.assign(set, GFX_PRESETS[v]);
    else if (k in GFX_PRESETS.high) set.gfxPreset = 'custom';
    save.save();
    audio.setVolumes(set);
    const q = qualityOf(set);
    if (['scale', 'aa', 'shadows', 'shadowSoft', 'tex', 'aniso', 'gfxPreset', 'reflect'].includes(k)) renderer.setQuality(q);
    else renderer.q = q;
    if (race) { race.ctx.quality = q; race.ctx.settings = set; }
    if (garage) garage.q = q;
  }

  // ---------- daily login ----------
  function dailyLogin() {
    const r = save.loginReward();
    if (!r) return;
    const rw = r.rw;
    let text = '';
    if (rw.credits) { save.d.credits += rw.credits; text = `+${rw.credits.toLocaleString('de-CH')} Credits`; }
    if (rw.tokens) { save.d.tokens += rw.tokens; text = `+${rw.tokens} Tokens`; }
    if (rw.wild) { save.add({ wild: rw.wild }); text = `+${rw.wild} Joker`; }
    save.save();
    setTimeout(async () => {
      if (rw.pack) { const v = await ui.modal(`Login-Bonus · Tag ${r.day}`, 'Heute gibt es ein Paket.', [{ label: 'Öffnen', pri: true, v: 1 }]); if (v) { const cards = save.openPack(rw.pack); ui.render(); import('./ui/menus.js').then(() => {}); ui.toast(`${cards.length} Karten erhalten`); } }
      else ui.modal(`Login-Bonus · Tag ${r.day}`, `Willkommen zurück! ${esc(text)}.`, [{ label: 'Danke', pri: true, v: 1 }]);
    }, 400);
  }

  // ---------- races ----------
  function humanFor(carId, extra = {}) {
    const car = carById(carId);
    let own = save.owned(carId) ? save.own(carId) : { stars: car.stars, up: { top: 6, acc: 6, han: 6, nit: 6 } };
    if (meta?.rankLimit && perf(car, own).rank > meta.rankLimit) own = fitOwn(car, meta.rankLimit);
    return { name: app.playerName(), carId, paint: save.owned(carId) ? save.paintOf(carId) : undefined, own, device: 'kb', ...extra };
  }
  function cfgFor(m, carId) {
    if (m.cfg) {
      const humans = m.cfg.humans || [humanFor(carId)];
      return { ...m.cfg, humans };
    }
    const ev = m.event || {};
    const car = carById(carId);
    return {
      trackId: ev.trackId, mode: ev.mode || 'classic', laps: ev.laps, difficulty: ev.difficulty || 'normal', bots: ev.bots ?? 7,
      traffic: !!ev.traffic, botClass: m.cls || car.cls, botRank: m.rankLimit ? Math.min(m.rankLimit, perf(car, save.own(carId)).rank) : null,
      rival: ev.rival, humans: [humanFor(carId)], event: ev,
    };
  }
  function startRace(m, carId) {
    meta = { ...m, carId: carId || m.cfg?.humans?.[0]?.carId, rankLimit: m.rankLimit };
    const cfg = cfgFor(meta, meta.carId);
    meta.cfgUsed = cfg;
    launch(cfg);
  }
  function launch(cfg) {
    state = 'loading';
    ui.el.innerHTML = '';
    const tr = trackById(cfg.trackId), env = ENVS[tr.env];
    const ov = document.createElement('div'); ov.className = 'ox-boot';
    ov.innerHTML = `<div style="text-align:center"><div class="ox-dim" style="font:700 calc(var(--u)*1.5)/1 Archivo;letter-spacing:.2em;text-transform:uppercase">${esc(env.name)} · ${esc(env.sub)}</div><div class="ox-logo" style="font-size:calc(var(--u)*8);margin-top:calc(var(--u)*1)">${esc(tr.name)}</div><div class="ox-dim" style="font:italic 800 calc(var(--u)*2)/1 Saira;text-transform:uppercase;margin-top:calc(var(--u)*1)">${esc(MODES[cfg.mode]?.name || '')}</div><div class="ox-load"><i style="width:30%"></i></div><p>${esc(TIPS[Math.floor(Math.random() * TIPS.length)])}</p></div>`;
    root.appendChild(ov);
    audio.stopMusic();
    setTimeout(() => {
      if (!alive) return;
      try {
        disposeRace();
        const q = qualityOf(set);
        race = new Race(cfg, { renderer, settings: set, quality: q, audio, onEvent: onRaceEvent });
        race.build();
        // views and huds for local players
        const hum = race.humans();
        renderer.setViews(hum.map((e) => e.camera), set.splitLayout);
        huds = hum.map((e, i) => new HUD(hudLayer, race, e, renderer.views[i], set, hum.length > 1 ? { label: `Spieler ${i + 1}`, color: PCOL[i] } : {}));
        resize();
        // sound
        voices = hum.map((e, i) => audio.engine(e.carDef.engine || 'v8', { onShift: (up) => { if (!up && Math.random() < 0.5) race?.fx.flash(e.car.x, e.car.y + 0.5, e.car.z, 0xff7a20, 1.2, 0.08); } }));
        loops = { tyre: audio.loop('tyre'), wind: audio.loop('wind'), scrape: audio.loop('scrape'), siren: audio.loop('siren') };
        audio.music(env.music);
        touchEl.classList.toggle('on', hum.some((e) => e.device === 'touch') || root.classList.contains('touch'));
        state = 'race'; paused = false;
        ctx.onStart?.();
      } catch (err) {
        console.error(err);
        ui.toast('Strecke konnte nicht geladen werden');
        backToMenu();
      }
      ov.remove();
    }, 60);
  }
  function disposeRace() {
    for (const h of huds) h.dispose(); huds = [];
    for (const v of voices) v?.stop(); voices = [];
    if (loops) for (const l of Object.values(loops)) l?.stop(); loops = null;
    race?.dispose(); race = null;
    touchEl.classList.remove('on');
  }
  function retry() { if (!meta) return; if (meta.useFuel && meta.carId && !save.useFuel(meta.carId)) { ui.toast('Tank leer'); return; } if (meta.daily) { if (!save.runsLeft(meta.daily)) { ui.toast('Keine Läufe mehr übrig'); return; } save.useRun(meta.daily); } launch(meta.cfgUsed); }
  function leaveResults() {
    disposeRace();
    backToMenu();
    if (meta?.kind === 'career') ui.go('career', {}, false); else if (meta?.kind === 'daily') ui.go('daily', {}, false); else if (meta?.kind === 'online') ui.go('online', {}, false); else if (meta?.kind === 'split') ui.go('split', {}, false);
  }
  function backToMenu() {
    disposeRace();
    state = 'menu';
    renderer.setViews([garage.camera]);
    resize();
    audio.music('menu');
    ui.stack = [{ name: 'hub', p: {} }];
    ui.cur = 'hub'; ui.render(true);
  }

  // ---------- online ----------
  function startOnline(cfg) {
    const peers = net.peers();
    const me = net.myPeer();
    const humans = peers.sort((a, b) => (a.peer < b.peer ? -1 : 1)).map((p) => ({ name: shownName(p.name, 'Fahrer'), carId: carById(p.car) ? p.car : 'kz-raijin', paint: expandPaint(p.paint), own: p.me ? save.own(p.car) || undefined : { stars: carById(p.car)?.stars || 3, up: { top: 8, acc: 8, han: 8, nit: 8 } }, remote: !p.me, peer: p.peer, device: 'kb' }));
    meta = { kind: 'online', carId: humans.find((h) => !h.remote)?.carId, cfgUsed: null, seq: cfg.seq || 1, startAt: performance.now(), done: false };
    const c = { trackId: cfg.trackId, mode: cfg.mode, laps: cfg.laps, bots: net.host ? cfg.bots : 0, difficulty: 'normal', humans, online: true, seed: cfg.seed, remoteBots: net.host ? 0 : cfg.bots };
    meta.cfgUsed = c;
    launch(c);
    net.set({ phase: 'race', st: null, hits: [] });
  }
  function syncOnline(dt) {
    if (!race || meta?.kind !== 'online' || meta.done) return;
    const now = performance.now();
    // the room was closed (the host left): handled like the host leaving
    if (!net.lobby) { const h = race.entrants.find((e) => e.remote && e.isHost && !e.left); if (h) peerLeft(h, 'left'); else abortOnline('room'); return; }
    const meE = race.humans()[0]; if (!meE) return;
    net.sendCar(meE.car, meE);
    if (net.host) net.sendBots(race.entrants.filter((e) => e.bot));
    const peers = net.others();
    for (const e of race.entrants) {
      if (!e.remote || e.mirror != null || e.left) continue;
      const p = peers.find((x) => x.peer === e.peer);
      if (p) {
        e.isHost = !!p.host;
        if (p.bye === meta.seq) { peerLeft(e, 'left'); continue; }
        // only a new update adds a state; the car is shown from the buffer in between (game/netinterp.js)
        if (p.st !== e.netSrc) {
          e.netSrc = p.st;
          const st = decodeState(p.st);
          if (st) {
            (e.track ||= new RemoteTrack()).push(st, p.ts, now);
            e.netState = st; e.progress = st.progress; e.lap = st.lap; e.heardAt = now;
            if (st.finished && !e.finished) { e.finished = true; e.finishT = st.finishT; }
          }
        }
        e.mesh.visible = true;
      } else e.mesh.visible = false;
      watchPeer(e, p, now);
    }
    if (meta.done) return;
    // guests mirror the host's bots as remote cars
    if (!net.host) {
      const hp = net.hostPeer();
      const bots = hp?.bots || [];
      let k = 0;
      for (const b of bots) {
        let e = race.entrants.find((x) => x.mirror === k);
        if (!e) { const car = CARS[(k * 17 + 5) % CARS.length]; e = race.addEntrant({ name: 'Bot ' + (k + 1), carId: car.id, isHuman: false, remote: true }); e.remote = true; e.car.remote = true; e.mirror = k; e.car.place(race.track.startS, 0, 0); }
        if (b !== e.netSrc) { e.netSrc = b; const st = decodeState(b.concat([0])); (e.track ||= new RemoteTrack()).push(st, hp.ts, now); e.netState = st; e.progress = st.progress; e.lap = st.lap; e.finished = st.finished; }
        k++;
      }
    }
    // hits addressed to me
    const myPeer = net.myPeer();
    for (const h of net.takeHits(myPeer)) meE.car.crash('knockdown', null, h.dir);
    if (net.host) race.entrants.filter((e) => e.bot).forEach((e, i) => { for (const h of net.takeHits('bot' + i)) e.car.crash('knockdown', null, h.dir); });
    ownConnection(now);
  }

  // a player who is gone or silent: a countdown, then out of the race. A player who has not sent a
  // car yet may still be loading the track (slow device): it gets LOAD_MS before it counts as silent.
  function watchPeer(e, p, now) {
    const silent = !p || (e.heardAt ? now - e.heardAt > SILENT_MS : now - meta.startAt > LOAD_MS);
    if (!silent) {
      if (e.lostAt) { e.lostAt = 0; huds[0]?.note(`${e.name} ist wieder da`, '#3fd18b'); netStatus(); }
      return;
    }
    // left on purpose: "bye" in the last presence
    if (!p && net.departed().some((x) => x.peer === e.peer && x.bye === meta.seq)) { peerLeft(e, 'left'); return; }
    if (!e.lostAt) e.lostAt = now;
    if (now - e.lostAt > RECONNECT_MS) peerLeft(e, p ? 'lost' : 'left');
    else netStatus();
  }

  // a player left the race (on purpose or for good): out of the race; the last one left wins
  function peerLeft(e, why) {
    if (e.left || meta.done) return;
    e.left = true; e.out = true; e.lostAt = 0;
    e.mesh.visible = false;
    huds[0]?.note(why === 'lost' ? `${e.name}: Verbindung verloren` : `${e.name} hat das Rennen verlassen`, '#ff6a5a');
    netStatus();
    const others = race.entrants.filter((x) => x.remote && x.isHuman && x.mirror == null && !x.left);
    // without the host the room and its bots are gone: with more players the race ends without result
    if (e.isHost && others.length) { abortOnline('host'); return; }
    if (!others.length) forfeitWin(why);
  }

  // the other player(s) left: the one who stays wins, the race ends at once
  function forfeitWin(why) {
    if (meta.done) return;
    meta.forfeit = { why };
    netStatus('');
    if (race.phase !== 'done') race.makeResults();
  }

  // the race can not go on (host gone with more players, own connection lost): no result
  function abortOnline(why) {
    if (meta.done) return;
    meta.done = true;
    netStatus('');
    ui.toast(why === 'self' ? 'Deine Verbindung kam nicht zurück. Das Rennen wird nicht gewertet.'
      : why === 'host' ? 'Der Gastgeber hat das Rennen verlassen. Das Rennen ist beendet und wird nicht gewertet.'
        : 'Der Online-Raum wurde geschlossen. Das Rennen ist beendet und wird nicht gewertet.');
    net.leave().then(() => net.emit());
    disposeRace(); backToMenu(); ui.go('online', {}, false);
  }

  function ownConnection(now) {
    if (net.connected()) { if (meta.selfLostAt) { meta.selfLostAt = 0; netStatus(); } return; }
    if (!meta.selfLostAt) meta.selfLostAt = now;
    if (now - meta.selfLostAt > RECONNECT_MS) abortOnline('self'); else netStatus();
  }

  // the connection line in the HUD: own connection first, then the players who are gone
  function netStatus(text) {
    if (!huds[0]) return;
    if (text === undefined) {
      const now = performance.now(), left = (t) => Math.max(0, Math.ceil((RECONNECT_MS - (now - t)) / 1000));
      if (meta?.selfLostAt) text = `Deine Verbindung ist unterbrochen. Neuer Versuch … ${left(meta.selfLostAt)} s`;
      else {
        const gone = race?.entrants.filter((x) => x.remote && x.isHuman && x.lostAt && !x.left) || [];
        text = gone.length ? gone.map((x) => `${x.name}: Verbindung unterbrochen, warte ${left(x.lostAt)} s`).join(' · ') : '';
      }
    }
    huds[0].status?.(text);
  }

  // leaving a running online race on purpose: the others learn it at once
  async function leaveOnline() {
    if (meta?.kind !== 'online' || meta.done) return;
    meta.done = true;
    const seq = meta.seq;
    disposeRace(); backToMenu(); ui.go('online', {}, false);
    await net.bye(seq);
    net.emit();
  }

  // ---------- race events: sound, rumble, hud ----------
  function onRaceEvent(ev, r) {
    const hi = (e) => (e?.isHuman && !e.remote ? r.humans().indexOf(e) : -1);
    const rumble = (e, s, w, ms) => { if (set.vibration && e) input.rumble(e.device, s, w, ms); };
    switch (ev.type) {
      case 'countdown': huds.forEach((h) => h.center(String(ev.n))); audio.play('count'); break;
      case 'go': huds.forEach((h) => h.center('LOS!', '#ffd23a')); audio.play('go'); for (const e of r.humans()) rumble(e, 0.3, 0.3, 200); break;
      case 'note': { const i = hi(ev.e); if (i < 0) break; huds[i]?.note(ev.text, ev.color, ev.extra ? String(ev.extra) : ''); const k = ev.key; if (k === 'perfectNitro') audio.play('perfect'); else if (k === 'near') audio.play('near', { vol: 0.6 }); else if (k === 'barrelRoll' || k === 'flatSpin') audio.play('star'); else if (k === 'spikes') audio.play('spikes'); else if (k === 'eliminated') audio.play('explode'); else if (k === 'infected') audio.play('infect'); break; }
      case 'knockdown': { const a = hi(ev.a), v = hi(ev.v); if (a >= 0) { audio.play('knock'); rumble(ev.a, 1, 0.8, 380); ev.a.chase?.impulse(0.8); renderer.views[a] && renderer.setFx(renderer.views[a], { flash: 0.12, flashCol: renderer.views[a].fx.flashCol.set(0xffffff) }); } if (v >= 0) { audio.play('crash'); rumble(ev.v, 1, 1, 500); } break; }
      case 'car': {
        const i = hi(ev.e); const c = ev.ev;
        if (i >= 0) {
          if (c.type === 'nitro') audio.play('nitro', { vol: 0.8 });
          else if (c.type === 'shockwave') { audio.play('shockwave'); rumble(ev.e, 1, 1, 600); ev.e.chase?.impulse(0.9); renderer.setFx(renderer.views[i], { flash: 0.14, flashCol: renderer.views[i].fx.flashCol.set(0xc77dff) }); }
          else if (c.type === 'burst') audio.play('nitro');
          else if (c.type === 'wallHit') { audio.play('hit', { vol: clamp(c.force / 25, 0.2, 1) }); rumble(ev.e, 0.5, 0.3, 150); ev.e.chase?.impulse(0.25); }
          else if (c.type === 'land') { audio.play('land', { vol: clamp(c.impact / 18, 0.3, 1) }); rumble(ev.e, clamp(c.impact / 20, 0.2, 1), 0.3, 160); ev.e.chase?.impulse(clamp(c.impact / 25, 0.1, 0.7)); }
          else if (c.type === 'wrecked') { audio.play('crash'); }
          else if (c.type === 'launch') audio.play('whoosh', { vol: 0.5 });
        }
        break;
      }
      case 'contact': { const h = ev.h; const i = Math.max(hi(r.byCar(h.a)), hi(r.byCar(h.b))); if (i >= 0 && h.force > 4) { audio.play('hit', { vol: clamp(h.force / 20, 0.15, 0.9) }); rumble(r.humans()[i], clamp(h.force / 20, 0.2, 0.8), 0.4, 120); } break; }
      case 'break': if (hi(ev.e) >= 0) audio.play('break', { vol: 0.7 }); break;
      case 'eliminated': if (hi(ev.e) < 0) audio.play('explode', { vol: 0.6 }); break;
      case 'finish': { const i = hi(ev.e); if (i >= 0) { const e = ev.e; huds[i]?.banner(r.mode === 'escape' ? (e.busted ? 'Erwischt' : 'Entkommen!') : r.mode === 'pursuit' ? 'Ende der Jagd' : ['knockdown', 'drift', 'timeattack'].includes(r.mode) ? 'Ziel' : `${e.place}. Platz`, e.place === 1 ? '#ffd23a' : '#fff'); } break; }
      case 'remoteHit': { const v = ev.victim; if (!v || meta?.kind !== 'online') break; if (v.peer) net.sendHit(v.peer, ev.h.dir); else if (v.mirror != null) net.sendHit('bot' + v.mirror, ev.h.dir); break; }
      case 'results': finishRace(ev.results); break;
    }
  }

  // ---------- results and rewards ----------
  function finishRace(res) {
    const p = res.players[0];
    const rw = { credits: 0, xp: 0, tokens: 0, bp: [], parts: 0, levelUps: [], unlocked: [] };
    const st = p.st;
    let stars = null, newStars = 0, title = null, canAgain = true;
    const ev = meta.event;
    const car = carById(meta.carId);
    const base = raceRewards(res, p, ev, car?.cls);
    const track = trackById(res.track.id);
    if (meta.kind === 'career') {
      stars = starsFor(ev, { ...p, total: res.total }, new Track(track).len);
      const before = save.setCareer(ev.id, stars, { best: p.time });
      newStars = Math.max(0, stars - before);
      rw.credits = Math.round((ev.reward.credits * (stars > 0 ? 1 : 0.35) + base.bonus) / 10) * 10;
      rw.xp = base.xp + newStars * 40;
      if (before === 0 && stars > 0) { rw.bp.push(ev.reward.bp); }
      if (before < 3 && stars === 3) rw.tokens = ev.reward.tokens;
      if (before < 2 && stars >= 2 && ev.reward.parts) rw.parts = ev.reward.parts;
      canAgain = save.fuel(meta.carId).n > 0;
    } else if (meta.kind === 'daily') {
      const d = meta.dailyEv;
      save.task('daily', 1);
      if (d.kind === 'hunt') { const n = d.reward.byPlace[p.place - 1] || 0; if (n) rw.bp.push({ car: d.reward.bpCar, n }); rw.credits = Math.round(base.credits * 0.6); }
      else if (d.kind === 'cup') { if (p.place === 1) { const cards = save.openPack('class', d.reward.classPack); for (const c of cards) if (c.type === 'bp') rw.bp.push({ car: c.car, n: 0, shown: c.n }); rw.cupCards = cards; } rw.credits = d.reward.credits * (p.place <= 3 ? 1 : 0.5); }
      else if (d.kind === 'credits') { const k = [1, 0.75, 0.6, 0.5, 0.42, 0.36, 0.3, 0.26][Math.min(7, p.place - 1)]; rw.credits = Math.round(meta.tier.credits * k / 100) * 100; }
      else if (d.kind === 'special') {
        stars = starsFor({ ...d, cls: d.cls, laps: track.laps || 1 }, { ...p, total: res.total }, new Track(track).len);
        rw.tokens = stars ? d.reward.tokensByStars[stars - 1] : 0; rw.credits = base.credits;
        const score = ['drift'].includes(d.mode) ? p.driftScore : d.mode === 'knockdown' ? st.kd * 1000 : d.mode === 'pursuit' ? p.takedowns * 1000 : d.mode === 'timeattack' && p.time ? Math.max(1, Math.round(1e6 - p.time * 1000)) : (res.total - p.place + 1) * 1000 + st.kd * 50;
        lb.submitOxDaily?.(dayId(), { score, stars, mode: d.mode }, app.playerName());
        const best = save.d.best[d.id] || 0; if (score > best) save.d.best[d.id] = score;
      }
      rw.xp = base.xp;
      canAgain = save.runsLeft(d) > 0 && save.fuel(meta.carId).n > 0;
    } else if (meta.kind === 'quick') { rw.credits = Math.round(base.credits * 0.5 / 10) * 10; rw.xp = Math.round(base.xp * 0.7); }
    else if (meta.kind === 'online') {
      meta.done = true;
      if (meta.forfeit) {
        // the other player left: rewards like a win, as far as the race got (no cheap wins by leaving at once)
        const me = race?.humans()[0];
        const full = Math.max(1, (race?.track?.len || 1) * Math.max(1, res.laps || 1));
        const f = clamp((me?.progress || 0) / full, 0.25, 1);
        const win = raceRewards(res, { ...p, place: 1 }, ev, car?.cls);
        rw.credits = Math.round(win.credits * 0.7 * f / 10) * 10; rw.xp = Math.round(win.xp * f);
        title = 'Du hast gewonnen!';
        rw.forfeit = meta.forfeit.why === 'lost' ? 'Dein Gegner hat die Verbindung verloren und ist nicht zurückgekommen.' : 'Dein Gegner hat das Rennen verlassen.';
      } else { rw.credits = Math.round(base.credits * 0.7 / 10) * 10; rw.xp = base.xp; }
      save.stat('online', 1); canAgain = false;
      if (net.lobby) net.set({ phase: 'lobby', ready: !net.host ? false : true });
    }
    else if (meta.kind === 'split') { rw.xp = Math.round(base.xp * 0.4); }
    // time trial record
    if (res.mode === 'timeattack' && p.time && p.time < 1e5) {
      const ms = Math.round(p.time * 1000), prev = save.d.records[track.id];
      if (!prev || ms < prev) { save.d.records[track.id] = ms; rw.record = true; lb.submitOxTime?.(track.id, ms, car?.id, app.playerName()); }
    }
    // stats and daily tasks (only the first local player counts)
    const km = (res.mode === 'knockdown' || res.mode === 'drift' ? 0 : res.laps * new Track(track).len) / 1000;
    const S = save.d.stats;
    S.races++; if (p.place === 1 && res.total > 1) S.wins++; S.km += km; S.kd += st.kd; S.rolls += st.rolls; S.spins += st.spins + st.flats; S.wrecked += st.wrecked; S.takedowns += st.takedowns; S.drift += st.drift; S.objects += st.objects; S.near += st.near; S.perfect += st.perfect; S.shock += st.shock; S.top = Math.max(S.top, st.top);
    if (res.mode === 'escape') { if (p.busted) S.busted++; else S.escaped++; }
    if (meta.kind !== 'split') {
      save.task('races', 1); if (p.place === 1 && res.total > 1) save.task('wins', 1); save.task('kd', st.kd); save.task('rolls', st.rolls); save.task('perfect', st.perfect); save.task('near', st.near); save.task('drift', Math.round(st.drift)); save.task('km', Math.round(km)); save.task('shock', st.shock); save.task('objects', st.objects);
      if (res.mode === 'escape' || res.mode === 'pursuit') save.task('police', 1);
    }
    // pay out
    const out = save.add({ credits: rw.credits, tokens: rw.tokens, xp: rw.xp, parts: rw.parts && car ? { [car.cls]: rw.parts } : null });
    for (const b of rw.bp) if (b.n) { const u = save.addBp(b.car, b.n); if (u.unlocked) rw.unlocked.push(b.car); }
    rw.bp = rw.bp.filter((b) => b.n);
    rw.levelUps = out.levelUps;
    for (const l of out.levelUps) if (l.pack) save.openPack(l.pack);
    save.save(true);
    if (rw.levelUps.length) audio.play('level');
    // leaderboard: career stars, cars, level
    const sm = save.summary();
    lb.submitOx?.({ stars: sm.stars, cars: sm.cars, level: sm.level }, app.playerName());
    // results screen over the frozen race
    if (meta.forfeit) { /* title set above */ } else if (meta.kind === 'escape' || res.mode === 'escape') title = p.busted ? 'Erwischt!' : 'Entkommen!';
    if (!meta.forfeit) {
      if (res.mode === 'pursuit') title = `${p.takedowns} von ${p.suspects} gestellt`;
      if (res.mode === 'knockdown') title = `${st.kd} Knockdowns`;
      if (res.mode === 'drift') title = `${p.driftScore.toLocaleString('de-CH')} Punkte`;
      if (res.mode === 'timeattack') title = p.time && p.time < 1e5 ? 'Zeit: ' + new Intl.NumberFormat('de-CH', { minimumFractionDigits: 3 }).format(p.time) + ' s' : 'Zeitangriff';
    }
    state = 'results';
    for (const h of huds) h.el.style.display = 'none';
    ui.stack = [];
    ui.cur = 'results'; ui.p = { res, rewards: rw, stars, newStars, title, canAgain }; ui.render(true);
  }

  // ---------- pause ----------
  // online races do not stop: a small menu over the running race, to drive on or to leave
  function onlineMenu(on) {
    if (!on) { pauseEl?.remove(); pauseEl = null; ui.modalEl = null; paused = false; return; }
    if (pauseEl) return;
    pauseEl = document.createElement('div'); pauseEl.className = 'ox-ov';
    pauseEl.innerHTML = `<div class="ox-panel ox-modal" role="dialog" aria-label="Online-Rennen" style="min-width:calc(var(--u)*40)"><h2>Online-Rennen</h2><p class="ox-dim" style="margin:0;font-size:calc(var(--u)*1.3)">Das Rennen läuft weiter.</p><button class="ox-btn pri" data-p="go">Weiterfahren</button><button class="ox-btn" data-p="leave">Rennen verlassen</button><p class="ox-dim" style="font-size:calc(var(--u)*1.2);margin:0">Wer verlässt, bekommt keine Belohnung. Bleibt danach nur ein Fahrer übrig, gewinnt er.</p></div>`;
    root.appendChild(pauseEl);
    pauseEl.querySelector('button').focus();
    pauseEl.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; if (b.dataset.p === 'go') onlineMenu(false); else { onlineMenu(false); leaveOnline(); } });
    ui.modalEl = pauseEl; pauseEl.cancel = () => onlineMenu(false);
    paused = true;
  }
  function pause(on) {
    if (race && state === 'race' && meta?.kind === 'online') { onlineMenu(on); return; }
    if (!race || state !== 'race') return;
    paused = on;
    if (on) {
      pauseEl = document.createElement('div'); pauseEl.className = 'ox-ov';
      pauseEl.innerHTML = `<div class="ox-panel ox-modal" style="min-width:calc(var(--u)*40)"><h2>Pause</h2><button class="ox-btn pri" data-p="go">Weiter</button><button class="ox-btn" data-p="restart" ${meta.kind === 'daily' || meta.kind === 'career' ? 'disabled' : ''}>Neu starten</button><button class="ox-btn" data-p="cam">Kamera wechseln</button><button class="ox-btn" data-p="quit">Aufgeben</button><p class="ox-dim" style="font-size:calc(var(--u)*1.2)">Aufgeben beendet das Rennen ohne Belohnung.</p></div>`;
      root.appendChild(pauseEl);
      pauseEl.querySelector('button').focus();
      pauseEl.addEventListener('click', (e) => { const b = e.target.closest('[data-p]'); if (!b) return; const a = b.dataset.p; if (a === 'go') pause(false); else if (a === 'restart') { pause(false); launch(meta.cfgUsed); } else if (a === 'cam') { race.humans().forEach((h) => h.chase.cycle()); } else if (a === 'quit') { pause(false); disposeRace(); backToMenu(); } });
      ui.modalEl = pauseEl; pauseEl.cancel = () => pause(false);
      audio.ctx?.suspend?.();
    } else {
      pauseEl?.remove(); pauseEl = null; ui.modalEl = null; audio.unlock();
    }
  }

  // ---------- touch ----------
  const tb = (sel, key) => { const b = touchEl.querySelector(sel); const on = (v) => (e) => { e.preventDefault(); input.touch[key] = v; b.classList.toggle('on', !!v); if (v) { input.last = 'touch'; audio.unlock(); } }; b.addEventListener('pointerdown', on(1), { signal }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, on(0), { signal }); };
  tb('.l', 'left'); tb('.r', 'right'); tb('.d', 'drift'); tb('.n', 'nitro');
  touchEl.querySelector('.p').addEventListener('pointerdown', (e) => { e.preventDefault(); input.touch.pause = 1; }, { signal });
  root.addEventListener('touchstart', () => { root.classList.add('touch'); }, { signal, passive: true });
  // garage orbit with mouse and touch
  let drag = null;
  root.addEventListener('pointerdown', (e) => { audio.unlock(); if (state !== 'menu' || e.target.closest('button,input,.ox-panel,.ox-tile,.ox-card,.ox-li,.ox-top,.ox-tabs,.ox-foot')) return; drag = { x: e.clientX, y: e.clientY }; }, { signal });
  window.addEventListener('pointermove', (e) => { if (!drag || !garage) return; garage.drag(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; }, { signal });
  window.addEventListener('pointerup', () => { drag = null; }, { signal });
  root.addEventListener('wheel', (e) => { if (state === 'menu' && garage && !e.target.closest('.ox-scroll')) { garage.zoom(e.deltaY); } }, { signal, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'race' && !paused) pause(true); }, { signal });
  input.onDevice = () => { if (state === 'menu' && ui) ui.render(); };
  window.addEventListener('gamepadconnected', () => { ui?.toast('Controller verbunden'); }, { signal });

  // ---------- main loop ----------
  function loop(now) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (app.manual) { last = now; return; }
    const cap = set.fps || 0;
    let dt = (now - last) / 1000;
    if (cap && dt < 1 / cap - 0.002) return;
    last = now;
    dt = clamp(dt, 0, 0.1);
    if (dt <= 0) return;
    tick(dt);
  }
  function tick(dt) {
    input.poll();
    try {
      if (state === 'menu' || state === 'results') {
        const m = input.menu(dt);
        if (m.ok || m.padUsed) audio.unlock();
        if (state === 'results' && race) { race.renderFrame(dt, renderer); }
        else { garage.update(dt); garage.accent = '#ff3b1f'; if (m.padUsed) { /* right stick orbit */ } for (const s of input.pads.values()) { if (Math.abs(s.a[2]) > 0.2 || Math.abs(s.a[3]) > 0.2) garage.drag(s.a[2] * 14, s.a[3] * 8); } garage.render(dt); }
        ui.nav(m); ui.tick(dt);
      } else if (state === 'race' && race) {
        const hum = race.humans();
        const inputs = hum.map((e) => {
          const r = input.drive(hum.length === 1 && e.device === 'kb' ? 'kb' : e.device, { autoAccel: set.autoAccel });
          if (hum.length === 1 && !e.device?.startsWith('pad:')) {
            // single player: any controller also drives
            for (const k of input.pads.keys()) { const pr = input.drive('pad:' + k, { autoAccel: set.autoAccel }); if (Math.abs(pr.steer) > Math.abs(r.steer)) r.steer = pr.steer; r.brake ||= pr.brake; r.nitroTap ||= pr.nitroTap; r.camTap ||= pr.camTap; r.back ||= pr.back; r.respawnTap ||= pr.respawnTap; r.pauseTap ||= pr.pauseTap; if (!set.autoAccel) r.throttle = Math.max(r.throttle, pr.throttle); r.gasHeld ||= pr.gasHeld; }
            const t = input.drive('touch', { autoAccel: set.autoAccel }); if (t.steer) r.steer = t.steer; r.brake ||= t.brake; r.nitroTap ||= t.nitroTap; r.pauseTap ||= t.pauseTap;
          }
          return r;
        });
        if (paused && meta?.kind === 'online') {
          // online: the menu is open, the race goes on (own car without input)
          const m = input.menu(dt); ui.nav(m);
          if (inputs.some((x) => x.pauseTap)) pause(false);
          const idle = inputs.map(() => ({ steer: 0, throttle: 0, brake: false, drift: false, nitroTap: false, camTap: false, back: false, respawnTap: false, pauseTap: false, gasHeld: false }));
          race.update(dt, idle);
          syncOnline(dt);
          if (race) { race.renderFrame(dt, renderer); hum.forEach((e, i) => huds[i]?.update(dt, e.camera)); }
          net.flush();
        } else if (paused) {
          const m = input.menu(dt); ui.nav(m);
          if (inputs.some((x) => x.pauseTap)) pause(false);
        } else {
          if (inputs.some((x) => x.pauseTap)) pause(true);
          hum.forEach((e, i) => { const r = inputs[i]; if (r.camTap) e.chase.cycle(); e.lookBack = r.back; });
          race.update(dt, inputs);
          syncOnline(dt);
          if (race) {
            race.renderFrame(dt, renderer);
            hum.forEach((e, i) => huds[i]?.update(dt, e.camera));
            sound(dt, hum, inputs);
          }
          net.flush();
        }
      }
    } catch (err) { console.error(err); }
    input.endFrame();
  }

  function sound(dt, hum, inputs) {
    if (!audio.ok) return;
    const n = hum.length;
    hum.forEach((e, i) => {
      const c = e.car;
      voices[i]?.update(dt, c.wreck ? 0 : c.speed, c.stats.vmax, c.frozen ? (race.phase === 'countdown' ? 0.4 + Math.random() * 0.3 : 0) : c.wreck ? 0 : clamp(inputs[i]?.throttle ?? 1, 0, 1), c.nLevel, n > 1 ? 0.7 : 1, n === 2 && set.splitLayout === 'v' ? (i ? 0.6 : -0.6) : 0);
    });
    const p = hum[0]?.car; if (!p || !loops) return;
    const slip = Math.abs(p.slip || 0);
    loops.tyre?.set(p.ground && !p.wreck && (p.drift || p.spin || (p.brakeHeld && p.speed > 20)) ? clamp(0.15 + slip, 0.15, 0.55) * 0.5 : 0, clamp(p.speed / 80, 0, 1));
    loops.wind?.set(clamp((p.speed - 20) / 120, 0, 1) * 0.35, clamp(p.speed / 110, 0, 1));
    loops.scrape?.set(p.scrape ? 0.3 * p.scrape : 0);
    const cop = race.entrants.filter((e) => e.mesh.userData.siren?.on && !e.out && e !== hum[0]).reduce((m, e) => Math.min(m, Math.hypot(e.car.x - p.x, e.car.z - p.z)), 1e9);
    loops.siren?.set(cop < 250 ? clamp(1 - cop / 250, 0, 1) : (hum[0].police ? 0.5 : 0), dt);
    audio.setIntensity(p.nLevel ? 1 : clamp(p.speed / 100, 0.3, 0.8));
  }

  // keep the profile name in sync with the site
  const onName = () => { if (ui && state === 'menu') ui.render(); };
  profile.on(onName);
  boot();

  // console hooks for testing
  window.__overdrive = {
    app, save, input, get race() { return race; }, get ui() { return ui; }, get renderer() { return renderer; }, get garage() { return garage; }, get state() { return state; },
    // test hooks: advance frames by hand and save the canvas
    step(n = 1, dt = 1 / 60) { app.manual = true; for (let i = 0; i < n; i++) tick(dt); return state; },
    run() { app.manual = false; },
    hold: (codes) => { for (const c of codes) input.keys.add(c); },
    release: () => input.keys.clear(),
    tap: (code) => { input.keys.add(code); input.down.add(code); },
    async shot(name, w = 1280, h = 720, q = 0.88) {
      const pw = root.style.width, ph = root.style.height;
      root.style.width = '1280px'; root.style.height = '720px'; resize();
      tick(1 / 60);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(renderer.r.domElement, 0, 0, w, h);
      const data = c.toDataURL('image/jpeg', q);
      root.style.width = pw; root.style.height = ph; resize();
      await fetch('/__save', { method: 'POST', body: JSON.stringify({ name: name + '.jpg', data }) });
      return name;
    },
  };

  return {
    unmount() {
      theme.release();
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort(); ro.disconnect();
      profile.off(onName);
      try { if (meta?.kind === 'online' && state === 'race' && !meta.done) net.byeNow?.(meta.seq); else net.leave(); } catch { /* gone */ }
      disposeRace();
      try { garage?.dispose(); } catch (e) { console.warn(e); }
      try { renderer?.dispose(); } catch (e) { console.warn(e); }
      try { audio.close(); } catch { /* closed */ }
      style.remove();
      root.innerHTML = '';
      root.classList.remove('ox', 'touch');
      if (window.__overdrive?.save === save) delete window.__overdrive;
    },
  };
}
