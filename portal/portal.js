// Spielwerk: start page, game pages with the playing frame, leaderboards and profile.
// Routes are plain hashes (#hoehenrausch, #firnwache, #polyrush, #bestenlisten, #profil).
import { GAMES, byId, ALIAS } from './catalog.js';
import { lb, profile } from '../shared/net.js';
import { platform, account, moderation, directory } from '../shared/backend.js';
import { followInvitation, paintInvitation } from './einladung.js';
import { cloud } from '../shared/cloudsave.js';
import { setupAccountUi, paintAccount, renameDialog, trySetName } from './account.js';
import { siteCfg, SITE_DOC, applySiteCfg, loadCachedCfg, toStore, gameState } from './site.js';
import { setupAdmin, adminPage, adminBusy, setMemeCount } from './admin.js';
import { watchPending, stopWatching } from './admin-meme.js';
import * as pause from './pause.js';
import { lacking, showNotice } from './compat.js';
import { TRACKS } from '../games/polyrush/tracks.js';
import { fmtTime, MEDALS } from '../games/polyrush/common.js';
import { fwDaily } from '../games/firnwache/daily.js';
import { TRACK_LIST as OX_TRACKS } from '../games/overdrive/data/tracks.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtNum = (n) => Math.round(n).toLocaleString('de-CH');
const list = (x) => (Array.isArray(x) ? x : []);
const clamp01 = (v) => Math.max(0, Math.min(1, v || 0));
const view = $('sw-view');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

profile.load();
lb.init();

// ---------- what this browser remembers ----------
const SK = 'spielwerk.site';
const site = { likes: {} };
function loadSite() {
  site.likes = {};
  try { Object.assign(site, JSON.parse(localStorage.getItem(SK) || '{}')); } catch { /* storage blocked */ }
  if (!site.likes || typeof site.likes !== 'object') site.likes = {};
}
loadSite();
const saveSite = () => { try { localStorage.setItem(SK, JSON.stringify(site)); } catch { /* storage blocked */ } };
const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

function toast(text) {
  const t = $('sw-toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('show'), 2800);
}

const svg = (body, cls = '') => `<svg class="sw-ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICON = {
  play: '<svg class="sw-ic sw-fill" viewBox="0 0 12 14" aria-hidden="true"><path d="M0 0l12 7-12 7z"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H4v-9zM7 11l4-8c1.5 0 2.5 1 2.5 2.5V9h5.2c1.2 0 2 1 1.8 2.1l-1.3 7A2.2 2.2 0 0 1 17 20H7"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 13V4H4v9zM7 13l4 8c1.5 0 2.5-1 2.5-2.5V15h5.2c1.2 0 2-1 1.8-2.1l-1.3-7A2.2 2.2 0 0 0 17 4H7"/></svg>',
  theater: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 15h18"/></svg>',
  full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  kb: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
  pad: svg('<path d="M7 8h10a5 5 0 0 1 5 5v1a3 3 0 0 1-5.5 1.6L15.5 14h-7l-1 1.6A3 3 0 0 1 2 14v-1a5 5 0 0 1 5-5z"/><path d="M7 10.5v2M6 11.5h2M16.5 11.5h.01"/>'),
  touch: svg('<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  chev: svg('<path d="M9 5l7 7-7 7"/>'),
  dice: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01"/>'),
};
const DEVICES = [['kb', 'Tastatur und Maus'], ['pad', 'Controller'], ['touch', 'Touch']];

// ---------- data helpers ----------
function zurichDate() {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); }
}
const DAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
function dateLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d}. ${MONTHS[m - 1]}`;
}
const dailyId = () => 'd' + zurichDate().replace(/-/g, '');
const racing = () => readJSON('polyrush.v1') || { tracks: {} };
const fwBest = () => readJSON('firnwache.v1')?.best || null;
const trackPb = (id) => racing().tracks?.[id]?.pb ?? null;
const raceAll = (trackId) => list(lb.rankings(trackId, profile.name, trackPb(trackId)));
const raceCell = (r) => fmtTime(r.ms);

