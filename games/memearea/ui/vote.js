// Voting: one meme after the other, the same one for everybody at the same time (server time).
// Arrow up +1000, neutral 0, arrow down −1000; the vote can be changed while the meme is shown.
// Meme Buddy: once per round, on the meme that is shown.
import { h, icon, put } from './dom.js';
import { t } from '../i18n.js';
import { drawMeme, beginFrame, captionFrame } from '../render/meme.js';
import { loadTemplate, preload } from '../render/template.js';
import { ensureFonts } from '../render/fonts.js';
import { REACTIONS } from '../core/protocol.js';
import { burst } from './fx.js';
import { reportDialog } from './dialogs.js';

// draws a meme of the network (final lines) into a canvas of the given width
export async function memeCanvas(app, sub, { maxW = 640, maxH = 480, canvas = null, animate = !app.calm, startAt } = {}) {
  const tpl = await loadTemplate(sub.t);
  await ensureFonts(sub.L);
  const c = canvas || h('canvas');
  const frame = captionFrame(tpl, sub.L);
  const k = Math.min(maxW / tpl.w, maxH / frame.h);
  const w = Math.max(1, Math.round(tpl.w * k)), hh = Math.max(1, Math.round(frame.h * k));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr);
  // never wider than its box (result cards, dialogs): the height follows the width
  c.style.width = `${w}px`; c.style.maxWidth = '100%'; c.style.height = 'auto'; c.style.aspectRatio = `${tpl.w} / ${frame.h}`;
  const ctx = c.getContext('2d');
  const opts = { wrap: false, filter: true, family: !!(app.net?.cfg?.filt || app.save.set.filter) };
  let raf = 0, layouts = null, last = -1;
  const t0 = performance.now();
  const draw = (now) => {
    if (!c.isConnected && raf) return;
    const ms = startAt == null ? now - t0 : app.net.now() - startAt;
    const i = animate ? tpl.frameAt(ms) : tpl.still;
    if (i !== last) {
      last = i;
      beginFrame(ctx, tpl, frame);
      layouts = drawMeme(ctx, tpl, i, sub.L, tpl.w, tpl.h, { ...opts, layouts });
    }
    if (tpl.animated && animate) raf = requestAnimationFrame(draw);
  };
  draw(performance.now());
  c.stop = () => { cancelAnimationFrame(raf); raf = 0; };
  c.tpl = tpl;
  return c;
}

