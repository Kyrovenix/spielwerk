// Run with node --test games/memearea/tests/media.test.mjs. No network or Firebase needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bundledTemplates } from '../data/rotation.js';
import { loadCatalog, pickerList, entryOf, counts, licenseInfo, sourceUrl } from '../data/catalog.js';
import { eligible, pickRound } from '../core/picker.js';
import { CAT_IDS, effective } from '../core/settings.js';
import { cleanSub, subToWire } from '../core/protocol.js';
import { newLayer } from '../core/layers.js';
import { captionFrame, captionOffset } from '../render/meme.js';
import { Template } from '../render/template.js';

const base = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const all = bundledTemplates(base.t);
const active = all.filter((e) => !e.archived);
const dir = new URL('../tpl/', import.meta.url);
const unique = (values) => assert.equal(new Set(values).size, values.length);

// A broken or mismatched sprite sheet can still load as an image in the browser.
function size(path) {
  const b = readFileSync(new URL(path, dir));
  assert.equal(b.toString('ascii', 0, 4), 'RIFF', path);
  assert.equal(b.readUInt32LE(4) + 8, b.length, path);
  assert.equal(b.toString('ascii', 8, 12), 'WEBP', path);
  switch (b.toString('ascii', 12, 16)) {
    case 'VP8 ': return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383];
    case 'VP8L': return [1 + (b.readUInt16LE(21) & 16383), 1 + ((b.readUInt32LE(21) >>> 14) & 16383)];
    case 'VP8X': return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    default: assert.fail(path);
  }
}

test('Gesamtkatalog mit Archiv, Quellen und lokalen Dateien', () => {
  unique(all.map((e) => e.id));
  unique(all.map((e) => e.f));
  unique(all.map((e) => sourceUrl(e).toLowerCase()));
  unique(all.map((e) => createHash('sha256').update(readFileSync(new URL(e.f, dir))).digest('hex')));
  for (const e of all) {
    assert.match(e.id, /^[cgpv]\d{4}$/);
    assert.equal(cleanSub({ t: e.id })?.t, e.id);
    assert.match(e.f, /^(?:moments\/)?[cgpv]\d{4}\.webp$/);
    assert.ok(e.n.length === 2 && e.n.every((s) => s.trim() && s.length <= 60), e.id);
    assert.ok(e.c.length && e.c.every((c) => CAT_IDS.includes(c)), e.id);
    assert.ok(e.s && e.a && !e.x && !e.up, e.id);
    assert.match(sourceUrl(e), /^https:\/\/commons\.wikimedia\.org\/wiki\/File:.+/);
    if (e.l !== 'pd' && e.l !== 'cc0') {
      assert.ok(licenseInfo(e.l).attribution, e.id);
      assert.match(licenseInfo(e.l).url, /^https:\/\/creativecommons\.org\/licenses\/by/);
    }
    const [w, h] = size(e.f);
    const cols = e.an?.cols || 1, rows = e.an ? Math.ceil(e.an.n / cols) : 1;
    assert.ok(Math.abs(w / cols - e.w) <= 1 && Math.abs(h / rows - e.h) <= 1, e.id);
  }
});

test('Quellenliste enthält jede aktive ID mit der passenden Datei und Lizenz', () => {
  const doc = readFileSync(new URL('../MEDIEN.md', import.meta.url), 'utf8');
  const rows = doc.split(/\r?\n/).filter((line) => /^[cgpv]\d{4} \|/.test(line));
  const byId = new Map(rows.map((line) => [line.slice(0, 5), line]));
  assert.equal(byId.size, rows.length);
  assert.equal(byId.size, active.length);
  for (const e of active) {
    const line = byId.get(e.id);
    const lic = licenseInfo(e.l);
    const url = sourceUrl(e).replaceAll('(', '%28').replaceAll(')', '%29');
    assert.ok(line?.includes(url) && line.includes(lic.label), e.id);
    if (lic.url) assert.ok(line.includes(lic.url), e.id);
  }
});