// today's daily mission of the shooter and this browser's best run in it
const fwDay = () => fwDaily(zurichDate());
const fwDayBest = () => { const d = readJSON('firnwache.v1')?.daily; return d && d.id === fwDay().id ? d : null; };
const fwCell = (r) => `<span class="sw-x">W${r.wave}</span>${fmtNum(r.score)}`;
const fwCellFull = (r) => `<span class="sw-x">W${r.wave}${r.acc != null ? ` · ${Math.round(r.acc * 100)} %` : ''}</span>${fmtNum(r.score)}`;
const upSave = () => readJSON('hoehenrausch.v1') || {};
const upLocal = () => { const b = upSave().best || {}; return { h: b.h || 0, ms: b.ms ?? null }; };
const upCell = (r) => (r.ms != null ? fmtTime(r.ms) : `<span class="sw-x">unterwegs</span>${Math.round(r.h)} m`);
// Factory Tycoon: best company value on this device and the current autosave
const ftLocal = () => readJSON('factorytycoon.best') || null;
const fmtCr = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace('.', ',')} Mio.` : fmtNum(v));
const ftCell = (r) => `<span class="sw-x">Stufe ${r.tier || 1}</span>${fmtCr(r.worth)} Cr`;
function ftSave() {
  const d = readJSON('factorytycoon.tycoon.auto');
  if (!d || d.game !== 'factorytycoon') return null;
  return { money: +d.money || 0, time: +d.time || 0, goals: (d.goals || []).length, done: (d.done || []).length, ents: (d.ents || []).length };
}
// Aircraft Assembly: credits earned in the career on this device and the career save
const aaLocal = () => readJSON('aircraftassembly.best') || null;
const aaCell = (r) => `<span class="sw-x">${r.missions} Aufträge</span>${fmtCr(r.earned)} Cr`;
function aaSave() {
  const d = readJSON('aircraftassembly.career');
  if (!d || d.game !== 'aircraftassembly') return null;
  return { money: +d.money || 0, missions: d.missions | 0, designs: (d.designs || []).length, techs: Math.max(0, (d.techs || []).length - 1), earned: +d.stats?.earned || 0, found: Object.keys(d.discovered || {}).length, challenges: Object.keys(d.challenges || {}).length };
}
// Pinball Arcade: best score per machine on this device
const PB_TABLES = [['neon', 'Neon City'], ['space', 'Space Explorer'], ['jungle', 'Jungle Temple'], ['turbo', 'Turbo Racing']];
const pbSave = () => { const d = readJSON('pinball.v1'); return d && typeof d === 'object' && d.tables ? d : null; };
const pbLocal = (t) => { const b = +pbSave()?.tables?.[t]?.best || 0; return b > 0 ? { score: b } : null; };
const pbCell = (r) => fmtNum(r.score);
const pbName = (t) => (PB_TABLES.find((x) => x[0] === t) || PB_TABLES[0])[1];
function pbMine() {
  const d = pbSave();
  if (!d) return null;
  let best = null;
  for (const [id, name] of PB_TABLES) { const b = +d.tables?.[id]?.best || 0; if (b > 0 && (!best || b > best.best)) best = { id, name, best: b }; }
  return { best, games: +d.totals?.games || 0, time: +d.totals?.time || 0, multiballs: +d.totals?.multiballs || 0, jackpots: +d.totals?.jackpots || 0, ach: Object.keys(d.ach || {}).length };
}
// Bridge Engineer: stars and solved levels of the campaign on this device
const beSave = () => { const d = readJSON('bridgeengineer.v1'); return d && d.game === 'bridgeengineer' && d.levels ? d : null; };
function beLocal() {
  const d = beSave();
  if (!d) return null;
  let stars = 0, levels = 0;
  for (const r of Object.values(d.levels)) { stars += Math.max(0, Math.min(3, +r?.stars || 0)); if (r?.done) levels++; }
  return { stars, levels, runs: +d.stats?.runs || 0, breaks: +d.stats?.breaks || 0, crossings: +d.stats?.crossings || 0, slots: (d.sandbox?.slots || []).length };
}
const beCell = (r) => `<span class="sw-x">${r.levels} Levels</span>${r.stars} ★`;
// Rope Physics: stars and solved levels on this device
const BE_STARS = 108, RP_STARS = 180;
function rpSave() {
  const d = readJSON('ropephysics.v1');
  if (!d || typeof d !== 'object' || !d.levels || typeof d.levels !== 'object') return null;
  const lv = Object.values(d.levels).filter((l) => l && l.done);
  return { stars: lv.reduce((a, l) => a + Math.min(3, Math.max(0, +l.stars || 0)), 0), levels: lv.length, cuts: +d.stats?.cuts || 0, ach: Object.keys(d.ach || {}).length, three: lv.filter((l) => +l.stars >= 3).length };
}
const rpCell = (r) => `<span class="sw-x">${r.levels} Levels</span>${r.stars} ★`;
// Overdrive X: career stars, cars and level on this device, time trial records, daily challenge
const OX_STARS = 237;
function oxSave() { const d = readJSON('overdrivex.v1'); return d && d.game === 'overdrivex' ? d : null; }
function oxLocal() {
  const d = oxSave();
  if (!d) return null;
  const stars = Object.values(d.career || {}).reduce((a, c) => a + Math.max(0, Math.min(3, +c?.stars || 0)), 0);
  const cars = Object.values(d.cars || {}).filter((c) => (+c?.stars || 0) > 0).length;
  const st = d.stats || {};
  return { stars, cars, level: +d.level || 1, races: +st.races || 0, wins: +st.wins || 0, kd: +st.kd || 0, km: +st.km || 0, records: d.records || {}, best: d.best || {} };
}
const oxCell = (r) => `<span class="sw-x">Lv ${r.level}</span>${r.stars} ★`;
const oxDailyCell = (r) => `<span class="sw-x">${r.stars ? '★'.repeat(Math.min(3, r.stars)) : ''}</span>${fmtNum(r.score)}`;

// Your Own PC Store: chapter, day and finished jobs of the shop on this device
const PS_CH = ['Die Garage', 'Ein Ruf entsteht', 'Mehr Leistung', 'Style', 'Der eigene Laden', 'Expansion', 'Freies Spiel'];
function psSave() {
  const d = readJSON('yopcs_save_v1');
  if (!d || typeof d !== 'object' || !d.story) return null;
  const rv = Array.isArray(d.reviews) ? d.reviews.slice(-25) : [];
  return {
    ch: Math.max(1, Math.min(7, +d.story.ch || 1)), day: Math.max(1, +d.time?.day || 1), jobs: Math.max(0, +d.stats?.done || 0),
    earned: Math.max(0, +d.stats?.earned || 0), money: +d.money || 0, rating: rv.length ? rv.reduce((a, r) => a + (+r?.stars || 0), 0) / rv.length : 0,
    sales: Math.max(0, +d.store?.stats?.sales || 0), staff: Array.isArray(d.staff?.list) ? d.staff.list.length : 0,
  };
}
const psEur = (v) => `${fmtNum(v)} €`;
const psCell = (r) => `<span class="sw-x">Kap. ${r.ch}</span>${fmtNum(r.jobs)} Aufträge`;

// Flaggenquiz: learning level of the 195 flags on this device. A flag is mastered after three
// rounds in a row with a right answer (field s), the same rule as in games/flaggen/save.js.
const FQ_TOTAL = 195;
function fqLocal() {
  const d = readJSON('flaggenquiz.v1');
  if (!d || typeof d !== 'object' || !d.flags || typeof d.flags !== 'object') return null;
  const f = Object.values(d.flags).filter((x) => x && typeof x === 'object' && (x.c || x.w || x.f));
  const st = d.stats || {};
  return {
    mastered: Math.min(FQ_TOTAL, f.filter((x) => +x.s >= 3).length), almost: f.filter((x) => +x.s === 2).length, started: f.length,
    errors: f.filter((x) => x.e).length, streak: +st.best || 0, answers: +st.answers || 0, right: +st.right || 0, rounds: +st.rounds || 0, cards: +st.cards || 0,
  };
}
const fqCell = (r) => `<span class="sw-x">Serie ${r.streak}</span>${r.mastered} / ${FQ_TOTAL}`;
const fqStreakCell = (r) => `<span class="sw-x">${r.mastered} / ${FQ_TOTAL}</span>Serie ${r.streak}`;

// Wabbelball: level, experience and wins on this device. The level follows from the experience
// by the same rule as in games/wabbelball/data/progression.js.
const WB_ACH = 30;
function wbSave() {
  const d = readJSON('wabbelball.save');
  if (!d || typeof d !== 'object' || !d.stats || typeof d.stats !== 'object') return null;
  const xp = Math.max(0, Math.floor(+d.progress?.xp || 0));
  const need = (l) => 100 + 25 * (l - 1) + 2 * (l - 1) ** 2;
  let level = 1, rest = xp;
  while (level < 50 && rest >= need(level)) { rest -= need(level); level++; }
  const st = d.stats, n = (v) => Math.max(0, +v || 0);
  return {
    xp, level, into: rest, need: level >= 50 ? 0 : need(level), matches: n(st.matches), wins: n(st.wins), expert: n(st.vsAi?.expert?.w),
    onlineM: n(st.online?.m), onlineW: n(st.online?.w), rally: n(st.longestRally), kmh: n(st.maxBallKmh), drills: n(st.drillsDone),
    ach: d.achievements && typeof d.achievements === 'object' ? Math.min(WB_ACH, Object.keys(d.achievements).length) : 0,
  };
}
const wbLocal = () => { const m = wbSave(); return m && m.xp > 0 ? { xp: m.xp, level: m.level, wins: m.wins } : null; };
const wbCell = (r) => `<span class="sw-x">${fmtNum(r.wins)} Siege</span>Stufe ${r.level}`;

// Meme Area: games, wins and the best meme on this device (no leaderboard, points count within one game)
function maSave() {
  const d = readJSON('memearea.v1');
  if (!d || typeof d !== 'object' || !d.stats || typeof d.stats !== 'object') return null;
  const n = (v) => Math.max(0, Math.round(+v || 0));
  return { games: n(d.stats.games), wins: n(d.stats.wins), rounds: n(d.stats.rounds), memes: n(d.stats.memes), best: Math.round(+d.stats.best || 0), perfect: n(d.stats.perfect) };
}

// ---------- one description per leaderboard ----------
// Some games have several lists (a machine, a track, the daily mission): `pick` remembers which.
const pick = { pinball: 'neon', firnwache: 'all', polyrush: null, overdrive: 'stars', flaggen: 'mastered' };
function raceOptions() {
  return [[dailyId(), `Tagesstrecke · ${dateLabel(zurichDate())}`], ...TRACKS.map((t, i) => [t.id, `${String(i + 1).padStart(2, '0')} ${t.name}`])];
}
// { metric, note, rows (all, sorted), cell, cellFull, empty, picker? }
function board(id) {
  const name = profile.name;
  switch (id) {
    case 'memearea': return { metric: 'Partyspiel', rows: [], cell: () => '', empty: 'Keine Bestenliste: Die Punkte zählen nur innerhalb einer Partie.', note: 'Meme Area hat keine Bestenliste. Die Punkte zählen nur innerhalb einer Partie.' };
    case 'overdrive': {
      const L = oxLocal(), dId = dailyId();
      const opts = [['stars', 'Karriere-Sterne'], ['daily', `Tages-Challenge · ${dateLabel(zurichDate())}`], ...OX_TRACKS.map((x) => [x.id, `Zeitfahren · ${x.name} (${x.envName})`])];
      if (!opts.some(([v]) => v === pick.overdrive)) pick.overdrive = 'stars';
      const v = pick.overdrive, tr = OX_TRACKS.find((x) => x.id === v);
      const picker = { label: 'Wertung', value: v, options: opts };
      if (v === 'daily') {
        const best = L?.best?.[dId + '-special'];
        return { metric: 'Tages-Challenge', rows: list(lb.oxDailyRows?.(dId, best ? { score: best } : null, name)), cell: oxDailyCell, empty: 'Heute ist noch niemand die Tages-Challenge gefahren.', note: 'Bester Lauf in der heutigen Tages-Challenge. Sie wechselt um Mitternacht und ist für alle gleich.', picker };
      }
      if (tr) return { metric: `Zeitfahren · ${tr.name}`, rows: list(lb.oxTimeRows?.(tr.id, L?.records?.[tr.id] ?? null, name)), cell: (r) => fmtTime(r.ms), empty: 'Noch keine Zeit auf dieser Strecke. Fahr einen Zeitangriff.', note: 'Schnellste Zeit im Modus Zeitangriff, egal mit welchem Auto.', picker };
      return { metric: 'Karriere-Sterne', rows: list(lb.oxRows?.(L ? { stars: L.stars, cars: L.cars, level: L.level } : null, name)), cell: oxCell, empty: 'Noch keine Sterne gesammelt. Die Karriere wartet.', note: 'Sterne aus allen Karriere-Events, bei Gleichstand zählt das Level. Sie werden nach jedem Rennen eingetragen.', picker };
    }
    case 'flaggen': {
      const L = fqLocal(), streak = pick.flaggen === 'streak';
      return {
        metric: streak ? 'Längste Serie' : 'Beherrschte Flaggen',
        rows: list(lb.fqRows?.(streak ? 'streak' : 'mastered', L ? { mastered: L.mastered, streak: L.streak } : null, name)),
        cell: streak ? fqStreakCell : fqCell,
        empty: streak ? 'Noch keine Serie. Die erste Quizrunde wartet.' : 'Noch beherrscht niemand eine Flagge. Platz 1 ist frei.',
        note: streak ? 'Die längste Serie richtiger Antworten in einer Quizrunde. Sie wird nach jeder Runde eingetragen.' : 'Flaggen, die in drei Runden nacheinander richtig erkannt wurden, von allen 195. Bei Gleichstand zählt die längste Serie. Eingetragen wird nach jeder Runde.',
        picker: { label: 'Wertung', value: pick.flaggen, options: [['mastered', 'Beherrschte Flaggen'], ['streak', 'Längste Serie']] },
      };
    }
    case 'pcstore': {
      const m = psSave();
      return {
        metric: 'Erledigte Aufträge', rows: list(lb.psRows?.(m ? { jobs: m.jobs, ch: m.ch, earned: m.earned } : null, name)), cell: psCell,
        empty: 'Noch kein Auftrag erledigt. Die Garage wartet.',
        note: 'Erledigte Kundenaufträge, bei Gleichstand zählen das Kapitel und das verdiente Geld. Sie werden während des Spielens eingetragen.',
      };
    }
    case 'bridge': return {
      metric: 'Sterne', rows: list(lb.beRows?.(beLocal(), name)), cell: beCell, empty: 'Noch keine Brücke getestet. Die erste wartet.',
      note: 'Sterne in den 36 Levels, bei Gleichstand zählen die geschafften Levels. Sie werden nach jedem erfolgreichen Test eingetragen.',
    };
    case 'rope': {
      const m = rpSave();
      return {
        metric: 'Sterne', rows: list(lb.rpRows?.(m ? { stars: m.stars, levels: m.levels } : null, name)), cell: rpCell, empty: 'Noch keine Sterne gesammelt.',
        note: 'Gesammelte Sterne in allen Welten, bei Gleichstand zählen die gelösten Levels. Sie werden nach jedem gelösten Level eingetragen.',
      };
    }
    case 'wabbelball': return {
      metric: 'Stufe', rows: list(lb.wbRows?.(wbLocal(), name)), cell: wbCell, empty: 'Noch niemand am Strand. Das erste Match wartet.',
      note: 'Stufe aus der gesammelten Erfahrung, bei Gleichstand zählen die Siege. Sie wird nach jedem Match und jeder geschafften Übung eingetragen.',
    };
    case 'pinball': return {
      metric: `Highscore · ${pbName(pick.pinball)}`, rows: list(lb.pbRows?.(pick.pinball, pbLocal(pick.pinball), name)), cell: pbCell,
      empty: `Noch keine Highscores auf ${pbName(pick.pinball)}. Der erste Rekord wartet.`,
      note: 'Höchster Punktestand je Automat im klassischen Spiel mit drei Kugeln. Er wird am Ende der Partie eingetragen.',
      picker: { label: 'Automat', value: pick.pinball, options: PB_TABLES },
    };
    case 'aircraft': return {
      metric: 'Verdienst', rows: list(lb.aaRows?.(aaLocal(), name)), cell: aaCell, empty: 'Noch keine Aufträge geflogen.',
      note: 'Verdiente Credits in der Karriere. Sie werden beim Speichern eingetragen.',
    };
    case 'factory': return {
      metric: 'Firmenwert', rows: list(lb.ftRows?.(ftLocal(), name)), cell: ftCell, empty: 'Noch keine Fabrik. Gründe die erste.',
      note: 'Firmenwert im Tycoon-Modus: Geld, Gebäude, Lager und Land. Er wird beim Speichern eingetragen.',
    };
    case 'hoehenrausch': return {
      metric: 'Aufstieg', rows: list(lb.upRows?.(upLocal(), name)), cell: upCell, empty: 'Noch niemand unterwegs. Der Gipfel wartet.',
      note: 'Zuerst alle, die oben waren, nach Zeit. Dann alle anderen nach ihrem höchsten Punkt. Nur der klassische Modus zählt.',
    };
    case 'firnwache': {
      const fd = fwDay(), day = pick.firnwache === 'day';
      return {
        metric: day ? `Tageseinsatz · ${fd.mod.name}` : 'Punkte',
        rows: day ? list(lb.fwDailyRows?.(fd.id, fwDayBest(), name)) : list(lb.fwRows?.(fwBest(), name)),
        cell: fwCell, cellFull: fwCellFull,
        empty: day ? 'Heute hat noch niemand den Tageseinsatz gespielt.' : 'Noch keine Einträge. Der erste Einsatz wartet.',
        note: day ? fd.mod.desc : 'Punkte aus dem besten Einsatz. Davor steht die erreichte Welle.',
        picker: { label: 'Wertung', value: pick.firnwache, options: [['all', 'Allzeit-Bestwerte'], ['day', `Tageseinsatz · ${fd.mod.name}`]] },
      };
    }
    default: {
      const opts = raceOptions(), dId = opts[0][0];
      if (!opts.some(([v]) => v === pick.polyrush)) pick.polyrush = dId;
      const t = pick.polyrush;
      return {
        metric: t === dId ? 'Tagesstrecke' : `Zeit · ${TRACKS.find((x) => x.id === t)?.name || ''}`, rows: raceAll(t), cell: raceCell,
        empty: t === dId ? 'Heute ist noch niemand gefahren.' : 'Noch keine Zeiten auf dieser Strecke.',
        note: 'Beste Zeit je Strecke. Die Tagesstrecke ist für alle gleich und wechselt um Mitternacht.',
        picker: { label: 'Strecke', value: t, options: opts },
      };
    }
  }
}

// what this browser has reached in a game: { pct, text } or null when it was never played
function mine(id) {
  switch (id) {
    case 'memearea': { const m = maSave(); return m && (m.games || m.rounds) ? { pct: null, text: `${fmtNum(m.games)} ${m.games === 1 ? 'Partie' : 'Partien'} · ${fmtNum(m.wins)} ${m.wins === 1 ? 'Sieg' : 'Siege'}` } : null; }
    case 'overdrive': { const m = oxLocal(); return m && (m.races || m.stars) ? { pct: m.stars / OX_STARS, text: `${m.stars} / ${OX_STARS} ★ · ${m.cars} Autos · Level ${m.level}` } : null; }
    case 'wabbelball': { const m = wbSave(); return m && (m.matches || m.xp) ? { pct: m.need ? m.into / m.need : 1, text: `Stufe ${m.level} · ${fmtNum(m.wins)} Siege · ${m.ach} / ${WB_ACH} Erfolge` } : null; }
    case 'flaggen': { const m = fqLocal(); return m && m.started ? { pct: m.mastered / FQ_TOTAL, text: `${m.mastered} / ${FQ_TOTAL} Flaggen beherrscht${m.answers ? ` · ${Math.round((m.right / m.answers) * 100)} % richtig` : ''}` } : null; }
    case 'pcstore': { const m = psSave(); return m ? { pct: (m.ch - 1) / 6, text: `Kapitel ${m.ch} · Tag ${m.day} · ${fmtNum(m.jobs)} Aufträge` } : null; }
    case 'bridge': { const m = beLocal(); return m ? { pct: m.stars / BE_STARS, text: `${m.stars} / ${BE_STARS} ★ · ${m.levels} / 36 Levels` } : null; }
    case 'rope': { const m = rpSave(); return m?.levels ? { pct: m.stars / RP_STARS, text: `${m.stars} / ${RP_STARS} ★ · ${m.levels} / 60 Levels` } : null; }
    case 'pinball': { const m = pbMine(); return m && (m.best || m.games) ? { pct: m.ach / 13, text: m.best ? `${m.best.name} · ${fmtNum(m.best.best)}` : `${m.games} Partien` } : null; }
    case 'aircraft': { const m = aaSave(); return m ? { pct: m.techs / 19, text: `${m.missions} Aufträge · ${m.designs} Flugzeuge` } : null; }
    case 'factory': {
      const m = ftSave(), b = ftLocal();
      if (m) return { pct: m.goals / 18, text: `${m.goals} / 18 Ziele · ${fmtCr(m.money)} Cr` };
      return b ? { pct: null, text: `Bester Firmenwert ${fmtCr(b.worth)} Cr` } : null;
    }
    case 'hoehenrausch': {
      const b = upLocal(), run = upSave().save;
      if (!b.h && !run) return null;
      return { pct: b.ms != null ? 1 : b.h / 340, text: run ? `Aufstieg läuft: ${Math.round(run.p?.[1] || 0)} m` : b.ms != null ? `Gipfel in ${fmtTime(b.ms)}` : `${Math.round(b.h)} m von 340 m` };
    }
    case 'firnwache': { const b = fwBest(); return b ? { pct: null, text: `Welle ${b.wave} · ${fmtNum(b.score)} Punkte` } : null; }
    default: {
      const R = racing();
      if (!R.tracks || !Object.keys(R.tracks).length) return null;
      const done = TRACKS.filter((t) => R.tracks[t.id]?.finished).length;
      return { pct: done / TRACKS.length, text: `${done} / ${TRACKS.length} Strecken beendet` };
    }
  }
}
const progBar = (m) => (m && m.pct != null ? `<span class="sw-prog"><i style="width:${Math.round(clamp01(m.pct) * 100)}%"></i></span>` : '');

function rowsHtml(rows, cell, empty, n = rows.length) {
  if (!rows.length) return `<p class="sw-none">${esc(empty)}</p>`;
  const row = (r, i) => `<div class="sw-rw${r.me ? ' sw-mine' : ''}"><span class="sw-rk sw-rk${i + 1}">${i + 1}</span><span class="sw-nm">${esc(r.name)}${r.me && r.name !== 'Du' ? ' (du)' : ''}</span><span class="sw-vl">${cell(r)}</span></div>`;
  let html = rows.slice(0, n).map(row).join('');
  // your own entry stays visible when it is further down
  const mi = rows.findIndex((r) => r.me);
  if (mi >= n) html += `<div class="sw-gap" aria-hidden="true">···</div>${row(rows[mi], mi)}`;
  return html;
}
function statusHtml() { const s = lb.status(); return `<p class="sw-status sw-${s.kind}">${esc(s.text)}</p>`; }
function pickerHtml(b, id) {
  if (!b.picker) return '';
  return `<select class="sw-pick" id="${id}" aria-label="${esc(b.picker.label)}">${b.picker.options.map(([v, l]) => `<option value="${esc(v)}"${v === b.picker.value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}

function likeInfo(id) {
  const c = lb.likes(id);
  const mineV = lb.online && lb.canWrite ? c.mine : site.likes[id] || 0;
  return { up: c.up, down: c.down, mine: mineV };
}
function ratingText(id) {
  const { up, down } = likeInfo(id);
  return up + down ? `${Math.round((up / (up + down)) * 100)} % positiv` : '';
}
function playersText(id) {
  const n = lb.playerCount(id);
  return n ? `${n} Spieler` : '';
}
const statsText = (id) => [playersText(id), ratingText(id)].filter(Boolean).join(' · ');
const badge = (g) => (gameState(g.id) === 1 ? '<span class="sw-badge sw-paused">Pause</span>' : gameState(g.id) === 2 ? '<span class="sw-badge sw-paused">Ausgeblendet</span>' : g.isNew ? '<span class="sw-badge">Neu</span>' : g.badge ? `<span class="sw-badge">${esc(g.badge)}</span>` : '');
const hook = (g) => g.hook || g.tagline;

// ---------- the owner's settings (portal/site.js), the pause and bans ----------
// The announcement on the home page (text from Admin › Ankündigung). It has to be noticed: its own
// card with the accent colour, a soft glow, a "Neu" mark until this text was seen once, one calm
// entrance (no blinking, no repetition), a link to the game it names. The first line is the
// headline when there are two lines; a short single line is shown big. "Ausblenden" makes it a slim
// line for this text (new text: full card again).
const ANN_KEY = 'spielwerk.ann';
const annHash = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const annState = () => { try { return JSON.parse(localStorage.getItem(ANN_KEY) || '{}') || {}; } catch { return {}; } };
const annSave = (o) => { try { localStorage.setItem(ANN_KEY, JSON.stringify(o)); } catch { /* full or blocked */ } };
function bannerHtml() {
  const text = String(siteCfg.banner || '').trim();
  if (!text) return '';
  const id = annHash(text), st = annState();
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const head = lines.length > 1 ? lines[0] : text.length <= 90 ? text : '';
  const body = lines.length > 1 ? lines.slice(1).join(' ') : head ? '' : text;
  // a game named in the text gets a button
  const g = shownGames().find((x) => text.toLowerCase().includes(x.title.toLowerCase()));
  const isNew = st.seen !== id;
  const slim = st.slim === id;
  return `<section class="sw-ann${slim ? ' sw-slim' : ''}${isNew ? ' sw-fresh' : ''}" aria-label="Ankündigung" data-ann="${id}">
    <span class="sw-ann-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    <div class="sw-ann-b">
      <div class="sw-row"><span class="sw-eyebrow">Ankündigung</span>${isNew ? '<span class="sw-badge">Neu</span>' : ''}</div>
      ${head ? `<h2 class="sw-ann-h">${esc(head)}</h2>` : ''}${body ? `<p>${esc(body)}</p>` : ''}
    </div>
    <div class="sw-ann-a">${g && playable(g.id) ? `<a class="sw-play sw-sm" href="#${g.id}">${ICON.play}${esc(g.title)}</a>` : ''}<button type="button" class="sw-ann-x" data-ann-x>${slim ? 'Einblenden' : 'Ausblenden'}</button></div>
  </section>`;
}
// after the card was shown: "Neu" only once per text; the button toggles the slim line
function wireBanner(el) {
  const card = el?.querySelector('.sw-ann');
  if (!card) return;
  const id = card.dataset.ann, st = annState();
  if (st.seen !== id) annSave({ ...st, seen: id });
  card.querySelector('[data-ann-x]')?.addEventListener('click', () => {
    const s = annState();
    annSave({ ...s, slim: s.slim === id ? '' : id });
    el.innerHTML = bannerHtml().replace(' sw-fresh', '');
    wireBanner(el);
  });
}
let owner = null; // null until the viewer is known, then true or false
let siteDb = null;
let siteSaving = false;
function setAdminLinks() {
  $('sw-admin-nav').hidden = !owner; $('sw-admin-tab').hidden = !owner;
  // the owner sees how many Meme Area submissions and reports wait (a number at the admin link)
  if (owner === true && !setAdminLinks.watching) {
    setAdminLinks.watching = true;
    watchPending(({ total }) => {
      setMemeCount(total);
      for (const id of ['sw-admin-nav', 'sw-admin-tab']) {
        const a = $(id);
        if (!a) continue;
        let b = a.querySelector('.sw-count');
        if (!total) { b?.remove(); continue; }
        if (!b) { b = document.createElement('span'); b.className = 'sw-count'; a.append(b); }
        b.textContent = String(total);
        b.title = `${total} offen in Meme Area`;
      }
    }).catch(() => {});
  } else if (owner !== true && setAdminLinks.watching) { setAdminLinks.watching = false; stopWatching(); }
}
// the owner is whoever has an entry in admins/<uid> in the database (see ANLEITUNG.md)
function followOwner() {
  const o = account.status === 'loading' ? null : account.admin === null ? null : account.admin === true;
  if (o === owner) return;
  owner = o;
  setAdminLinks();
  gate();
  if (route() === 'admin') render();
  else if (owner !== null) render();
}
// games the visitor can see: hidden ones are left out (the owner sees all of them)
const shownGames = () => (owner === true ? GAMES : GAMES.filter((g) => gameState(g.id) < 2));
const playable = (id) => owner === true || gameState(id) === 0;

async function bootSite() {
  followOwner();
  account.on(followOwner);
  followInvitation();
  moderation.on(() => { gate(); renameDialog(); });
  let store = null;
  try { store = await platform.use('db'); } catch { store = null; }
  if (!account.configured || account.status === 'error') { owner = false; setAdminLinks(); if (route() === 'admin') render(); }
  if (!store) return;
  siteDb = store;
  try {
    store.doc(SITE_DOC).onSnapshot(
      (snap) => { applySiteCfg(snap.exists ? snap.data() : null); siteChanged(); },
      (e) => console.warn('Einstellungen der Seite nicht verbunden:', e),
    );
  } catch (e) { console.warn(e); }
}
function siteChanged() {
  gate();
  renameDialog();
  if (route() !== 'admin') { render(); return; }
  // never replace a form the owner is typing in
  if (!adminBusy()) adminPage();
}
// patch: the parts of the settings that change; everything else stays
async function saveSiteCfg(patch, message = 'Gespeichert') {
  if (owner !== true) { toast('Nur der Besitzer kann speichern.'); return false; }
  if (!siteDb) { toast('Keine Datenbank verbunden. Nichts gespeichert.'); return false; }
  if (siteSaving) { toast('Es wird noch gespeichert.'); return false; }
  siteSaving = true;
  try {
    const next = { ...siteCfg, ...patch };
    await siteDb.doc(SITE_DOC).set(toStore(next, siteDb.ts));
    applySiteCfg(next);
    toast(message);
    gate();
    return true;
  } catch (e) {
    console.warn(e);
    toast(e?.code === 'not_granted' ? 'Nicht gespeichert: Die neuen Regeln sind in Firebase noch nicht veröffentlicht, oder die E-Mail ist nicht bestätigt.' : 'Speichern hat nicht geklappt. Versuch es nochmals.');
    return false;
  } finally { siteSaving = false; }
}
setupAdmin({ view, toast, save: saveSiteCfg, owner: () => owner, db: () => !!siteDb, dbApi: () => siteDb });

// The closed screens: a ban of this player comes first, then the pause of the site. The owner sees
// the site as always, with a line saying what visitors see. Checked again at every change of the
// settings, of the ban, and at the moment a countdown or the timetable says so.
let gateTimer = 0, noticeTimer = 0;
function gate() {
  clearTimeout(gateTimer);
  const now = Date.now();
  const isOwner = owner === true;
  let wake = 60e3;
  const st = pause.pauseState(siteCfg.pause, now);
  if (moderation.banned && !isOwner) {
    const until = moderation.banPerm ? null : moderation.banUntil;
    leaveGame();
    pause.show({
      kind: 'ban', title: until ? 'Du hast eine Pause' : 'Du bist gesperrt',
      text: moderation.banWhy ? `Grund: ${moderation.banWhy}` : until ? 'Der Besitzer der Seite hat dich für eine Weile gesperrt.' : 'Der Besitzer der Seite hat deinen Zugang gesperrt.',
      until, onZero: () => gate(),
    });
    if (until) wake = Math.min(wake, until - now + 50);
  } else if (st.closed && !isOwner) {
    leaveGame();
    const p = siteCfg.pause || {};
    pause.show({
      kind: 'pause', title: p.title || 'Spielwerk macht Pause',
      text: p.text || (st.until ? 'Die Seite ist gerade gesperrt, aber nicht mehr lange.' : 'Die Seite ist gerade gesperrt. Schau später wieder vorbei.'),
      until: st.until, onZero: () => gate(), owner: account.configured && account.status !== 'member' ? ownerLogin : null,
    });
    if (st.until) wake = Math.min(wake, st.until - now + 50);
  } else {
    const was = pause.shown();
    pause.hide();
    if (was) render();
    // the owner's line and the next closure follow the clock too
    const t = st.closed ? st.until : st.next;
    if (t) wake = Math.min(wake, t - now + 50);
  }
  notice(st, isOwner);
  gameGuard();
  gateTimer = setTimeout(gate, Math.max(500, Math.min(wake, 60e3)));
}
// a line under the header: for the owner what visitors see, for visitors a pause that comes soon
function notice(st, isOwner) {
  let el = $('sw-notice');
  clearInterval(noticeTimer);
  const soon = !isOwner && !st.closed && st.next && st.next - Date.now() < 30 * 60e3;
  const text = isOwner && st.closed ? `Für Besucher macht Spielwerk gerade Pause${st.until ? ` (bis ${pause.when(st.until)})` : ''}. Du siehst die Seite als Besitzer.` : '';
  if (!text && !soon) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'sw-notice';
    el.className = 'sw-notice';
    el.setAttribute('role', 'status');
    document.querySelector('.sw-top')?.after(el);
  }
  if (soon) {
    const tick = () => { const r = st.next - Date.now(); if (r <= 0) { clearInterval(noticeTimer); gate(); return; } el.innerHTML = `Spielwerk macht in <b>${pause.short(r)}</b> Pause.`; };
    tick();
    noticeTimer = setInterval(tick, 1000);
  } else el.innerHTML = `${esc(text)} <a href="#admin">Admin</a>`;
}
// a game that was switched off while it is open: the player is led out (the game saves on the way)
function gameGuard() {
  if (current && !playable(current.id)) {
    const g = byId(current.id);
    unmountGame();
    toast(`${g?.title || 'Dieses Spiel'} macht gerade Pause. Dein Spielstand ist gespeichert.`);
    render();
  }
}
function leaveGame() { if (current) unmountGame(); if (document.body.classList.contains('sw-theater')) theater(false); }
// the owner signs in from the pause screen
function ownerLogin() {
  const wrap = document.createElement('div');
  wrap.className = 'sw-modal';
  wrap.innerHTML = `<div class="sw-modal-box" role="dialog" aria-modal="true" aria-label="Anmelden">
    <span class="sw-eyebrow">Besitzer</span><h2 class="sw-display">Anmelden</h2>
    <form class="sw-form" id="sw-ol"><label class="sw-field"><span>E-Mail-Adresse</span><input name="email" type="email" autocomplete="email" required></label>
    <label class="sw-field"><span>Passwort</span><input name="password" type="password" autocomplete="current-password" required></label>
    <p class="sw-status sw-warn" id="sw-ol-err" hidden></p>
    <div class="sw-row"><button class="sw-btn2" type="submit">Anmelden</button><button class="sw-ghost sw-sm" type="button" data-x>Abbrechen</button></div></form></div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('[data-x]').addEventListener('click', close);
  wrap.querySelector('#sw-ol').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    try { await account.signIn(v.email, v.password); close(); toast('Angemeldet'); } catch (err) { const x = wrap.querySelector('#sw-ol-err'); x.textContent = err?.message || 'Das hat nicht geklappt.'; x.hidden = false; }
  });
  setTimeout(() => wrap.querySelector('input')?.focus(), 30);
}

