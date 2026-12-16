// The lobby: code and invite link, players with readiness and host, the host's settings, start.
import { h, button, icon, sw, seg, stepper } from './dom.js';
import { t } from '../i18n.js';
import { AVATARS, COLORS, isPlayerSeat } from '../core/protocol.js';
import { CATEGORIES, MODES, MODE_IDS, LIMITS, cleanCfg } from '../core/settings.js';
import { counts } from '../data/catalog.js';
import { confirmDialog, reportDialog } from './dialogs.js';
import { account } from '../../../shared/backend.js';

export const inviteLink = (code) => `${location.origin}${location.pathname}#memearea/join/${String(code).toUpperCase()}`;

export function avatarEl(pr, cls = '', host = false) {
  const el = h('span', { class: `ma-av ${cls}`, style: { '--c': COLORS[pr?.c ?? 0] }, text: AVATARS[pr?.av ?? 0] });
  if (host) el.append(h('span', { class: 'ma-crown', 'aria-label': t('common.host'), text: '👑' }));
  return el;
}

export function playerMenu(app, seat, anchor) {
  const n = app.net;
  const p = n.peers.get(seat);
  if (!p || seat === n.seat) return;
  document.querySelector('.ma-menu-pop')?.remove();
  const pop = h('div', { class: 'ma-menu-pop', role: 'menu' });
  const add = (label, fn, cls = '') => pop.append(h('button', { type: 'button', role: 'menuitem', class: cls, text: label, onclick: () => { pop.remove(); fn(); } }));
  const muted = app.muted.has(p.k);
  add(muted ? t('lobby.unmute') : t('lobby.mute'), () => { if (muted) app.muted.delete(p.k); else app.muted.add(p.k); app.screen?.update?.('peers'); });
  add(t('lobby.report'), () => reportDialog(app, { kind: 'player', seat, name: p.pr.n }));
  if (n.isHost && isPlayerSeat(seat)) add(t('lobby.makeHost'), () => n.makeHost(seat));
  if (n.isHost) add(t('lobby.kick'), async () => { if (await confirmDialog(app, t('lobby.kick'), t('lobby.kickQ', p.pr.n), t('lobby.kick'), true)) n.kick(seat); }, 'danger');
  const r = anchor.getBoundingClientRect(), rr = app.root.getBoundingClientRect();
  pop.style.left = `${Math.max(8, Math.min(rr.width - 220, r.left - rr.left - 150))}px`;
  pop.style.top = `${Math.min(rr.height - 200, r.bottom - rr.top + 6)}px`;
  app.root.append(pop);
  const off = (e) => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('pointerdown', off, true); } };
  setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
  pop.querySelector('button')?.focus();
}

