// Story quests: people on the islands ask for help. Each quest has stages that are checked in
// the real flight: land and stop somewhere to load or unload, take people on board, wait,
// search an area in low flight, drop supply crates by parachute (O), or take photos (P).
// Cargo and passengers change the mass of the aircraft during the flight.
import { AIRPORT } from './terrain.js';

export const GIVERS = {
  keller: { name: 'Dr. Mara Keller', role: 'Inselärztin in Möwenriff', color: '#e05a9c', home: 'MOE' },
  ruedi: { name: 'Ruedi Amstutz', role: 'Bergführer in Gletschhorn', color: '#3fbf6f', home: 'GLE' },
  ines: { name: 'Ines Baumann', role: 'Hafenmeisterin in Südhafen', color: '#2f7de1', home: 'SUD' },
  jana: { name: 'Jana Wyss', role: 'Fotografin auf dem Heuberg', color: '#ff8a1f', home: 'HEU' },
  otto: { name: 'Otto Brunner', role: 'Bauer auf dem Hof Talacker', color: '#c99a2e', home: 'HOF' },
};

// stage kinds:
//  load / unload {at, kg, item}        stop at an airfield, then cargo goes on or off board
//  board / leave {at, pax, who}        people get in or out (they need seats)
//  wait {at, s}                        stop there and wait
//  fly {x, z, r, agl, name}            fly over a place, lower than agl above ground
//  search {areas: [{x, z, name}], agl} fly low over the areas until the right one is found
//  drop {x, z | 'found', r, n, kg}     drop n crates (O), each must land within r metres
//  photo {spots: [{x, z, name}], hours} photograph with the on-board camera (P), optional time window
// say: radio message when the stage is done
export const QUESTS = [
  // ---- Dr. Keller ----
  { id: 'k1', giver: 'keller', title: 'Die Apotheke in Lindental', reward: 1400,
    intro: 'Mein Vorrat an Antibiotika ist aufgebraucht und die Fähre kommt erst nächste Woche. Kannst du in Lindental ein Paket für mich abholen?',
    stages: [
      { do: 'load', at: 'LIN', kg: 25, item: 'Medikamente', say: 'Apotheke Lindental: Paket ist an Bord, gute Reise!' },
      { do: 'unload', at: 'MOE', kg: 25, item: 'Medikamente', say: 'Dr. Keller: Wunderbar, damit kommen wir über den Winter.' },
    ] },
  { id: 'k2', giver: 'keller', after: 'k1', title: 'Notfall auf der Alp', reward: 3600,
    intro: 'Auf der Alp Sonnmatt ist ein Senn vom Heustock gestürzt. Hol mich in Möwenriff ab, flieg mich hin und bring uns beide ins Spital nach Hafenstadt.',
    stages: [
      { do: 'board', at: 'MOE', pax: 1, who: 'Dr. Keller', say: 'Dr. Keller: Ich bin an Bord. Die Alp liegt auf knapp 900 Metern, die Piste ist kurz.' },
      { do: 'wait', at: 'ALP', s: 15, say: 'Dr. Keller: Der Arm ist gebrochen, aber er ist stabil. Wir nehmen ihn mit.' },
      { do: 'board', at: 'ALP', pax: 1, who: 'der Senn', say: 'Senn: Danke vielmal … und bitte keine Kunstflüge.' },
      { do: 'leave', at: 'HFS', pax: 2, who: 'Ärztin und Patient', say: 'Spital Hafenstadt: Patient übernommen. Saubere Arbeit!' },
    ] },
  { id: 'k3', giver: 'keller', after: 'k2', title: 'Impfstoff für Seehof', reward: 4400, gift: 'wasser',
    intro: 'In Seehof grassiert die Grippe und die Graspiste steht unter Wasser. Wirf drei Kisten Impfstoff am Fallschirm über dem Dorfplatz ab.',
    stages: [
      { do: 'load', at: 'HFS', kg: 60, item: 'Impfstoff (3 Kisten)', say: 'Lager Hafenstadt: Drei Kisten mit Fallschirm sind geladen. Abwurf mit O.' },
      { do: 'drop', x: 9100, z: 6600, r: 90, n: 3, kg: 60, name: 'Dorfplatz Seehof', say: 'Seehof: Alle Kisten sind angekommen! Die Inselgemeinde schenkt dir die Pläne für Schwimmer.' },
    ] },
  // ---- Ruedi ----
  { id: 'r1', giver: 'ruedi', title: 'Seil und Proviant', reward: 2200,
    intro: 'Für die Tour auf den Hochfirst brauche ich neue Seile und Proviant aus dem Tal. Das Zeug liegt in Lindental bereit.',
    stages: [
      { do: 'load', at: 'LIN', kg: 60, item: 'Seile und Proviant', say: 'Lindental: 60 Kilo sind verladen.' },
      { do: 'unload', at: 'GLE', kg: 60, item: 'Seile und Proviant', say: 'Ruedi: Merci! Jetzt kann die Saison kommen.' },
    ] },
  { id: 'r2', giver: 'ruedi', after: 'r1', title: 'Vermisste Wanderer', reward: 3900,
    intro: 'Zwei Wanderer sind seit gestern nicht zurück. Flieg tief über die drei Täler, in denen sie sein könnten, und wirf ihnen ein Notpaket ab, sobald du sie siehst.',
    stages: [
      { do: 'load', at: 'GLE', kg: 20, item: 'Notpaket', say: 'Ruedi: Notpaket ist drin. Flieg höchstens 300 m über Grund, sonst siehst du nichts.' },
      { do: 'search', agl: 320, areas: [{ x: -6000, z: -7600, name: 'Hintertal' }, { x: -1500, z: -8800, name: 'Gletscherboden' }, { x: 1200, z: -5200, name: 'Felsenkessel' }], say: 'Da unten winkt jemand! Wirf das Paket ab (O).' },
      { do: 'drop', x: 'found', r: 70, n: 1, kg: 20, name: 'Wanderer', say: 'Ruedi: Sie haben das Paket! Der Helikopter holt sie morgen ab. Flieg zurück nach Gletschhorn.' },
      { do: 'wait', at: 'GLE', s: 3, say: 'Ruedi: Gut gemacht. Ein Bier geht auf mich.' },
    ] },
  { id: 'r3', giver: 'ruedi', after: 'r2', title: 'Material für die Hütte', reward: 4800, gift: 'fahrwerk3',
    intro: 'Die Hütte auf der Alp Sonnmatt braucht ein neues Dach. 250 Kilo Bleche und Schrauben liegen in Hafenstadt.',
    stages: [
      { do: 'load', at: 'HFS', kg: 250, item: 'Dachbleche', say: 'Hafenstadt: 250 Kilo sind verzurrt. Das Flugzeug wird schwer, nimm genug Anlauf.' },
      { do: 'unload', at: 'ALP', kg: 250, item: 'Dachbleche', say: 'Ruedi: Das Dach ist gerettet! Als Dank bekommst du die Pläne für das verbesserte Fahrwerk.' },
    ] },
  // ---- Ines ----
  { id: 'i1', giver: 'ines', title: 'Ersatzteil für den Kran', reward: 2500, time: 420,
    intro: 'Der grosse Kran steht still und ein Frachter wartet. Das Getriebe-Ersatzteil liegt in Hafenstadt. Du hast sieben Minuten.',
    stages: [
      { do: 'load', at: 'HFS', kg: 120, item: 'Getriebe', say: 'Hafenstadt: Getriebe geladen. Die Uhr läuft!' },
      { do: 'unload', at: 'SUD', kg: 120, item: 'Getriebe', say: 'Ines: Gerade noch rechtzeitig! Der Kran läuft wieder.' },
    ] },
  { id: 'i2', giver: 'ines', after: 'i1', title: 'Fischer in Seenot', reward: 3400,
    intro: 'Ein Fischerboot treibt mit Motorschaden vor der Küste. Finde es und wirf eine Rettungsinsel ab. Danach lande irgendwo und melde dich.',
    stages: [
      { do: 'load', at: 'SUD', kg: 30, item: 'Rettungsinsel', say: 'Ines: Rettungsinsel ist an Bord. Das Boot soll südöstlich der Lagune treiben.' },
      { do: 'search', agl: 250, areas: [{ x: 7600, z: 8600, name: 'Südlich der Lagune' }, { x: 5600, z: 10600, name: 'Vor dem Hafen' }, { x: 8800, z: 7800, name: 'Bei der Südinsel' }], say: 'Da ist das Boot! Rettungsinsel abwerfen (O).' },
      { do: 'drop', x: 'found', r: 60, n: 1, kg: 30, name: 'Fischerboot', say: 'Fischer: Wir haben sie! Danke, die Küstenwache schleppt uns ab.' },
      { do: 'wait', at: 'SUD', s: 3, say: 'Ines: Die ganze Hafenkneipe stösst auf dich an.' },
    ] },
  { id: 'i3', giver: 'ines', after: 'i2', title: 'Post an die Westbucht', reward: 3800, gift: 'bordsys',
    intro: 'In der Westbucht wartet ein Fischerdorf auf Post, und die Fischer haben frischen Fang für den Markt in Hafenstadt.',
    stages: [
      { do: 'load', at: 'SUD', kg: 70, item: 'Post', say: 'Südhafen: Postsäcke an Bord.' },
      { do: 'unload', at: 'WBU', kg: 70, item: 'Post', say: 'Westbucht: Endlich Post! Nimm gleich den Fisch mit.' },
      { do: 'load', at: 'WBU', kg: 50, item: 'Frischer Fisch', say: 'Westbucht: Der Fisch muss frisch bleiben, beeil dich.' },
      { do: 'unload', at: 'HFS', kg: 50, item: 'Frischer Fisch', say: 'Markt Hafenstadt: Ausverkauft in zehn Minuten! Ines schenkt dir die Pläne für Bordkamera und Sensoren.' },
    ] },
  // ---- Otto ----
  { id: 'o1', giver: 'otto', title: 'Saatgut für den Talacker', reward: 1600,
    intro: 'Mein Traktor ist kaputt und die Saat muss in den Boden. Hol mir zwei Säcke Saatgut in Hafenstadt, ich habe eine Graspiste beim Hof.',
    stages: [
      { do: 'load', at: 'HFS', kg: 30, item: 'Saatgut', say: 'Landi Hafenstadt: Zwei Säcke Saatgut. Grüss mir den Otto!' },
      { do: 'unload', at: 'HOF', kg: 30, item: 'Saatgut', say: 'Otto: Grossartig. Die Piste ist holprig, gell? Ich mäh sie nächste Woche.' },
    ] },
  { id: 'o2', giver: 'otto', after: 'o1', title: 'Käse für die Inseln', reward: 3000,
    intro: 'Mein Alpkäse ist reif. Der Laden in Möwenriff nimmt 40 Kilo, wenn sie heil ankommen.',
    stages: [
      { do: 'load', at: 'HOF', kg: 40, item: 'Alpkäse', say: 'Otto: Vorsicht, das sind meine besten Laibe.' },
      { do: 'unload', at: 'MOE', kg: 40, item: 'Alpkäse', say: 'Laden Möwenriff: Riecht herrlich! Otto bekommt seinen Preis.' },
    ] },
  { id: 'o3', giver: 'otto', after: 'o2', title: 'Holz aus dem Forst', reward: 3600, gift: 'steuer2',
    intro: 'Der Förster hat mir Werkzeug versprochen, wenn jemand seine Säge zur Reparatur bringt. Hol sie im Forsthaus ab und bring sie nach Lindental.',
    stages: [
      { do: 'load', at: 'FOR', kg: 45, item: 'Motorsäge', say: 'Förster: Die Lichtung ist eng, pass auf die Tannen auf.' },
      { do: 'unload', at: 'LIN', kg: 45, item: 'Motorsäge', say: 'Werkstatt Lindental: Bis Freitag repariert. Otto lässt dir die Pläne für Landeklappen da.' },
    ] },
  // ---- Jana ----
  { id: 'j1', giver: 'jana', title: 'Rundflug für die Fotografin', reward: 2700,
    intro: 'Ich brauche Bilder der Burgruine, des Wasserfalls und des Forsthauses von oben. Nimm mich mit und flieg tief darüber, höchstens 400 m über Grund.',
    stages: [
      { do: 'board', at: 'HEU', pax: 1, who: 'Jana', say: 'Jana: Kamera bereit. Ruhig fliegen, bitte!' },
      { do: 'fly', x: -2800, z: -1500, r: 450, agl: 400, name: 'Burgruine Falkenstein', say: 'Jana: Klick, klick. Wunderschön!' },
      { do: 'fly', x: 700, z: -3700, r: 450, agl: 400, name: 'Wasserfall Silberbach', say: 'Jana: Der Wasserfall glitzert, perfekt.' },
      { do: 'fly', x: -450, z: -3300, r: 450, agl: 400, name: 'Forsthaus Tannegg', say: 'Jana: Das reicht für die Ausstellung. Zurück zum Heuberg!' },
      { do: 'leave', at: 'HEU', pax: 1, who: 'Jana', say: 'Jana: Danke für den Flug! Das wird eine tolle Ausstellung.' },
    ] },
  { id: 'j2', giver: 'jana', after: 'j1', title: 'Gletscher von oben', reward: 3200,
    intro: 'Für ein Klimaprojekt brauche ich Luftbilder vom Gletschersee und vom Gipfel des Hochfirst. Bau eine Bordkamera ein.',
    stages: [
      { do: 'photo', spots: [{ id: 'gletschersee' }, { id: 'gipfel' }], say: 'Jana: Die Bilder sind gestochen scharf. Danke!' },
    ] },
  { id: 'j3', giver: 'jana', after: 'j2', title: 'Morgenrot über den Inseln', reward: 4200, gift: 'avionik',
    intro: 'Das Atoll und der Krater im ersten Morgenlicht, das ist mein Traum. Fotografiere beide zwischen 5 und 8 Uhr.',
    stages: [
      { do: 'photo', spots: [{ id: 'atoll' }, { id: 'krater' }], hours: [5, 8], say: 'Jana: Dieses Licht! Als Dank bekommst du die Pläne für die erweiterte Avionik.' },
    ] },
];
export const QUEST = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

