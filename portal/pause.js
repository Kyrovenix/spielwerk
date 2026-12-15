// "Spielwerk macht Pause": when the whole site is closed, and the screen visitors see then.
//
// The owner sets it on the admin page (site/config, field `pause`):
//   on     the switch: closed now (or from `from`) until `until`, or until it is switched off
//   from   optional start of a closure that is switched on in advance (ms)
//   until  optional end: a countdown runs, and at zero the site opens again by itself
//   plan   a weekly timetable is in use; `slots` lists its closed times in Swiss time, e.g.
//          "123450800-1200,672200-0600" = Monday to Friday 08:00–12:00, Saturday and Sunday from
//          22:00 to 06:00 the next morning (days 1 = Monday … 7 = Sunday; "0000-0000" = whole day)
//   title, text   what the screen says
// The site is closed when the switch says so or the timetable does. Everything here is plain
// logic without the page, so the tests can check it (tests/site.test.mjs).

const TZ = 'Europe/Zurich';
const DAY_MS = 86400e3;

// ---------- Swiss time ----------
let fmt = null;
function zurich(t) {
  fmt ||= new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
  const p = {};
  for (const x of fmt.formatToParts(new Date(t))) p[x.type] = x.value;
  const wd = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday] || 1;
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, s: +p.second, wd };
}
const offsetAt = (t) => { const z = zurich(t); return Date.UTC(z.y, z.mo - 1, z.d, z.h, z.mi, z.s) - Math.floor(t / 1000) * 1000; };
// the moment when it is y-mo-d h:mi in Switzerland
export function zurichTime(y, mo, d, h, mi) {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t);
  return t;
}

// ---------- the timetable ----------
// At most this many lines; firebase/firestore.rules allows the same ({0,39} = 1 + 39 lines). One line has
// at most 16 characters ("1234567" + "0800-1200"), plus a comma between lines.
export const MAX_SLOTS = 40;
export const SLOTS_CHARS = MAX_SLOTS * 17;
// "123450800-1200,..." -> [{ days: Set, start, end }] (minutes after midnight); broken parts are left out
export function parseSlots(str) {
  const out = [];
  for (const part of String(str || '').split(',')) {
    const m = /^([1-7]{1,7})(\d{4})-(\d{4})$/.exec(part.trim());
    if (!m) continue;
    // the time is always the last four digits before the dash
    const days = part.trim().split('-')[0].slice(0, -4), a = part.trim().split('-')[0].slice(-4), b = m[3];
    const start = +a.slice(0, 2) * 60 + +a.slice(2), end = +b.slice(0, 2) * 60 + +b.slice(2);
    if (+a.slice(0, 2) > 23 || +a.slice(2) > 59 || +b.slice(0, 2) > 24 || +b.slice(2) > 59 || end > 1440) continue;
    out.push({ days: new Set([...days].map(Number)), start, end });
  }
  return out;
}
export function formatSlots(slots) {
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + String(m % 60).padStart(2, '0');
  return slots.filter((s) => s.days.size).map((s) => [...s.days].sort().join('') + hm(s.start) + '-' + hm(s.end)).join(',');
}
// is the moment t inside a closed time of the timetable?
export function inSlots(slots, t) {
  if (!slots.length) return false;
  const z = zurich(t), m = z.h * 60 + z.mi, prev = z.wd === 1 ? 7 : z.wd - 1;
  for (const s of slots) {
    if (s.start === s.end) { if (s.days.has(z.wd)) return true; continue; } // whole day
    if (s.start < s.end) { if (s.days.has(z.wd) && m >= s.start && m < s.end) return true; continue; }
    // over midnight: from start on the day itself until end on the next morning
    if ((s.days.has(z.wd) && m >= s.start) || (s.days.has(prev) && m < s.end)) return true;
  }
  return false;
}

// ---------- the state at a moment ----------
// p: the pause settings with times in ms. Returns { closed, manual, plan }.
export function closedAt(p, t) {
  if (!p) return { closed: false, manual: false, plan: false };
  const manual = !!p.on && (!p.from || t >= p.from) && (!p.until || t < p.until);
  const plan = !!p.plan && inSlots(p._slots || (p._slots = parseSlots(p.slots)), t);
  return { closed: manual || plan, manual, plan };
}

// The next moment (after `now`) at which the state changes, or null when it never changes by
// itself. Looks at the switch's times and the edges of the timetable for the next eight days.
export function nextChange(p, now) {
  if (!p) return null;
  const cand = new Set();
  if (p.on && p.from > now) cand.add(p.from);
  if (p.on && p.until > now) cand.add(p.until);
  if (p.plan) {
    const slots = p._slots || (p._slots = parseSlots(p.slots));
    const z0 = zurich(now);
    for (let k = -1; k <= 8; k++) {
      const day = new Date(Date.UTC(z0.y, z0.mo - 1, z0.d) + k * DAY_MS);
      const y = day.getUTCFullYear(), mo = day.getUTCMonth() + 1, d = day.getUTCDate();
      // every edge of the timetable on that day, and midnight (where whole days begin and end)
      for (const m of new Set([0, ...slots.flatMap((x) => [x.start, x.end % 1440])])) {
        const t = zurichTime(y, mo, d, Math.floor(m / 60), m % 60);
        if (t > now) cand.add(t);
      }
    }
  }
  const was = closedAt(p, now).closed;
  for (const t of [...cand].sort((a, b) => a - b)) if (closedAt(p, t).closed !== was) return t;
  return null;
}

