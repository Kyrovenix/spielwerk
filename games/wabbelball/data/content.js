// Cosmetic content: colours and looks of the figures, ball designs and beaches. None of it changes
// the game: every figure has the same two collision circles, every ball the same radius and
// physics, every beach the same field. `unlock` says how an item is earned (see progression.js).

// colours of the figures: base, light and dark tone (light comes from the upper left)
export const COLORS = [
  { id: 'blue', name: 'Blau', base: '#2f7df6', light: '#8cc0ff', dark: '#163f9e', unlock: null },
  { id: 'red', name: 'Rot', base: '#e8433a', light: '#ff9a8a', dark: '#8f1b17', unlock: null },
  { id: 'green', name: 'Grün', base: '#33b25a', light: '#8de69d', dark: '#16602d', unlock: null },
  { id: 'yellow', name: 'Gelb', base: '#f2c230', light: '#fff09a', dark: '#a47600', unlock: null },
  { id: 'orange', name: 'Orange', base: '#f47b25', light: '#ffc07f', dark: '#9b3c00', unlock: null },
  { id: 'violet', name: 'Violett', base: '#8752e0', light: '#c8a8ff', dark: '#42208f', unlock: null },
  { id: 'teal', name: 'Türkis', base: '#16b8b0', light: '#86f0e6', dark: '#05645f', unlock: { level: 3 } },
  { id: 'pink', name: 'Pink', base: '#ea4f9a', light: '#ffa6d1', dark: '#8f1b54', unlock: { level: 5 } },
  { id: 'coral', name: 'Koralle', base: '#ff6f61', light: '#ffb3aa', dark: '#a8302a', unlock: { wins: 3 } },
  { id: 'mint', name: 'Minze', base: '#54d6a0', light: '#b4f7d9', dark: '#1d7a55', unlock: { training: 3 } },
  { id: 'black', name: 'Schwarz', base: '#30343d', light: '#7d8596', dark: '#0d0f14', unlock: { level: 8 } },
  { id: 'white', name: 'Weiss', base: '#e9eef5', light: '#ffffff', dark: '#9aa6b8', unlock: { level: 10 } },
  { id: 'gold', name: 'Gold', base: '#d9a521', light: '#ffe48a', dark: '#7d5500', unlock: { beat: 'hard' } },
  { id: 'silver', name: 'Silber', base: '#a9b4c2', light: '#f3f7fc', dark: '#5b6675', unlock: { level: 15 } },
];

// looks of the figures (material and pattern); all share the same shape for the physics
export const SKINS = [
  { id: 'classic', name: 'Klassisch', desc: 'Glänzendes Gelee in deiner Farbe.', unlock: null },
  { id: 'retro', name: 'Retro', desc: 'Kräftige Kontur und Pixelraster wie auf alten Bildschirmen.', unlock: { level: 4 } },
  { id: 'ice', name: 'Eis', desc: 'Durchscheinendes Eis mit Raureif und feinen Rissen.', unlock: { level: 7 } },
  { id: 'tropical', name: 'Tropisch', desc: 'Hibiskusblüten und Palmblätter.', unlock: { matches: 10 } },
  { id: 'carbon', name: 'Carbon', desc: 'Geflochtene Kohlefaser mit Klarlack.', unlock: { level: 12 } },
  { id: 'lava', name: 'Lava', desc: 'Dunkle Kruste, darunter glüht es.', unlock: { wins: 15 } },
  { id: 'chrome', name: 'Chrom', desc: 'Spiegelnde Oberfläche, die den Strand reflektiert.', unlock: { level: 18 } },
  { id: 'space', name: 'Weltraum', desc: 'Ein Sternenhimmel im Inneren.', unlock: { achievements: 10 } },
  { id: 'robot', name: 'Roboter', desc: 'Verschraubte Platten und LED-Augen.', unlock: { beat: 'expert' } },
  { id: 'gold', name: 'Gold', desc: 'Echtes Strandgold, poliert.', unlock: { level: 30 } },
];

// ball designs: panel colours and an optional finish; physics is the same for every ball
export const BALLS = [
  { id: 'classic', name: 'Klassisch', panels: ['#ffd23a', '#2a6fdb', '#ffffff'], seam: '#26324a', finish: 'matte', unlock: null },
  { id: 'bw', name: 'Schwarz-Weiss', panels: ['#f5f5f2', '#1d2026', '#f5f5f2'], seam: '#555b66', finish: 'matte', unlock: { level: 2 } },
  { id: 'bluewhite', name: 'Blau-Weiss', panels: ['#1f5fd0', '#ffffff', '#7fb2ff'], seam: '#1b2a48', finish: 'matte', unlock: { level: 6 } },
  { id: 'retro', name: 'Retro', panels: ['#c98a4b', '#a76530', '#e2b17a'], seam: '#5a3214', finish: 'leather', unlock: { training: 5 } },
  { id: 'tropical', name: 'Tropisch', panels: ['#ff8a3d', '#16b8b0', '#fff1c2'], seam: '#2c5546', finish: 'print', unlock: { maps: 'tropical' } },
  { id: 'carbon', name: 'Carbon', panels: ['#2b2f36', '#3b414b', '#23262c'], seam: '#9aa3b2', finish: 'carbon', unlock: { level: 20 } },
  { id: 'neon', name: 'Neon', panels: ['#2ff5c3', '#ff4fd8', '#f7ff5a'], seam: '#14202b', finish: 'glow', unlock: { rally: 40 } },
  { id: 'gold', name: 'Gold', panels: ['#f1c44a', '#d39a1c', '#ffe9a6'], seam: '#7a5300', finish: 'metal', unlock: { level: 40 } },
];

// beaches: the same field everywhere, only the scenery changes
export const MAPS = [
  { id: 'classic', name: 'Klassischer Strand', desc: 'Sonne, blaues Meer, Palmen.', unlock: null },
  { id: 'tropical', name: 'Tropischer Strand', desc: 'Lagune, Vulkaninsel, Blüten.', unlock: { level: 4 } },
  { id: 'sunset', name: 'Sonnenuntergang', desc: 'Goldenes Licht und lange Schatten.', unlock: { wins: 5 } },
  { id: 'morning', name: 'Früher Morgen', desc: 'Dunst über dem Wasser, Möwen.', unlock: { level: 9 } },
  { id: 'cloudy', name: 'Bewölkt', desc: 'Wolken, Wind und Wellen.', unlock: { matches: 20 } },
  { id: 'night', name: 'Strand bei Nacht', desc: 'Flutlicht, Mond und Sterne.', unlock: { level: 14 } },
];

export const byId = (list, id) => list.find((x) => x.id === id) || list[0];

// Two colours that are too close in hue and brightness are hard to tell apart.
export function colorDistance(a, b) {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const [r1, g1, b1] = p(a), [r2, g2, b2] = p(b);
  const rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2);
}
export const tooSimilar = (idA, idB) => colorDistance(byId(COLORS, idA).base, byId(COLORS, idB).base) < 150;
