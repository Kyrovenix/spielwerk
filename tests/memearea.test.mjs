// Meme Area: Tests ohne Browser und ohne Firebase (Node 22+, keine Abhängigkeiten).
//   node tests/memearea.test.mjs
// Prüft die Vorlagen-Sammlung (Dateien, Lizenzen, Kategorien), die Auswahl der Vorlagen, die Punkte,
// den Wortfilter, das Netzformat, die Textebenen, die GIF-Kodierung, die Texte DE/EN und ob die
// Datenbankregeln zum Generator passen. Ganze Partien gegen Firebase: tests/rules/memearea.test.mjs.
import { readFileSync, existsSync, statSync, copyFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const mod = (p) => import(new URL(`../games/memearea/${p}`, import.meta.url).href);
const { pickRound, eligible, roundIds, pushRecent } = await mod('core/picker.js');
const { scoreRound, addUp, rank, winners } = await mod('core/scoring.js');
const { maskText, hasBad, nameBad } = await mod('core/filter.js');
const P = await mod('core/protocol.js');
const L = await mod('core/layers.js');
const S = await mod('core/settings.js');
const { encodeGif } = await mod('gif/encode.js');
const { decodeGif, sniffImage } = await mod('gif/decode.js');
const { DICTIONARIES } = await mod('i18n.js');
const { licenseInfo, creditLine } = await mod('data/catalog.js');

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log(`  ok    ${name}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e?.stack || e}`); }
}
const ok = (c, msg) => { if (!c) throw new Error(msg || 'assertion failed'); };
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'not equal'}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };

