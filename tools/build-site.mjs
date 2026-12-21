// Baut ein Bereitstellungs-Artefakt nur aus den Dateien, die die Seite braucht (Positivliste,
// SW-16). Tests, Server, Dokumentation, Regeln und Werkzeuge kommen nicht hinein.
//   node tools/build-site.mjs            -> Ordner dist/ (wird vorher geleert)
//   node tools/build-site.mjs --list     -> zeigt nur, was ausgeliefert würde
// Heute veröffentlicht GitHub Pages den ganzen Branch. Wer stattdessen nur dist/ ausliefern will,
// stellt Pages auf "GitHub Actions" um und nutzt die Vorlage docs/pages-workflow.yml (siehe
// docs/sicherheit.md, SW-16). Das ist eine eigene Entscheidung des Betreibers.
import { readdirSync, statSync, mkdirSync, copyFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join, relative, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'dist');
// was ausgeliefert wird: einzelne Dateien und ganze Ordner
const FILES = ['index.html', 'favicon.svg', 'firebase-config.js', '.nojekyll'];
const DIRS = ['portal', 'shared', 'games', 'img'];
const TYPES = /\.(html|js|css|svg|jpg|png|webp|json|woff2?)$/i;

const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = [...FILES.map((f) => join(root, f)).filter((f) => existsSync(f)), ...DIRS.flatMap((d) => walk(join(root, d)))]
  .filter((f) => f.endsWith('.nojekyll') || TYPES.test(f)
    || (relative(root,f).split(sep).join('/').startsWith('portal/einsatz/') && /(\.ttf|\.mp3|-OFL\.txt)$/i.test(f)));

// jede Datei, die eine Seite oder ein Modul mit relativem Pfad lädt, muss dabei sein
const have = new Set(files.map((f) => relative(root, f).split(sep).join('/')));
const missing = [];
for (const f of files.filter((x) => /\.(html|js)$/.test(x))) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/(?:from|import\()\s*['"](\.{1,2}\/[^'"]+\.js)['"]/g)) {
    const target = relative(root, join(dirname(f), m[1])).split(sep).join('/');
    if (!have.has(target)) missing.push(`${relative(root, f)} -> ${m[1]}`);
  }
}
if (missing.length) { console.error('Fehlende Dateien:\n  ' + missing.join('\n  ')); process.exit(1); }

if (process.argv.includes('--list')) {
  for (const f of files) console.log(relative(root, f));
  console.log(`\n${files.length} Dateien`);
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
for (const f of files) {
  const to = join(out, relative(root, f));
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(f, to);
}
console.log(`${files.length} Dateien nach dist/ kopiert`);