export function lobbyScreen(app) {
  const n = app.net;
  const el = h('div', { class: 'ma-screen' });
  const wrap = h('div', { class: 'ma-wrap' });
  el.append(wrap);
  const top = h('div', { class: 'ma-lobby' });
  const left = h('div', { style: { display: 'grid', gap: '16px', minWidth: '0' } });
  const right = h('div', { style: { display: 'grid', gap: '16px', minWidth: '0' } });
  top.append(left, right);
  const msgBox = h('div');
  wrap.append(msgBox, top);
  let countdownT = 0;
  const codePanel = h('section', { class: 'ma-panel' });
  const playersPanel = h('section', { class: 'ma-panel' });
  const actions = h('section', { class: 'ma-panel' });
  const setPanel = h('section', { class: 'ma-panel' });
  left.append(codePanel, playersPanel, actions);
  right.append(setPanel);

  const drawCode = () => {
    codePanel.replaceChildren();
    const code = n.code.toUpperCase();
    app.setMid(h('span', { class: `ma-badge ${n.meta.pub ? 'cyan' : 'pink ma-mid-opt'}`, text: n.meta.pub ? t('lobby.public') : t('lobby.private') }), n.meta.pub ? null : h('b', { text: code }));
    if (n.meta.pub) {
      codePanel.append(h('h2', { text: t('lobby.public') }), h('p', { class: 'ma-note', text: t('lobby.autoWait') }));
      const cd = h('div', { class: 'ma-countdown', 'aria-live': 'polite' });
      codePanel.append(cd);
      clearInterval(countdownT);
      const tick = () => { const s = Math.ceil((n.st.d - n.now()) / 1000); cd.textContent = n.st.msg === 'auto' && n.st.d && s > 0 ? t('lobby.autoStart', s) : ''; if (s > 0 && s <= 3 && n.st.msg === 'auto' && cd.dataset.s !== String(s)) { cd.dataset.s = String(s); app.sound.play('tick'); } };
      tick();
      countdownT = setInterval(tick, 250);
      return;
    }
    const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); app.toast(done); app.sound.play('click'); } catch { app.toast(text); } };
    codePanel.append(h('h2', { text: t('lobby.private') }),
      h('div', { class: 'ma-code' },
        h('span', { class: 'ma-code-v', 'aria-label': `${t('lobby.code')} ${code.split('').join(' ')}`, text: code }),
        h('div', { class: 'ma-row' },
          button(t('lobby.copyCode'), () => copy(code, t('lobby.codeCopied')), 'sm', 'copy'),
          button(t('lobby.copyLink'), () => copy(inviteLink(code), t('lobby.linkCopied')), 'sm', 'link'),
          navigator.share ? button(t('lobby.shareLink'), () => navigator.share({ title: 'Meme Area', text: t('lobby.inviteText', code), url: inviteLink(code) }).catch(() => {}), 'sm', 'share') : null)));
  };

  const drawPlayers = () => {
    playersPanel.replaceChildren();
    const ps = n.players(), specs = n.spectators();
    playersPanel.append(h('div', { class: 'ma-row between' }, h('h2', { text: t('common.players') }), h('span', { class: 'ma-badge', text: t('lobby.seats', ps.length, n.cfg.max) })));
    const list = h('div', { class: 'ma-players' });
    for (const p of ps) {
      const me = p.seat === n.seat, host = p.seat === n.meta.h;
      const muted = app.muted.has(p.k);
      const more = me ? null : h('button', { type: 'button', class: 'ma-ibtn', 'aria-label': `${p.pr.n}: ${t('common.more')}`, html: icon('dots') });
      more?.addEventListener('click', () => playerMenu(app, p.seat, more));
      list.append(h('div', { class: `ma-player${me ? ' me' : ''}` }, avatarEl(p.pr, '', host),
        h('div', { class: 'ma-pn' }, h('b', { text: `${p.pr.n}${me ? ` (${t('common.you')})` : ''}${muted ? ' 🔇' : ''}` }),
          h('small', { class: host || p.pr.rd ? 'ma-ok' : 'ma-wait', text: host ? t('common.host') : p.pr.rd ? `✓ ${t('lobby.ready')}` : t('lobby.notReady') })),
        more));
    }
    for (let i = ps.length; i < Math.min(n.cfg.max, ps.length + 2); i++) list.append(h('div', { class: 'ma-empty-seat' }, h('span', { class: 'ma-spin', style: { opacity: '.35' } }), '…'));
    playersPanel.append(list);
    if (specs.length) {
      playersPanel.append(h('h3', { text: `${t('common.spectators')} (${specs.length})` }));
      const sl = h('div', { class: 'ma-row' });
      for (const p of specs) {
        const b = h('button', { type: 'button', class: 'ma-chip', title: p.pr.n }, avatarEl(p.pr, 'sm'), p.pr.n);
        if (p.seat !== n.seat) b.addEventListener('click', () => playerMenu(app, p.seat, b));
        sl.append(b);
      }
      playersPanel.append(sl);
    }
  };

  const drawActions = () => {
    actions.replaceChildren();
    const ps = n.players();
    const notReady = ps.filter((p) => p.seat !== n.meta.h && !p.pr.rd).length;
    if (n.spectator) actions.append(h('p', { class: 'ma-note', text: t('lobby.spectating') }));
    const row = h('div', { class: 'ma-row' });
    if (n.isHost) {
      const few = ps.length < 2;
      const startBtn = button(notReady && !n.meta.pub && !few ? t('lobby.startAnyway') : t('lobby.start'), async () => {
        if (notReady && !n.meta.pub && !(await confirmDialog(app, t('lobby.start'), t('lobby.waitReady', notReady), t('lobby.startAnyway')))) return;
        app.sound.play('go');
        n.start();
      }, 'pri big', 'play', { disabled: few, 'data-autofocus': '' });
      row.append(startBtn);
      actions.append(row, h('p', { class: 'ma-note', text: few ? t('lobby.needTwo') : notReady ? t('lobby.waitReady', notReady) : t('lobby.allReady') }));
    } else if (!n.spectator) {
      const me = n.peers.get(n.seat);
      const rd = !!me?.pr.rd;
      row.append(button(rd ? t('lobby.notYet') : t('lobby.imReady'), () => { n.setReady(!rd); app.sound.play(rd ? 'click' : 'join'); drawActions(); }, rd ? 'ghost big' : 'pri big', rd ? null : 'check', { 'data-autofocus': '' }));
      actions.append(row, h('p', { class: 'ma-note', text: t('lobby.waitingHost') }));
    } else actions.append(h('p', { class: 'ma-note', text: t('lobby.waitingHost') }));
  };

  const drawSettings = () => {
    setPanel.replaceChildren();
    const c = n.cfg;
    const editable = n.isHost && !n.meta.pub;
    const set = (patch) => {
      app.save.cfg = cleanCfg({ ...c, ...patch });
      app.persist();
      n.setCfg(patch);
    };
    setPanel.append(h('h2', { text: t('lobby.settings') }), h('p', { class: 'ma-note', text: n.meta.pub ? t('lobby.publicFixed') : editable ? '' : t('lobby.onlyHost') }));
    const box = h('div', { class: 'ma-cfg' });
    const line = (label, ctl) => h('div', { class: 'ma-cfgline' }, h('span', { text: label }), ctl);
    const m = MODES[c.mode] || MODES.normal;
    // modes as a list with a short description
    const modes = h('div', { class: 'ma-chips', role: 'radiogroup', 'aria-label': t('set.mode') });
    for (const id of MODE_IDS) {
      const b = h('button', { type: 'button', class: 'ma-chip', role: 'radio', 'aria-checked': String(id === c.mode), 'aria-pressed': String(id === c.mode), disabled: !editable, title: t(`modes.${id}`)[1] }, `${MODES[id].icon} ${t(`modes.${id}`)[0]}`);
      b.addEventListener('click', () => set({ mode: id }));
      modes.append(b);
    }
    box.append(h('div', { class: 'ma-field', style: { padding: '6px 0 10px', borderBottom: '1px solid var(--line)' } }, h('span', { text: t('set.mode') }), modes, h('p', { class: 'ma-note', text: t(`modes.${c.mode}`)[1] })));
    box.append(line(t('set.rounds'), stepper(c.rounds, LIMITS.rounds, 1, (v) => String(v), (v) => set({ rounds: v }), !editable)));
    box.append(line(t('set.max'), stepper(c.max, [Math.max(2, n.players().length), 16], 1, (v) => String(v), (v) => set({ max: v }), !editable)));
    box.append(line(t('set.ct'), m.create ? h('b', { text: `${m.create} ${t('common.seconds')}` }) : stepper(c.ct, LIMITS.ct, 15, (v) => `${v} ${t('common.seconds')}`, (v) => set({ ct: v }), !editable)));
    box.append(line(t('set.vt'), seg([[0, t('set.vtAuto')], [6, '6 s'], [8, '8 s'], [10, '10 s'], [14, '14 s']], c.vt, (v) => set({ vt: v }), { 'aria-label': t('set.vt'), ...(editable ? {} : { inert: '' }) })));
    box.append(line(t('set.rr'), m.rerolls !== null ? h('b', { text: String(m.rerolls) }) : stepper(c.rr, LIMITS.rr, 1, (v) => String(v), (v) => set({ rr: v }), !editable)));
    // categories with the number of templates in each
    const cnt = counts().cats;
    const chips = h('div', { class: 'ma-chips', role: 'group', 'aria-label': t('set.cats') });
    for (const cat of CATEGORIES) {
      const on = c.cats.includes(cat.id);
      const b = h('button', { type: 'button', class: 'ma-chip', 'aria-pressed': String(on), disabled: !editable || (!cnt[cat.id] && !on) }, `${cat.icon} ${t(`cats.${cat.id}`)}`, h('small', { text: cnt[cat.id] ? String(cnt[cat.id]) : t('set.none') }));
      b.addEventListener('click', () => {
        const next = on ? c.cats.filter((x) => x !== cat.id) : [...c.cats, cat.id];
        if (!next.length) { app.toast(t('lobby.emptyCats'), 'warn'); return; }
        set({ cats: next });
      });
      chips.append(b);
    }
    box.append(h('div', { class: 'ma-field', style: { padding: '8px 0 10px', borderBottom: '1px solid var(--line)' } }, h('span', { text: t('set.cats') }), chips,
      editable ? h('div', { class: 'ma-row' }, button(t('set.catAll'), () => set({ cats: CATEGORIES.map((x) => x.id) }), 'ghost sm')) : null));
    // well-known templates: only an admin sees the setting, and only in a private lobby (the rules check it too)
    if (account.admin === true && !n.meta.pub) {
      box.append(h('div', { class: 'ma-field', style: { padding: '8px 0 10px', borderBottom: '1px solid var(--line)' } }, h('span', { text: t('set.xt') }),
        seg([[0, t('set.xtOff')], [1, t('set.xtMix')], [2, t('set.xtOnly')]], c.xt, (v) => set({ xt: v }), { 'aria-label': t('set.xt'), ...(n.isHost ? {} : { inert: '' }) }),
        h('p', { class: 'ma-note', text: n.isHost ? t('set.xtNote') : t('set.xtHost') })));
    } else if (c.xt > 0 && !n.meta.pub) box.append(h('div', { class: 'ma-msg', text: t('set.xtActive') }));
    const switchRow = (label, key, small = '', dis = false) => h('div', { class: 'ma-switchrow' }, h('span', null, label, small ? h('small', { text: small }) : null), sw(c[key], (v) => set({ [key]: v }), { disabled: !editable || dis, 'aria-label': label }));
    box.append(switchRow(t('set.gif'), 'gif', '', c.mode === 'gif'));
    box.append(switchRow(t('set.bud'), 'bud', t('set.budTwo')));
    box.append(switchRow(t('set.spec'), 'spec'));
    box.append(switchRow(t('set.filt'), 'filt'));
    box.append(switchRow(t('set.late'), 'late'));
    box.append(switchRow(t('set.lead'), 'lead'));
    setPanel.append(box);
  };

  const drawMsg = () => {
    msgBox.replaceChildren();
    if (n.st.msg === 'few') msgBox.append(h('div', { class: 'ma-msg', text: t('lobby.few') }));
    if (n.st.msg === 'empty') msgBox.append(h('div', { class: 'ma-msg err', text: t('lobby.emptyCats') }));
  };

  const all = () => { drawCode(); drawPlayers(); drawActions(); drawSettings(); drawMsg(); };
  all();
  // the host's heartbeat changes meta every few seconds: redraw only when host or visibility changed
  let lastMeta = `${n.meta.h}|${n.meta.pub}`;
  return {
    el,
    update(what) {
      if (what === 'peers') { drawPlayers(); drawActions(); if (!n.meta.pub) drawSettings(); }
      else if (what === 'cfg') drawSettings();
      else if (what === 'host' || what === 'meta') {
        const k = `${n.meta.h}|${n.meta.pub}`;
        if (what === 'meta' && k === lastMeta) return;
        lastMeta = k;
        drawCode(); drawPlayers(); drawActions(); drawSettings();
      }
      else if (what === 'state') { drawMsg(); drawCode(); }
      else if (what === 'catalog') drawSettings();
    },
    relang: all,
    destroy() { clearInterval(countdownT); document.querySelector('.ma-menu-pop')?.remove(); },
  };
}
