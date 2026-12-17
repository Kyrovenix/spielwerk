// Main menu, game guide and the pause menu.
import { h, icon, button } from '../dom.js';
import { T } from '../../data/texts.js';
import { levelInfo } from '../../data/progression.js';
import { rulesFor } from '../../core/rules.js';
import { AI_OPPONENTS } from '../../core/ai.js';
import { blobCanvas } from '../previews.js';
import { drawBlobPreview } from '../../render/blob.js';

// a screen with a title bar, a scrolling body and optional buttons at the bottom
export function frame(app, title, body, foot = [], { solid = false, back = true } = {}) {
  const el = h('div', { class: `wb-screen${solid ? ' wb-solid' : ''}`, role: 'region', 'aria-label': title },
    h('div', { class: 'wb-top' }, back ? button('', () => { app.audio.play('ui-back'); app.back(); }, 'wb-icon wb-back', 'back', { 'aria-label': T.common.back }) : null, h('h2', { class: 'wb-h', text: title })),
    h('div', { class: 'wb-body' }, body),
    foot.length ? h('div', { class: 'wb-foot' }, ...foot) : null);
  return el;
}

export function mainScreen(app) {
  const p = app.data, L = levelInfo(p.progress.xp);
  const M = T.menu;
  const item = (key, ic, onClick, cls = '') => h('button', { type: 'button', class: `wb-mi ${cls}`, on: { click: () => { app.audio.play('ui-ok'); onClick(); } } },
    icon(ic), h('div', null, h('b', { text: M[key] }), h('span', { text: M[`${key}Sub`] || '' })), h('span'));
  const quick = () => {
    const opp = AI_OPPONENTS[0];
    const lv = p.last.single.level;
    app.startMatch({
      kind: 'ai', modeId: 'quick', rules: rulesFor('quick'), map: p.settings.quickMap, ball: p.player.ball, me: 0, adaptive: p.settings.aiAdaptive,
      players: [{ name: p.player.name, color: p.player.color, skin: p.player.skin, device: 'any' }, { name: opp.name, color: p.player.color === opp.color ? 'green' : opp.color, skin: opp.skin, ai: { level: lv, style: opp.style } }],
    });
  };
  const logo = h('canvas', { width: 116, height: 128, 'aria-hidden': 'true' });
  drawBlobPreview(logo, p.player.skin, p.player.color, 'happy', 0.4);
  const menu = h('nav', { class: 'wb-menu', 'aria-label': 'Hauptmenü' },
    item('play', 'play', quick, 'wb-hero'),
    item('single', 'single', () => app.go('single')),
    item('local', 'local', () => app.go('local')),
    item('online', 'online', () => app.go('online')),
    item('training', 'training', () => app.go('training')),
    item('custom', 'custom', () => app.go('customize')),
    item('progress', 'progress', () => app.go('progress')),
    item('stats', 'stats', () => app.go('stats')),
    item('replays', 'replays', () => app.go('replays')),
    item('settings', 'settings', () => app.go('settings')),
    item('help', 'help', () => app.go('help')),
    item('back', 'exit', () => app.exit(), 'wb-out'));
  menu.firstChild.setAttribute('data-autofocus', '');
  const pct = L.need ? Math.round((L.into / L.need) * 100) : 100;
  const prof = h('div', { class: 'wb-panel' },
    h('div', { class: 'wb-prof' }, blobCanvas(p.player.color, p.player.skin, 'neutral', 64, 76),
      h('div', null, h('strong', { text: p.player.name }), h('span', { class: 'wb-dimtxt', text: `${M.level(L.level)} · ${p.stats.wins} Siege` }),
        h('div', { class: 'wb-xp', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': T.progress.xp }, h('i', { style: { width: `${pct}%` } })),
        h('span', { class: 'wb-small wb-dimtxt', text: L.need ? T.progress.next(L.need - L.into) : T.progress.max }))));
  const side = h('div', { class: 'wb-side' }, prof);
  if (!p.tutorialDone) {
    side.append(h('div', { class: 'wb-panel' }, h('h3', { text: T.training.tutorial }), h('p', { class: 'wb-note', style: { marginTop: 0 }, text: T.training.tutorialSub }),
      button(T.common.start, () => app.startTraining('tutorial'), 'wb-pri')));
  }
  const el = h('div', { class: 'wb-screen', role: 'region', 'aria-label': T.title },
    h('div', { class: 'wb-main' },
      h('div', { style: { display: 'flex', flexDirection: 'column', maxHeight: '100%', minHeight: 0 } },
        h('div', { class: 'wb-logo' }, logo, h('div', null, h('h1', { class: 'wb-h' }, 'Wabbel', h('b', { text: 'ball' })), h('p', { text: T.subtitle }))),
        menu),
      side));
  return { el, onBack: () => {} };
}

export function helpScreen(app) {
  const H = T.help;
  const sec = (title, text) => h('div', { class: 'wb-panel' }, h('h3', { text: title }), h('p', { style: { margin: 0 }, text }));
  const table = (rows) => h('table', { class: 'wb-table' }, h('tbody', null, rows.map(([a, b]) => h('tr', null, h('th', { scope: 'row', text: a }), h('td', { text: b })))));
  const body = h('div', { class: 'wb-cols' },
    h('div', null, sec(H.goal, H.goalText), sec(H.touches, H.touchesText), sec(H.serve, H.serveText), sec(H.scoring, H.scoringText), sec(H.win, H.winText)),
    h('div', null, sec(H.ball, H.ballText), sec(H.jump, H.jumpText),
      h('div', { class: 'wb-panel' }, h('h3', { text: `${H.controls}: ${H.kb}` }), table(H.kbRows)),
      h('div', { class: 'wb-panel' }, h('h3', { text: `${H.controls}: ${H.pad}` }), table(H.padRows)),
      h('div', { class: 'wb-panel' }, h('h3', { text: `${H.controls}: ${H.touch}` }), table(H.touchRows)),
      h('div', { class: 'wb-panel' }, h('h3', { text: H.tips }), h('ul', { style: { margin: 0, paddingLeft: '18px' } }, H.tipsList.map((t) => h('li', { text: t })))),
      h('p', { class: 'wb-note', text: H.original })));
  return { el: frame(app, H.title, body, [], { solid: true }) };
}

export function pauseScreen(app) {
  const P = T.pause, online = app.state === 'online', training = app.state === 'training';
  const list = h('div', { class: 'wb-menu', style: { maxWidth: '360px', margin: '0 auto' } });
  const item = (text, fn, cls = '') => h('button', { type: 'button', class: `wb-mi ${cls}`, on: { click: () => { app.audio.play('ui-ok'); fn(); } } }, h('span'), h('div', null, h('b', { text })), h('span'));
  list.append(item(P.resume, () => app.resume(), 'wb-hero'));
  if (!online && !training && app.setup) list.append(item(P.restart, async () => { if (await app.confirm({ title: P.restart, text: P.restartConfirm, ok: P.restart })) app.rematch(); }));
  if (training) list.append(item(T.training.again, () => app.startTraining(app.drill?.id === undefined ? 'tutorial' : app.drill.id)));
  list.append(item(P.settings, () => app.go('settings', { inGame: true })));
  list.append(item(P.help, () => app.go('help')));
  list.append(item(training ? T.training.exit : P.quit, async () => {
    // online: leaving a running match counts as a loss, the other player wins at once
    if (online) { app.quitOnline(); return; }
    if (training || app.state === 'replay' || await app.confirm({ title: P.quit, text: P.quitConfirm, ok: P.quit, danger: true })) app.toMenu();
  }, 'wb-out'));
  list.firstChild.setAttribute('data-autofocus', '');
  const el = h('div', { class: 'wb-screen wb-solid', role: 'dialog', 'aria-label': P.title, style: { justifyContent: 'center' } },
    h('h2', { class: 'wb-h', style: { textAlign: 'center', fontSize: 'calc(40px * var(--wb-fs))', marginBottom: '14px' }, text: P.title }),
    online ? h('p', { class: 'wb-note', style: { textAlign: 'center' }, text: P.onlineNote }) : null,
    list);
  return { el, onBack: () => app.resume(), overGame: true, hud: false };
}