// ---------- routing ----------
const PAGES = { bestenlisten: 'Bestenlisten', profil: 'Profil', admin: 'Admin' };
const ROUTES = ['start', ...Object.keys(PAGES), ...GAMES.map((g) => g.id)];
const route = () => { let h = ''; try { h = decodeURIComponent(location.hash.replace(/^#/, '')); } catch { h = ''; } h = h.split('/')[0]; h = ALIAS[h] || h; return ROUTES.includes(h) ? h : 'start'; };
// an invite link of Meme Area: #memearea/join/<code>
const inviteCode = () => /^#memearea\/join\/([A-Za-z0-9]{4,8})$/.exec(location.hash)?.[1] || null;
let current = null; // mounted game {id, inst}
let shown = null;
let pendingIntent = null; // set by links that should start the game right away
let boardGame = GAMES[0].id; // game shown on the leaderboards page

function render() {
  const r = route();
  if (current && current.id !== r) unmountGame();
  const section = PAGES[r] ? r : 'start';
  document.querySelectorAll('.sw-nav a, .sw-tabbar a').forEach((a) => (a.dataset.r === section ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const changed = shown !== r;
  shown = r;
  // leaving while a game was still loading: forget that load and the cinema mode it opened
  if (changed && !current) { play.token = null; if (document.body.classList.contains('sw-theater')) theater(false); }
  const g = byId(r);
  if (g) view.style.setProperty('--game', g.accent || ''); else view.style.removeProperty('--game');
  if (!g) pendingIntent = null;
  if (r === 'start') home();
  else if (r === 'bestenlisten') boards();
  else if (r === 'profil') profilePage();
  else if (r === 'admin') adminPage();
  else gamePage(g);
  if (changed) window.scrollTo(0, 0);
  document.title = r === 'start' ? 'Spielwerk' : `${g?.title || PAGES[r]} · Spielwerk`;
}
addEventListener('hashchange', render);

// links can carry what should happen on the page they lead to
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a) return;
  const here = !(e.ctrlKey || e.metaKey || e.shiftKey || e.button);
  pendingIntent = here ? a.dataset.intent || null : null;
  if (here && a.dataset.board && byId(a.dataset.board)) boardGame = a.dataset.board;
}, true);

// live updates from the database: refresh what is on screen, never the playing frame
lb.on(() => {
  updateMe();
  pushLocalBests();
  const r = route();
  if (r === 'start') home();
  else if (r === 'bestenlisten') boards(true);
  else if (r === 'profil') profilePage(true);
  else refreshGameSide(byId(r));
});
profile.on(() => { updateMe(); if (route() === 'profil') profilePage(true); });

// ---------- account and cloud saves ----------
setupAccountUi({
  toast,
  onChange: () => { updateMe(); pushLocalBests(); const r = route(); if (r === 'profil') profilePage(true); else if (byId(r)) refreshGameSide(byId(r)); },
  onSaves: async ({ first }) => {
    // saves from the account arrived. After the first sign-in on a device the page starts anew,
    // so every game reads them; otherwise the page only needs to read its own entries again.
    if (first || current) {
      toast('Spielstände aus deinem Konto geladen');
      await cloud.flush();
      setTimeout(() => location.reload(), 700);
      return;
    }
    profile.load();
    loadSite();
    updateMe();
    render();
  },
});

// After signing in: the best results this device already has go into the lists once, as if
// they had just been played. Each submit only writes what beats the stored entry.
const pushedBests = new Set();
function pushLocalBests() {
  const uid = lb.acct;
  if (!lb.online || !lb.canWrite || !lb.loaded || !uid || pushedBests.has(uid)) return;
  if (cloud.state !== 'idle' || cloud.uid !== account.uid) return; // only once this device's saves belong to this account
  pushedBests.add(uid);
  const name = profile.name, mineDoc = lb.myDoc() || {};
  const run = (f) => { try { f(); } catch (e) { console.warn('Spielwerk: Bestwert nicht übernommen', e); } };
  run(() => {
    const R = racing(), ids = new Set([...TRACKS.map((t) => t.id), dailyId()]);
    for (const [id, t] of Object.entries(R.tracks || {})) {
      if (!ids.has(id) || !(+t?.pb > 0)) continue;
      const prev = mineDoc.times?.[id];
      if (prev && prev.ms <= t.pb) continue;
      let ghost = null;
      try { ghost = localStorage.getItem('polyrush.ghost.' + id); } catch { ghost = null; }
      lb.submit(id, +t.pb, t.cps || [], ghost, name);
    }
  });
  run(() => { const b = fwBest(); if (+b?.score > 0) lb.submitFw(b, name); });
  run(() => { const d = fwDayBest(); if (+d?.score > 0) lb.submitFwDaily(fwDay().id, d, name); });
  run(() => { const u = upLocal(); if (u.h > 0 || u.ms != null) lb.submitUp({ h: u.h, ms: u.ms, falls: 0 }, name); });
  run(() => { const f = ftLocal(); if (+f?.worth > 0) lb.submitFt({ worth: +f.worth, tier: +f.tier || 1, goals: 0, time: 0 }, name); });
  run(() => { const a = aaLocal(); if (+a?.earned > 0) lb.submitAa({ earned: +a.earned, missions: +a.missions || 0, tier: +a.tier || 0 }, name); });
  run(() => { for (const [t] of PB_TABLES) { const b = pbLocal(t); if (b) lb.submitPb(t, { score: b.score, missions: 0, jackpots: 0 }, name); } });
  run(() => { const b = beLocal(); if (b?.stars > 0) lb.submitBe(b, name); });
  run(() => { const r = rpSave(); if (r && (r.stars > 0 || r.levels > 0)) lb.submitRp(r, name); });
  run(() => { const p = psSave(); if (p && (p.jobs > 0 || p.ch > 1)) lb.submitPs(p, name); });
  run(() => {
    const o = oxLocal();
    if (!o) return;
    if (o.stars > 0 || o.level > 1) lb.submitOx(o, name);
    for (const [id, ms] of Object.entries(o.records || {})) if (+ms > 0) lb.submitOxTime(id, +ms, '', name);
    const best = o.best?.[dailyId() + '-special'];
    if (+best > 0) lb.submitOxDaily(dailyId(), { score: +best, stars: 0, mode: '' }, name);
  });
  run(() => { const q = fqLocal(); if (q && (q.mastered > 0 || q.streak > 0)) lb.submitFq({ mastered: q.mastered, streak: q.streak, answers: q.answers }, name); });
  run(() => { const w = wbLocal(); if (w) lb.submitWb(w, name); });
}

function updateMe() {
  $('sw-me-name').textContent = profile.name || 'Gast';
  $('sw-me-av').textContent = (profile.name || '?').slice(0, 1).toUpperCase();
}

// ---------- start page ----------
function card(g) {
  const dev = DEVICES.filter(([k]) => g.controls[k]);
  return `<a class="sw-card" href="#${g.id}" data-id="${g.id}" style="--game:${esc(g.accent)}">
    <div class="sw-thumb">${g.images.frames.map((src, i) => `<img src="${src}" alt="${i ? '' : esc(g.title)}" loading="lazy">`).join('')}${badge(g)}<span class="sw-dev" title="${esc(dev.map((d) => d[1]).join(', '))}">${dev.map(([k]) => ICON[k]).join('')}</span></div>
    <div class="sw-card-b">
      <div class="sw-t">${esc(g.title)}</div>
      <p class="sw-hook">${esc(hook(g))}</p>
    </div>
  </a>`;
}

const FILTERS = () => [['alle', 'Alle'], ...[...new Set(shownGames().map((g) => g.genre))].map((x) => [x, x]), ['Controller', 'Mit Controller'], ['Touch', 'Auf dem Handy']];
let filter = 'alle';
const matches = (g, f) => f === 'alle' || g.genre === f || g.tags.includes(f);
const filtered = () => shownGames().filter((g) => matches(g, filter));

// the stage: one game at a time, the filmstrip below picks another and counts down to the next
let heroIdx = null, heroAuto = true;
let heroList = GAMES;
function heroShow(i, restart) {
  const hero = $('sw-hero');
  if (!hero || !heroList.length) return;
  heroIdx = ((i % heroList.length) + heroList.length) % heroList.length;
  const g = heroList[heroIdx], b = board(g.id), m = mine(g.id), stats = statsText(g.id);
  hero.style.setProperty('--game', g.accent);
  const imgs = [...$('sw-hero-bg').children];
  for (const k of [heroIdx, (heroIdx + 1) % heroList.length]) if (imgs[k] && !imgs[k].getAttribute('src')) imgs[k].src = imgs[k].dataset.src;
  imgs.forEach((im, k) => im.classList.toggle('sw-on', k === heroIdx));
  $('sw-hero-text').innerHTML = `
    <div class="sw-row">${badge(g)}<span class="sw-genre"><i></i>${esc(g.genre)}</span>${stats ? `<span class="sw-stat">${esc(stats)}</span>` : ''}</div>
    <h1 class="sw-display"><a href="#${g.id}">${esc(g.title)}</a></h1>
    <p>${esc(g.tagline)}</p>
    <div class="sw-row">${playable(g.id) ? `<a class="sw-play" href="#${g.id}" data-intent="play">${ICON.play}${m ? 'Weiterspielen' : 'Spielen'}</a>` : '<span class="sw-badge sw-soft">Macht gerade Pause</span>'}<a class="sw-ghost" href="#${g.id}">Mehr zum Spiel</a></div>`;
  $('sw-hero-side').innerHTML = g.noBoard ? `
    <span class="sw-eyebrow">${esc(g.genre)} · online</span>
    <p class="sw-note" style="margin:0;color:#dfe7f3">${esc(g.playHint || g.hook)}</p>
    <div class="sw-mine-line"><span>Dein Stand</span><b>${m ? esc(m.text) : 'noch nicht gespielt'}</b></div>` : `
    <span class="sw-eyebrow">Bestenliste · ${esc(b.metric)}</span>
    <div class="sw-rows">${rowsHtml(b.rows, b.cell, 'Noch kein Eintrag. Platz 1 ist frei.', 3)}</div>
    <div class="sw-mine-line"><span>Dein Stand</span><b>${m ? esc(m.text) : 'noch nicht gespielt'}</b></div>`;
  const strip = $('sw-strip');
  [...strip.children].forEach((bt, k) => bt.setAttribute('aria-selected', String(k === heroIdx)));
  if (restart) {
    strip.classList.remove('sw-run');
    if (heroAuto && !calm()) { void strip.offsetWidth; strip.classList.add('sw-run'); }
  }
}

function homeShell() {
  heroList = shownGames();
  if (heroIdx == null) heroIdx = Math.max(0, heroList.findIndex((g) => g.isNew));
  view.innerHTML = `
    <div id="sw-banner"></div>
    <section class="sw-hero" id="sw-hero" aria-label="Spiele im Rampenlicht">
      <div class="sw-hero-bg" id="sw-hero-bg">${heroList.map((g) => `<img alt="" data-src="${g.images.hero}">`).join('')}</div>
      <div class="sw-hero-body">
        <div class="sw-hero-text" id="sw-hero-text"></div>
        <aside class="sw-hero-side" id="sw-hero-side" aria-label="Bestenliste"></aside>
      </div>
      <div class="sw-strip" id="sw-strip" role="tablist" aria-label="Spiel wählen">${heroList.map((g) => `<button type="button" role="tab" aria-label="${esc(g.title)}" title="${esc(g.title)}"><img src="${g.images.frames[0]}" alt="" loading="lazy"><span><i></i></span></button>`).join('')}</div>
    </section>
    <section id="sw-sec-games"></section>
    <section id="sw-sec-champs"></section>
    <footer class="sw-foot">
      <p>Spielwerk ist eine kleine Sammlung eigener Browserspiele. Spielen geht ohne Konto, auch online; dein Fortschritt bleibt dann in diesem Browser. Mit einem Konto erscheinst du in den Bestenlisten und hast deine Spielstände auf jedem Gerät.</p>
      <nav aria-label="Fusszeile"><a href="#bestenlisten">Bestenlisten</a><a href="#profil">Profil</a></nav>
    </footer>`;
  const strip = $('sw-strip');
  [...strip.children].forEach((bt, k) => bt.addEventListener('click', () => { heroAuto = false; heroShow(k, true); }));
  strip.addEventListener('animationend', (e) => { if (e.animationName === 'sw-fill' && heroAuto) heroShow(heroIdx + 1, true); });
  heroShow(heroIdx, true);
}

function gamesFill() {
  const el = $('sw-sec-games');
  if (!el) return;
  el.innerHTML = `
    <div class="sw-sec-head"><h2>Alle Spiele</h2><span class="sw-muted">${shownGames().length} Spiele, alle direkt im Browser</span>
      <button class="sw-ghost sw-sm sw-sp" id="sw-random" type="button">${ICON.dice}Zufallsspiel</button></div>
    <div class="sw-chips" role="group" aria-label="Filter">${FILTERS().map(([v, l]) => `<button class="sw-chip" type="button" data-f="${esc(v)}" aria-pressed="${v === filter}">${esc(l)}${v === 'alle' ? '' : `<small>${shownGames().filter((g) => matches(g, v)).length}</small>`}</button>`).join('')}</div>
    <div class="sw-grid" id="sw-grid">${filtered().map(card).join('') || '<p class="sw-none">Kein Spiel passt zu diesem Filter.</p>'}</div>`;
  el.querySelectorAll('.sw-chip').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; gamesFill(); }));
  $('sw-random').addEventListener('click', () => {
    const pool = (filtered().length ? filtered() : shownGames()).filter((g) => playable(g.id));
    if (!pool.length) return;
    location.hash = '#' + pool[Math.floor(Math.random() * pool.length)].id;
  });
  wireCards(el);
}

