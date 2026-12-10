// Settings: game, graphics, sound, controls (with rebinding), accessibility, data.
import { h, button, tabs, seg, toggle, range, select, field } from '../dom.js';
import { frame } from './menu.js';
import { T } from '../../data/texts.js';
import { MAPS } from '../../data/content.js';
import { isUnlocked } from '../../data/progression.js';
import { keyName, keyOwner, RESERVED_KEYS, DEFAULT_BINDINGS, padButtonName } from '../../input/input.js';

const pct = (v) => `${Math.round(v * 100)} %`;

export function settingsScreen(app, params) {
  const s = app.settings, ST = T.settings;
  let tab = params.tab || 'game';
  const body = h('div');
  const save = () => { app.store.save(); app.applySettings(); };
  const sw = (key, label, hint) => field(label, toggle(s[key], (v) => { s[key] = v; app.audio.play('ui-toggle'); save(); }, label), hint);
  const vol = (key, label) => field(label, range(0, 1, 0.05, s[key], (v) => { s[key] = v; save(); }, pct, label));

  const pages = {
    game: () => [
      sw('names', ST.names),
      sw('marker', ST.trajectory),
      field(ST.defaultMap, select([['random', ST.randomMap], ...MAPS.filter((m) => isUnlocked(m, app.data)).map((m) => [m.id, m.name])], s.quickMap, (v) => { s.quickMap = v; save(); }, ST.defaultMap)),
      sw('aiAdaptive', ST.aiAdaptive, T.ai.adaptiveDesc),
      sw('autoReplay', ST.autoReplay, ST.autoReplayHint),
    ],
    video: () => [
      field(ST.quality, seg(['auto', 'low', 'medium', 'high', 'ultra'].map((q) => [q, ST.qualities[q]]), s.quality, (v) => { s.quality = v; save(); }, ST.quality), ST.qualityHint),
      field(ST.particles, seg(ST.particleLevels.map((l, i) => [i, l]), s.particles, (v) => { s.particles = +v; save(); }, ST.particles)),
      sw('anim', ST.anim),
      sw('parallax', ST.parallax),
      sw('fps', ST.fps),
    ],
    audio: () => [
      vol('master', ST.master), vol('sfx', ST.sfx), vol('menu', ST.menu), vol('ambience', ST.ambience), sw('mute', ST.mute),
      h('div', { style: { marginTop: '8px' } }, button('Probeton', () => { app.audio.unlock(); app.audio.play('point', { good: true }); })),
    ],
    controls: () => controls(app, save),
    access: () => [
      sw('calm', ST.calm, ST.calmHint),
      sw('contrast', ST.contrast),
      sw('colorHelp', ST.colorHelp),
      field(ST.uiScale, seg(ST.uiScales.map((l, i) => [i, l]), s.uiScale, (v) => { s.uiScale = +v; save(); }, ST.uiScale)),
    ],
    data: () => dataPage(app),
  };
  const draw = () => { body.textContent = ''; body.append(h('div', { class: 'wb-panel' }, ...pages[tab]())); };
  const order = Object.keys(pages);
  const tb = tabs(order.map((k) => [k, ST.tabs[k]]), tab, (id) => { tab = id; draw(); });
  draw();
  const el = frame(app, ST.title, h('div', null, tb, body), [], { solid: !!params.inGame });
  return {
    el, overGame: !!params.inGame, hud: false,
    cycleTab: (d) => { tab = order[(order.indexOf(tab) + d + order.length) % order.length]; tb.set(tab); draw(); },
    refresh: () => { if (tab === 'controls') draw(); },
  };
}

function controls(app, save) {
  const s = app.settings, ST = T.settings, out = [];
  // keyboard: two key sets with three actions each
  const keyBtn = (set, act) => {
    const keys = s.bindings[set][act];
    return h('button', { type: 'button', class: 'wb-btn', style: { justifySelf: 'start' }, text: keys.map(keyName).join(' · '), 'aria-label': `${set === 'kb1' ? ST.set1 : ST.set2}: ${ST[act]}: ${keys.map(keyName).join(', ')}`,
      on: { click: () => rebind(app, set, act, save) } });
  };
  for (const set of ['kb1', 'kb2']) {
    out.push(h('h3', { style: { margin: '12px 0 4px' }, text: `${ST.keyboard}: ${set === 'kb1' ? ST.set1 : ST.set2}` }));
    for (const act of ['left', 'right', 'jump']) out.push(field(ST[act], keyBtn(set, act)));
  }
  out.push(h('div', { style: { marginTop: '8px' } }, button(ST.resetKeys, () => { s.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS)); save(); app.screen.api.refresh(); })));
  // controllers
  out.push(h('h3', { style: { margin: '16px 0 4px' }, text: ST.gamepad }));
  const pads = app.input.padList();
  out.push(h('p', { class: 'wb-note', text: pads.length ? pads.map((x) => `Controller ${x.index + 1}: ${x.label}`).join(' · ') : ST.noPads }));
  const kind = pads[0]?.kind || 'xbox';
  out.push(field(ST.padJump, h('button', { type: 'button', class: 'wb-btn', style: { justifySelf: 'start' }, text: s.bindings.pad.jump.map((b) => padButtonName(b, kind)).join(' · '), on: { click: () => rebindPad(app, save) } })));
  out.push(field(ST.deadzone, range(0.05, 0.8, 0.05, s.deadzone, (v) => { s.deadzone = v; save(); }, pct, ST.deadzone)));
  out.push(field(ST.vibration, toggle(s.vibration, (v) => { s.vibration = v; save(); if (v) app.input.rumble(app.input.lastDevice, 0.4, 0.4, 150); }, ST.vibration)));
  // touch
  out.push(h('h3', { style: { margin: '16px 0 4px' }, text: ST.touch }));
  out.push(field(ST.touchShow, seg(Object.entries(ST.touchModes), s.touchShow, (v) => { s.touchShow = v; save(); }, ST.touchShow)));
  out.push(field(ST.touchSize, range(0.7, 1.5, 0.05, s.touchSize, (v) => { s.touchSize = v; save(); }, pct, ST.touchSize)));
  out.push(field(ST.touchOpacity, range(0.15, 1, 0.05, s.touchOpacity, (v) => { s.touchOpacity = v; save(); }, pct, ST.touchOpacity)));
  out.push(field(ST.touchSwap, toggle(s.touchSwap, (v) => { s.touchSwap = v; save(); }, ST.touchSwap)));
  return out;
}