test('Aktive Originale, kleine Ersatzdateien und Standbilder passen zusammen', () => {
  const files = (folder) => readdirSync(new URL(folder, dir)).filter((s) => s.endsWith('.webp')).sort();
  assert.deepEqual(files('moments/'), active.filter((e) => e.f.startsWith('moments/')).map((e) => e.id + '.webp').sort());
  const backups = new Set();
  for (const e of active) {
    assert.ok(e.motif, e.id);
    assert.equal(e.backup, '../reserve/' + e.id + '.webp');
    const [w, h] = size(e.backup);
    const cols = e.an?.cols || 1, rows = e.an ? Math.ceil(e.an.n / cols) : 1;
    assert.equal(w % cols, 0, e.id);
    assert.equal(h % rows, 0, e.id);
    assert.ok(Math.abs(w / cols * e.h / (h / rows * e.w) - 1) < 0.025, e.id);
    assert.ok(Math.max(w / cols, h / rows) <= 288);
    assert.deepEqual(size(e.poster), [w / cols, h / rows]);
    for (const file of [e.backup, e.poster]) backups.add(file.split('/').at(-1));
  }
  assert.deepEqual(files('../reserve/'), [...backups].sort());
});

test('Jeder Loop hat ein gültiges Standbild und wiederholt sich nach zwei bis fünf Sekunden', () => {
  const loops = active.filter((e) => e.an);
  assert.ok(loops.length >= 20);
  for (const e of loops) {
    const { d, n, cols } = e.an;
    assert.ok(n > 1 && cols > 0 && cols <= n && e.still >= 0 && e.still < n, e.id);
    assert.ok(d.length === n && d.every((ms) => Number.isInteger(ms) && ms >= 20), e.id);
    const tpl = new Template({ ...e, rects: Array(n), delays: d, entry: e });
    assert.ok(tpl.total >= 2000 && tpl.total <= 5000, e.id);
    let elapsed = 0;
    for (let i = 0; i < n; i++) {
      assert.equal(tpl.frameAt(elapsed), i, e.id);
      elapsed += d[i];
    }
    assert.equal(tpl.frameAt(elapsed), 0);
    assert.equal(tpl.frameAt(-1), n - 1);
  }
});

test('Archiv bleibt per ID lesbar, Freigaben und eigene Uploads bleiben wirksam', async () => {
  const prior = globalThis.fetch;
  const u = 'a123456789abcdefghij';
  const docs = {
    'memeCfg/catalog': { off: { p0001: true }, cats: { p0002: 'gaming' } },
    'memeIdx/all': { t: { [u]: { c: 'animals', n: 'Upload', on: true } } },
  };
  let requests = 0;
  globalThis.fetch = async (url) => {
    assert.equal(url.href, new URL('../data/catalog.json', import.meta.url).href);
    requests++;
    return { ok: true, json: () => base };
  };
  try {
    await loadCatalog({ doc: (path) => ({ get: async () => ({ exists: true, data: () => docs[path] }) }) });
    const picks = new Set(pickerList().map((t) => t.id));
    assert.equal(requests, 1);
    assert.equal(counts().total, picks.size);
    assert.equal(counts().anim, active.filter((e) => e.an).length);
    for (const e of all) {
      assert.equal(entryOf(e.id).f, e.f);
      assert.equal(picks.has(e.id), !e.archived && e.id !== 'p0001', e.id);
    }
    assert.deepEqual(entryOf('p0002').c, ['gaming']);
    assert.ok(picks.has('u_' + u));
  } finally { globalThis.fetch = prior; }
});

