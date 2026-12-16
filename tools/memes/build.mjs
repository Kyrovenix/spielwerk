// Builds the template collection of Meme Area from tools/memes/sources.json:
//   1. reads the license data of every file from Wikimedia Commons (nothing is typed in by hand)
//   2. refuses files that are not free (PD valid in Switzerland, CC0, CC BY, CC BY-SA), AI images
//      and files tagged with personality rights
//   3. downloads a 960 px version once (cache: tools/memes/.cache, not in Git)
//   4. converts it with ffmpeg to WebP (680 px on the long side; animations as a film strip)
//   5. writes games/memearea/data/catalog.json and the source list docs/memearea-vorlagen.md
//
//   node tools/memes/build.mjs            build what is missing
//   node tools/memes/build.mjs --check    only check the sources (still there, license unchanged)
//   node tools/memes/build.mjs --force    convert everything again
//   node tools/memes/build.mjs --only c0001,c0002
//
// Needs Node 20+ and ffmpeg/ffprobe on the PATH. Adding a template: a new line in sources.json
// ({"id":"c0364","s":"<file name on Commons>","c":["animals"],"n":["Deutsch","English"]}), then run this.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { byTitles, problems, licenseOf, commonsPage, UA } from './commons.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = join(ROOT, 'games', 'memearea', 'tpl');
const CATALOG = join(ROOT, 'games', 'memearea', 'data', 'catalog.json');
const DOC = join(ROOT, 'docs', 'memearea-vorlagen.md');
const CACHE = join(HERE, '.cache');
const CATS = ['classic', 'animals', 'reactions', 'internet', 'art', 'sport', 'gaming', 'streamer', 'spongebob', 'gif'];
const CAT_DE = { classic: 'Meme-Klassiker', animals: 'Tiere', reactions: 'Reaktionen', internet: 'Internet & Alltag', art: 'Kunst', sport: 'Sport', gaming: 'Gaming', streamer: 'Streamer', spongebob: 'SpongeBob', gif: 'Animiert' };
const LONG = 680; // long side of a static template
const ANIM_LONG = 360; // long side of one frame of an animation
const MAX_FRAMES = 40;

const args = process.argv.slice(2);
const CHECK = args.includes('--check');
const FORCE = args.includes('--force');
const ONLY = (() => { const i = args.indexOf('--only'); return i >= 0 ? new Set(String(args[i + 1] || '').split(',')) : null; })();

const src = JSON.parse(readFileSync(join(HERE, 'sources.json'), 'utf8'));
const list = src.t;
// the list itself: ids unique, categories known, names in both languages
{
  const seen = new Set(), seenS = new Set();
  for (const e of list) {
    if (!/^[cg]\d{4}$/.test(e.id)) throw new Error(`id ${e.id}: expected c0000 (picture) or g0000 (animation)`);
    if (seen.has(e.id)) throw new Error(`id ${e.id} twice`);
    if (seenS.has(e.s)) throw new Error(`file ${e.s} twice`);
    seen.add(e.id); seenS.add(e.s);
    if (!Array.isArray(e.c) || !e.c.length || e.c.some((c) => !CATS.includes(c))) throw new Error(`${e.id}: categories ${e.c}`);
    if (!Array.isArray(e.n) || e.n.length !== 2 || e.n.some((n) => !n || n.length > 60)) throw new Error(`${e.id}: names`);
  }
}

// the author as Commons shows it, without wiki talk links, signatures and user prefixes
// (sources.json may name the author explicitly with "a" where the page has a whole sentence)
function cleanAuthor(s) {
  const t = String(s || '').replace(/\(\s*talk[^)]*\)/gi, '').replace(/\d{1,2}:\d{2}, \d{1,2} \w+ \d{4} \(UTC\)/g, '')
    .replace(/\b(en:)?User:/gi, '').replace(/^Own work$/i, '').replace(/\s+/g, ' ').trim();
  return /^https?:/.test(t) ? '' : t;
}

console.log(`${list.length} sources, reading license data from Commons …`);
const meta = await byTitles(list.map((e) => `File:${e.s}`), { thumb: 960 });
const bad = [];
for (const e of list) {
  const x = meta.get(`File:${e.s}`);
  const p = problems(x);
  // CC BY and CC BY-SA need a name to credit
  if (!p.length && /^by/.test(licenseOf(x).code) && !e.a && !cleanAuthor(x.artist) && !cleanAuthor(x.credit)) p.push('no author for an attribution license');
  if (p.length) bad.push(`${e.id} ${e.s}: ${p.join(', ')}`);
}
if (bad.length) console.log(`\nNot usable (${bad.length}):\n  ${bad.join('\n  ')}\n`);
if (CHECK) { console.log(bad.length ? 'check: problems found' : 'check: all sources fine'); process.exit(bad.length ? 1 : 0); }

