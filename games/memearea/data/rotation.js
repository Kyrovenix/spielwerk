// The historical catalogue also resolves IDs in old reports, saves and rooms.
// Opt into the public rotation explicitly. The archive and the importer's IDs
// stay intact even after a collection is rebuilt. Groups keep similar scenes apart.
import { moments } from './moments.js';

const keep = {
  c0002: 'yell', c0006: 'yell', c0014: 'spent', c0018: 'glare',
  c0022: 'facepalm', c0035: 'glare', c0039: 'hitchhike', c0041: 'peek',
  c0055: 'peek', c0072: 'crowd', c0092: 'snack', c0097: 'escape',
  c0105: 'costume', c0110: 'laughter', c0114: 'sleep', c0143: 'ponder',
  c0148: 'fight', c0162: 'shock', c0175: 'costume', c0181: 'grimace',
  c0189: 'spent', c0193: 'shock', c0194: 'shock', c0200: 'facepalm',
  c0257: 'referee', c0258: 'shock', c0304: 'point', c0312: 'laughter',
  c0333: 'empty',
};

export function bundledTemplates(base) {
  const existing = base.map((e) => {
    const motif = keep[e.id];
    if (!motif) return { ...e, archived: true };
    if (e.id === 'c0312') return { ...e, motif, c: [...e.c, 'gaming'] };
    return { ...e, motif };
  });
  return existing.concat(moments).map((e) => {
    if (e.archived) return e;
    const backup = `../reserve/${e.id}.webp`;
    return { ...e, backup, poster: e.an ? `../reserve/${e.id}-still.webp` : backup };
  });
}
