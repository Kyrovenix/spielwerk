// Meme Area: the frame of the game. Header, screens, dialogs, messages, sound, and the link
// between the online room (net/room.js) and what is on screen.
import { h, clear, iconButton, icon } from './ui/dom.js';
import { t, getLang, setLang, onLang } from './i18n.js';
import { loadSave, storeSave, flushSave } from './save.js';
import { Sound } from './audio.js';
import { MemeNet } from './net/room.js';
import { loadCatalog, pickerList, entryOf } from './data/catalog.js';
import { setTemplateSources, clearTemplates } from './render/template.js';
import { addFontCss, preloadAllFonts } from './render/fonts.js';
import { stopWorker } from './gif/index.js';
import { pushRecent } from './core/picker.js';
import { cleanCode, validCode } from './core/protocol.js';
import { account, moderation, partySeats } from '../../shared/backend.js';
import { profile, shownName } from '../../shared/net.js';
import { menuScreen, quickScreen } from './ui/menu.js';
import { lobbyScreen } from './ui/lobby.js';
import { gameScreen } from './ui/game.js';
import { settingsDialog, helpDialog, creditsDialog, confirmDialog } from './ui/dialogs.js';
import { uploadScreen, mineScreen } from './ui/upload.js';

export class App {
  constructor(mountEl, ctx) {
    this.ctx = ctx;
    this.mountEl = mountEl;
    this.save = loadSave();
    this.sound = new Sound(this.save.set);
    this.muted = new Set(); // tokens of muted players (this visit only)
    this.hiddenMemes = new Set();
    this.ac = new AbortController();
    this.timers = new Set();
    this.root = h('div', { class: 'ma-root', lang: getLang() });
    this.root.append(h('div', { class: 'ma-bg', 'aria-hidden': 'true' }));
    this.buildTop();
    this.main = h('main', { class: 'ma-main' });
    this.toasts = h('div', { class: 'ma-toasts', role: 'status', 'aria-live': 'polite' });
    this.root.append(this.main, this.toasts);
    mountEl.appendChild(this.root);
    this.applyMotion();
    const on = (el, ev, fn, opts) => el.addEventListener(ev, fn, { signal: this.ac.signal, ...opts });
    // the first tap or key starts the sound (browsers allow it only then)
    on(this.root, 'pointerdown', () => { this.sound.unlock(); ctx.activate(); }, { capture: true });
    on(this.root, 'keydown', () => this.sound.unlock(), { capture: true });
    on(window, 'keydown', (e) => this.onKey(e));
    on(window, 'pagehide', () => flushSave(this.save));
    this.offLang = onLang((l) => { this.root.lang = l; this.buildTopTexts(); this.screen?.relang?.(); this.route(true); this.net?.pushPresence(); });
    // a new name in the portal (welcome dialog, profile) goes to the room at once
    const onName = () => this.net?.pushPresence();
    profile.on(onName);
    this.offProfile = () => profile.listeners?.delete(onName);
    this.mq = matchMedia('(prefers-reduced-motion: reduce)');
    on(this.mq, 'change', () => this.applyMotion());
    addFontCss();
    setTimeout(() => preloadAllFonts(), 1200);
    this.screenName = '';
    this.show('menu');
    this.init();
  }