function home() {
  // the stage is built again when the list of games changed (a game switched on or off)
  if (!$('sw-hero') || heroList.map((g) => g.id).join() !== shownGames().map((g) => g.id).join()) homeShell(); else heroShow(heroIdx, false);
  paintInvitation();
  const bn = $('sw-banner');
  if (bn) {
    // drawn again only when the text changed, so the entrance plays once
    const html = bannerHtml(), key = siteCfg.banner || '';
    if (bn.dataset.text !== key) { bn.dataset.text = key; bn.innerHTML = html; wireBanner(bn); }
  }
  gamesFill();
  // one line per game: who leads, and where you stand
  $('sw-sec-champs').innerHTML = `
    <div class="sw-sec-head"><h2>Rekordhalter</h2><span class="sw-muted">Wer gerade vorne liegt</span><a class="sw-more-link sw-sp" href="#bestenlisten">Alle Bestenlisten${ICON.arrow}</a></div>
    <div class="sw-champs">${shownGames().filter((g) => !g.noBoard).map((g) => {
      const b = board(g.id), top = b.rows[0], mi = b.rows.findIndex((r) => r.me);
      return `<a class="sw-champ" href="#bestenlisten" data-board="${g.id}">
        <img src="${g.images.frames[0]}" alt="" loading="lazy">
        <span><strong>${esc(g.title)}</strong><small>${esc(b.metric)}</small></span>
        <span class="sw-lead"><small>Platz 1</small><span class="sw-cv">${top ? `<b>${esc(top.name)}</b><span>${b.cell(top)}</span>` : '<span>noch frei</span>'}</span></span>
        <span><small>Du</small><span class="sw-cv">${mi >= 0 ? `<b>Platz ${mi + 1}</b><span>${b.cell(b.rows[mi])}</span>` : '<span>noch kein Eintrag</span>'}</span></span>
        ${ICON.chev}</a>`;
    }).join('')}</div>
    <div style="margin-top:14px">${statusHtml()}</div>`;
}

