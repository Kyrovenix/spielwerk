// The machines of Pinball Arcade. Each entry: how the table is built, its rules and what
// the menus say about it. A new table only needs a module with build() and Rules and an
// entry here.
import * as neon from './neon.js';
import * as space from './space.js';
import * as jungle from './jungle.js';
import * as turbo from './turbo.js';

export const TABLES = [
  {
    id: 'neon', name: 'Neon City', color: '#ff3df2', color2: '#21e6ff', dmd: '#ff4fd8', ...neon,
    short: 'Cyberpunk-Stadt bei Nacht: Energie-Bumper, Cyber-Rampe, Stromnetz und Neon-Multiball.',
    help: [
      'Die drei Bahnen N, E und O oben erhöhen den Multiplikator. Mit den Flipperknöpfen wechselst du die beleuchteten Bahnen.',
      'Triff die drei Energieziele rechts: Die Cyber-Rampe leuchtet gelb. Der nächste Rampentreffer startet Neon-Multiball mit drei Kugeln.',
      'Im Multiball zahlen die Cyber-Rampe und der linke Orbit Jackpots. Sind beide geholt, wartet der Super-Jackpot im Datenkern.',
      'Räume die drei Stromnetz-Ziele in der Mitte ab und triff dann den Datenkern dahinter. Nach zwei erfüllten Missionen leuchtet dort die Extrakugel.',
      'Skill Shot: Plunge so, dass die Kugel in die blinkende obere Bahn fällt.',
    ],
  },
  {
    id: 'space', name: 'Space Explorer', color: '#4fd8ff', color2: '#ff9a3d', dmd: '#ff9a3d', ...space,
    short: 'Planeten-Bumper, Raketenrampe, ein Gravitationsfeld in der Mitte und Kugeln, die an der Raumstation andocken.',
    help: [
      'Jeder Planet wird nach fünf Treffern aktiv. Mars ist klein und schlägt hart, Jupiter gross und träge. Aktive Planeten zählen doppelt.',
      'Sind alle drei Planeten aktiv, kannst du an der Raumstation links andocken. Zwei angedockte Kugeln, dann die dritte: Space-Multiball.',
      'Das Gravitationsfeld in der Mitte lenkt jede Kugel ab. Räumst du die vier Asteroiden ab, fängt es die Kugel und schleudert sie zurück.',
      'Die Asteroiden schalten auch den Kickback im linken Ausgang ein. Er schiesst eine verlorene Kugel einmal zurück.',
      'Eine volle Umrundung über beide Orbits gibt den Orbit-Bonus. Die Bahnen LUNA und SOL erhöhen den Multiplikator.',
    ],
  },
  {
    id: 'jungle', name: 'Jungle Temple', color: '#ffb627', color2: '#5ce07a', dmd: '#ffcf4d', ...jungle,
    short: 'Ein Tempeltor, die Schatzkammer, ein Geheimgang, goldene Bumper und ein Totem, das über das Spielfeld wandert.',
    help: [
      'Triff die drei grünen Glyphen: zwei an der Tempelfront, eine rechts an der Wand. Dann öffnet sich das Tempeltor.',
      'Jeder Treffer in die Schatzkammer bringt einen Schatz und erhöht den Schatz-Multiplikator. Danach schliesst das Tor wieder.',
      'Nach drei Schätzen startet die Schatzkammer den Schatz-Multiball. Jackpots: Wasserfall-Rampe und Totem, dann Super-Jackpot in der Kammer.',
      '25 Drehungen am Spinner rechts öffnen den Geheimgang im linken Orbit. Er führt direkt in die Schatzkammer, auch bei geschlossenem Tor.',
      'Leuchten alle vier Ein- und Ausgangsbahnen, steigt der Multiplikator und ein Pfosten zwischen den Flippern schützt 20 Sekunden lang.',
    ],
  },
  {
    id: 'turbo', name: 'Turbo Racing', color: '#ff2b2b', color2: '#ffd23a', dmd: '#ff3b2b', ...turbo,
    short: 'Zwei Rennrampen, ein dritter Flipper, Startampel, Boxenstopp, Turbo-Modus und Multiball mit vier Kugeln.',
    help: [
      'Eine Runde besteht aus Kurve 1 (links) und Kurve 2 (rechts). Unter 6 Sekunden ist das ein Rennrekord.',
      'Nach je drei Runden öffnet der Boxenstopp rechts den Racing-Multiball mit vier Kugeln. Jede Rampe zahlt dann einen Jackpot.',
      'T-U-R-B-O oben erhöht den Multiplikator und schaltet den Turbo frei: 25 Sekunden doppelte Rampen und härtere Bumper.',
      'Die Startampel: Rot, Gelb, Grün in dieser Reihenfolge treffen. Wer zu früh Grün trifft, beginnt von vorn.',
      'Der obere Flipper links bewegt sich mit dem linken Flipperknopf. Mit ihm erreichst du den Boxenstopp und die rechte Kurve.',
    ],
  },
];
export const byId = (id) => TABLES.find((t) => t.id === id) || TABLES[0];