  // ---------- start ----------
  async init() {
    const P = globalThis.window?.spielwerk;
    this.platform = P;
    let db = null;
    if (P && P.configured !== false) { try { db = await P.use('db'); } catch { db = null; } }
    this.db = db;
    try { await loadCatalog(db); } catch (e) { console.warn('Meme Area: Vorlagen nicht geladen', e); }
    setTemplateSources({ entry: entryOf, upload: (id) => this.loadUpload(id), ext: (id) => (this.net ? this.net.loadExt(id) : null) });
    this.catalogReady = true;
    this.screen?.update?.('catalog');
    // online
    this.offReason = '';
    if (!P || P.configured === false) this.offReason = 'host';
    else {
      let party = null, room = null;
      try { [party, room] = await Promise.all([P.use('party'), P.use('room')]); } catch { party = null; }
      if (!party) this.offReason = account.status === 'error' || !account.uid ? 'access' : 'conn';
      else {
        this.net = new MemeNet({
          party,
          announce: room ? () => room.lobby('ma', { player: this.me().n }) : null,
          catalog: pickerList,
          me: () => this.me(),
          recent: () => this.save.recent,
          remember: (ids) => this.remember(ids),
          seatsString: partySeats,
          // well-known templates: only an admin's device can read them (Firestore memeExt, admin only)
          ext: {
            allowed: () => account.admin === true && !!this.db,
            denied: () => account.admin === false,
            list: () => this.extList(),
            load: (id) => this.extPicture(id),
          },
          playerName: (n) => t('common.playerN', n),
          names: {
            get: (code) => JSON.parse(sessionStorage.getItem(`memearea.names.${code}`) || 'null'),
            set: (code, v) => sessionStorage.setItem(`memearea.names.${code}`, JSON.stringify(v)),
          },
        });
        this.offNet = this.net.on((what, data) => this.onNet(what, data));
      }
    }
    this.screen?.update?.('online');
    if (!this.net) return;
    // an invite link (#memearea/join/<code>) or the room this tab was in before a reload
    const m = /^join:([a-z0-9]{4,8})$/i.exec(this.ctx.intent || '');
    if (m && validCode(cleanCode(m[1]))) this.joinCode(m[1]);
    else this.net.resume().then((ok) => { if (ok) this.toast(t('net.rejoined')); });
  }

  me() {
    const name = shownName(profile.name, '') || this.save.guestName || (getLang() === 'en' ? 'Player' : 'Spieler');
    return { n: name.slice(0, 18), c: this.save.prof.c, av: this.save.prof.av, l: getLang() };
  }

  remember(ids) { this.save.recent = pushRecent(this.save.recent, ids); storeSave(this.save); }
  persist() { storeSave(this.save); }

  // ---------- well-known templates (admin) ----------
  // the index (memeExtIdx/all, one read) once per visit; the pictures only when they are dealt
  async extList() {
    if (!this.db || account.admin !== true) return [];
    if (!this.extIdx) {
      this.extIdx = this.db.doc('memeExtIdx/all').get().then((s) => {
        const t = s.exists ? s.data().t || {} : {};
        return Object.entries(t).filter(([id, x]) => /^[A-Za-z0-9]{20}$/.test(id) && x && x.on !== false)
          .map(([id, x]) => ({ id: `x_${id}`, c: String(x.c || '').split(',').filter(Boolean), an: x.a === 1, x: true }));
      }).catch((e) => { this.extIdx = null; console.warn('Meme Area: bekannte Templates', e?.code || e); return []; });
    }
    return this.extIdx;
  }
  async extPicture(id) {
    if (!this.db || account.admin !== true) return null;
    const s = await this.db.doc(`memeExt/${id.slice(2)}`).get();
    if (!s.exists) return null;
    const d = s.data();
    if (!/^image\/(png|jpeg|webp|gif)$/.test(d.mime) || typeof d.d !== 'string') return null;
    return { m: d.mime, d: d.d, w: d.w | 0, h: d.h | 0, n: String(d.n || '').slice(0, 60), fr: d.fr | 0 || 1, c: (Array.isArray(d.c) ? d.c : []).join(',').slice(0, 60) };
  }

  async loadUpload(id) {
    if (!this.db) return null;
    const s = await this.db.doc(`memeTpl/${id}`).get();
    if (!s.exists) return null;
    const d = s.data();
    if (!/^image\/(png|jpeg|webp|gif)$/.test(d.mime) || typeof d.d !== 'string') return null;
    return d;
  }

