// The 60 cars of Overdrive X: ten invented makes, five classes. Pure data plus the formulas
// that turn stars and upgrade levels into performance, rank, costs and fuel.
import { clamp, lerp } from '../util.js';

export const BRANDS = {
  kazuma: { name: 'Kazuma', letter: 'K', color: '#c8102e', land: 'Japan' },
  brennan: { name: 'Brennan', letter: 'B', color: '#1d3557', land: 'USA' },
  vex: { name: 'Vex', letter: 'X', color: '#2456ff', land: 'Frankreich' },
  valkor: { name: 'Valkor', letter: 'V', color: '#3a3f47', land: 'Deutschland' },
  halden: { name: 'Halden', letter: 'H', color: '#1f5c3a', land: 'England' },
  lumen: { name: 'Lumen', letter: 'L', color: '#00a6c8', land: 'China' },
  nordvik: { name: 'Nordvik', letter: 'N', color: '#5aa9e6', land: 'Schweden' },
  strale: { name: 'Strale', letter: 'S', color: '#b8121a', land: 'Italien' },
  aurex: { name: 'Aurex', letter: 'A', color: '#b8922e', land: 'Italien' },
  orion: { name: 'Orion', letter: 'O', color: '#00b3a4', land: 'Monaco' },
};

export const CLASSES = ['D', 'C', 'B', 'A', 'S'];
export const CLASS_COLORS = { D: '#9aa4b2', C: '#45c46a', B: '#3a8dff', A: '#b05bff', S: '#ff9f1c' };
// max-level ranges per class: top speed km/h, 0-100 km/h s, handling %, nitro speed bonus km/h
const RANGE = {
  D: { top: [282, 312], acc: [3.45, 3.0], han: [62, 80], nit: [42, 52] },
  C: { top: [306, 334], acc: [3.12, 2.78], han: [66, 84], nit: [46, 56] },
  B: { top: [328, 358], acc: [2.9, 2.58], han: [70, 88], nit: [48, 60] },
  A: { top: [352, 388], acc: [2.68, 2.34], han: [74, 91], nit: [52, 64] },
  S: { top: [382, 428], acc: [2.45, 2.04], han: [78, 95], nit: [56, 70] },
};

