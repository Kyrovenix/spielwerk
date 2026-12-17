// Setting up matches (single player, local multiplayer), training, and the result screen.
import { h, button, seg, select, field, toggle, icon } from '../dom.js';
import { frame } from './menu.js';
import { T, fmtTime } from '../../data/texts.js';
import { COLORS, SKINS, MAPS, BALLS, byId, tooSimilar } from '../../data/content.js';
import { isUnlocked, unlockText, levelInfo, KIND_NAMES } from '../../data/progression.js';
import { TRAINING_DRILLS } from '../../data/drills.js';
import { MODES, rulesFor, normalizeRules, rulesLabel } from '../../core/rules.js';
import { AI_OPPONENTS, AI_LEVELS, AI_STYLES } from '../../core/ai.js';
import { deviceName } from '../../input/input.js';
import { blobCanvas } from '../previews.js';
import { cleanName } from '../../save/store.js';

const freeColor = (taken, pref) => (pref && !tooSimilar(pref, taken) ? pref : COLORS.find((c) => !c.unlock && !tooSimilar(c.id, taken)).id);

function mapOptions(app, withRandom = true) {
  const p = app.data;
  return [...(withRandom ? [['random', T.settings.randomMap]] : []), ...MAPS.map((m) => [m.id, isUnlocked(m, p) ? m.name : `${m.name} (${unlockText(m.unlock)})`, !isUnlocked(m, p)])];
}

