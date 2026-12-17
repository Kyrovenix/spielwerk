// Factory Tycoon: build a factory from the first ore drill to drone production. mount() builds
// the game into a container of the site, unmount() removes it with everything it started.
// The simulation runs in fixed steps (sim.js), rendering (render.js), building tools and
// camera (build.js, camera.js), panels (panels.js) and saves (save.js) are separate modules.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sim } from './sim.js';
import { TICK, MAP, ITEMS, ITEM, BUILDINGS, BUILDING, CATS, GOALS, RES, RESEARCH, DEPOSITS, depIdx } from './data.js';
import { World3D, QUALITY, renderIcons } from './render.js';
import { RtsCamera } from './camera.js';
import { Controls } from './build.js';
import { Panels } from './panels.js';
import { css as CSS, html as HTML, esc, fmt, fmtK, fmtKw, fmtDur, ICON } from './ui.js';
import { Sound } from './audio.js';
import * as Save from './save.js';
import { lb, profile } from '../../shared/net.js';
import { useTheme } from '../../shared/ui/theme.js';

const DEF = { quality: null, vol: 0.7, amb: 0.5, dayNight: true, autosave: 60, showFps: false, camSpeed: 1, tutorialDone: false, tutStep: -1, lastMode: 'tycoon', buildMin: false, goalsMin: false };
const H = MAP / 2;

