// The owner's settings of the site (site/config): texts and badges of the games, the announcement,
// which games are switched off, the pause of the whole site and the list of blocked names.
// Only what the owner changes is stored; everything else is the default from catalog.js.
// Everything read from the database is checked here first, the same way the rules check it.
import { GAMES } from './catalog.js';
import { setBlockedNames } from '../shared/net.js';
import { SLOTS_CHARS } from './pause.js';

export const SITE_DOC = 'site/config';
const CACHE = 'spielwerk.cfg'; // the last known settings, so a pause shows at once on the next visit

export const BASE = new Map(GAMES.map((g) => [g.id, { title: g.title, hook: g.hook, tagline: g.tagline, isNew: !!g.isNew, badge: g.badge || '' }]));
export const baseBadge = (id) => { const b = BASE.get(id); return b.isNew ? 'Neu' : b.badge; };
const textOr = (v, d) => (typeof v === 'string' && v.trim() ? v : d);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const tms = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : v && typeof v.toMillis === 'function' ? v.toMillis() : v && typeof v.seconds === 'number' ? v.seconds * 1000 : null);

// times as ms in memory; `pause` is null when never set
export const siteCfg = { banner: '', games: {}, off: {}, pause: null, names: '' };

export function applySiteCfg(cfg, { cache = true } = {}) {
  const games = {};
  const g0 = cfg && typeof cfg.games === 'object' && cfg.games ? cfg.games : {};
  for (const g of GAMES) {
    const o = g0[g.id];
    if (!o || typeof o !== 'object') continue;
    const x = {};
    for (const [k, n] of [['title', 40], ['hook', 140], ['tagline', 300], ['badge', 20]]) if (typeof o[k] === 'string') x[k] = o[k].slice(0, n);
    if (Object.keys(x).length) games[g.id] = x;
  }
  const off = {};
  for (const g of GAMES) { const v = cfg?.off?.[g.id]; if (v === 1 || v === 2) off[g.id] = v; }
  const p = cfg?.pause && typeof cfg.pause === 'object' ? cfg.pause : null;
  Object.assign(siteCfg, {
    banner: str(cfg?.banner, 240),
    games,
    off,
    pause: p ? { on: p.on === true, from: tms(p.from), until: tms(p.until), plan: p.plan === true, slots: str(p.slots, SLOTS_CHARS), title: str(p.title, 60), text: str(p.text, 300) } : null,
    names: str(cfg?.names, 20000),
  });
  setBlockedNames(siteCfg.names);
  for (const g of GAMES) {
    const b = BASE.get(g.id), o = games[g.id] || {};
    g.title = textOr(o.title, b.title);
    g.hook = textOr(o.hook, b.hook);
    g.tagline = textOr(o.tagline, b.tagline);
    if (typeof o.badge === 'string') { g.isNew = false; g.badge = o.badge; }
    else { g.isNew = b.isNew; g.badge = b.badge; }
  }
  if (cache) { try { localStorage.setItem(CACHE, JSON.stringify(siteCfg)); } catch { /* full or blocked */ } }
}

export function loadCachedCfg() {
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && typeof c === 'object') applySiteCfg(c, { cache: false }); } catch { /* none */ }
}

// the settings as they are stored (times as database timestamps through `ts`)
export function toStore(c, ts) {
  const o = { banner: c.banner || '', games: c.games || {}, off: c.off || {}, names: c.names || '', v: 2 };
  if (c.pause) {
    const p = c.pause;
    o.pause = { on: !!p.on, plan: !!p.plan, slots: p.slots || '', title: p.title || '', text: p.text || '' };
    if (p.from) o.pause.from = ts(p.from);
    if (p.until) o.pause.until = ts(p.until);
  }
  return o;
}

// 0 = playable, 1 = paused (shown, not playable), 2 = hidden
export const gameState = (id) => siteCfg.off[id] || 0;
