// Integritätsprüfung der Bibliotheken von fremden Servern (SW-16): Three.js von jsDelivr und das
// Firebase-SDK von gstatic. Der Browser lädt ein Modul nur, wenn sein Inhalt genau zum Hash in der
// Import-Map passt ("integrity"). So fällt auf, wenn eine Datei auf dem fremden Server verändert wird.
//
//   node tools/sri.mjs --check   lädt die Dateien und vergleicht sie mit den eingetragenen Hashes
//   node tools/sri.mjs --write   lädt die Dateien und trägt die Hashes in die Import-Maps ein
//
// Das Skript lädt die Dateien (etwa 3 MB) von cdn.jsdelivr.net und www.gstatic.com herunter.
// Nach --write: Seite lokal öffnen (alle Spiele mit 3D, Anmeldung, Online) und erst dann veröffentlichen.
// Danach muss der CSP-Hash der Import-Map neu stimmen: node tools/csp-hash.mjs --fix
// Ältere Browser ohne Unterstützung für "integrity" in Import-Maps ignorieren den Eintrag.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
const FIREBASE = '13.5.0';
// welche Module jede Seite von fremden Servern lädt
const PAGES = {
  'index.html': {
    three: '0.160.0',
    addons: ['objects/Reflector.js', 'objects/Sky.js', 'postprocessing/EffectComposer.js', 'postprocessing/OutputPass.js', 'postprocessing/Pass.js', 'postprocessing/RenderPass.js', 'postprocessing/SMAAPass.js', 'postprocessing/ShaderPass.js', 'postprocessing/UnrealBloomPass.js', 'shaders/FXAAShader.js', 'utils/BufferGeometryUtils.js', 'shaders/CopyShader.js', 'shaders/OutputShader.js', 'shaders/SMAAShader.js', 'shaders/LuminosityHighPassShader.js', 'postprocessing/MaskPass.js'],
    firebase: ['app', 'auth', 'firestore', 'database'],
  },
  'games/pcstore/index.html': {
    three: '0.170.0',
    addons: ['environments/RoomEnvironment.js', 'geometries/RoundedBoxGeometry.js', 'utils/BufferGeometryUtils.js'],
    firebase: [],
  },
};
const sha = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return 'sha384-' + createHash('sha384').update(Buffer.from(await r.arrayBuffer())).digest('base64');
};
const mode = process.argv.includes('--write') ? 'write' : process.argv.includes('--check') ? 'check' : '';
if (!mode) { console.log('node tools/sri.mjs --check | --write'); process.exit(0); }
let bad = 0;
for (const [file, p] of Object.entries(PAGES)) {
  const url = new URL(file, root);
  let html = readFileSync(url, 'utf8');
  const m = /<script type="importmap">\s*([\s\S]*?)\s*<\/script>/.exec(html);
  const map = JSON.parse(m[1]);
  const base = `https://cdn.jsdelivr.net/npm/three@${p.three}/`;
  const urls = [`${base}build/three.module.js`, ...p.addons.map((a) => `${base}examples/jsm/${a}`), ...p.firebase.map((n) => `https://www.gstatic.com/firebasejs/${FIREBASE}/firebase-${n}.js`)];
  const integrity = {};
  for (const u of urls) integrity[u] = await sha(u);
  if (mode === 'check') {
    for (const u of urls) if (map.integrity?.[u] !== integrity[u]) { bad++; console.log(`${file}: ${u} ${map.integrity?.[u] ? 'weicht ab' : 'fehlt'}`); }
  } else {
    map.integrity = integrity;
    html = html.replace(m[1], JSON.stringify(map));
    writeFileSync(url, html);
    console.log(`${file}: ${urls.length} Hashes eingetragen`);
  }
}
if (mode === 'check') console.log(bad ? `${bad} Abweichungen` : 'alles in Ordnung');
process.exit(bad ? 1 : 0);
