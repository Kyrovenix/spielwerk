// Results of a round and the end of the game: the memes with their points, the scoreboard with
// changes of place, the podium, the meme of the game, downloads.
import { h, button, icon, fmtPts, fmtNum, ptsClass, countTo } from './dom.js';
import { t } from '../i18n.js';
import { rank } from '../core/scoring.js';
import { cleanSub, roundNum } from '../core/protocol.js';
import { avatarEl } from './lobby.js';
import { memeCanvas } from './vote.js';
import { downloadDialog, reportDialog } from './dialogs.js';
import { confetti } from './fx.js';

function scoreRows(app, upTo) {
  // totals after round `upTo` (key) and before it
  const n = app.net;
  const rows = n.totals();
  for (const row of rows) {
    row.before = row.total - (row.rounds.find((x) => x.rk === upTo)?.total || 0);
    row.delta = row.total - row.before;
  }
  const before = rank(rows.map((r) => ({ ...r, total: r.before })));
  const placeBefore = new Map(before.map((r) => [r.key, r.rank]));
  const after = rank(rows);
  for (const r of after) r.move = (placeBefore.get(r.key) || r.rank) - r.rank;
  return after;
}

function board(app, rows, { animate = true } = {}) {
  const box = h('div', { class: 'ma-board' });
  rows.forEach((r, i) => {
    const pts = h('span', { class: 'ma-bt', text: fmtNum(animate ? r.before ?? r.total : r.total) });
    const row = h('div', { class: `ma-brow${r.me ? ' me' : ''}`, style: { animationDelay: `${i * 60}ms` } },
      h('span', { class: `ma-rk${r.rank === 1 ? ' r1' : ''}`, text: String(r.rank) }),
      avatarEl(r.pr, 'sm'),
      h('span', { class: 'ma-bn' }, h('b', { text: `${r.name}${r.me ? ` (${t('common.you')})` : ''}` }),
        h('small', null, r.delta ? h('span', { class: `ma-delta ${ptsClass(r.delta)}`, text: fmtPts(r.delta) }) : null,
          r.move > 0 ? h('span', { class: 'ma-move up', text: `▲${r.move}` }) : r.move < 0 ? h('span', { class: 'ma-move down', text: `▼${-r.move}` }) : null)),
      pts);
    if (animate && r.before !== undefined) setTimeout(() => countTo(pts, r.before, r.total, 1100, fmtNum, app.calm), 500 + i * 80);
    box.append(row);
  });
  return box;
}

// a meme card of the results (with download, report)
function memeCard(app, m, sub, place, rk, opts = {}) {
  const n = app.net;
  const card = h('div', { class: `ma-rmeme${place === 1 ? ' top' : ''}`, style: { animationDelay: `${opts.delay || 0}ms` } });
  const pr = n.peers.get(m.seat)?.pr || null;
  const name = n.nameOf(m.seat, rk);
  const pts = h('span', { class: `ma-pts ${ptsClass(m.pts)}`, text: fmtPts(0) });
  card.append(h('span', { class: `ma-place p${place}`, text: String(place) }),
    h('div', { class: 'ma-rhead' }, avatarEl(pr, 'sm'), h('b', { text: name }), pts));
  const holder = h('div', { style: { minHeight: '120px', display: 'grid', placeItems: 'center' } }, h('span', { class: 'ma-spin' }));
  card.append(holder);
  if (sub && !app.hiddenMemes.has(`${rk}:${m.seat}`)) {
    memeCanvas(app, sub, { maxW: opts.maxW || 420, maxH: opts.maxH || 320 }).then((c) => {
      holder.replaceChildren(c);
      c.addEventListener('click', () => bigView(app, sub));
    }).catch(() => holder.replaceChildren(h('span', { class: 'ma-note', text: '—' })));
  } else holder.replaceChildren(h('span', { class: 'ma-note', text: sub ? t('vote.hidden') : t('res.noMeme') }));
  const tot = Math.max(1, m.ups + m.mehs + m.downs + m.missing);
  card.append(h('div', { class: 'ma-vbar', 'aria-label': t('res.votes', m.ups, m.mehs + m.missing, m.downs) },
    h('i', { class: 'u', style: { width: `${(m.ups / tot) * 100}%` } }), h('i', { class: 'm', style: { width: `${((m.mehs + m.missing) / tot) * 100}%` } }), h('i', { class: 'd', style: { width: `${(m.downs / tot) * 100}%` } })));
  card.append(h('div', { class: 'ma-rmeta' }, h('span', { text: t('res.votes', m.ups, m.mehs + m.missing, m.downs) }),
    m.backers.length ? h('span', { text: `🤝 ${t('res.buddies', m.backers.length)}` }) : null,
    m.raw >= 1000 ? h('span', { class: 'ma-badge lime', text: t('res.perfect') }) : null));
  if (sub) card.append(h('div', { class: 'ma-row' },
    button(t('common.download'), () => downloadDialog(app, { sub, name, rk }), 'sm', 'download'),
    h('span', { class: 'ma-spacer' }),
    m.seat !== n.seat ? h('button', { type: 'button', class: 'ma-ibtn', 'aria-label': t('vote.reportMeme'), title: t('vote.reportMeme'), html: icon('flag'), onclick: () => reportDialog(app, { kind: 'meme', seat: m.seat, name, sub, rk }) }) : null));
  setTimeout(() => countTo(pts, 0, m.pts, 900, fmtPts, app.calm), 250 + (opts.delay || 0));
  return card;
}

