// Flaggenquiz: learn, practise and test the flags of all 195 states. mount() builds the game into
// a container of the site, unmount() removes it with everything it started. The screens are
// plain HTML; the quiz screen is built once per round and only updated between questions, and
// every flag is loaded and decoded before it is shown.
import { css as CSS, ICON } from './ui.js';
import { COUNTRIES, REGIONS } from './data.js';
import * as store from './save.js';
import { Round, DIFF, BY, pool, roundSize, countFits, shuffle } from './quiz.js';
import { Sound } from './audio.js';
import { lb, profile } from '../../shared/net.js';
import { useTheme } from '../../shared/ui/theme.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TOTAL = COUNTRIES.length;
const REG = Object.fromEntries(REGIONS.map((r) => [r.id, r]));
const contName = (c) => (c.sub ? `${REG[c.reg].name} · ${c.sub}` : REG[c.reg].name);
const collator = new Intl.Collator('de');
const SORTED = COUNTRIES.slice().sort((a, b) => collator.compare(a.n, b.n));
const LV_COL = ['var(--l0)', 'var(--l1)', 'var(--l2)', 'var(--l3)'];
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[ʻ'’]/g, '');
function fmtTime(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const fmtDate = (iso) => { try { return new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)); } catch { return ''; } };
const countText = (count, reg, diff) => (count === 'endless' ? 'Endlos' : count === 'all' ? `Alle ${pool(reg, diff).length}` : `${count} Fragen`);
const setText = (r) => `${r.mode === 'review' ? 'Fehler wiederholen' : countText(r.count, r.reg, r.diff)} · ${REG[r.reg]?.name || 'Ganze Welt'} · ${DIFF[r.diff]?.name || ''}`;

