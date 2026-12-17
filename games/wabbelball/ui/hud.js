// The display during a match: score plates with sets and serve, the touches of each side,
// short messages (countdown, points, set and match balls), pause button, connection and fps.
// It only changes the DOM when a value changed.
import { h, ICONS } from './dom.js';
import { T } from '../data/texts.js';
import { COLORS, byId } from '../data/content.js';
import { hasSetPoint, hasMatchPoint } from '../core/rules.js';

export class Hud {
  constructor(parent, { onPause }) {
    this.el = h('div', { class: 'wb-hud' });
    const plate = (side) => {
      const p = h('div', { class: `wb-plate${side ? ' wb-r' : ''}` });
      p.srv = h('i', { class: 'wb-srv', 'aria-hidden': 'true' });
      p.nm = h('span', { class: 'wb-nm' });
      p.sets = h('span', { class: 'wb-sets' });
      p.pts = h('span', { class: 'wb-pts', 'aria-live': 'polite' });
      p.append(p.srv, p.nm, p.sets, p.pts);
      return p;
    };
    this.pl = [plate(0), plate(1)];
    this.mid = h('div', { class: 'wb-mid' });
    this.board = h('div', { class: 'wb-board', role: 'group', 'aria-label': 'Spielstand' }, this.pl[0], this.mid, this.pl[1]);
    this.dots = [h('div', { class: 'wb-touchdots', 'aria-hidden': 'true' }), h('div', { class: 'wb-touchdots', 'aria-hidden': 'true' })];
    this.msg = h('div', { class: 'wb-msg', role: 'status', 'aria-live': 'assertive' }, h('b'), h('span', { hidden: true }));
    this.pauseBtn = h('button', { type: 'button', class: 'wb-hudbtn', 'aria-label': T.hud.pause, on: { click: () => onPause() } });
    this.pauseBtn.innerHTML = ICONS.pause;
    this.net = h('div', { class: 'wb-netinfo', hidden: true }, h('i'), h('span'));
    this.fps = h('div', { class: 'wb-fps', hidden: true });
    this.extra = h('div');
    this.el.append(this.board, ...this.dots, this.msg, this.pauseBtn, this.net, this.fps, this.extra);
    parent.append(this.el);
    this.cache = {};
    this.msgT = 0;
  }

  // a new match: names, colours, rules
  setup(session, { label = '', colorHelp = false } = {}) {
    this.ses = session;
    this.cache = {};
    const m = session.m;
    for (let i = 0; i < 2; i++) {
      const c = session.cos[i], col = byId(COLORS, c.color);
      this.pl[i].nm.textContent = (colorHelp ? (i ? '◆ ' : '● ') : '') + c.name;
      this.pl[i].pts.style.setProperty('--c', col.dark || col.base);
      this.pl[i].sets.textContent = '';
      const n = m.rules.sets;
      if (n > 1) for (let k = 0; k < n; k++) this.pl[i].sets.append(h('i'));
      this.dots[i].textContent = '';
      for (let k = 0; k < m.rules.touches; k++) this.dots[i].append(h('i'));
    }
    this.label = label;
    this.board.hidden = !!m.training; // no score in training
    this.hideMsg();
    this.layoutDots();
    this.update(true);
  }

  layoutDots() {
    requestAnimationFrame(() => {
      for (let i = 0; i < 2; i++) {
        const r = this.pl[i].getBoundingClientRect(), pr = this.el.getBoundingClientRect();
        if (!r.width) continue;
        this.dots[i].style.left = `${r.left - pr.left + r.width / 2 - this.dots[i].offsetWidth / 2}px`;
      }
    });
  }