function modeTiles(current, onPick) {
  const wrap = h('div', { class: 'wb-tiles', role: 'radiogroup', 'aria-label': T.single.mode, style: { gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' } });
  const set = (id) => { for (const b of wrap.children) b.setAttribute('aria-checked', String(b.dataset.id === id)); };
  for (const m of MODES) {
    const t = T.modes[m.id];
    wrap.append(h('button', { type: 'button', class: 'wb-tile', role: 'radio', data: { id: m.id }, style: { alignItems: 'flex-start', textAlign: 'left', padding: '10px 12px' }, on: { click: () => { set(m.id); onPick(m.id); } } },
      h('b', { text: t.name }), h('small', { text: t.desc })));
  }
  set(current);
  return wrap;
}

// all rules of a match, for the mode "Benutzerdefiniert"
export function rulesEditor(rules, onChange) {
  const R = T.rules, r = { ...rules };
  const upd = (k, v) => { r[k] = v; onChange(normalizeRules(r)); };
  const num = (k, list) => seg(list.map((v) => [v, String(v)]), r[k], (v) => upd(k, +v), R[k]);
  return h('div', { class: 'wb-panel' }, h('h3', { text: T.modes.custom.name }),
    field(R.points, num('points', [5, 7, 11, 15, 21, 25])),
    field(R.sets, seg([[1, '1'], [2, 'Best of 3'], [3, 'Best of 5']], r.sets, (v) => upd('sets', +v), R.sets)),
    field(R.winBy, num('winBy', [1, 2, 3])),
    field(R.touches, num('touches', [1, 2, 3, 4, 5])),
    field(R.scoring, seg([['sideout', R.sideout], ['rally', R.rally]], r.scoring, (v) => upd('scoring', v), R.scoring)),
    field(R.serve, seg([['winner', R.winner], ['alternate', R.alternate], ['loser', R.loser]], r.serve, (v) => upd('serve', v), R.serve), 'Gilt bei Rally-Point. Beim Aufschlagrecht schlägt immer auf, wer den Ballwechsel gewinnt.'),
    field(R.first, seg([['random', R.random], ['left', R.left], ['right', R.right]], r.first, (v) => upd('first', v), R.first)),
    field(R.decider, seg([[0, R.deciderSame], [11, '11'], [15, '15']], r.decider, (v) => upd('decider', +v), R.decider)),
    field(R.pace, seg([['normal', R.normal], ['quick', R.quick]], r.pace, (v) => upd('pace', v), R.pace)));
}

// ---------- single player ----------
export function singleScreen(app) {
  const p = app.data, L = p.last.single, S = T.single;
  let rules = L.mode === 'custom' ? normalizeRules(p.last.custom) : rulesFor(L.mode);
  const opp = () => AI_OPPONENTS.find((o) => o.id === L.opp) || AI_OPPONENTS[0];
  const oppTiles = h('div', { class: 'wb-tiles', role: 'radiogroup', 'aria-label': S.opponent });
  const setOpp = (id) => { L.opp = id; for (const b of oppTiles.children) b.setAttribute('aria-checked', String(b.dataset.id === id)); info(); };
  for (const o of AI_OPPONENTS) {
    oppTiles.append(h('button', { type: 'button', class: 'wb-tile', role: 'radio', data: { id: o.id }, on: { click: () => setOpp(o.id) } },
      blobCanvas(freeColor(p.player.color, o.color), o.skin, 'neutral'), h('b', { text: o.name }), h('small', { text: T.ai.styles[o.style] })));
  }
  const lvInfo = h('p', { class: 'wb-note' });
  const info = () => {
    const rec = p.stats.vsAi[L.level] || { w: 0, l: 0 };
    lvInfo.textContent = `${T.ai.levels[L.level].desc} ${S.records(rec.w, rec.l)}. ${T.ai.styleDesc[L.style || opp().style]}`;
  };
  const levelSeg = seg(AI_LEVELS.map((l) => [l.id, T.ai.levels[l.id].name]), L.level, (v) => { L.level = v; info(); }, S.level);
  const styleSel = select([['', 'Typisch für den Gegner'], ...Object.keys(AI_STYLES).map((k) => [k, T.ai.styles[k]])], L.style, (v) => { L.style = v; info(); }, S.style);
  const custom = h('div');
  const showCustom = () => { custom.textContent = ''; if (L.mode === 'custom') custom.append(rulesEditor(rules, (r) => { rules = r; p.last.custom = r; })); };
  const modes = modeTiles(L.mode, (id) => { L.mode = id; rules = id === 'custom' ? normalizeRules(p.last.custom) : rulesFor(id); showCustom(); });
  const mapSel = select(mapOptions(app), L.map, (v) => { L.map = v; }, S.map);
  const adaptive = toggle(p.settings.aiAdaptive, (v) => { p.settings.aiAdaptive = v; app.store.save(); }, T.ai.adaptive);
  const start = () => {
    const o = opp(), lv = L.level;
    const me = { name: p.player.name, color: p.player.color, skin: p.player.skin, device: 'any' };
    const ai = { name: o.name, color: freeColor(p.player.color, o.color), skin: o.skin, ai: { level: lv, style: L.style || o.style } };
    app.store.save();
    app.startMatch({ kind: 'ai', modeId: L.mode, rules, map: L.map, ball: p.player.ball, me: L.side, adaptive: p.settings.aiAdaptive, players: L.side ? [ai, me] : [me, ai] });
  };
  setOpp(L.opp);
  showCustom();
  const body = h('div', { class: 'wb-cols' },
    h('div', null,
      h('div', { class: 'wb-panel' }, h('h3', { text: S.opponent }), oppTiles),
      h('div', { class: 'wb-panel' }, h('h3', { text: S.level }), levelSeg, lvInfo, field(S.style, styleSel), field(T.ai.adaptive, adaptive, T.ai.adaptiveDesc))),
    h('div', null,
      h('div', { class: 'wb-panel' }, h('h3', { text: S.mode }), modes),
      custom,
      h('div', { class: 'wb-panel' }, field(S.map, mapSel), field(S.side, seg([[0, T.rules.left], [1, T.rules.right]], L.side, (v) => { L.side = +v; }, S.side)))));
  return { el: frame(app, S.title, body, [button(S.start, () => { app.audio.play('ui-ok'); start(); }, 'wb-pri', 'play', { 'data-autofocus': '' })]) };
}

// ---------- local multiplayer ----------
export function localScreen(app) {
  const p = app.data, L = p.last.local, LT = T.local;
  let rules = L.mode === 'custom' ? normalizeRules(p.last.custom) : rulesFor(L.mode);
  const pl = [
    { name: p.player.name, color: p.player.color, skin: p.player.skin, device: L.d1 || 'kb1', ready: false },
    { name: p.p2.name, color: tooSimilar(p.p2.color, p.player.color) ? freeColor(p.player.color, 'red') : p.p2.color, skin: p.p2.skin, device: L.d2 || 'kb2', ready: false },
  ];
  const err = h('div', { class: 'wb-errbox', hidden: true, role: 'alert' });
  const startBtn = button(LT.start, () => start(), 'wb-pri', 'play');
  const check = () => {
    let msg = '';
    if (pl[0].device === pl[1].device || (pl[0].device === 'kb' && pl[1].device.startsWith('kb')) || (pl[1].device === 'kb' && pl[0].device.startsWith('kb'))) msg = LT.sameDevice;
    else if (tooSimilar(pl[0].color, pl[1].color)) msg = LT.sameColor;
    else for (const x of pl) if (x.device.startsWith('pad') && !app.input.pads.has(+x.device.slice(3))) msg = LT.noPad;
    err.textContent = msg; err.hidden = !msg;
    startBtn.disabled = !!msg || !pl[0].ready || !pl[1].ready;
    return !msg;
  };
  const devices = () => {
    const list = [['kb1', T.devices.kb1], ['kb2', T.devices.kb2], ['kb', T.devices.kb]];
    for (const s of app.input.padList()) list.push([`pad${s.index}`, T.devices.pad(s.index + 1, s.label)]);
    for (const x of pl) if (x.device.startsWith('pad') && !list.some((l) => l[0] === x.device)) list.push([x.device, deviceName(x.device, app.input)]);
    list.push(['touchL', T.devices.touchL], ['touchR', T.devices.touchR]);
    return list;
  };
  const panels = pl.map((x, i) => {
    const panel = h('div', { class: 'wb-panel' });
    const draw = () => {
      panel.textContent = '';
      const nameIn = h('input', { class: 'wb-input', type: 'text', maxlength: '16', value: x.name, autocomplete: 'off', 'aria-label': `${LT.p(i + 1)}: ${LT.name}` });
      nameIn.addEventListener('change', () => { x.name = cleanName(nameIn.value, LT.p(i + 1)); nameIn.value = x.name; });
      const colors = h('div', { class: 'wb-tiles wb-colors', role: 'radiogroup', 'aria-label': LT.color });
      for (const c of COLORS) {
        if (!isUnlocked(c, p)) continue;
        colors.append(h('button', { type: 'button', class: 'wb-tile', role: 'radio', 'aria-checked': String(x.color === c.id), 'aria-label': c.name, title: c.name, on: { click: () => { x.color = c.id; draw(); check(); } } },
          h('span', { class: 'wb-swatch', style: { background: c.base } })));
      }
      const skins = select(SKINS.map((s) => [s.id, isUnlocked(s, p) ? s.name : `${s.name} (${unlockText(s.unlock)})`, !isUnlocked(s, p)]), x.skin, (v) => { x.skin = v; draw(); }, LT.skin);
      const dev = select(devices(), x.device, (v) => { x.device = v; check(); }, LT.device);
      const ready = h('button', { type: 'button', class: 'wb-btn wb-ready', 'aria-pressed': String(x.ready), text: x.ready ? `✓ ${LT.ready}` : LT.ready, on: { click: () => { x.ready = !x.ready; app.audio.play('ui-toggle'); draw(); check(); } } });
      panel.append(h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, blobCanvas(x.color, x.skin, x.ready ? 'happy' : 'neutral', 56, 64), h('h3', { style: { margin: 0 }, text: LT.p(i + 1) })),
        field(LT.name, nameIn), h('div', { class: 'wb-lbl', style: { margin: '8px 0 6px', fontWeight: 600 }, text: LT.color }), colors, field(LT.skin, skins), field(LT.device, dev), ready);
    };
    panel.redraw = draw;
    draw();
    return panel;
  });
  const modes = modeTiles(L.mode, (id) => { L.mode = id; rules = id === 'custom' ? normalizeRules(p.last.custom) : rulesFor(id); });
  const mapSel = select(mapOptions(app), L.map, (v) => { L.map = v; }, T.single.map);
  const start = () => {
    if (!check()) return;
    L.d1 = pl[0].device; L.d2 = pl[1].device;
    p.p2 = { name: pl[1].name, color: pl[1].color, skin: pl[1].skin };
    app.store.save();
    app.startMatch({ kind: 'local', modeId: L.mode, rules, map: L.map, ball: p.player.ball, me: 0, players: pl.map((x) => ({ name: x.name, color: x.color, skin: x.skin, device: x.device })) });
  };
  check();
  // a controller that presses a button joins the player who has none yet
  const seen = new Map();
  const frameFn = () => {
    for (const s of app.input.padList()) {
      const last = seen.get(s.index) ?? s.t;
      seen.set(s.index, s.t);
      if (s.t > last && !pl.some((x) => x.device === `pad${s.index}`)) {
        const target = pl[1].device.startsWith('pad') ? 0 : 1;
        if (!pl[target].device.startsWith('pad')) { pl[target].device = `pad${s.index}`; panels[target].redraw(); check(); app.toast(`${LT.p(target + 1)}: ${deviceName(`pad${s.index}`, app.input)}`); }
      }
    }
  };
  const body = h('div', null,
    h('div', { class: 'wb-lp' }, ...panels),
    h('p', { class: 'wb-note', text: `${LT.pressToJoin}. ${LT.tabletHint}` }),
    err,
    h('div', { class: 'wb-cols', style: { marginTop: '12px' } }, h('div', { class: 'wb-panel' }, h('h3', { text: T.single.mode }), modes), h('div', { class: 'wb-panel' }, field(T.single.map, mapSel), h('p', { class: 'wb-note', text: LT.localNote }))));
  return { el: frame(app, LT.title, body, [startBtn]), frame: frameFn, refresh: () => panels.forEach((x) => x.redraw()) };
}

// ---------- training ----------
export function trainingScreen(app) {
  const p = app.data, TR = T.training;
  const card = (title, text, extra, onClick, done) => h('button', { type: 'button', class: 'wb-tile', style: { alignItems: 'flex-start', textAlign: 'left', padding: '12px 14px' }, on: { click: () => { app.audio.play('ui-ok'); onClick(); } } },
    h('b', { style: { fontSize: '1.05em' } }, done ? '✓ ' : '', title), h('small', { text }), extra ? h('small', { style: { color: 'var(--wb-acc2)' }, text: extra }) : null);
  const tiles = h('div', { class: 'wb-tiles', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' } },
    card(TR.tutorial, TR.tutorialSub, '', () => app.startTraining('tutorial'), p.tutorialDone),
    ...TRAINING_DRILLS.map((d) => { const t = TR.list[d.id], st = p.training[d.id]; return card(t.name, t.desc, `${TR.goal}: ${t.goal}${st.best ? ` · ${TR.best(st.best)}` : ''}`, () => app.startTraining(d.id), st.done); }),
    card(TR.free, 'Ein ruhiger Übungspartner spielt mit dir. Ohne Punkte, ohne Ende.', '', () => app.startTraining('free'), false));
  tiles.firstChild.setAttribute('data-autofocus', '');
  return { el: frame(app, TR.title, h('div', { class: 'wb-panel' }, tiles)) };
}

// the panel at the bottom during a drill or the tutorial
export function trainingHud(app, { drill, id }) {
  const TR = T.training;
  const title = h('b'), text = h('p'), cnt = h('div', { class: 'wb-cnt' }), row = h('div', { class: 'wb-row' });
  const el = h('div', { class: 'wb-train', role: 'status', 'aria-live': 'polite' }, title, text, cnt, row);
  let key = '';
  const update = (force) => {
    const s = drill.status();
    const k = `${s.title}|${s.text}|${s.count}|${s.done}`;
    if (!force && k === key) return;
    key = k;
    title.textContent = s.title; text.textContent = s.text; cnt.textContent = s.count; cnt.hidden = !s.count;
    row.textContent = '';
    if (s.done) {
      if (id === 'tutorial') {
        title.textContent = T.tutorial.finished; text.textContent = T.tutorial.finishedText;
        row.append(button(T.menu.play, () => app.toMenu(), 'wb-pri'));
      } else {
        text.textContent = `${TR.done} ${s.text}`;
        const i = TRAINING_DRILLS.findIndex((d) => d.id === id);
        row.append(button(TR.again, () => app.startTraining(id)));
        if (i >= 0 && i < TRAINING_DRILLS.length - 1) row.append(button(TR.nextDrill, () => app.startTraining(TRAINING_DRILLS[i + 1].id), 'wb-pri'));
        row.append(button(TR.exit, () => app.toMenu()));
      }
      row.querySelector('button')?.focus();
    } else if (id === 'tutorial') row.append(button(T.tutorial.skip, () => { app.data.tutorialDone = true; app.store.save(); app.toMenu(); }));
  };
  update(true);
  return { el, update };
}

// ---------- results ----------
export function resultsScreen(app, R) {
  const p = app.data, S = R.sum, me = R.me, opp = 1 - me, RT = T.results;
  const title = R.forfeit ? RT.forfeitWin : R.local ? RT.winner(R.names[S.winner]) : R.won ? RT.win : RT.lose;
  const left = R.local ? 0 : me, right = 1 - left;
  const scoreText = S.setScores.length > 1 ? `${S.sets[left]} : ${S.sets[right]}` : `${S.score[left]} : ${S.score[right]}`;
  const setLine = S.setScores.length > 1 ? S.setScores.map((x) => `${x[left]}:${x[right]}`).join(' · ') : '';
  const rows = ['points', 'hits', 'smashes', 'blocks', 'aces', 'servePoints', 'sideouts', 'faultsGround', 'faultsTouches', 'jumps', 'bestStreak'];
  const cmp = h('table', { class: 'wb-table wb-cmp' },
    h('thead', null, h('tr', null, h('th', { class: 'wb-num', text: R.names[left] }), h('th'), h('th', { text: R.names[right] }))),
    h('tbody', null, rows.map((k) => {
      const a = S.side[left][k], b = S.side[right][k];
      const good = k.startsWith('faults') ? -1 : 1;
      return h('tr', null, h('td', { class: `wb-l${(a - b) * good > 0 ? ' wb-best' : ''}`, text: String(a) }), h('td', { class: 'wb-c', text: RT.rows[k] }), h('td', { class: (b - a) * good > 0 ? 'wb-best' : '', text: String(b) }));
    })));
  const M = RT.match;
  const facts = h('div', { class: 'wb-kpis' },
    ...[[`${M.longestRally} (Berührungen)`, String(S.longestRally)], [M.rallies, String(S.rallies)], [M.duration, fmtTime(S.seconds)], [M.maxBall, `${S.maxBallKmh} km/h`]]
      .map(([k, v]) => h('div', { class: 'wb-kpi' }, h('b', { text: v }), h('span', { text: k }))));
  const L = levelInfo(p.progress.xp), pct = L.need ? Math.round((L.into / L.need) * 100) : 100;
  const xp = h('div', { class: 'wb-panel' }, h('h3', { text: `${RT.xp}: +${R.xp.total}` }),
    h('div', { class: 'wb-xplines' }, ...R.xp.lines.flatMap(([a, b]) => [h('span', { text: a }), h('span', { text: `+${b}` })]), h('span', { class: 'wb-sum', text: 'Gesamt' }), h('span', { class: 'wb-sum', text: `+${R.xp.total}` })),
    h('p', { class: 'wb-note', text: R.lvAfter > R.lvBefore ? RT.levelUp(R.lvAfter) : T.menu.level(L.level) }),
    h('div', { class: 'wb-xp' }, h('i', { style: { width: `${pct}%` } })));
  const extra = [];
  if (R.unlocks.length) extra.push(h('div', { class: 'wb-panel' }, h('h3', { text: RT.unlocked }), h('div', { class: 'wb-list' }, R.unlocks.map((u) => h('div', { class: 'wb-item' }, h('span', { text: `${KIND_NAMES[u.kind]}: ${u.name}` }), icon('check'))))));
  if (R.achievements.length) extra.push(h('div', { class: 'wb-panel' }, h('h3', { text: RT.achievements }), h('div', { class: 'wb-list' }, R.achievements.map((a) => h('div', { class: 'wb-ach wb-got' }, h('i', { svg: 'medal' }), h('div', null, h('b', { text: a.name }), h('span', { text: a.desc })))))));
  let favBtn = null;
  if (R.replay) {
    favBtn = button(RT.saveReplay, async () => {
      const ok = await app.db.setFav(R.replay.id, true);
      if (ok) { favBtn.textContent = `✓ ${RT.saved}`; favBtn.disabled = true; p.flags.favReplay = true; app.afterProgress(new Set(), levelInfo(p.progress.xp).level); }
    }, '', 'heart');
  }
  const body = h('div', null,
    h('div', { class: 'wb-res-head' }, h('h2', { class: 'wb-h', text: title }),
      R.forfeit ? h('p', { class: 'wb-res-why', role: 'status', text: R.forfeit.why === 'lost' ? RT.forfeitLost : RT.forfeitLeft }) : null,
      h('div', { class: 'wb-score', text: scoreText }), setLine ? h('div', { class: 'wb-dimtxt', text: setLine }) : null,
      h('div', { class: 'wb-dimtxt wb-small', text: `${T.modes[R.setup.modeId]?.name} · ${rulesLabel(R.setup.rules)}` }),
      R.forfeit && R.forfeit.progress < 1 ? h('div', { class: 'wb-dimtxt wb-small', text: RT.forfeitNote }) : null),
    h('div', { class: 'wb-cols' },
      h('div', null, h('div', { class: 'wb-panel' }, h('h3', { text: RT.stats }), cmp), h('div', { class: 'wb-panel' }, facts)),
      h('div', null, xp, ...extra)));
  // the other player left: search a new one, play again (same room or a new one) or the main menu
  const foot = R.forfeit ? [
    R.replay ? button(RT.replay, () => app.playReplay(R.replay), '', 'replays') : null, favBtn,
    button(RT.mainMenu, () => app.toMenu()),
    button(RT.playAgain, () => app.onlineAgain('room')),
    button(RT.searchNew, () => app.onlineAgain('search'), 'wb-pri', 'play', { 'data-autofocus': '' }),
  ].filter(Boolean) : [
    R.replay ? button(RT.replay, () => app.playReplay(R.replay), '', 'replays') : null, favBtn,
    button(RT.menu, () => app.toMenu()),
    button(RT.again, () => app.rematch(), 'wb-pri', 'play', { 'data-autofocus': '' }),
  ].filter(Boolean);
  return { el: frame(app, RT.title, body, foot, { solid: true, back: false }), onBack: () => app.toMenu(), overGame: true, hud: false };
}