test('Textposition und Bildausschnitt überstehen den Weg durch das Raumformat', () => {
  for (const e of active) {
    const y = captionOffset(e);
    const layers = [-y, 1 + y].map((v) => newLayer({ tx: 'Text', y: v, fit: true }));
    const frame = captionFrame(e, layers);
    const wire = subToWire(e.id, 1, layers);
    assert.deepEqual(Object.keys(wire).sort(), ['L', 'k', 't']);
    const sub = cleanSub(wire);
    assert.equal(sub.t, e.id);
    assert.deepEqual(sub.L.map((l) => l.y), layers.map((l) => l.y));
    assert.deepEqual(captionFrame(e, sub.L), frame);
    assert.ok(frame.top > 0 && frame.h === e.h + frame.top * 2);
    assert.deepEqual(captionFrame(e, [newLayer()]), { top: 0, h: e.h });
  }
});

test('Gemischte Runden wechseln Motiv und enthalten ungefähr ein Viertel GIFs', () => {
  const index = new Map(active.map((e) => [e.id, e]));
  const seats = ['0', '1', '2', '3'];
  let loops = 0, total = 0;
  for (let seed = 0; seed < 250; seed++) {
    const args = { catalog: active, eff: effective({}, 4), seats, perSeat: 3, seed };
    const { as, nextUsed } = pickRound(args);
    assert.equal(nextUsed.length, 12);
    unique(Object.values(as).flat());
    const next = pickRound({ ...args, used: nextUsed, previous: as, seed: 'r2-' + seed });
    assert.equal(next.nextUsed.length, 24);
    for (const s of seats) {
      const played = as[s].map((id) => index.get(id));
      unique(played.map((e) => e.motif));
      assert.ok(!played.some((e) => e.motif === index.get(next.as[s][0]).motif));
      loops += played.filter((e) => e.an).length;
      total += played.length;
    }
  }
  assert.ok(loops / total >= 0.23 && loops / total <= 0.27);
});

test('Kleine Kategorien, auch beim Wechsel des Hosts mitten im Vorrat', () => {
  for (let count = 1; count <= 15; count++) {
    const catalog = active.slice(0, count);
    for (const n of [2, 3, 4, 7, 8, 16]) {
      const seats = Array.from({ length: n }, (_, i) => String(i));
      const eff = effective({ rr: 5 }, n);
      for (let i = 0; i < count; i++) {
        const used = catalog.slice(0, i).map((t) => t.id);
        const deal = pickRound({ catalog, eff, seats, perSeat: 6, seed: n * count + i, used });
        const len = Math.min(count, 6);
        for (const q of Object.values(deal.as)) {
          assert.equal(q.length, len);
          unique(q);
        }
        const ids = Array.from({ length: len }, (_, k) => seats.map((s) => deal.as[s][k]));
        for (const row of ids) assert.equal(new Set(row).size, Math.min(count, n));
        const first = ids.flat().slice(0, count - used.length);
        unique([...used, ...first]);
        assert.equal(deal.nextUsed.length, (used.length + n * len) % count || count);
        unique(deal.nextUsed);
      }
    }
  }
});

test('Eine identische Vorlage pro Gruppe, GIF-Duell, reine Fotos und leere Auswahl', () => {
  const seats = ['0', '1', '2'];
  const play = (cfg) => pickRound({ catalog: active, eff: effective(cfg, 3), seats, perSeat: 1, seed: 'room' });
  const same = play({ mode: 'same' });
  assert.deepEqual(same.as['0'], same.as['2']);
  assert.equal(same.nextUsed.length, 1);
  const loops = new Set(active.filter((e) => e.an).map((e) => e.id));
  assert.ok(play({ mode: 'gif', gif: false }).nextUsed.every((id) => loops.has(id)));
  assert.ok(!play({ gif: false }).nextUsed.some((id) => loops.has(id)));
  assert.ok(play({ cats: ['gif'], gif: false }).empty);
  for (const cat of CAT_IDS) {
    const pool = eligible(active, effective({ cats: [cat] }, 3));
    assert.ok(pool.every((e) => e.c.includes(cat) || (cat === 'gif' && e.an)));
  }
});