  // ---------- header ----------
  buildTop() {
    this.top = h('header', { class: 'ma-top' });
    this.logo = h('div', { class: 'ma-logo', role: 'button', tabindex: '0', 'aria-label': 'Meme Area' }, h('span', { text: 'Meme' }), h('span', { text: 'Area' }));
    this.logo.addEventListener('click', () => { if (!this.net || this.net.view !== 'room') this.show('menu'); });
    this.mid = h('div', { class: 'ma-top-mid' });
    this.btnSound = h('button', { type: 'button', class: 'ma-ibtn' });
    this.btnSound.addEventListener('click', () => this.toggleSound());
    this.btnSet = iconButton('gear', '', () => settingsDialog(this));
    this.btnHelp = iconButton('help', '', () => helpDialog(this));
    this.btnHelp.classList.add('ma-top-help');
    this.btnLeave = iconButton('exit', '', () => this.askLeave());
    this.top.append(this.logo, this.mid, this.btnSound, this.btnSet, this.btnHelp, this.btnLeave);
    this.root.append(this.top);
    this.buildTopTexts();
  }
  buildTopTexts() {
    const on = this.save.set.sfx || this.save.set.music;
    this.btnSound.innerHTML = icon(on ? 'sound' : 'mute');
    this.btnSound.setAttribute('aria-label', `${t('settings.sound')} / ${t('settings.music')}`);
    this.btnSound.setAttribute('aria-pressed', String(on));
    for (const [b, k] of [[this.btnSet, 'settings.title'], [this.btnHelp, 'help.title'], [this.btnLeave, 'common.leave']]) { b.setAttribute('aria-label', t(k)); b.title = t(k); }
    this.btnLeave.hidden = !(this.net && this.net.view === 'room');
  }
  setMid(...nodes) { clear(this.mid).append(...nodes.filter(Boolean)); }

  toggleSound() {
    const s = this.save.set;
    const on = !(s.sfx || s.music);
    // off switches both; on brings back the effects and the music as they were before
    if (!on) { this.soundBefore = { sfx: s.sfx, music: s.music }; s.sfx = false; s.music = false; }
    else { s.sfx = this.soundBefore?.sfx ?? true; s.music = this.soundBefore?.music ?? true; if (!s.sfx && !s.music) s.sfx = true; }
    this.sound.set({ sfx: s.sfx, music: s.music });
    this.persist();
    this.buildTopTexts();
    this.sound.play('click');
  }

  applyMotion() {
    const m = this.save.set.motion;
    this.calm = m === 'calm' || (m === 'auto' && this.mq?.matches);
    this.root.classList.toggle('ma-calm', !!this.calm);
  }

  // ---------- screens ----------
  show(name, params = {}) {
    if (this.screen?.destroy) { try { this.screen.destroy(); } catch (e) { console.warn(e); } }
    this.screen = null;
    this.screenName = name;
    clear(this.main);
    this.main.scrollTop = 0;
    const make = { menu: menuScreen, quick: quickScreen, lobby: lobbyScreen, game: gameScreen, upload: uploadScreen, mine: mineScreen }[name] || menuScreen;
    this.screen = make(this, params);
    this.main.append(this.screen.el);
    this.buildTopTexts();
    if (name === 'menu' || name === 'lobby' || name === 'upload' || name === 'mine' || name === 'quick') this.sound.setMood('menu');
  }

  // where the room says we are
  route(force = false) {
    const n = this.net;
    if (!n || n.view === 'idle') {
      if (['lobby', 'game'].includes(this.screenName) || force && this.screenName === 'menu') this.show('menu');
      return;
    }
    if (n.view === 'busy') return;
    const want = n.shown.ph === 'lobby' ? 'lobby' : 'game';
    if (this.screenName !== want || force) this.show(want);
  }

