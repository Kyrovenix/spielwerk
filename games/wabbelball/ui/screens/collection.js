// Customisation (colours, looks, balls, beaches, name), progress with achievements, statistics.
import { h, button, tabs, icon } from '../dom.js';
import { frame } from './menu.js';
import { T, fmtTime, fmtDate, fmtDateTime } from '../../data/texts.js';
import { COLORS, SKINS, BALLS, MAPS } from '../../data/content.js';
import { isUnlocked, unlockText, levelInfo, roadmap, KIND_NAMES, MAX_LEVEL } from '../../data/progression.js';
import { ACHIEVEMENTS } from '../../data/achievements.js';
import { AI_LEVELS } from '../../core/ai.js';
import { MODES } from '../../core/rules.js';
import { blobCanvas, ballCanvas, mapCanvas } from '../previews.js';
import { drawBlobPreview } from '../../render/blob.js';
import { drawBallPreview } from '../../render/ball.js';
import { cleanName } from '../../save/store.js';

export function customizeScreen(app, params) {
  const p = app.data, C = T.custom;
  let tab = params.tab || 'colors';
  const big = h('canvas', { width: 220, height: 240, 'aria-hidden': 'true', style: { width: '150px', height: '164px' } });
  const ballC = h('canvas', { width: 120, height: 120, 'aria-hidden': 'true', style: { width: '64px', height: '64px' } });
  let t = 0;
  const preview = () => { drawBlobPreview(big, p.player.skin, p.player.color, 'happy', t); drawBallPreview(ballC, p.player.ball, t * 2); };
  const nameIn = h('input', { class: 'wb-input', type: 'text', maxlength: '16', value: p.player.name, autocomplete: 'off', 'aria-label': C.name });
  nameIn.addEventListener('change', () => { p.player.name = cleanName(nameIn.value, p.player.name); nameIn.value = p.player.name; app.store.save(); });
  const grid = h('div');
  const tile = (item, kind, pic, label, sub, chosen, pick) => {
    const open = isUnlocked(item, p);
    const b = h('button', { type: 'button', class: `wb-tile${open ? '' : ' wb-locked'}${kind === 'map' ? ' wb-wide' : ''}`, role: 'radio', 'aria-checked': String(chosen), 'aria-disabled': String(!open),
      'aria-label': open ? label : `${label}, ${C.locked(unlockText(item.unlock))}`, on: { click: () => { if (!open) { app.audio.play('error'); app.toast(C.locked(unlockText(item.unlock))); return; } app.audio.play('ui-toggle'); pick(); app.store.save(); draw(); preview(); } } },
    pic, h('b', { text: label }), h('small', { text: open ? sub || '' : unlockText(item.unlock) }), open ? null : h('span', { class: 'wb-lockic', svg: 'lock' }));
    return b;
  };
  const draw = () => {
    grid.textContent = '';
    let tiles;
    if (tab === 'colors') tiles = h('div', { class: 'wb-tiles', role: 'radiogroup', 'aria-label': C.colors }, COLORS.map((c) => tile(c, 'color', h('span', { class: 'wb-swatch', style: { background: c.base, width: '52px', height: '52px' } }), c.name, '', p.player.color === c.id, () => { p.player.color = c.id; })));
    else if (tab === 'skins') tiles = h('div', { class: 'wb-tiles', role: 'radiogroup', 'aria-label': C.skins }, SKINS.map((s) => tile(s, 'skin', blobCanvas(p.player.color, s.id), s.name, s.desc, p.player.skin === s.id, () => { p.player.skin = s.id; })));
    else if (tab === 'balls') tiles = h('div', { class: 'wb-tiles', role: 'radiogroup', 'aria-label': C.balls }, BALLS.map((b) => tile(b, 'ball', ballCanvas(b.id), b.name, '', p.player.ball === b.id, () => { p.player.ball = b.id; })));
    else tiles = h('div', { class: 'wb-tiles', role: 'radiogroup', 'aria-label': C.maps, style: { gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' } }, MAPS.map((m) => tile(m, 'map', mapCanvas(m.id), m.name, m.desc, p.player.map === m.id, () => { p.player.map = m.id; app.demo = null; app.startDemo(); })));
    grid.append(tiles);
  };
  const tb = tabs([['colors', C.colors], ['skins', C.skins], ['balls', C.balls], ['maps', C.maps]], tab, (id) => { tab = id; draw(); });
  draw(); preview();
  const body = h('div', { class: 'wb-cols', style: { gridTemplateColumns: 'minmax(220px, 300px) 1fr' } },
    h('div', { class: 'wb-panel', style: { textAlign: 'center' } }, h('h3', { text: C.preview }), h('div', { style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '6px' } }, big, ballC),
      h('div', { style: { textAlign: 'left', marginTop: '10px' } }, h('label', { class: 'wb-lbl', text: C.name, style: { fontWeight: 600 } }), nameIn, h('p', { class: 'wb-note', text: C.nameHint })),
      h('p', { class: 'wb-note', text: C.physicsNote })),
    h('div', { class: 'wb-panel' }, tb, grid));
  const order = ['colors', 'skins', 'balls', 'maps'];
  return {
    el: frame(app, C.title, body),
    frame: (dt) => { t += dt; if (!app.settings.calm) preview(); },
    cycleTab: (d) => { tab = order[(order.indexOf(tab) + d + 4) % 4]; tb.set(tab); draw(); },
  };
}

export function progressScreen(app) {
  const p = app.data, PR = T.progress, L = levelInfo(p.progress.xp);
  const pct = L.need ? Math.round((L.into / L.need) * 100) : 100;
  const got = ACHIEVEMENTS.filter((a) => p.achievements[a.id]).length;
  const lvl = h('div', { class: 'wb-panel' },
    h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap' } }, h('span', { class: 'wb-h', style: { fontSize: 'calc(44px * var(--wb-fs))' }, text: String(L.level) }), h('span', { class: 'wb-dimtxt', text: `${PR.level} · ${p.progress.xp} EP · max. ${MAX_LEVEL}` })),
    h('div', { class: 'wb-xp', style: { height: '12px' } }, h('i', { style: { width: `${pct}%` } })),
    h('p', { class: 'wb-note', text: L.need ? PR.next(L.need - L.into) : PR.max }), h('p', { class: 'wb-note', text: PR.howXp }));
  const road = roadmap(p, 8);
  const rm = h('div', { class: 'wb-panel' }, h('h3', { text: PR.roadmap }),
    road.length ? h('div', { class: 'wb-list' }, road.map((x) => h('div', { class: 'wb-item' }, h('span', null, h('b', { text: x.name }), h('span', { class: 'wb-dimtxt', text: ` · ${KIND_NAMES[x.kind]}` })), h('span', { class: 'wb-dimtxt wb-small', text: unlockText(x.unlock) })))) : h('p', { class: 'wb-note', text: 'Alles freigeschaltet!' }));
  const ach = h('div', { class: 'wb-panel' }, h('h3', { text: `${PR.achievements} · ${PR.got(got, ACHIEVEMENTS.length)}` }),
    h('div', { class: 'wb-cols', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: '6px' } }, ACHIEVEMENTS.map((a) => {
      const when = p.achievements[a.id], hide = a.secret && !when;
      return h('div', { class: `wb-ach ${when ? 'wb-got' : 'wb-no'}` }, h('i', { svg: when ? 'medal' : hide ? 'secret' : 'lock' }),
        h('div', null, h('b', { text: hide ? PR.secret : a.name }), h('span', { text: hide ? '???' : when ? `${a.desc} ${PR.unlockedOn(fmtDate(when))}` : a.desc })));
    })));
  return { el: frame(app, PR.title, h('div', null, h('div', { class: 'wb-cols' }, lvl, rm), ach)) };
}

export function statsScreen(app) {
  const p = app.data, S = p.stats, ST = T.stats;
  const kpi = (v, l) => h('div', { class: 'wb-kpi' }, h('b', { text: String(v) }), h('span', { text: l }));
  const decided = S.wins + S.losses;
  const over = h('div', { class: 'wb-panel' }, h('h3', { text: ST.overview }), h('div', { class: 'wb-kpis' },
    kpi(S.matches, ST.matches), kpi(S.wins, ST.wins), kpi(S.losses, ST.losses), kpi(decided ? `${Math.round((S.wins / decided) * 100)} %` : '–', ST.winRate),
    kpi(S.points, ST.points), kpi(S.against, ST.against), kpi(S.hits, ST.hits), kpi(S.smashes, ST.smashes), kpi(S.blocks, ST.blocks), kpi(S.aces, ST.aces), kpi(fmtTime(S.seconds), ST.playTime)));
  const rec = h('div', { class: 'wb-panel' }, h('h3', { text: ST.records }), h('div', { class: 'wb-kpis' },
    kpi(S.longestRally, ST.longestRally), kpi(`${S.maxBallKmh} km/h`, ST.maxBall), kpi(S.bestStreak, ST.bestStreak), kpi(S.perfect, ST.perfect), kpi(S.drillsDone, ST.training), kpi(S.local, ST.local), kpi(`${S.online.w} / ${S.online.m}`, `${ST.online} (Siege / gesamt)`)));
  const table = (head, rows) => h('table', { class: 'wb-table' }, h('thead', null, h('tr', null, head.map((x, i) => h('th', { class: i ? 'wb-num' : '', text: x })))), h('tbody', null, rows.map((r) => h('tr', null, r.map((x, i) => h('td', { class: i ? 'wb-num' : '', text: String(x) }))))));
  const ai = h('div', { class: 'wb-panel' }, h('h3', { text: ST.vsAi }), table(['Stufe', ST.wins, ST.losses], AI_LEVELS.map((l) => [T.ai.levels[l.id].name, S.vsAi[l.id].w, S.vsAi[l.id].l])));
  const modes = h('div', { class: 'wb-panel' }, h('h3', { text: ST.modes }), table(['Modus', ST.matches, ST.wins, ST.losses], MODES.map((m) => [T.modes[m.id].name, S.modes[m.id].m, S.modes[m.id].w, S.modes[m.id].l])));
  const hist = h('div', { class: 'wb-panel' }, h('h3', { text: ST.history }),
    p.history.length ? h('div', { class: 'wb-list' }, p.history.slice(0, 20).map((x) => h('div', { class: 'wb-item' },
      h('span', null, h('b', { text: `${x.won ? 'Sieg' : x.kind === 'local' ? 'Lokal' : 'Niederlage'} · ${x.score[0]}:${x.score[1]}${x.sets[0] + x.sets[1] > 1 ? ` (Sätze ${x.sets[0]}:${x.sets[1]})` : ''}` }),
        h('span', { class: 'wb-dimtxt', text: ` gegen ${x.opp}${x.level ? ` (${T.ai.levels[x.level]?.name || x.level})` : ''} · ${T.modes[x.mode]?.name || ''}` })),
      h('span', { class: 'wb-dimtxt wb-small', text: `${ST.kinds[x.kind]} · ${fmtDateTime(x.date)}` })))) : h('p', { class: 'wb-note', text: ST.empty }));
  return { el: frame(app, ST.title, h('div', null, h('div', { class: 'wb-cols' }, over, rec), h('div', { class: 'wb-cols' }, ai, modes), hist)) };
}