function bigView(app, sub) {
  const wrap = h('div', { class: 'ma-preview', role: 'dialog' });
  const r = app.root.getBoundingClientRect();
  memeCanvas(app, sub, { maxW: r.width - 40, maxH: r.height - 40, animate: true }).then((c) => {
    wrap.append(c);
    const close = () => { c.stop(); wrap.remove(); };
    wrap.addEventListener('click', close);
    wrap.addEventListener('ma-close', close);
  });
  app.root.append(wrap);
}

// The room deletes a submission when the next round starts. Keep only the
// leading ID and layers in this tab for a reload, never the pixels or scores.
const LEADER = 'memearea.leader';
export function clearLeader() {
  try { sessionStorage.removeItem(LEADER); } catch { /* unavailable */ }
}

function leadingMeme(app) {
  const n = app.net;
  let best;
  for (const [rk, res] of [...n.results].sort(([a], [b]) => roundNum(a) - roundNum(b))) {
    for (const m of res.score.memes) {
      if (!best || m.pts > best.pts) best = { pts: m.pts, seat: m.seat, rk };
    }
  }
  for (const [rk, res] of n.results) if (rk !== best?.rk) delete res.winner;
  if (!best || app.hiddenMemes.has(`${best.rk}:${best.seat}`)) { clearLeader(); return null; }
  const { rk, seat } = best;
  const key = `${n.code}:${n.st.sd}:${rk}:${seat}`;
  // Always decide the winner from the room's actual scores, including ties.
  const res = n.results.get(rk);
  if (rk === n.rk) {
    res.winner = n.subs.get(seat);
    if (res.winner && n.st.n < n.st.N) {
      try { sessionStorage.setItem(LEADER, JSON.stringify({ key, sub: res.winner })); } catch { /* memory only */ }
    } else clearLeader();
  } else if (!res.winner) {
    try {
      const cached = JSON.parse(sessionStorage.getItem(LEADER) || 'null');
      if (cached?.key === key) res.winner = cleanSub(cached.sub);
    } catch { /* no previous submission in this tab */ }
  }
  return { ...best, name: n.nameOf(seat, rk), sub: res.winner };
}

export function resultsView(app) {
  const n = app.net;
  const rk = n.rk || n.shown.rk;
  const res = n.results.get(rk);
  const el = h('div', { class: 'ma-wrap' });
  if (!res) { el.append(h('p', { class: 'ma-note', text: t('common.loading') })); return { el }; }
  const memes = res.score.memes.slice().sort((a, b) => b.pts - a.pts);
  // places with ties
  const placed = rank(memes.map((m) => ({ ...m, total: m.pts, name: String(m.k) })));
  const left = h('section', { class: 'ma-panel' }, h('h2', { text: t('res.title', roundNum(rk)) }));
  const list = h('div', { class: 'ma-rlist' });
  placed.forEach((m, i) => list.append(memeCard(app, m, n.subs.get(m.seat), m.rank, rk, { delay: i * 120 })));
  if (!memes.length) list.append(h('p', { class: 'ma-note', text: t('round.noMemes') }));
  left.append(list);
  leadingMeme(app);
  const rows = scoreRows(app, rk);
  const right = h('section', { class: 'ma-panel' }, h('h2', { text: t('res.board') }), board(app, rows));
  const foot = h('div', { class: 'ma-row', style: { justifyContent: 'flex-end' } });
  const nextInfo = h('span', { class: 'ma-note' });
  const last = n.st.n >= n.st.N;
  if (n.isHost) foot.append(nextInfo, button(last ? t('res.final') : t('res.next'), () => { app.sound.play('click'); n.next(); }, 'pri', 'play'));
  else foot.append(nextInfo);
  right.append(foot);
  el.append(h('div', { class: 'ma-res' }, left, right));
  // own points: gain or loss
  const mine = res.score.players[n.seat];
  app.sound.play('roundEnd');
  if (mine) setTimeout(() => app.sound.play(mine.total > 0 ? 'gain' : mine.total < 0 ? 'loss' : 'voteMeh'), 900);
  // statistics: each round only once, also after a reload of the page
  if (mine && countOnce(`${n.code}:${n.st.sd}:${rk}`)) {
    app.save.stats.rounds++;
    const mm = res.score.memes.find((x) => x.seat === n.seat);
    if (mm) { app.save.stats.memes++; app.save.stats.best = Math.max(app.save.stats.best, mm.pts); if (mm.raw >= 1000) app.save.stats.perfect++; }
    app.persist();
  }
  const timer = setInterval(() => {
    const s = Math.ceil((n.st.d - n.now()) / 1000);
    nextInfo.textContent = n.cfg.lead ? (n.isHost ? '' : t('res.waitHost')) : s > 0 ? t('res.nextIn', s) : '';
  }, 250);
  return { el, destroy() { clearInterval(timer); } };
}

