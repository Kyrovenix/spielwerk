'use strict';
// =====================================================================
//  Your Own PC Store – Kern: Hilfsfunktionen, Events, Animationen
// =====================================================================

const U = {
  clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },
  rand(a, b) { return a + Math.random() * (b - a); },
  randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
  pick(a) { return a[Math.floor(Math.random() * a.length)]; },
  chance(p) { return Math.random() < p; },
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  },
  weighted(items, wfn) {
    const ws = items.map(wfn); let tot = 0; for (const w of ws) tot += w;
    let r = Math.random() * tot;
    for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
    return items[items.length - 1];
  },
  sum(a, f) { let s = 0; for (const x of a) s += f ? f(x) : x; return s; },
  _c: 0,
  uid(p) { U._c++; return (p || 'u') + '_' + Date.now().toString(36).slice(-5) + U._c.toString(36) + Math.random().toString(36).slice(2, 5); },
  round(v, step) { return Math.round(v / step) * step; },
  eur(v) {
    const neg = v < 0; v = Math.abs(v);
    const whole = Math.abs(v - Math.round(v)) < 0.005;
    const s = v.toLocaleString('de-DE', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
    return (neg ? '−' : '') + s + ' €';
  },
  eur2(v) { return v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'; },
  num(v, d) { return v.toLocaleString('de-DE', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); },
  clock(min) {
    const m = ((Math.floor(min) % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  },
  WD: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  WDL: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(3)) {
      if (c == null || c === false) continue;
      el.appendChild((typeof c === 'string' || typeof c === 'number') ? document.createTextNode(String(c)) : c);
    }
    return el;
  },
  ease: {
    linear: t => t,
    inOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    out: t => 1 - Math.pow(1 - t, 3),
    in: t => t * t * t,
    outBack: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  },
  seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  },
  starsHtml(v) {
    let s = '';
    for (let i = 1; i <= 5; i++) {
      if (v >= i - 0.25) s += '<i class="st full">★</i>';
      else if (v >= i - 0.75) s += '<i class="st half">★</i>';
      else s += '<i class="st">★</i>';
    }
    return '<span class="stars">' + s + '</span>';
  },
  initials(name) { return String(name).split(' ').filter(w => /^[A-Za-zÄÖÜäöü]/.test(w)).map(w => w[0]).join('').slice(0, 2).toUpperCase(); },
  plural(n, one, many) { return n === 1 ? one : many; },
  deepCopy(o) { return JSON.parse(JSON.stringify(o)); },
};

// Einfacher Event-Bus
const Bus = {
  h: {},
  on(e, f) { (this.h[e] || (this.h[e] = [])).push(f); return f; },
  off(e, f) { const a = this.h[e]; if (!a) return; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); },
  emit(e, ...args) {
    const a = this.h[e]; if (!a) return;
    for (const f of a.slice()) { try { f(...args); } catch (err) { console.error('Bus', e, err); } }
  },
};

// Zeitbasierte Animationen
const Tween = {
  list: [],
  run(dur, fn, done, ease) {
    const t = { t: 0, dur: Math.max(0.0001, dur), fn, done, ease: ease || U.ease.inOut, dead: false };
    this.list.push(t);
    return t;
  },
  wait(dur, done) { return this.run(dur, () => {}, done, U.ease.linear); },
  kill(t) { if (t) t.dead = true; },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      if (tw.dead) { this.list.splice(i, 1); continue; }
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      try { tw.fn(tw.ease(k), k); } catch (err) { console.error(err); }
      if (k >= 1) {
        this.list.splice(i, 1);
        if (tw.done) { try { tw.done(); } catch (err) { console.error(err); } }
      }
    }
  },
};

// Tastatur-Zustand (gemeinsam genutzt)
const Keys = {
  down: new Set(),
  isDown(code) { return this.down.has(code); },
};
window.addEventListener('keydown', e => { Keys.down.add(e.code); if (e.code === 'Escape') Keys.escT = performance.now(); });
window.addEventListener('keyup', e => { Keys.down.delete(e.code); });
window.addEventListener('blur', () => Keys.down.clear());
