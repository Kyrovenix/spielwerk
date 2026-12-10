// Flaggenquiz: which flags a round asks and which four names it offers. No browser needed,
// so the tests run the same code. `rnd` is a random function (Math.random in the game).
import { COUNTRIES, SIMILAR, LOOKALIKE, NAMELIKE } from './data.js';

export const BY = new Map(COUNTRIES.map((c) => [c.c, c]));

export const DIFF = {
  easy: { name: 'Einfach', desc: 'Bekannte Länder, Antworten mit klar verschiedenen Flaggen' },
  medium: { name: 'Mittel', desc: 'Alle Länder, Antworten zufällig aus der Region' },
  hard: { name: 'Schwer', desc: 'Möglichst ähnliche Flaggen und leicht verwechselbare Länder' },
};

export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const inReg = (c, reg) => reg === 'world' || c.reg === reg;

// the flags a round can ask: the region, on the easy level only the well-known states
export function pool(reg, diff) {
  return COUNTRIES.filter((c) => inReg(c, reg) && (diff !== 'easy' || c.k <= 2)).map((c) => c.c);
}

// how many questions a round with these settings has (Infinity for the endless round)
export function roundSize(reg, diff, count) {
  const n = pool(reg, diff).length;
  if (count === 'endless') return Infinity;
  if (count === 'all') return n;
  return Math.min(n, count);
}
// a fixed number of questions is offered only when the region has that many flags
export const countFits = (reg, diff, count) => typeof count !== 'number' || count <= pool(reg, diff).length;

// partners from the hand-made lists, both ways
const partners = (groups) => {
  const m = new Map();
  for (const g of groups) for (const a of g) for (const b of g) if (a !== b) { if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); }
  return m;
};
const LOOK = partners(LOOKALIKE), NAME = partners(NAMELIKE);
// distance of two flags from the lists of the 20 closest (null when neither lists the other)
const DIST = new Map();
for (const [a, list] of Object.entries(SIMILAR)) for (const [b, d] of list) {
  const k = a < b ? a + b : b + a;
  DIST.set(k, Math.min(DIST.get(k) ?? Infinity, d));
}
export const distance = (a, b) => DIST.get(a < b ? a + b : b + a) ?? null;
// flags that could be mixed up with this one
export function confusable(code) {
  const out = new Set([...(LOOK.get(code) || []), ...(NAME.get(code) || [])]);
  for (const c of COUNTRIES) if (c.c !== code && distance(code, c.c) != null) out.add(c.c);
  return out;
}

function sample(list, n, rnd, taken) {
  const out = [];
  for (const c of shuffle(list, rnd)) { if (out.length >= n) break; if (!taken.has(c)) { out.push(c); taken.add(c); } }
  return out;
}

// three wrong answers for a flag
export function distractors(code, diff, reg, rnd = Math.random) {
  const X = BY.get(code);
  const taken = new Set([code]);
  let picks = [];
  if (diff === 'easy') {
    // well-known states whose flags look clearly different, from the region first
    const near = confusable(code);
    const ok = (c) => c.k <= 2 && !near.has(c.c);
    picks = sample(COUNTRIES.filter((c) => ok(c) && inReg(c, reg)).map((c) => c.c), 3, rnd, taken);
    if (picks.length < 3) picks.push(...sample(COUNTRIES.filter(ok).map((c) => c.c), 3 - picks.length, rnd, taken));
  } else if (diff === 'hard') {
    // the most alike flags anywhere, the classic mix-ups, similar names; a little chance in
    // the order so the same flag does not always come with the same three names
    const score = new Map();
    const add = (c, v) => score.set(c, (score.get(c) || 0) + v);
    for (const c of COUNTRIES) {
      if (c.c === code) continue;
      const d = distance(code, c.c);
      if (d != null) add(c.c, Math.max(0, Math.min(1, (60 - d) / 50)));
    }
    for (const c of LOOK.get(code) || []) add(c, 0.7);
    for (const c of NAME.get(code) || []) add(c, 0.55);
    const ranked = [...score.entries()]
      .map(([c, s]) => [c, s + (BY.get(c).reg === X.reg ? 0.12 : 0) + rnd() * 0.25])
      .sort((a, b) => b[1] - a[1]);
    for (const [c] of ranked) { if (picks.length >= 3) break; if (!taken.has(c)) { picks.push(c); taken.add(c); } }
  }
  // the medium level, and whatever the others could not fill: random states of the region
  if (picks.length < 3) {
    const reg2 = reg === 'world' ? 'world' : reg;
    picks.push(...sample(COUNTRIES.filter((c) => inReg(c, reg2)).map((c) => c.c), 3 - picks.length, rnd, taken));
  }
  if (picks.length < 3) picks.push(...sample(COUNTRIES.map((c) => c.c), 3 - picks.length, rnd, taken));
  return picks;
}

// one question: the flag and four different names in random order, exactly one of them right
export function question(code, diff, reg, rnd = Math.random) {
  const options = shuffle([code, ...distractors(code, diff, reg, rnd)], rnd);
  return { code, options, answer: options.indexOf(code) };
}

// A round. A normal round asks every flag at most once; the endless round goes through all
// flags of the region, then shuffles them again (without asking the last one twice in a row).
// A round of mistakes asks exactly the given flags.
export class Round {
  constructor({ reg = 'world', count = 10, diff = 'medium', codes = null, mode = 'quiz' }, rnd = Math.random) {
    this.reg = reg; this.count = count; this.diff = diff; this.mode = mode; this.rnd = rnd;
    this.base = codes ? codes.filter((c) => BY.has(c)) : pool(reg, diff);
    this.endless = count === 'endless' && !codes;
    const first = shuffle(this.base, rnd);
    this.total = this.endless ? Infinity : codes ? first.length : Math.min(first.length, count === 'all' ? first.length : count);
    this.queue = this.endless ? first : first.slice(0, this.total);
    this.asked = 0;
    this.last = null;
    this.ahead = []; // questions prepared in advance
  }

  // the flag of the n-th question from now (0 = next), without taking it
  peek(n = 0) {
    while (this.ahead.length <= n) {
      const q = this._make();
      if (!q) break;
      this.ahead.push(q);
    }
    return this.ahead[n] || null;
  }

  next() {
    const q = this.peek(0);
    if (!q) return null;
    this.ahead.shift();
    this.asked++;
    return q;
  }

  _make() {
    if (!this.endless) {
      const i = this.asked + this.ahead.length;
      return i < this.queue.length ? question(this.queue[i], this.diff, this.reg, this.rnd) : null;
    }
    if (!this.queue.length) {
      // a new pass through the region
      let q = shuffle(this.base, this.rnd);
      if (q.length > 1 && q[0] === this.last) [q[0], q[1]] = [q[1], q[0]];
      this.queue = q;
    }
    const code = this.queue.shift();
    this.last = code;
    return question(code, this.diff, this.reg, this.rnd);
  }

  // where the round is: question number, the size of the round, and for the progress bar the
  // share done (the endless round shows its pass through the region)
  progress() {
    if (!this.endless) return { n: this.asked, total: this.total, share: this.total ? this.asked / this.total : 0 };
    const len = this.base.length || 1, k = Math.max(0, this.asked - 1);
    return { n: this.asked, total: Infinity, share: this.asked ? ((k % len) + 1) / len : 0, pass: Math.floor(k / len) + 1, len };
  }
}
