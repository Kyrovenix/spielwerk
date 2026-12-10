// Achievements. Each one is checked against the profile after a match, a training drill or
// another event; `r` is the result of the match that just ended (or null).
import { levelInfo, unlockedSet } from './progression.js';
import { MAPS } from './content.js';
import { TRAINING_DRILLS } from './drills.js';

const won = (r) => r && r.counted && r.won;

export const ACHIEVEMENTS = [
  { id: 'first-match', name: 'Sandkasten', desc: 'Spiel dein erstes Match.', test: (p) => p.stats.matches >= 1 },
  { id: 'first-win', name: 'Erster Sieg', desc: 'Gewinne ein Match.', test: (p) => p.stats.wins >= 1 },
  { id: 'wins-10', name: 'Strandroutine', desc: 'Gewinne 10 Matches.', test: (p) => p.stats.wins >= 10 },
  { id: 'wins-50', name: 'Sandkönig', desc: 'Gewinne 50 Matches.', test: (p) => p.stats.wins >= 50 },
  { id: 'streak-5', name: 'Siegesserie', desc: 'Gewinne 5 Matches hintereinander.', test: (p) => p.stats.bestStreak >= 5 },
  { id: 'clean-sheet', name: 'Weisse Weste', desc: 'Gewinne ein Match mit mindestens 5 Punkten, ohne einen Gegenpunkt.', test: (p, r) => won(r) && r.against === 0 && r.points >= 5 },
  { id: 'comeback', name: 'Aufholjagd', desc: 'Gewinne einen Satz nach 5 Punkten Rückstand.', test: (p, r) => r && r.counted && r.comeback >= 5 },
  { id: 'last-minute', name: 'Kopf aus der Schlinge', desc: 'Gewinne ein Match, in dem der Gegner schon Matchball hatte.', secret: true, test: (p, r) => won(r) && r.savedMatchBall },
  { id: 'rally-30', name: 'Marathon', desc: 'Spiel einen Ballwechsel mit 30 Berührungen.', test: (p) => p.stats.longestRally >= 30 },
  { id: 'rally-60', name: 'Endlosschleife', desc: 'Spiel einen Ballwechsel mit 60 Berührungen.', secret: true, test: (p) => p.stats.longestRally >= 60 },
  { id: 'smash-10', name: 'Schmetterling', desc: 'Schlag 10 Schmetterbälle in einem Match.', test: (p, r) => r && r.counted && r.smashes >= 10 },
  { id: 'block-5', name: 'Die Mauer', desc: 'Blocke 5 Bälle in einem Match.', test: (p, r) => r && r.counted && r.blocks >= 5 },
  { id: 'aces-3', name: 'Ass im Ärmel', desc: 'Schlag 3 Asse in einem Match.', test: (p, r) => r && r.counted && r.aces >= 3 },
  { id: 'fast-ball', name: 'Kanonenball', desc: 'Bring den Ball auf mindestens 95 km/h.', test: (p) => p.stats.maxBallKmh >= 95 },
  { id: 'beat-expert', name: 'Expertenbezwinger', desc: 'Besiege die KI „Experte“.', test: (p) => (p.stats.vsAi.expert?.w || 0) > 0 },
  { id: 'beat-all', name: 'Stufenleiter', desc: 'Besiege alle fünf KI-Stufen.', test: (p) => ['beginner', 'easy', 'normal', 'hard', 'expert'].every((l) => (p.stats.vsAi[l]?.w || 0) > 0) },
  { id: 'bo5', name: 'Langer Atem', desc: 'Gewinne ein Match im Modus Best of 5.', test: (p) => (p.stats.modes.bo5?.w || 0) > 0 },
  { id: 'all-maps', name: 'Strandhopper', desc: 'Spiel auf allen sechs Stränden.', test: (p) => MAPS.every((m) => p.stats.maps[m.id]) },
  { id: 'night-win', name: 'Nachtschicht', desc: 'Gewinne ein Match am Strand bei Nacht.', secret: true, test: (p, r) => won(r) && r.map === 'night' },
  { id: 'tutorial', name: 'Gut vorbereitet', desc: 'Schliess die Anleitung ab.', test: (p) => p.tutorialDone },
  { id: 'all-drills', name: 'Trainingsfleiss', desc: 'Schaffe jede Übung mindestens einmal.', test: (p) => TRAINING_DRILLS.every((d) => p.training[d.id]?.done) },
  { id: 'local', name: 'Sofaduell', desc: 'Spiel ein lokales Match zu zweit.', test: (p) => p.stats.local >= 1 },
  { id: 'online', name: 'Weltenbummler', desc: 'Spiel ein Online-Match zu Ende.', test: (p) => p.stats.online.m >= 1 },
  { id: 'online-win', name: 'Netzwerker', desc: 'Gewinne ein Online-Match.', test: (p) => p.stats.online.w >= 1 },
  { id: 'level-10', name: 'Aufsteiger', desc: 'Erreiche Stufe 10.', test: (p) => levelInfo(p.progress.xp).level >= 10 },
  { id: 'level-25', name: 'Strandprofi', desc: 'Erreiche Stufe 25.', test: (p) => levelInfo(p.progress.xp).level >= 25 },
  { id: 'level-50', name: 'Legende', desc: 'Erreiche Stufe 50.', test: (p) => levelInfo(p.progress.xp).level >= 50 },
  { id: 'collector', name: 'Sammler', desc: 'Schalte 25 Farben, Looks, Bälle oder Strände frei.', test: (p) => unlockedSet(p).size >= 25 },
  { id: 'director', name: 'Regie', desc: 'Speichere eine Wiederholung als Favorit.', test: (p) => p.flags.favReplay },
  { id: 'hours', name: 'Sonnenbrand', desc: 'Spiel insgesamt zwei Stunden.', test: (p) => p.stats.seconds >= 7200 },
];

// Achievements reached now that were not reached before. Marks them in the profile.
export function checkAchievements(p, r = null, now = Date.now()) {
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (p.achievements[a.id]) continue;
    let ok = false;
    try { ok = !!a.test(p, r); } catch { ok = false; }
    if (ok) { p.achievements[a.id] = now; got.push(a); }
  }
  return got;
}
