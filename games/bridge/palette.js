// Colours of the landscapes and the times of day, shared by the 2D editor and the 3D world so
// both show the same place.
export const BIOMES = {
  meadow: { name: 'Wiese', grass: '#6fa24b', grass2: '#94bf5c', rock: '#8c8578', rock2: '#6f695f', soil: '#7d5d3e', bed: '#6f6a52', water: '#3f8db5', trees: ['round', 'pine'], density: 0.55, props: ['farm'] },
  river: { name: 'Flusstal', grass: '#5f9a46', grass2: '#86b858', rock: '#857f74', rock2: '#68635a', soil: '#6e5236', bed: '#5c5847', water: '#357fa8', trees: ['round', 'pine', 'poplar'], density: 0.7, props: ['farm'] },
  forest: { name: 'Wald', grass: '#4e8a3d', grass2: '#6da34a', rock: '#7b776d', rock2: '#5d5a52', soil: '#5e4630', bed: '#4f4b3d', water: '#2f7590', trees: ['pine', 'round', 'pine'], density: 1.2, props: [] },
  canyon: { name: 'Schlucht', grass: '#a87c4f', grass2: '#c09a62', rock: '#b06a45', rock2: '#8a4c31', soil: '#9a6a44', bed: '#8a6a4a', water: '#4b8a98', trees: ['shrub', 'pine'], density: 0.2, strata: true, props: [] },
  mountain: { name: 'Gebirge', grass: '#6e9a4e', grass2: '#8fb267', rock: '#8d8a84', rock2: '#6a6863', soil: '#6e5a45', bed: '#6a6658', water: '#4c93b3', trees: ['pine', 'pine'], density: 0.5, snow: 22, props: [] },
  desert: { name: 'Wüste', grass: '#d4b27a', grass2: '#e2c48e', rock: '#c47c4c', rock2: '#9c5a36', soil: '#c9a06a', bed: '#b8925e', water: '#4e9aa6', trees: ['cactus', 'shrub'], density: 0.18, strata: true, props: [] },
  industry: { name: 'Industrie', grass: '#7d8f5a', grass2: '#97a56c', rock: '#8a8780', rock2: '#6b6964', soil: '#6a6156', bed: '#4f4c45', water: '#3d6f7d', trees: ['round'], density: 0.2, concrete: true, props: ['factory'] },
  coast: { name: 'Küste', grass: '#79a254', grass2: '#9fbf6c', rock: '#8e877c', rock2: '#6b655b', soil: '#7a6248', bed: '#c8b88e', water: '#2f86ad', trees: ['pine', 'round'], density: 0.35, sea: true, props: ['lighthouse'] },
  winter: { name: 'Winter', grass: '#e9eef3', grass2: '#ffffff', rock: '#8e939b', rock2: '#6c7179', soil: '#9aa1aa', bed: '#7e8892', water: '#8fb8cf', trees: ['snowpine'], density: 0.6, snow: -99, props: [] },
  castle: { name: 'Burg', grass: '#6b9c48', grass2: '#8ebb5c', rock: '#8a8478', rock2: '#6c665c', soil: '#76583a', bed: '#5a5644', water: '#3d7f8f', trees: ['round', 'pine'], density: 0.45, props: ['castle'] },
};

// sky top and horizon, sun height and direction (degrees), light colours, exposure
export const TIMES = {
  morning: { name: 'Morgen', top: '#6fa8dc', hor: '#f4d9b3', sunEl: 14, sunAz: 115, sun: '#ffd9a8', amb: '#bcd2ec', ground: '#6e6a58', exp: 0.95, fog: '#e8d8c2' },
  noon: { name: 'Mittag', top: '#3f86d6', hor: '#cfe4f6', sunEl: 58, sunAz: 165, sun: '#fff6e8', amb: '#c4dcf5', ground: '#6b6a5c', exp: 0.88, fog: '#cfe2f2' },
  afternoon: { name: 'Nachmittag', top: '#4a8bd2', hor: '#e4ecf0', sunEl: 36, sunAz: 220, sun: '#fff0d6', amb: '#c6d8ec', ground: '#6b675a', exp: 0.9, fog: '#dde6ec' },
  evening: { name: 'Abend', top: '#3d6fb0', hor: '#f7c48b', sunEl: 11, sunAz: 255, sun: '#ffc078', amb: '#b4bfd8', ground: '#5d5650', exp: 0.95, fog: '#ebc9a2' },
  dusk: { name: 'Dämmerung', top: '#28407a', hor: '#e8907a', sunEl: 4, sunAz: 268, sun: '#ff9a6a', amb: '#8f98bd', ground: '#4a4448', exp: 1.05, fog: '#b98f8a' },
};

export const biomeOf = (level) => BIOMES[level.biome] || BIOMES.meadow;
export const timeOf = (level) => TIMES[level.time] || TIMES.noon;

// hex '#rrggbb' -> [r, g, b] 0..1 and back, mixing
export function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
export function mix(a, b, t) { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round((v + (B[i] - v) * t) * 255).toString(16).padStart(2, '0')).join(''); }

// stress colours: green, yellow, orange, red
export function stressColor(u) {
  const stops = [[0, [0.24, 0.78, 0.38]], [0.5, [0.96, 0.84, 0.2]], [0.75, [1, 0.55, 0.15]], [0.95, [0.93, 0.16, 0.12]]];
  if (u <= 0) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (u <= stops[i][0]) { const [t0, a] = stops[i - 1], [t1, b] = stops[i]; const k = (u - t0) / (t1 - t0); return a.map((v, j) => v + (b[j] - v) * k); }
  }
  return stops[stops.length - 1][1];
}
export const stressCss = (u) => { const c = stressColor(u); return `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`; };
