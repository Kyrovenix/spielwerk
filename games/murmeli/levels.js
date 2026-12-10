// Höhenrausch: one long climb from the meadow island up into the evening sky. The path winds
// upward around the middle, so a missed jump usually lands on a lower part of the climb, and
// sometimes far below. Pieces are placed as a path (see level.js): gap = horizontal distance,
// rise = height difference, turn = change of direction in degrees.
// What Murmeli can reach (see hero.js): a jump about 2 m up or 4 m across, a double jump
// 3.5 m up or 7 m across, the spurt adds 2.5 m, a fly agaric throws 5 m up, an updraft carries
// as high as its column goes. The generator stays well inside these limits; tests in the
// browser check every jump of the main path with the real movement code.

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapDeg = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };

// light and sky along the way up; env.js blends between them by height
export const ZONES = [
  { name: 'Alpweide', sub: 'Heuballen, Holzstege und ein Chalet in der Luft', y: 0, style: 'grass', ring: 15, music: 0,
    theme: { top: '#3d86d8', hor: '#cfe6f8', low: '#a9c4d8', fog: '#cfe2f2', fogD: 0.0011, sun: '#fff2dc', sunI: 2.9, sunElev: 52, sunAzim: 35, hemiSky: '#dcebff', hemiGround: '#6f8f4f', hemiI: 1.2, cloudGlow: '#a0aec3', seaGlow: '#9aa9bf' } },
  { name: 'Felsband', sub: 'Drehscheiben, Felsnadeln und Steine, die nachgeben', y: 70, style: 'rock', ring: 13, music: 1,
    theme: { top: '#3f7fd0', hor: '#f3e0c4', low: '#b9b3a6', fog: '#e6dccb', fogD: 0.0012, sun: '#ffe2b8', sunI: 3.0, sunElev: 40, sunAzim: 110, hemiSky: '#ffeccf', hemiGround: '#7d6a55', hemiI: 1.1, cloudGlow: '#b5a69a', seaGlow: '#b0a493' } },
  { name: 'Gletscher', sub: 'Eis, das rutscht, und Aufwinde bis in die Wolken', y: 140, style: 'snow', ring: 17, music: 2,
    theme: { top: '#2f73cf', hor: '#e2f0fb', low: '#b8cbe0', fog: '#dceaf6', fogD: 0.0014, sun: '#f4f8ff', sunI: 2.7, sunElev: 32, sunAzim: 160, hemiSky: '#eef6ff', hemiGround: '#9fb3c8', hemiI: 1.25, cloudGlow: '#aab8cc', seaGlow: '#a5b4c9' } },
  { name: 'Wolkenmeer', sub: 'Über den Wolken: weiche Inseln und weite Sprünge', y: 210, style: 'cloud', ring: 19, music: 3, cloudDeck: true,
    theme: { top: '#1d4aa8', hor: '#d6e4f7', low: '#eef3fa', fog: '#e6eef8', fogD: 0.0008, sun: '#fff6ea', sunI: 2.9, sunElev: 22, sunAzim: 210, hemiSky: '#f2f6ff', hemiGround: '#c9d4e4', hemiI: 1.3, cloudGlow: '#b9c6da', seaGlow: '#c3cfe0' } },
  { name: 'Himmelsgrat', sub: 'Der letzte Grat im Abendrot bis zum Gipfelkreuz', y: 280, style: 'rock', ring: 12, music: 4,
    theme: { top: '#2e3f7c', hor: '#ffae7a', low: '#9a7d8c', fog: '#e9a98a', fogD: 0.0011, sun: '#ffb27a', sunI: 2.6, sunElev: 9, sunAzim: 250, hemiSky: '#ffc19e', hemiGround: '#5a4a62', hemiI: 1.0, cloud: '#ffe9e0', cloudGlow: '#b97e7a', seaGlow: '#c99486' } },
];
export const SUMMIT = 345; // metres above the meadow, roughly where the summit cross stands

