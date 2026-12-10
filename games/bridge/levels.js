// Levels and sandbox landscapes of Bridge Engineer. A level is a side profile of the terrain
// (x along the bridge, y up, metres; the road on the left bank ends at x = 0), fixed anchor
// points, the build area, allowed materials, the test vehicles and the special rules. The 3D
// landscape is grown from the same profile, so what is built in the editor stands exactly
// where the simulation and the 3D view put it.
//   ground   profile from left to right (no overhangs; vertical cliffs are fine)
//   rocks    extra solid polygons (islands, needles, arches)
//   pylons   ready-built towers beside the road; their anchors are in the air
//   anchors  [x, y]; start / goal: indices of the road anchors
//   build    [x0, y0, x1, y1] where nodes may be placed
//   stops    vehicles wait at x (wait s, or until t); veh: only these vehicles
//   ships    pass under the bridge between t0 and t1; [x0, x1] × [water, top] must be free
//   phases   hydraulic groups switched on and off at times t
//   noGo     areas nothing may touch (sim: also while moving)

const flat = (pts, far = 100) => [[pts[0][0] - far, pts[0][1]], ...pts, [pts[pts.length - 1][0] + far, pts[pts.length - 1][1]]];
const box = (G, d, l = 0, r = 0) => flat([[0, l], [0, -d], [G, -d], [G, r]]);
const v = (type, delay = 0) => ({ type, delay });

const M1 = ['road', 'wood'];
const M2 = ['road', 'wood', 'steel'];
const M3 = ['road', 'wood', 'steel', 'cable'];
const M4 = ['road', 'road2', 'wood', 'steel', 'cable', 'concrete'];
const M5 = ['road', 'road2', 'wood', 'steel', 'cable', 'concrete', 'hydraulic'];

export const CHAPTERS = [
  { n: 1, name: 'Grundlagen', desc: 'Kurze Brücken aus Holz. Wie Dreiecke Lasten tragen.', biome: 'meadow' },
  { n: 2, name: 'Flüsse', desc: 'Längere Brücken, Stahl, Pfeiler und schwerer Verkehr.', biome: 'river' },
  { n: 3, name: 'Schluchten', desc: 'Grosse Spannweiten, wenige Ankerpunkte und Stahlseile.', biome: 'canyon' },
  { n: 4, name: 'Schwertransporte', desc: 'Beton, verstärkte Fahrbahnen und Lasten bis 64 Tonnen.', biome: 'industry' },
  { n: 5, name: 'Bewegliche Brücken', desc: 'Hydraulik und Gelenke: Klappen, die Schiffe durchlassen.', biome: 'coast' },
  { n: 6, name: 'Extreme Konstruktionen', desc: 'Eis, Abgründe, Sprünge und die Meisterprüfung.', biome: 'mountain' },
];

