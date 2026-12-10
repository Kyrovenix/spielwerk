// The daily mission: the same seed and the same special rule for everyone on a given day
// (Swiss time). Kept free of three.js so the site can show it without loading the game.

export const MODS = [
  { id: 'night', name: 'Nachtschicht', desc: 'Der ganze Einsatz findet in der Nacht statt. Taschenlampe und Scheinwerfer sind dein Licht.' },
  { id: 'ticks', name: 'Zeckenplage', desc: 'Doppelt so viele Zecken, schon ab der ersten Welle.' },
  { id: 'glass', name: 'Glaskanone', desc: 'Du hältst nur 60 Punkte aus, machst aber 35 % mehr Schaden.' },
  { id: 'storm', name: 'Wettersturz', desc: 'Ab Welle 2 tobt jede normale Welle ein Schneesturm.' },
  { id: 'heavy', name: 'Schwermetall', desc: 'Ab Welle 2 kommt in jeder Welle mindestens ein Brecher.' },
  { id: 'ration', name: 'Sparration', desc: 'Vorratsringe geben nur die Hälfte, dafür bietet jeder Abwurf vier Upgrades.' },
  { id: 'short', name: 'Kurzwaffen', desc: 'Kein Sturmgewehr. Pistole, Schrotflinte und was der Abwurf bringt.' },
];

export function zurichDay(d = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(d); } catch { return d.toISOString().slice(0, 10); }
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// { id: 'd20261106', date, seed, mod }
export function fwDaily(date = zurichDay()) {
  const seed = hashStr('firnwache:' + date);
  return { id: 'd' + date.replace(/-/g, ''), date, seed, mod: MODS[seed % MODS.length] };
}