// screenshots cross-fade while the pointer rests on a card
function wireCards(root) {
  root.querySelectorAll('.sw-card').forEach((c) => {
    const imgs = [...c.querySelectorAll('.sw-thumb img')];
    let t = null, k = 0;
    const show = (i) => imgs.forEach((im, j) => { im.style.opacity = j === i ? '1' : '0'; });
    c.addEventListener('mouseenter', () => { if (calm()) return; clearInterval(t); t = setInterval(() => { k = (k + 1) % imgs.length; show(k); }, 1100); });
    c.addEventListener('mouseleave', () => { clearInterval(t); k = 0; show(0); });
  });
}

// ---------- game page ----------
let active = false;
function setActive(on) {
  active = on;
  $('sw-frame')?.classList.toggle('sw-active', on && !!current);
}
document.addEventListener('pointerdown', (e) => {
  const f = $('sw-frame');
  setActive(!!f && f.contains(e.target));
}, true);
// while a game has focus the page must not scroll with the arrow keys or the space bar
addEventListener('keydown', (e) => {
  if (!current || !active) return;
  const t = e.target;
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.code)) e.preventDefault();
});

const small = () => matchMedia('(max-width: 760px)').matches || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

function related(g) {
  const score = (x) => (x.genre === g.genre ? 3 : 0) + x.tags.filter((t) => g.tags.includes(t)).length;
  return shownGames().filter((x) => x.id !== g.id).map((x, i) => [x, score(x), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 4).map((x) => x[0]);
}

function gamePage(g) {
  if (current && current.id === g.id && $('sw-frame')) { pendingIntent = null; refreshGameSide(g); return; }
  // a hidden game is not there for visitors (its data stays)
  if (gameState(g.id) === 2 && owner !== true) {
    pendingIntent = null;
    view.innerHTML = `<div class="sw-page-head"><span class="sw-eyebrow">Spiel</span><h1 class="sw-display">Gerade nicht verfügbar</h1><p>Dieses Spiel ist im Moment ausgeschaltet. Deine Spielstände und die Bestenliste bleiben erhalten.</p></div><a class="sw-more-link" href="#">${ICON.back}Alle Spiele</a>`;
    return;
  }
  const invite = g.id === 'memearea' ? inviteCode() : null;
  if (invite) { try { history.replaceState(null, '', '#memearea'); } catch { /* old browser */ } }
  const intent = playable(g.id) ? (invite ? `join:${invite}` : pendingIntent) : null;
  pendingIntent = null;
  const tabs = DEVICES.filter(([k]) => g.controls[k]);
  const shots = [g.images.hero, ...g.images.frames];
  const hint = g.playHint || (g.id === 'firnwache' ? 'Maus und Tastatur, Controller oder Touch mit Zielhilfe.' : 'Tastatur, Controller oder Touch.');
  view.innerHTML = `
    <div class="sw-ghead">
      <a class="sw-more-link" href="#">${ICON.back}Alle Spiele</a>
      <span class="sw-genre"><i></i>${esc(g.genre)}</span>
      <span class="sw-stat" id="sw-gstats"></span>
    </div>
    <div class="sw-playrow">
      <section class="sw-stage" id="sw-stage">
        <div class="sw-frame${g.tall ? ' sw-tall' : ''}" id="sw-frame">
          <div class="sw-gmount" id="sw-gmount"></div>
          <div class="sw-splash" id="sw-splash">
            <img src="${g.images.hero}" alt="">
            <div class="sw-splash-in">
              <div class="sw-row">${badge(g)}<span class="sw-genre"><i></i>${esc(g.genre)}</span></div>
              <h1 class="sw-display">${esc(g.title)}</h1>
              <p>${esc(hook(g))}</p>
              ${playable(g.id) ? `<button class="sw-play" id="sw-play" type="button">${ICON.play}Spielen</button>
              <small>${esc(hint)}${gameState(g.id) && owner === true ? ' · Für Besucher ausgeschaltet, du kannst es testen.' : ''}</small>` : '<span class="sw-badge sw-paused">Macht gerade Pause</span><small>Dieses Spiel ist im Moment ausgeschaltet. Deine Spielstände und die Bestenliste bleiben erhalten.</small>'}
            </div>
          </div>
        </div>
        <div class="sw-bar">
          <div class="sw-ttl"><img src="${g.images.frames[0]}" alt=""><div><strong>${esc(g.title)}</strong><span>${esc(g.genre)} · Spielwerk</span></div></div>
          <span id="sw-likes"></span>
          <button class="sw-tool" id="sw-theater" type="button" aria-pressed="false" title="Kinomodus">${ICON.theater}<span>Kinomodus</span></button>
          <button class="sw-tool" id="sw-fs" type="button" title="Vollbild">${ICON.full}<span>Vollbild</span></button>
        </div>
      </section>
      <aside class="sw-side">
        <div class="sw-panel" id="sw-gboard"></div>
        <div class="sw-panel sw-ownbox" id="sw-gmine"></div>
      </aside>
    </div>
    <section class="sw-info">
      <div class="sw-about">
        <h2 class="sw-display">${esc(g.title)}</h2>
        <p class="sw-lede">${esc(g.tagline)}</p>
        <div class="sw-shots">${shots.map((src, i) => `<button type="button" data-shot="${i}" aria-label="Screenshot ${i + 1} vergrössern"><img src="${src}" alt="" loading="lazy"></button>`).join('')}</div>
        ${g.desc.map((p) => `<p>${esc(p)}</p>`).join('')}
        <div class="sw-tags">${g.tags.map((t) => `<span class="sw-tag">${esc(t)}</span>`).join('')}</div>
      </div>
      <div class="sw-aside">
        <div class="sw-panel">
          <h3>So spielst du</h3>
          <div class="sw-ctl-tabs" role="tablist">${tabs.map(([k, l], i) => `<button type="button" role="tab" data-k="${k}" aria-selected="${i === 0}">${ICON[k]}${esc(l)}</button>`).join('')}</div>
          <dl class="sw-keys" id="sw-keys"></dl>
        </div>
        <div class="sw-panel">
          <h3>Auf einen Blick</h3>
          <dl class="sw-facts">${g.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        </div>
      </div>
    </section>
    <section>
      <div class="sw-sec-head"><h2>Mehr Spiele</h2><a class="sw-more-link sw-sp" href="#">Alle ${shownGames().length} ansehen${ICON.arrow}</a></div>
      <div class="sw-grid">${related(g).map(card).join('')}</div>
    </section>`;
  const keys = (k) => { $('sw-keys').innerHTML = g.controls[k].map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join(''); };
  // show the controls of the device in the player's hands first
  const first = small() && g.controls.touch ? 'touch' : tabs[0][0];
  keys(first);
  view.querySelectorAll('.sw-ctl-tabs button').forEach((b) => {
    b.setAttribute('aria-selected', String(b.dataset.k === first));
    b.addEventListener('click', () => {
      view.querySelectorAll('.sw-ctl-tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      keys(b.dataset.k);
    });
  });
  view.querySelectorAll('[data-shot]').forEach((b) => b.addEventListener('click', () => openShots(shots, +b.dataset.shot, b)));
  $('sw-play')?.addEventListener('click', () => start(g, null));
  $('sw-theater').addEventListener('click', () => theater(!document.body.classList.contains('sw-theater')));
  $('sw-fs').addEventListener('click', fullscreen);
  if (!canFullscreen()) $('sw-fs').hidden = true;
  wireCards(view);
  refreshGameSide(g);
  // drawn again while the game is still loading (e.g. saves from the account arrived): the game will
  // mount into this new frame, so its start picture must not cover it
  if (play.token && !current) $('sw-splash').hidden = true;
  if (intent) start(g, intent);
}

// Before a game starts: a device without the input the game needs (no touch controls, and neither
// mouse nor keyboard) gets a short message first, with the choice to start anyway (portal/compat.js).
function start(g, intent) {
  if (current || play.token) return;
  const frame = $('sw-frame');
  if (!frame || !lacking(g) || document.querySelector('.sw-compat')) { play(g, intent); return; }
  showNotice(frame, g, { onPlay: () => play(g, intent), onBack: () => { location.hash = '#'; } });
}

function refreshGameSide(g) {
  if (!g || !$('sw-gboard')) return;
  $('sw-gstats').textContent = statsText(g.id);
  // likes
  const L = likeInfo(g.id);
  $('sw-likes').innerHTML = `
    <button class="sw-tool" id="sw-like" type="button" aria-pressed="${L.mine === 1}" aria-label="Gefällt mir">${ICON.up}<span class="sw-n">${L.up}</span></button>
    <button class="sw-tool" id="sw-dislike" type="button" aria-pressed="${L.mine === -1}" aria-label="Gefällt mir nicht">${ICON.down}<span class="sw-n">${L.down}</span></button>`;
  $('sw-like').addEventListener('click', () => vote(g.id, L.mine === 1 ? 0 : 1));
  $('sw-dislike').addEventListener('click', () => vote(g.id, L.mine === -1 ? 0 : -1));
  // a party game without leaderboard: how a game goes
  if (g.noBoard) {
    $('sw-gboard').innerHTML = `
      <div class="sw-panel-h"><h3>So läuft eine Partie</h3></div>
      <ol class="sw-note" style="margin:0;padding-left:18px;display:grid;gap:6px"><li>Lobby öffnen oder einer beitreten (Code oder Spielersuche).</li><li>Zufällige Vorlage bekommen, mit Text zum Meme machen.</li><li>Alle Memes nacheinander bewerten: ▲ +1000, neutral, ▼ −1000.</li><li>Nach allen Runden gewinnt, wer die meisten Punkte hat.</li></ol>
      <p class="sw-note">${esc(board(g.id).note)}</p>`;
  } else if (document.activeElement?.id !== 'sw-gpick') {
    const b = board(g.id);
    $('sw-gboard').innerHTML = `
      <div class="sw-panel-h"><h3>Bestenliste</h3><a class="sw-more-link" href="#bestenlisten" data-board="${g.id}">Ganze Liste${ICON.arrow}</a></div>
      ${pickerHtml(b, 'sw-gpick')}
      <div class="sw-rows">${rowsHtml(b.rows, b.cell, b.empty, 10)}</div>
      <p class="sw-note">${esc(b.note)}</p>
      ${statusHtml()}`;
    $('sw-gpick')?.addEventListener('change', (e) => { pick[g.id] = e.target.value; e.target.blur(); refreshGameSide(g); });
  }
  const m = mine(g.id);
  $('sw-gmine').innerHTML = `
    <div class="sw-panel-h"><h3>Dein Stand</h3><a class="sw-more-link" href="#profil">Profil${ICON.arrow}</a></div>
    ${m ? `<strong>${esc(m.text)}</strong>${progBar(m)}` : `<p class="sw-note">Noch nicht gespielt. Dein Fortschritt wird ${account.signedIn ? 'in deinem Konto' : 'in diesem Browser'} gespeichert.</p>`}`;
}

function vote(id, v) {
  site.likes[id] = v;
  saveSite();
  if (lb.online && lb.canWrite) lb.setLike(id, v, profile.name);
  else toast(v ? (account.configured ? 'Danke! Mit einem Konto zählt deine Bewertung für alle. Jetzt bleibt sie auf diesem Gerät.' : 'Danke! Deine Bewertung bleibt auf diesem Gerät.') : 'Bewertung entfernt.');
  refreshGameSide(byId(id));
}

async function play(g, intent) {
  if (current || play.token) return;
  if (!playable(g.id)) { toast(`${g.title} macht gerade Pause.`); return; }
  const splash = $('sw-splash'), frame = $('sw-frame');
  splash.hidden = true;
  const loading = document.createElement('div');
  loading.className = 'sw-loading';
  loading.textContent = `${g.title} wird geladen …`;
  frame.appendChild(loading);
  setActive(true);
  if (small()) { theater(true); fullscreen(true); }
  const token = (play.token = {});
  try {
    // the saves from the account first (at most a few seconds), so the game starts with them
    const [mod] = await Promise.all([g.load(), Promise.race([cloud.ready, new Promise((r) => setTimeout(r, 4000))])]);
    if (play.token !== token || route() !== g.id) return;
    const ctx = {
      isActive: () => active,
      activate: () => setActive(true),
      onStart: () => lb.markSeen(g.id, profile.name),
      intent: intent === 'play' ? null : intent,
    };
    current = { id: g.id, inst: mod.mount($('sw-gmount'), ctx) };
    setActive(true);
    lb.markSeen(g.id, profile.name);
  } catch (err) {
    console.error(err);
    if (play.token === token) play.token = null;
    loading.textContent = 'Das Spiel konnte nicht geladen werden. Lade die Seite neu und versuch es nochmal.';
    return;
  }
  loading.remove();
}

function unmountGame() {
  play.token = null;
  if (current) { try { current.inst.unmount(); } catch (e) { console.warn(e); } setTimeout(() => cloud.flush(), 300); }
  current = null;
  active = false;
  theater(false);
  if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
}

function theater(on) {
  document.body.classList.toggle('sw-theater', on);
  $('sw-theater')?.setAttribute('aria-pressed', String(on));
  const lbl = $('sw-theater')?.querySelector('span');
  if (lbl) { lbl.textContent = on ? 'Kinomodus beenden' : 'Kinomodus'; $('sw-theater').title = lbl.textContent; }
}

// Fullscreen for elements: not on iPhones (only videos may go fullscreen there), and not when
// the frame around the page forbids it. Then the button disappears and the cinema mode fills
// the whole window instead.
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
function canFullscreen() {
  const f = $('sw-frame');
  return !!f && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(f.requestFullscreen || f.webkitRequestFullscreen);
}
function fullscreen(quiet) {
  const f = $('sw-frame');
  if (!f) return;
  if (fsElement()) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); return; }
  const fail = () => {
    $('sw-fs')?.setAttribute('hidden', '');
    theater(true);
    if (quiet !== true) toast('Vollbild erlaubt dieses Gerät nicht. Der Kinomodus füllt jetzt den ganzen Bildschirm.');
  };
  if (!canFullscreen()) { fail(); return; }
  try {
    const p = f.requestFullscreen ? f.requestFullscreen({ navigationUI: 'hide' }) : f.webkitRequestFullscreen();
    if (p && p.catch) p.catch(fail);
  } catch { fail(); }
}
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => {
  const lbl = $('sw-fs')?.querySelector('span');
  if (lbl) { lbl.textContent = fsElement() ? 'Vollbild beenden' : 'Vollbild'; $('sw-fs').title = lbl.textContent; }
});