// remembers in the session what was counted already (rounds and games)
function countOnce(key) {
  const K = 'memearea.counted';
  try {
    const list = JSON.parse(sessionStorage.getItem(K) || '[]');
    if (!Array.isArray(list) || list.includes(key)) return false;
    list.push(key);
    sessionStorage.setItem(K, JSON.stringify(list.slice(-60)));
  } catch { /* storage blocked: count anyway */ }
  return true;
}

export function finalView(app) {
  const n = app.net;
  const rows = rank(n.totals());
  const wins = rows.filter((r) => r.rank === 1);
  const el = h('div', { class: 'ma-wrap' });
  const names = wins.map((w) => w.name);
  const title = h('h2', { class: 'ma-winner' }, h('em', { text: names.length > 1 ? `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}` : names[0] || '—' }), ' ', wins.length > 1 ? t('final.winners') : t('final.winner'));
  el.append(h('p', { class: 'ma-note', style: { textAlign: 'center' }, text: t('final.title') }), title);
  // podium by rank: the first player of rank 1, 2 and 3 (a tie shares the step)
  const pod = h('div', { class: 'ma-podium' });
  const byRank = (k) => rows.filter((r) => r.rank === k);
  const step = (k) => {
    const group = byRank(k);
    const r = group[0];
    if (!r) return h('div', { class: `ma-pod p${k} empty` }, h('div', { class: 'ma-pod-b', text: String(k) }));
    return h('div', { class: `ma-pod p${k}` }, avatarEl(r.pr, 'lg', false), h('b', { text: group.map((x) => x.name).join(' & ') }), h('span', { class: `ma-pts ${ptsClass(r.total)}`, text: fmtNum(r.total) }), h('div', { class: 'ma-pod-b', text: String(k) }));
  };
  pod.append(step(2), step(1), step(3));
  el.append(pod);
  const me = rows.find((r) => r.me);
  if (me) el.append(h('p', { class: 'ma-note', style: { textAlign: 'center', fontSize: '16px' }, text: t('final.you', me.rank) }));
  const best = leadingMeme(app);
  if (best?.sub) {
    const holder = h('div');
    memeCanvas(app, best.sub, { maxW: 300, maxH: 260 }).then((c) => holder.replaceChildren(c)).catch(() => {});
    el.append(h('section', { class: 'ma-panel' }, h('h2', { text: t('final.best') }),
      h('div', { class: 'ma-best' }, holder, h('div', { style: { display: 'grid', gap: '8px' } },
        h('b', { style: { fontSize: '18px' }, text: best.name }), h('span', { class: `ma-pts ${ptsClass(best.pts)}`, text: fmtPts(best.pts) }),
        button(t('common.download'), () => downloadDialog(app, { sub: best.sub, name: best.name, rk: best.rk }), 'sm', 'download')))));
  }
  el.append(h('section', { class: 'ma-panel' }, h('h2', { text: t('res.board') }), board(app, rows, { animate: false })));
  const info = h('span', { class: 'ma-note' });
  const foot = h('div', { class: 'ma-row', style: { justifyContent: 'center' } },
    n.isHost ? button(t('final.again'), () => { app.sound.play('go'); n.next(); }, 'pri big', 'play') : null,
    button(t('final.leave'), () => app.askLeave(), 'ghost'));
  el.append(foot, h('p', { class: 'ma-note', style: { textAlign: 'center' } }, n.isHost ? '' : t('final.waitHost'), ' ', info));
  // effects and statistics (once per game)
  let stopConfetti = () => {};
  const winner = me && me.rank === 1;
  setTimeout(() => { app.sound.play(winner ? 'win' : 'gameEnd'); stopConfetti = confetti(app, { n: winner ? 200 : 120 }); }, 900);
  if (me && countOnce(`${n.code}:${n.st.sd}:final`)) {
    app.save.stats.games++;
    if (winner) app.save.stats.wins++;
    app.persist();
  }
  const timer = setInterval(() => {
    const s = Math.ceil((n.st.d - n.now()) / 1000);
    info.textContent = n.meta.pub && s > 0 && s < 600 ? t('final.backIn', s) : '';
  }, 250);
  return { el, destroy() { clearInterval(timer); stopConfetti(); } };
}
