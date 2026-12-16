// What Meme Area sends through the room (Realtime Database, ma/<code>, see firebase/database.rules.json)
// and how every device checks what it receives. Nothing from another device is used unchecked.
//
//   meta     host seat (h), expiry (x), free seats (s), public (pub), heartbeat of the host (hb)
//   cfg      lobby settings (core/settings.js)
//   st       phase (ph), round key (rk "r1".."r20"), round number (n), rounds (N), deadline (d, server ms),
//            seed (sd), mode (m)
//   peers/<seat>   presence: { p: JSON text (name, colour, avatar, ready, …), k: the seat's token, t }
//   as/<rk>/<seat>/<k>      template queue of a player (first entry + one per reroll)
//   sub/<rk>/<seat>         the meme: { t: template id, k: queue index, L: [layers] }
//   rnd/<rk>                round info: participants (pl ",0,3,"), voting order (ord), windows (win), buddy on (bd)
//   vote/<rk>/<k>/<seat>    -1, 0 or 1 for meme k of the voting order
//   bud/<rk>/<seat>         index k of the backed meme (Meme Buddy)
//   used                    template ids used in this game (for the picker after a change of host)
//   rx/<seat>               a quick reaction { e, t }
//   kick/<token>            players the host removed
import { cleanLayers, layerToWire } from './layers.js';
import { cleanCfg } from './settings.js';

export const PROTOCOL = 1;
export const PLAYER_SEATS = 16; // seats 0..15 play
export const SPECTATOR_SEATS = 8; // seats 16..23 watch
export const ROOM_RE = /^[a-z2-9]{6}$/;
export const CODE_LEN = 6;
export const TOKEN_RE = /^k[a-z0-9]{12}$/;
export const TPL_RE = /^[A-Za-z0-9_-]{1,40}$/;
export const PHASES = ['lobby', 'create', 'reveal', 'vote', 'results', 'final'];
export const isPlayerSeat = (s) => /^([0-9]|1[0-5])$/.test(String(s));
export const isSpectatorSeat = (s) => /^(1[6-9]|2[0-3])$/.test(String(s));
export const AVATARS = ['🐸', '🐱', '🐶', '🦊', '🐼', '🐵', '🦄', '🐙', '🐧', '🦖', '🐝', '🦉', '🐹', '🐷', '👽', '🤖'];
export const COLORS = ['#c6ff3a', '#ff3d7f', '#3ae0ff', '#ffd23a', '#9b5cff', '#ff7a1a', '#2ee66b', '#ff5ec8', '#5c8bff', '#f2f2f2', '#ffb08a', '#7affd6'];
export const REACTIONS = ['😂', '💀', '🔥', '👏', '😮', '🤡', '❤️', '🥶'];

const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) : '');
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);

export const cleanCode = (s) => String(s || '').toLowerCase().replace(/[^a-z2-9]/g, '').slice(0, CODE_LEN);
export const validCode = (s) => ROOM_RE.test(String(s || ''));
export const roundKey = (n) => `r${n}`;
export const roundNum = (rk) => { const m = /^r([1-9]|1[0-9]|20)$/.exec(String(rk || '')); return m ? +m[1] : 0; };

// presence of a seat (the JSON in peers/<seat>/p)
export function cleanPresence(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    v: int(p.v, 0, 99, 0),
    n: str(p.n, 18) || '?',
    c: int(p.c, 0, COLORS.length - 1, 0),
    av: int(p.av, 0, AVATARS.length - 1, 0),
    rd: p.rd === true,
    l: p.l === 'en' ? 'en' : 'de',
    s: roundNum(p.s) ? p.s : '', // the round the meme was submitted in
    w: roundNum(p.w) ? p.w : '', // the round the votes are done
    t0: Number.isFinite(p.t0) ? p.t0 : 0, // when this player came in (order in the list)
  };
}

export function cleanState(st) {
  const o = st && typeof st === 'object' ? st : {};
  const ph = PHASES.includes(o.ph) ? o.ph : 'lobby';
  return {
    ph,
    rk: roundNum(o.rk) ? o.rk : '',
    n: int(o.n, 0, 20, 0),
    N: int(o.N, 1, 10, 3),
    d: Number.isFinite(o.d) ? o.d : 0,
    sd: typeof o.sd === 'string' ? o.sd.slice(0, 24) : '',
    m: typeof o.m === 'string' ? o.m.slice(0, 12) : 'normal',
    msg: typeof o.msg === 'string' ? o.msg.slice(0, 20) : '',
  };
}

export function cleanMeta(m) {
  const o = m && typeof m === 'object' ? m : {};
  return {
    h: typeof o.h === 'string' && /^([0-9]|1[0-5])$/.test(o.h) ? o.h : '0',
    x: Number.isFinite(o.x) ? o.x : 0,
    s: typeof o.s === 'string' ? o.s : ',',
    pub: o.pub === true,
    hb: Number.isFinite(o.hb) ? o.hb : 0,
    c: Number.isFinite(o.c) ? o.c : 0,
    n: Number.isInteger(o.n) ? o.n : -1,
  };
}

// seats in a list string ",0,3,5," -> ['0', '3', '5']
export const seatList = (s) => String(s || '').split(',').filter((x) => /^\d{1,2}$/.test(x));
export const seatStr = (list) => `,${list.join(',')},`;

// round info written by the host when voting starts
export function cleanRound(r) {
  const o = r && typeof r === 'object' ? r : {};
  const pl = seatList(o.pl).filter(isPlayerSeat);
  const ordRaw = o.ord && typeof o.ord === 'object' ? o.ord : {};
  const ord = [];
  for (let k = 0; k < PLAYER_SEATS; k++) {
    const s = ordRaw[k] ?? ordRaw[String(k)];
    if (s === undefined) break;
    if (!isPlayerSeat(s) || ord.includes(String(s))) break;
    ord.push(String(s));
  }
  const win = [];
  for (let k = 0; k < ord.length; k++) {
    const w = o.win?.[k] ?? o.win?.[String(k)];
    win.push({ a: Number.isFinite(w?.a) ? w.a : 0, b: Number.isFinite(w?.b) ? w.b : 0 });
  }
  return { pl, ord, win, bd: o.bd === true, rr: int(o.rr, 0, 5, 0), ct: int(o.ct, 10, 300, 90), vt: Number.isFinite(o.vt) ? o.vt : 8 };
}

// a submitted meme
export function cleanSub(sub) {
  if (!sub || typeof sub !== 'object') return null;
  const t = typeof sub.t === 'string' && TPL_RE.test(sub.t) ? sub.t : null;
  if (!t) return null;
  return { t, k: /^([0-9]|10)$/.test(String(sub.k)) ? +sub.k : 0, L: cleanLayers(sub.L) };
}

export function subToWire(tpl, k, layers, layouts) {
  const L = {};
  layers.forEach((l, i) => { if (String(l.tx || '').trim()) L[Object.keys(L).length] = layerToWire(l, layouts?.[i]); });
  return { t: tpl, k: String(k), L };
}

export { cleanCfg };