mkdirSync(CACHE, { recursive: true });
mkdirSync(OUT, { recursive: true });
// the catalog of the last run: frames of animations that are already converted
const prevCat = existsSync(CATALOG) ? new Map((JSON.parse(readFileSync(CATALOG, 'utf8')).t || []).map((e) => [e.id, e])) : new Map();

// Wikimedia serves thumbnails only in standard widths (https://w.wiki/GHai) and limits downloads of
// original files: a thumbnail URL of a standard width, built like the ones the API returns
const STEPS = [330, 500, 960, 1280];
function stdThumb(x, width) {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/(.+)$/.exec(x.url || '');
  if (!m) return null;
  const tail = /\.tiff?$/i.test(m[3]) ? '.jpg' : '';
  return `${m[1]}/thumb/${m[2]}/${m[3]}/${width}px-${m[3]}${tail}`;
}
// the URLs to try for a file, best first
function sources(x, want) {
  const out = [];
  if (x.w > want && x.thumb && /\/thumb\//.test(x.thumb)) out.push(x.thumb);
  else {
    out.push(x.url); // the original (often refused, see above)
    const step = [...STEPS].reverse().find((s) => s < x.w);
    if (step) out.push(stdThumb(x, step));
  }
  return out.filter(Boolean);
}
async function download(urls, file) {
  if (existsSync(file) && statSync(file).size > 1000) return;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  for (const url of urls) {
    const original = !/\/thumb\//.test(url);
    for (let i = 0; i < (original ? 1 : 6); i++) {
      await wait(600); // Wikimedia asks for calm clients
      let r;
      try { r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) }); } catch { await wait(5000 * (i + 1)); continue; }
      // too many requests: wait as long as the server asks (or longer each time); an original: next URL
      if (r.status === 429 || r.status >= 500) { if (!original) await wait(Math.max(+r.headers.get('retry-after') || 0, 10 * (i + 1)) * 1000); continue; }
      if (!r.ok) break;
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return;
    }
  }
  throw new Error(`download failed ${urls[0]}`);
}

const fit = (w, h, long) => { const k = Math.min(1, long / Math.max(w, h)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))]; };
const ffmpeg = (a) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: ['ignore', 'ignore', 'pipe'] });
function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames,width,height:format=duration', '-of', 'json', file]).toString();
  const j = JSON.parse(out);
  return { frames: +j.streams?.[0]?.nb_read_frames || 1, w: +j.streams?.[0]?.width, h: +j.streams?.[0]?.height, dur: +j.format?.duration || 0 };
}