export function voteView(app) {
  const n = app.net;
  const r = n.round;
  const total = r.ord.length;
  const el = h('div', { class: 'ma-vote' });
  const counter = h('b');
  const bar = h('div', { class: 'ma-timer' }, h('i'));
  const play = h('button', { class: 'ma-btn sm cyan', type: 'button', text: t('round.playLoop'), onclick: () => show(cur, true) });
  play.hidden = true;
  const head = h('div', { class: 'ma-vote-head' }, counter, bar, play);
  const box = h('div', { class: 'ma-memebox' });
  const btnUp = h('button', { type: 'button', class: 'ma-vbtn up', 'aria-label': t('vote.up'), title: t('vote.up'), html: icon('arrowUp', true) });
  const btnMeh = h('button', { type: 'button', class: 'ma-vbtn meh', 'aria-label': t('vote.meh'), title: t('vote.meh'), html: icon('dot', true) });
  const btnDown = h('button', { type: 'button', class: 'ma-vbtn down', 'aria-label': t('vote.down'), title: t('vote.down'), html: icon('arrowDown', true) });
  const btnBuddy = h('button', { type: 'button', class: 'ma-buddy', title: t('vote.buddyHelp') }, h('span', { text: '🤝' }), h('span', { class: 'lbl', text: t('vote.buddy') }));
  const vbtns = h('div', { class: 'ma-vbtns' }, btnDown, btnMeh, btnUp);
  const note = h('p', { class: 'ma-note', style: { textAlign: 'center', minHeight: '1.4em' } });
  const dots = h('div', { class: 'ma-dots', 'aria-hidden': 'true' }, Array.from({ length: total }, () => h('i')));
  const reacts = h('div', { class: 'ma-reacts', role: 'group', 'aria-label': t('vote.react') }, REACTIONS.map((e, i) => h('button', { type: 'button', 'aria-label': e, text: e, onclick: () => { n.react(i); app.sound.play('react'); } })));
  const more = h('button', { type: 'button', class: 'ma-ibtn', 'aria-label': t('vote.reportMeme'), title: t('vote.reportMeme'), html: icon('flag') });
  put(el, head, box, vbtns, r.bd ? btnBuddy : null, note, dots, h('div', { class: 'ma-row', style: { justifyContent: 'center' } }, reacts, more), h('p', { class: 'ma-keys', text: t('vote.keys') + (r.bd ? t('vote.keysBuddy') : '') }));
  const intro = h('div', { class: 'ma-splash' }, h('div', { class: 'ma-splash-in' }, h('h2', { text: t('vote.title') }), h('p', { text: t('vote.sub') })));
  let cur = -2, canvas = null, timer = 0, introShown = false;

  const canVote = (k) => n.playing && r.ord[k] !== undefined && r.ord[k] !== n.seat;
  const paint = () => {
    const k = cur;
    const own = r.ord[k] === n.seat;
    const v = n.myVotes[k];
    btnUp.setAttribute('aria-pressed', String(v === 1));
    btnMeh.setAttribute('aria-pressed', String(v === 0));
    btnDown.setAttribute('aria-pressed', String(v === -1));
    for (const b of [btnUp, btnMeh, btnDown]) b.disabled = !canVote(k);
    btnBuddy.disabled = !canVote(k) || n.myBuddy !== null;
    btnBuddy.setAttribute('aria-pressed', String(n.myBuddy === k));
    btnBuddy.querySelector('.lbl').textContent = n.myBuddy !== null ? t('vote.buddyDone', n.myBuddy + 1) : t('vote.buddy');
    note.textContent = !n.playing ? (n.spectator ? t('vote.spectator') : t('vote.notPlaying')) : own ? t('vote.own') : '';
    [...dots.children].forEach((d, i) => { d.className = i === k ? 'on' : i < k ? 'done' : ''; });
    counter.textContent = k >= 0 && k < total ? t('vote.counter', k + 1, total) : '';
  };

  const show = async (k, animate = !app.calm) => {
    cur = k;
    play.hidden = true;
    paint();
    canvas?.stop?.();
    box.replaceChildren();
    // Use the countdown to fetch the first submission, even on a spectator's device.
    if (k === -1 && total) preload([n.subs.get(r.ord[0])?.t]);
    if (k < 0 || k >= total) return;
    const seat = r.ord[k];
    const sub = n.subs.get(seat);
    if (!sub) { box.append(h('p', { class: 'ma-note', text: '…' })); return; }
    // the next memes in the background
    preload(r.ord.slice(k + 1, k + 3).map((s) => n.subs.get(s)?.t).filter(Boolean));
    const key = `${n.rk}:${seat}`;
    if (app.hiddenMemes.has(key)) {
      box.append(h('div', { class: 'ma-panel', style: { padding: '40px', textAlign: 'center' } }, h('b', { text: t('vote.hidden') })));
      return;
    }
    const rect = app.main.getBoundingClientRect();
    try {
      const c = await memeCanvas(app, sub, { maxW: Math.min(760, rect.width - 24), maxH: Math.max(180, rect.height - 300), startAt: r.win[k]?.a, animate });
      if (cur !== k || !el.isConnected) { c.stop(); return; }
      canvas = c;
      play.hidden = animate || !c.tpl.animated;
      box.replaceChildren(c);
      if (!app.calm) { box.classList.remove('enter'); void box.offsetWidth; box.classList.add('enter'); }
      app.remember([sub.t]);
    } catch { if (cur === k) box.replaceChildren(h('button', { type: 'button', class: 'ma-btn ghost', text: t('common.retry'), onclick: () => show(k) })); }
  };

  const vote = (v, anchor) => {
    const k = cur;
    if (!canVote(k)) return;
    n.vote(k, v).then((ok) => { if (!ok) paint(); });
    paint();
    app.sound.play(v > 0 ? 'voteUp' : v < 0 ? 'voteDown' : 'voteMeh');
    burst(app, anchor, v > 0 ? '⬆️' : v < 0 ? '⬇️' : '·', v ? 4 : 2);
  };
  btnUp.addEventListener('click', () => vote(1, btnUp));
  btnMeh.addEventListener('click', () => vote(0, btnMeh));
  btnDown.addEventListener('click', () => vote(-1, btnDown));
  btnBuddy.addEventListener('click', async () => {
    const k = cur;
    if (!canVote(k) || n.myBuddy !== null) return;
    const ok = await n.buddy(k);
    if (ok) { app.sound.play('buddy'); burst(app, btnBuddy, '🤝', 4); }
    paint();
  });
  more.addEventListener('click', () => {
    const seat = r.ord[cur];
    const sub = n.subs.get(seat);
    if (!sub) return;
    reportDialog(app, { kind: 'meme', seat, name: n.nameOf(seat), sub, rk: n.rk, onHide: () => { app.hiddenMemes.add(`${n.rk}:${seat}`); show(cur); } });
  });

  const tick = () => {
    const now = n.now();
    let k = -1;
    for (let i = 0; i < total; i++) if (now >= r.win[i].a) k = i;
    if (k >= 0 && now >= r.win[total - 1].b) k = total;
    // the intro before the first meme
    if (k === -1 && !introShown) { introShown = true; if (r.win[0] && r.win[0].a - now > 600) { app.root.append(intro); app.sound.play('reveal'); } }
    if (k >= 0 && intro.isConnected) intro.remove();
    if (k !== cur) { show(k); if (k >= 0 && k < total) app.sound.play('tick'); }
    const w = r.win[Math.min(Math.max(k, 0), total - 1)];
    if (w) {
      const left = Math.max(0, w.b - now), len = w.b - w.a;
      bar.firstChild.style.transform = `scaleX(${k >= 0 && k < total ? left / len : k < 0 ? 1 : 0})`;
      bar.classList.toggle('low', k >= 0 && k < total && left < 2200);
    }
  };
  // Use the intro to load the first submission. Skip hidden entries and old slots on reconnect.
  const first = r.win.findIndex((w) => w.b > n.now());
  if (first >= 0 && !app.hiddenMemes.has(`${n.rk}:${r.ord[first]}`)) preload([n.subs.get(r.ord[first])?.t]);
  tick();
  timer = setInterval(tick, 100);
  return {
    el,
    key(e) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowUp') { e.preventDefault(); vote(1, btnUp); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); vote(-1, btnDown); }
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); vote(0, btnMeh); }
      else if ((e.key === 'b' || e.key === 'B') && r.bd) btnBuddy.click();
    },
    update(what) { if (what === 'myvote') paint(); },
    destroy() { clearInterval(timer); canvas?.stop?.(); intro.remove(); },
  };
}