// wait for a key; conflicts are resolved by taking the key away from its old action
function rebind(app, set, act, save) {
  const s = app.settings, ST = T.settings;
  const msg = h('p', { text: ST.press, 'aria-live': 'polite' });
  const d = app.dialog(`${set === 'kb1' ? ST.set1 : ST.set2}: ${ST[act]}`, msg, [button(T.common.cancel, () => done())]);
  const done = () => { app.input.onKey = null; d.close(); app.screen?.api?.refresh?.(); };
  app.input.onKey = (code) => {
    if (code === 'Escape') { done(); return true; }
    if (RESERVED_KEYS.includes(code)) { msg.textContent = ST.reserved; app.audio.play('error'); return true; }
    const own = keyOwner(s.bindings, code);
    if (own && !(own[0] === set && own[1] === act)) {
      const [os, oa] = own;
      s.bindings[os][oa] = s.bindings[os][oa].filter((k) => k !== code);
      if (!s.bindings[os][oa].length) {
        // the old action must keep a key: it gets the replaced key of this action
        const free = s.bindings[set][act].find((k) => k !== code);
        s.bindings[os][oa] = free ? [free] : DEFAULT_BINDINGS[os][oa].filter((k) => !keyOwner(s.bindings, k));
      }
      app.toast(ST.conflict(keyName(code), `${os === 'kb1' ? ST.set1 : ST.set2} · ${ST[oa]}`));
    }
    s.bindings[set][act] = [code];
    app.audio.play('ui-ok');
    save();
    done();
    return true;
  };
}

function rebindPad(app, save) {
  const s = app.settings, ST = T.settings;
  const msg = h('p', { text: ST.padPress });
  const prev = new Map();
  let timer = 0;
  const d = app.dialog(ST.padJump, msg, [button(T.common.cancel, () => stop())]);
  const stop = () => { clearInterval(timer); d.close(); app.screen?.api?.refresh?.(); };
  for (const x of app.input.padList()) prev.set(x.index, (x.b || []).slice());
  timer = setInterval(() => {
    for (const x of app.input.padList()) {
      const before = prev.get(x.index) || [];
      for (let i = 0; i < 17; i++) {
        if (i === 9 || i === 16) continue;
        if ((x.b?.[i] || 0) > 0.5 && !(before[i] > 0.5)) {
          s.bindings.pad.jump = [i];
          app.audio.play('ui-ok');
          save();
          stop();
          return;
        }
      }
      prev.set(x.index, (x.b || []).slice());
    }
  }, 30);
  app.timers.add(timer);
}

function dataPage(app) {
  const ST = T.settings, out = [];
  out.push(h('p', { class: 'wb-note', style: { marginTop: 0 }, text: ST.storage(app.store.size()) }));
  out.push(h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
    button(ST.export, () => {
      const area = h('textarea', { class: 'wb-area', readonly: true, 'aria-label': ST.export });
      area.value = app.store.exportText();
      const d = app.dialog(ST.export, h('div', null, h('p', { class: 'wb-note', text: 'Bewahre diesen Text auf, um deinen Spielstand später oder auf einem anderen Gerät einzufügen.' }), area), [
        button(T.common.copy, async (e) => { try { await navigator.clipboard.writeText(area.value); e.target.textContent = T.common.copied; } catch { area.select(); } }, 'wb-pri'),
        button(T.common.close, () => d.close()),
      ]);
      area.addEventListener('focus', () => area.select());
    }, '', 'copy'),
    button(ST.import, () => {
      const area = h('textarea', { class: 'wb-area', 'aria-label': ST.import, placeholder: 'WBSAVE.…' });
      const err = h('div', { class: 'wb-errbox', hidden: true, role: 'alert' });
      const d = app.dialog(ST.import, h('div', null, area, err), [
        button(T.common.cancel, () => d.close()),
        button(ST.import, async () => {
          if (!area.value.trim()) return;
          if (!(await app.confirm({ title: ST.import, text: ST.importConfirm, ok: ST.import, danger: true }))) return;
          if (app.store.importText(area.value)) { d.close(); app.applySettings(); app.toast(ST.importDone); app.home(); } else { err.textContent = ST.importBad; err.hidden = false; }
        }, 'wb-pri'),
      ]);
    })));
  out.push(h('div', { class: 'wb-warnbox', style: { marginTop: '16px' } }, h('p', { style: { margin: '0 0 8px' }, text: ST.resetConfirm }),
    button(ST.resetAll, async () => {
      const ok = await app.confirm({ title: ST.resetAll, text: ST.resetConfirm, ok: ST.resetAll, danger: true, typeWord: ST.resetWord });
      if (!ok) return;
      app.store.reset();
      await app.db.clear();
      app.applySettings();
      app.toast(ST.resetDone);
      app.toMenu();
    }, 'wb-warn')));
  return out;
}