export const LEVELS = [
  // ---------------- 1 Grundlagen ----------------
  {
    id: '1-1', name: 'Der Bach', biome: 'meadow', time: 'morning',
    task: 'Bau eine Strasse über den Bach, damit das Auto ans andere Ufer kommt.',
    hint: 'Wähle «Strasse», tippe auf den Ankerpunkt am linken Ufer und ziehe nach rechts. Ein Strassenteil ist höchstens 4 m lang: Setze in der Mitte einen Punkt.',
    ground: flat([[0, 0], [0.7, -1.5], [1.4, -2.4], [4.6, -2.4], [5.3, -1.5], [6, 0]]), water: -1.9,
    anchors: [[0, 0], [6, 0]], start: 0, goal: 1, build: [-1, -2.2, 7, 4],
    materials: M1, vehicles: [v('car')],
  },
  {
    id: '1-2', name: 'Dreiecke', biome: 'meadow', time: 'noon',
    task: 'Die Lücke ist 12 m breit. Eine Strasse allein biegt sich zu stark durch und bricht.',
    hint: 'Baue über der Strasse Dreiecke aus Holz. Ein Dreieck kann sich nicht verformen, ohne dass ein Balken länger oder kürzer wird.',
    ground: box(12, 4.5), water: -4,
    anchors: [[0, 0], [12, 0]], start: 0, goal: 1, build: [-1, -4.4, 13, 6],
    materials: M1, vehicles: [v('car')],
  },
  {
    id: '1-3', name: 'Von unten stützen', biome: 'river', time: 'morning',
    task: 'Auto und Lieferwagen müssen über die Rinne. Diesmal gibt es Ankerpunkte an den Felswänden.',
    hint: 'Schräge Streben von den unteren Ankern zur Fahrbahn werden zusammengedrückt und tragen so die Last zum Fels.',
    ground: box(14, 7), water: -5.6,
    anchors: [[0, 0], [14, 0], [0, -3], [14, -3]], start: 0, goal: 1, build: [-1, -6.8, 15, 5],
    materials: M1, vehicles: [v('car'), v('van', 1)],
  },
  {
    id: '1-4', name: 'Ungleiche Ufer', biome: 'meadow', time: 'afternoon',
    task: 'Das Ziel liegt 2 m höher. Der Lieferwagen braucht eine gleichmässige Steigung.',
    hint: 'Fahrbahnknicke sind unangenehm für Fahrzeuge. Verteile die Steigung über die ganze Brücke.',
    ground: flat([[0, 0], [0, -5], [1, -6], [15, -6], [16, -4], [16, 2]]), water: -5.4,
    anchors: [[0, 0], [16, 2], [0, -3], [16, -1]], start: 0, goal: 1, build: [-1, -5.8, 17, 7],
    materials: M1, vehicles: [v('van')],
  },
  {
    id: '1-5', name: 'Der Felsen im Fluss', biome: 'river', time: 'noon',
    task: '24 m sind für Holz allein viel. Zum Glück ragt in der Flussmitte ein Felsen aus dem Wasser.',
    hint: 'Teile die Brücke in zwei Felder. Eine Stütze auf dem Felsen halbiert die Spannweite.',
    ground: flat([[0, 0], [0.5, -2.5], [1, -4], [23, -4], [23.5, -2.5], [24, 0]]), water: -3,
    rocks: [[[10.4, -4.2], [11, -2.4], [12, -2], [13, -2.4], [13.6, -4.2]]],
    anchors: [[0, 0], [24, 0], [12, -2]], start: 0, goal: 1, build: [-1, -3.8, 25, 6],
    materials: M1, vehicles: [v('car'), v('van', 1), v('car', 2)],
  },
  {
    id: '1-6', name: 'Lieferverkehr', biome: 'meadow', time: 'evening',
    task: 'Drei Fahrzeuge über 20 m, ohne Stütze in der Mitte.',
    hint: 'Je höher ein Fachwerk ist, desto kleiner werden die Kräfte im Ober- und Untergurt. Lange Druckstäbe knicken: Halte sie kurz.',
    ground: box(20, 6), water: -5,
    anchors: [[0, 0], [20, 0], [0, -3], [20, -3]], start: 0, goal: 1, build: [-1, -5.8, 21, 7],
    materials: M1, vehicles: [v('van'), v('van', 1), v('car', 2)],
  },

  // ---------------- 2 Flüsse ----------------
  {
    id: '2-1', name: 'Stahl', biome: 'river', time: 'morning',
    task: 'Ein Lastwagen mit 16 Tonnen. Holz ist dafür zu schwach.',
    hint: 'Stahl trägt etwa dreimal so viel wie Holz. Setze ihn dort ein, wo die Kräfte am grössten sind, und spare beim Rest.',
    ground: box(16, 4), water: -3,
    anchors: [[0, 0], [16, 0], [0, -2.5], [16, -2.5]], start: 0, goal: 1, build: [-1, -3.9, 17, 7],
    materials: M2, vehicles: [v('truck')],
  },
  {
    id: '2-2', name: 'Zwei Pfeiler', biome: 'river', time: 'noon',
    task: 'Der Fluss ist 32 m breit. Im Wasser stehen zwei alte Pfeilerfundamente.',
    hint: 'Drei kurze Felder sind viel günstiger als ein langes.',
    ground: flat([[0, 0], [1, -5], [31, -5], [32, 0]]), water: -3.5,
    rocks: [[[10, -5.2], [10.2, -3], [11.8, -3], [12, -5.2]], [[20, -5.2], [20.2, -3], [21.8, -3], [22, -5.2]]],
    anchors: [[0, 0], [32, 0], [11, -3], [21, -3]], start: 0, goal: 1, build: [-1, -4.8, 33, 7],
    materials: M2, vehicles: [v('truck'), v('car', 2)],
  },
  {
    id: '2-3', name: 'Hochwasser', biome: 'river', time: 'afternoon',
    task: 'Das Wasser steht fast auf Strassenhöhe. Unter der Fahrbahn darf nichts gebaut werden.',
    hint: 'Ein Fachwerk über der Fahrbahn: Der Bus fährt zwischen den beiden Trägern hindurch.',
    ground: box(24, 5), water: -0.9,
    anchors: [[0, 0], [24, 0]], start: 0, goal: 1, build: [-1, -0.5, 25, 9],
    materials: M2, vehicles: [v('bus')],
  },
  {
    id: '2-4', name: 'Die Haltestelle', biome: 'forest', time: 'morning',
    task: 'Der Bus hält mitten auf der Brücke drei Sekunden lang an und fährt dann weiter.',
    hint: 'Bremsen und Anfahren schieben die Fahrbahn in Längsrichtung. Diagonalen fangen diese Kräfte auf.',
    ground: box(22, 7), water: -5,
    anchors: [[0, 0], [22, 0], [0, -3], [22, -3], [0, -6], [22, -6]], start: 0, goal: 1, build: [-1, -6.8, 23, 7],
    materials: M2, vehicles: [v('bus')], stops: [{ x: 15, wait: 3 }],
  },
  {
    id: '2-5', name: 'Feierabendverkehr', biome: 'river', time: 'evening',
    task: 'Fünf Fahrzeuge dicht hintereinander auf 28 m.',
    hint: 'Mehrere Fahrzeuge belasten die Brücke gleichzeitig. Prüfe mit der Belastungsanzeige, wo es eng wird.',
    ground: box(28, 6), water: -4.5,
    anchors: [[0, 0], [28, 0], [0, -3], [28, -3]], start: 0, goal: 1, build: [-1, -5.8, 29, 8],
    materials: M2, vehicles: [v('car'), v('van', 0.8), v('truck', 1.6), v('car', 2.4), v('van', 3.2)],
  },
  {
    id: '2-6', name: 'Waldviadukt', biome: 'forest', time: 'afternoon',
    task: 'Ein tiefes Tobel, 26 m breit. Die Wände bieten Ankerpunkte in drei Höhen.',
    hint: 'Ein Bogen leitet die Last als Druck schräg in die Felswände. Stützen tragen die Fahrbahn auf dem Bogen.',
    ground: box(26, 14), water: -13.4,
    anchors: [[0, 0], [26, 0], [0, -6], [26, -6], [0, -12], [26, -12]], start: 0, goal: 1, build: [-1, -13.8, 27, 7],
    materials: M2, vehicles: [v('truck')],
  },

  // ---------------- 3 Schluchten ----------------
  {
    id: '3-1', name: 'Die erste Hängebrücke', biome: 'mountain', time: 'morning',
    task: '40 m über einer tiefen Schlucht. An beiden Ufern stehen Pylone mit Ankerpunkten in 11 m Höhe.',
    hint: 'Stahlseile tragen nur Zug, dafür sehr viel. Ein durchhängendes Hauptseil und senkrechte Hänger tragen die Fahrbahn.',
    ground: box(40, 30), water: -29.4,
    pylons: [{ x: -1.5, y0: 0, y1: 11 }, { x: 41.5, y0: 0, y1: 11 }],
    anchors: [[0, 0], [40, 0], [-1.5, 11], [41.5, 11]], start: 0, goal: 1, build: [-2, -12, 42, 13],
    materials: M3, vehicles: [v('car'), v('van', 1.5)],
  },
  {
    id: '3-2', name: 'Schrägseile', biome: 'canyon', time: 'noon',
    task: 'Nur am linken Ufer steht ein Pylon. Rechts gibt es Anker in der Felswand.',
    hint: 'Schräge Seile vom Pylon zu den Fahrbahnknoten. Der Pylon zieht die Fahrbahn schräg nach oben, die Fahrbahn wird zusammengedrückt.',
    ground: box(36, 22), water: null,
    pylons: [{ x: -1.5, y0: 0, y1: 16 }],
    anchors: [[0, 0], [36, 0], [-1.5, 16], [36, -4], [36, -8]], start: 0, goal: 1, build: [-2, -12, 37, 18],
    materials: M3, vehicles: [v('truck')],
  },
  {
    id: '3-3', name: 'Wüstenschlucht', biome: 'desert', time: 'afternoon',
    task: 'Lastwagen und Bus über 44 m. Felsbänder 9 m unter der Strasse bieten Halt.',
    hint: 'Ein flacher Bogen von Felsband zu Felsband überspannt die ganze Schlucht.',
    ground: flat([[0, 0], [0, -9], [2.5, -9.5], [3, -26], [41, -26], [41.5, -9.5], [44, -9], [44, 0]]), water: null,
    anchors: [[0, 0], [44, 0], [1.5, -9.3], [42.5, -9.3]], start: 0, goal: 1, build: [-1, -14, 45, 9],
    materials: M3, vehicles: [v('truck'), v('bus', 2)],
  },
  {
    id: '3-4', name: 'Die Felsnadel', biome: 'canyon', time: 'evening',
    task: '50 m breit, aber in der Mitte steht eine Felsnadel. Drei Lieferwagen wollen hinüber.',
    hint: 'Die Felsnadel ist der wichtigste Auflagerpunkt. Was von beiden Seiten kommt, muss dort zusammenlaufen.',
    ground: box(50, 28), water: null,
    rocks: [[[22.8, -28.2], [23.6, -12], [24.2, -5.4], [25, -5], [25.8, -5.4], [26.4, -12], [27.2, -28.2]]],
    anchors: [[0, 0], [50, 0], [25, -5], [0, -4], [50, -4]], start: 0, goal: 1, build: [-1, -14, 51, 9],
    materials: M3, vehicles: [v('van'), v('van', 1.2), v('van', 2.4)],
  },
  {
    id: '3-5', name: 'Nur zwei Punkte', biome: 'mountain', time: 'noon',
    task: 'Eine 30 m breite Kluft und nur zwei Ankerpunkte: die Fahrbahnenden. Ein Lastwagen.',
    hint: 'Ein hohes Fachwerk über der Fahrbahn trägt sich selbst. Die Diagonalen sollten etwa 45° steil sein.',
    ground: box(30, 25), water: null,
    anchors: [[0, 0], [30, 0]], start: 0, goal: 1, build: [-1, -6, 31, 11],
    materials: M3, vehicles: [v('truck')],
  },
  {
    id: '3-6', name: 'Bergpass', biome: 'mountain', time: 'dusk',
    task: 'Das Ziel liegt 5 m höher als der Start. Der Lastwagen muss die Steigung schaffen.',
    hint: 'Steilere Stellen als 15 % kosten den Lastwagen viel Kraft. Eine gleichmässige Rampe ist am besten.',
    ground: flat([[0, 0], [0, -18], [34, -18], [34, 5]]), water: null,
    anchors: [[0, 0], [34, 5], [0, -5], [34, -2]], start: 0, goal: 1, build: [-1, -12, 35, 13],
    materials: M3, vehicles: [v('truck')],
  },

  // ---------------- 4 Schwertransporte ----------------
  {
    id: '4-1', name: 'Betonpfeiler', biome: 'industry', time: 'morning',
    task: 'Ein tiefer Kanal mit zwei Fundamenten am Grund. Zwei Lastwagen.',
    hint: 'Beton ist schwer, aber sehr druckfest: ideal für hohe Pfeiler. Zug verträgt er kaum.',
    ground: box(30, 11), water: -6,
    anchors: [[0, 0], [30, 0], [10, -11], [20, -11]], start: 0, goal: 1, build: [-1, -11, 31, 7],
    materials: M4, vehicles: [v('truck'), v('truck', 2)],
  },
  {
    id: '4-2', name: 'Der Transformator', biome: 'industry', time: 'noon',
    task: 'Ein Schwertransport mit 64 Tonnen. In langen Feldern bricht die normale Fahrbahn unter den Achsen.',
    hint: 'Die verstärkte Strasse trägt die Achsen auch in 5 m langen Feldern. Normale Strasse geht nur mit kurzen Feldern von höchstens 3 m.',
    ground: box(20, 6), water: -4.5,
    anchors: [[0, 0], [20, 0], [0, -3], [20, -3]], start: 0, goal: 1, build: [-1, -5.8, 21, 8],
    materials: M4, vehicles: [v('heavy')],
  },
  {
    id: '4-3', name: 'Hafenbrücke', biome: 'coast', time: 'afternoon',
    task: 'Über das Hafenbecken: Schwertransport und Lastwagen. Am Grund liegen zwei Fundamente.',
    hint: 'Hohe Pfeiler aus Beton, darauf ein Fachwerk aus Stahl.',
    ground: box(40, 12), water: -4,
    anchors: [[0, 0], [40, 0], [13, -12], [27, -12]], start: 0, goal: 1, build: [-1, -12, 41, 8],
    materials: M4, vehicles: [v('heavy'), v('truck', 6)],
  },
  {
    id: '4-4', name: 'Kieswerk', biome: 'industry', time: 'noon',
    task: 'Drei voll beladene Kipplaster, je 30 Tonnen.',
    hint: 'Mehrere schwere Achsen dicht hintereinander. Kurze Fahrbahnfelder verkleinern die Biegung zwischen den Knoten.',
    ground: flat([[0, 0], [0, -10], [26, -10], [26, 0]]), water: null,
    rocks: [[[11.5, -10.2], [12, -9], [14, -9], [14.5, -10.2]]],
    anchors: [[0, 0], [26, 0], [0, -4], [26, -4], [13, -9]], start: 0, goal: 1, build: [-1, -9.8, 27, 8],
    materials: M4, vehicles: [v('dump'), v('dump', 2), v('dump', 4)],
  },
  {
    id: '4-5', name: 'Erntezeit', biome: 'meadow', time: 'evening',
    task: 'Zwei Traktoren mit vollen Heuwagen. Das Budget des Bauernhofs ist knapp.',
    hint: 'Holz ist günstig. Stahl nur dort, wo Holz nicht reicht.',
    ground: flat([[0, 0], [0, -5], [18, -5], [18, -1.5]]), water: -4.4,
    anchors: [[0, 0], [18, -1.5], [0, -2.5], [18, -3.5]], start: 0, goal: 1, build: [-1, -4.8, 19, 7],
    materials: ['road', 'wood', 'steel'], vehicles: [v('tractor'), v('tractor', 3)],
  },
  {
    id: '4-6', name: 'Die Waage', biome: 'industry', time: 'afternoon',
    task: 'Der Schwertransport hält auf der Brücke vier Sekunden zum Wägen an.',
    hint: 'Ein Halt mit 64 Tonnen erzeugt beim Bremsen und Anfahren grosse Längskräfte.',
    ground: flat([[0, 0], [0, -8], [24, -8], [24, 0]]), water: null,
    rocks: [[[10.6, -8.2], [11.2, -7], [12.8, -7], [13.4, -8.2]]],
    anchors: [[0, 0], [24, 0], [0, -4], [24, -4], [12, -7]], start: 0, goal: 1, build: [-1, -7.8, 25, 8],
    materials: M4, vehicles: [v('heavy')], stops: [{ x: 20, wait: 4 }],
  },

  // ---------------- 5 Bewegliche Brücken ----------------
  {
    id: '5-1', name: 'Die Zugbrücke', biome: 'castle', time: 'morning',
    task: 'Ein Boot fährt durch den Burggraben. Danach will ein Auto hinüber.',
    hint: 'Ein Hydraulikzylinder von unten hebt die Brücke um den linken Ankerpunkt. Rechts liegt die Spitze nur auf dem Ufer auf: Setze dort mit «Gelenke» ein Trenngelenk.',
    ground: box(10, 4.5), water: -2.4,
    anchors: [[0, 0], [12, 0], [0, -2.2]], start: 0, goal: 1, build: [-1, -2.2, 13, 7],
    materials: M5, joints: true, vehicles: [v('car', 2)], stops: [{ x: -3, until: 10.6, closed: true }],
    ships: [{ x0: 2.5, x1: 8, top: 3, t0: 4.6, t1: 12.9, kind: 'boat' }], phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }],
  },
  {
    id: '5-2', name: 'Die Klappbrücke', biome: 'coast', time: 'noon',
    task: 'Ein Segelboot mit hohem Mast. Zwei Brückenklappen müssen sich in der Mitte trennen.',
    hint: 'Setze mit dem Werkzeug «Gelenke» in der Mitte ein Trenngelenk: Linke und rechte Seite hängen dann nicht mehr zusammen.',
    ground: box(24, 6), water: -3,
    anchors: [[0, 0], [24, 0], [0, -3], [24, -3]], start: 0, goal: 1, build: [-1, -5.8, 25, 9],
    materials: M5, joints: true, vehicles: [v('truck', 2), v('car', 3)], stops: [{ x: -3, until: 10.6, closed: true }],
    ships: [{ x0: 8, x1: 16, top: 8, t0: 4.6, t1: 12.9, kind: 'sail' }], phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }],
  },
  {
    id: '5-3', name: 'Zwei Schiffe', biome: 'river', time: 'afternoon',
    task: 'Zwei Schiffe kommen nacheinander. Dazwischen und danach fährt je ein Auto über die Brücke.',
    hint: 'Die Ampel vor der Brücke hält die Autos zurück, bis die Brücke unten und verriegelt ist. Gruppe A öffnet zweimal. Schliesst die Brücke zu langsam, wird es knapp.',
    ground: box(20, 6), water: -3,
    anchors: [[0, 0], [20, 0], [0, -3], [20, -3]], start: 0, goal: 1, build: [-1, -5.8, 21, 9],
    materials: M5, joints: true, vehicles: [v('car', 2), v('van', 3)],
    stops: [{ x: -3, until: 10.6, closed: true, veh: [0] }, { x: -3, until: 30.6, closed: true, veh: [1] }],
    ships: [{ x0: 6, x1: 14, top: 5, t0: 4.6, t1: 12.9, kind: 'barge' }, { x0: 6, x1: 14, top: 5, t0: 24.6, t1: 32.9, kind: 'barge' }],
    phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }, { t: 20.3, g: 'A', on: 1 }, { t: 30.6, g: 'A', on: 0 }],
    timeLimit: 60,
  },
  {
    id: '5-4', name: 'Gegengewicht', biome: 'industry', time: 'evening',
    task: 'Nur schwache, langsame Hydraulik (höchstens 200 kN). Die 13 m lange Klappe ist zu schwer, um sie direkt zu heben.',
    hint: 'Eine Klappe mit Gegengewicht ist wie eine Wippe: Schwerer Beton hinter dem Drehpunkt gleicht das Gewicht der Klappe aus. Das Ende hinter dem Drehpunkt senkt sich in die Grube, ohne an die Mauer zu stossen.',
    ground: flat([[-8, 0], [-8, -6], [-1, -6], [-1, -1.4], [0, -1.4], [0, -7], [12, -7], [12, 0]]), water: -3.5,
    pylons: [{ x: -0.5, y0: -1.4, y1: 0, kind: 'bearing' }],
    anchors: [[-8, 0], [14, 0], [-0.5, 0], [0, -3], [-8, -3]], start: 0, goal: 1, build: [-9, -5.8, 15, 8],
    materials: M5, joints: true, hydMax: 200e3, hydSpeed: 0.6, vehicles: [v('car', 2), v('van', 3)], stops: [{ x: -11, until: 10.6, closed: true }],
    ships: [{ x0: 3.5, x1: 11.5, top: 5.5, t0: 4.6, t1: 12.9, kind: 'sail' }], phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }],
  },
  {
    id: '5-5', name: 'Hochspannung', biome: 'river', time: 'dusk',
    task: 'Über dem Fluss hängt eine Stromleitung. Keine Klappe darf sie berühren, auch nicht beim Öffnen.',
    hint: 'Kurze Klappen brauchen weniger Höhe. Feste Felder auf den Pfeilern verkürzen die beweglichen Teile. Die Klappen drehen sich in einem Gelenk über dem Pfeiler.',
    ground: flat([[0, 0], [1, -6], [31, -6], [32, 0]]), water: -3,
    rocks: [[[5.6, -6.2], [6, -3], [9.4, -3], [9.8, -6.2]], [[22.2, -6.2], [22.6, -3], [26, -3], [26.4, -6.2]]],
    anchors: [[0, 0], [32, 0], [7, -3], [25, -3], [9.2, -3], [22.8, -3]], start: 0, goal: 1, build: [-1, -5.8, 33, 8.5],
    noGo: [{ r: [-2, 9.2, 34, 9.6], label: 'Stromleitung', sim: true }],
    materials: M5, joints: true, vehicles: [v('van', 2), v('car', 3)], stops: [{ x: -3, until: 10.6, closed: true }],
    ships: [{ x0: 10.5, x1: 21.5, top: 5.5, t0: 4.6, t1: 12.9, kind: 'barge' }], phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }],
  },
  {
    id: '5-6', name: 'Hafeneinfahrt', biome: 'coast', time: 'evening',
    task: 'Ein grosses Segelschiff braucht 12 m Höhe. Danach kommen Lastwagen und Bus.',
    hint: 'Grosse Klappen sind schwer. Hydraulik weit vom Drehpunkt entfernt braucht weniger Kraft, aber mehr Hub.',
    ground: box(30, 9), water: -4,
    anchors: [[0, 0], [30, 0], [0, -4], [30, -4], [0, -8], [30, -8]], start: 0, goal: 1, build: [-1, -8.8, 31, 9],
    materials: M5, joints: true, vehicles: [v('truck', 2), v('bus', 4)], stops: [{ x: -3, until: 10.6, closed: true }],
    ships: [{ x0: 10.5, x1: 19.5, top: 12, t0: 4.6, t1: 12.9, kind: 'tall' }], phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }],
  },

  // ---------------- 6 Extreme ----------------
  {
    id: '6-1', name: 'Eisige Steigung', biome: 'winter', time: 'morning', ice: true,
    task: 'Glatteis! Das Ziel liegt 6 m höher. Auf zu steilen Stellen drehen die Räder durch.',
    hint: 'Auf Eis greifen die Reifen nur noch schwach. Die Steigung muss überall gleich flach sein.',
    ground: flat([[0, 0], [0, -20], [38, -20], [38, 6]]), water: -19.5,
    anchors: [[0, 0], [38, 6], [0, -5], [38, 0], [19, -20]], start: 0, goal: 1, build: [-1, -19.8, 39, 14],
    materials: M5, joints: true, vehicles: [v('truck')],
  },
  {
    id: '6-2', name: 'Der Abgrund', biome: 'canyon', time: 'dusk',
    task: '70 m Spannweite. Zwei hohe Pylone, sonst nur die Fahrbahnenden.',
    hint: 'Eine Hängebrücke allein biegt sich unter jedem Fahrzeug stark durch. Ein leichter Versteifungsträger entlang der Fahrbahn verteilt die Radlasten.',
    ground: box(70, 40), water: null,
    pylons: [{ x: -1.5, y0: 0, y1: 18 }, { x: 71.5, y0: 0, y1: 18 }],
    anchors: [[0, 0], [70, 0], [-1.5, 18], [71.5, 18]], start: 0, goal: 1, build: [-2, -10, 72, 20],
    materials: M5, joints: true, vehicles: [v('car'), v('van', 1.5), v('van', 3)],
  },
  {
    id: '6-3', name: 'Schwerlast am Berg', biome: 'mountain', time: 'noon',
    task: 'Der Schwertransport über eine 40 m breite Schlucht.',
    hint: 'Ein Felskopf am Grund erlaubt einen hohen Pfeiler. Dann bleiben zwei Felder zu 20 m.',
    ground: box(40, 24), water: null,
    rocks: [[[17, -24.2], [18.5, -16], [20, -15], [21.5, -16], [23, -24.2]]],
    anchors: [[0, 0], [40, 0], [0, -10], [40, -10], [20, -15]], start: 0, goal: 1, build: [-1, -15, 41, 9],
    materials: M5, joints: true, vehicles: [v('heavy')],
  },
  {
    id: '6-4', name: 'Die Sprungschanze', biome: 'desert', time: 'afternoon',
    task: 'Das Budget reicht nicht für eine ganze Brücke. Der Sportwagen ist schnell genug für einen Sprung.',
    hint: 'Eine Rampe mit etwa 20 % Steigung. Je höher und steiler, desto weiter fliegt der Wagen. Eine Landerampe ist erlaubt, muss aber einen harten Stoss aushalten.',
    ground: box(30, 30), water: null,
    anchors: [[0, 0], [30, 0], [0, -3], [30, -3]], start: 0, goal: 1, build: [-1, -6, 31, 8],
    materials: M5, joints: true, vehicles: [v('sport')], spawnX: -60, gapOk: true,
  },
  {
    id: '6-5', name: 'Hängende Gärten', biome: 'mountain', time: 'morning',
    task: 'Unter der Strasse ist nichts. Über der Schlucht spannt sich ein Felsbogen mit Ankerpunkten.',
    hint: 'Die Fahrbahn kann an Seilen vom Felsbogen herabhängen.',
    ground: box(32, 40), water: null,
    rocks: [[[-6, 14], [2, 13], [8, 15.5], [16, 16.5], [24, 15.5], [30, 13], [38, 14], [38, 22], [16, 23], [-6, 22]]],
    anchors: [[0, 0], [32, 0], [8, 15.5], [16, 16.5], [24, 15.5]], start: 0, goal: 1, build: [-1, -6, 33, 15],
    materials: M5, joints: true, vehicles: [v('car'), v('truck', 2)],
  },
  {
    id: '6-6', name: 'Meisterprüfung', biome: 'coast', time: 'dusk',
    task: '56 m Hafen mit zwei Pfeilern. Zuerst läuft ein Schiff ein, dann fahren Bus, Lastwagen und Auto.',
    hint: 'Feste Felder auf den Pfeilern, dazwischen eine bewegliche Doppelklappe. Über den Pfeilern drehen sich die Klappen in Gelenken, in der Mitte trennt sie ein Trenngelenk.',
    ground: box(56, 10), water: -3.5,
    rocks: [[[14.6, -10.2], [15, -3], [17, -3], [17.4, -10.2]], [[38.6, -10.2], [39, -3], [41, -3], [41.4, -10.2]]],
    anchors: [[0, 0], [56, 0], [16, -3], [40, -3], [0, -4], [56, -4]], start: 0, goal: 1, build: [-1, -9.8, 57, 10],
    materials: M5, joints: true, vehicles: [v('bus', 2), v('truck', 4), v('car', 6)], stops: [{ x: -3, until: 10.6, closed: true }],
    ships: [{ x0: 22, x1: 34, top: 8, t0: 4.6, t1: 12.9, kind: 'sail' }], phases: [{ t: 0.3, g: 'A', on: 1 }, { t: 10.6, g: 'A', on: 0 }],
  },
];

