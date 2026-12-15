// Integritätsprüfung der Bibliotheken von fremden Servern (SW-16): Three.js von jsDelivr und das
// Firebase-SDK von gstatic. Für jede Datei steht ein Fingerabdruck (SHA-384) in der Import-Map der
// Seite ("integrity"). Der Browser führt ein Modul nur aus, wenn sein Inhalt genau dazu passt. So fällt
// auf, wenn eine Datei auf dem fremden Server verändert wird.
//
//   node tools/sri.mjs --check   lädt die Dateien und vergleicht sie mit den eingetragenen Fingerabdrücken
//   node tools/sri.mjs --write   lädt die Dateien, trägt die Fingerabdrücke ein und passt den CSP-Hash an
//
// Welche Dateien nötig sind, sucht das Skript selbst zusammen: Three.js aus der Import-Map jeder Seite,
// die Zusatzteile ("three/addons/…") aus dem Code, die Firebase-Module aus shared/backend.js und alles,
// was diese Dateien ihrerseits laden. Nach einem Versionswechsel genügt also --write; danach die Seite
// lokal prüfen (3D-Spiele, Anmeldung, PC Store) und erst dann veröffentlichen.
// Das Skript lädt die Dateien (rund 4 MB) von cdn.jsdelivr.net und www.gstatic.com herunter.
// Browser ohne Unterstützung für "integrity" in Import-Maps ignorieren den Eintrag.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const mode = process.argv.includes('--write') ? 'write' : process.argv.includes('--check') ? 'check' : '';
if (!mode) { console.log('node tools/sri.mjs --check | --write'); process.exit(0); }

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const ALLOWED = ['https://cdn.jsdelivr.net/npm/three@', 'https://www.gstatic.com/firebasejs/'];
// import … from '…', export … from '…', import '…', import('…'); nicht das Wort in einem Text ("import")
const IMPORTS = /(?<![\w$.'"`])(?:import|export)\s*(?:[\w$*{}\s,]+?\s*from\s*)?["']([^"'\n]+)["']|(?<![\w$.'"`])import\s*\(\s*["']([^"'\n]+)["']\s*\)/g;
const specifiers = (code) => [...code.matchAll(IMPORTS)].map((m) => m[1] || m[2]);

// Der PC Store läuft in einem eigenen Rahmen mit eigener Import-Map: alles, was games/pcstore/boot.js
// lädt. Alles andere unter portal/, shared/ und games/ gehört zur Hauptseite.
const walk = (dir) => readdirSync(new URL(`${dir}/`, root), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(`${dir}/${e.name}`)) : /\.m?js$/.test(e.name) ? [`${dir}/${e.name}`] : []);
const localClosure = (start) => {
  const seen = new Set();
  const visit = (path) => {
    if (seen.has(path)) return;
    let code;
    try { code = read(path); } catch { return; }
    seen.add(path);
    for (const s of specifiers(code)) if (s.startsWith('.')) visit(new URL(s.split('?')[0], new URL(path, root)).href.slice(root.href.length));
  };
  visit(start);
  return seen;
};
const pcstore = localClosure('games/pcstore/boot.js');
const PAGES = [
  { file: 'index.html', code: ['portal', 'shared', 'games'].flatMap(walk).filter((f) => !pcstore.has(f)) },
  { file: 'games/pcstore/index.html', code: [...pcstore] },
];

// die Firebase-Module, die shared/backend.js lädt
const backend = read('shared/backend.js');
const SDK = /const SDK = '([^']+)'/.exec(backend)?.[1];
const FIREBASE = /\[([^\]]*)\]\.map\(\(n\) => import\(`\$\{SDK\}firebase-\$\{n\}\.js`\)\)/.exec(backend)?.[1].match(/[a-z-]+/g);
if (!SDK || !FIREBASE) throw new Error('Firebase-Module in shared/backend.js nicht gefunden: tools/sri.mjs anpassen');

let bytes = 0;
const cache = new Map();
const load = async (url) => {
  if (!cache.has(url)) {
    if (!ALLOWED.some((a) => url.startsWith(a))) throw new Error(`unerwartete Adresse: ${url}`);
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    bytes += buf.length;
    cache.set(url, { hash: 'sha384-' + createHash('sha384').update(buf).digest('base64'), code: buf.toString('utf8') });
  }
  return cache.get(url);
};

// erst alles laden und berechnen, dann schreiben: bei einem Fehler bleibt jede Datei unverändert
const results = [];
for (const page of PAGES) {
  const html = read(page.file);
  const m = /<script type="importmap">\s*([\s\S]*?)\s*<\/script>/.exec(html);
  if (!m) throw new Error(`${page.file}: keine Import-Map`);
  const map = JSON.parse(m[1]);
  const three = map.imports?.three, addons = map.imports?.['three/addons/'];
  const resolve = (s, from) => {
    if (s === 'three') return three;
    if (s.startsWith('three/addons/')) return addons + s.slice('three/addons/'.length);
    if (/^(\.{0,2}\/|https:\/\/)/.test(s)) return new URL(s, from).href;
    return null; // ein Name ohne Eintrag in der Import-Map kann kein echtes Modul sein (nur Text)
  };
  // was der Code der Seite von fremden Servern lädt …
  const todo = [];
  for (const f of page.code) for (const s of specifiers(read(f))) if (s === 'three' || s.startsWith('three/addons/')) todo.push(resolve(s));
  if (page.code.includes('shared/backend.js')) todo.push(...FIREBASE.map((n) => `${SDK}firebase-${n}.js`));
  // … und alles, was diese Dateien ihrerseits laden
  const want = {};
  while (todo.length) {
    const url = todo.pop();
    if (want[url]) continue;
    const { hash, code } = await load(url);
    want[url] = hash;
    for (const s of specifiers(code)) { const u = resolve(s, url); if (u) todo.push(u); }
  }
  results.push({ page, html, m, map, want: Object.fromEntries(Object.keys(want).sort().map((u) => [u, want[u]])) });
}

let bad = 0;
for (const { page, html, m, map, want } of results) {
  const urls = Object.keys(want);
  const count = (p) => urls.filter((u) => u.startsWith(p)).length;
  console.log(`${page.file}: ${urls.length} Dateien (Three.js ${count(ALLOWED[0])}, Firebase ${count(ALLOWED[1])})`);
  if (mode === 'check') {
    const have = map.integrity || {};
    for (const u of urls) if (have[u] !== want[u]) { bad++; console.log(`  ${have[u] ? 'weicht ab' : 'fehlt'}: ${u}`); }
    for (const u of Object.keys(have)) if (!want[u]) console.log(`  nicht mehr gebraucht: ${u}`);
  } else {
    map.integrity = want;
    const json = m[1].includes('\n') ? JSON.stringify(map, null, 2) : JSON.stringify(map);
    writeFileSync(new URL(page.file, root), html.replace(m[1], () => json));
  }
}
console.log(`${(bytes / 1e6).toFixed(1)} MB geladen`);
// Der CSP-Hash der Import-Map muss danach wieder stimmen, sonst blockiert der Browser die ganze Import-Map.
const csp = [fileURLToPath(new URL('csp-hash.mjs', import.meta.url)), ...(mode === 'write' ? ['--fix'] : [])];
try { execFileSync(process.execPath, csp, { stdio: 'inherit' }); } catch { bad++; }
if (mode === 'check') console.log(bad ? `${bad} Abweichungen` : 'alles in Ordnung');
process.exit(bad ? 1 : 0);
