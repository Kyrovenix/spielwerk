// Small seeded random numbers (mulberry32): the same seed gives the same sequence everywhere.
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.state = () => a;
  next.set = (s) => { a = s >>> 0; };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (n) => Math.floor(next() * n);
  next.pick = (list) => list[Math.floor(next() * list.length)];
  // approximately normal (sum of three uniforms), mean 0, standard deviation ≈ 1
  next.gauss = () => (next() + next() + next() - 1.5) * 2;
  return next;
}

// A seed for new matches and identifiers (not for the simulation itself).
export function freshSeed() {
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0];
  } catch {
    return (Math.random() * 4294967296) >>> 0;
  }
}

// Random identifier (matches, replays, online sessions).
export function newId(len = 16) {
  const abc = 'abcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  try {
    const a = new Uint8Array(len);
    crypto.getRandomValues(a);
    for (const v of a) out += abc[v % abc.length];
  } catch {
    for (let i = 0; i < len; i++) out += abc[Math.floor(Math.random() * abc.length)];
  }
  return out;
}