// ---------- flags ----------
export const flagUrl = (c) => new URL(`./flags/${c}.svg`, import.meta.url).href;
// every flag is loaded once and decoded before it is shown, so a new question never waits
const cache = new Map();
export function preload(code) {
  let e = cache.get(code);
  if (!e) {
    const img = new Image();
    img.decoding = 'async';
    img.src = flagUrl(code);
    const ready = img.decode ? img.decode() : new Promise((ok, no) => { img.onload = ok; img.onerror = no; });
    e = { img, ready: ready.then(() => true, () => false) };
    cache.set(code, e);
  }
  return e.ready;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// flags of the decoration behind the title
const MOSAIC = ['ch', 'jp', 'br', 'ca', 'za', 'kr', 'gb', 'se', 'in', 'mx', 'no', 'ar', 'gr', 'tr', 'kz', 'ke', 'np', 'au', 'bt', 'pt', 'ie', 'vn', 'sc', 'dk',
  'us', 'it', 'pe', 'ma', 'ua', 'cn', 'is', 'jm', 'fr', 'ng', 'th', 'cl', 'de', 'es', 'fi', 'eg', 'kg', 'lk', 'mn', 'pw', 'qa', 'sa', 'tz', 'bs'];

export function mount(root, ctx = {}) {
  const ac = new AbortController(), signal = ac.signal;
  const on = (t, ev, f, o = {}) => t.addEventListener(ev, f, { ...o, signal });
  let alive = true;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  root.classList.add('fq');
  // Spielwerk's shared game look (shared/ui/theme.js) with this game's own accent colour
  const theme = useTheme(root, { accent: '#ffd23a', accentInk: '#201800' });
  root.innerHTML = '<div class="fq-view" id="fq-view"></div><div class="fq-modal" id="fq-modal" hidden></div><div class="fq-toast" id="fq-toast" role="status" aria-live="polite"></div><div class="fq-sr" id="fq-live" aria-live="assertive"></div>';
  const $ = (id) => root.querySelector('#' + id);
  const view = $('fq-view'), modal = $('fq-modal');
  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const isActive = () => alive && (!ctx.isActive || ctx.isActive());

  // ---------- saved state ----------
  const loaded = store.load();
  const data = loaded.data, set = data.settings;
  let saveT = 0;
  const persist = (now) => { clearTimeout(saveT); if (now) store.save(data); else saveT = setTimeout(() => store.save(data), 300); };
  const submitLb = () => { try { lb.submitFq?.({ mastered: store.masteredCount(data), streak: data.stats.best, answers: data.stats.answers }, profile.name); } catch { /* offline */ } };

  const audio = new Sound();
  audio.on = set.sound;
  on(root, 'pointerdown', () => { audio.resume(); ctx.activate?.(); }, { capture: true });

  // ---------- messages ----------
  let toastT = 0;
  function toast(text, icon = ICON.check) {
    const t = $('fq-toast');
    t.innerHTML = `${icon}<span>${esc(text)}</span>`;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 2800);
  }
  const say = (text) => { $('fq-live').textContent = text; };
  if (loaded.note) setTimeout(() => alive && toast(loaded.note, ICON.redo), 300);

  // ---------- layout: classes from the size of the frame ----------
  function layout() {
    const w = root.clientWidth, h = root.clientHeight;
    if (!w || !h) return;
    root.classList.toggle('fq-narrow', w < 560);
    root.classList.toggle('fq-mid', w >= 560 && w < 860);
    root.classList.toggle('fq-wide', w >= 860);
    root.classList.toggle('fq-short', h < 600);
    root.classList.toggle('fq-xshort', h < 440);
    root.classList.toggle('fq-tiny', w < 380);
    root.classList.toggle('fq-side', w >= 700 && w / h >= 1.45 && h < 640);
  }
  const ro = new ResizeObserver(() => { if (alive) layout(); });
  ro.observe(root);
  layout();

  // ---------- screens ----------
  let screen = '';
  function show(name, html) {
    screen = name;
    io?.disconnect();
    view.innerHTML = html;
  }
  const focusIn = (sel) => { const el = view.querySelector(sel); if (el && !coarse) el.focus({ preventScroll: true }); };

  // ---------- small parts ----------
  const bar4 = (n) => {
    const t = n.reduce((a, b) => a + b, 0) || 1;
    return `<div class="fq-bar4" role="img" aria-label="${n[3]} beherrscht, ${n[2]} fast gelernt, ${n[1]} in Bearbeitung, ${n[0]} noch nicht gelernt">${[3, 2, 1].map((k) => `<i class="b${k}" style="width:${((n[k] / t) * 100).toFixed(2)}%"></i>`).join('')}</div>`;
  };
  const legend = (n) => `<div class="fq-legend">${[3, 2, 1, 0].map((k) => `<span><i class="fq-dot" style="--c:${LV_COL[k]}"></i>${store.LEVELS[k].name} <b>${n[k]}</b></span>`).join('')}</div>`;
  const lvBadge = (l) => `<span class="fq-lv" style="--c:${LV_COL[l]}"><span class="fq-steps">${[1, 2, 3].map((k) => `<i class="${l >= k ? 'on' : ''}"></i>`).join('')}</span>${store.LEVELS[l].name}</span>`;
  const head = (title, extra = '') => `<div class="fq-head"><button class="fq-ib" type="button" data-a="menu" aria-label="Zurück zum Hauptmenü">${ICON.back}</button><h2 class="fq-disp">${title}</h2>${extra}</div>`;
  const soundBtn = (cls = 'fq-link') => `<button class="${cls}" type="button" data-a="sound" aria-pressed="${set.sound}" aria-label="Ton ${set.sound ? 'ausschalten' : 'einschalten'}" title="Ton ein oder aus (M)">${set.sound ? ICON.sound : ICON.mute}${cls === 'fq-ib' ? '' : `<span>Ton ${set.sound ? 'an' : 'aus'}</span>`}</button>`;
  function toggleSound() {
    set.sound = !set.sound;
    audio.on = set.sound;
    if (set.sound) { audio.resume(); audio.tick(); }
    persist();
    root.querySelectorAll('[data-a="sound"]').forEach((b) => { b.outerHTML = soundBtn(b.className); });
    toast(set.sound ? 'Ton an' : 'Ton aus', set.sound ? ICON.sound : ICON.mute);
  }

  // ---------- main menu ----------
  function menu() {
    const n = store.levelCounts(data), errs = store.mistakes(data).length;
    show('menu', `<div class="fq-screen fq-menu">
      <div class="fq-mosaic" aria-hidden="true"><div>${MOSAIC.map((c) => `<img src="${flagUrl(c)}" alt="" loading="lazy" decoding="async">`).join('')}</div></div>
      <div class="fq-in">
      <div class="fq-mgrid">
        <header class="fq-mhead">
          <span class="fq-eyebrow">195 Staaten · UNO-Zählweise</span>
          <h1 class="fq-disp fq-logo">Flaggen<b>quiz</b></h1>
          <p class="fq-lead">Alle Flaggen der Welt lernen, üben und prüfen, bis jede einzelne sitzt.</p>
        </header>
        <nav class="fq-tiles" aria-label="Spielmodi">
          <button class="fq-tile fq-hot" type="button" data-a="setup">${ICON.target}<strong>Flaggenquiz</strong><span>Vier Antworten, eine ist richtig</span></button>
          <button class="fq-tile" type="button" data-a="learn">${ICON.grid}<strong>Flaggen lernen</strong><span>Übersicht, Suche und Lernkarten</span></button>
          <button class="fq-tile" type="button" data-a="review"${errs ? '' : ' disabled'}>${ICON.redo}<strong>Fehler wiederholen</strong><span>${errs ? `${plural(errs, 'falsch beantwortete Flagge', 'falsch beantwortete Flaggen')} üben` : 'Keine offenen Fehler'}</span>${errs ? `<i class="fq-badge">${errs}</i>` : ''}</button>
          <button class="fq-tile" type="button" data-a="stats">${ICON.chart}<strong>Statistiken</strong><span>Lernfortschritt pro Kontinent</span></button>
        </nav>
        <section class="fq-panel fq-mastery" aria-label="Lernfortschritt">
          <div class="fq-mnum"><b>${n[3]}</b><span>von ${TOTAL} Flaggen beherrscht</span></div>
          ${bar4(n)}
          ${legend(n)}
        </section>
      </div>
      <footer class="fq-mfoot">${soundBtn()}<span>Dein Fortschritt wird in diesem Browser gespeichert.</span><button class="fq-link fq-sp" type="button" data-a="lib">${ICON.home}<span>Zur Spielebibliothek</span></button></footer>
    </div></div>`);
    focusIn('[data-a="setup"]');
  }

  // ---------- quiz settings ----------
  function fixCount() { if (!countFits(set.reg, set.diff, set.count)) set.count = 'all'; }
  function recordText(reg, count, diff) {
    const r = data.records[store.recordKey(reg, count, diff)];
    if (!r) return 'Noch kein Rekord mit diesen Einstellungen';
    return count === 'endless' ? `Dein Rekord: Serie von ${r.streak} (${r.right} richtig)` : `Dein Rekord: ${pct(r.right, r.total)} % in ${fmtTime(r.ms)}`;
  }
  function setup() {
    fixCount();
    const n = pool(set.reg, set.diff).length;
    const size = roundSize(set.reg, set.diff, set.count);
    const summary = `${set.count === 'endless' ? 'Endlos' : plural(size, 'Frage', 'Fragen')} · ${REG[set.reg].name} · ${DIFF[set.diff].name}`;
    show('setup', `<div class="fq-screen fq-setup"><div class="fq-in">
      ${head('Neue Runde')}
      <section class="fq-field"><h3>Region</h3><div class="fq-chips" role="group" aria-label="Region">${REGIONS.map((r) => `<button class="fq-chip" type="button" data-reg="${r.id}" aria-pressed="${set.reg === r.id}">${esc(r.name)}<small>${pool(r.id, set.diff).length}</small></button>`).join('')}</div></section>
      <section class="fq-field"><h3>Anzahl Fragen</h3><div class="fq-chips" role="group" aria-label="Anzahl Fragen">${store.COUNTS.map((c) => `<button class="fq-chip" type="button" data-count="${c}" aria-pressed="${set.count === c}"${countFits(set.reg, set.diff, c) ? '' : ' disabled title="So viele Flaggen hat diese Auswahl nicht"'}>${c === 'all' ? `Alle Länder<small>${n}</small>` : c === 'endless' ? 'Endlosmodus' : c}</button>`).join('')}</div></section>
      <section class="fq-field"><h3>Schwierigkeit</h3><div class="fq-diffs" role="group" aria-label="Schwierigkeit">${store.DIFFS.map((d) => `<button class="fq-diff" type="button" data-diff="${d}" aria-pressed="${set.diff === d}"><strong>${DIFF[d].name}</strong><span>${DIFF[d].desc}</span></button>`).join('')}</div></section>
      <div class="fq-go">
        <div><strong>${esc(summary)}</strong><small>${esc(recordText(set.reg, set.count, set.diff))}${set.diff === 'easy' && set.reg !== 'world' ? ` · ${n} bekannte Länder` : ''}</small></div>
        <button class="fq-btn fq-main" type="button" data-a="start">${ICON.play}Runde starten</button>
      </div>
    </div></div>`);
  }

  // ---------- a round ----------
  let R = null, Q = null, run = null;
  let qs = 'idle'; // question, answered, loading, over
  let qToken = 0, paused = false;
  const clock = { start: 0, acc: 0 };
  const clockRun = () => { if (!clock.start) clock.start = performance.now(); };
  const clockStop = () => { if (clock.start) { clock.acc += performance.now() - clock.start; clock.start = 0; } };
  const elapsed = () => clock.acc + (clock.start ? performance.now() - clock.start : 0);

  function startRound(opts) {
    R = new Round(opts);
    run = {
      id: store.startRound(data), mode: opts.mode || 'quiz', reg: opts.reg, count: opts.codes ? 'all' : opts.count, diff: opts.diff,
      right: 0, wrong: 0, streak: 0, best: 0, wrongList: [], newly: 0, lost: 0, up: 0,
    };
    clock.start = 0; clock.acc = 0; paused = false;
    persist(true);
    for (let i = 0; i < 3; i++) { const q = R.peek(i); if (q) preload(q.code); }
    quizShell();
    ctx.onStart?.();
    nextQuestion(true);
  }

  function quizShell() {
    show('quiz', `<div class="fq-screen fq-quiz">
      <div class="fq-hud">
        <button class="fq-ib" type="button" data-a="pause" aria-label="Pause">${ICON.pause}</button>
        <div class="fq-qn"><span id="fq-qlab"></span><b id="fq-qnum"></b></div>
        <div class="fq-hs">
          <span class="fq-st ok" title="Richtige Antworten">${ICON.check}<b id="fq-right">0</b></span>
          <span class="fq-st no" title="Falsche Antworten">${ICON.cross}<b id="fq-wrong">0</b></span>
          <span class="fq-st pc" title="Erfolgsquote"><small>Quote</small><b id="fq-rate">–</b></span>
          <span class="fq-st sk" id="fq-sk" title="Serie richtiger Antworten">${ICON.bolt}<small>Serie</small><b id="fq-streak">0</b></span>
        </div>
        ${soundBtn('fq-ib')}
      </div>
      <div class="fq-progress fq-bar" role="progressbar" aria-label="Fortschritt der Runde" id="fq-pbar"><i id="fq-prog"></i></div>
      <div class="fq-stage" id="fq-stage" tabindex="-1">
        <div class="fq-fbox"><img class="fq-flagimg" id="fq-flag" alt="" draggable="false"></div>
        <div class="fq-ans-grid" id="fq-ans" role="group" aria-label="Antworten">${[0, 1, 2, 3].map((i) => `<button class="fq-ans" type="button" data-i="${i}"><kbd>${i + 1}</kbd><span></span><i class="fq-mark"></i></button>`).join('')}</div>
        <div class="fq-foot" id="fq-foot"></div>
      </div>
    </div>`);
  }

  function hud() {
    if (screen !== 'quiz' || !R) return;
    const p = R.progress(), done = run.right + run.wrong;
    $('fq-qlab').textContent = run.mode === 'review' ? 'Fehler wiederholen' : R.endless ? `Endlos · Durchgang ${p.pass || 1}` : 'Frage';
    $('fq-qnum').textContent = R.endless ? String(p.n) : `${p.n} / ${p.total}`;
    $('fq-right').textContent = run.right;
    $('fq-wrong').textContent = run.wrong;
    $('fq-rate').textContent = done ? `${pct(run.right, done)} %` : '–';
    $('fq-streak').textContent = run.streak;
    $('fq-sk').classList.toggle('hot', run.streak >= 5);
    const share = R.endless ? p.share : done / p.total;
    $('fq-prog').style.width = `${(share * 100).toFixed(2)}%`;
    $('fq-pbar').setAttribute('aria-valuenow', String(Math.round(share * 100)));
  }

  async function nextQuestion(first) {
    if (qs === 'loading' || !R) return;
    const q = R.peek(0);
    if (!q) { endRound(true); return; }
    qs = 'loading';
    const token = ++qToken;
    // wait until the flag is decoded (it almost always already is), at most 2.5 s
    const btn = view.querySelector('.fq-next');
    const slow = setTimeout(() => { if (btn) btn.disabled = true; }, 120);
    await Promise.race([preload(q.code), wait(2500)]);
    clearTimeout(slow);
    if (!alive || token !== qToken || screen !== 'quiz' || !R) return;
    Q = R.next();
    for (let i = 0; i < 3; i++) { const n = R.peek(i); if (n) preload(n.code); }
    const img = $('fq-flag');
    img.src = flagUrl(Q.code);
    img.alt = 'Flagge: Welches Land ist das?';
    view.querySelectorAll('.fq-ans').forEach((b, i) => {
      const c = BY.get(Q.options[i]);
      b.className = 'fq-ans';
      b.disabled = false;
      b.querySelector('span').textContent = c.n;
      b.querySelector('.fq-mark').innerHTML = '';
      b.setAttribute('aria-label', `${i + 1}: ${c.n}`);
    });
    $('fq-foot').innerHTML = `<p class="fq-hint">${coarse ? 'Tippe auf die richtige Antwort.' : 'Klicke die richtige Antwort oder drücke <kbd>1</kbd> bis <kbd>4</kbd>.'}</p>`;
    const stage = $('fq-stage');
    stage.classList.remove('fq-enter');
    void stage.offsetWidth;
    stage.classList.add('fq-enter');
    if (!first && !coarse) stage.focus({ preventScroll: true });
    qs = 'question';
    hud();
    if (!paused && !modalOpen && !document.hidden) clockRun();
  }

  function choose(i) {
    if (qs !== 'question' || !Q || paused) return;
    qs = 'answered';
    const right = i === Q.answer;
    const lv = store.answer(data, Q.code, right, run.id);
    persist(true);
    if (lv.after === 3 && lv.before < 3) run.newly++;
    if (lv.before === 3 && lv.after < 3) run.lost++;
    if (lv.after > lv.before) run.up++;
    if (right) { run.right++; run.streak++; run.best = Math.max(run.best, run.streak); audio.right(); }
    else { run.wrong++; run.streak = 0; run.wrongList.push({ code: Q.code, picked: Q.options[i] }); audio.wrong(); }
    view.querySelectorAll('.fq-ans').forEach((b, k) => {
      b.disabled = true;
      if (k === Q.answer) { b.classList.add('is-right'); b.querySelector('.fq-mark').innerHTML = ICON.check; }
      else if (k === i) { b.classList.add('is-wrong'); b.querySelector('.fq-mark').innerHTML = ICON.cross; }
      else b.classList.add('is-dim');
    });
    const c = BY.get(Q.code);
    const last = !R.endless && R.asked >= R.total;
    $('fq-foot').innerHTML = `<div class="fq-fb ${right ? 'ok' : 'no'}">
      <div class="fq-fbt"><strong>${right ? `<em>Richtig!</em> Das ist <b>${esc(c.n)}</b>.` : `<em>Falsch.</em> Richtig ist <b>${esc(c.n)}</b>.`}</strong><small>Hauptstadt ${esc(c.cap)} · ${esc(contName(c))}</small></div>
      <button class="fq-btn fq-main fq-next" type="button" data-a="next">${last ? 'Auswertung' : 'Weiter'}${ICON.arrow}</button>
    </div>`;
    say(right ? `Richtig, das ist ${c.n}.` : `Falsch. Richtig ist ${c.n}.`);
    hud();
    $('fq-foot').querySelector('.fq-next').focus({ preventScroll: true });
  }

  function next() {
    if (qs !== 'answered' || !R) return;
    if (!R.endless && R.asked >= R.total) { endRound(true); return; }
    nextQuestion(false);
  }

  function pause() {
    if (screen !== 'quiz' || !R || qs === 'over' || modalOpen) return;
    paused = true;
    clockStop();
    const done = run.right + run.wrong;
    openModal(`<div class="fq-dlg" role="dialog" aria-modal="true" aria-labelledby="fq-dt">
      <h3 class="fq-disp" id="fq-dt">Pause</h3>
      <p>${R.endless ? `${plural(done, 'Frage', 'Fragen')} beantwortet.` : `${done} von ${R.total} Fragen beantwortet.`} Dein Lernfortschritt ist bereits gespeichert.</p>
      <div class="fq-btns">
        <button class="fq-btn fq-main" type="button" data-a="resume">${ICON.play}Weiterspielen</button>
        <button class="fq-btn" type="button" data-a="quit">${done ? 'Runde beenden und auswerten' : 'Runde abbrechen'}</button>
        ${soundBtn('fq-btn fq-ghost')}
      </div></div>`, 'pause');
  }
  function resume() {
    paused = false;
    if (screen === 'quiz' && qs !== 'over' && !document.hidden) clockRun();
  }

  function endRound(complete) {
    if (!R || !run || qs === 'over') return;
    qs = 'over';
    qToken++;
    clockStop();
    paused = false;
    const answered = run.right + run.wrong;
    if (!answered) { R = null; run = null; menu(); return; }
    run.ms = elapsed();
    run.done = complete || R.endless;
    const res = store.finishRound(data, { mode: run.mode, reg: run.reg, count: run.count, diff: run.diff, right: run.right, total: answered, ms: run.ms, streak: run.best, done: run.done });
    persist(true);
    submitLb();
    audio.done(pct(run.right, answered) >= 80);
    results(res);
  }

  // ---------- results ----------
  let last = null; // the round on the results screen
  function results(res) {
    last = { ...run, round: { reg: R.reg, count: R.count, diff: R.diff, mode: R.mode, endless: R.endless, total: R.total } };
    const answered = run.right + run.wrong, p = pct(run.right, answered);
    const rec = run.mode === 'quiz' ? data.records[store.recordKey(run.reg, run.count, run.diff)] : null;
    const title = p === 100 ? 'Perfekt' : p >= 90 ? 'Ausgezeichnet' : p >= 75 ? 'Stark gemacht' : p >= 50 ? 'Gut unterwegs' : 'Dranbleiben';
    let line;
    if (run.mode === 'review') line = `${run.right} von ${plural(answered, 'Fehler', 'Fehlern')} sitzen jetzt.`;
    else if (R.endless) line = `${plural(answered, 'Flagge', 'Flaggen')} beantwortet, ${run.right} davon richtig.`;
    else if (!run.done) line = `Vorzeitig beendet: ${run.right} von ${answered} beantworteten Flaggen richtig.`;
    else line = `${run.right} von ${plural(answered, 'Flagge', 'Flaggen')} richtig erkannt.`;
    let recKpi;
    if (run.mode === 'review') recKpi = '<b>–</b><small>Fehlerrunden zählen nicht</small>';
    else if (!rec) recKpi = `<b>–</b><small>${run.done ? '' : 'Abgebrochene Runden zählen nicht'}</small>`;
    else if (run.count === 'endless') recKpi = `<b>${rec.streak}</b><small>längste Serie, ${rec.right} richtig</small>`;
    else recKpi = `<b>${pct(rec.right, rec.total)} %</b><small>in ${fmtTime(rec.ms)}</small>`;
    const prevTxt = res.prev ? (run.count === 'endless' ? `vorher Serie ${res.prev.streak}` : `vorher ${pct(res.prev.right, res.prev.total)} %`) : 'erster Eintrag';
    const m = store.masteredCount(data);
    const masteryLine = [run.newly ? `<b>+${run.newly}</b> neu beherrscht` : '', run.up > run.newly ? `${plural(run.up - run.newly, 'Flagge', 'Flaggen')} eine Stufe weiter` : '', run.lost ? `${run.lost} wieder in Bearbeitung` : '', `jetzt <b>${m}</b> von ${TOTAL} Flaggen beherrscht`].filter(Boolean).join(' · ');
    const wrong = run.wrongList;
    const ringCol = p >= 80 ? 'var(--good)' : p >= 50 ? 'var(--acc)' : 'var(--bad)';
    show('result', `<div class="fq-screen fq-res"><div class="fq-in">
      <div class="fq-rtop">
        <div class="fq-ring" style="--p:${p};--rc:${ringCol}" role="img" aria-label="${p} Prozent richtig"><b>${p} %</b><span>richtig</span></div>
        <div class="fq-rtext">
          <span class="fq-eyebrow">${esc(setText(run))}</span>
          <h2 class="fq-disp">${title}</h2>
          <p>${line}</p>
          ${res.record ? `<span class="fq-tag">${ICON.trophy}Neuer persönlicher Rekord · ${esc(prevTxt)}</span>` : ''}
        </div>
      </div>
      <div class="fq-kpis">
        <div class="fq-kpi ok"><span>Richtig</span><b>${run.right}</b></div>
        <div class="fq-kpi no"><span>Falsch</span><b>${run.wrong}</b></div>
        <div class="fq-kpi"><span>Längste Serie</span><b>${run.best}</b></div>
        <div class="fq-kpi"><span>Zeit</span><b>${fmtTime(run.ms)}</b><small>${(run.ms / 1000 / answered).toFixed(1).replace('.', ',')} s pro Flagge</small></div>
        <div class="fq-kpi"><span>Persönlicher Rekord</span>${recKpi}</div>
      </div>
      <p class="fq-note">${masteryLine}</p>
      <section class="fq-panel">
        <h3>${wrong.length ? `Falsch beantwortet (${wrong.length})` : 'Keine Fehler'}</h3>
        ${wrong.length ? `<ul class="fq-wlist">${wrong.map((w) => { const c = BY.get(w.code); return `<li><span class="fq-wf"><img class="fq-flagimg" src="${flagUrl(w.code)}" alt="Flagge von ${esc(c.n)}" loading="lazy"></span><span><strong>${esc(c.n)}</strong><small>Deine Antwort: <s>${esc(BY.get(w.picked).n)}</s></small></span></li>`; }).join('')}</ul>` : '<p class="fq-allright">Alle Flaggen dieser Runde richtig erkannt.</p>'}
      </section>
      <div class="fq-acts">
        ${wrong.length ? `<button class="fq-btn fq-main" type="button" data-a="retry">${ICON.redo}Fehler wiederholen</button>` : ''}
        <button class="fq-btn${wrong.length ? '' : ' fq-main'}" type="button" data-a="again">${ICON.play}Neue Runde</button>
        <button class="fq-btn" type="button" data-a="menu">${ICON.home}Hauptmenü</button>
      </div>
    </div></div>`);
    R = null; run = null; Q = null;
    focusIn('.fq-acts .fq-main');
  }

  function reviewAll() {
    const codes = store.mistakes(data);
    if (!codes.length) { toast('Keine offenen Fehler', ICON.check); return; }
    startRound({ mode: 'review', codes, reg: 'world', diff: set.diff, count: 'all' });
  }

  // ---------- learning ----------
  const lf = { q: '', lvl: 'all' };
  const hayCache = new Map();
  const hay = (c) => { let h = hayCache.get(c.c); if (!h) { h = norm([c.n, c.cap, ...(c.alt || []), ...(c.calt || [])].join(' | ')); hayCache.set(c.c, h); } return h; };
  function learnList() {
    const q = norm(lf.q.trim());
    return SORTED.filter((c) => (set.learnReg === 'world' || c.reg === set.learnReg)
      && (lf.lvl === 'all' || (lf.lvl === 'open' ? store.levelOf(data, c.c) < 3 : store.levelOf(data, c.c) === +lf.lvl))
      && (!q || hay(c).includes(q)));
  }
  function learn() {
    const regCount = (id) => (id === 'world' ? TOTAL : COUNTRIES.filter((c) => c.reg === id).length);
    show('learn', `<div class="fq-screen fq-learn"><div class="fq-in">
      ${head('Flaggen lernen', `<div class="fq-seg" role="group" aria-label="Ansicht"><button type="button" data-view="grid" aria-pressed="${set.view === 'grid'}">${ICON.grid}<span>Übersicht</span></button><button type="button" data-view="cards" aria-pressed="${set.view === 'cards'}">${ICON.cards}<span>Lernkarten</span></button></div>`)}
      <div class="fq-tools">
        <label class="fq-search">${ICON.search}<input id="fq-q" type="search" placeholder="Land oder Hauptstadt" value="${esc(lf.q)}" autocomplete="off" spellcheck="false" aria-label="Land oder Hauptstadt suchen"></label>
        <select class="fq-sel" id="fq-lvl" aria-label="Lernstand">
          <option value="all">Alle Lernstände</option><option value="open">Noch nicht beherrscht</option>
          ${[0, 1, 2, 3].map((k) => `<option value="${k}">${store.LEVELS[k].name}</option>`).join('')}
        </select>
      </div>
      <div class="fq-chips fq-scroll" role="group" aria-label="Region">${REGIONS.map((r) => `<button class="fq-chip" type="button" data-lreg="${r.id}" aria-pressed="${set.learnReg === r.id}">${esc(r.name)}<small>${regCount(r.id)}</small></button>`).join('')}</div>
      <div id="fq-lbody"></div>
    </div></div>`);
    $('fq-lvl').value = lf.lvl;
    let t = 0;
    on($('fq-q'), 'input', (e) => { lf.q = e.target.value; clearTimeout(t); t = setTimeout(() => { if (alive && screen === 'learn') learnBody(); }, 90); });
    on($('fq-lvl'), 'change', (e) => { lf.lvl = e.target.value; learnBody(); });
    learnBody();
    focusIn('[data-view][aria-pressed="true"]');
  }
  function learnBody() {
    const body = $('fq-lbody');
    if (!body) return;
    const list = learnList();
    if (set.view === 'cards') {
      body.innerHTML = cardsHtml(list);
      // on a low screen the card and its buttons stay in view (only this screen scrolls, not the page)
      const sc = view.querySelector('.fq-screen'), acts = body.querySelector('.fq-fcacts, .fq-fcdone');
      if (sc && acts) { const r = acts.getBoundingClientRect(), sr = sc.getBoundingClientRect(); if (r.bottom > sr.bottom - 8) sc.scrollTop += r.bottom - sr.bottom + 14; }
      return;
    }
    body.innerHTML = list.length
      ? `<p class="fq-count">${plural(list.length, 'Flagge', 'Flaggen')}${lf.q ? ` für «${esc(lf.q.trim())}»` : ''}</p><div class="fq-grid">${list.map(card).join('')}</div>`
      : `<p class="fq-empty">Keine Flagge passt zu dieser Auswahl.</p>`;
    lazy(body);
  }
  const card = (c) => {
    const l = store.levelOf(data, c.c);
    return `<button class="fq-card" type="button" data-c="${c.c}" aria-label="${esc(c.n)}, Hauptstadt ${esc(c.cap)}, ${esc(contName(c))}, ${store.LEVELS[l].name}">
      <span class="fq-cf"><img class="fq-flagimg" data-src="${flagUrl(c.c)}" alt="" draggable="false"></span>
      <span class="fq-cb"><strong>${esc(c.n)}</strong><span>${esc(c.cap)}</span><span>${esc(contName(c))}</span>${lvBadge(l)}</span></button>`;
  };
  // the grid loads its flags when they come near the visible part
  let io = null;
  function lazy(scope) {
    io?.disconnect();
    const scroller = view.querySelector('.fq-screen');
    const show1 = (im) => { im.src = im.dataset.src; im.removeAttribute('data-src'); };
    if (!('IntersectionObserver' in window)) { scope.querySelectorAll('img[data-src]').forEach(show1); return; }
    io = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) { show1(e.target); io.unobserve(e.target); } }, { root: scroller, rootMargin: '400px 0px' });
    scope.querySelectorAll('img[data-src]').forEach((im) => io.observe(im));
  }

  function detail(code) {
    const c = BY.get(code), f = data.flags[code], l = store.levelOf(data, code);
    openModal(`<div class="fq-dlg" role="dialog" aria-modal="true" aria-labelledby="fq-dt">
      <button class="fq-ib fq-x" type="button" data-a="close" aria-label="Schliessen">${ICON.close}</button>
      <div class="fq-dflag"><img class="fq-flagimg" src="${flagUrl(code)}" alt="Flagge von ${esc(c.n)}"></div>
      <h3 class="fq-disp" id="fq-dt">${esc(c.n)}</h3>
      ${c.alt ? `<p>Auch: ${esc(c.alt.join(', '))}</p>` : ''}
      <dl>
        <dt>Hauptstadt</dt><dd>${esc(c.cap)}${c.calt ? ` <span class="fq-muted">(${esc(c.calt.join(', '))})</span>` : ''}</dd>
        <dt>Kontinent</dt><dd>${esc(contName(c))}</dd>
        <dt>Seitenverhältnis</dt><dd>${c.fmt ? `${esc(c.fmt)} <span class="fq-muted">(Höhe zu Breite)</span>` : 'nicht rechteckig'}</dd>
        <dt>Lernstand</dt><dd>${lvBadge(l)}</dd>
        <dt>Im Quiz</dt><dd>${f && (f.c || f.w) ? `${f.c} richtig · ${f.w} falsch${f.e ? ' · auf der Fehlerliste' : ''}` : 'noch nicht gefragt'}</dd>
      </dl>
      ${c.note ? `<p class="fq-note">${esc(c.note)}</p>` : ''}
    </div>`, 'detail');
  }

  // ---------- flash cards ----------
  let deck = null;
  const deckSig = () => `${set.learnReg}|${lf.q}|${lf.lvl}`;
  function newDeck(list) { deck = { sig: deckSig(), queue: shuffle(list.map((c) => c.c)), total: list.length, known: 0, again: 0, flipped: false }; }
  function cardsHtml(list) {
    if (!deck || deck.sig !== deckSig()) newDeck(list);
    if (!deck.total) return '<p class="fq-empty">Keine Flagge passt zu dieser Auswahl.</p>';
    if (!deck.queue.length) {
      return `<div class="fq-fcwrap"><div class="fq-panel fq-fcdone">
        <h3>Stapel geschafft</h3>
        <p>Alle ${plural(deck.total, 'Karte', 'Karten')} als gekannt markiert${deck.again ? `, ${plural(deck.again, 'Karte', 'Karten')} dafür nochmals angeschaut` : ''}. Prüfe dein Wissen jetzt im Quiz: Erst dort zählt eine Flagge als beherrscht.</p>
        <div class="fq-acts"><button class="fq-btn fq-main" type="button" data-a="cardquiz">${ICON.target}Im Quiz prüfen</button><button class="fq-btn" type="button" data-a="reshuffle">${ICON.shuffle}Neu mischen</button></div>
      </div></div>`;
    }
    const code = deck.queue[0], c = BY.get(code);
    for (const n of deck.queue.slice(1, 3)) preload(n);
    const left = deck.queue.length;
    return `<div class="fq-fcwrap">
      <div class="fq-fctop"><div><span>Noch ${plural(left, 'Karte', 'Karten')} von ${deck.total}</span><span>${deck.known} gekannt · ${deck.again} nochmal</span></div><div class="fq-progress"><i style="width:${((deck.known / deck.total) * 100).toFixed(1)}%"></i></div></div>
      <button class="fq-fc" type="button" data-a="flip" aria-label="${deck.flipped ? `${esc(c.n)}, Hauptstadt ${esc(c.cap)}` : 'Karte aufdecken'}">
        <span class="fq-fcf"><img class="fq-flagimg" src="${flagUrl(code)}" alt="Flagge" draggable="false"></span>
        <span class="fq-fcb">${deck.flipped
          ? `<span class="fq-sol"><strong>${esc(c.n)}</strong><span>Hauptstadt ${esc(c.cap)} · ${esc(contName(c))}</span></span>`
          : `<span class="fq-tap">${coarse ? 'Tippen' : 'Klicken'} zum Aufdecken${coarse ? '' : ' · Leertaste'}</span>`}</span>
      </button>
      <div class="fq-fcacts">${deck.flipped
        ? `<button class="fq-btn fq-again" type="button" data-a="later">${ICON.redo}Später nochmal${coarse ? '' : ' <kbd>←</kbd>'}</button><button class="fq-btn fq-know" type="button" data-a="know">${ICON.check}Kenne ich${coarse ? '' : ' <kbd>→</kbd>'}</button>`
        : `<button class="fq-btn" type="button" data-a="skip">Nächste Flagge</button><button class="fq-btn fq-main" type="button" data-a="flip">Aufdecken</button>`}</div>
    </div>`;
  }
  function cardStep(kind) {
    if (!deck || !deck.queue.length) return;
    if (kind === 'flip') {
      if (deck.flipped) return;
      deck.flipped = true;
      store.sawCard(data, deck.queue[0]);
      persist();
      audio.flip();
      if (deck.queue.length === deck.total && deck.known === 0) ctx.onStart?.();
    } else {
      if (kind !== 'skip' && !deck.flipped) return;
      const code = deck.queue.shift();
      if (kind === 'know') deck.known++;
      else { deck.queue.push(code); if (kind === 'again') deck.again++; }
      deck.flipped = false;
      if (kind === 'know') audio.tick();
    }
    learnBody();
    focusIn(deck.flipped ? '.fq-know' : '.fq-fc');
  }

  // ---------- statistics ----------
  function stats() {
    const n = store.levelCounts(data), st = data.stats, errs = store.mistakes(data).length;
    const conts = REGIONS.slice(1).map((r) => { const codes = COUNTRIES.filter((c) => c.reg === r.id).map((c) => c.c); return { r, n: store.levelCounts(data, codes), total: codes.length }; });
    const hard = Object.entries(data.flags).filter(([, f]) => f.w > 0).sort((a, b) => (b[1].w / (b[1].c + b[1].w)) * Math.sqrt(b[1].w) - (a[1].w / (a[1].c + a[1].w)) * Math.sqrt(a[1].w)).slice(0, 8);
    const recs = Object.entries(data.records).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, 12);
    const recName = (k) => { const [reg, c, diff] = k.split('|'); const count = c === 'all' || c === 'endless' ? c : +c; return `${count === 'endless' ? 'Endlos' : count === 'all' ? 'Alle Länder' : `${count} Fragen`} · ${REG[reg].name} · ${DIFF[diff].name}`; };
    show('stats', `<div class="fq-screen fq-stats"><div class="fq-in">
      ${head('Statistiken')}
      <div class="fq-s2">
        <section class="fq-panel">
          <span class="fq-eyebrow">Lernfortschritt</span>
          <div class="fq-big"><b>${n[3]}</b><span>von ${TOTAL} Flaggen beherrscht</span></div>
          ${bar4(n)}${legend(n)}
          <p class="fq-note">Eine Flagge gilt als beherrscht, wenn du sie in ${store.MASTER_ROUNDS} verschiedenen Runden nacheinander richtig erkannt hast. Ein Fehler setzt sie zurück auf «In Bearbeitung».</p>
        </section>
        <section class="fq-panel">
          <span class="fq-eyebrow">Quiz</span>
          <div class="fq-kv">
            <div><span>Runden</span><b>${st.rounds}</b></div>
            <div><span>Antworten</span><b>${st.answers}</b></div>
            <div><span>Trefferquote</span><b>${st.answers ? pct(st.right, st.answers) + ' %' : '–'}</b></div>
            <div><span>Längste Serie</span><b>${st.best}</b></div>
            <div><span>Spielzeit</span><b>${fmtTime(st.time)}</b></div>
            <div><span>Lernkarten</span><b>${st.cards}</b></div>
          </div>
          <div class="fq-acts"><button class="fq-btn fq-sm" type="button" data-a="review"${errs ? '' : ' disabled'}>${ICON.redo}${errs ? `${plural(errs, 'offener Fehler', 'offene Fehler')} üben` : 'Keine offenen Fehler'}</button></div>
        </section>
      </div>
      <section class="fq-panel">
        <h3>Lernfortschritt pro Kontinent</h3>
        <div class="fq-conts">${conts.map(({ r, n: k, total }) => `<div class="fq-cont"><strong>${esc(r.name)}</strong>${bar4(k)}<span><b>${k[3]}</b> / ${total} beherrscht</span></div>`).join('')}</div>
        ${legend([0, 0, 0, 0]).replace(/ <b>0<\/b>/g, '')}
      </section>
      <section class="fq-panel">
        <h3>Problemflaggen</h3>
        ${hard.length ? `<div class="fq-hard">${hard.map(([code, f]) => { const c = BY.get(code); return `<button type="button" data-c="${code}"><span class="fq-wf"><img class="fq-flagimg" src="${flagUrl(code)}" alt="" loading="lazy"></span><span><strong>${esc(c.n)}</strong><small>${f.w}× falsch, ${f.c}× richtig</small></span></button>`; }).join('')}</div>` : '<p class="fq-note">Noch keine Fehler. Die Flaggen, die du am häufigsten verwechselst, erscheinen hier.</p>'}
      </section>
      <div class="fq-s2">
        <section class="fq-panel">
          <h3>Persönliche Rekorde</h3>
          ${recs.length ? `<div class="fq-rows">${recs.map(([k, r]) => `<div class="fq-row"><span>${esc(recName(k))}</span><span>${k.endsWith('|endless') || k.includes('|endless|') ? `Serie <b>${r.streak}</b>` : `<b>${pct(r.right, r.total)} %</b> · ${fmtTime(r.ms)}`}</span></div>`).join('')}</div>` : '<p class="fq-note">Noch keine Rekorde. Jede fertig gespielte Runde zählt.</p>'}
        </section>
        <section class="fq-panel">
          <h3>Letzte Runden</h3>
          ${data.history.length ? `<div class="fq-rows">${data.history.slice(0, 10).map((h) => `<div class="fq-row"><span>${esc(setText(h))}${h.done ? '' : ' <span class="fq-muted">(abgebrochen)</span>'}<br><small class="fq-muted">${esc(fmtDate(h.at))}</small></span><span><b>${pct(h.right, h.total)} %</b> · ${h.right}/${h.total}</span></div>`).join('')}</div>` : '<p class="fq-note">Noch keine Runde gespielt.</p>'}
        </section>
      </div>
      <section class="fq-panel">
        <h3>Fortschritt löschen</h3>
        <p class="fq-note">Setzt Lernstand, Fehlerliste, Rekorde und Statistiken des Flaggenquiz zurück. Andere Spiele bleiben unverändert.</p>
        <div class="fq-acts"><button class="fq-btn fq-sm" type="button" data-a="reset">Fortschritt löschen …</button></div>
      </section>
    </div></div>`);
  }

  // ---------- dialogs ----------
  let modalOpen = null;
  function openModal(html, name) {
    modal.innerHTML = html;
    modal.hidden = false;
    modalOpen = name;
    (modal.querySelector('.fq-main') || modal.querySelector('button'))?.focus({ preventScroll: true });
  }
  function closeModal(resumeRound = true) {
    if (!modalOpen) return;
    const name = modalOpen;
    modal.hidden = true;
    modal.innerHTML = '';
    modalOpen = null;
    if (name === 'pause' && resumeRound) resume();
  }
  function confirmReset() {
    openModal(`<div class="fq-dlg" role="dialog" aria-modal="true" aria-labelledby="fq-dt">
      <h3 class="fq-disp" id="fq-dt">Wirklich löschen?</h3>
      <p>Lernstand aller 195 Flaggen, Fehlerliste, Rekorde und Statistiken werden gelöscht. Das lässt sich nicht rückgängig machen.</p>
      <div class="fq-btns"><button class="fq-btn" type="button" data-a="close">Abbrechen</button><button class="fq-btn" type="button" data-a="reset-yes" style="border-color:var(--bad);color:#ffb3aa">Ja, alles löschen</button></div>
    </div>`, 'reset');
    modal.querySelector('[data-a="close"]').focus({ preventScroll: true });
  }
  function doReset() {
    const fresh = store.reset();
    const keep = { ...data.settings };
    for (const k of Object.keys(data)) if (k !== 'settings') delete data[k];
    for (const [k, v] of Object.entries(fresh)) if (k !== 'settings') data[k] = v;
    Object.assign(data.settings, keep);
    persist(true);
    submitLb();
    closeModal();
    deck = null;
    toast('Fortschritt gelöscht');
    stats();
  }

  // ---------- clicks ----------
  on(root, 'click', (e) => {
    const b = e.target.closest('button');
    if (e.target === modal && modalOpen) { closeModal(); return; }
    if (!b || b.disabled || !root.contains(b)) return;
    audio.resume();
    const a = b.dataset.a;
    if (b.dataset.i != null && screen === 'quiz') { choose(+b.dataset.i); return; }
    if (b.dataset.reg) { set.reg = b.dataset.reg; fixCount(); persist(); audio.tick(); setup(); focusIn(`[data-reg="${set.reg}"]`); return; }
    if (b.dataset.count) { const c = b.dataset.count; set.count = c === 'all' || c === 'endless' ? c : +c; persist(); audio.tick(); setup(); focusIn(`[data-count="${c}"]`); return; }
    if (b.dataset.diff) { set.diff = b.dataset.diff; fixCount(); persist(); audio.tick(); setup(); focusIn(`[data-diff="${set.diff}"]`); return; }
    if (b.dataset.lreg) { set.learnReg = b.dataset.lreg; persist(); view.querySelectorAll('[data-lreg]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); learnBody(); return; }
    if (b.dataset.view) { set.view = b.dataset.view; persist(); view.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); learnBody(); return; }
    if (b.dataset.c && !a) { detail(b.dataset.c); return; }
    switch (a) {
      case 'menu': closeModal(false); menu(); break;
      case 'setup': setup(); focusIn('[data-a="start"]'); break;
      case 'learn': learn(); break;
      case 'stats': stats(); break;
      case 'review': reviewAll(); break;
      case 'lib': location.hash = ''; break;
      case 'sound': toggleSound(); break;
      case 'start': startRound({ mode: 'quiz', reg: set.reg, count: set.count, diff: set.diff }); break;
      case 'next': next(); break;
      case 'pause': pause(); break;
      case 'resume': closeModal(); break;
      case 'quit': closeModal(false); endRound(false); break;
      case 'retry': if (last?.wrongList.length) startRound({ mode: 'review', codes: [...new Set(last.wrongList.map((w) => w.code))], reg: last.reg, diff: last.diff, count: 'all' }); break;
      case 'again':
        if (last && last.mode === 'quiz') startRound({ mode: 'quiz', reg: last.reg, count: last.count, diff: last.diff });
        else setup();
        break;
      case 'close': closeModal(); break;
      case 'flip': case 'know': case 'skip': cardStep(a); break;
      case 'later': cardStep('again'); break;
      case 'reshuffle': deck = null; learnBody(); break;
      case 'cardquiz': set.reg = set.learnReg; fixCount(); persist(); setup(); focusIn('[data-a="start"]'); break;
      case 'reset': confirmReset(); break;
      case 'reset-yes': doReset(); break;
      default:
    }
  });

  // ---------- keys ----------
  on(window, 'keydown', (e) => {
    if (!isActive() || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement;
    const k = e.key;
    if (modalOpen) {
      if (k === 'Escape') { e.preventDefault(); closeModal(); }
      return;
    }
    if (typing) {
      if (k === 'Escape' && t.id === 'fq-q') {
        e.preventDefault();
        if (t.value) { t.value = ''; lf.q = ''; learnBody(); } else t.blur();
      }
      return;
    }
    const onButton = t instanceof HTMLButtonElement && root.contains(t);
    if (k === 'm' || k === 'M') { e.preventDefault(); toggleSound(); return; }
    if (screen === 'quiz') {
      if (k >= '1' && k <= '4' && k.length === 1) { e.preventDefault(); choose(+k - 1); }
      else if ((k === 'Enter' || k === ' ') && qs === 'answered') { e.preventDefault(); next(); }
      else if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); pause(); }
    } else if (screen === 'learn') {
      if (k === '/') { e.preventDefault(); $('fq-q')?.focus(); return; }
      if (k === 'Escape') { e.preventDefault(); menu(); return; }
      if (set.view !== 'cards' || !deck || !deck.queue.length) return;
      if ((k === ' ' || k === 'Enter') && !deck.flipped && (!onButton || t.dataset.a === 'flip')) { e.preventDefault(); cardStep('flip'); }
      else if ((k === 'ArrowRight' || k === '2') && deck.flipped) { e.preventDefault(); cardStep('know'); }
      else if ((k === 'ArrowLeft' || k === '1') && deck.flipped) { e.preventDefault(); cardStep('again'); }
      else if ((k === 'ArrowRight' || k === 's' || k === 'S') && !deck.flipped) { e.preventDefault(); cardStep('skip'); }
    } else if (screen === 'result') {
      if (k === 'Enter' && !onButton) { e.preventDefault(); view.querySelector('.fq-acts .fq-main')?.click(); }
      else if (k === 'Escape') { e.preventDefault(); menu(); }
    } else if (screen === 'setup') {
      if (k === 'Enter' && !onButton) { e.preventDefault(); view.querySelector('[data-a="start"]')?.click(); }
      else if (k === 'Escape') { e.preventDefault(); menu(); }
    } else if (screen === 'stats' && k === 'Escape') { e.preventDefault(); menu(); }
  });

  // ---------- leaving the page or the tab ----------
  on(document, 'visibilitychange', () => {
    if (document.hidden) { clockStop(); store.save(data); }
    else if (screen === 'quiz' && qs !== 'over' && !paused && !modalOpen) clockRun();
  });
  on(window, 'pagehide', () => store.save(data));

  // ---------- start ----------
  menu();
  if (ctx.intent === 'learn') learn();
  else if (ctx.intent === 'quiz') setup();
  else if (ctx.intent === 'stats') stats();

  const api = {
    unmount() {
      theme.release();
      alive = false;
      qToken++;
      ac.abort();
      ro.disconnect();
      io?.disconnect();
      clearTimeout(saveT); clearTimeout(toastT);
      store.save(data);
      submitLb();
      audio.close();
      root.innerHTML = '';
      root.classList.remove('fq', 'fq-narrow', 'fq-mid', 'fq-wide', 'fq-short', 'fq-xshort', 'fq-tiny', 'fq-side');
      style.remove();
    },
    // for automated tests (?fqtest): the running question and the stored progress
    get screen() { return screen; },
    get question() { return Q && { ...Q }; },
    get state() { return qs; },
    get round() { return R; },
    data,
  };
  if (/[?&]fqtest\b/.test(location.search)) window.__fq = api;
  return api;
}