// ---------- screenshots ----------
const shotBox = { list: [], i: 0, from: null };
function openShots(shots, i, from) {
  Object.assign(shotBox, { list: shots, i, from });
  $('sw-lb-img').src = shots[i];
  $('sw-lb').hidden = false;
  $('sw-lb-x').focus();
}
function stepShot(d) {
  shotBox.i = (shotBox.i + d + shotBox.list.length) % shotBox.list.length;
  $('sw-lb-img').src = shotBox.list[shotBox.i];
}
function closeShots() {
  if ($('sw-lb').hidden) return;
  $('sw-lb').hidden = true;
  shotBox.from?.focus?.();
}
$('sw-lb').addEventListener('click', (e) => { if (e.target === e.currentTarget || e.target.id === 'sw-lb-img') closeShots(); });
$('sw-lb-x').addEventListener('click', closeShots);
$('sw-lb-prev').addEventListener('click', () => stepShot(-1));
$('sw-lb-next').addEventListener('click', () => stepShot(1));
addEventListener('hashchange', closeShots);

// ---------- leaderboards ----------
function boards(live) {
  // a live update must not close an open list of tracks or machines
  if (live && document.activeElement?.id === 'sw-bpick' && $('sw-bl')) return;
  const games = shownGames().filter((x) => !x.noBoard);
  const g = games.find((x) => x.id === boardGame) || games[0] || GAMES.find((x) => !x.noBoard), b = board(g.id), cell = b.cellFull || b.cell;
  const mi = b.rows.findIndex((r) => r.me);
  const pod = (k) => {
    const r = b.rows[k];
    return `<div class="sw-pod sw-pod${k + 1}${r ? '' : ' sw-free'}${r?.me ? ' sw-me' : ''}">
      <span class="sw-avatar">${r ? esc((r.name || '?').slice(0, 1).toUpperCase()) : '–'}</span>
      <strong>${r ? esc(r.name) + (r.me && r.name !== 'Du' ? ' (du)' : '') : 'noch frei'}</strong>
      <span class="sw-pv">${r ? cell(r) : '&nbsp;'}</span>
      <div class="sw-pod-b">${k + 1}</div></div>`;
  };
  const rest = b.rows.slice(3, 50);
  view.innerHTML = `
    <div class="sw-page-head"><h1 class="sw-display">Bestenlisten</h1><p>Bestwerte aller, die diese Seite öffnen. Wähl ein Spiel und sieh, wer vorne liegt.</p></div>
    <div class="sw-btabs" role="tablist" aria-label="Spiel">${games.map((x) => `<button class="sw-btab" type="button" role="tab" data-g="${x.id}" aria-selected="${x.id === g.id}"><img src="${x.images.frames[0]}" alt="" loading="lazy">${esc(x.title)}</button>`).join('')}</div>
    <div class="sw-bl" id="sw-bl" style="--game:${esc(g.accent)}">
      <section class="sw-panel">
        <div class="sw-panel-h"><div><span class="sw-eyebrow">${esc(b.metric)}</span><h2>${esc(g.title)}</h2></div>${pickerHtml(b, 'sw-bpick')}</div>
        <div class="sw-podium">${pod(1)}${pod(0)}${pod(2)}</div>
        ${b.rows.length ? '' : `<p class="sw-none">${esc(b.empty)}</p>`}
        ${rest.length ? `<div class="sw-rows">${rest.map((r, i) => `<div class="sw-rw${r.me ? ' sw-mine' : ''}"><span class="sw-rk">${i + 4}</span><span class="sw-nm">${esc(r.name)}${r.me && r.name !== 'Du' ? ' (du)' : ''}</span><span class="sw-vl">${cell(r)}</span></div>`).join('')}</div>` : ''}
      </section>
      <aside class="sw-side">
        <div class="sw-panel">
          <span class="sw-eyebrow">Dein Platz</span>
          ${mi >= 0 ? `<div class="sw-place">${mi + 1}.<small>von ${b.rows.length} · ${cell(b.rows[mi])}${mi > 0 ? `<br>Vor dir: ${esc(b.rows[mi - 1].name)}` : '<br>Du führst die Liste an.'}</small></div>` : `<p class="sw-note">Du stehst noch nicht in dieser Liste. Spiel ${esc(g.title)}, dann erscheint dein Bestwert hier.</p>`}
          ${playable(g.id) ? `<a class="sw-play sw-sm" href="#${g.id}" data-intent="play" style="justify-self:start">${ICON.play}${esc(g.title)} spielen</a>` : '<span class="sw-note">Dieses Spiel macht gerade Pause.</span>'}
        </div>
        <div class="sw-panel">
          <span class="sw-eyebrow">So wird gewertet</span>
          <p class="sw-note">${esc(b.note)}</p>
          <p class="sw-note">Die Werte meldet das Spiel selbst. Spielwerk prüft Format und Grenzen, kann ein Ergebnis ohne eigenen Server aber nicht nachspielen.</p>
          ${statusHtml()}
        </div>
      </aside>
    </div>`;
  view.querySelectorAll('.sw-btab').forEach((t) => t.addEventListener('click', () => { boardGame = t.dataset.g; boards(); view.querySelector('.sw-btab[aria-selected="true"]')?.focus(); }));
  view.querySelector('.sw-btab[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  $('sw-bpick')?.addEventListener('change', (e) => { pick[g.id] = e.target.value; e.target.blur(); boards(); });
}

// ---------- profile ----------
function profileDetails(id) {
  const kv = (rows) => `<div class="sw-kv">${rows.map(([k, v]) => `<span>${esc(k)}</span><span>${v}</span>`).join('')}</div>`;
  switch (id) {
    case 'memearea': { const m = maSave() || { games: 0, wins: 0, rounds: 0, memes: 0, best: 0, perfect: 0 }; return kv([['Partien · Siege', `${fmtNum(m.games)} · ${fmtNum(m.wins)}`], ['Runden gespielt', fmtNum(m.rounds)], ['Memes gemacht', fmtNum(m.memes)], ['Bestes Meme', `${m.best > 0 ? '+' : ''}${fmtNum(m.best)} Punkte`], ['Perfekte Memes (alle ▲)', fmtNum(m.perfect)]]); }
    case 'overdrive': { const m = oxLocal(); return kv([['Karriere-Sterne', `${m.stars} / ${OX_STARS}`], ['Autos in der Garage', `${m.cars} / 60`], ['Level', m.level], ['Rennen · Siege', `${fmtNum(m.races)} · ${fmtNum(m.wins)}`], ['Knockdowns', fmtNum(m.kd)], ['Gefahrene km', fmtNum(m.km)], ['Zeitrekorde', Object.keys(m.records).length]]); }
    case 'wabbelball': { const m = wbSave(); if (!m) return kv([['Stufe', '1']]); return kv([['Stufe · Erfahrung', `${m.level} · ${fmtNum(m.xp)} EP`], ['Matches · Siege', `${fmtNum(m.matches)} · ${fmtNum(m.wins)}`], ['Siege gegen den Experten', fmtNum(m.expert)], ['Online-Matches · Siege', `${fmtNum(m.onlineM)} · ${fmtNum(m.onlineW)}`], ['Längster Ballwechsel', `${m.rally} Berührungen`], ['Schnellster Ball', `${m.kmh} km/h`], ['Übungen geschafft', `${m.drills} / 6`], ['Erfolge', `${m.ach} / ${WB_ACH}`]]); }
    case 'flaggen': { const m = fqLocal(); return kv([['Beherrscht', `${m.mastered} / ${FQ_TOTAL}`], ['Fast gelernt', m.almost], ['Quizrunden', fmtNum(m.rounds)], ['Antworten · richtig', `${fmtNum(m.answers)} · ${m.answers ? Math.round((m.right / m.answers) * 100) : 0} %`], ['Längste Serie', m.streak], ['Offene Fehler', m.errors], ['Angeschaute Lernkarten', fmtNum(m.cards)]]); }
    case 'pcstore': { const m = psSave(); return kv([['Kapitel', `${m.ch} · ${esc(PS_CH[m.ch - 1])}`], ['Spieltag', m.day], ['Aufträge erledigt', fmtNum(m.jobs)], ['Verdient', psEur(m.earned)], ['Kontostand', psEur(m.money)], ['Bewertung', m.rating ? `${m.rating.toFixed(1).replace('.', ',')} ★` : '–'], ['Verkäufe im Laden', fmtNum(m.sales)], ['Personal', m.staff]]); }
    case 'bridge': { const m = beLocal(); return kv([['Levels geschafft', `${m.levels} / 36`], ['Tests', m.runs], ['Fahrzeuge über Brücken', m.crossings], ['Gebrochene Bauteile', m.breaks], ['Sandbox-Brücken', m.slots]]); }
    case 'rope': { const m = rpSave(); return kv([['Levels gelöst', `${m.levels} / 60`], ['Mit drei Sternen', m.three], ['Seile durchtrennt', m.cuts], ['Erfolge', `${m.ach} / 15`]]); }
    case 'pinball': { const d = pbSave(), m = pbMine(); return kv([...PB_TABLES.map(([t, name]) => [name, +d?.tables?.[t]?.best ? fmtNum(d.tables[t].best) : '–']), ['Partien · Spielzeit', `${m.games} · ${Math.round(m.time / 60)} min`], ['Multiballs · Jackpots', `${m.multiballs} · ${m.jackpots}`], ['Erfolge', `${m.ach} / 13`]]); }
    case 'aircraft': { const m = aaSave(); return kv([['Verdient', `${fmtCr(m.earned)} Cr`], ['Kontostand', `${fmtNum(m.money)} Cr`], ['Aufträge erfüllt', m.missions], ['Flugzeuge im Hangar', m.designs], ['Forschungen', `${m.techs} / 19`], ['Entdeckungen · Herausforderungen', `${m.found} · ${m.challenges}`]]); }
    case 'factory': { const b = ftLocal(), m = ftSave(); return kv([['Höchster Firmenwert', b ? `${fmtCr(b.worth)} Cr` : '–'], ['Forschungsstufe', b ? esc(b.tier) : '–'], ['Kontostand jetzt', m ? `${fmtNum(m.money)} Cr` : '–'], ['Ziele erreicht', m ? `${m.goals} / 18` : '–'], ['Gebäude und Bänder', m ? fmtNum(m.ents) : '–']]); }
    case 'hoehenrausch': { const up = upSave(), b = up.best || {}; return kv([['Höchster Punkt', b.h ? `${Math.round(b.h)} m` : '–'], ['Bestzeit bis zum Gipfel', b.ms != null ? fmtTime(b.ms) : '–'], ['Mit Rastplätzen', b.easyMs != null ? fmtTime(b.easyMs) : '–'], ['Edelweiss gefunden', `${(up.edels || []).filter(Boolean).length} / 5`], ['Laufender Aufstieg', up.save ? `${Math.round(up.save.p?.[1] || 0)} m` : '–']]); }
    case 'firnwache': { const b = fwBest(), d = fwDayBest(); return kv([['Bestwert', fmtNum(b.score)], ['Höchste Welle', esc(b.wave)], ['Abschüsse im besten Einsatz', esc(b.kills ?? '–')], ['Treffer', b.acc != null ? `${Math.round(b.acc * 100)} %` : '–'], [`Tageseinsatz heute (${fwDay().mod.name})`, d ? fmtNum(d.score) : '–']]); }
    default: {
      const R = racing(), counts = [0, 0, 0, 0, 0];
      let done = 0;
      for (const t of TRACKS) { const r = R.tracks?.[t.id]; if (r?.finished) done++; counts[r?.medal || 0]++; }
      const daily = trackPb(dailyId());
      return `<div class="sw-medals">${[4, 3, 2, 1].map((k) => `<span title="${esc(MEDALS[k].name)}"><i style="--c:${esc(MEDALS[k].color)}"></i>${counts[k]}</span>`).join('')}</div>`
        + kv([['Kampagne beendet', `${done} / ${TRACKS.length}`], ['Tagesstrecke heute', daily != null ? fmtTime(daily) : '–'], ['Eigene Strecken', Array.isArray(R.custom) ? R.custom.length : 0]]);
    }
  }
}

function profilePage(keepInput) {
  // do not replace the fields while someone types in them
  const ae = document.activeElement;
  if (keepInput && (ae?.id === 'sw-pname' || ($('sw-account')?.contains(ae) && ae.tagName === 'INPUT'))) return;
  const states = shownGames().map((g) => [g, mine(g.id)]);
  const started = states.filter(([, m]) => m).length;
  const stars = (beLocal()?.stars || 0) + (rpSave()?.stars || 0);
  const firsts = lb.online ? shownGames().filter((g) => !g.noBoard && board(g.id).rows[0]?.me).length : null;
  const liked = shownGames().filter((g) => likeInfo(g.id).mine === 1);
  // played games first, in the order of the catalogue
  states.sort((a, b) => !!b[1] - !!a[1]);
  view.innerHTML = `
    <section class="sw-id">
      <span class="sw-avatar">${esc((profile.name || '?').slice(0, 1).toUpperCase())}</span>
      <div class="sw-id-b">
        <span class="sw-eyebrow">Dein Profil</span>
        <h1 class="sw-display">${esc(profile.name || 'Noch ohne Namen')}</h1>
        <form class="sw-namebox" id="sw-pform"><input id="sw-pname" maxlength="18" autocomplete="nickname" aria-label="Dein Name in den Bestenlisten" placeholder="z. B. Gletscherfuchs" value="${esc(profile.name)}"><button class="sw-btn2" type="submit">Speichern</button></form>
        <p class="sw-note">Unter diesem Namen spielst du online und erscheinst in den Bestenlisten.</p>
        ${statusHtml()}
      </div>
    </section>
    <section class="sw-panel sw-account" id="sw-account" aria-label="Konto"></section>
    <section class="sw-sums" aria-label="Überblick">
      <div class="sw-sum"><span class="sw-eyebrow">Spiele gespielt</span><b>${started}<small> / ${states.length}</small></b></div>
      <div class="sw-sum"><span class="sw-eyebrow">Sterne gesammelt</span><b>${stars}<small> / ${BE_STARS + RP_STARS}</small></b></div>
      <div class="sw-sum"><span class="sw-eyebrow">Listen angeführt</span><b>${firsts == null ? '–' : firsts}</b></div>
      <div class="sw-sum"><span class="sw-eyebrow">Gefällt dir</span><b>${liked.length}</b></div>
    </section>
    <section>
      <div class="sw-sec-head"><h2>Dein Fortschritt</h2><span class="sw-muted">${account.signedIn ? 'Gespeichert in deinem Konto und in diesem Browser' : 'Gespeichert in diesem Browser'}</span></div>
      <div class="sw-prof">${states.map(([g, m]) => `<article class="sw-pcard${m ? '' : ' sw-idle'}" style="--game:${esc(g.accent)}">
        <a class="sw-pcard-top" href="#${g.id}"><img src="${g.images.frames[0]}" alt="" loading="lazy"><strong>${esc(g.title)}</strong></a>
        <div class="sw-pcard-b">${m ? `<strong class="sw-num">${esc(m.text)}</strong>${progBar(m)}${profileDetails(g.id)}` : `<p class="sw-note">Noch nicht gespielt. ${esc(hook(g))}</p><a class="sw-ghost sw-sm" href="#${g.id}" style="justify-self:start">Ausprobieren${ICON.arrow}</a>`}</div>
      </article>`).join('')}</div>
    </section>
    ${liked.length ? `<p class="sw-note">Daumen hoch von dir: ${esc(liked.map((g) => g.title).join(', '))}.</p>` : '<p class="sw-note">Noch nichts bewertet. Daumen hoch gibt es unter jedem Spiel.</p>'}`;
  paintAccount();
  $('sw-pform').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = trySetName($('sw-pname').value);
    if (!err) { toast('Name gespeichert'); $('sw-pname').blur(); profilePage(); }
    else toast(err);
  });
}

