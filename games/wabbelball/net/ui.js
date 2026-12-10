// The online screen: private room (create, share code, join), search for an opponent, lobby.
import { h, button, select, field } from '../ui/dom.js';
import { frame } from '../ui/screens/menu.js';
import { T } from '../data/texts.js';
import { blobCanvas } from '../ui/previews.js';
import { cleanCode, CODE_LEN } from './protocol.js';
import { RoomNet } from './room.js';
import { WsNet, serverUrl } from './ws.js';

const MODES = ['quick', 'standard', 'rally', 'bo3'];

export function getNet(app) {
  if (!app.net) app.net = serverUrl() ? new WsNet(app, serverUrl()) : new RoomNet(app);
  return app.net;
}

export function onlineScreen(app) {
  const net = getNet(app), O = T.online;
  const body = h('div');
  let codeVal = '';
  const draw = () => {
    body.textContent = '';
    if (net.error) body.append(h('div', { class: 'wb-errbox', role: 'alert', style: { marginBottom: '12px' }, text: net.error }));
    if (net.status === 'checking' || net.status === 'idle') { body.append(h('p', null, h('span', { class: 'wb-spin' }), ' ', T.common.loading)); return; }
    if (net.status === 'off') {
      // the room tells why (not signed in, no connection, no online service); the server only knows it is unreachable
      const off = net.offInfo?.() || { title: O.statusNoNet, text: O.errors.transport };
      body.append(h('div', { class: 'wb-panel' }, h('h3', { text: off.title }), h('p', { style: { margin: 0 }, text: off.text }),
        off.steps ? h('ol', { class: 'wb-steps' }, off.steps.map((s) => h('li', { text: s }))) : null,
        h('p', { class: 'wb-note', text: O.offLocal })));
      return;
    }
    if (net.view === 'search') {
      const n = net.searching();
      body.append(h('div', { class: 'wb-panel', style: { textAlign: 'center' } },
        h('p', null, h('span', { class: 'wb-spin' }), ' ', O.searching),
        h('p', { class: 'wb-note', text: n ? `${n} weitere Spieler suchen gerade.` : O.lobbyEmpty }),
        button(O.cancelSearch, () => net.leave(), '', 'back', { 'data-autofocus': '' })));
      return;
    }
    if (net.view === 'room') {
      const info = net.lobbyInfo();
      const pl = (x) => x ? h('div', { class: 'wb-pl' }, blobCanvas(x.color, x.skin, x.ready ? 'happy' : 'neutral', 44, 52),
        h('div', null, h('b', { text: `${x.name}${x.me ? ` (${O.you})` : ''}` }), h('div', { class: `wb-st${x.ready ? ' wb-ok' : ''}`, text: `${x.role === 'host' ? O.host : O.guest} · ${x.ready ? O.ready : O.notReady}` })))
        : h('div', { class: 'wb-pl' }, h('span', { class: 'wb-spin' }), h('span', { class: 'wb-dimtxt', text: O.waiting }));
      const panel = h('div', { class: 'wb-panel' });
      if (net.role === 'host' && !net.auto) {
        panel.append(h('p', { style: { margin: '0 0 6px' }, text: O.shareCode }), h('div', { class: 'wb-code', 'aria-label': `${O.code} ${net.code.split('').join(' ')}`, text: net.code }),
          h('div', { style: { display: 'flex', justifyContent: 'center', marginTop: '8px' } }, button(T.common.copy, async (e) => { try { await navigator.clipboard.writeText(net.code); e.target.textContent = T.common.copied; } catch { /* not allowed */ } }, '', 'copy')));
      } else panel.append(h('p', { class: 'wb-note', style: { marginTop: 0 }, text: `${O.code}: ${net.code}` }));
      panel.append(h('h3', { style: { marginTop: '14px' }, text: O.players }), h('div', { class: 'wb-players' }, pl(info.players[0]), pl(info.players[1])));
      const acts = h('div', { class: 'wb-foot' });
      if (net.role === 'host') {
        panel.append(field(O.choose, select(MODES.map((m) => [m, T.modes[m].name]), info.mode, (v) => net.setMode(v), O.choose)));
        acts.append(button(O.leave, () => net.leave()), button(O.start, () => net.start(), 'wb-pri', 'play', { disabled: !info.canStart, 'data-autofocus': '' }));
      } else {
        panel.append(h('p', { class: 'wb-note', text: `${T.single.mode}: ${T.modes[info.mode]?.name || ''}` }));
        const me = info.players.find((x) => x.me);
        acts.append(button(O.leave, () => net.leave()), button(me?.ready ? O.notReady : O.ready, () => net.setReady(!me?.ready), 'wb-pri', null, { 'data-autofocus': '' }));
      }
      panel.append(acts, h('p', { class: 'wb-note', text: net.kind === 'room' ? O.platformNote : '' }));
      body.append(panel);
      return;
    }
    // hub
    const codeIn = h('input', { class: 'wb-input', type: 'text', inputmode: 'text', autocomplete: 'off', maxlength: String(CODE_LEN), placeholder: 'K7M2QX', value: codeVal, 'aria-label': O.code, style: { textTransform: 'uppercase', letterSpacing: '.15em', fontWeight: 800 } });
    codeIn.addEventListener('input', () => { codeVal = cleanCode(codeIn.value); codeIn.value = codeVal; });
    codeIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') net.join(codeVal); });
    body.append(h('div', { class: 'wb-cols' },
      h('div', { class: 'wb-panel' }, h('h3', { text: O.create }), h('p', { class: 'wb-note', style: { marginTop: 0 }, text: 'Du bist Gastgeber und bekommst einen Code für deinen Mitspieler.' }),
        field(O.choose, select(MODES.map((m) => [m, T.modes[m].name]), app.data.last.online.mode, (v) => { app.data.last.online.mode = v; app.store.save(); }, O.choose)),
        button(O.create, () => net.create(), 'wb-pri', 'plus', { 'data-autofocus': '' })),
      h('div', { class: 'wb-panel' }, h('h3', { text: O.join }), field(O.code, codeIn, O.codeHint), button(O.join, () => net.join(codeVal), '', 'online')),
      h('div', { class: 'wb-panel' }, h('h3', { text: O.search }), h('p', { class: 'wb-note', style: { marginTop: 0 }, text: 'Du wirst mit jemandem verbunden, der gerade ebenfalls sucht.' }), button(O.search, () => net.search(), '', 'search'))),
    h('p', { class: 'wb-note', text: net.kind === 'room' ? O.platformNote : O.serverNote }));
    if (net.kind === 'room') body.append(h('p', { class: 'wb-note', text: O.inviteHow }));
  };
  const off = net.on(() => { if (app.screen?.name === 'online') draw(); });
  draw();
  net.init().then(() => draw());
  return {
    el: frame(app, O.title, body),
    destroy: () => off(),
    onBack: () => { if (net.view === 'room' || net.view === 'search') net.leave(); else app.back(); },
  };
}
