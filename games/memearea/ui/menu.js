// Start menu and the search for a public lobby.
import { h, button } from './dom.js';
import { t } from '../i18n.js';
import { AVATARS, COLORS, cleanCode, validCode, CODE_LEN } from '../core/protocol.js';
import { counts } from '../data/catalog.js';
import { profile } from '../../../shared/net.js';
import { account } from '../../../shared/backend.js';
import { creditsDialog, settingsDialog, helpDialog } from './dialogs.js';
import { cleanCfg } from '../core/settings.js';

export function menuScreen(app) {
  const el = h('div', { class: 'ma-screen' });
  const draw = () => {
    el.replaceChildren();
    const wrap = h('div', { class: 'ma-wrap' });
    app.setMid();
    wrap.append(h('div', { class: 'ma-hero' }, h('div', { class: 'ma-logo' }, h('span', { text: 'Meme' }), h('span', { text: 'Area' })), h('p', { text: t('tagline') })));

    // who am I
    const nameIn = h('input', { class: 'ma-input', maxlength: '18', autocomplete: 'nickname', placeholder: t('menu.namePh'), value: profile.name || app.save.guestName || '', 'aria-label': t('menu.name') });
    nameIn.addEventListener('change', () => {
      const v = nameIn.value.trim();
      if (!app.saveName(v)) { app.toast(profile.reason === 'blocked' ? t('upload.errBadName') : t('upload.errName'), 'err'); nameIn.value = profile.name || ''; }
      else app.net?.pushPresence();
    });
    const avs = h('div', { class: 'ma-avatars', role: 'group', 'aria-label': t('menu.avatar') }, AVATARS.map((a, i) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(app.save.prof.av === i), 'aria-label': a, text: a });
      b.addEventListener('click', () => { app.save.prof.av = i; app.persist(); app.sound.play('click'); [...avs.children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === i))); preview.textContent = a; });
      return b;
    }));
    const cols = h('div', { class: 'ma-colors', role: 'group', 'aria-label': t('menu.colour') }, COLORS.map((c, i) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(app.save.prof.c === i), 'aria-label': c, style: { background: c } });
      b.addEventListener('click', () => { app.save.prof.c = i; app.persist(); app.sound.play('click'); [...cols.children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === i))); preview.style.setProperty('--c', c); });
      return b;
    }));
    const preview = h('div', { class: 'ma-av lg', style: { '--c': COLORS[app.save.prof.c] }, text: AVATARS[app.save.prof.av] });
    wrap.append(h('section', { class: 'ma-panel' },
      h('div', { class: 'ma-row', style: { alignItems: 'flex-start', gap: '16px' } }, preview,
        h('div', { style: { flex: '1', minWidth: '220px', display: 'grid', gap: '10px' } },
          h('label', { class: 'ma-field' }, h('span', { text: t('menu.name') }), nameIn), avs, cols))));

    // online off?
    if (app.offReason || (!app.net && app.platform === undefined)) {
      const why = app.offReason === 'host' ? t('menu.offHost') : app.offReason === 'access' ? t('menu.offAccess') : app.offReason ? t('menu.offConn') : '';
      if (why) wrap.append(h('div', { class: 'ma-msg err' }, h('b', { text: t('menu.offTitle') }), h('div', { text: why })));
    }
    const can = !!app.net;
    const tile = (cls, ic, title, sub, onClick, extra = null) => {
      const b = h('div', { class: `ma-tile ${cls}${extra ? ' has-form' : ''}`, role: 'button', tabindex: '0', 'aria-disabled': String(!can) }, h('b', { text: title }), h('small', { text: sub }), h('span', { class: 'ma-tile-ic', 'aria-hidden': 'true', text: ic }), extra);
      const go = (e) => { if (e.target.closest('input, button') && e.target !== b) return; if (!can) { app.toast(t('menu.offTitle'), 'err'); return; } app.sound.play('click'); onClick(); };
      b.addEventListener('click', go);
      b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === b) { e.preventDefault(); go(e); } });
      return b;
    };
    const codeIn = h('input', { class: 'ma-input', maxlength: String(CODE_LEN), inputmode: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: t('menu.codePh'), 'aria-label': t('menu.code') });
    codeIn.addEventListener('input', () => { codeIn.value = cleanCode(codeIn.value).toUpperCase(); });
    const join = (spectator) => {
      const c = cleanCode(codeIn.value);
      if (!validCode(c)) { app.toast(t('net.err.badCode'), 'err'); app.sound.play('error'); codeIn.focus(); return; }
      app.joinCode(c, { spectator });
    };
    codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(false); });
    const joinTile = tile('', '🔑', t('menu.join'), t('menu.joinSub'), () => join(false),
      h('div', { class: 'ma-joinbox', style: { marginTop: '8px' } }, codeIn,
        button(t('menu.join'), (e) => { e.stopPropagation(); join(false); }, 'cyan'),
        button('👁', (e) => { e.stopPropagation(); join(true); }, 'ghost', null, { 'aria-label': t('menu.watch'), title: t('menu.watchSub') })));
    wrap.append(h('div', { class: 'ma-menu' },
      tile('pri', '🎲', t('menu.quick'), t('menu.quickSub'), () => app.show('quick')),
      tile('sec', '🔒', t('menu.create'), t('menu.createSub'), async () => {
        const ok = await app.net.create({ pub: false, cfg: cleanCfg(app.save.cfg || {}) });
        if (ok) { app.sound.play('join'); app.ctx.onStart(); }
      }),
      joinTile));

    // more
    const c = app.catalogReady ? counts() : null;
    const more = h('div', { class: 'ma-sub' },
      button(t('menu.upload'), () => app.show('upload'), 'ghost sm', 'upload'),
      button(t('menu.mine'), () => app.show('mine'), 'ghost sm', 'image'),
      button(t('menu.help'), () => helpDialog(app), 'ghost sm', 'help'),
      button(t('menu.settings'), () => settingsDialog(app), 'ghost sm', 'gear'),
      button(t('menu.credits'), () => creditsDialog(app), 'ghost sm', 'image'));
    wrap.append(more);
    const st = app.save.stats;
    wrap.append(h('p', { class: 'ma-note', style: { textAlign: 'center' } },
      c ? `${t('menu.templates', c.total)} · ${t('menu.gifs', c.anim)}` : t('common.loading'),
      st.games ? ` · ${t('menu.stats', st.games, st.wins)}` : '',
      account.signedIn ? '' : ''));
    el.append(wrap);
  };
  draw();
  return {
    el,
    update(what) { if (what === 'catalog' || what === 'online') draw(); },
    relang: draw,
  };
}

export function quickScreen(app) {
  const status = h('p', { class: 'ma-note', style: { textAlign: 'center', fontSize: '16px' }, text: t('quick.searching') });
  const el = h('div', { class: 'ma-screen', style: { justifyContent: 'center' } },
    h('div', { class: 'ma-wrap', style: { maxWidth: '480px', alignItems: 'center' } },
      h('h2', { class: 'ma-winner', text: t('quick.title') }),
      h('div', { class: 'ma-radar', 'aria-hidden': 'true' }),
      status,
      button(t('quick.cancel'), () => { cancelled = true; app.net?.leave(true); app.show('menu'); }, 'ghost')));
  let cancelled = false;
  app.setMid();
  (async () => {
    if (!app.net) { app.show('menu'); return; }
    await new Promise((r) => setTimeout(r, 600));
    if (cancelled) return;
    const ok = await app.net.quick();
    if (cancelled) { app.net.leave(true); return; }
    if (ok) { app.sound.play('join'); app.ctx.onStart(); } else app.show('menu');
  })();
  return { el, update(what) { if (what === 'view' && app.net?.view === 'busy') status.textContent = t('quick.joining'); }, destroy() { cancelled = cancelled || app.net?.view !== 'room'; } };
}