// what an aircraft needs for a quest: most cargo and most people on board at the same time
export function questNeeds(q) {
  let kg = 0, pax = 0, maxKg = 0, maxPax = 0, camera = false, floats = false;
  for (const s of q.stages) {
    if (s.do === 'load') kg += s.kg;
    if (s.do === 'unload') kg -= s.kg;
    if (s.do === 'drop') { maxKg = Math.max(maxKg, kg); kg -= s.kg; }
    if (s.do === 'board') pax += s.pax;
    if (s.do === 'leave') pax -= s.pax;
    if (s.do === 'photo') camera = true;
    if (s.at && AIRPORT[s.at]?.type === 'water') floats = true;
    maxKg = Math.max(maxKg, kg); maxPax = Math.max(maxPax, pax);
  }
  return { cargo: maxKg, seats: maxPax, camera, floats };
}

// the offer object that MissionRun and the hub use
export function questOffer(q) {
  const g = GIVERS[q.giver];
  const n = questNeeds(q);
  return { id: 'q-' + q.id, type: 'quest', quest: q.id, title: q.title, from: null, to: null, kg: 0, pax: 0, dist: 0, reward: q.reward, time: q.time || 0, req: n, giver: g, desc: q.intro, stages: q.stages, gift: q.gift || null };
}

// quests that are open: not done, and the one before is done
export function openQuests(done) {
  return QUESTS.filter((q) => !done[q.id] && (!q.after || done[q.after]));
}
