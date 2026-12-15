// Your Own PC Store on Spielwerk. The game is a set of classic scripts that share one global
// scope, bring their own page styles and size themselves to the window, so it runs unchanged in
// its own page (index.html next to this file) inside an iframe that fills the playing frame.
// This module only mounts that frame, keeps the site's focus state in step and carries the
// progress from the game's save into the leaderboard.
import { lb, profile } from '../../shared/net.js';

const SAVE_KEY = 'yopcs_save_v1';

// what the save says about the shop: chapter, day, finished jobs, money earned, rating
export function readProgress() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { s = null; }
  if (!s || typeof s !== 'object' || !s.story) return null;
  const reviews = Array.isArray(s.reviews) ? s.reviews.slice(-25) : [];
  const rating = reviews.length ? reviews.reduce((a, r) => a + (+r?.stars || 0), 0) / reviews.length : 0;
  return {
    ch: Math.max(1, Math.min(7, +s.story.ch || 1)),
    day: Math.max(1, +s.time?.day || 1),
    jobs: Math.max(0, +s.stats?.done || 0),
    earned: Math.max(0, Math.round(+s.stats?.earned || 0)),
    money: Math.round(+s.money || 0),
    rating: Math.round(rating * 10) / 10,
    reviews: Array.isArray(s.reviews) ? s.reviews.length : 0,
    sales: Math.max(0, +s.store?.stats?.sales || 0),
    staff: Array.isArray(s.staff?.list) ? s.staff.list.length : 0,
  };
}

function submit() {
  const p = readProgress();
  if (p && (p.jobs > 0 || p.ch > 1) && lb.submitPs) lb.submitPs({ ch: p.ch, jobs: p.jobs, earned: p.earned, day: p.day }, profile.name);
}

export function mount(root, ctx = {}) {
  const frame = document.createElement('iframe');
  // Zeitstempel: die Spielseite kommt nach einem Update immer frisch (nicht aus dem Browser-Zwischenspeicher)
  frame.src = new URL('./index.html?t=' + Date.now(), import.meta.url).href;
  frame.title = 'Your Own PC Store';
  frame.allow = 'fullscreen; pointer-lock; autoplay';
  frame.setAttribute('allowfullscreen', '');
  frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;display:block;background:#0b0f16';
  root.appendChild(frame);

  let started = false;
  const focusGame = () => { try { frame.contentWindow?.focus(); } catch { /* not reachable */ } };
  // clicks inside the iframe never reach the site, so tell it that the game has the focus
  const onDown = () => ctx.activate?.();
  frame.addEventListener('load', () => {
    try { frame.contentWindow.addEventListener('pointerdown', onDown, true); } catch { /* other origin */ }
    focusGame();
    if (!started) { started = true; ctx.onStart?.(); }
  });
  // the game's "Zur Spielebibliothek" button asks by message: only this frame, only from this
  // address, only exactly this message
  const onMsg = (e) => {
    const d = e.data;
    if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
    if (d && typeof d === 'object' && !Array.isArray(d) && d.spielwerk === 'library' && Object.keys(d).length === 1) location.hash = '';
  };
  window.addEventListener('message', onMsg);
  // the game saves on its own (every finished job, every new day); pass the progress on now and then
  const timer = setInterval(submit, 20000);
  submit();

  return {
    unmount() {
      clearInterval(timer);
      window.removeEventListener('message', onMsg);
      // ask the game to save one last time before its page goes away, through the one function the
      // game's page offers for that (games/pcstore/boot.js)
      try { const save = frame.contentWindow?.spielwerkAutosave; if (typeof save === 'function') save(); } catch { /* not reachable */ }
      submit();
      try { frame.contentWindow?.removeEventListener('pointerdown', onDown, true); } catch { /* gone */ }
      frame.src = 'about:blank';
      frame.remove();
      root.innerHTML = '';
    },
  };
}
