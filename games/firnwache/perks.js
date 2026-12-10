// Upgrades from the supply drops. Each run collects one per wave; most can be taken twice.
// `apply` changes the run's modifiers (see freshMods); icons are 24×24 stroke paths, used
// both as inline SVG in the HUD and drawn onto the holograms above the drop.

export const CAT = {
  off: { name: 'Angriff', color: '#ff8a3a' },
  def: { name: 'Schutz', color: '#4fd2ff' },
  util: { name: 'Ausrüstung', color: '#ffd23a' },
  gun: { name: 'Waffe', color: '#9db8ff' },
};

export function freshMods() {
  return {
    magMul: 1, reloadMul: 1, critMul: 1, spreadMul: 1, recoilMul: 1, dmgMul: 1,
    taken: 1, leech: 0, nadeMax: 3, nadeR: 1, regen: 0, adren: false, comboT: 4, multCap: 4,
    emp: false, dropMul: 1, rail: false, medHeal: 40, barrels: false, lastStand: false,
    speedMul: 1, slideMul: 1, maxHp: 100,
  };
}

export const PERKS = [
  {
    id: 'mag', cat: 'off', max: 2, name: 'Grosse Magazine',
    desc: (n) => `+${n === 1 ? 30 : 60} % Patronen pro Magazin, für jede Waffe.`,
    apply: (m) => { m.magMul += 0.3; },
    icon: 'M9 3h6v5l2.5 13h-7L8 8z M9 8h6 M10 12h4.5',
  },
  {
    id: 'reload', cat: 'off', max: 2, name: 'Schnelllader',
    desc: () => 'Nachladen geht 30 % schneller.',
    apply: (m) => { m.reloadMul *= 0.7; },
    icon: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3 M19.5 4.5v4.5H15',
  },
  {
    id: 'hollow', cat: 'off', max: 2, name: 'Hohlspitz',
    desc: () => 'Treffer auf Schwachstellen (Auge, Kern, Motor) machen 40 % mehr Schaden.',
    apply: (m) => { m.critMul += 0.4; },
    icon: 'M12 2.5v4.5 M12 17v4.5 M2.5 12H7 M17 12h4.5 M12 7a5 5 0 1 0 .01 0z M12 11.6v.8',
  },
  {
    id: 'steady', cat: 'off', max: 2, name: 'Ruhige Hand',
    desc: () => '35 % weniger Streuung und 30 % weniger Rückstoss.',
    apply: (m) => { m.spreadMul *= 0.65; m.recoilMul *= 0.7; },
    icon: 'M3 12h4 M17 12h4 M12 4a8 8 0 1 0 .01 0z M12 10a2 2 0 1 0 .01 0z',
  },
  {
    id: 'adren', cat: 'off', max: 1, name: 'Adrenalin',
    desc: () => 'Nach jedem Abschuss 2,5 s lang 20 % schneller laufen und feuern.',
    apply: (m) => { m.adren = true; },
    icon: 'M13.5 2.5L5.5 14h6l-1 7.5 8-11.5h-6z',
  },
  {
    id: 'combo', cat: 'off', max: 1, name: 'Kettenreaktion',
    desc: () => 'Die Abschusskette hält 2 s länger, der Multiplikator geht bis ×5.',
    apply: (m) => { m.comboT += 2; m.multCap = 5; },
    icon: 'M10 14a3.5 3.5 0 0 1 0-5l3-3a3.5 3.5 0 0 1 5 5l-1.5 1.5 M14 10a3.5 3.5 0 0 1 0 5l-3 3a3.5 3.5 0 0 1-5-5l1.5-1.5',
  },
  {
    id: 'vest', cat: 'def', max: 2, name: 'Splitterweste',
    desc: (n) => `Du nimmst ${n === 1 ? 15 : 28} % weniger Schaden.`,
    apply: (m) => { m.taken *= 0.85; },
    icon: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z',
  },
  {
    id: 'leech', cat: 'def', max: 2, name: 'Ersatzteile',
    desc: (n) => `Jeder Abschuss repariert dich um ${n * 4} Punkte.`,
    apply: (m) => { m.leech += 4; },
    icon: 'M14.5 4.5a4.2 4.2 0 0 0-5 5.3L3.8 15.5a2 2 0 0 0 2.8 2.8l5.7-5.7a4.2 4.2 0 0 0 5.3-5l-2.6 2.6-2.4-.6-.6-2.4z',
  },
  {
    id: 'regen', cat: 'def', max: 1, name: 'Wärmepackung',
    desc: () => 'Nach 4 s ohne Treffer erholst du dich langsam bis 60 Punkte.',
    apply: (m) => { m.regen = 60; },
    icon: 'M8 20c-2-2.7 2-5.3 0-8s2-5.3 0-8 M12.5 20c-2-2.7 2-5.3 0-8s2-5.3 0-8 M17 20c-2-2.7 2-5.3 0-8s2-5.3 0-8',
  },
  {
    id: 'medic', cat: 'def', max: 1, name: 'Feldsanität',
    desc: () => 'Erste Hilfe heilt 70 statt 40, und du hältst 120 Punkte aus.',
    apply: (m) => { m.medHeal = 70; m.maxHp += 20; },
    icon: 'M9 3.5h6v5.5h5.5v6H15v5.5H9V15H3.5V9H9z',
  },
  {
    id: 'last', cat: 'def', max: 1, name: 'Notreserve',
    desc: () => 'Einmal pro Welle überlebst du einen tödlichen Treffer mit 1 Punkt und 2 s Schutz.',
    apply: (m) => { m.lastStand = true; },
    icon: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z M12 8v5 M12 16v.5',
  },
  {
    id: 'nades', cat: 'util', max: 2, name: 'Granatgurt',
    desc: () => 'Eine Granate mehr im Gurt, Explosionsradius +20 %. Du bekommst sofort eine.',
    apply: (m) => { m.nadeMax += 1; m.nadeR += 0.2; },
    icon: 'M12 8.5a6 6 0 1 0 .01 0z M10 8.6V5.5h4v3.1 M14 5.5l3.5-2',
  },
  {
    id: 'emp', cat: 'util', max: 1, name: 'EMP-Ladung',
    desc: () => 'Granaten legen Roboter in weitem Umkreis 2,5 s lahm. Drohnen sacken ab.',
    apply: (m) => { m.emp = true; },
    icon: 'M12 3a9 9 0 1 0 .01 0z M7.5 12.5l2-3.5 2.5 7 2.5-7 2 3.5',
  },
  {
    id: 'barrels', cat: 'util', max: 1, name: 'Sprengmeister',
    desc: () => 'Rote Fässer machen 60 % mehr Schaden und stehen nach 20 s wieder da.',
    apply: (m) => { m.barrels = true; },
    icon: 'M7 3.5h10v17H7z M7 9h10 M7 15h10',
  },
  {
    id: 'scav', cat: 'util', max: 1, name: 'Plünderer',
    desc: () => 'Roboter lassen doppelt so oft Munition und Erste Hilfe fallen.',
    apply: (m) => { m.dropMul = 2; },
    icon: 'M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8',
  },
  {
    id: 'spikes', cat: 'util', max: 1, name: 'Steigeisen',
    desc: () => '12 % schneller unterwegs, du rutschst weiter und kletterst schneller.',
    apply: (m) => { m.speedMul = 1.12; m.slideMul = 1.35; },
    icon: 'M6 3.5v10l-2.5 3.5h15l1.5-2v-1.5l-7-2.5V3.5z M5 17l-1 3.5 M9.5 17l-1 3.5 M14 17l-1 3.5 M18.5 17l-1 3.5',
  },
  {
    id: 'rail', cat: 'gun', max: 1, name: 'Schienengewehr', minWave: 3, weight: 0.8,
    desc: () => 'Neue Waffe auf Taste 4: durchschlägt alle Roboter in einer Linie und fast jede Panzerung.',
    apply: (m) => { m.rail = true; },
    icon: 'M3 9h18 M3 15h18 M7 9v6 M12 9v6 M17 9v6',
  },
];

export const byId = (id) => PERKS.find((p) => p.id === id);

// `n` different offers for the coming drop. `have`: {id: stacks}; rnd: () => [0, 1)
export function offers(have, wave, rnd, n = 3, blocked = []) {
  const pool = PERKS.filter((p) => (have[p.id] || 0) < p.max && (!p.minWave || wave >= p.minWave) && !blocked.includes(p.id));
  const out = [];
  while (out.length < n && pool.length) {
    let sum = 0;
    for (const p of pool) sum += p.weight ?? 1;
    let r = rnd() * sum, i = 0;
    for (; i < pool.length - 1; i++) { r -= pool[i].weight ?? 1; if (r <= 0) break; }
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

export const iconSvg = (p, size = 18) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${p.icon}"/></svg>`;