// Budgets: 2 stars within the budget, 3 stars at or below star3 without any damage. Both were
// set from tested reference solutions (see tests/bridge.test.mjs).
export const BUDGETS = {
  '1-1': [1500, 1200], '1-2': [5500, 4600], '1-3': [6000, 4700], '1-4': [9000, 7300], '1-5': [11000, 9100], '1-6': [11000, 9100],
  '2-1': [13000, 10800], '2-2': [26500, 22200], '2-3': [34000, 28200], '2-4': [26000, 21900], '2-5': [37000, 30800], '2-6': [42500, 35700],
  '3-1': [20500, 16900], '3-2': [53500, 44700], '3-3': [67000, 56200], '3-4': [42500, 35700], '3-5': [40000, 33500], '3-6': [53500, 44900],
  '4-1': [33000, 27400], '4-2': [40000, 33300], '4-3': [67000, 56100], '4-4': [39000, 32600], '4-5': [14500, 12000], '4-6': [40500, 33900],
  '5-1': [9000, 7400], '5-2': [28000, 23200], '5-3': [20500, 17100], '5-4': [23000, 19200], '5-5': [19500, 16000], '5-6': [38000, 31900],
  '6-1': [60500, 50500], '6-2': [82000, 68700], '6-3': [71000, 59500], '6-4': [7500, 6000], '6-5': [41000, 34200], '6-6': [67000, 55900],
};

