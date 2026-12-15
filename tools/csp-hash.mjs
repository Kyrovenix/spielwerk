// Prüft die Content-Security-Policy der beiden Einstiegsseiten: Der Hash in der CSP muss genau zur
// Import-Map der Seite passen, sonst lädt der Browser die 3D-Bibliothek nicht.
//   node tools/csp-hash.mjs          zeigt den Stand
//   node tools/csp-hash.mjs --fix    trägt die passenden Hashes ein
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);
let bad = 0;
for (const file of ['index.html', 'games/pcstore/index.html']) {
  const url = new URL(file, root);
  let html = readFileSync(url, 'utf8');
  const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  if (!map) { console.log(`${file}: keine Import-Map`); continue; }
  const want = `'sha256-${createHash('sha256').update(map[1], 'utf8').digest('base64')}'`;
  const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html);
  const have = csp?.[1].match(/'sha256-[A-Za-z0-9+/=]+'/)?.[0];
  if (have === want) { console.log(`${file}: in Ordnung`); continue; }
  bad++;
  console.log(`${file}: Hash passt nicht (${have || 'keiner'} statt ${want})`);
  if (process.argv.includes('--fix') && csp && have) { html = html.replace(have, want); writeFileSync(url, html); console.log('  korrigiert'); }
}
process.exit(bad && !process.argv.includes('--fix') ? 1 : 0);