// ---------- search ----------
const q = $('sw-q'), results = $('sw-results');
let hit = 0;
function search() {
  const s = q.value.trim().toLowerCase();
  if (!s) { results.hidden = true; return; }
  const hits = shownGames().filter((g) => [g.title, g.genre, ...g.tags, g.tagline].join(' ').toLowerCase().includes(s));
  hit = 0;
  results.innerHTML = hits.length
    ? hits.map((g, i) => `<a href="#${g.id}"${i ? '' : ' class="sw-on"'}><img src="${g.images.frames[0]}" alt=""><span><strong>${esc(g.title)}</strong><small>${esc(g.genre)} · ${esc(hook(g))}</small></span></a>`).join('')
    : `<div class="sw-empty">Kein Spiel zu «${esc(q.value.trim())}».</div>`;
  results.hidden = false;
}
function closeSearch() { results.hidden = true; q.value = ''; q.blur(); }
q.addEventListener('input', search);
q.addEventListener('focus', search);
q.addEventListener('keydown', (e) => {
  const links = [...results.querySelectorAll('a')];
  if (e.key === 'Escape') closeSearch();
  else if (e.key === 'Enter') { const a = links[hit]; if (a && !results.hidden) { location.hash = a.getAttribute('href'); closeSearch(); } }
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && links.length) {
    e.preventDefault();
    hit = (hit + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    links.forEach((a, i) => a.classList.toggle('sw-on', i === hit));
    links[hit].scrollIntoView?.({ block: 'nearest' });
  }
});
results.addEventListener('click', (e) => { if (e.target.closest('a')) closeSearch(); });
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.sw-search')) results.hidden = true; });

// keys of the site itself; a running game keeps all of its keys
addEventListener('keydown', (e) => {
  const box = !$('sw-lb').hidden;
  if (box) {
    if (e.key === 'Escape') closeShots();
    else if (e.key === 'ArrowLeft') stepShot(-1);
    else if (e.key === 'ArrowRight') stepShot(1);
    return;
  }
  const t = e.target;
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t?.isContentEditable) return;
  if (current || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.sw-modal')) return;
  if (e.key === '/') { e.preventDefault(); q.focus(); }
});

loadCachedCfg();
updateMe();
render();
gate();
bootSite();
// the owner's directory of names: this browser's name (guest or account), when it is known
account.on(() => { if (account.uid && account.status !== 'loading') directory.touch(); });
profile.on(() => directory.touch());
