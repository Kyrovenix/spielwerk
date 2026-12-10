// Save games of Factory Tycoon in the browser (localStorage): one autosave plus three manual
// slots per mode, a backup of the previous autosave, export and import as a file. A damaged
// save is never overwritten silently: it is kept under its own key.
import { Sim } from './sim.js';

const P = 'factorytycoon';
export const SETTINGS_KEY = P + '.settings';
export const SLOTS = ['auto', 's1', 's2', 's3'];
export const slotKey = (mode, slot) => `${P}.${mode === 'sandbox' ? 'sandbox' : 'tycoon'}.${slot}`;

function get(k) { try { return localStorage.getItem(k); } catch { return null; } }
function set(k, v) { localStorage.setItem(k, v); }
function del(k) { try { localStorage.removeItem(k); } catch { /* blocked */ } }

export function readMeta(mode, slot) {
  const raw = get(slotKey(mode, slot));
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (!d || d.game !== 'factorytycoon') throw new Error('foreign');
    let worth = d.money || 0;
    return { slot, mode: d.mode, savedAt: d.savedAt, time: d.time || 0, money: d.money || 0, ents: (d.ents || []).length, goals: (d.goals || []).length, done: (d.done || []).length, v: d.v, worth };
  } catch { return { slot, broken: true }; }
}
export const listSlots = (mode) => SLOTS.map((s) => ({ slot: s, meta: readMeta(mode, s) }));
export const hasSave = (mode) => SLOTS.some((s) => { const m = readMeta(mode, s); return m && !m.broken; });

// newest usable save of a mode
export function latest(mode) {
  let best = null;
  for (const s of SLOTS) {
    const m = readMeta(mode, s);
    if (m && !m.broken && (!best || String(m.savedAt) > String(best.savedAt))) best = m;
  }
  return best;
}

export function writeSlot(sim, slot) {
  const k = slotKey(sim.mode, slot);
  let json;
  try { json = JSON.stringify(sim.serialize()); } catch (e) { return { ok: false, error: 'Der Spielstand konnte nicht erstellt werden.' }; }
  const prev = get(k);
  const tryWrite = () => {
    if (slot === 'auto' && prev) { try { set(k + '.bak', prev); } catch { del(k + '.bak'); } }
    set(k, json);
  };
  try { tryWrite(); }
  catch {
    // storage full: drop the backups and try once more
    for (const m of ['tycoon', 'sandbox']) del(slotKey(m, 'auto') + '.bak');
    try { set(k, json); } catch { return { ok: false, error: 'Der Browser-Speicher ist voll oder gesperrt. Exportiere den Spielstand als Datei.' }; }
  }
  return { ok: true, size: json.length };
}

// Loads a slot; falls back to the backup of the autosave. Returns { sim, note } or { error }.
export function loadSlot(mode, slot) {
  const k = slotKey(mode, slot);
  const tryParse = (raw) => Sim.deserialize(JSON.parse(raw));
  const raw = get(k);
  if (!raw) return { error: 'Dieser Speicherplatz ist leer.' };
  try { return { sim: tryParse(raw) }; }
  catch (e) {
    // keep the damaged data aside instead of losing it
    try { if (!get(k + '.broken')) set(k + '.broken', raw); } catch { /* full */ }
    const bak = get(k + '.bak');
    if (bak) { try { return { sim: tryParse(bak), note: 'Der letzte Spielstand war beschädigt. Die Sicherung davor wurde geladen.' }; } catch { /* also broken */ } }
    return { error: 'Der Spielstand ist beschädigt und konnte nicht geladen werden. Eine Kopie wurde aufbewahrt.' };
  }
}

export function deleteSlot(mode, slot) { del(slotKey(mode, slot)); if (slot === 'auto') del(slotKey(mode, slot) + '.bak'); }

export function exportFile(sim) {
  const json = JSON.stringify(sim.serialize());
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  const d = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = `factory-tycoon-${sim.mode}-${d.toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function importFile() {
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return reject(new Error('Keine Datei'));
      if (f.size > 8e6) return reject(new Error('Die Datei ist zu gross.'));
      const r = new FileReader();
      r.onload = () => { try { resolve(Sim.deserialize(JSON.parse(String(r.result)))); } catch (e) { reject(new Error('Keine gültige Spielstand-Datei von Factory Tycoon.')); } };
      r.onerror = () => reject(new Error('Die Datei konnte nicht gelesen werden.'));
      r.readAsText(f);
    };
    inp.click();
  });
}

export function loadSettings(def) {
  try {
    const r = JSON.parse(get(SETTINGS_KEY) || 'null');
    if (r && typeof r === 'object') return { ...def, ...r };
  } catch { /* blocked or broken */ }
  return { ...def };
}
export function saveSettings(s) { try { set(SETTINGS_KEY, JSON.stringify(s)); } catch { /* blocked */ } }
