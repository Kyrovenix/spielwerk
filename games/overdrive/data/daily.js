// Daily events, daily tasks and the login calendar: the same for everyone on a given day
// (Swiss time). No three.js here, the site can show today's challenge.
import { TRACKS } from './tracks.js';
import { CARS } from './cars.js';
import { rngKit, zurichDate, weekdayZurich } from '../util.js';

const WEEK_CLASS = ['', 'D', 'C', 'B', 'A', 'S', '']; // So..Sa, '' = free choice
const SPECIAL = ['knockdown', 'infected', 'elimination', 'escape', 'pursuit', 'drift', 'timeattack'];

export function dailyFor(date = zurichDate()) {
  const r = rngKit('daily:' + date);
  const id = 'd' + date.replace(/-/g, '');
  const wd = weekdayZurich(new Date(date + 'T12:00:00Z'));
  const featuredPool = CARS.filter((c) => c.cls === 'A' || c.cls === 'S' || c.cls === 'B');
  const featured = featuredPool[Math.floor(r.r() * featuredPool.length)];
  const circuits = TRACKS.filter((t) => t.type === 'circuit'), sprints = TRACKS.filter((t) => t.type === 'sprint');
  const special = SPECIAL[Math.floor(r.r() * SPECIAL.length)];
  const spTrack = special === 'escape' || special === 'pursuit' ? r.pick(sprints) : special === 'knockdown' || special === 'drift' ? r.pick(circuits) : r.pick(TRACKS);
  const prevCls = { B: 'C', A: 'B', S: 'A' }[featured.cls];
  const events = [
    { id: id + '-hunt', kind: 'hunt', title: 'Autojagd', sub: `Blaupausen für den ${featured.name}`, mode: 'classic', trackId: r.pick(TRACKS).id, cls: prevCls, runs: 5, difficulty: 'normal', bots: 7, reward: { bpCar: featured.id, byPlace: [3, 2, 1] }, featured: featured.id },
    { id: id + '-cup', kind: 'cup', title: 'Klassen-Cup', sub: WEEK_CLASS[wd] ? `Heute: Klasse ${WEEK_CLASS[wd]}` : 'Wochenende: freie Klassenwahl', mode: r.pick(['classic', 'elimination', 'classic']), trackId: r.pick(TRACKS).id, cls: WEEK_CLASS[wd] || null, runs: 3, difficulty: 'normal', bots: 7, reward: { classPack: WEEK_CLASS[wd] || 'any', credits: 6000 } },
    { id: id + '-credits', kind: 'credits', title: 'Credit-Rausch', sub: 'Viele Credits, drei Stufen', mode: 'classic', trackId: r.pick(TRACKS).id, cls: null, tiers: [{ name: 'Amateur', cls: 'D', credits: 9000, difficulty: 'leicht' }, { name: 'Profi', cls: 'B', credits: 20000, difficulty: 'normal' }, { name: 'Experte', cls: 'S', credits: 42000, difficulty: 'schwer' }], runs: 5, bots: 7, reward: {} },
    { id: id + '-special', kind: 'special', title: 'Tages-Challenge', sub: `${modeName(special)} · Bestenliste`, mode: special, trackId: spTrack.id, cls: r.pick(['C', 'B', 'A']), runs: 3, difficulty: 'schwer', bots: special === 'pursuit' ? 3 : special === 'escape' || special === 'timeattack' || special === 'drift' ? 0 : 7, traffic: special === 'escape' || special === 'pursuit', reward: { tokensByStars: [15, 25, 40] } },
  ];
  const tasks = r.shuffle([...TASKS]).slice(0, 4).map((t) => ({ ...t }));
  return { id, date, events, tasks, featured: featured.id };
}
export function modeName(m) {
  return { classic: 'Klassisch', elimination: 'Eliminierung', knockdown: 'Knockdown-Jagd', infected: 'Infiziert', timeattack: 'Zeitangriff', drift: 'Drift-Wertung', escape: 'Polizei: Flucht', pursuit: 'Polizei: Jagd', duel: 'Duell' }[m] || m;
}

export const TASKS = [
  { k: 'wins', n: 2, text: 'Gewinne 2 Rennen', reward: { credits: 6000 } },
  { k: 'races', n: 4, text: 'Fahre 4 Rennen', reward: { credits: 5000 } },
  { k: 'kd', n: 6, text: 'Schaffe 6 Knockdowns', reward: { tokens: 10 } },
  { k: 'rolls', n: 3, text: 'Fliege 3 Barrel Rolls', reward: { credits: 7000 } },
  { k: 'perfect', n: 5, text: 'Zünde 5 perfekte Nitros', reward: { tokens: 10 } },
  { k: 'near', n: 10, text: 'Fahre 10-mal knapp vorbei', reward: { credits: 5000 } },
  { k: 'drift', n: 2000, text: 'Drifte 2 km', reward: { credits: 6000 } },
  { k: 'daily', n: 1, text: 'Fahre ein Tagesevent', reward: { tokens: 8 } },
  { k: 'police', n: 1, text: 'Fahre ein Polizei-Rennen', reward: { tokens: 10 } },
  { k: 'km', n: 20, text: 'Fahre 20 km', reward: { credits: 8000 } },
  { k: 'shock', n: 2, text: 'Löse 2 Schockwellen aus', reward: { tokens: 12 } },
  { k: 'objects', n: 15, text: 'Zerlege 15 Objekte', reward: { credits: 4000 } },
];

// 7-day login calendar (cycles)
export const LOGIN = [
  { credits: 5000 }, { tokens: 20 }, { pack: 'standard' }, { credits: 15000 }, { wild: 3 }, { tokens: 40 }, { pack: 'pro' },
];
