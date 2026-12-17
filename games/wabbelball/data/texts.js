// All texts of Wabbelball in one place (German). Screens take their words from here; texts that
// depend on values are small functions.
export const T = {
  title: 'Wabbelball',
  subtitle: 'Strand-Volleyball mit wabbeligen Figuren',

  menu: {
    play: 'Spielen', playSub: 'Schnelles Match gegen den Computer',
    single: 'Einzelspieler', singleSub: 'Gegner, Modus und Strand wählen',
    local: 'Lokaler Mehrspieler', localSub: 'Zu zweit an einem Gerät',
    online: 'Online', onlineSub: 'Private Räume und Gegnersuche',
    training: 'Training', trainingSub: 'Übungen und Anleitung',
    custom: 'Individualisierung', customSub: 'Farben, Looks, Bälle, Strände',
    progress: 'Fortschritt', progressSub: 'Stufe, Freischaltungen, Erfolge',
    stats: 'Statistiken', statsSub: 'Alle Zahlen deiner Matches',
    replays: 'Wiederholungen', replaysSub: 'Matches ansehen und teilen',
    settings: 'Einstellungen', settingsSub: 'Grafik, Ton, Steuerung',
    help: 'Spielanleitung', helpSub: 'Regeln und Steuerung',
    back: 'Zurück zur Spieleübersicht',
    continueTitle: 'Weiter, wo du warst',
    level: (n) => `Stufe ${n}`,
  },

  common: {
    back: 'Zurück', close: 'Schliessen', ok: 'OK', cancel: 'Abbrechen', start: 'Los geht\'s', save: 'Speichern', reset: 'Zurücksetzen',
    yes: 'Ja', no: 'Nein', on: 'An', off: 'Aus', locked: 'Gesperrt', new: 'Neu', ready: 'Bereit', notReady: 'Nicht bereit', copy: 'Kopieren', copied: 'Kopiert',
    choose: 'Auswählen', chosen: 'Ausgewählt', delete: 'Löschen', play: 'Abspielen', next: 'Weiter', previous: 'Zurück', you: 'Du', computer: 'Computer',
    loading: 'Wird geladen …', error: 'Etwas ist schiefgelaufen.',
  },

  modes: {
    quick: { name: 'Schnelles Match', desc: '5 Punkte, Rally-Point, kurze Pausen. Ideal für zwischendurch.' },
    standard: { name: 'Standard', desc: '15 Punkte mit Aufschlagrecht wie im Klassiker: nur wer aufschlägt, punktet.' },
    bo3: { name: 'Best of 3', desc: 'Zwei Gewinnsätze zu 15 Punkten, Rally-Point.' },
    bo5: { name: 'Best of 5', desc: 'Drei Gewinnsätze zu 11 Punkten, Rally-Point.' },
    rally: { name: 'Rally-Point', desc: '15 Punkte, jeder Ballwechsel zählt einen Punkt.' },
    custom: { name: 'Benutzerdefiniert', desc: 'Punkte, Sätze, Vorsprung, Berührungen und Zählweise selbst festlegen.' },
  },
  rules: {
    points: 'Punkte pro Satz', sets: 'Gewinnsätze', winBy: 'Vorsprung', touches: 'Berührungen pro Seite', scoring: 'Zählweise', serve: 'Aufschlag nach Punkt',
    first: 'Erster Aufschlag', pace: 'Pausen', decider: 'Entscheidungssatz',
    sideout: 'Aufschlagrecht (klassisch)', rally: 'Rally-Point',
    winner: 'Wer den Punkt macht', alternate: 'Abwechselnd', loser: 'Wer den Punkt verliert',
    left: 'Links', right: 'Rechts', random: 'Zufall', normal: 'Normal', quick: 'Kurz', deciderSame: 'wie die anderen Sätze',
  },

  ai: {
    levels: {
      beginner: { name: 'Anfänger', desc: 'Reagiert spät, lässt viele Bälle fallen und spielt dir freundliche Bälle zu. Zum Reinkommen.' },
      easy: { name: 'Leicht', desc: 'Spielt die meisten Bälle zurück, verschätzt sich aber ab und zu.' },
      normal: { name: 'Normal', desc: 'Solide Abwehr, gelegentliche Angriffe.' },
      hard: { name: 'Schwer', desc: 'Schnell, platziert die Bälle und schmettert.' },
      expert: { name: 'Experte', desc: 'Liest jeden Ball, lernt deine Lieblingsecken.' },
    },
    styles: {
      allround: 'Allrounder', angriff: 'Angreifer', abwehr: 'Abwehrspieler', taktik: 'Taktiker', netz: 'Netzspieler',
    },
    styleDesc: {
      allround: 'Ausgewogen in allem.', angriff: 'Sucht den Schmetterball.', abwehr: 'Holt fast alles, greift selten an.', taktik: 'Spielt in die freien Ecken.', netz: 'Steht nah am Netz und blockt.',
    },
    adaptive: 'Mitwachsende KI', adaptiveDesc: 'Passt die Stärke während des Matches an deinen Spielstand an.',
    states: { warten: 'wartet', zurueck: 'läuft zurück', annahme: 'Annahme', zuspiel: 'Zuspiel', angriff: 'Angriff', block: 'Block', aufschlag: 'Aufschlag' },
  },

  hud: {
    set: (n) => `Satz ${n}`, serve: (name) => `Aufschlag: ${name}`, point: 'Punkt', sideout: 'Aufschlagwechsel', setPoint: 'Satzball', matchPoint: 'Matchball',
    setFor: (name) => `Satz für ${name}`, winner: (name) => `${name} gewinnt!`, touches: 'Berührungen', fault4: (n) => `${n}. Berührung – Fehler`,
    ground: 'Ball im Sand', pause: 'Pause', go: 'Los!', training: 'Training', replay: 'Wiederholung', offscreen: 'Ball oben', skip: 'Überspringen',
  },

  pause: {
    title: 'Pause', resume: 'Weiterspielen', restart: 'Neu starten', settings: 'Einstellungen', help: 'Steuerung und Regeln', quit: 'Match beenden',
    quitConfirm: 'Match wirklich beenden? Das laufende Match wird nicht gewertet.', onlineNote: 'Online läuft das Spiel weiter, solange das Menü offen ist.',
    restartConfirm: 'Match neu starten? Der aktuelle Spielstand geht verloren.',
  },

  results: {
    title: 'Ergebnis', win: 'Sieg!', lose: 'Niederlage', draw: 'Match beendet', winner: (n) => `${n} gewinnt`, again: 'Revanche', menu: 'Zum Menü', replay: 'Wiederholung ansehen', saveReplay: 'Wiederholung speichern', saved: 'Gespeichert',
    // the other player left the online match
    forfeitWin: 'Du hast gewonnen!', forfeitLeft: 'Dein Gegner hat das Match verlassen.', forfeitLost: 'Dein Gegner hat die Verbindung verloren und ist nicht zurückgekommen.',
    forfeitNote: 'Die Erfahrung für den Sieg zählt so weit, wie das Match gespielt wurde.', searchNew: 'Neuen Gegner suchen', playAgain: 'Erneut spielen', mainMenu: 'Hauptmenü',
    xp: 'Erfahrung', levelUp: (n) => `Stufe ${n} erreicht!`, unlocked: 'Freigeschaltet', achievements: 'Erfolge', stats: 'Match-Statistik',
    rows: {
      points: 'Punkte', hits: 'Ballberührungen', smashes: 'Schmetterbälle', blocks: 'Blocks', aces: 'Asse', servePoints: 'Punkte bei eigenem Aufschlag', sideouts: 'Aufschlag zurückgeholt', faultsGround: 'Bälle im eigenen Sand', faultsTouches: 'Berührungsfehler', jumps: 'Sprünge', bestStreak: 'Längste Punkteserie',
    },
    match: { longestRally: 'Längster Ballwechsel', rallies: 'Ballwechsel', duration: 'Dauer', maxBall: 'Schnellster Ball', setScores: 'Sätze' },
    xpLines: { base: 'Gespielt', points: 'Eigene Punkte', win: 'Sieg', forfeitWin: 'Sieg (Gegner hat verlassen)', level: 'Gegnerstärke', rally: 'Lange Ballwechsel', first: 'Erstes Match des Tages', training: 'Übung', online: 'Online-Match', local: 'Lokales Match (geteilt)' },
  },

  single: {
    title: 'Einzelspieler', opponent: 'Gegner', level: 'Stärke', style: 'Spielstil', mode: 'Modus', map: 'Strand', side: 'Deine Seite', start: 'Match starten',
    records: (w, l) => `Bilanz: ${w} Siege, ${l} Niederlagen`,
  },
  local: {
    title: 'Lokaler Mehrspieler', p: (n) => `Spieler ${n}`, name: 'Name', color: 'Farbe', skin: 'Look', device: 'Eingabegerät', keys: 'Tasten', ready: 'Bereit', bothReady: 'Beide bereit?',
    sameDevice: 'Beide Spieler nutzen dasselbe Gerät. Wähle für jeden ein eigenes.', sameColor: 'Die Farben sind sich zu ähnlich. Wähle unterschiedliche Farben.',
    noPad: 'Dieser Controller ist nicht verbunden. Drücke eine Taste am Controller.', pressToJoin: 'Controller: Taste drücken zum Verbinden',
    tabletHint: 'Auf dem Tablet bekommt jeder Spieler seine Bildschirmhälfte.', start: 'Match starten', localNote: 'Lokale Matches zählen für Statistik und Erfahrung des Profils (Spieler 1).',
  },
  devices: { kb: 'Tastatur', kb1: 'Tastatur links (A D W)', kb2: 'Tastatur rechts (Pfeiltasten)', touch: 'Touch', touchL: 'Touch linke Hälfte', touchR: 'Touch rechte Hälfte', pad: (n, l) => `Controller ${n}${l ? `: ${l}` : ''}` },

  training: {
    title: 'Training', tutorial: 'Anleitung (7 Schritte)', tutorialSub: 'Lerne alles Wichtige Schritt für Schritt.', drills: 'Übungen', free: 'Freies Spiel gegen Übungspartner',
    best: (v) => `Bestwert: ${v}`, done: 'Geschafft!', again: 'Nochmal', nextDrill: 'Nächste Übung', exit: 'Training beenden', goal: 'Ziel',
    list: {
      serve: { name: 'Aufschlag', desc: 'Schlag 10 Aufschläge über das Netz.', goal: '10 Aufschläge' },
      receive: { name: 'Annahme', desc: 'Die Ballmaschine schlägt auf. Spiel die Bälle zurück über das Netz.', goal: '10 Rückgaben' },
      juggle: { name: 'Hochhalten', desc: 'Halte den Ball in deiner Hälfte in der Luft. Jede Berührung zählt.', goal: '25 Berührungen' },
      smash: { name: 'Schmettern', desc: 'Der Ball kommt hoch ans Netz. Spring und schlag ihn steil nach unten.', goal: '8 Schmetterbälle' },
      block: { name: 'Block', desc: 'Der Gegner greift am Netz an. Spring zum Block, bevor der Ball über das Netz fliegt.', goal: '6 Blocks' },
      target: { name: 'Zielspiel', desc: 'Triff die leuchtenden Felder in der anderen Hälfte.', goal: '8 Treffer' },
    },
    count: (n, goal) => `${n} / ${goal}`,
  },
  tutorial: {
    steps: [
      { title: 'Bewegen', text: (k) => `Lauf mit ${k.left} und ${k.right} zu den Markierungen.`, done: 'Gut gelaufen!' },
      { title: 'Springen', text: (k) => `Spring mit ${k.jump}. Halte die Taste länger gedrückt, um höher zu springen.`, done: 'Hoch hinaus!' },
      { title: 'Ball berühren', text: () => 'Lauf unter den Ball und berühre ihn. Der Ball fliegt immer von der berührten Stelle weg.', done: 'Getroffen!' },
      { title: 'Über das Netz', text: () => 'Spiel den Ball über das Netz in die andere Hälfte.', done: 'Über das Netz!' },
      { title: 'Drei Berührungen', text: () => 'Pro Seite sind höchstens drei Berührungen erlaubt. Spiel den Ball zweimal hoch und beim dritten Mal hinüber.', done: 'Perfekt eingeteilt!' },
      { title: 'Aufschlag', text: (k) => `Der Ball hängt über dir. Spring mit ${k.jump} und triff ihn so, dass er über das Netz fliegt.`, done: 'Schöner Aufschlag!' },
      { title: 'Punkt gewinnen', text: () => 'Jetzt gilt es: Mach einen Punkt gegen den Übungspartner. Der Ball muss in seiner Hälfte im Sand landen.', done: 'Punkt! Du bist bereit.' },
    ],
    progress: (i, n) => `Schritt ${i} von ${n}`, skip: 'Anleitung überspringen', finished: 'Anleitung abgeschlossen', finishedText: 'Du kennst jetzt alles Wichtige. Viel Spass am Strand!',
  },

  custom: {
    title: 'Individualisierung', colors: 'Farben', skins: 'Looks', balls: 'Bälle', maps: 'Strände', preview: 'Vorschau', equip: 'Verwenden', equipped: 'In Verwendung',
    name: 'Spielername', nameHint: 'Bis zu 16 Zeichen. Wird im Spiel und online angezeigt.', locked: (how) => `Gesperrt – ${how}`,
    physicsNote: 'Alle Bälle und Looks spielen sich exakt gleich: Sie ändern nur das Aussehen.',
  },
  unlock: {
    level: (n) => `ab Stufe ${n}`, wins: (n) => `${n} Siege`, matches: (n) => `${n} Matches gespielt`, training: (n) => `${n} Übungen abgeschlossen`,
    achievements: (n) => `${n} Erfolge`, beat: (lv) => `Besiege die KI „${lv}“`, rally: (n) => `Ballwechsel mit ${n} Berührungen`, maps: (m) => `Spiele auf „${m}“`,
  },

  progress: {
    title: 'Fortschritt', level: 'Stufe', xp: 'Erfahrung', next: (n) => `${n} EP bis zur nächsten Stufe`, max: 'Höchste Stufe erreicht', roadmap: 'Nächste Freischaltungen', achievements: 'Erfolge',
    got: (a, b) => `${a} von ${b} Erfolgen`, secret: 'Geheimer Erfolg', unlockedOn: (d) => `Erreicht am ${d}`, howXp: 'So gibt es Erfahrung: jedes Match, eigene Punkte, Siege (mehr gegen stärkere Gegner), lange Ballwechsel und abgeschlossene Übungen.',
  },

  stats: {
    title: 'Statistiken', overview: 'Übersicht', vsAi: 'Gegen den Computer', modes: 'Nach Modus', records: 'Rekorde', history: 'Letzte Matches', empty: 'Noch keine Matches gespielt.',
    matches: 'Matches', wins: 'Siege', losses: 'Niederlagen', winRate: 'Siegquote', points: 'Eigene Punkte', against: 'Gegenpunkte', hits: 'Ballberührungen', smashes: 'Schmetterbälle', blocks: 'Blocks', aces: 'Asse',
    playTime: 'Spielzeit', longestRally: 'Längster Ballwechsel', maxBall: 'Schnellster Ball', bestStreak: 'Längste Siegesserie', perfect: 'Siege ohne Gegenpunkt', training: 'Abgeschlossene Übungen', online: 'Online-Matches', local: 'Lokale Matches',
    kinds: { ai: 'Computer', local: 'Lokal', online: 'Online', training: 'Training' },
  },

  replays: {
    title: 'Wiederholungen', empty: 'Noch keine Wiederholungen. Nach jedem Match kannst du die Wiederholung speichern; die letzten Matches werden automatisch behalten.',
    auto: 'Automatisch behalten', fav: 'Favorit', unfav: 'Kein Favorit mehr', import: 'Wiederholung einfügen', importHint: 'Füge hier einen Wiederholungs-Code ein, den du von jemandem bekommen hast.',
    export: 'Code kopieren', exportHint: 'Dieser Code enthält das ganze Match. Wer ihn in Wabbelball einfügt, kann es ansehen.', highlights: 'Highlights', full: 'Ganzes Match',
    speed: 'Tempo', play: 'Abspielen', pause: 'Anhalten', stepBack: '5 s zurück', stepFwd: '5 s vor', toStart: 'Zum Anfang', mismatch: 'Diese Wiederholung passt nicht zu dieser Spielversion und kann abweichen.',
    deleteConfirm: 'Diese Wiederholung löschen?', imported: 'Wiederholung eingefügt.', storeFull: 'Der Speicher für Wiederholungen ist voll. Die ältesten automatischen Wiederholungen wurden entfernt.',
    noStore: 'Wiederholungen können in diesem Browser nicht dauerhaft gespeichert werden (privater Modus?). Sie bleiben bis zum Schliessen erhalten.',
  },

  settings: {
    title: 'Einstellungen', tabs: { game: 'Spiel', video: 'Grafik', audio: 'Ton', controls: 'Steuerung', access: 'Barrierefreiheit', data: 'Daten' },
    quality: 'Grafikqualität', qualities: { auto: 'Automatisch', low: 'Niedrig', medium: 'Mittel', high: 'Hoch', ultra: 'Ultra' }, qualityHint: 'Automatisch senkt die Qualität, wenn das Gerät nicht flüssig zeichnet.',
    particles: 'Partikel (Sand, Funken, Konfetti)', particleLevels: ['Aus', 'Wenige', 'Normal', 'Viele'], anim: 'Bewegte Umgebung (Wolken, Wellen, Palmen)', parallax: 'Tiefenwirkung beim Ballflug', fps: 'Bildrate anzeigen',
    master: 'Gesamtlautstärke', sfx: 'Effekte', menu: 'Menügeräusche', ambience: 'Umgebung (Meer, Wind)', mute: 'Stumm',
    names: 'Namen über den Figuren', trajectory: 'Ball-Markierung am oberen Rand', defaultMap: 'Strand für Schnelles Match', randomMap: 'Zufällig',
    calm: 'Bewegungen reduzieren', calmHint: 'Keine Kamerafahrten, kein Wabbeln, ruhige Umgebung.', contrast: 'Hoher Kontrast der Oberfläche', uiScale: 'Schriftgrösse', uiScales: ['Normal', 'Gross', 'Sehr gross'],
    colorHelp: 'Farbhilfe: Seiten zusätzlich mit Mustern markieren',
    keyboard: 'Tastatur', set1: 'Spieler 1 / Tastenset links', set2: 'Spieler 2 / Tastenset rechts', left: 'Links', right: 'Rechts', jump: 'Springen', press: 'Taste drücken … (Esc bricht ab)',
    conflict: (key, who) => `„${key}“ war schon für ${who} belegt und wurde dort entfernt.`, reserved: 'Diese Taste ist für das Menü reserviert.', resetKeys: 'Standardbelegung',
    gamepad: 'Controller', deadzone: 'Totzone des Sticks', vibration: 'Vibration', padJump: 'Springen-Taste', padPress: 'Taste am Controller drücken …', noPads: 'Kein Controller erkannt. Verbinde einen Controller und drücke eine Taste.',
    touch: 'Touch', touchSize: 'Grösse der Touch-Tasten', touchOpacity: 'Deckkraft der Touch-Tasten', touchSwap: 'Seiten tauschen (Springen links)', touchShow: 'Touch-Tasten anzeigen', touchModes: { auto: 'Automatisch', on: 'Immer', off: 'Nie' },
    data: 'Daten', export: 'Spielstand kopieren', import: 'Spielstand einfügen', importConfirm: 'Den aktuellen Spielstand durch den eingefügten ersetzen?', resetAll: 'Alles zurücksetzen',
    resetConfirm: 'Wirklich alles zurücksetzen? Stufe, Freischaltungen, Erfolge, Statistiken und Einstellungen gehen verloren. Gespeicherte Wiederholungen werden ebenfalls gelöscht.',
    resetType: 'Tippe ZURÜCKSETZEN, um zu bestätigen.', resetWord: 'ZURÜCKSETZEN', resetDone: 'Alles wurde zurückgesetzt.', storage: (kb) => `Belegter Speicher: etwa ${kb} KB`,
    saveError: 'Der Spielstand konnte nicht gespeichert werden. Ist der Speicher des Browsers voll?', importDone: 'Spielstand übernommen.', importBad: 'Das ist kein gültiger Spielstand von Wabbelball.',
    aiAdaptive: 'Mitwachsende KI im Schnellen Match',
    autoReplay: 'Besondere Ballwechsel sofort wiederholen', autoReplayHint: 'Nach langen Ballwechseln und Schmetterbällen läuft die Szene kurz in Zeitlupe. Jede Taste überspringt sie.',
  },

  help: {
    title: 'Spielanleitung',
    goal: 'Ziel', goalText: 'Bring den Ball so über das Netz, dass er in der anderen Hälfte im Sand landet. Landet er in deiner Hälfte, ist der Ballwechsel verloren.',
    touches: 'Berührungen', touchesText: 'Jede Seite darf den Ball höchstens dreimal hintereinander berühren (einstellbar). Die vierte Berührung ist ein Fehler. Berührt der Ball dieselbe Figur mehrmals direkt hintereinander, zählt das nur einmal.',
    serve: 'Aufschlag', serveText: 'Vor jedem Ballwechsel hängt der Ball über der aufschlagenden Figur und fällt erst, wenn sie ihn berührt.',
    scoring: 'Zählweise', scoringText: 'Aufschlagrecht (klassisch): Nur wer aufschlägt, kann punkten. Gewinnt die andere Seite den Ballwechsel, bekommt sie den Aufschlag, aber keinen Punkt. Rally-Point: Jeder Ballwechsel gibt einen Punkt, wer ihn gewinnt, schlägt auf.',
    win: 'Satz und Sieg', winText: 'Ein Satz endet bei der eingestellten Punktzahl mit mindestens zwei Punkten Vorsprung. Bei 14:14 wird also weitergespielt, bis eine Seite zwei Punkte vorne liegt.',
    ball: 'Der Ball', ballText: 'Der Ball fliegt immer mit gleicher Kraft von der berührten Stelle der Figur weg: Triffst du ihn mit dem Kopf von unten, steigt er steil; triffst du ihn seitlich, fliegt er flach. Netz und Seitennetze werfen ihn zurück.',
    jump: 'Springen', jumpText: 'Halte die Sprungtaste gedrückt, um höher zu springen, lass sie früh los für einen kurzen Hüpfer.',
    controls: 'Steuerung', kb: 'Tastatur', pad: 'Controller', touch: 'Touch',
    kbRows: [['A / D', 'Spieler 1 laufen'], ['W oder Leertaste', 'Spieler 1 springen'], ['← / →', 'Spieler 2 laufen (allein: auch Spieler 1)'], ['↑', 'Spieler 2 springen'], ['Esc oder P', 'Pause'], ['Eingabe', 'Bestätigen'], ['Pfeiltasten', 'Im Menü auswählen']],
    padRows: [['Linker Stick / Steuerkreuz', 'Laufen'], ['✕ / A', 'Springen (auch Steuerkreuz hoch)'], ['Options / Menü', 'Pause'], ['○ / B', 'Zurück im Menü'], ['L1 / R1', 'Registerkarten wechseln']],
    touchRows: [['Linke Bildschirmhälfte', 'Laufen: links oder rechts von der Mitte der Tasten'], ['Rechte Bildschirmhälfte', 'Springen'], ['Zu zweit', 'Jeder Spieler bekommt eine Bildschirmhälfte mit eigenen Tasten'], ['Pausentaste oben', 'Pause']],
    tips: 'Tipps', tipsList: ['Stell dich leicht hinter den Ball: Er fliegt dann nach vorne über das Netz.', 'Ein Sprung kurz vor dem Ball gibt steile Schmetterbälle.', 'Am Netz kannst du blocken: Spring, wenn der Gegner schlägt.', 'Lange Ballwechsel bringen extra Erfahrung.'],
    original: 'Wabbelball ist ein eigenständiges Spiel. Die Spielphysik orientiert sich an klassischen Blob-Volleyball-Spielen; Figuren, Grafik, Klänge und Code sind neu.',
  },

  online: {
    title: 'Online', create: 'Privaten Raum erstellen', join: 'Raum beitreten', code: 'Raumcode', codeHint: 'Sechs Zeichen, zum Beispiel K7M2QX', search: 'Gegner suchen', cancelSearch: 'Suche abbrechen',
    searching: 'Suche nach einem Gegner …', found: (n) => `Gegner gefunden: ${n}`, waiting: 'Warte auf den zweiten Spieler …', shareCode: 'Gib diesen Code an deinen Mitspieler weiter:',
    ready: 'Bereit', notReady: 'Nicht bereit', start: 'Match starten', leave: 'Raum verlassen', host: 'Gastgeber', guest: 'Gast', you: 'Du',
    ping: (ms) => `Ping ${ms} ms`, quality: { good: 'Gute Verbindung', ok: 'Verbindung in Ordnung', bad: 'Schwache Verbindung', jitter: 'schwankend', late: 'verzögert' },
    // the other player is gone or silent: shown with a countdown (net/room.js, watch)
    waitFor: (why, name, s) => (why === 'self' ? `Deine Verbindung ist unterbrochen. Neuer Versuch … ${s} s`
      : why === 'away' ? `${name} hat das Spiel kurz verlassen (anderer Tab). Warte ${s} s …`
        : why === 'gone' ? `${name} ist nicht mehr im Raum. Warte ${s} s auf die Rückkehr …`
          : `Verbindung zu ${name} unterbrochen. Warte ${s} s …`),
    leaveConfirm: 'Wenn du das laufende Match jetzt verlässt, zählt es als Niederlage, und dein Gegner gewinnt.', leaveOk: 'Match verlassen',
    statusNoNet: 'Online-Spiel ist hier nicht verfügbar.',
    needSignIn: 'Für Online-Spiel braucht es eine Verbindung zu Spielwerk.',
    platformNote: 'Online-Matches laufen über die Spielwerk-Seite: Beide Spieler rechnen das Match mit und tauschen nur ihre Tasten aus, der Gastgeber gibt den Takt vor. Mitspielen kann jeder, der Spielwerk öffnet, auch ohne Konto.',
    // why online is off (net/room.js, reason): this browser not signed in, no connection, no online service set up
    off: {
      access: {
        title: 'Spielwerk konnte dich für Online-Spiele nicht anmelden.',
        text: 'Für Online-Matches meldet Spielwerk jeden Browser unsichtbar als Gast an. Das hat gerade nicht geklappt.',
        steps: [
          'Lade die Seite neu.',
          'Erlaube Cookies und Website-Daten für diese Seite. Im privaten Modus mancher Browser klappt es nicht.',
          'Hilft das nicht: Der Besitzer von Spielwerk muss in Firebase die anonyme Anmeldung einschalten.',
        ],
      },
      conn: {
        title: 'Die Online-Verbindung kam nicht zustande.',
        text: 'Spielwerk ist erreichbar, aber die Verbindung für Online-Matches hat nicht geklappt.',
        steps: [
          'Lade die Seite neu.',
          'Schalte ein VPN aus oder versuch es in einem anderen Netz. Schul- und Firmennetze sperren solche Verbindungen manchmal.',
          'Öffne Spielwerk in einem Webbrowser, falls du gerade eine App benutzt.',
        ],
      },
      host: {
        title: 'Online-Spiel ist hier nicht verfügbar.',
        text: 'Für diese Kopie von Spielwerk sind noch keine Online-Dienste eingerichtet (siehe ANLEITUNG.md).',
      },
    },
    offLocal: 'Allein gegen den Computer und zu zweit an einem Gerät kannst du trotzdem spielen.',
    inviteHow: 'Mitspieler einladen: Schick ihnen den Link zu Spielwerk und den Raumcode. Ein Konto brauchen sie nicht.',
    serverNote: 'Eigener Server: Wabbelball kann auch mit dem mitgelieferten Server laufen (siehe Dokumentation). Hier in Spielwerk wird er nicht benötigt.',
    errors: {
      roomFull: 'Der Raum ist bereits voll.', roomMissing: 'Zu diesem Code gibt es gerade keinen offenen Raum.', badCode: 'Der Code ist ungültig. Er hat sechs Zeichen aus Buchstaben und Ziffern.',
      timeout: 'Keine Antwort vom Mitspieler. Die Verbindung wurde getrennt.', left: 'Dein Mitspieler hat das Match verlassen.', lost: 'Die Verbindung zum Mitspieler ist abgebrochen.',
      reconnecting: 'Verbindung unterbrochen – neuer Versuch …', reconnected: 'Wieder verbunden.', version: 'Dein Mitspieler nutzt eine andere Version von Wabbelball. Ladet beide die Seite neu.',
      transport: 'Die Verbindung konnte nicht hergestellt werden.', desync: 'Der Spielstand ist auseinandergelaufen und wurde vom Gastgeber neu übernommen.', kicked: 'Der Raum wurde geschlossen.',
      cheat: 'Ungültige Daten vom Mitspieler wurden verworfen.',
      banned: 'Du bist gerade gesperrt und kannst nicht online spielen.',
      unverified: 'Das Ergebnis des Gastgebers stimmt nicht mit dem Spielverlauf überein. Es wird nicht gewertet.',
      lostSelf: 'Deine Verbindung kam nicht rechtzeitig zurück.',
      send: (code) => `Deine Daten kamen nicht im Raum an (${code}). Lade die Seite neu und versuch es nochmals.`,
    },
    winLeave: 'Wenn du das laufende Match jetzt verlässt, zählt es als Niederlage, und dein Gegner gewinnt.',
    abandonedNote: 'Das Match wird für niemanden gewertet.',
    abandoned: 'Match abgebrochen.', pause: 'Online gibt es keine Pause. Das Menü ist offen, das Match läuft weiter.',
    rematch: 'Revanche anfragen', rematchAsked: 'Revanche angefragt …', rematchOffer: (n) => `${n} möchte eine Revanche.`,
    players: 'Spieler im Raum', lobbyEmpty: 'Gerade sucht niemand sonst. Lass die Suche laufen oder erstelle einen privaten Raum und teile den Code.',
    hostLeft: 'Der Gastgeber hat den Raum verlassen.', modeLabel: 'Online-Match: 15 Punkte, Aufschlagrecht', choose: 'Modus des Raums',
  },

  toasts: {
    saved: 'Gespeichert.', storageOff: 'Speichern ist in diesem Browser nicht möglich. Fortschritt bleibt nur bis zum Schliessen erhalten.', recovered: 'Dein Spielstand war beschädigt. Die letzte Sicherung wurde geladen.',
    resetBroken: 'Der Spielstand war beschädigt und keine Sicherung vorhanden. Es wurde neu begonnen.', padOn: (l) => `Controller verbunden: ${l}`, padOff: 'Controller getrennt.',
    achievement: (n) => `Erfolg: ${n}`, unlocked: (n) => `Freigeschaltet: ${n}`, level: (n) => `Stufe ${n}!`, lowPerf: 'Die Grafikqualität wurde gesenkt, damit das Spiel flüssig läuft.',
    audioBlocked: 'Ton startet nach dem ersten Tippen oder Tastendruck.',
  },
};

export const fmtTime = (sec) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${m}:${String(s).padStart(2, '0')}`;
};
export const fmtDate = (ms) => {
  try { return new Date(ms).toLocaleDateString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch { return ''; }
};
export const fmtDateTime = (ms) => {
  try { return new Date(ms).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
};
