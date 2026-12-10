// The five worlds of Rope Physics. Each world lists its levels (data only, see w1.js) and
// how many stars open it. Every level is solved by thinking, not by timing: each step works
// as soon as everything rests.
import w1 from './w1.js';
import w2 from './w2.js';
import w3 from './w3.js';
import w4 from './w4.js';
import w5 from './w5.js';

export const WORLDS = [
  { id: 'valley', name: 'Green Valley', sub: 'Seile, Brücken, Weichen und Wippen', need: 0, color: '#6cc04a', color2: '#2f7d32', levels: w1 },
  { id: 'factory', name: 'Industrial Factory', sub: 'Förderbänder, Schalter, Aufzüge und Winden', need: 20, color: '#ffb02e', color2: '#7a4a12', levels: w2 },
  { id: 'frozen', name: 'Frozen World', sub: 'Eis, Gleiten und zerbrechliche Platten', need: 45, color: '#7fd6ff', color2: '#2a6f9e', levels: w3 },
  { id: 'space', name: 'Space Lab', sub: 'Magnete, Schwerkraftfelder und Portale', need: 72, color: '#b48cff', color2: '#4b2a99', levels: w4 },
  { id: 'temple', name: 'Ancient Temple', sub: 'Schalter, Falltüren und alte Mechanik', need: 100, color: '#e8b04a', color2: '#7a5216', levels: w5 },
];

// every level with its place: world index, index in the world, running number 1…60
export const LEVELS = WORLDS.flatMap((w, wi) => w.levels.map((l, li) => ({ ...l, world: wi, index: li, num: wi * 12 + li + 1 })));
export const byId = (id) => LEVELS.find((l) => l.id === id) || null;