  update(force = false) {
    const ses = this.ses;
    if (!ses) return;
    const s = ses.m.s, c = this.cache;
    for (let i = 0; i < 2; i++) {
      const p = this.pl[i];
      if (force || c[`p${i}`] !== s.score[i]) {
        if (!force && c[`p${i}`] != null && s.score[i] > c[`p${i}`]) { p.pts.classList.remove('wb-pop'); void p.pts.offsetWidth; p.pts.classList.add('wb-pop'); }
        c[`p${i}`] = s.score[i];
        p.pts.textContent = String(s.score[i]);
      }
      if (force || c[`s${i}`] !== s.sets[i]) {
        c[`s${i}`] = s.sets[i];
        [...p.sets.children].forEach((d, k) => d.classList.toggle('wb-on', k < s.sets[i]));
      }
      const srv = s.server === i && s.phase !== 'end';
      if (force || c[`v${i}`] !== srv) { c[`v${i}`] = srv; p.srv.classList.toggle('wb-on', srv); }
      const t = s.phase === 'rally' ? s.touches[i] : 0;
      if (force || c[`t${i}`] !== t) {
        c[`t${i}`] = t;
        const max = ses.m.rules.touches;
        [...this.dots[i].children].forEach((d, k) => { d.classList.toggle('wb-on', k < t); d.classList.toggle('wb-over', t > max); });
      }
    }
    const setNo = s.setNo + 1;
    const midKey = `${setNo}|${this.label}|${ses.m.training}`;
    if (force || c.mid !== midKey) {
      c.mid = midKey;
      this.mid.textContent = '';
      if (ses.m.training) this.mid.append(h('b', { text: T.hud.training }));
      else this.mid.append(ses.m.rules.sets > 1 ? h('b', { text: T.hud.set(setNo) }) : h('b', { text: `${ses.m.rules.points}` }), h('span', { text: this.label }));
    }
    if (this.msgT && performance.now() > this.msgT) this.hideMsg();
  }

  showMsg(big, small = '', ms = 1400) {
    const [b, sp] = this.msg.children;
    b.textContent = big;
    sp.textContent = small; sp.hidden = !small;
    this.msg.hidden = false;
    this.msg.classList.remove('wb-show'); void this.msg.offsetWidth; this.msg.classList.add('wb-show');
    this.msgT = ms ? performance.now() + ms : 0;
  }
  hideMsg() { this.msg.hidden = true; this.msgT = 0; }

  // messages from the match events
  event(e, ses) {
    const m = ses.m, s = m.s, name = (i) => ses.cos[i].name;
    switch (e.t) {
      case 'count': this.showMsg(String(e.n), s.setNo > 0 && e.n === 3 ? T.hud.set(s.setNo + 1) : '', 900); break;
      case 'serveReady': {
        if (m.training) break;
        const srv = e.side;
        const mp = [0, 1].filter((i) => hasMatchPoint(m.rules, s, i));
        const sp = [0, 1].filter((i) => hasSetPoint(m.rules, s, i));
        if (e.first) this.showMsg(T.hud.go, T.hud.serve(name(srv)), 1200);
        else if (mp.length) this.showMsg(T.hud.matchPoint, name(mp[0]), 1500);
        else if (sp.length) this.showMsg(T.hud.setPoint, name(sp[0]), 1500);
        break;
      }
      case 'point':
        if (m.training || e.matchWon) break;
        if (e.setWon) break;
        if (e.sideout) this.showMsg(T.hud.sideout, name(e.winner), 1100);
        else this.showMsg(T.hud.point, `${name(e.winner)}${e.reason === 'touches' ? ` · ${T.hud.fault4(m.rules.touches + 1)}` : ''}`, 1100);
        break;
      case 'setEnd': this.showMsg(T.hud.setFor(name(e.winner)), `${e.score[0]} : ${e.score[1]}`, 2600); break;
      case 'matchEnd': this.showMsg(T.hud.winner(name(e.winner)), '', 0); break;
      default: break;
    }
  }

  setNet(info) {
    if (!info) { this.net.hidden = true; return; }
    this.net.hidden = false;
    this.net.className = `wb-netinfo${info.q === 'bad' ? ' wb-bad' : info.q === 'ok' ? ' wb-ok' : ''}`;
    this.net.lastChild.textContent = info.text;
  }

  setFps(text) { this.fps.hidden = !text; if (text) this.fps.textContent = text; }

  // detailed connection numbers (online, when "show frame rate" is on): round trip, input delay of
  // both sides, how many steps the other side is predicted (median, 90 %), spread, waits, corrections
  setDiag(d) {
    if (!this.diag) { this.diag = h('div', { class: 'wb-diag', hidden: true }); this.el.append(this.diag); }
    if (!d) { this.diag.hidden = true; return; }
    this.diag.hidden = false;
    this.diag.textContent = `${d.role === 'host' ? 'Gastgeber' : 'Gast'} · RTT ${d.rtt} ms · Verzögerung ${d.delay}/${d.delayThem ?? '?'} · Vorhersage ${d.predict} (90 %: ${d.predict90}) Schritte · Schwankung ${d.jitter} · Warten ${d.waits} · Korrekturen ${d.corrections} (max ${d.corrMax} px) · ${d.recvd}↓ ${d.sent}↑${d.mismatches ? ` · Abweichungen ${d.mismatches}` : ''}`;
  }
  show(on) { this.el.hidden = !on; if (on) this.layoutDots(); }
  destroy() { this.el.remove(); }
}
