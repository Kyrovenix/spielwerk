// A running game: the phase decides what is on screen.
//   create   the editor (or, for spectators and latecomers, who is done already)
//   reveal   the memes are collected
//   vote     voting, meme by meme (ui/vote.js)
//   results  points of the round (ui/results.js)
//   final    winners, podium, meme of the game
import { h, button } from './dom.js';
import { t } from '../i18n.js';
import { MODES } from '../core/settings.js';
import { roundNum } from '../core/protocol.js';
import { cleanLayers } from '../core/layers.js';
import { Editor } from './editor.js';
import { voteView } from './vote.js';
import { resultsView, finalView, clearLeader } from './results.js';
import { avatarEl } from './lobby.js';
import { riseReaction } from './fx.js';
import { REACTIONS } from '../core/protocol.js';
import { preload, releaseExcept } from '../render/template.js';
import { confirmDialog } from './dialogs.js';

const DRAFT = 'memearea.draft';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch { return null; } };
const writeDraft = (d) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* blocked */ } };

export function gameScreen(app) {
  const n = app.net;
  const el = h('div', { class: 'ma-screen' });
  const clock = h('span', { class: 'ma-clock', 'aria-live': 'off' });
  let view = null, key = '', ticker = 0, lastSec = -1;

  const header = () => {
    const st = n.shown;
    const m = MODES[n.cfg.mode] || MODES.normal;
    app.setMid(h('span', { class: 'ma-badge lime', text: `${t('common.round')} ${roundNum(st.rk) || '–'}/${st.N}` }), h('span', { class: 'ma-mid-opt', text: `${m.icon} ${t(`modes.${n.cfg.mode}`)[0]}` }), clock);
  };

  const setView = (v) => {
    try { view?.destroy?.(); } catch (e) { console.warn(e); }
    view = v;
    el.replaceChildren(v.el);
    app.main.scrollTop = 0;
  };

  const render = () => {
    const st = n.shown;
    const k = `${st.ph}:${st.rk}`;
    if (k === key) return;
    const prevPh = key.split(':')[0];
    key = k;
    header();
    lastSec = -1;
    if (st.ph === 'create') { setView(createView(app)); app.sound.setMood('create'); }
    else if (st.ph === 'reveal') { setView(revealView(app)); app.sound.setMood('vote'); }
    else if (st.ph === 'vote') { setView(voteView(app)); app.sound.setMood('vote'); }
    else if (st.ph === 'results') { setView(wrapView(resultsView(app))); app.sound.setMood('menu'); }
    else if (st.ph === 'final') { setView(wrapView(finalView(app))); app.sound.setMood('menu'); }
    if (st.ph === 'create' && prevPh !== 'create') {
      // a new round: memes of the last one are not needed any more
      releaseExcept(n.queue);
    }
  };

  // the clock in the header follows the deadline of the phase (server time)
  const tick = () => {
    const st = n.shown;
    const now = n.now();
    let end = st.d;
    if (st.ph === 'vote' && n.round?.win?.length) end = n.round.win[n.round.win.length - 1].b;
    const s = Math.max(0, Math.ceil((end - now) / 1000));
    const show = ['create', 'vote', 'results'].includes(st.ph) && end > 0;
    clock.textContent = show ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '';
    clock.classList.toggle('low', show && s <= 10 && st.ph === 'create');
    clock.setAttribute('aria-label', show ? t('a11y.timer', s) : '');
    if (st.ph === 'create' && s !== lastSec) {
      lastSec = s;
      if (s <= 5 && s > 0) app.sound.play(s === 1 ? 'tickLast' : 'tick');
    }
    view?.tick?.(now);
  };
  render();
  ticker = setInterval(tick, 200);
  tick();

  return {
    el,
    update(what, data) {
      if (what === 'state' || what === 'round' || what === 'vote' || what === 'results') render();
      if (what === 'reaction') { const p = n.peers.get(data.seat); riseReaction(app, REACTIONS[data.e], p?.pr.n || ''); }
      view?.update?.(what, data);
      if (what === 'cfg' || what === 'host') header();
    },
    key(e) { view?.key?.(e); },
    relang() { key = ''; render(); },
    destroy() { clearInterval(ticker); clearLeader(); try { view?.destroy?.(); } catch (e) { console.warn(e); } },
  };
}