  // ---------- online events ----------
  onNet(what, data) {
    const n = this.net;
    switch (what) {
      case 'view': this.buildTopTexts(); this.route(); break;
      case 'state': {
        const want = n.shown.ph === 'lobby' ? 'lobby' : 'game';
        if (this.screenName !== want) { this.route(); if (want === 'lobby' && data?.prev?.ph && data.prev.ph !== 'lobby' && n.st.msg === 'few') this.toast(t('lobby.few'), 'warn'); }
        else this.screen?.update?.('state', data);
        if (want === 'lobby' && n.st.msg === 'empty') this.toast(t('net.err.empty'), 'warn');
        break;
      }
      case 'peers': {
        if (data?.joined?.length && this.seenPeers) for (const s of data.joined) { const p = n.peers.get(s); if (p && s !== n.seat) { this.toast(t('net.joined', p.pr.n)); this.sound.play('join'); } }
        if (data?.left?.length && this.seenPeers) for (const s of data.left) { if (s !== n.seat) { this.toast(t('net.left', n.nameOf(s))); this.sound.play('leave'); } }
        this.seenPeers = true;
        this.screen?.update?.('peers', data);
        break;
      }
      case 'host':
        if (n.isHost && this.seenHost) { this.toast(t('net.hostNow')); this.sound.play('notify'); }
        else if (this.seenHost && data && data !== n.seat) this.toast(t('net.hostIs', n.nameOf(data)));
        this.seenHost = true;
        this.screen?.update?.('host');
        break;
      case 'error': {
        const key = `net.err.${data}`;
        const text = t(key);
        this.toast(text === key ? t('net.err.conn') : text, 'err');
        this.sound.play('error');
        if (['kicked', 'roomGone', 'missing', 'full', 'banned'].includes(data)) { this.seenPeers = false; this.seenHost = false; }
        break;
      }
      case 'notice': if (n.notice === 'rejoined') this.toast(t('net.rejoined')); break;
      case 'reaction': {
        const p = n.peers.get(data.seat);
        if (p && this.muted.has(p.k)) return;
        this.screen?.update?.('reaction', data);
        break;
      }
      default: this.screen?.update?.(what, data);
    }
  }

  // ---------- actions ----------
  async joinCode(code, opts = {}) {
    if (!this.net) { this.toast(t('menu.offTitle'), 'err'); return false; }
    const ok = await this.net.join(cleanCode(code), opts);
    if (ok) { this.sound.play('join'); this.ctx.onStart(); }
    return ok;
  }

  async askLeave() {
    const n = this.net;
    if (!n || n.view !== 'room') { this.show('menu'); return; }
    const host = n.isHost && n.players().length > 1;
    if (!(await confirmDialog(this, t('lobby.leaveQ'), host ? t('lobby.leaveHostQ') : '', t('common.leave')))) return;
    await n.leave();
    this.seenPeers = false; this.seenHost = false;
    this.show('menu');
  }

  onKey(e) {
    if (!this.ctx.isActive()) return;
    if (e.key === 'Escape') {
      const modal = this.root.querySelector('.ma-modal:last-of-type, .ma-preview');
      if (modal) { modal.dispatchEvent(new CustomEvent('ma-close')); e.preventDefault(); return; }
    }
    this.screen?.key?.(e);
  }

  // ---------- messages and dialogs ----------
  toast(text, kind = '') {
    if (!text) return;
    const el = h('div', { class: `ma-toast${kind ? ` ${kind}` : ''}`, text });
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    this.later(() => el.remove(), kind === 'err' ? 4200 : 2800);
  }

  // content: an element; returns close(). onClose runs when it closes (Esc, outside click, close()).
  modal(content, { wide = false, onClose = null, label = '' } = {}) {
    const box = h('div', { class: `ma-dialog${wide ? ' wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, content);
    const wrap = h('div', { class: 'ma-modal' }, box);
    let closed = false;
    const close = () => { if (closed) return; closed = true; wrap.remove(); onClose?.(); this.lastFocus?.focus?.(); };
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('ma-close', close);
    this.lastFocus = document.activeElement;
    this.root.append(wrap);
    setTimeout(() => (box.querySelector('[data-autofocus]') || box.querySelector('button, input, select, textarea'))?.focus?.(), 30);
    this.sound.play('open');
    return close;
  }

  later(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); return id; }

  saveName(v) {
    const ok = profile.setName(v);
    if (!ok && v) { this.save.guestName = ''; return false; }
    return true;
  }

  get lang() { return getLang(); }
  setLang(l) { setLang(l); }

  destroy() {
    this.ac.abort();
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    try { this.screen?.destroy?.(); } catch (e) { console.warn(e); }
    this.offLang?.();
    this.offProfile?.();
    this.offNet?.();
    this.net?.leave(true).catch(() => {});
    this.sound.destroy();
    clearTemplates();
    stopWorker();
    flushSave(this.save);
    this.root.remove();
  }
}
