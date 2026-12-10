// The replay archive and the controls while a replay runs.
import { h, button, seg, icon } from '../dom.js';
import { frame } from './menu.js';
import { T, fmtDateTime, fmtTime } from '../../data/texts.js';
import { encodeReplay, decodeReplay } from '../../core/replay.js';
import { TICK_RATE } from '../../core/constants.js';

export function replaysScreen(app) {
  const R = T.replays;
  const list = h('div', { class: 'wb-list' }, h('p', { class: 'wb-note', text: T.common.loading }));
  const draw = async () => {
    const all = await app.db.list();
    list.textContent = '';
    if (app.replayNotice) list.append(h('div', { class: 'wb-warnbox', text: app.replayNotice }));
    if (!all.length) { list.append(h('p', { class: 'wb-note', text: R.empty })); return; }
    for (const r of all) {
      const names = `${r.players[0].name} – ${r.players[1].name}`;
      const score = r.setScores?.length > 1 ? `${r.sets[0]}:${r.sets[1]} (${r.setScores.map((x) => `${x[0]}:${x[1]}`).join(', ')})` : `${r.score[0]}:${r.score[1]}`;
      const fav = button('', async () => { await app.db.setFav(r.id, !r.fav); if (!r.fav) { app.data.flags.favReplay = true; app.afterProgress(new Set(), 0); } draw(); }, 'wb-icon', r.fav ? 'heartOn' : 'heart', { 'aria-label': r.fav ? R.unfav : R.fav, 'aria-pressed': String(!!r.fav) });
      const acts = h('div', { class: 'wb-acts' },
        button(R.full, () => app.playReplay(r), 'wb-pri', 'play'),
        r.highlights?.length ? button(`${R.highlights} (${r.highlights.length})`, () => app.playReplay(r, { from: r.highlights[0].a, to: r.highlights[0].b, highlights: true })) : null,
        button('', () => share(app, r), 'wb-icon', 'share', { 'aria-label': R.export }),
        fav,
        button('', async () => { if (await app.confirm({ title: T.common.delete, text: R.deleteConfirm, ok: T.common.delete, danger: true })) { await app.db.delete(r.id); draw(); } }, 'wb-icon', 'trash', { 'aria-label': T.common.delete }));
      list.append(h('div', { class: 'wb-item' },
        h('div', null, h('b', { text: `${names} · ${score}` }), h('div', { class: 'wb-dimtxt wb-small', text: `${T.modes[r.mode]?.name || ''} · ${fmtDateTime(r.date)} · ${fmtTime(r.ticks / TICK_RATE)}${r.fav ? '' : ` · ${R.auto}`}` })),
        acts));
    }
  };
  draw();
  const imp = button(R.import, () => importDialog(app, draw), '', 'plus');
  return { el: frame(app, R.title, list, [imp]) };
}

async function share(app, r) {
  const R = T.replays;
  const area = h('textarea', { class: 'wb-area', readonly: true, 'aria-label': R.export });
  area.value = T.common.loading;
  const d = app.dialog(R.export, h('div', null, h('p', { class: 'wb-note', text: R.exportHint }), area), [
    button(T.common.copy, async (e) => { try { await navigator.clipboard.writeText(area.value); e.target.textContent = T.common.copied; } catch { area.focus(); area.select(); } }, 'wb-pri'),
    button(T.common.close, () => d.close()),
  ]);
  area.value = await encodeReplay(r);
  area.addEventListener('focus', () => area.select());
}

function importDialog(app, after) {
  const R = T.replays;
  const area = h('textarea', { class: 'wb-area', 'aria-label': R.import, placeholder: 'WB1.…' });
  const err = h('div', { class: 'wb-errbox', hidden: true, role: 'alert' });
  const d = app.dialog(R.import, h('div', null, h('p', { class: 'wb-note', text: R.importHint }), area, err), [
    button(T.common.cancel, () => d.close()),
    button(R.import, async () => {
      try {
        const rep = await decodeReplay(area.value);
        rep.fav = true;
        rep.id = `imp${Date.now().toString(36)}`;
        await app.db.put(rep);
        d.close();
        app.toast(R.imported);
        after();
      } catch (e) { err.textContent = e.message; err.hidden = false; app.audio.play('error'); }
    }, 'wb-pri'),
  ]);
}

// controls over the running replay
export function replayView(app, { rep, ok, from = 0, to = 0, highlights = false }) {
  const R = T.replays, pl = app.player;
  const total = rep.ticks;
  let playing = true, speed = 1, end = to || 0, hlIndex = highlights ? 0 : -1;
  const time = h('span', { class: 'wb-time' });
  const slider = h('input', { type: 'range', min: 0, max: total, step: 1, value: from, 'aria-label': 'Position' });
  slider.addEventListener('input', () => { app.seekReplay(+slider.value); end = 0; });
  const playBtn = button('', () => toggle(), 'wb-icon', 'pause', { 'aria-label': R.pause, 'data-autofocus': '' });
  const toggle = () => {
    playing = !playing;
    if (playing && pl.done) app.seekReplay(0);
    app.ses.pause(!playing);
    playBtn.innerHTML = '';
    playBtn.append(icon(playing ? 'pause' : 'play'));
    playBtn.setAttribute('aria-label', playing ? R.pause : R.play);
  };
  const jump = (sec) => { app.seekReplay(Math.max(0, Math.min(total, pl.tick + sec * TICK_RATE))); };
  const speeds = seg([[0.25, '0,25×'], [0.5, '0,5×'], [1, '1×'], [2, '2×']], 1, (v) => { speed = +v; app.ses.setSpeed(speed); }, R.speed);
  const hl = h('div', { class: 'wb-hl' }, (rep.highlights || []).map((x, i) => h('button', { type: 'button', text: x.label, on: { click: () => { hlIndex = i; end = x.b; app.seekReplay(x.a); if (!playing) toggle(); } } })));
  const bar = h('div', { class: 'wb-rbar' },
    h('div', { class: 'wb-row' }, button('', () => app.seekReplay(0), 'wb-icon', 'start', { 'aria-label': R.toStart }), button('', () => jump(-5), 'wb-icon', 'rewind', { 'aria-label': R.stepBack }), playBtn,
      button('', () => jump(5), 'wb-icon', 'ffwd', { 'aria-label': R.stepFwd }), slider, time),
    h('div', { class: 'wb-row' }, speeds, h('span', { style: { flex: 1 } }), button(T.common.close, () => app.toMenu(), '', 'back')),
    rep.highlights?.length ? hl : null,
    ok === false ? h('div', { class: 'wb-warnbox', text: R.mismatch }) : null);
  const el = h('div', { class: 'wb-hud', style: { pointerEvents: 'none' } }, bar);
  return {
    el, overGame: true,
    togglePlay: toggle,
    onBack: () => app.toMenu(),
    frame: () => {
      const t = pl.tick;
      if (document.activeElement !== slider) slider.value = String(t);
      time.textContent = `${fmtTime(t / TICK_RATE)} / ${fmtTime(total / TICK_RATE)}`;
      if (end && t >= end) {
        // highlight finished: on to the next one, or stop
        if (hlIndex >= 0 && hlIndex < rep.highlights.length - 1) { hlIndex++; end = rep.highlights[hlIndex].b; app.seekReplay(rep.highlights[hlIndex].a); } else { end = 0; if (playing) toggle(); }
      }
      if (pl.done && playing) toggle();
    },
  };
}