// The introduction, one small step at a time. p: text for mouse and keyboard, pt: text for
// touch (falls back to p), hl: interface elements to highlight, show: where the camera goes,
// done(sim, c): finished, warn(sim): a hint when something is built the wrong way round.
const ent = (s, type) => [...s.ents.values()].filter((e) => e.type === type);
const has = (s, type) => ent(s, type).length > 0;
const badBelt = (s) => s.belts.find((b) => b.bad === 'output') ? 'output' : s.belts.find((b) => b.why === 'wrong') ? 'wrong' : null;
const BELT_WARN = (s) => {
  const w = badBelt(s);
  if (w === 'output') return 'Ein Band zeigt in eine <b>gelbe Rinne</b>. Das ist ein Ausgang, dort geht nichts hinein (rotes Dreieck). Reisse das letzte Bandstück ab (<kbd>X</kbd>) und führe das Band an eine Seite mit <b>grüner Leiste</b>, oder drehe die Maschine mit <kbd>R</kbd>.';
  if (w === 'wrong') return 'Ein Band bringt eine Ware, die die Maschine am Ende nicht verarbeiten kann. Klicke die Maschine an und wähle das passende Rezept.';
  return '';
};
const TUTORIAL = [
  { t: 'Willkommen, Fabrikchefin oder Fabrikchef!', p: 'Hier baust du eine Fabrik: <b>Rohstoffe abbauen</b>, auf <b>Förderbändern</b> zu Maschinen bringen, <b>verarbeiten</b> und <b>verkaufen</b>. Mit dem Geld baust du mehr. Diese Einführung zeigt dir jeden Schritt. Du kannst sie oben antippen, um sie kleiner zu machen.', next: true },
  { t: 'Kamera verschieben', p: 'Verschiebe die Ansicht mit <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> (oder den Pfeiltasten). Du kannst auch mit der <b>linken Maustaste</b> auf freiem Boden ziehen.', pt: 'Lege <b>einen Finger</b> auf den Boden und ziehe. So verschiebst du die Ansicht.', done: (s, c) => c.moved > 6, next: true },
  { t: 'Zoomen und drehen', p: 'Das <b>Mausrad</b> zoomt. Halte die <b>rechte Maustaste</b> gedrückt und ziehe: Die Ansicht dreht und neigt sich. <kbd>Q</kbd> und <kbd>E</kbd> drehen ebenfalls.', pt: 'Mit <b>zwei Fingern</b> zoomst du (auseinander oder zusammen ziehen) und drehst die Ansicht (beide Finger im Kreis bewegen).', done: (s, c) => c.zoomed || c.turned, next: true },
  { t: 'Rohstoffe erkennen', p: 'Die farbigen Flecken am Boden sind <b>Vorkommen</b>: <span style="color:#d0714c">rostrot = Eisenerz</span>, <span style="color:#4fc2ad">türkis = Kupfererz</span>, grau mit Brocken = Stein, Bäume = Holz. Schwarz (Kohle), beige (Sand) und Öl kommen später dazu. «Zeigen» fährt zum nächsten Eisenerz.', show: 'eisen', next: true },
  { t: 'Erzbohrer auswählen', p: 'Unten ist das <b>Baumenü</b>. Wähle die Kategorie <b>Rohstoffe</b> und dann den <b>Erzbohrer</b>.', hl: ['[data-cat="gewinnung"]', '[data-build="erzbohrer"]'], done: (s, c) => (c.tool === 'build' && c.type === 'erzbohrer') || has(s, 'erzbohrer') },
  { t: 'Erzbohrer aufstellen', p: 'Fahre mit der Maus über das <b>rostrote Eisenerz</b>. Die Vorschau ist <b class="good">grün</b>, wenn es passt, und zeigt den <b>Ertrag</b>: Je mehr Erzfelder der Bohrer abdeckt, desto schneller. <b>Klicke</b> zum Bauen.', pt: '<b>Tippe</b> auf das rostrote Eisenerz: Eine Vorschau erscheint und zeigt den Ertrag. Ist sie <b class="good">grün</b>, tippe rechts auf <b>«Hier bauen»</b>.', show: 'eisen', done: (s) => has(s, 'erzbohrer') },
  { t: 'Eingänge und Ausgänge', p: 'Das ist das Wichtigste: Jede Maschine hat <b>einen Ausgang</b>, die <b class="warn">gelbe Rinne</b> mit dem <b class="warn">gelben Pfeil</b>. Dort kommt Fertiges heraus. Die <b class="good">grünen Leisten und Pfeile</b> sind <b>Eingänge</b>: Dort muss ein Band <i>hinein</i>führen. Der Erzbohrer hat nur einen Ausgang. Mit <kbd>G</kbd> oder dem Knopf mit den Pfeilen siehst du alle Ein- und Ausgänge.', pt: 'Das ist das Wichtigste: Jede Maschine hat <b>einen Ausgang</b>, die <b class="warn">gelbe Rinne</b> mit dem <b class="warn">gelben Pfeil</b>. Dort kommt Fertiges heraus. Die <b class="good">grünen Leisten und Pfeile</b> sind <b>Eingänge</b>: Dort muss ein Band <i>hinein</i>führen. Der Knopf mit den Pfeilen unten zeigt alle Ein- und Ausgänge.', hl: ['[data-act="ports"]'], next: true },
  { t: 'Strom anschliessen', p: 'Ohne Strom läuft nichts. Wähle <b>Strom → Windrad</b> und stelle es direkt neben den Bohrer. Alles im <b style="color:#5ad8ff">blauen Rahmen</b> ums Windrad bekommt Strom. Liegt der Bohrer ausserhalb, baue einen <b>Strommast</b> dazwischen.', hl: ['[data-cat="strom"]', '[data-build="windrad"]'], done: (s) => ent(s, 'erzbohrer').some((e) => e.net >= 0) },
  { t: 'Schmelzofen aufstellen', p: 'Wähle <b>Produktion → Schmelzofen</b> und stelle ihn ein paar Felder neben den Bohrer. Achte auf die Pfeile der Vorschau: Drehe den Ofen mit <kbd>R</kbd>, bis eine <b class="good">grüne</b> Seite zum Bohrer zeigt und die <b class="warn">gelbe Rinne</b> vom Bohrer weg.', pt: 'Wähle <b>Produktion → Schmelzofen</b> und stelle ihn ein paar Felder neben den Bohrer. Achte auf die Pfeile der Vorschau: Mit <b>«Drehen»</b> drehst du den Ofen, bis eine <b class="good">grüne</b> Seite zum Bohrer zeigt und die <b class="warn">gelbe Rinne</b> vom Bohrer weg.', hl: ['[data-cat="produktion"]', '[data-build="schmelzofen"]'], done: (s) => has(s, 'schmelzofen') },
  { t: 'Förderband legen', p: 'Wähle <b>Logistik → Förderband</b>. Jetzt siehst du alle Pfeile. Drücke die Maustaste auf dem Feld mit dem <b class="warn">gelben Pfeil des Bohrers</b>, halte sie gedrückt und ziehe bis auf ein Feld mit <b class="good">grünem Pfeil am Ofen</b>. Dann loslassen. Die Pfeile auf dem Band zeigen die Laufrichtung, sie müssen in den Ofen zeigen.', pt: 'Wähle <b>Logistik → Förderband</b>. Jetzt siehst du alle Pfeile. Lege einen Finger auf das Feld mit dem <b class="warn">gelben Pfeil des Bohrers</b> und ziehe bis auf ein Feld mit <b class="good">grünem Pfeil am Ofen</b>. Die Pfeile auf dem Band müssen in den Ofen zeigen.', hl: ['[data-cat="logistik"]', '[data-build="band1"]'], warn: BELT_WARN, done: (s) => ent(s, 'schmelzofen').some((e) => e.working || Object.values(e.inb).some((n) => n > 0)) || s.st.produced[ITEM.eisenbarren.idx] > 0 },
  { t: 'Strom für den Ofen', p: 'Der Ofen braucht auch Strom (60 kW). Steht er nicht im blauen Rahmen, baue einen <b>Strommast</b> dazwischen oder ein zweites <b>Windrad</b>. Ein Windrad liefert je nach Wind 30 bis 80 kW. Oben links siehst du <b>Erzeugung / Verbrauch</b>, ein rotes Blitzsymbol über einer Maschine heisst: kein Strom.', hl: ['#ft-power'], warn: BELT_WARN, done: (s) => s.st.produced[ITEM.eisenbarren.idx] > 0 },
  { t: 'Barren in die Zentrale', p: 'Das grosse Gebäude in der Mitte ist deine <b>Zentrale</b>. Lege ein Band von der <b class="warn">gelben Rinne des Ofens</b> bis in die Zentrale (sie nimmt auf allen Seiten an). Was dort ankommt, liegt im <b>Lager</b>: Forschung und Kundenaufträge nehmen ihre Waren von dort. Mehr als 200 Stück verkauft die Zentrale automatisch.', show: 'hq', warn: BELT_WARN, done: (s) => s.st.soldValue > 0 || s.stock[ITEM.eisenbarren.idx] > 0 },
  { t: 'Maschinen untersuchen', p: 'Wähle das <b>Auswahl-Werkzeug</b> (Pfeil unten links oder <kbd>Esc</kbd>) und <b>klicke</b> auf den Ofen. Rechts siehst du, was er macht, ob er läuft, was ihm fehlt, und wo Ein- und Ausgang sind. Symbole über Maschinen zeigen Probleme: Blitz = Strom, Punkte = wartet auf Material, Strich = Ausgang voll.', pt: 'Tippe auf das <b>Auswahl-Werkzeug</b> (Pfeil unten links) und dann auf den Ofen. Das Fenster zeigt, was er macht, ob er läuft, was ihm fehlt und wo Ein- und Ausgang sind. Symbole über Maschinen zeigen Probleme.', hl: ['[data-tool="select"]'], done: (s, c) => !!c.sel, next: true },
  { t: 'Forschung starten', p: 'Öffne oben die <b>Forschung</b> (<kbd>F</kbd>) und starte <b>Metallverarbeitung</b>. Forschung kostet Geld, später auch Waren aus der Zentrale oder deinen Lagerhäusern, und dauert einen Moment.', hl: ['[data-open="research"]', '[data-research="presse"]'], done: (s) => s.done.has('presse') || s.research?.id === 'presse' },
  { t: 'Mehr Wert: Eisenplatten', p: 'Ist die Forschung fertig, baue eine <b>Metallpresse</b> (Produktion) zwischen Ofen und Zentrale: Band vom Ofen in eine grüne Seite der Presse, von ihrer gelben Rinne weiter zur Zentrale. Eisenplatten bringen fast doppelt so viel wie Barren. Bestehende Bänder kannst du mit <kbd>X</kbd> abreissen oder einfach neu darüberziehen.', pt: 'Ist die Forschung fertig, baue eine <b>Metallpresse</b> (Produktion) zwischen Ofen und Zentrale: Band vom Ofen in eine grüne Seite der Presse, von ihrer gelben Rinne weiter zur Zentrale. Eisenplatten bringen fast doppelt so viel wie Barren.', warn: BELT_WARN, done: (s) => s.st.produced[ITEM.eisenplatte.idx] > 0, next: true },
  { t: 'Kundenaufträge', p: 'Unter <b>Aufträge</b> (<kbd>O</kbd>) bieten Kunden deutlich mehr als der Markt. Nimm einen Auftrag an. Geliefert wird automatisch, sobald die Ware per Band in die <b>Zentrale</b> kommt. Liegt schon genug in der Zentrale oder in Lagerhäusern, drücke <b>«Aus dem Lager liefern»</b>.', hl: ['[data-open="orders"]'], done: (s) => s.contracts.length > 0 || s.st.contractsDone > 0, next: true },
  { t: 'Bereit zum Wachsen', p: 'Das Spiel <b>speichert automatisch</b> jede Minute und beim Verlassen. Im <b>Menü</b> (<kbd>Esc</kbd>) speicherst du zusätzlich auf eigene Plätze. Mit <b>Land</b> (<kbd>L</kbd>) kaufst du neue Grundstücke, links stehen deine nächsten <b>Ziele</b>. Die Einführung findest du jederzeit wieder im Menü. Viel Erfolg!', pt: 'Das Spiel <b>speichert automatisch</b> jede Minute und beim Verlassen. Im <b>Menü</b> (☰ oben rechts) speicherst du zusätzlich auf eigene Plätze. Mit <b>Land</b> kaufst du neue Grundstücke. Die Einführung findest du jederzeit wieder im Menü. Viel Erfolg!', next: true, last: true },
];

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  let alive = true, raf = 0;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('ft');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ffd23a', accentInk: '#201800' });
  root.innerHTML = HTML;
  const $ = (id) => root.querySelector('#' + id);
  const on = (el, t, f, o = {}) => el.addEventListener(t, f, { ...o, signal });

  const set = Save.loadSettings(DEF);
  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  if (!set.quality || !QUALITY[set.quality]) set.quality = coarse ? 'low' : 'medium';
  const saveSet = () => Save.saveSettings(set);

  const canvas = $('ft-gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 5000);
  const rcam = new RtsCamera(camera, canvas);
  rcam.speed = set.camSpeed;
  const sound = new Sound();
  sound.setVolume(set.vol);
  sound.setAmbience(set.amb);

  const G = { sim: null, icons: null, controls: null, world: null };
  const panels = new Panels(root, G);
  panels.goalsMin = !!set.goalsMin;
  let Q = null, world = null, controls = null, composer = null, cac = null, bloom = null;
  let mode = 'loading', speed = 1, lastSpeed = 1, acc = 0, last = performance.now();
  let started = false, saveT = 0, uiT = 0, infoT = 0, modalT = 0, goalsT = 0, hudT = 0, tutT = 0, fpsT = 0, frames = 0, shortT = 0, shortWarned = -999;
  let modal = null, dialogFn = null, tut = -1, tutMin = false, tutCam = null, unseenOffers = false;

  // ---------- interface adapter for the building tools ----------
  const ui = {
    toolChanged(tool, type) {
      root.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
      root.querySelectorAll('#ft-items [data-build]').forEach((b) => b.classList.toggle('on', tool === 'build' && b.dataset.build === type));
      $('ft-touchbar').hidden = !(coarse && tool !== 'select');
      if (tool === 'select' || tool === 'build') ui.hint('');
      if (tool === 'demolish') ui.hint('Abreissen: Objekt anklicken oder ein Rechteck ziehen. Rechtsklick oder Esc beendet.');
      if (tool === 'move') ui.hint('Verschieben: Gebäude anklicken, dann neuen Platz wählen.');
      if (tool === 'land') ui.hint('Land kaufen: ein grün markiertes Grundstück neben deinem Land anklicken.');
    },
    selected(id) { infoT = 0; panels.renderInfo(id); },
    toast,
    tip(h, p) {
      const el = $('ft-tip');
      if (coarse) {
        // no mouse pointer: the same information goes into the line above the build bar
        el.hidden = true;
        if (controls?.tool === 'build' || controls?.tool === 'demolish' || controls?.tool === 'land') { const hl = $('ft-hint'); hl.hidden = !h; hl.innerHTML = (h || '').replace(/<br><small>[^]*?(Klick|R:)[^]*?<\/small>/g, ''); }
        return;
      }
      if (!h) { el.hidden = true; return; }
      el.innerHTML = h;
      el.hidden = false;
      p = p || ui.lastP;
      if (p) ui.lastP = p;
      if (!p) return;
      const r = root.getBoundingClientRect();
      const w = el.offsetWidth, hh = el.offsetHeight;
      let x = p.x - r.left + 18, y = p.y - r.top + 18;
      if (x + w > r.width - 8) x = p.x - r.left - w - 14;
      if (y + hh > r.height - 8) y = p.y - r.top - hh - 14;
      el.style.left = Math.max(6, x) + 'px';
      el.style.top = Math.max(6, y) + 'px';
    },
    hint(t) { const el = $('ft-hint'); el.hidden = !t; el.textContent = t || ''; },
    confirm(title, text, ok, fn) { confirmBox(title, text, ok, fn); },
    placed() { tutT = 0; },
    touchReady(on) { $('ft-tconfirm').hidden = !on; },
  };

  function toast(text, kind = '', ms = 3200) {
    if (!text) return;
    const box = $('ft-toasts');
    const el = document.createElement('div');
    el.className = 'ft-toast ' + kind;
    el.innerHTML = `<span>${text}</span>`;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, ms);
  }

  // ---------- world ----------
  function setupComposer() {
    composer?.dispose?.();
    composer = null;
    if (!Q.bloom) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(world.scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.55, 0.45, 3);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  function buildWorld(sim) {
    if (world) { controls?.dispose(); cac?.abort(); world.dispose(); }
    Q = QUALITY[set.quality];
    renderer.shadowMap.enabled = Q.shadows;
    renderer.shadowMap.needsUpdate = true;
    world = new World3D(renderer, Q);
    sim.fixedDay = !set.dayNight;
    world.buildLand(sim);
    G.sim = sim; G.world = world;
    if (!G.icons) G.icons = renderIcons(renderer, world.mats, world.env);
    cac = new AbortController();
    controls = new Controls({ root, canvas, getSim: () => G.sim, world, rcam, ui, sound, signal: cac.signal, blocked: () => !!modal || mode !== 'play' || !$('ft-dialog').hidden, activate: () => { ctx.activate?.(); sound.resume(); } });
    G.controls = controls;
    setupComposer();
    resize();
    panels.infoKey = '';
    panels.renderCats();
    panels.renderBuild();
    panels._goalsH = '';
    world.setDay(sim.dayPhase, rcam.target, rcam.dist);
  }

  function focusHq(dist = 34) { rcam.focus(0, 4, dist); }

  // ---------- title ----------
  const when = (m) => {
    if (!m?.savedAt) return '';
    const d = new Date(m.savedAt);
    return `${d.toLocaleDateString('de-CH')} ${d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })} · ${fmtDur(m.time)}`;
  };
  function titleScreen() {
    mode = 'title';
    closeModal();
    $('ft-hud').hidden = true;
    $('ft-dialog').hidden = true;
    const el = $('ft-title');
    el.hidden = false;
    rcam.orbit = true;
    rcam.want.pitch = 0.62; rcam.want.dist = 62;
    const ty = Save.latest('tycoon'), sb = Save.latest('sandbox');
    el.innerHTML = `<div class="ft-tcard">
      <h1 class="ft-logo">Factory<span>Tycoon</span></h1>
      <p class="ft-sub">Baue eine Fabrik von der ersten Erzmine bis zur Drohnenfertigung: fördern, verarbeiten, über Bänder verteilen, verkaufen, forschen und immer weiter ausbauen.</p>
      ${ty ? `<button type="button" class="ft-mbtn pri" data-t="continue" data-mode="tycoon"><span class="lbl">Weiterspielen</span><small>Tycoon · ${esc(when(ty))}</small></button>` : `<button type="button" class="ft-mbtn pri" data-t="new" data-mode="tycoon"><span class="lbl">Neues Spiel</span><small>Tycoon · mit Einführung</small></button>`}
      <div class="ft-mrow">
        <button type="button" class="ft-mbtn" data-t="new" data-mode="tycoon"${ty && set.tutorialDone ? ' data-notut="1"' : ''}>${ty ? 'Neues Tycoon-Spiel' : 'Ohne Einführung'}<small>${ty ? (set.tutorialDone ? 'frisches Land' : 'frisches Land, mit Einführung') : 'gleich loslegen'}</small></button>
        <button type="button" class="ft-mbtn" data-t="${sb ? 'continue' : 'new'}" data-mode="sandbox">Sandbox<small>${sb ? 'weiterbauen' : 'alles frei'}</small></button>
      </div>
      <div class="ft-mrow">
        <button type="button" class="ft-mbtn" data-t="slots">Laden und Speichern</button>
        <button type="button" class="ft-mbtn" data-t="settings">Einstellungen</button>
      </div>
      <div class="ft-mrow">
        <button type="button" class="ft-mbtn" data-t="help">Steuerung und Spielprinzip</button>
        <button type="button" class="ft-mbtn" data-t="lib">Zur Spielebibliothek</button>
      </div>
      <p class="dim" style="margin:0;font-size:12px">Tycoon: wenig Startkapital, Forschung und Aufträge. Sandbox: alles freigeschaltet, unbegrenztes Geld. Beide Modi haben getrennte Speicherstände.</p>
    </div>`;
    if (!ty && el.querySelector('[data-t="new"]:not(.pri)')) el.querySelector('[data-t="new"]:not(.pri)').dataset.notut = '1';
  }

  function startPlay(fresh, noTut) {
    mode = 'play';
    $('ft-title').hidden = true;
    $('ft-hud').hidden = false;
    $('ft-dialog').hidden = true;
    rcam.orbit = false;
    rcam.want.pitch = 0.88;
    if (fresh) focusHq(30);
    started = true;
    set.lastMode = G.sim.mode;
    saveSet();
    speed = 1; lastSpeed = 1;
    $('ft-build').classList.toggle('min', !!set.buildMin);
    root.classList.toggle('bmin', !!set.buildMin);
    panels.renderBuild();
    sound.resume();
    ctx.onStart?.();
    if (fresh && G.sim.mode === 'tycoon' && !noTut) startTutorial();
    else if (!fresh && G.sim.mode === 'tycoon' && set.tutStep >= 0 && !set.tutorialDone) startTutorial(Math.min(set.tutStep, TUTORIAL.length - 1));
    else { tut = -1; $('ft-tut').hidden = true; root.classList.remove('tut-on'); highlight([]); }
    if (G.sim.mode === 'sandbox' && fresh) toast('Sandbox: Alles ist freigeschaltet und kostet nichts. Viel Spass beim Experimentieren!', 'gold', 5000);
    if (coarse && root.clientHeight > root.clientWidth * 1.1) toast('Tipp: Halte das Handy <b>quer</b>, dann hast du viel mehr Platz für deine Fabrik.', 'gold', 6000);
    writeSave();
  }

  function newGame(m, noTut) {
    const go = () => {
      let sim;
      // the world behind the title becomes the new tycoon game when it is still untouched
      if (!started && !G.fromSave && G.sim.mode === m) sim = G.sim;
      else sim = Sim.create(m);
      if (sim !== G.sim) buildWorld(sim);
      G.fromSave = null;
      focusHq(30); rcam.snap();
      Save.deleteSlot(m, 'auto');
      Save.writeSlot(sim, 'auto');
      startPlay(true, noTut);
    };
    if (Save.readMeta(m, 'auto')) confirmBox('Neues Spiel beginnen?', `Der Autospeicher im ${m === 'sandbox' ? 'Sandbox' : 'Tycoon'}-Modus wird ersetzt. Manuelle Speicherplätze bleiben erhalten.`, 'Neu beginnen', go);
    else go();
  }

  function continueGame(m) {
    if (G.sim.mode === m && G.fromSave) { startPlay(false); return; }
    const meta = Save.latest(m);
    if (!meta) { newGame(m); return; }
    loadInto(m, meta.slot);
  }

  function loadInto(m, slot) {
    const r = Save.loadSlot(m, slot);
    if (r.error) { toast(r.error, 'bad', 5000); return false; }
    buildWorld(r.sim);
    G.fromSave = { mode: m, slot };
    focusHq(); rcam.snap();
    startPlay(false);
    if (r.note) toast(r.note, 'bad', 6000);
    else toast(`Spielstand geladen: ${slot === 'auto' ? 'Autospeicher' : 'Platz ' + slot.slice(1)}`, 'good');
    return true;
  }

  function writeSave(slot = 'auto', quiet = true) {
    if (!started || !G.sim) return;
    const r = Save.writeSlot(G.sim, slot);
    if (!r.ok) toast(r.error, 'bad', 6000);
    else if (!quiet) toast(`Gespeichert${slot === 'auto' ? '' : ': Platz ' + slot.slice(1)}`, 'good');
    if (G.sim.mode === 'tycoon') {
      let tier = 1;
      for (const id of G.sim.done) tier = Math.max(tier, RES[id].tier);
      lb.submitFt({ worth: G.sim.worth(), tier, goals: G.sim.goals.size, time: G.sim.st.playTime }, profile.name);
      try {
        const k = 'factorytycoon.best';
        const b = JSON.parse(localStorage.getItem(k) || 'null') || {};
        if (!(b.worth >= G.sim.worth())) localStorage.setItem(k, JSON.stringify({ worth: Math.round(G.sim.worth()), tier, at: new Date().toISOString() }));
      } catch { /* blocked */ }
    }
  }

  // ---------- dialogs ----------
  function dialog(h, fn) {
    $('ft-dcard').innerHTML = h;
    $('ft-dialog').hidden = false;
    dialogFn = fn;
    $('ft-dcard').querySelector('button')?.focus({ preventScroll: true });
  }
  function closeDialog() { $('ft-dialog').hidden = true; dialogFn = null; }
  function confirmBox(title, text, ok, fn) {
    const back = $('ft-dialog').hidden ? null : { h: $('ft-dcard').innerHTML, fn: dialogFn };
    dialog(`<h2 style="font-size:28px">${esc(title)}</h2><p class="dim" style="margin:0">${esc(text)}</p><div class="ft-mrow"><button type="button" class="ft-mbtn" data-d="no">Abbrechen</button><button type="button" class="ft-mbtn pri" data-d="yes"><span class="lbl" style="font-size:20px">${esc(ok)}</span></button></div>`, (a) => {
      closeDialog();
      if (back) dialog(back.h, back.fn);
      if (a === 'yes') fn();
    });
  }

  function pauseMenu() {
    if (mode !== 'play') return;
    if (speed) { lastSpeed = speed; }
    speed = 0;
    writeSave();
    dialog(`<h2>Pause</h2><p class="dim" style="margin:0">Dein Spiel wurde gespeichert. ${G.sim.mode === 'sandbox' ? 'Sandbox-Modus' : 'Tycoon-Modus'} · Spielzeit ${fmtDur(G.sim.st.playTime)}</p>
      <button type="button" class="ft-mbtn pri" data-d="resume"><span class="lbl">Weiterspielen</span><small>Esc</small></button>
      <div class="ft-mrow"><button type="button" class="ft-mbtn" data-d="slots">Speichern und Laden</button><button type="button" class="ft-mbtn" data-d="settings">Einstellungen</button></div>
      <div class="ft-mrow"><button type="button" class="ft-mbtn" data-d="help">Steuerung</button><button type="button" class="ft-mbtn" data-d="tutorial">Einführung</button></div>
      <button type="button" class="ft-mbtn" data-d="title">Zum Hauptmenü</button>`, (a) => {
      if (a === 'resume') { closeDialog(); speed = lastSpeed || 1; }
      if (a === 'slots') slotsDialog(true);
      if (a === 'settings') settingsDialog(pauseMenu);
      if (a === 'help') helpDialog(pauseMenu);
      if (a === 'tutorial') { closeDialog(); speed = lastSpeed || 1; startTutorial(); }
      if (a === 'title') { writeSave(); started = false; G.fromSave = Save.latest(G.sim.mode) ? { mode: G.sim.mode, slot: 'auto' } : null; closeDialog(); stopTutorial(); controls.setTool('select'); controls.select(0); titleScreen(); }
    });
  }

  function slotsDialog(inGame) {
    const rows = (m) => Save.listSlots(m).map(({ slot, meta }) => {
      const name = slot === 'auto' ? 'Autospeicher' : `Platz ${slot.slice(1)}`;
      const info = !meta ? 'leer' : meta.broken ? 'beschädigt' : `${when(meta)} · ${meta.mode === 'sandbox' ? 'Sandbox' : fmt(meta.money) + ' Cr'} · ${meta.ents} Objekte`;
      const canSave = inGame && G.sim.mode === m && slot !== 'auto';
      return `<div class="ft-saveslot"><div><b>${name}</b><span>${esc(info)}</span></div>
        ${meta && !meta.broken ? `<button type="button" class="ft-btn" data-d="load:${m}:${slot}">Laden</button>` : ''}
        ${canSave ? `<button type="button" class="ft-btn pri" data-d="save:${m}:${slot}">Speichern</button>` : ''}
        ${meta && slot !== 'auto' ? `<button type="button" class="ft-btn" data-d="del:${m}:${slot}" aria-label="${name} löschen">${ICON.trash}</button>` : ''}</div>`;
    }).join('');
    const modes = inGame ? [G.sim.mode] : ['tycoon', 'sandbox'];
    dialog(`<h2>Spielstände</h2>${modes.map((m) => `<div class="ft-eyebrow">${m === 'sandbox' ? 'Sandbox' : 'Tycoon'}</div><div class="ft-slotlist">${rows(m)}</div>`).join('')}
      <p class="dim" style="margin:0;font-size:12px">Das Spiel speichert automatisch jede Minute, beim Pausieren und beim Verlassen. Spielstände liegen nur in diesem Browser: Exportiere sie als Datei, um sie zu sichern oder auf ein anderes Gerät zu bringen.</p>
      <div class="ft-mrow">${inGame ? '<button type="button" class="ft-mbtn" data-d="export">Als Datei exportieren</button>' : ''}<button type="button" class="ft-mbtn" data-d="import">Datei importieren</button></div>
      <button type="button" class="ft-mbtn" data-d="back">Zurück</button>`, (a) => {
      const [cmd, m, slot] = a.split(':');
      if (cmd === 'back') { if (inGame) pauseMenu(); else closeDialog(); }
      if (cmd === 'save') { writeSave(slot, false); slotsDialog(inGame); }
      if (cmd === 'load') {
        const doLoad = () => { closeDialog(); if (loadInto(m, slot)) { /* loaded */ } };
        if (inGame) confirmBox('Spielstand laden?', 'Nicht gespeicherter Fortschritt seit dem letzten Autospeichern geht verloren.', 'Laden', doLoad);
        else doLoad();
      }
      if (cmd === 'del') confirmBox('Speicherplatz löschen?', 'Dieser Spielstand wird endgültig gelöscht.', 'Löschen', () => { Save.deleteSlot(m, slot); slotsDialog(inGame); });
      if (cmd === 'export') Save.exportFile(G.sim);
      if (cmd === 'import') {
        Save.importFile().then((sim) => {
          const go = () => { buildWorld(sim); G.fromSave = null; focusHq(); rcam.snap(); closeDialog(); startPlay(false); writeSave(); toast('Spielstand importiert', 'good'); };
          confirmBox('Importierten Spielstand öffnen?', `Er ersetzt den Autospeicher im ${sim.mode === 'sandbox' ? 'Sandbox' : 'Tycoon'}-Modus.`, 'Öffnen', go);
        }).catch((e) => toast(e.message || 'Import fehlgeschlagen', 'bad', 5000));
      }
    });
  }

  function settingsDialog(back) {
    const seg = (key, opts) => `<div class="ft-seg">${opts.map(([v, l]) => `<button type="button" data-d="set:${key}:${v}" class="${String(set[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    dialog(`<h2>Einstellungen</h2><div class="ft-set">
      <label>Grafik ${seg('quality', Object.entries(QUALITY).map(([k, q]) => [k, q.label]))}<span class="dim" style="font-weight:500;font-size:12px">${esc(QUALITY[set.quality].desc)}</span></label>
      <label>Tag und Nacht ${seg('dayNight', [[true, 'Wechsel'], [false, 'Immer Tag']])}<span class="dim" style="font-weight:500;font-size:12px">Ohne Wechsel steht die Sonne immer hoch, auch für Solarpanels.</span></label>
      <label>Automatisch speichern ${seg('autosave', [[30, '30 s'], [60, '1 min'], [180, '3 min'], [0, 'Nur beim Verlassen']])}</label>
      <label>Kamera-Tempo <input type="range" min="0.4" max="2" step="0.1" value="${set.camSpeed}" data-range="camSpeed"></label>
      <label>Effekte <input type="range" min="0" max="1" step="0.05" value="${set.vol}" data-range="vol"></label>
      <label>Fabrikgeräusch <input type="range" min="0" max="1" step="0.05" value="${set.amb}" data-range="amb"></label>
      <label class="ft-check"><input type="checkbox" data-check="showFps" ${set.showFps ? 'checked' : ''}> Bilder pro Sekunde anzeigen</label>
    </div><button type="button" class="ft-mbtn" data-d="back">Zurück</button>`, (a) => {
      if (a === 'back') { if (back) back(); else closeDialog(); return; }
      const [cmd, key, v] = a.split(':');
      if (cmd === 'set') {
        const val = v === 'true' ? true : v === 'false' ? false : key === 'autosave' ? +v : v;
        const prevQ = set.quality;
        set[key] = val;
        saveSet();
        if (key === 'quality' && val !== prevQ) { const s = G.sim; buildWorld(s); }
        if (key === 'dayNight') G.sim.fixedDay = !val;
        settingsDialog(back);
      }
    });
  }

  function helpDialog(back) {
    const keys = [
      ['W A S D / Pfeile', 'Kamera verschieben (Shift: schneller)'], ['Q · E', 'Kamera drehen'], ['Mausrad · + −', 'zoomen'], ['Rechte Maustaste ziehen', 'drehen und neigen'], ['Linke oder mittlere Maustaste ziehen', 'verschieben'],
      ['Klick auf Gebäude', 'Informationen, Rezept, Filter'], ['1 bis 9', 'Gebäude der offenen Kategorie wählen'], ['Tab', 'nächste Kategorie'], ['R', 'drehen, beim Bandziehen: Ecke umdrehen'], ['X', 'Abreissen (auch Rechteck ziehen)'], ['V', 'Verschieben'],
      ['L', 'Land kaufen'], ['P', 'Stromnetz anzeigen'], ['F · H · O · I', 'Forschung · Markt · Aufträge · Statistik'], ['B', 'Baumenü ein- und ausklappen'], ['C', 'zur Zentrale'], ['Leertaste', 'Pause ein und aus'], ['Esc', 'Werkzeug beenden, Menü'],
    ];
    dialog(`<h2>Steuerung</h2><dl class="ft-keys">${keys.map(([k, v]) => `<dt><kbd>${esc(k)}</kbd></dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="ft-eyebrow">Spielprinzip</div>
      <p class="dim" style="margin:0;font-size:13px">Abbaumaschinen stehen auf Vorkommen und geben ihre Ware am gelben Pfeil aus. Förderbänder bringen sie zur nächsten Maschine: Ein Band, das in eine Maschine hineinführt, ist ein Eingang. Maschinen arbeiten nur mit allen Zutaten und mit Strom. Verkaufen kannst du über Verkaufsstationen, die Zentrale oder Kundenaufträge. Mit dem Geld kaufst du Land, Maschinen und Forschung.</p>
      <button type="button" class="ft-mbtn" data-d="back">Zurück</button>`, (a) => { if (a === 'back') { if (back) back(); else closeDialog(); } });
  }

  // ---------- modals ----------
  function openModal(kind) {
    if (kind === 'menu') { pauseMenu(); return; }
    if (modal === kind) { closeModal(); return; }
    modal = kind;
    const card = $('ft-mcard');
    card.dataset.kind = '';
    $('ft-modal').hidden = false;
    if (kind === 'orders') unseenOffers = false;
    renderModal();
    root.querySelectorAll('[data-open]').forEach((b) => b.classList.toggle('on', b.dataset.open === modal));
  }
  function closeModal() {
    modal = null;
    $('ft-modal').hidden = true;
    $('ft-mcard').dataset.kind = '';
    root.querySelectorAll('[data-open]').forEach((b) => b.classList.remove('on'));
  }
  function renderModal() {
    if (!modal) return;
    if (modal === 'research') panels.research();
    if (modal === 'market') panels.market();
    if (modal === 'orders') panels.orders();
    if (modal === 'stats') panels.stats();
  }

  // ---------- tutorial ----------
  function startTutorial(step = 0) { tut = step; tutT = 0; tutMin = false; tutBase(); renderTut(); }
  function stopTutorial() { tut = -1; $('ft-tut').hidden = true; root.classList.remove('tut-on'); highlight([]); set.tutStep = -1; saveSet(); }
  // camera position when a step begins, to notice moving and zooming
  function tutBase() { tutCam = { x: rcam.want.x, z: rcam.want.z, d: rcam.want.dist, y: rcam.want.yaw }; }
  function highlight(sel) {
    root.querySelectorAll('.ft-pulse').forEach((e) => e.classList.remove('ft-pulse'));
    for (const q of sel) root.querySelectorAll(q).forEach((e) => e.classList.add('ft-pulse'));
  }
  function renderTut() {
    const el = $('ft-tut');
    if (tut < 0 || tut >= TUTORIAL.length) { stopTutorial(); return; }
    const s = TUTORIAL[tut];
    set.tutStep = tut; saveSet();
    root.classList.add('tut-on');
    el.hidden = false;
    el.classList.toggle('min', tutMin);
    const text = coarse && s.pt ? s.pt : s.p;
    const w = s.warn ? s.warn(G.sim) : '';
    el._warn = w;
    el.innerHTML = `<button type="button" class="ft-tut-hd" data-tut="min" aria-expanded="${!tutMin}"><b>${s.t}</b><span>${tut + 1} / ${TUTORIAL.length} ${tutMin ? '▾' : '▴'}</span></button>
      <div class="ft-tut-body"><p>${text}</p>${w ? `<p class="ft-tut-warn">${w}</p>` : ''}
      <div class="row">${s.next ? `<button type="button" class="ft-btn pri" data-tut="next">${s.last ? 'Los geht’s' : s.done ? 'Überspringen' : 'Weiter'}</button>` : ''}${s.show ? '<button type="button" class="ft-btn" data-tut="show">Zeigen</button>' : ''}${tut > 0 ? '<button type="button" class="ft-btn" data-tut="back">Zurück</button>' : ''}<button type="button" class="ft-btn" data-tut="skip">${s.last ? 'Schliessen' : 'Beenden'}</button></div></div>`;
    highlight(s.hl || []);
  }
  function tutCtx() {
    const c = tutCam || { x: 0, z: 0, d: 1, y: 0 };
    return { tool: controls.tool, type: controls.type, sel: controls.sel, moved: Math.hypot(rcam.want.x - c.x, rcam.want.z - c.z), zoomed: Math.abs(rcam.want.dist / c.d - 1) > 0.25, turned: Math.abs(rcam.want.yaw - c.y) > 0.35 };
  }
  function checkTut() {
    if (tut < 0) return;
    const s = TUTORIAL[tut];
    if (s.done && s.done(G.sim, tutCtx())) {
      tut++;
      // steps that are already done are skipped (but never the ones that only explain)
      while (tut < TUTORIAL.length && TUTORIAL[tut].done && !TUTORIAL[tut].next && TUTORIAL[tut].done(G.sim, tutCtx())) tut++;
      tutBase();
      sound.play('click');
      renderTut();
      return;
    }
    // keep the warning and the highlights up to date (the build bar is redrawn now and then)
    const w = s.warn ? s.warn(G.sim) : '';
    if (w !== $('ft-tut')._warn) renderTut();
    else if (s.hl && !root.querySelector('.ft-pulse')) highlight(s.hl);
  }
  function showDeposit(kind) {
    const k = depIdx(kind), sim = G.sim;
    let best = null, bd = 1e9;
    for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
      if (sim.dep[z * MAP + x] !== k || !sim.ownedTile(x, z)) continue;
      const d = Math.hypot(x - H, z - H);
      if (d < bd) { bd = d; best = [x, z]; }
    }
    if (best) { rcam.focus(best[0] - H + 0.5, best[1] - H + 0.5, 18); }
  }
  function showTarget(what) { if (what === 'hq') focusHq(26); else showDeposit(what); }

  // ---------- simulation events ----------
  function drainEvents() {
    const sim = G.sim, ev = sim.events;
    if (!ev.length) return;
    for (const e of ev) {
      if (mode !== 'play') continue;
      if (e.type === 'researchDone') { toast(`<b>Forschung abgeschlossen:</b> ${esc(RES[e.id].name)}`, 'gold', 4500); sound.play('research'); panels.renderBuild(); }
      if (e.type === 'goal') { const g = GOALS.find((x) => x.id === e.id); toast(`<b>Ziel erreicht:</b> ${esc(g.name)}${g.reward ? ` · +${fmt(g.reward)} Cr` : ''}`, 'gold', 4500); sound.play('goal'); }
      if (e.type === 'contractDone') { toast(`<b>Auftrag erfüllt:</b> ${esc(e.client)} zahlt ${fmt(e.reward)} Cr`, 'good', 4500); sound.play('coin'); }
      if (e.type === 'contractFailed') { toast(`Auftrag von ${esc(e.client)} abgelaufen. Gelieferte Ware liegt wieder im Lager.`, 'bad', 4500); }
      if (e.type === 'offer') { unseenOffers = modal !== 'orders'; if (sim.offers.length === 1 && !sim.contracts.length) toast('Neues Kundenangebot unter «Aufträge»', '', 3000); }
      if (e.type === 'market') toast(`<b>Hohe Nachfrage:</b> ${esc(ITEMS[e.item].name)} bringt drei Minuten lang 50 % mehr`, 'gold', 4500);
    }
    ev.length = 0;
  }

  // ---------- HUD ----------
  function hud() {
    const sim = G.sim;
    $('ft-money').textContent = sim.sandbox ? '∞' : fmt(sim.money);
    const net = sim.profitPerMin();
    const r = $('ft-rate');
    r.textContent = sim.sandbox ? 'Sandbox' : `${Math.abs(net) < 0.5 ? '±' : net >= 0 ? '+' : '−'}${fmt(Math.abs(net))} / min`;
    r.title = 'Betriebsgewinn der letzten Minute: Einnahmen minus Wartung, ohne Investitionen';
    r.className = 'num ' + (sim.sandbox || Math.abs(net) < 0.5 ? 'dim' : net >= 0 ? 'good' : 'bad');
    $('ft-money').classList.toggle('bad', !sim.sandbox && sim.money < 0);
    const P = sim.power;
    $('ft-ptext').textContent = `${fmtKw(P.prod)} / ${fmtKw(P.demand)}${P.storeCap ? ` · ${Math.round((P.stored / P.storeCap) * 100)} %` : ''}`;
    const fill = P.cap > 0 ? Math.min(1, P.demand / P.cap) : 0;
    const pf = $('ft-pfill');
    pf.style.width = (fill * 100).toFixed(0) + '%';
    pf.style.background = P.sat < 0.99 ? 'var(--ft-bad)' : fill > 0.85 ? 'var(--ft-warn)' : 'var(--ft-good)';
    $('ft-power').classList.toggle('short', P.sat < 0.99 && P.demand > 0);
    const mins = Math.floor(sim.dayPhase * 24 * 60);
    $('ft-clock').textContent = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    const day = sim.sun > 0.02;
    if ($('ft-sunic')._d !== day) { $('ft-sunic').innerHTML = day ? ICON.sun : ICON.moon; $('ft-sunic')._d = day; }
    const res = $('ft-res');
    if (sim.research) { const R = RES[sim.research.id]; $('ft-resn').textContent = `${R.name} · ${fmtDur(R.t - sim.research.t)}`; $('ft-resf').style.width = ((sim.research.t / R.t) * 100).toFixed(1) + '%'; }
    else { const open = RESEARCH.filter((x) => sim.researchState(x.id) === 'open').length; $('ft-resn').textContent = open ? `Forschung: ${open} verfügbar` : 'Alles erforscht'; $('ft-resf').style.width = '0%'; }
    res.hidden = sim.sandbox;
    root.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', +b.dataset.speed === speed));
    $('ft-odot').hidden = !unseenOffers;
    // power shortage warning, at most once a minute
    if (P.sat < 0.6 && P.demand > 0) shortT += 0.1; else shortT = 0;
    if (shortT > 4 && sim.time - shortWarned > 60) { shortWarned = sim.time; toast('Zu wenig Strom: Maschinen laufen langsamer. Baue Windräder oder Generatoren.', 'bad', 5000); sound.play('warn'); }
  }

  // ---------- input ----------
  const active = () => alive && (!ctx.isActive || ctx.isActive());
  const typing = (e) => e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox' || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
  const CAM_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'ShiftLeft', 'ShiftRight']);
  on(window, 'keydown', (e) => {
    if (!active() || typing(e)) return;
    const dlg = !$('ft-dialog').hidden;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (dlg) {
        const c = $('ft-dcard');
        if (c.querySelector('[data-d="resume"]')) { closeDialog(); speed = lastSpeed || 1; }
        else if (c.querySelector('[data-d="back"]')) dialogFn?.('back');
        else if (c.querySelector('[data-d="no"]')) dialogFn?.('no');
        else closeDialog();
        return;
      }
      if (modal) { closeModal(); return; }
      if (mode !== 'play') return;
      if (!controls.escape()) pauseMenu();
      return;
    }
    if (mode !== 'play' || dlg) return;
    if (CAM_KEYS.has(e.code)) { rcam.keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); if (modal && !e.code.startsWith('Shift')) return; }
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.code;
    if (modal && !['KeyF', 'KeyH', 'KeyO', 'KeyI'].includes(k)) return;
    let used = true;
    if (k === 'Space') { setSpeed(speed ? 0 : lastSpeed || 1); }
    else if (k === 'KeyR') controls.rotate(e.shiftKey ? -1 : 1);
    else if (k === 'KeyX' || k === 'Delete') toggleTool('demolish');
    else if (k === 'KeyV') toggleTool('move');
    else if (k === 'KeyL') toggleTool('land');
    else if (k === 'KeyP') togglePower();
    else if (k === 'KeyG') togglePorts();
    else if (k === 'KeyF') openModal('research');
    else if (k === 'KeyH') openModal('market');
    else if (k === 'KeyO') openModal('orders');
    else if (k === 'KeyI') openModal('stats');
    else if (k === 'KeyB') toggleBuild();
    else if (k === 'KeyC') focusHq();
    else if (k === 'Tab') { const i = CATS.findIndex((c) => c.id === panels.cat); panels.cat = CATS[(i + (e.shiftKey ? CATS.length - 1 : 1)) % CATS.length].id; panels.renderBuild(); }
    else if (/^Digit[1-9]$/.test(k)) {
      const list = BUILDINGS.filter((b) => b.cat === panels.cat);
      const b = list[+k.slice(5) - 1];
      if (b && G.sim.unlockB.has(b.id)) pickBuild(b.id); else used = false;
    } else used = false;
    if (used) e.preventDefault();
  }, {});
  on(window, 'keyup', (e) => rcam.keys.delete(e.code));
  on(window, 'blur', () => rcam.keys.clear());
  document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); }, { signal });
  on(window, 'pagehide', () => writeSave());

  function setSpeed(s) { if (s) lastSpeed = s; speed = s; }
  function toggleTool(t) { controls.setTool(controls.tool === t ? 'select' : t); }
  function togglePorts() {
    const v = controls.togglePorts();
    root.querySelectorAll('[data-act="ports"]').forEach((b) => b.classList.toggle('on', v));
    toast(v ? 'Alle Ein- und Ausgänge: <b class="good">grün</b> = Eingang, <b class="warn">gelb</b> = Ausgang' : 'Ein- und Ausgänge nur beim Bauen und Auswählen');
  }
  function togglePower() { const v = controls.togglePowerView(); toast(v ? 'Stromnetz: Blau ist versorgt. Gebäude ausserhalb brauchen einen Mast in der Nähe.' : 'Stromnetz ausgeblendet'); }
  function toggleBuild() { set.buildMin = !set.buildMin; $('ft-build').classList.toggle('min', set.buildMin); root.classList.toggle('bmin', set.buildMin); saveSet(); }
  function pickBuild(id) {
    if (controls.tool === 'build' && controls.type === id) { controls.setTool('select'); return; }
    controls.setTool('build', id);
    sound.play('click');
    if (BUILDING[id].kind === 'belt') ui.hint('Band: Maustaste beim Startfeld drücken und ziehen. R dreht die Ecke.');
  }

  on(root, 'click', (e) => {
    const t = e.target.closest('button, [data-act]');
    if (!t || !root.contains(t)) return;
    sound.resume();
    const sim = G.sim, d = t.dataset;
    if (t.closest('#ft-dcard') && d.d) { dialogFn?.(d.d); return; }
    if (d.t) {
      if (d.t === 'new') newGame(d.mode, d.notut === '1');
      if (d.t === 'continue') continueGame(d.mode);
      if (d.t === 'slots') slotsDialog(false);
      if (d.t === 'settings') settingsDialog(null);
      if (d.t === 'help') helpDialog(null);
      if (d.t === 'lib') location.hash = '';
      return;
    }
    if (d.tut) {
      if (d.tut === 'next') { if (TUTORIAL[tut]?.last) { stopTutorial(); set.tutorialDone = true; saveSet(); } else { tut++; tutBase(); renderTut(); } }
      if (d.tut === 'back') { tut = Math.max(0, tut - 1); tutBase(); renderTut(); }
      if (d.tut === 'skip') confirmBox('Einführung beenden?', 'Du kannst sie jederzeit im Menü unter «Einführung» wieder starten.', 'Beenden', () => { stopTutorial(); set.tutorialDone = true; saveSet(); });
      if (d.tut === 'show') showTarget(TUTORIAL[tut].show);
      if (d.tut === 'min') { tutMin = !tutMin; renderTut(); }
      return;
    }
    if (d.speed != null) { setSpeed(+d.speed); return; }
    if (d.open) { openModal(d.open); return; }
    if (d.tool) { toggleTool(d.tool); return; }
    if (d.cat) { panels.cat = d.cat; panels.renderBuild(); return; }
    if (d.build) { pickBuild(d.build); return; }
    if (d.recipe) { if (sim.setRecipe(controls.sel, d.recipe)) { sound.play('click'); panels.infoKey = ''; panels.renderInfo(controls.sel); } return; }
    if (d.filter != null) { sim.setFilter(controls.sel, +d.filter); panels.infoKey = ''; panels.renderInfo(controls.sel); return; }
    if (d.research) { const r = sim.startResearch(d.research); if (r.ok) { sound.play('click'); toast(`Forschung gestartet: ${esc(RES[d.research].name)}`); } else { sound.play('error'); toast(r.reason, 'bad'); } renderModal(); return; }
    if (d.mtab) { panels.marketTab = d.mtab; panels.market(); return; }
    if (d.sell != null) { const tt = +d.sell; const n = d.n === 'all' ? Math.floor(sim.stock[tt]) : 10; const v = sim.sellStock(tt, n); if (v > 0) { sound.play('coin'); toast(`Verkauft: +${fmt(v)} Cr`, 'good', 1800); } return; }
    if (d.accept) { const r = sim.acceptOffer(+d.accept); if (r.ok) { sound.play('click'); toast('Auftrag angenommen. Liefere die Ware an die Zentrale.', 'good'); } else if (r.reason) toast(r.reason, 'bad'); renderModal(); return; }
    if (d.deliver) { const n = sim.deliverFromStock(+d.deliver); if (n) sound.play('coin'); renderModal(); return; }
    if (d.cancel) { confirmBox('Auftrag aufgeben?', 'Bereits gelieferte Ware kommt zurück ins Lager.', 'Aufgeben', () => { sim.cancelContract(+d.cancel); renderModal(); }); return; }
    if (t.id === 'ft-bhide') { toggleBuild(); return; }
    const a = d.act;
    if (!a) return;
    if (a === 'rotate') { if (!controls.rotate()) toast('Wähle zuerst ein Gebäude oder ein Bauteil.'); }
    if (a === 'power') togglePower();
    if (a === 'cancel') controls.escape();
    if (a === 'close') controls.select(0);
    if (a === 'closemodal') closeModal();
    if (a === 'goals') { panels.goalsMin = !panels.goalsMin; set.goalsMin = panels.goalsMin; saveSet(); panels._goalsH = ''; panels.renderGoals(); }
    if (a === 'market') openModal('market');
    if (a === 'rcancel') confirmBox('Forschung abbrechen?', 'Geld und Produkte kommen vollständig zurück.', 'Abbrechen', () => { sim.cancelResearch(); renderModal(); });
    if (a === 'move' && controls.sel) { const en = sim.ents.get(controls.sel); controls.setTool('move'); if (en) { controls.moveId = en.id; controls.rot = en.r; ui.hint(`${en.def.name}: neuen Platz anklicken. R dreht, Esc bricht ab.`); } }
    if (a === 'demolish' && controls.sel) {
      // first press arms the button, the second one demolishes
      if (!t.classList.contains('armed')) { t.classList.add('armed'); t.lastChild.textContent = 'Wirklich abreissen?'; setTimeout(() => { if (t.isConnected) { t.classList.remove('armed'); panels.infoKey = ''; } }, 3000); return; }
      const r = sim.remove(controls.sel);
      if (r.ok) { sound.play('remove'); controls.select(0); if (r.refund) toast(`Abgerissen, ${fmt(r.refund)} Cr zurück`); } else toast(r.reason, 'bad');
    }
    if (a === 'ports') togglePorts();
    if (a === 'confirm') controls.confirmTouch();
  });
  on(root, 'change', (e) => {
    const t = e.target;
    if (t.dataset.sellmode != null) G.sim.sellMode[+t.dataset.sellmode] = +t.value;
    if (t.dataset.check) { set[t.dataset.check] = t.checked; saveSet(); }
  });
  on(root, 'input', (e) => {
    const t = e.target;
    if (t.dataset.range) {
      set[t.dataset.range] = +t.value; saveSet();
      if (t.dataset.range === 'vol') { sound.setVolume(set.vol); sound.play('click'); }
      if (t.dataset.range === 'amb') sound.setAmbience(set.amb);
      if (t.dataset.range === 'camSpeed') rcam.speed = set.camSpeed;
    }
  });
  on($('ft-modal'), 'pointerdown', (e) => { if (e.target === $('ft-modal')) closeModal(); });
  on($('ft-res'), 'click', () => openModal('research'));
  on($('ft-power'), 'click', () => togglePower());

  // ---------- loop ----------
  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const sim = G.sim;
    if (!sim || !world) return;
    const dlgOpen = !$('ft-dialog').hidden;
    const simSpeed = mode === 'title' ? 1 : dlgOpen ? 0 : speed;
    if (simSpeed > 0) {
      acc += dt * simSpeed;
      let n = 0;
      while (acc >= TICK && n < 12) { sim.step(TICK); acc -= TICK; n++; }
      if (n >= 12) acc = 0;
    }
    const alpha = simSpeed > 0 ? Math.min(1, acc / TICK) : 1;
    rcam.update(dt);
    world.setDay(sim.dayPhase, rcam.target, rcam.dist);
    world.update(dt, alpha, simSpeed, rcam);
    if (mode === 'play') {
      controls.update();
      drainEvents();
      if ((hudT -= dt) <= 0) { hudT = 0.1; hud(); }
      if ((infoT -= dt) <= 0) { infoT = 0.2; panels.renderInfo(controls.sel); }
      if ((goalsT -= dt) <= 0) { goalsT = 0.5; panels.renderGoals(); panels.liveBuild(); if (panels.buildSig && panels.buildSig.split(':')[1] !== String(sim.unlockB.size)) panels.renderBuild(); }
      if (modal && (modalT -= dt) <= 0) { modalT = modal === 'stats' ? 1.5 : 0.4; renderModal(); }
      // checked by the clock, so it reacts quickly even when the frame rate is low
      if (now - tutT >= 400) { tutT = now; checkTut(); }
      sound.setHum(simSpeed > 0 ? sim.activeCount / 25 : 0);
      if (set.autosave > 0) { saveT += dt; if (saveT >= set.autosave) { saveT = 0; writeSave(); } }
    } else { sim.events.length = 0; sound.setHum(0); }
    if (composer) { bloom.threshold = 3.2 - world.night * 2.2; composer.render(); } else renderer.render(world.scene, camera);
    frames++;
    if ((fpsT += dt) >= 0.5) {
      const el = $('ft-fps');
      el.hidden = !set.showFps || mode !== 'play';
      if (!el.hidden) el.textContent = `${Math.round(frames / fpsT)} FPS · ${renderer.info.render.calls} Draw Calls`;
      frames = 0; fpsT = 0;
    }
  }

  function resize() {
    if (!Q) return;
    const w = root.clientWidth || 640, h = root.clientHeight || 360;
    const pr = Math.min(window.devicePixelRatio || 1, Q.maxPr) * Q.pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
  }
  const ro = new ResizeObserver(() => { if (alive) resize(); });
  ro.observe(root);
  // panels start below the top bar, however many rows it needs on this screen
  const topBar = root.querySelector('.ft-top');
  const tro = new ResizeObserver(() => { if (alive) root.style.setProperty('--ft-top', Math.round(topBar.offsetTop + topBar.offsetHeight) + 'px'); });
  tro.observe(topBar);

  // ---------- start ----------
  function boot() {
    if (!alive) return;
    let sim = null, note = null;
    const order = set.lastMode === 'sandbox' ? ['sandbox', 'tycoon'] : ['tycoon', 'sandbox'];
    for (const m of order) {
      const meta = Save.latest(m);
      if (!meta) continue;
      const r = Save.loadSlot(m, meta.slot);
      if (r.sim) { sim = r.sim; note = r.note; G.fromSave = { mode: m, slot: meta.slot }; break; }
      note = r.error;
    }
    if (!sim) { sim = Sim.create('tycoon'); G.fromSave = null; }
    buildWorld(sim);
    focusHq(62);
    rcam.want.pitch = 0.62;
    rcam.snap();
    titleScreen();
    $('ft-loading').hidden = true;
    if (note) setTimeout(() => toast(note, 'bad', 6000), 300);
    raf = requestAnimationFrame(frame);
  }
  setTimeout(() => {
    try { boot(); }
    catch (err) {
      console.error(err);
      $('ft-loading').textContent = 'Factory Tycoon konnte nicht gestartet werden. Lade die Seite neu und versuch es nochmal.';
    }
  }, 30);

  // hooks for tests in the console
  const dev = { get sim() { return G.sim; }, get world() { return world; }, get controls() { return controls; }, rcam, camera, renderer, set, newGame, startPlay, writeSave, openModal, closeModal, setSpeed, titleScreen, get mode() { return mode; } };
  window.__factory = dev;

  return {
    unmount() {
      theme.release();
      writeSave();
      alive = false;
      cancelAnimationFrame(raf);
      ac.abort();
      cac?.abort();
      ro.disconnect();
      tro.disconnect();
      sound.close();
      controls?.dispose();
      world?.dispose();
      composer?.dispose?.();
      renderer.dispose();
      renderer.forceContextLoss();
      style.remove();
      root.innerHTML = '';
      root.classList.remove('ft', 'tut-on');
      if (window.__factory === dev) delete window.__factory;
    },
  };
}