const cat = [];
const failed = [];
let n = 0;
for (const e of list) {
  try {
  const x = meta.get(`File:${e.s}`);
  if (problems(x).length || bad.some((b) => b.startsWith(`${e.id} `))) continue;
  const lic = licenseOf(x);
  const file = join(OUT, `${e.id}.webp`);
  const anim = e.id.startsWith('g');
  const entry = { id: e.id, f: `${e.id}.webp`, w: 0, h: 0, c: e.c, n: e.n, a: (e.a || cleanAuthor(x.artist) || cleanAuthor(x.credit)).slice(0, 80) || 'unbekannt', l: lic.code, s: e.s };
  const todo = FORCE || !existsSync(file) || (ONLY && ONLY.has(e.id)) || (anim && !(prevCat.get(e.id)?.an?.n > 1));
  const ext = (x.mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const raw = join(CACHE, `${e.id}.${anim ? 'gif' : ext}`);
  if (anim) {
    if (todo) {
      // animations: the original GIF (Commons does not scale animated GIFs reliably)
      await download(sources(x, 1e9).concat(stdThumb(x, 500) || []), raw);
      const p = probe(raw);
      if (p.frames < 2) throw new Error('the downloaded GIF has only one frame (Commons gave a still preview)');
      const frames = Math.min(MAX_FRAMES, p.frames);
      const dur = p.dur > 0 ? p.dur : p.frames / 10;
      const fps = frames / dur;
      const [fw, fh] = fit(p.w, p.h, ANIM_LONG);
      const cols = Math.min(frames, Math.max(1, Math.floor(4096 / fw)));
      const rows = Math.ceil(frames / cols);
      ffmpeg(['-i', raw, '-vf', `fps=${fps.toFixed(4)},scale=${fw}:${fh}:flags=lanczos,tile=${cols}x${rows}`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '72', '-compression_level', '6', file]);
      entry.an = { n: frames, cols, d: Math.max(40, Math.round(dur * 1000 / frames / 10) * 10) };
      entry.w = fw; entry.h = fh;
      n++;
    } else {
      entry.an = prevCat.get(e.id).an;
      const p = probe(file);
      entry.w = Math.round(p.w / entry.an.cols); entry.h = Math.round(p.h / Math.ceil(entry.an.n / entry.an.cols));
    }
  } else {
    if (todo) {
      await download(sources(x, 960), raw);
      const p = probe(raw);
      const [w, h] = fit(p.w, p.h, LONG);
      ffmpeg(['-i', raw, '-vf', `scale=${w}:${h}:flags=lanczos`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '74', '-compression_level', '6', '-metadata', `comment=${e.s}`, file]);
      n++;
      if (n % 25 === 0) console.log(`  ${n} converted`);
    }
    const p = probe(file);
    entry.w = p.w; entry.h = p.h;
  }
  entry.meta = { lic: x.licenseShort, licUrl: x.licenseUrl, page: x.page || commonsPage(`File:${e.s}`) };
  cat.push(entry);
  } catch (err) {
    // one file that cannot be fetched now does not stop the others; it stays as it was
    failed.push(`${e.id}: ${err.message}`);
    const old = join(OUT, `${e.id}.webp`);
    if (existsSync(old)) failed.push(`  (kept the existing ${e.id}.webp, but it is left out of this catalog)`);
  }
}
if (failed.length) console.log(`\nFailed (${failed.length}), run again later:\n  ${failed.join('\n  ')}`);

// pictures that are not in the list any more
const keep = new Set(cat.map((e) => e.f));
for (const f of failed.length ? [] : readdirSync(OUT)) {
  if ((/^[cg]\d{4}\.webp$/.test(f) && !keep.has(f)) || /^[cg]\d{4}\.webp\.json$/.test(f)) { unlinkSync(join(OUT, f)); console.log('removed', f); }
}

// catalog for the game (without the meta data of the documentation)
const tpl = cat.map(({ meta: _m, ...rest }) => rest);
writeFileSync(CATALOG, `{"v":2,"t":[\n${tpl.map((e) => JSON.stringify(e)).join(',\n')}\n]}\n`);

// documentation: every template with author, license and source
const bytes = cat.reduce((s, e) => s + statSync(join(OUT, e.f)).size, 0);
const counts = Object.fromEntries(CATS.map((c) => [c, cat.filter((e) => e.c.includes(c) || (c === 'gif' && e.an)).length]));
const esc = (s) => String(s).replace(/\|/g, '\\|');
const doc = [
  '# Meme Area: Vorlagen und Lizenzen',
  '',
  '_Diese Datei wird von `node tools/memes/build.mjs` erzeugt. Nicht von Hand ändern: Änderungen gehören in `tools/memes/sources.json`._',
  '',
  `Alle ${cat.length} mitgelieferten Vorlagen stammen von Wikimedia Commons und stehen unter einer freien Lizenz (gemeinfrei, CC0, CC BY oder CC BY-SA). Die Angaben zu Urheber und Lizenz liest das Werkzeug von der jeweiligen Dateiseite; nichts davon ist von Hand eingetragen. Gemeinfrei gilt nur, wenn es auch in der Schweiz gilt (Urheber seit über 70 Jahren tot, vom Urheber freigegeben oder Werk der US-Bundesregierung). KI-generierte Bilder und Dateien mit Hinweis auf Persönlichkeitsrechte werden abgelehnt.`,
  '',
  `- Statische Bilder: ${cat.filter((e) => !e.an).length}, animiert: ${cat.filter((e) => e.an).length}`,
  `- Speicherplatz im Repo: ${(bytes / 1048576).toFixed(1)} MB (WebP, ${LONG} px an der langen Seite)`,
  `- Nach Kategorie: ${CATS.filter((c) => counts[c]).map((c) => `${CAT_DE[c]} ${counts[c]}`).join(', ')}`,
  '',
  'Bei CC BY und CC BY-SA verlangt die Lizenz die Nennung von Urheber, Lizenz und Quelle. Das Spiel zeigt sie im Editor unter dem Bild, in der Liste «Quellen & Lizenzen» und beim Herunterladen (Nennung im Bild ist dort voreingestellt). Wer ein Meme mit einer CC-BY-SA-Vorlage weitergibt, gibt es unter derselben Lizenz weiter.',
  '',
  '| ID | Name | Kategorien | Urheber | Lizenz | Quelle |',
  '|---|---|---|---|---|---|',
  ...cat.map((e) => `| ${e.id} | ${esc(e.n[0])} | ${e.c.map((c) => CAT_DE[c]).join(', ')} | ${esc(e.a)} | ${e.meta.licUrl ? `[${esc(e.meta.lic)}](${e.meta.licUrl})` : esc(e.meta.lic)} | [Commons](${e.meta.page}) |`),
  '',
];
writeFileSync(DOC, doc.join('\n'));
console.log(`\n${cat.length} templates in the catalog (${n} converted now), ${(bytes / 1048576).toFixed(1)} MB, ${bad.length} refused.`);