// [id, brand, model, class, maxStars, archetype, tier 0..1, bias top/acc/han, colour, extras]
const RAW = [
  // ---------------- D ----------------
  ['kz-raijin', 'kazuma', 'Raijin', 'D', 3, 'sport', 0.1, [0, 0.2, 0.3], '#c8102e', { wing: 'wing', lights: 'slim', tail: 'split', engine: 'i4t', rim: 1 }],
  ['vx-rallye', 'vex', 'Rallye R', 'D', 3, 'rally', 0.15, [-0.2, 0.4, 0.4], '#2456ff', { wing: 'wing', lights: 'round', tail: 'split', engine: 'i4t', rim: 3 }],
  ['br-bison', 'brennan', 'Bison V8', 'D', 3, 'muscle', 0.2, [0.4, 0.1, -0.4], '#f2a900', { wing: 'duck', lights: 'quad', tail: 'bar', engine: 'v8', rim: 2 }],
  ['lu-photon', 'lumen', 'Photon', 'D', 3, 'ev', 0.25, [-0.2, 0.6, 0.1], '#e8f4f8', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['vk-glut', 'valkor', 'Glut', 'D', 3, 'sport', 0.35, [0.1, 0.1, 0.2], '#3a3f47', { wing: 'lip', lights: 'slim', tail: 'bar', engine: 'f6', rim: 0 }],
  ['kz-tsurugi', 'kazuma', 'Tsurugi', 'D', 4, 'sport', 0.45, [0, 0.2, 0.3], '#ffffff', { wing: 'big', lights: 'slim', tail: 'round', engine: 'i4t', rim: 5 }],
  ['vx-sprint', 'vex', 'Sprint GT', 'D', 3, 'rally', 0.5, [0, 0.3, 0.3], '#ffcc29', { wing: 'wing', lights: 'split', tail: 'split', engine: 'i4t', rim: 3 }],
  ['br-outlaw', 'brennan', 'Outlaw', 'D', 4, 'muscle', 0.55, [0.5, 0.2, -0.5], '#14213d', { wing: 'duck', lights: 'round', tail: 'bar', engine: 'v8', rim: 2, twoTone: '#111111' }],
  ['ha-wexford', 'halden', 'Wexford', 'D', 3, 'retro', 0.6, [0.1, -0.1, 0.3], '#1f5c3a', { wing: 'none', lights: 'round', tail: 'round', engine: 'f6', rim: 6 }],
  ['vk-falke', 'valkor', 'Falke R', 'D', 4, 'gt', 0.7, [0.2, 0, 0.1], '#9aa4b2', { wing: 'lip', lights: 'slim', tail: 'bar', engine: 'v6t', rim: 0 }],
  ['lu-halo', 'lumen', 'Halo', 'D', 4, 'ev', 0.8, [0, 0.5, 0.2], '#00a6c8', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['kz-senka', 'kazuma', 'Senka', 'D', 5, 'rally', 0.92, [0, 0.3, 0.5], '#ff6b00', { wing: 'big', lights: 'split', tail: 'split', engine: 'i4t', rim: 3 }],
  // ---------------- C ----------------
  ['br-thunder', 'brennan', 'Thunderhead', 'C', 3, 'muscle', 0.1, [0.5, 0.2, -0.5], '#7b0d1e', { wing: 'duck', lights: 'quad', tail: 'bar', engine: 'v8', rim: 2 }],
  ['kz-kitsune', 'kazuma', 'Kitsune', 'C', 3, 'sport', 0.15, [0, 0.2, 0.4], '#f4f4f4', { wing: 'big', lights: 'slim', tail: 'round', engine: 'i4t', rim: 5, twoTone: '#c8102e' }],
  ['vk-brandung', 'valkor', 'Brandung', 'C', 3, 'gt', 0.2, [0.2, 0, 0.2], '#264653', { wing: 'lip', lights: 'slim', tail: 'bar', engine: 'v8', rim: 0 }],
  ['ha-ashcombe', 'halden', 'Ashcombe', 'C', 3, 'gt', 0.3, [0.3, -0.1, 0.2], '#4a5568', { wing: 'none', lights: 'split', tail: 'c', engine: 'v12', rim: 6 }],
  ['vx-gravel', 'vex', 'Gravel X', 'C', 4, 'rally', 0.35, [-0.2, 0.5, 0.5], '#2a9d8f', { wing: 'big', lights: 'round', tail: 'split', engine: 'i4t', rim: 3 }],
  ['lu-prism', 'lumen', 'Prism', 'C', 3, 'ev', 0.4, [0, 0.6, 0.1], '#8d99ae', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['st-cobalto', 'strale', 'Cobalto', 'C', 4, 'retro', 0.5, [0.3, 0, 0.2], '#0047ab', { wing: 'duck', lights: 'round', tail: 'round', engine: 'v12', rim: 6 }],
  ['nv-fjord', 'nordvik', 'Fjord', 'C', 4, 'ev', 0.55, [0, 0.6, 0.2], '#5aa9e6', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['kz-akatsuki', 'kazuma', 'Akatsuki', 'C', 4, 'super', 0.65, [0.2, 0.2, 0.2], '#ff4d6d', { wing: 'wing', lights: 'slim', tail: 'split', engine: 'v6t', rim: 1 }],
  ['br-stampede', 'brennan', 'Stampede', 'C', 4, 'muscle', 0.72, [0.6, 0.3, -0.4], '#2b2d42', { wing: 'wing', lights: 'quad', tail: 'bar', engine: 'v8', rim: 2, twoTone: '#ef233c' }],
  ['vk-nordwand', 'valkor', 'Nordwand', 'C', 5, 'gt', 0.82, [0.3, 0.1, 0.3], '#e5e5e5', { wing: 'lip', lights: 'slim', tail: 'bar', engine: 'f6', rim: 0 }],
  ['ha-merrow', 'halden', 'Merrow', 'C', 5, 'gt', 0.92, [0.4, 0, 0.3], '#0b3d2e', { wing: 'duck', lights: 'split', tail: 'c', engine: 'v12', rim: 6 }],
  // ---------------- B ----------------
  ['st-furia', 'strale', 'Furia', 'B', 3, 'super', 0.1, [0.3, 0.2, 0.1], '#d00000', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v10', rim: 1 }],
  ['vk-stahl', 'valkor', 'Stahl RS', 'B', 3, 'gt', 0.15, [0.1, 0.2, 0.5], '#6c757d', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'f6', rim: 0 }],
  ['kz-ryusei', 'kazuma', 'Ryusei', 'B', 4, 'super', 0.25, [0.2, 0.2, 0.3], '#7209b7', { wing: 'wing', lights: 'slim', tail: 'split', engine: 'v6t', rim: 5 }],
  ['br-ironside', 'brennan', 'Ironside', 'B', 3, 'muscle', 0.3, [0.7, 0.3, -0.5], '#111111', { wing: 'wing', lights: 'quad', tail: 'bar', engine: 'v8', rim: 2 }],
  ['ha-greyfell', 'halden', 'Greyfell', 'B', 4, 'gt', 0.35, [0.4, 0, 0.3], '#adb5bd', { wing: 'lip', lights: 'split', tail: 'c', engine: 'v12', rim: 6 }],
  ['nv-nordlys', 'nordvik', 'Nordlys', 'B', 4, 'ev', 0.45, [0, 0.7, 0.2], '#e0fbfc', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['lu-spectra', 'lumen', 'Spectra', 'B', 4, 'ev', 0.5, [0.1, 0.6, 0.1], '#3a0ca3', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['au-ombra', 'aurex', 'Ombra', 'B', 4, 'super', 0.6, [0.3, 0.1, 0.2], '#1b1b1e', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v8', rim: 1, twoTone: '#b8922e' }],
  ['vx-typhon', 'vex', 'Typhon', 'B', 5, 'rally', 0.68, [-0.1, 0.5, 0.6], '#ffbe0b', { wing: 'big', lights: 'split', tail: 'split', engine: 'v6t', rim: 3 }],
  ['or-vela', 'orion', 'Vela', 'B', 4, 'proto', 0.75, [0.3, 0.2, 0.4], '#00b3a4', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'v6t', rim: 7 }],
  ['st-saetta', 'strale', 'Saetta', 'B', 5, 'super', 0.85, [0.4, 0.2, 0.2], '#fb5607', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v10', rim: 1 }],
  ['kz-ginga', 'kazuma', 'Ginga', 'B', 5, 'super', 0.95, [0.3, 0.3, 0.3], '#4cc9f0', { wing: 'big', lights: 'slim', tail: 'split', engine: 'v6t', rim: 5 }],
  // ---------------- A ----------------
  ['au-fulmine', 'aurex', 'Fulmine', 'A', 4, 'hyper', 0.1, [0.4, 0.1, 0.1], '#ffd60a', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v12', rim: 1 }],
  ['st-tempesta', 'strale', 'Tempesta', 'A', 4, 'super', 0.15, [0.3, 0.2, 0.3], '#38b000', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v10', rim: 1 }],
  ['vk-orkan', 'valkor', 'Orkan', 'A', 4, 'gt', 0.2, [0.4, 0.1, 0.3], '#023047', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'v8', rim: 0 }],
  ['nv-isbjorn', 'nordvik', 'Isbjørn', 'A', 4, 'ev', 0.3, [0.2, 0.8, 0.1], '#f8f9fa', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['ha-thornbury', 'halden', 'Thornbury', 'A', 4, 'super', 0.35, [0.4, 0, 0.3], '#14532d', { wing: 'lip', lights: 'split', tail: 'c', engine: 'v12', rim: 6 }],
  ['kz-kaminari', 'kazuma', 'Kaminari', 'A', 5, 'super', 0.45, [0.2, 0.3, 0.4], '#f72585', { wing: 'big', lights: 'slim', tail: 'split', engine: 'v6t', rim: 5 }],
  ['br-goliath', 'brennan', 'Goliath', 'A', 4, 'muscle', 0.5, [0.8, 0.4, -0.5], '#e63946', { wing: 'wing', lights: 'quad', tail: 'bar', engine: 'v8', rim: 2, twoTone: '#111111' }],
  ['lu-quanta', 'lumen', 'Quanta', 'A', 5, 'ev', 0.6, [0.2, 0.8, 0.2], '#480ca8', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['or-zenit', 'orion', 'Zenit X', 'A', 5, 'proto', 0.7, [0.3, 0.2, 0.5], '#ff7b00', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'v6t', rim: 7 }],
  ['au-vortice', 'aurex', 'Vortice', 'A', 5, 'hyper', 0.8, [0.5, 0.2, 0.2], '#03045e', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v12', rim: 1 }],
  ['st-meteora', 'strale', 'Meteora', 'A', 5, 'super', 0.88, [0.4, 0.3, 0.3], '#ffffff', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v10', rim: 1, twoTone: '#b8121a' }],
  ['nv-polar', 'nordvik', 'Polarstjärna', 'A', 6, 'hyper', 0.96, [0.3, 0.8, 0.2], '#90e0ef', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  // ---------------- S ----------------
  ['au-supremo', 'aurex', 'Supremo', 'S', 5, 'hyper', 0.1, [0.4, 0.1, 0.2], '#b8922e', { wing: 'wing', lights: 'y', tail: 'y', engine: 'v12', rim: 1 }],
  ['or-quasar', 'orion', 'Quasar LM', 'S', 5, 'proto', 0.15, [0.3, 0.2, 0.6], '#0077b6', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'v8', rim: 7 }],
  ['nv-ragnar', 'nordvik', 'Ragnar', 'S', 5, 'hyper', 0.25, [0.3, 0.9, 0.1], '#2b2d42', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4 }],
  ['st-inferno', 'strale', 'Inferno', 'S', 5, 'super', 0.3, [0.5, 0.2, 0.3], '#ff0000', { wing: 'big', lights: 'y', tail: 'y', engine: 'v12', rim: 1 }],
  ['vk-titanis', 'valkor', 'Titanis', 'S', 5, 'hyper', 0.4, [0.5, 0.2, 0.3], '#495057', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'w16', rim: 0 }],
  ['kz-susanoo', 'kazuma', 'Susanoo', 'S', 5, 'super', 0.45, [0.3, 0.3, 0.6], '#3c096c', { wing: 'big', lights: 'slim', tail: 'split', engine: 'v6t', rim: 5 }],
  ['ha-paragon', 'halden', 'Paragon', 'S', 5, 'hyper', 0.55, [0.6, 0.1, 0.3], '#0b3d2e', { wing: 'wing', lights: 'split', tail: 'c', engine: 'v12', rim: 6 }],
  ['lu-singular', 'lumen', 'Singularity', 'S', 6, 'ev', 0.6, [0.4, 1.0, 0.2], '#f1faee', { wing: 'lip', lights: 'bar', tail: 'bar', engine: 'ev', rim: 4, twoTone: '#111111' }],
  ['au-fenice', 'aurex', 'Fenice', 'S', 6, 'hyper', 0.7, [0.6, 0.3, 0.2], '#e85d04', { wing: 'big', lights: 'y', tail: 'y', engine: 'v12', rim: 1 }],
  ['br-annihil', 'brennan', 'Annihilator', 'S', 5, 'muscle', 0.75, [1.0, 0.4, -0.4], '#0a0a0a', { wing: 'big', lights: 'quad', tail: 'bar', engine: 'v8', rim: 2, twoTone: '#ffd60a' }],
  ['or-pulsar', 'orion', 'Pulsar', 'S', 6, 'proto', 0.85, [0.5, 0.3, 0.6], '#06d6a0', { wing: 'big', lights: 'slim', tail: 'bar', engine: 'v10', rim: 7 }],
  ['or-x1', 'orion', 'X1 Overdrive', 'S', 6, 'hyper', 1.0, [0.6, 0.5, 0.5], '#ff3b1f', { wing: 'big', lights: 'y', tail: 'bar', engine: 'w16', rim: 7, twoTone: '#111111' }],
];

// body shape defaults per archetype (metres); the model builder reads these
// heights are fractions of the roof height H
export const ARCH = {
  sport: { L: 4.45, W: 1.9, H: 1.27, wb: 0.585, fo: 0.2, rw: 0.34, tw: 0.27, noseH: 0.47, hoodH: 0.71, deckH: 0.76, tailH: 0.74, cabF: 0.62, cabR: 0.22, roofF: 0.5, roofR: 0.32, cabW: 0.74, sq: 3.4, clear: 0.12, mid: false },
  rally: { L: 4.25, W: 1.92, H: 1.42, wb: 0.6, fo: 0.19, rw: 0.35, tw: 0.27, noseH: 0.48, hoodH: 0.66, deckH: 0.72, tailH: 0.7, cabF: 0.64, cabR: 0.07, roofF: 0.52, roofR: 0.12, cabW: 0.8, sq: 3.8, clear: 0.16, mid: false, hatch: true },
  muscle: { L: 4.85, W: 1.96, H: 1.33, wb: 0.6, fo: 0.18, rw: 0.36, tw: 0.3, noseH: 0.56, hoodH: 0.7, deckH: 0.71, tailH: 0.69, cabF: 0.54, cabR: 0.2, roofF: 0.44, roofR: 0.3, cabW: 0.76, sq: 4.4, clear: 0.13, mid: false, scoop: true },
  gt: { L: 4.72, W: 1.96, H: 1.26, wb: 0.6, fo: 0.18, rw: 0.36, tw: 0.29, noseH: 0.48, hoodH: 0.68, deckH: 0.73, tailH: 0.72, cabF: 0.55, cabR: 0.16, roofF: 0.44, roofR: 0.27, cabW: 0.72, sq: 3.2, clear: 0.11, mid: false },
  super: { L: 4.6, W: 2.03, H: 1.14, wb: 0.585, fo: 0.21, rw: 0.36, tw: 0.31, noseH: 0.4, hoodH: 0.63, deckH: 0.82, tailH: 0.82, cabF: 0.68, cabR: 0.3, roofF: 0.57, roofR: 0.42, cabW: 0.68, sq: 3.6, clear: 0.1, mid: true, intakes: true },
  hyper: { L: 4.75, W: 2.06, H: 1.12, wb: 0.585, fo: 0.21, rw: 0.37, tw: 0.33, noseH: 0.38, hoodH: 0.62, deckH: 0.8, tailH: 0.8, cabF: 0.69, cabR: 0.3, roofF: 0.58, roofR: 0.43, cabW: 0.64, sq: 3.0, clear: 0.1, mid: true, intakes: true },
  ev: { L: 4.65, W: 2.0, H: 1.18, wb: 0.6, fo: 0.2, rw: 0.36, tw: 0.3, noseH: 0.44, hoodH: 0.64, deckH: 0.74, tailH: 0.74, cabF: 0.65, cabR: 0.18, roofF: 0.53, roofR: 0.31, cabW: 0.7, sq: 2.9, clear: 0.11, mid: false },
  proto: { L: 4.9, W: 2.0, H: 1.07, wb: 0.6, fo: 0.22, rw: 0.36, tw: 0.32, noseH: 0.36, hoodH: 0.56, deckH: 0.78, tailH: 0.78, cabF: 0.63, cabR: 0.38, roofF: 0.56, roofR: 0.46, cabW: 0.54, sq: 2.8, clear: 0.08, mid: true, fin: true, intakes: true },
  retro: { L: 4.35, W: 1.82, H: 1.2, wb: 0.57, fo: 0.21, rw: 0.33, tw: 0.25, noseH: 0.55, hoodH: 0.7, deckH: 0.72, tailH: 0.68, cabF: 0.57, cabR: 0.22, roofF: 0.47, roofR: 0.32, cabW: 0.72, sq: 2.6, clear: 0.12, mid: false },
};

export const CARS = RAW.map(([id, brand, model, cls, stars, arch, tier, bias, color, x]) => {
  const R = RANGE[cls];
  const t = (b) => clamp(tier * 0.75 + 0.12 + b * 0.18, 0, 1);
  const max = {
    top: Math.round(lerp(R.top[0], R.top[1], t(bias[0]))),
    acc: +lerp(R.acc[0], R.acc[1], t(bias[1])).toFixed(2),
    han: Math.round(lerp(R.han[0], R.han[1], t(bias[2]))),
  };
  max.nit = max.top + Math.round(lerp(R.nit[0], R.nit[1], t(0)));
  const base = { top: Math.round(max.top * 0.875), acc: +(max.acc * 1.19).toFixed(2), han: max.han - 13, nit: Math.round(max.nit * 0.875) };
  const mass = { muscle: 1650, gt: 1550, rally: 1350, sport: 1350, super: 1400, hyper: 1450, ev: 1900, proto: 1100, retro: 1250 }[arch];
  return { id, brand, make: BRANDS[brand].name, model, name: `${BRANDS[brand].name} ${model}`, cls, stars, arch, tier, color, base, max, mass, ...x };
});
export const carById = (id) => CARS.find((c) => c.id === id) || null;

// ---------- progression formulas ----------
export const MAX_LEVEL = 12; // per stat
export const STAT_KEYS = ['top', 'acc', 'han', 'nit'];
export const STAT_NAMES = { top: 'Höchstgeschw.', acc: 'Beschleunigung', han: 'Handling', nit: 'Nitro' };
// blueprints needed: index 0 unlocks the car (1 star), index k raises it to k+1 stars
export const BP_TABLE = { D: [8, 12, 20, 28, 36, 44], C: [12, 16, 24, 32, 40, 48], B: [16, 20, 28, 36, 44, 52], A: [20, 24, 32, 40, 48, 56], S: [24, 28, 36, 44, 52, 60] };
export const bpFor = (car, stars) => BP_TABLE[car.cls][stars]; // stars owned now -> blueprints for the next
export const UP_BASE = { D: 2200, C: 4200, B: 7800, A: 13500, S: 22000 };
export function upgradeCost(car, level) { return Math.round(UP_BASE[car.cls] * Math.pow(1.24, level) / 50) * 50; }
export function partsFor(level) { return level >= 11 ? 2 : level >= 9 ? 1 : 0; } // import parts for the last levels
// highest upgrade level the current stars allow
export function levelCap(car, stars) { return stars <= 0 ? 0 : Math.round(MAX_LEVEL * stars / car.stars); }

// performance: stars give 40 % of the way from base to max, upgrades 60 %
export function perf(car, own) {
  const stars = Math.max(1, own?.stars || 1), up = own?.up || {};
  const sp = car.stars > 1 ? (stars - 1) / (car.stars - 1) : 1;
  const o = {};
  for (const k of STAT_KEYS) {
    const p = 0.4 * sp + 0.6 * clamp((up[k] || 0) / MAX_LEVEL, 0, 1);
    o[k] = car.base[k] + (car.max[k] - car.base[k]) * p;
  }
  o.rank = rankOf(o);
  return o;
}
export function rankOf(p) {
  return Math.round(Math.max(400, (p.top - 230) * 15 + (3.9 - p.acc) * 900 + (p.han - 50) * 18 + (p.nit - p.top) * 9));
}
export const maxRank = (car) => rankOf(car.max);
export const baseRank = (car) => rankOf(car.base);

// physics numbers from displayed stats
export function physStats(p, car) {
  return {
    vmax: p.top / 3.6,
    vnit: p.nit / 3.6,
    accel: (27.78 / p.acc) * 1.5,
    steer: 0.55 + (p.han / 100) * 0.75,
    grip: 6 + (p.han / 100) * 8,
    mass: car.mass,
  };
}

// fuel: like the original, more stars means a smaller tank, but it refills quickly
export const fuelMax = (car) => ({ 3: 6, 4: 5, 5: 4, 6: 3 })[car.stars] || 5;
export const fuelSecs = (car) => ({ D: 75, C: 100, B: 130, A: 170, S: 220 })[car.cls]; // per unit
export const refuelCost = (car) => ({ D: 400, C: 800, B: 1500, A: 2600, S: 4000 })[car.cls];

export const CAR_COLORS = ['#c8102e', '#ff3b1f', '#ff7b00', '#ffd60a', '#38b000', '#2a9d8f', '#00b3a4', '#4cc9f0', '#2456ff', '#023047', '#7209b7', '#f72585', '#ffffff', '#adb5bd', '#495057', '#111111', '#b8922e', '#7b0d1e'];
export const FINISHES = [['metallic', 'Metallic'], ['pearl', 'Perlmutt'], ['solid', 'Uni'], ['matte', 'Matt'], ['chrome', 'Chrom'], ['candy', 'Candy']];
export const DESIGNS = [[0, 'Pur'], [1, 'Rennstreifen'], [2, 'Seitenpfeil'], [3, 'Startnummer'], [4, 'Splitter'], [6, 'Verlauf']];
export const RIM_STYLES = [[0, '5-Doppelspeichen'], [1, 'Y-Speichen'], [2, 'Tiefbett'], [3, 'Rallye'], [4, 'Aero-Turbine'], [5, '10-Speichen'], [6, 'Kreuzspeichen'], [7, 'Zentralverschluss']];
export const RIM_COLORS = ['#c8ccd2', '#1a1a1d', '#b8922e', '#5c636b', '#c46a3a', '#ffffff', '#c8102e'];
export const CALIPER_COLORS = ['#c8102e', '#ffd60a', '#2456ff', '#111111', '#38b000', '#ff7b00', '#b8922e'];
export function defaultPaint(car) {
  return { color: car.color, finish: car.cls === 'S' ? 'pearl' : 'metallic', design: 0, accent: car.twoTone || '#111111', rim: car.rim ?? 0, rimColor: car.cls === 'S' || car.cls === 'A' ? '#1a1a1d' : '#c8ccd2', caliper: '#c8102e', glow: null, twoTone: car.twoTone || null, number: 7 };
}