// What the screen shows now: { closed, until (end of the closure or null), next (start of the next one or null) }
export function pauseState(p, now = Date.now()) {
  const st = closedAt(p, now);
  const change = nextChange(p, now);
  return { closed: st.closed, manual: st.manual, plan: st.plan, until: st.closed ? change : null, next: st.closed ? null : change };
}

// ---------- texts ----------
export const DAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export function when(ms) {
  try { return new Date(ms).toLocaleString('de-CH', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return new Date(ms).toLocaleString(); }
}
export function parts(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}
const two = (n) => String(n).padStart(2, '0');
export const short = (ms) => { const p = parts(ms); return (p.d ? p.d + ' T ' : '') + two(p.h) + ':' + two(p.m) + ':' + two(p.s); };

// ---------- the closed screen ----------
// One screen for the pause of the site and for a ban of this player: big headline, text, an
// optional countdown, a wall of game pictures behind. `show(o)` puts it up or updates it, `hide()`
// takes it away. o: { kind: 'pause' | 'ban', title, text, until (ms or null), onZero, owner (link),
// preview (the owner looks at it from the admin page: a button closes it again) }
const PICS = ['wabbelball-1', 'overdrive-1', 'flaggen-1', 'pinball-1', 'bridge-1', 'polyrush-1', 'pcstore-2', 'rope-1', 'firnwache-1', 'aircraft-1', 'hoehenrausch-1', 'factory-1'];
let el = null, tick = 0, cur = null;
export function show(o) {
  if (typeof document === 'undefined') return;
  cur = o;
  if (!el) {
    el = document.createElement('section');
    el.className = 'sw-closed';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'sw-closed-h');
    const cells = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) cells.push(PICS[(c + r * 5) % PICS.length]);
    el.innerHTML = `<div class="sw-closed-bg" aria-hidden="true"><div class="sw-closed-wall">${cells.map((b) => `<img src="img/${b}.jpg" alt="" decoding="async" loading="lazy">`).join('')}</div></div>
      <p class="sw-closed-brand">Spiel<b>werk</b><i></i></p>
      <div class="sw-closed-main">
        <h1 id="sw-closed-h"></h1>
        <p class="sw-closed-lede"></p>
        <div class="sw-closed-count" hidden>
          <span class="sw-closed-count-l"></span>
          <div class="sw-closed-segs" role="timer" aria-live="off"></div>
          <span class="sw-closed-count-d"></span>
        </div>
        <p class="sw-closed-owner" hidden><button type="button" class="sw-linkbtn">Besitzer? Anmelden</button></p>
        <p class="sw-closed-preview" hidden><button type="button" class="sw-btn2">Vorschau schliessen</button></p>
      </div>`;
    el.querySelector('.sw-closed-segs').innerHTML = [['d', 'Tage'], ['h', 'Std'], ['m', 'Min'], ['s', 'Sek']].map(([k, n]) => `<span class="sw-closed-seg" data-k="${k}"><b>00</b><small>${n}</small></span>`).join('');
    el.querySelector('.sw-closed-owner button').addEventListener('click', () => cur?.owner?.());
    el.querySelector('.sw-closed-preview button').addEventListener('click', () => { const f = cur?.preview; hide(); f?.(); });
    document.body.appendChild(el);
  }
  // the rest of the page can not be reached while the screen is up
  for (const x of document.querySelectorAll('body > header, body > main, body > nav')) x.inert = true;
  document.documentElement.classList.add('sw-is-closed');
  el.querySelector('h1').textContent = o.title;
  el.querySelector('.sw-closed-lede').textContent = o.text;
  el.querySelector('.sw-closed-owner').hidden = !o.owner;
  el.querySelector('.sw-closed-preview').hidden = !o.preview;
  el.classList.toggle('sw-closed-ban', o.kind === 'ban');
  const count = el.querySelector('.sw-closed-count');
  count.hidden = !o.until;
  clearInterval(tick); tick = 0;
  if (o.until) {
    el.querySelector('.sw-closed-count-l').textContent = o.kind === 'ban' ? 'Gesperrt noch' : 'Wieder offen in';
    el.querySelector('.sw-closed-count-d').textContent = `Am ${when(o.until)} ${o.kind === 'ban' ? 'ist die Sperre vorbei.' : 'geht es weiter.'}`;
    const segs = [...el.querySelectorAll('.sw-closed-seg')];
    const step = () => {
      const rest = o.until - Date.now();
      const p = parts(rest);
      for (const s of segs) s.firstChild.textContent = two(p[s.dataset.k]);
      segs[0].hidden = p.d === 0;
      // at zero the page opens again by itself
      if (rest <= 0) { clearInterval(tick); tick = 0; o.onZero?.(); }
    };
    step();
    if (cur === o && o.until > Date.now()) tick = setInterval(step, 1000);
  }
}
export function hide() {
  if (!el) return;
  clearInterval(tick); tick = 0;
  el.remove(); el = null; cur = null;
  for (const x of document.querySelectorAll('body > header, body > main, body > nav')) x.inert = false;
  document.documentElement.classList.remove('sw-is-closed');
}
export const shown = () => !!el;