export const CLIMB = {
  id: 'up', name: 'Höhenrausch', seed: 1291, style: 'grass', music: 0,
  // the mountains and the sea of fog are built once with these colours
  theme: { ...ZONES[0].theme, valley: '#5f9147', mtnH: 1150, snowline: 60 },
  zones: ZONES,
  build(B) {
    const rnd = mulberry(this.seed);
    const R = (a, b) => a + (b - a) * rnd();
    const pickW = (list) => { let s = 0; for (const [, w] of list) s += w; let x = rnd() * s; for (const [f, w] of list) { if ((x -= w) <= 0) return f; } return list[0][0]; };
    let ring = 15, zi = 0;
    const Z = () => ZONES[zi];
    // turn toward a counter-clockwise circle of radius `ring` around the middle
    const steer = (jit = 9) => {
      const p = B.P, rho = Math.hypot(p.x, p.z) || 1;
      const tx = -p.z / rho, tz = p.x / rho, ux = p.x / rho, uz = p.z / rho;
      const k = clamp((rho - ring) / 7, -1, 1) * 0.85;
      const want = Math.atan2(tx - ux * k, -(tz - uz * k)) * 180 / Math.PI;
      return clamp(wrapDeg(want - B.hd * 180 / Math.PI) + (rnd() - 0.5) * 2 * jit, -40, 40);
    };
    const T = (o) => ({ turn: steer(), ...o });
    const gems = (n, h) => { if (rnd() < 0.35) B.trail(n, h); };
    // height above the lower turn of the spiral, at the current point and a little ahead:
    // when it gets tight, the next move has to climb
    const clearance = () => {
      let best = Infinity;
      const n = B.pieces.length - 8;
      for (let k = 0; k <= 2; k++) {
        const fx = B.P.x + Math.sin(B.hd) * 6 * k, fz = B.P.z - Math.cos(B.hd) * 6 * k;
        for (let i = 1; i < n; i++) {
          const q = B.pieces[i];
          if (q.branch) continue;
          const sz = q.r ? q.r : Math.max(q.w || 0, q.d || 0) / 2;
          if (Math.hypot(q.c.x - fx, q.c.z - fz) > sz + 5) continue;
          const dy = B.P.y - q.top;
          if (dy > -3 && dy < best) best = dy;
        }
      }
      return best;
    };

    // ---------- moves ----------
    const hop = (d) => { B.plat(T({ w: R(3.2, 4.6), d: R(3.2, 4.6), gap: R(2.0, 2.6 + d * 0.8), rise: R(0.5, 1.3) })); gems(2, 1.2); };
    const pillarHop = (d) => { B.pillar(T({ r: R(1.9 - d * 0.6, 2.2 - d * 0.6), gap: R(2.4, 3.0 + d * 0.6), rise: R(0.4, 1.1) })); gems(2, 1.3); };
    const tallStep = () => { B.plat(T({ w: R(3.4, 4.2), d: R(3.4, 4.2), gap: R(1.4, 1.9), rise: R(2.2, 2.6) })); gems(2, 1.8); };
    const longJump = () => { B.plat(T({ w: R(3.4, 4.4), d: R(3.6, 4.6), gap: R(4.6, 5.4), rise: R(-0.6, 0.2) })).trail(2, 1.6); };
    const stairs = (style) => {
      const n = 3 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) B.plat({ turn: steer(4), w: R(2.6, 3.2), d: R(2.6, 3.2), th: style === 'hay' ? 1.1 : 1.4, style, under: style === 'hay' ? 0 : undefined, gap: R(0.9, 1.3), rise: R(1.1, 1.4) });
      B.row(1);
    };
    const bridgeUp = () => {
      B.plat(T({ w: R(4.5, 5.5), d: R(4.5, 5.5), gap: R(2.0, 2.4), rise: R(0.4, 0.9) })).trees(1);
      B.bridge({ turn: steer(4), len: R(7, 10), w: R(1.5, 1.9), up: R(1.4, 2.2) }).row(2);
      B.plat({ turn: steer(4), w: R(4.0, 5.0), d: R(4.0, 5.0), gap: 0 });
    };
    const logWalk = (d) => {
      B.log(T({ len: R(6, 9), r: R(0.6 - d * 0.18, 0.66 - d * 0.18), gap: R(1.6, 2.2), rise: R(0.3, 0.8) })).row(2);
      B.plat(T({ w: R(3.6, 4.4), d: R(3.6, 4.4), gap: R(1.4, 2.0), rise: R(0.2, 0.7) }));
    };
    const beamWalk = () => {
      B.plat(T({ w: R(0.8, 1.0), d: R(6, 8), th: 0.4, style: 'wood', under: 0, gap: R(1.6, 2.0), rise: R(0.3, 0.7) })).row(2);
      B.plat(T({ w: R(3.6, 4.4), d: R(3.6, 4.4), gap: R(1.4, 2.0), rise: R(0.2, 0.6) }));
    };
    const padUp = () => {
      B.plat(T({ w: 4.6, d: 4.6, gap: R(2.0, 2.4), rise: R(0.4, 0.8) })).pad({ power: 18 }).hint('bounce');
      B.plat(T({ w: R(4.0, 4.8), d: R(4.0, 4.8), gap: R(1.2, 1.6), rise: R(4.2, 4.8) })); gems(3, 2.5);
    };
    const windUp = () => {
      const h = R(9.5, 12.5);
      B.plat(T({ w: 7, d: 7, gap: R(2.0, 2.4), rise: R(0.3, 0.7) })).wind({ z: 1.4, r: 1.4, height: h }).hint('wind');
      B.plat({ turn: steer(3), w: R(4.6, 5.4), d: R(4.6, 5.4), gap: 1.0, rise: h - 0.7 });
    };
    const liftUp = () => {
      B.plat(T({ w: R(4.2, 5), d: R(4.2, 5), gap: R(2.0, 2.4), rise: R(0.3, 0.8) })).hint('lift');
      B.mover({ turn: steer(4), w: 3.2, d: 3.2, gap: 2.0, axis: 'up', travel: R(7.5, 9.5), period: R(6, 7) });
      B.plat({ turn: steer(4), w: R(4.2, 5), d: R(4.2, 5), gap: 2.0, rise: 0.3 });
    };
    const moverFwd = (style) => {
      B.plat(T({ w: R(4.2, 5), d: R(4.2, 5), gap: R(2.0, 2.4), rise: R(0.3, 0.8) })).hint('mover');
      B.mover({ turn: steer(3), w: 3.4, d: 3.4, gap: 2.0, travel: R(6, 8), period: R(4.6, 5.6), style });
      B.plat({ turn: steer(3), w: R(4.2, 5), d: R(4.2, 5), gap: 2.0, rise: R(0.2, 0.5) });
    };
    const moverSide = (style) => {
      B.plat(T({ w: R(4.2, 5), d: R(4.2, 5), gap: R(2.0, 2.4), rise: R(0.3, 0.8) }));
      B.mover({ turn: steer(3), w: 3.2, d: 3.2, gap: 2.3, axis: 'side', travel: R(5, 6.5), period: R(4.2, 5), style });
      B.plat({ turn: steer(3), w: R(4.2, 5), d: R(4.2, 5), gap: 2.3, rise: R(0.2, 0.5) });
    };
    const spinnerHop = (d, style) => {
      B.spinner(T({ r: R(3.4, 4.0), gap: R(2.2, 2.6), rise: R(0.3, 0.8), speed: (rnd() < 0.5 ? -1 : 1) * R(0.6, 0.8 + d * 0.4), style })).ring(6, 2.4).hint('spinner');
      B.plat(T({ w: R(3.8, 4.6), d: R(3.8, 4.6), gap: R(2.2, 2.6), rise: R(0.3, 0.8) }));
    };
    const crumbleChain = (d, style) => {
      const n = 2 + Math.floor(rnd() * 2);
      B.hint('crumble');
      for (let i = 0; i < n; i++) B.crumble(T({ w: 3, d: 3, gap: R(2.2, 2.6), rise: R(0.3, 0.8), style }));
      B.plat(T({ w: R(3.8, 4.6), d: R(3.8, 4.6), gap: R(2.2, 2.6), rise: R(0.3, 0.7) }));
    };
    const sweeperPlat = (d) => { B.plat(T({ w: R(6, 7), d: R(7, 8), gap: R(2.0, 2.4), rise: R(0.3, 0.8) })).sweeper({ len: R(5.4, 6.2), speed: (rnd() < 0.5 ? -1 : 1) * R(1.3, 1.5 + d * 0.5) }).hint('sweeper'); };
    const beetlePlat = (d, style) => { B.plat(T({ w: R(4.6, 5.4), d: R(8, 9.5), gap: R(2.0, 2.4), rise: R(0.3, 0.8), style })).beetle({ span: 3, speed: R(1.3, 1.6 + d * 0.4) }).hint('stomp'); };
    const spikePlat = () => { B.plat(T({ w: R(4.6, 5.4), d: R(8, 9), gap: R(2.0, 2.4), rise: R(0.3, 0.8) })).spikes({ z: 0, d: 1.0 }).hint('spikes'); };
    const iceRun = () => { B.plat(T({ w: R(4.4, 5.2), d: R(9, 11), gap: R(2.0, 2.4), rise: R(0.3, 0.7), style: 'ice' })).row(2).hint('ice'); };
    const rampUp = () => { B.ramp(T({ w: R(3.8, 4.4), len: R(7, 9), up: R(2.6, 3.4), gap: R(2.0, 2.4), rise: R(0.2, 0.6) })); B.plat({ turn: steer(3), w: R(4.2, 5), d: R(4.2, 5), gap: 0 }); };
    const cloudHop = (d) => { B.cloud(T({ r: R(2.7 - d * 0.4, 3.3 - d * 0.4), gap: R(2.4, 3.0 + d * 0.6), rise: R(0.4, 1.2) })); gems(2, 1.4); };
    const cloudLong = () => { B.cloud(T({ r: R(2.8, 3.3), gap: R(4.8, 5.6), rise: R(-0.5, 0.2) })).trail(2, 1.7); };

    // moves that gain a lot of height, per part
    const UP = [
      [[tallStep, 3], [padUp, 2], [() => stairs('hay'), 2]],
      [[tallStep, 3], [liftUp, 2], [() => stairs('rock'), 2], [rampUp, 1]],
      [[windUp, 3], [tallStep, 2], [() => stairs('rock'), 1]],
      [[windUp, 2], [padUp, 2], [tallStep, 2]],
      [[tallStep, 3], [() => stairs('rock'), 2], [padUp, 1]],
    ];
    const MOVES = [
      // Alpweide
      [[hop, 3], [() => stairs('hay'), 2], [bridgeUp, 2], [logWalk, 2], [padUp, 2], [tallStep, 2], [() => moverFwd('wood'), 1], [(d) => beetlePlat(d), 1], [longJump, 1]],
      // Felsband
      [[pillarHop, 3], [(d) => spinnerHop(d, 'stone'), 2], [(d) => crumbleChain(d, 'sand'), 2], [sweeperPlat, 2], [liftUp, 2], [tallStep, 2], [rampUp, 1], [spikePlat, 1], [longJump, 1], [() => stairs('rock'), 1]],
      // Gletscher
      [[iceRun, 2], [windUp, 2], [(d) => crumbleChain(d, 'ice'), 2], [(d) => beetlePlat(d, 'ice'), 1], [() => moverSide('ice'), 2], [pillarHop, 2], [tallStep, 2], [(d) => spinnerHop(d, 'snow'), 1], [logWalk, 1]],
      // Wolkenmeer
      [[cloudHop, 4], [cloudLong, 2], [windUp, 2], [() => moverFwd('wood'), 1], [() => moverSide('wood'), 1], [padUp, 2], [beamWalk, 2], [tallStep, 1]],
      // Himmelsgrat
      [[pillarHop, 3], [logWalk, 2], [beamWalk, 2], [sweeperPlat, 2], [(d) => crumbleChain(d, 'sand'), 2], [tallStep, 2], [(d) => spinnerHop(d, 'stone'), 1], [longJump, 1]],
    ];

    // a hidden edelweiss: a small rock off the path on the outer side, back by falling or jumping
    const edelHere = () => {
      const L = B.last, rx = Math.cos(L.hd), rz = Math.sin(L.hd);
      const s = rx * L.c.x + rz * L.c.z > 0 ? 1 : -1;
      B.branch(() => { B.fromSide(s, 0); B.pillar({ r: R(1.1, 1.3), gap: R(3.6, 4.6), rise: R(0.6, 1.6), under: 3 }).edel(); });
    };

    // the rest stops between the parts: big, with a fireplace flag for the easy mode
    const rest = (z, first) => {
      if (!first) B.plat(T({ w: 8, d: 8, gap: R(2.0, 2.4), rise: R(0.4, 0.8), style: z.style === 'cloud' ? 'cloud' : z.style === 'snow' ? 'snow' : z.style })).cp().ring(6, 2.6);
      B.zone({ name: z.name, sub: z.sub, music: z.music, style: z.style });
      if (!first && (z.style === 'grass' || z.style === 'snow')) B.trees(2);
    };

    // ---------- the meadow island ----------
    B.start(0, 0, 22, 0);
    // Murmeli starts on the outer meadow, the hay bales and the whole climb in front of it
    const clear = { avoid: [[13, -8, 4], [11.5, -15, 6], [7, -12, 4]] };
    B.pillar({ r: 22, th: 2, under: 14, style: 'grass' }).trees(7, { rmin: 0.12, rmax: 0.32, ...clear }).trees(12, { rmin: 0.88, rmax: 0.96, ...clear }).boulders(6).hint('move', 24);
    B.spawn(13, 8);
    B.spawnYaw = 2.94;
    rest(ZONES[0], true);
    // opening: hay bales, a double-jump step, the first bridge, the hut
    B.P.set(ring, 0, -1);
    B.hd = Math.PI;
    B.plat({ w: 3, d: 3, th: 1.1, style: 'hay', under: 0, gap: 1.2, rise: 1.1 }).hint('jump');
    B.plat({ turn: steer(0), w: 3, d: 3, th: 1.1, style: 'hay', under: 0, gap: 1.0, rise: 1.2 });
    B.plat({ turn: steer(0), w: 3, d: 3, th: 1.1, style: 'hay', under: 0, gap: 1.0, rise: 1.2 }).gem(0, 0.9, 0);
    B.plat({ turn: steer(0), w: 5, d: 5, gap: 2.0, rise: 0.6 }).trees(1).hint('double');
    B.plat({ turn: steer(0), w: 4, d: 4, gap: 1.6, rise: 2.4 }).trail(2, 1.8);
    B.bridge({ turn: steer(0), len: 8, w: 1.9, up: 1.5 }).row(3);
    B.plat({ turn: steer(0), w: 5.5, d: 5.5, gap: 0 }).boulders(1).hint('dash');
    B.pillar({ turn: steer(0), r: 1.7, gap: 5.4, rise: 0 }).trail(3, 1.6);
    B.log({ turn: steer(0), len: 7, gap: 1.8, rise: 0.4 }).row(3).hint('log');
    B.plat({ turn: steer(0), w: 4.6, d: 4.6, gap: 1.8, rise: 0.6 }).pad({ power: 18 }).hint('bounce');
    B.plat({ turn: steer(0), w: 4.5, d: 4.5, gap: 1.4, rise: 4.4 }).trees(1).trail(3, 2.5);
    B.chalet({ turn: steer(0), gap: 2.2, rise: 0.5 }).hint('chalet', 5);
    B.plat({ turn: steer(0), w: 4, d: 4, gap: 2.0, rise: 0.4 });

    // ---------- the five parts ----------
    for (zi = 0; zi < ZONES.length; zi++) {
      const z = Z(), end = zi + 1 < ZONES.length ? ZONES[zi + 1].y : SUMMIT - 12;
      ring = z.ring;
      if (zi > 0) rest(z, false);
      const start = B.pieces.length;
      let edelAt = -1, last = null;
      while (B.P.y < end) {
        const d = clamp(B.P.y / SUMMIT, 0, 1);
        let f;
        const tight = clearance() < 13;
        do { f = pickW(tight ? UP[zi] : MOVES[zi]); } while (f === last && !tight);
        last = f;
        f(d);
        if (edelAt < 0 && B.P.y > z.y + (end - z.y) * 0.45 && ['plat', 'pillar', 'cloud'].includes(B.last.kind)) { edelAt = B.pieces.length; edelHere(); }
        if (B.pieces.length - start > 120) break;
      }
    }

    // ---------- the summit ----------
    B.plat(T({ w: 6, d: 6, gap: 2.2, rise: 0.6, style: 'snow' })).ring(6, 2.2);
    B.ramp({ turn: steer(2), w: 4, len: 8, up: 3.2, style: 'snow' });
    B.plat({ turn: steer(2), w: 9, d: 9, gap: 0, style: 'snow' }).goal(0, 0.5).ring(8, 3);
  },
};

export const LEVELS = [CLIMB];
export const byLevel = () => CLIMB;