const wrapView = (v) => ({ ...v, el: v.el });

// ---------- create ----------
function createView(app) {
  const n = app.net;
  const st = n.shown;
  const r = n.round || { pl: [], ct: 90, rr: 0 };
  const el = h('div', { class: 'ma-wrap', style: { maxWidth: '1180px' } });
  const ct = (r.ct || 90) * 1000;
  const editStart = st.d - ct; // before: the round splash
  let splash = null, editor = null, done = null, autoSent = false, warned = false;
  const timerBar = h('div', { class: 'ma-timer' }, h('i'));

  // who is done already (from the presence of the players)
  const progress = () => {
    const box = h('div', { class: 'ma-progress-av' });
    for (const s of r.pl) {
      const p = n.peers.get(s);
      box.append(Object.assign(avatarEl(p?.pr, `sm${p?.pr.s === st.rk ? ' done' : ''}`), { title: p?.pr.n || n.nameOf(s) }));
    }
    const sent = r.pl.filter((s) => n.peers.get(s)?.pr.s === st.rk).length;
    return h('div', { style: { display: 'grid', gap: '6px', justifyItems: 'center' } }, box, h('span', { class: 'ma-note', text: t('round.progress', sent, r.pl.length) }));
  };

  if (!n.playing) {
    const prog = h('div');
    const draw = () => prog.replaceChildren(progress());
    draw();
    el.append(h('section', { class: 'ma-panel', style: { alignItems: 'center', textAlign: 'center', padding: '28px' } },
      h('div', { class: 'ma-radar', 'aria-hidden': 'true' }), h('h2', { text: t('round.spectating') }),
      h('p', { class: 'ma-note', text: n.spectator ? t('lobby.spectating') : t('round.notPlaying') }), timerBar, prog));
    return {
      el,
      update(what) { if (what === 'peers') draw(); },
      tick(now) { timerBar.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, (st.d - now) / ct))})`; },
    };
  }

  // the draft of this round (survives a reload of the page)
  const d0 = readDraft();
  const own = d0 && d0.code === n.code && d0.rk === st.rk && d0.d === st.d ? d0 : null;
  const mine = n.submitted === st.rk ? n.mySub : null;
  let index = own ? Math.min(own.k || 0, n.queue.length - 1) : mine ? mine.k : 0;
  let layers = own ? cleanLayers(own.L) : mine ? cleanLayers(mine.L) : [];
  let loading = false, sending = false, edited = !!(mine && own);
  const rerollsLeft = () => Math.max(0, n.queue.length - 1 - index);
  const rerollBtn = button('', async () => {
    if (!rerollsLeft() || loading || sending) return;
    if (editor?.hasText() && !(await confirmDialog(app, t('round.reroll'), t('round.rerollQ'), t('round.reroll')))) return;
    if (!editor || editor.destroyed || loading || sending || !rerollsLeft()) return;
    index++;
    app.sound.play('reroll');
    editor.setTemplate(index, true);
    saveDraft();
    drawReroll();
  }, 'cyan sm', 'dice');
  const drawReroll = () => {
    rerollBtn.disabled = loading || sending || !rerollsLeft();
    submitBtn.disabled = loading || sending;
    rerollBtn.lastChild.textContent = rerollsLeft() ? `${t('round.reroll')} · ${t('round.rerolls', rerollsLeft())}` : t('round.noReroll');
    rerollBtn.hidden = n.queue.length <= 1;
  };
  const saveDraft = () => writeDraft({ code: n.code, rk: st.rk, d: st.d, k: index, L: editor ? editor.layers : layers });
  const submitBtn = button(t('round.submit'), () => submit(false), 'pri big', 'check');
  const head = h('div', { class: 'ma-ed-head' }, h('b', { text: MODES[n.cfg.mode]?.same ? t('round.sameTpl') : t('round.create') }), timerBar, rerollBtn);
  const body = h('div');
  el.append(head, body);
  const retry = button(t('common.retry'), () => editor?.setTemplate(index, false), 'ghost');
  retry.hidden = true;
  // If neither copy is readable, only use another slot the host actually assigned.
  // The submission still contains the exact slot and ID seen in this editor.
  const onLoadError = (i) => {
    app.toast(t('round.loadError'), 'warn');
    if (i + 1 < n.queue.length) {
      index = i + 1;
      editor.setTemplate(index);
    } else if (editor.tpl) {
      index = n.queue.indexOf(editor.tpl.id);
      editor.setTemplate(index, false);
    } else {
      retry.hidden = false;
    }
    saveDraft();
  };

  const openEditor = () => {
    body.replaceChildren();
    preload(n.queue.slice(index, index + 2));
    editor = new Editor(app, {
      queue: n.queue, index, layers, onLoadError,
      onLoading: (value) => { loading = value; if (value) retry.hidden = true; drawReroll(); },
      onChange: () => { saveDraft(); if (n.submitted === st.rk) edited = true; },
    });
    body.append(retry, editor.el, h('div', { class: 'ma-submitbar', style: { marginTop: '12px' } }, submitBtn));
    drawReroll();
  };
  const showDone = () => {
    body.replaceChildren();
    rerollBtn.hidden = true; // back with "edit again"
    done = h('section', { class: 'ma-panel ma-done' },
      h('div', { class: 'ma-stamp', text: t('round.submitted') }), h('p', { class: 'ma-note', text: t('round.waitOthers') }), progress(),
      button(t('round.editAgain'), () => { done = null; openEditor(); }, 'ghost', 'text'));
    body.append(done);
  };
  async function submit(auto) {
    if (!editor || loading || sending || !editor.tpl || editor.tpl.id !== n.queue[index]) return;
    if (!editor.hasText()) { if (!auto) { app.toast(t('round.noText'), 'warn'); app.sound.play('error'); } return; }
    sending = true;
    drawReroll();
    layers = cleanLayers(editor.layers);
    const ok = await n.submit(index, editor.layers, editor.layouts());
    sending = false;
    if (editor.destroyed) return;
    drawReroll();
    if (!ok) { if (!auto) app.toast(t('net.err.submit'), 'err'); return; }
    edited = false;
    writeDraft(null);
    app.sound.play('submit');
    if (auto) app.toast(t('round.autoSent'));
    else { editor.destroy(); editor = null; showDone(); }
  }

  if (n.submitted === st.rk && !own) showDone(); else openEditor();
  // the splash at the start of the round
  if (n.now() < editStart - 300) {
    splash = h('div', { class: 'ma-splash' }, h('div', { class: 'ma-splash-in' }, h('p', { text: t(`modes.${n.cfg.mode}`)[0] }), h('h2', { text: t('round.splash', roundNum(st.rk), st.N) }), h('span', { class: 'ma-num', text: '3' })));
    app.root.append(splash);
    app.sound.play('go');
  }
  let lastNum = 3;
  return {
    el,
    tick(now) {
      if (splash) {
        const left = editStart - now;
        const num = Math.max(1, Math.ceil(left / 1000));
        if (num !== lastNum && left > 0) { lastNum = num; const s = splash.querySelector('.ma-num'); if (s) { s.textContent = String(num); s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; } app.sound.play('tick'); }
        if (left <= 0) { splash.remove(); splash = null; app.sound.play('reroll'); }
      }
      const left = st.d - now;
      timerBar.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, left / ct))})`;
      timerBar.classList.toggle('low', left < 10000);
      if (left < 10000 && left > 9000 && !warned) { warned = true; app.toast(t('round.hurry'), 'warn'); }
      // time is up: what is there is sent (also changes after an earlier submit)
      if (left < 1500 && !autoSent && editor && !loading && !sending && (n.submitted !== st.rk || edited)) { autoSent = true; submit(true); }
    },
    update(what) { if (what === 'peers' && done) { const p = done.querySelector('.ma-progress-av')?.parentElement; p?.replaceWith(progress()); } },
    key(e) { editor?.key(e); },
    destroy() { splash?.remove(); editor?.destroy(); if (n.shown.rk !== st.rk || n.shown.ph !== 'create') writeDraft(null); },
  };
}

// ---------- reveal ----------
function revealView(app) {
  app.sound.play('reveal');
  const el = h('div', { class: 'ma-wrap', style: { alignItems: 'center', justifyContent: 'center', minHeight: '60%' } },
    h('div', { class: 'ma-radar', 'aria-hidden': 'true' }), h('h2', { class: 'ma-winner', text: t('round.collecting') }));
  return { el };
}
