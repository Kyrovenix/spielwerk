// Effects: confetti, rising reactions, little bursts. All skipped with less motion.
import { h } from './dom.js';

export function confetti(app, { ms = 3500, n = 140 } = {}) {
  if (app.calm) return () => {};
  const c = h('canvas', { class: 'ma-confetti', 'aria-hidden': 'true' });
  app.root.append(c);
  const r = app.root.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = r.width * dpr; c.height = r.height * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const cols = ['#c6ff3a', '#ff3d7f', '#3ae0ff', '#ffd23a', '#9b5cff', '#ffffff'];
  const parts = Array.from({ length: n }, () => ({
    x: r.width * (0.2 + Math.random() * 0.6), y: r.height * 0.35, vx: (Math.random() - 0.5) * 9, vy: -6 - Math.random() * 9,
    s: 5 + Math.random() * 7, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.3, c: cols[(Math.random() * cols.length) | 0], sh: Math.random() < 0.3,
  }));
  const t0 = performance.now();
  let raf = 0;
  const step = (now) => {
    const k = (now - t0) / ms;
    ctx.clearRect(0, 0, r.width, r.height);
    for (const p of parts) {
      p.vy += 0.22; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      if (p.sh) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 6.28); ctx.fill(); } else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (k < 1) raf = requestAnimationFrame(step); else c.remove();
  };
  raf = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(raf); c.remove(); };
}

// a reaction of a player rises from the bottom of the frame
export function riseReaction(app, emoji, name) {
  if (!app.rxLayer || !app.rxLayer.isConnected) {
    app.rxLayer = h('div', { class: 'ma-rx-layer', 'aria-hidden': 'true' });
    app.root.append(app.rxLayer);
  }
  const el = h('div', { class: 'ma-rx', style: { left: `${10 + Math.random() * 80}%`, '--dx': `${(Math.random() - 0.5) * 60}px` } }, emoji, name ? h('small', { text: name }) : null);
  if (app.calm) { el.style.animation = 'none'; el.style.bottom = '60px'; setTimeout(() => el.remove(), 1400); }
  else el.addEventListener('animationend', () => el.remove());
  app.rxLayer.append(el);
  while (app.rxLayer.children.length > 18) app.rxLayer.firstChild.remove();
}

// a small burst of symbols at an element (vote buttons)
export function burst(app, anchor, symbol, count = 5) {
  if (app.calm || !anchor?.isConnected) return;
  const r = anchor.getBoundingClientRect(), rr = app.root.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    const el = h('span', { class: 'ma-burst', 'aria-hidden': 'true', text: symbol, style: { left: `${r.left - rr.left + r.width / 2 - 14}px`, top: `${r.top - rr.top}px`, '--dx': `${(Math.random() - 0.5) * 120}px`, '--rot': `${(Math.random() - 0.5) * 80}deg`, animationDelay: `${i * 40}ms` } });
    el.addEventListener('animationend', () => el.remove());
    app.root.append(el);
  }
}