// ---------- the template collection ----------
const catalog = JSON.parse(readFileSync(join(root, 'games/memearea/data/catalog.json'), 'utf8'));
const T = catalog.t;
// size of a WebP picture from its header (VP8, VP8L or VP8X)
function webpSize(file) {
  const b = readFileSync(file);
  ok(b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP', `${file}: kein WebP`);
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  throw new Error(`${file}: unbekannter WebP-Typ ${kind}`);
}

test('Sammlung: Einträge vollständig, keine doppelten IDs, Dateien oder Quellen', () => {
  ok(T.length >= 300, `nur ${T.length} Vorlagen`);
  const ids = new Set(), files = new Set(), srcs = new Set();
  for (const e of T) {
    ok(/^[cg]\d{4}$/.test(e.id), `ID ${e.id}`);
    ok(!ids.has(e.id) && !files.has(e.f) && !srcs.has(e.s), `doppelt: ${e.id}`);
    ids.add(e.id); files.add(e.f); srcs.add(e.s);
    ok(Array.isArray(e.n) && e.n.length === 2 && e.n.every((x) => x && x.length <= 60), `${e.id}: Namen`);
    ok(e.c.length >= 1 && e.c.every((c) => S.CAT_IDS.includes(c)), `${e.id}: Kategorien ${e.c}`);
    ok(typeof e.s === 'string' && e.s.length > 4, `${e.id}: Quelle fehlt`);
    ok(!('o' in e), `${e.id}: gezeichnete Platzhalter gehören nicht in die Endversion`);
  }
});

test('Sammlung: jede Bilddatei existiert und hat die eingetragene Grösse', () => {
  let bytes = 0;
  for (const e of T) {
    const file = join(root, 'games/memearea/tpl', e.f);
    ok(existsSync(file), `${e.f} fehlt`);
    bytes += statSync(file).size;
    const [w, h] = webpSize(file);
    if (e.an) {
      const rows = Math.ceil(e.an.n / e.an.cols);
      ok(e.an.n >= 2 && e.an.cols >= 1 && e.an.d >= 20, `${e.id}: Animation ${JSON.stringify(e.an)}`);
      ok(Math.abs(w / e.an.cols - e.w) <= 1 && Math.abs(h / rows - e.h) <= 1, `${e.id}: Filmstreifen ${w}x${h} passt nicht zu ${e.w}x${e.h}`);
    } else ok(w === e.w && h === e.h, `${e.id}: ${w}x${h} statt ${e.w}x${e.h}`);
    ok(Math.max(e.w, e.h) <= 680, `${e.id}: zu gross`);
  }
  ok(bytes < 30 * 1048576, `Sammlung ${Math.round(bytes / 1048576)} MB`);
});

test('Sammlung: nur freie Lizenzen, bei CC BY und CC BY-SA mit Urheber', () => {
  for (const e of T) {
    ok(/^(pd|cc0|by-\d\.\d(-[a-z]{2})?|by-sa-\d\.\d(-[a-z]{2})?)$/.test(e.l), `${e.id}: Lizenz ${e.l}`);
    const lic = licenseInfo(e.l, 'de');
    if (/^by/.test(e.l)) {
      ok(lic.attribution && /^https:\/\/creativecommons\.org\/licenses\//.test(lic.url), `${e.id}: Lizenzlink`);
      ok(e.a && e.a !== 'unbekannt', `${e.id}: Urheber fehlt`);
      ok(creditLine(e, 'de').includes(e.a.slice(0, 20)), `${e.id}: Quellenangabe`);
    }
  }
});

test('Sammlung: Werkzeug und Quellenliste passen zum Katalog', () => {
  const src = JSON.parse(readFileSync(join(root, 'tools/memes/sources.json'), 'utf8')).t;
  const byId = new Map(src.map((e) => [e.id, e]));
  for (const e of T) { const s = byId.get(e.id); ok(s && s.s === e.s, `${e.id}: nicht in sources.json`); }
  const doc = readFileSync(join(root, 'docs/memearea-vorlagen.md'), 'utf8');
  for (const e of T) ok(doc.includes(`| ${e.id} |`), `${e.id}: fehlt in docs/memearea-vorlagen.md`);
});

// ---------- picking templates ----------
const CAT = Array.from({ length: 40 }, (_, i) => ({ id: `t${i}`, c: [['animals', 'classic', 'sport', 'gaming'][i % 4]], an: i % 8 === 0 }));
const eff = (o = {}) => ({ ...S.effective({ ...S.DEFAULTS, ...o }, 4), ...o.eff });

test('Auswahl: jeder Spieler bekommt andere Vorlagen, Rerolls ohne Wiederholung', () => {
  const r = pickRound({ catalog: CAT, eff: eff(), seats: ['0', '1', '2', '3'], perSeat: 3, seed: 'a' });
  const all = Object.values(r.as).flat();
  eq(all.length, 12, 'Anzahl');
  eq(new Set(all).size, 12, 'alle verschieden');
});

test('Auswahl: keine Wiederholung in der Partie, bis der Vorrat aufgebraucht ist', () => {
  let used = [];
  const seen = new Set();
  for (let n = 1; n <= 3; n++) {
    const r = pickRound({ catalog: CAT, eff: eff(), seats: ['0', '1', '2'], perSeat: 3, used, seed: `b${n}` });
    for (const id of roundIds(r.as)) { ok(!seen.has(id), `Runde ${n}: ${id} schon gezeigt`); seen.add(id); }
    used = [...used, ...roundIds(r.as)];
  }
  const r = pickRound({ catalog: CAT.slice(0, 6), eff: eff(), seats: ['0', '1', '2'], perSeat: 3, used: CAT.slice(0, 6).map((t) => t.id), seed: 'c' });
  ok(r.reset && Object.values(r.as).every((q) => q.length >= 1), 'kleiner Vorrat: wird zurückgesetzt, alle bekommen etwas');
});

test('Auswahl: Kategorien und GIFs werden beachtet', () => {
  const r = pickRound({ catalog: CAT, eff: eff({ cats: ['sport'], gif: false }), seats: ['0', '1'], perSeat: 2, seed: 'd' });
  for (const id of Object.values(r.as).flat()) { const t = CAT.find((x) => x.id === id); ok(t.c.includes('sport') && !t.an, `${id} passt nicht`); }
  const g = pickRound({ catalog: CAT, eff: eff({ mode: 'gif' }), seats: ['0', '1'], perSeat: 1, seed: 'e' });
  ok(Object.values(g.as).flat().every((id) => CAT.find((x) => x.id === id).an), 'GIF Battle: nur animierte');
});

test('Auswahl: Same Meme gibt allen dieselbe Vorlage', () => {
  const r = pickRound({ catalog: CAT, eff: eff({ mode: 'same' }), seats: ['0', '1', '2'], perSeat: 1, seed: 'f' });
  ok(new Set(Object.values(r.as).map((q) => q[0])).size === 1, 'gleich');
});

test('Auswahl: kürzlich gesehene Vorlagen kommen seltener', () => {
  const recent = pushRecent([], CAT.slice(0, 20).map((t) => t.id));
  let fromRecent = 0;
  for (let i = 0; i < 200; i++) {
    const r = pickRound({ catalog: CAT, eff: eff({ cats: S.CAT_IDS }), seats: ['0'], perSeat: 1, recent, seed: `g${i}` });
    if (recent.includes(r.as['0'][0])) fromRecent++;
  }
  ok(fromRecent < 60, `${fromRecent} von 200 aus dem Verlauf (erwartet deutlich unter der Hälfte)`);
});

test('Auswahl: bekannte Templates nur mit Einstellung, gemischt oder nur bekannte', () => {
  const ext = Array.from({ length: 8 }, (_, i) => ({ id: `x_${'A'.repeat(19)}${i}`, c: ['classic'], x: true }));
  const cat = [...CAT, ...ext];
  const ids = (xt) => Object.values(pickRound({ catalog: cat, eff: { ...eff(), xt }, seats: ['0', '1', '2'], perSeat: 2, seed: `h${xt}` }).as).flat();
  ok(ids(0).every((id) => !id.startsWith('x_')), 'aus: keine');
  ok(ids(2).every((id) => id.startsWith('x_')), 'nur bekannte');
  ok(eligible(cat, { ...eff(), xt: 0 }).every((t) => !t.x), 'eligible ohne');
  ok(eligible(ext.map((t) => ({ ...t, c: ['sport'] })).concat(CAT), { ...eff({ cats: ['classic'] }), xt: 2 }).every((t) => !t.x), 'nur bekannte, aber keine passt: freie');
});

// ---------- points ----------
test('Punkte: +1000, −1000, neutral, fehlende Stimme zählt neutral', () => {
  const r = scoreRound({ ord: ['0', '1', '2'], pl: ['0', '1', '2'], votes: { 0: { 1: 1, 2: 1 }, 1: { 0: -1, 2: -1 }, 2: { 0: 0 } } });
  eq(r.memes.map((m) => m.pts), [1000, -1000, 0], 'Punkte');
  eq(r.memes[2].missing, 1, 'fehlende Stimme');
  eq(r.players['1'].total, -1000, 'negative Punkte möglich');
});
test('Punkte: eigene Stimme zählt nicht, Meme Buddy bekommt die Hälfte', () => {
  const r = scoreRound({ ord: ['0', '1', '2'], pl: ['0', '1', '2'], votes: { 0: { 0: -1, 1: 1, 2: 1 }, 1: {}, 2: {} }, bud: { 2: 0, 0: 0 }, budOn: true });
  eq(r.memes[0].raw, 1000, 'die eigene Stimme (−1) wird ignoriert');
  eq(r.players['2'].buddy, 500, 'Buddy: Hälfte');
  eq(r.players['0'].buddy, 0, 'auf das eigene Meme kein Buddy');
  eq(r.memes[0].pts, 1010, 'Meme +10 je Buddy');
});
test('Punkte: Summe über Runden, geteilte Plätze', () => {
  const t = addUp([{ players: { 0: { total: 500 }, 1: { total: 0 } } }, { players: { 0: { total: -500 }, 1: { total: 0 }, 2: { total: 1000 } } }]);
  eq(t, { 0: 0, 1: 0, 2: 1000 }, 'Summe');
  const rk = rank([{ seat: '0', total: 0 }, { seat: '1', total: 0 }, { seat: '2', total: 1000 }]);
  eq(rk.map((r) => r.rank), [1, 2, 2], 'Plätze 1, 2, 2');
  eq(winners(rank([{ seat: '0', total: 3 }, { seat: '1', total: 3 }])).length, 2, 'Gleichstand: zwei Sieger');
});

// ---------- word filter ----------
test('Filter: grobe Wörter werden je nach Familienfilter maskiert, auch verkleidet', () => {
  ok(maskText('so ein Scheiss', true).includes('★'), 'Familienfilter an');
  ok(!maskText('so ein Scheiss', false).includes('★'), 'Familienfilter aus');
  ok(hasBad('f.u.c.k', true) && hasBad('5h1t', true), 'Verkleidungen');
  ok(hasBad('retard', false), 'Beleidigungen immer');
  ok(!hasBad('Das ist dick und blasen machen Spass', true), 'harmlose deutsche Wörter bleiben');
  ok(nameBad('Kanake99') && !nameBad('Anna'), 'Namen');
});

// ---------- network format ----------
test('Netz: Präsenz, Meme und Runde werden bereinigt', () => {
  const pr = P.cleanPresence({ v: 1, n: 'x'.repeat(40), c: 99, av: -3, rd: 'yes', s: 'r99', l: 'fr' });
  ok(pr.n.length <= 18 && pr.c <= P.COLORS.length - 1 && pr.av >= 0 && pr.rd === false && pr.s === '' && pr.l === 'de', JSON.stringify(pr));
  ok(P.cleanSub({ t: '../etc', k: 1, L: {} }) === null, 'ungültige Vorlagen-ID');
  const sub = P.cleanSub({ t: 'c0001', k: '2', L: { 0: { tx: 'Hallo', x: 9, s: 5 } } });
  ok(sub && sub.L[0].x === 1.2 && sub.L[0].s === 0.4, 'Ebene geklemmt');
  eq(P.roundNum(P.roundKey(7)), 7, 'Rundenschlüssel');
  eq(P.seatList(P.seatStr(['0', '3', '12'])), ['0', '3', '12'], 'Platzliste');
  ok(P.validCode(P.cleanCode('AB2-C9X')) && !P.validCode('ab1cde'), 'Lobby-Codes ohne 0, 1');
});
test('Netz: was ein Meme sendet, erfüllt die Datenbankregeln', () => {
  const lay = L.layerToWire({ tx: 'x'.repeat(500), x: -5, y: 3, w: 9, s: 0, r: 999, f: 'evil', c: 'red', sc: '#ABCDEF', sw: 9, sh: 9, a: 'z', o: 0 }, null);
  ok(lay.tx.length <= 300 && lay.x >= -0.2 && lay.y <= 1.2 && lay.w <= 1.5 && lay.s >= 0.012 && lay.r <= 180, JSON.stringify(lay));
  ok(/^#[0-9a-f]{6}$/.test(lay.c) && /^#[0-9a-f]{6}$/.test(lay.sc) && /^[a-z0-9]{2,12}$/.test(lay.f) && /^[lcr]$/.test(lay.a), 'Farben, Schrift, Ausrichtung');
  const w = P.subToWire('c0001', 1, [L.newLayer({ tx: 'oben' }), L.newLayer({ tx: '  ' })], []);
  eq(Object.keys(w.L).length, 1, 'leere Ebenen werden nicht gesendet');
  eq(L.cleanLayers(Array.from({ length: 30 }, () => ({ tx: 'a' }))).length, L.MAX_LAYERS, 'höchstens 12 Ebenen');
});

// ---------- settings ----------
test('Einstellungen: Grenzen, Meme Buddy erst ab drei Spielern, bekannte Templates', () => {
  const c = S.cleanCfg({ max: 99, rounds: 0, ct: 5, rr: 9, vt: 3, mode: 'hack', xt: 7 });
  eq([c.max, c.rounds, c.ct, c.rr, c.mode, c.xt], [16, 1, 30, 5, 'normal', 2], 'geklemmt');
  ok(!S.effective(S.DEFAULTS, 2).bud && S.effective(S.DEFAULTS, 3).bud, 'Buddy');
  eq(S.PUBLIC_DEFAULTS.xt, 0, 'öffentlich aus');
  const v = S.effective(S.DEFAULTS, 16, 16).vt;
  ok(v >= 4 && v <= 24, `Abstimmzeit ${v}`);
});

// ---------- GIF ----------
test('GIF: kodieren und wieder lesen (Animation, Farben, Zeiten)', () => {
  const w = 48, h = 32, frames = [];
  for (let f = 0; f < 5; f++) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const x = i % w; rgba.set(x < 8 + f * 6 ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4); }
    frames.push({ rgba, delay: 80 });
  }
  const bytes = encodeGif(w, h, frames);
  eq(sniffImage(bytes.subarray(0, 16)), 'image/gif', 'Dateityp');
  const g = decodeGif(bytes);
  eq([g.w, g.h, g.frames.length], [w, h, 5], 'Grösse und Bilder');
  ok(g.frames.every((f) => Math.abs(f.delay - 80) <= 10), 'Zeiten');
  const px = (f, x, y) => Array.from(g.frames[f].rgba.slice((y * w + x) * 4, (y * w + x) * 4 + 3));
  eq(px(4, 30, 10), [255, 255, 255], 'Bild 5 weiss'); eq(px(0, 30, 10), [0, 0, 0], 'Bild 1 schwarz');
});
test('Dateityp wird an den Bytes erkannt, nicht am Namen', () => {
  eq(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])), 'image/png', 'PNG');
  eq(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg', 'JPEG');
  ok(!sniffImage(new TextEncoder().encode('<svg onload=alert(1)>')), 'SVG/HTML abgelehnt');
});

// ---------- texts ----------
test('Texte: jeder Schlüssel gibt es auf Deutsch und Englisch', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}:${typeof v === 'function' ? `f${v.length}` : Array.isArray(v) ? `a${v.length}` : 's'}`]));
  const de = new Set(keys(DICTIONARIES.de)), en = new Set(keys(DICTIONARIES.en));
  const miss = [...de].filter((k) => !en.has(k)).concat([...en].filter((k) => !de.has(k)));
  eq(miss, [], 'fehlende oder abweichende Texte');
});

// ---------- rules ----------
test('Regeln: firebase/database.rules.json entspricht dem Generator', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ma-rules-'));
  const copy = join(dir, 'db.json');
  copyFileSync(join(root, 'firebase/database.rules.json'), copy);
  execFileSync(process.execPath, [join(root, 'tools/memearea-rules.mjs'), copy], { stdio: 'ignore' });
  eq(JSON.parse(readFileSync(copy, 'utf8')), JSON.parse(readFileSync(join(root, 'firebase/database.rules.json'), 'utf8')), 'neu erzeugt und eingetragen weichen ab');
});

console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