for (const L of LEVELS) {
  L.ch = +L.id[0];
  L.n = +L.id.slice(2);
  const b = BUDGETS[L.id];
  L.budget = b[0]; L.star3 = b[1];
}
export const LEVEL = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
export const levelsOf = (ch) => LEVELS.filter((l) => l.ch === ch);
export const nextLevel = (id) => { const i = LEVELS.findIndex((l) => l.id === id); return LEVELS[i + 1] || null; };

// ---------------- sandbox landscapes ----------------
const ALL = ['road', 'road2', 'wood', 'steel', 'cable', 'concrete', 'hydraulic'];
export const SANDBOX = [
  { id: 'sb-bach', name: 'Kleiner Bach', desc: '12 m, flache Ufer', biome: 'meadow', time: 'morning', ground: flat([[0, 0], [0.6, -2], [1.4, -3], [10.6, -3], [11.4, -2], [12, 0]]), water: -2.4, anchors: [[0, 0], [12, 0], [0.3, -0.8], [11.7, -0.8]], build: [-4, -2.8, 16, 10] },
  { id: 'sb-fluss', name: 'Flusstal', desc: '32 m, zwei Fundamente', biome: 'river', time: 'noon', ground: flat([[0, 0], [1, -6], [31, -6], [32, 0]]), water: -4, rocks: [[[10, -6.2], [10.2, -3.5], [11.8, -3.5], [12, -6.2]], [[20, -6.2], [20.2, -3.5], [21.8, -3.5], [22, -6.2]]], anchors: [[0, 0], [32, 0], [11, -3.5], [21, -3.5]], build: [-4, -5.8, 36, 14] },
  { id: 'sb-schlucht', name: 'Tiefe Schlucht', desc: '50 m, Pylone 16 m', biome: 'canyon', time: 'afternoon', ground: box(50, 34), anchors: [[0, 0], [50, 0], [0, -6], [50, -6], [0, -12], [50, -12], [-1.5, 16], [51.5, 16]], pylons: [{ x: -1.5, y0: 0, y1: 16 }, { x: 51.5, y0: 0, y1: 16 }], build: [-4, -20, 54, 20] },
  { id: 'sb-bucht', name: 'Weite Bucht', desc: '80 m, Meer, zwei Pfeiler', biome: 'coast', time: 'evening', ground: box(80, 12), water: -4, rocks: [[[24.5, -12.2], [25, -4.5], [27, -4.5], [27.5, -12.2]], [[52.5, -12.2], [53, -4.5], [55, -4.5], [55.5, -12.2]]], anchors: [[0, 0], [80, 0], [26, -4.5], [54, -4.5], [-1.5, 20], [81.5, 20]], pylons: [{ x: -1.5, y0: 0, y1: 20 }, { x: 81.5, y0: 0, y1: 20 }], build: [-4, -12, 84, 22] },
  { id: 'sb-wueste', name: 'Wüstencanyon', desc: '40 m, Felsbänder', biome: 'desert', time: 'noon', ground: flat([[0, 0], [0, -8], [3, -8.5], [3.5, -24], [36.5, -24], [37, -8.5], [40, -8], [40, 0]]), anchors: [[0, 0], [40, 0], [1.5, -8.25], [38.5, -8.25]], build: [-4, -16, 44, 14] },
  { id: 'sb-pass', name: 'Winterpass', desc: '36 m, Ziel 6 m höher, Glatteis', biome: 'winter', time: 'morning', ice: true, ground: flat([[0, 0], [0, -20], [36, -20], [36, 6]]), water: -19.5, anchors: [[0, 0], [36, 6], [0, -6], [36, -1]], build: [-4, -19, 40, 16] },
  { id: 'sb-kanal', name: 'Industriekanal', desc: '24 m, Schifffahrt', biome: 'industry', time: 'dusk', ground: box(24, 8), water: -3.5, anchors: [[0, 0], [24, 0], [0, -4], [24, -4]], build: [-4, -7.8, 28, 14], ships: [{ x0: 6, x1: 18, top: 8, t0: 6, t1: 14, kind: 'barge' }] },
];
for (const s of SANDBOX) { s.start = 0; s.goal = 1; s.materials = ALL; s.joints = true; s.sandbox = true; s.budget = Infinity; s.star3 = Infinity; }
export const SANDBOX_BY = Object.fromEntries(SANDBOX.map((s) => [s.id, s]));
