// Languages of Meme Area: German and English. Spielwerk itself has no language system yet (the
// site is German); the choice is stored under spielwerk.lang, so other parts of the site can use
// it later. First visit: the browser's language decides (German for de-*, otherwise English).
// The texts of the memes are never translated.

const KEY = 'spielwerk.lang';
let lang = (() => {
  try { const v = localStorage.getItem(KEY); if (v === 'de' || v === 'en') return v; } catch { /* storage blocked */ }
  const n = (globalThis.navigator?.languages?.[0] || globalThis.navigator?.language || 'de').toLowerCase();
  return n.startsWith('de') ? 'de' : 'en';
})();
const listeners = new Set();
export const getLang = () => lang;
export function setLang(v) {
  if (v !== 'de' && v !== 'en') return;
  lang = v;
  try { localStorage.setItem(KEY, v); } catch { /* storage blocked */ }
  for (const f of [...listeners]) { try { f(v); } catch (e) { console.warn(e); } }
}
export const onLang = (f) => { listeners.add(f); return () => listeners.delete(f); };

const de = {
  title: 'Meme Area',
  tagline: 'Vorlage schnappen, Text drauf, die Runde zum Lachen bringen.',
  common: {
    back: 'Zurück', close: 'Schliessen', cancel: 'Abbrechen', ok: 'OK', yes: 'Ja', no: 'Nein', save: 'Speichern', copy: 'Kopieren', copied: 'Kopiert',
    loading: 'Lädt …', you: 'du', host: 'Host', spectator: 'Zuschauer', spectators: 'Zuschauer', players: 'Spieler', seconds: 's', on: 'An', off: 'Aus',
    retry: 'Nochmals versuchen', leave: 'Verlassen', continue: 'Weiter', send: 'Senden', remove: 'Entfernen', points: 'Punkte', round: 'Runde',
    of: 'von', unknown: 'unbekannt', more: 'Mehr', done: 'Fertig', edit: 'Bearbeiten', delete: 'Löschen', share: 'Teilen', download: 'Herunterladen',
    playerN: (n) => `Spieler ${n}`,
  },
  menu: {
    quick: 'Schnell spielen', quickSub: 'Öffentliche Lobby finden', create: 'Lobby erstellen', createSub: 'Privat, mit Code für deine Freunde',
    join: 'Beitreten', joinSub: 'Code eingeben', code: 'Lobby-Code', codePh: 'z. B. K7M2QX', watch: 'Zuschauen', watchSub: 'Ohne mitzuspielen',
    upload: 'Vorlage einreichen', mine: 'Meine Einreichungen', help: 'So geht’s', settings: 'Einstellungen', credits: 'Bildquellen',
    name: 'Dein Name', namePh: 'z. B. Memelord', avatar: 'Avatar', colour: 'Farbe', resume: 'Zurück in die Lobby', resumeSub: 'Du warst gerade in einer Partie.',
    offTitle: 'Online gerade nicht möglich', offHost: 'Für diese Kopie von Spielwerk sind keine Online-Dienste eingerichtet.',
    offConn: 'Keine Verbindung zu den Online-Diensten. Prüf dein Internet (VPN oder Schulnetz?) und lade die Seite neu.',
    offAccess: 'Die Anmeldung als Gast hat nicht geklappt. Lade die Seite neu.', templates: (n) => `${n} Vorlagen`, gifs: (n) => `${n} animiert`,
    stats: (g, w) => `${g} Partien · ${w} Siege`,
  },
  quick: { title: 'Spielersuche', searching: 'Suche eine öffentliche Lobby …', joining: 'Trete bei …', creating: 'Keine offene Lobby gefunden. Ich mache eine auf …', cancel: 'Suche abbrechen' },
  lobby: {
    title: 'Lobby', private: 'Private Lobby', public: 'Öffentliche Lobby', code: 'Code', copyCode: 'Code kopieren', copyLink: 'Einladungslink kopieren',
    shareLink: 'Einladen', linkCopied: 'Einladungslink kopiert', codeCopied: 'Code kopiert', inviteText: (c) => `Komm in meine Meme-Area-Lobby! Code: ${c}`,
    ready: 'Bereit', notReady: 'Nicht bereit', imReady: 'Ich bin bereit', notYet: 'Doch nicht bereit', start: 'Partie starten', startAnyway: 'Trotzdem starten',
    needTwo: 'Mindestens zwei Spieler nötig', waitReady: (n) => `${n} noch nicht bereit`, allReady: 'Alle bereit', waitingHost: 'Warte, bis der Host startet …',
    autoStart: (s) => `Start in ${s} s`, autoWait: 'Startet, sobald drei Spieler da sind (oder zwei eine Weile warten).', settings: 'Einstellungen',
    onlyHost: 'Nur der Host ändert die Einstellungen.', publicFixed: 'Öffentliche Lobbys spielen mit den Standardeinstellungen.', makeHost: 'Zum Host machen', kick: 'Entfernen',
    kickQ: (n) => `${n} aus der Lobby entfernen? Die Person kann nicht mehr beitreten.`, mute: 'Stummschalten', unmute: 'Stummschaltung aufheben', report: 'Melden',
    leaveQ: 'Lobby verlassen?', leaveHostQ: 'Du bist Host. Wenn du gehst, übernimmt jemand anderes.', spectating: 'Du schaust zu.', seats: (n, m) => `${n} / ${m}`,
    lateJoin: 'Du bist mitten in einer Partie dazugekommen und spielst ab der nächsten Runde mit.', emptyCats: 'Für diese Einstellungen gibt es keine Vorlagen. Wähl mehr Kategorien.',
    few: 'Zu wenige Spieler: zurück in der Lobby.', backLobby: 'Zurück in der Lobby',
  },
  set: {
    xt: 'Bekannte Templates (nur Admin)', xtOff: 'Aus', xtMix: 'Gemischt', xtOnly: 'Nur bekannte',
    xtNote: 'Ohne freie Lizenz: nur in dieser privaten Lobby und nur, solange du Host bist. Die Bilder bekommen nur die Mitspieler dieser Partie, danach werden sie gelöscht.',
    xtHost: 'Nur als Host dieser Lobby einstellbar.', xtActive: 'Bekannte Templates sind in dieser privaten Lobby eingeschaltet.',
    max: 'Maximale Spieler', rounds: 'Runden', mode: 'Spielmodus', ct: 'Zeit zum Erstellen', vt: 'Zeit pro Meme beim Abstimmen', vtAuto: 'Automatisch',
    rr: 'Rerolls pro Runde', cats: 'Kategorien', gif: 'Animierte GIF-Memes', bud: 'Meme Buddy', budTwo: 'Ab drei Spielern', spec: 'Zuschauer erlauben',
    filt: 'Familienfilter (blendet grobe Wörter aus)', late: 'Beitritt während der Partie', lead: 'Nach den Ergebnissen wartet der Host',
    catAll: 'Alle', catNone: 'Keine', count: (n) => `${n}`, none: 'leer',
  },
  modes: {
    normal: ['Normal', 'Jeder bekommt eine eigene zufällige Vorlage.'],
    same: ['Same Meme', 'Alle bekommen dieselbe Vorlage. Wer macht das beste Meme daraus?'],
    speed: ['Speed Meme', 'Nur 30 Sekunden: die schnellste Idee gewinnt.'],
    gif: ['GIF Battle', 'Nur animierte Vorlagen.'],
    noreroll: ['No Reroll', 'Keine neue Vorlage: Mach das Beste aus deiner.'],
  },
  cats: {
    classic: 'Meme-Klassiker', animals: 'Tiere', reactions: 'Reaktionen', internet: 'Internet-Memes', art: 'Kunst & Geschichte', sport: 'Sport',
    gaming: 'Gaming', streamer: 'Streamer', spongebob: 'SpongeBob', gif: 'Animierte GIFs',
  },
  round: {
    splash: (n, N) => `Runde ${n} von ${N}`, yourTpl: 'Deine Vorlage', sameTpl: 'Alle haben dieselbe Vorlage', create: 'Mach dein Meme!', timeLeft: 'Zeit',
    submit: 'Fertig!', submitted: 'Abgegeben!', waitOthers: 'Warte auf die anderen …', editAgain: 'Nochmals bearbeiten', progress: (a, b) => `${a} von ${b} fertig`,
    autoSent: 'Die Zeit ist um: Dein Meme wurde abgegeben.', noText: 'Schreib zuerst einen Text.', notPlaying: 'Diese Runde spielst du nicht mit. Ab der nächsten bist du dabei.',
    spectating: 'Die Spieler basteln gerade ihre Memes …', collecting: 'Memes werden eingesammelt …', noMemes: 'Niemand hat ein Meme abgegeben.',
    rerolls: (n) => (n === 1 ? 'noch 1 Reroll' : `noch ${n} Rerolls`), reroll: 'Neue Vorlage', rerollQ: 'Neue Vorlage nehmen? Deine Texte bleiben.', noReroll: 'Keine Rerolls übrig',
    loadError: 'Die Vorlage konnte nicht geladen werden.',
    playLoop: 'GIF abspielen',
    hurry: 'Noch 10 Sekunden!',
  },
  vote: {
    title: 'Abstimmung!', sub: 'Jedes Meme kommt einmal dran. Pfeil hoch oder runter, oder neutral.', up: 'Gefällt mir (+1000)', down: 'Gefällt mir nicht (−1000)',
    meh: 'Neutral (0)', own: 'Das ist dein Meme', spectator: 'Zuschauer stimmen nicht ab.', notPlaying: 'Du schaust diese Runde zu.', buddy: 'Meme Buddy',
    buddyHelp: 'Einmal pro Runde: Du bekommst die Hälfte der Punkte dieses Memes, auch wenn es Minuspunkte sind.', buddyDone: (k) => `Dein Buddy: Meme ${k}`,
    buddyUsed: 'Buddy schon vergeben', counter: (k, n) => `Meme ${k} von ${n}`, keys: 'Pfeiltasten: ↑ gefällt mir · ↓ gefällt mir nicht · → neutral', keysBuddy: ' · B Buddy',
    react: 'Reagieren', hidden: 'Ausgeblendet', reportMeme: 'Meme melden', hideMeme: 'Ausblenden',
  },
  res: {
    title: (n) => `Ergebnis Runde ${n}`, memes: 'Die Memes', board: 'Punktestand', by: 'von', buddyGot: (n, p) => `${n}: Buddy-Bonus ${p}`,
    votes: (u, m, d) => `▲ ${u} · • ${m} · ▼ ${d}`, buddies: (n) => (n === 1 ? '1 Buddy' : `${n} Buddys`), next: 'Nächste Runde', final: 'Zum Endergebnis', nextIn: (s) => `Weiter in ${s} s`,
    waitHost: 'Der Host macht gleich weiter …', noMeme: 'kein Meme', place: (n) => `${n}.`, roundPts: 'Runde', total: 'Gesamt', perfect: 'Perfekt!',
  },
  final: {
    title: 'Endergebnis', winner: 'gewinnt!', winners: 'gewinnen gemeinsam!', tie: 'Gleichstand', best: 'Meme der Partie', again: 'Nochmal spielen',
    leave: 'Lobby verlassen', waitHost: 'Der Host entscheidet, ob ihr nochmal spielt.', backIn: (s) => `Zurück in die Lobby in ${s} s`, you: (p) => `Du bist auf Platz ${p}`,
  },
  editor: {
    addText: 'Text', classic: 'Oben & unten', layers: 'Ebenen', text: 'Text', textPh: 'Dein Text …', font: 'Schrift', size: 'Grösse', colour: 'Farbe',
    outline: 'Umrandung', outlineW: 'Dicke', shadow: 'Schatten', align: 'Ausrichtung', left: 'Links', center: 'Mitte', right: 'Rechts', opacity: 'Deckkraft',
    bold: 'Fett', italic: 'Kursiv', upper: 'GROSS', rotate: 'Drehen', width: 'Breite', undo: 'Rückgängig', redo: 'Wiederholen', preview: 'Vorschau',
    reset: 'Zurücksetzen', resetQ: 'Alle Texte entfernen und neu anfangen?', delete: 'Text entfernen', duplicate: 'Duplizieren', front: 'Nach vorne',
    style: 'Stil', more: 'Mehr', empty: 'Tippe auf «Text», um etwas zu schreiben.', hint: 'Ziehen verschiebt, die Ecke dreht und skaliert, zwei Finger auch.',
    custom: 'Eigene Farbe', layerN: (n) => `Text ${n}`, tooMany: 'Höchstens 12 Texte.', credit: 'Vorlage',
  },
  dl: {
    title: 'Meme speichern', png: 'Als PNG speichern', gif: 'Als GIF speichern (animiert)', credit: 'Quellenangabe ins Bild schreiben', creditNeed: 'Die Lizenz dieser Vorlage verlangt eine Quellenangabe, wenn du das Meme teilst.',
    working: 'Wird erstellt …', progress: (p) => `GIF wird erstellt … ${p} %`, ready: 'Fertig!', size: (kb) => `${kb} KB`, fail: 'Das hat nicht geklappt. Versuch es nochmals.',
    shareText: 'Gemacht in Meme Area auf Spielwerk', note: 'Gespeichert wird nur auf deinem Gerät. Spielwerk bewahrt keine fertigen Memes auf.', extNote: 'Bekanntes Template ohne freie Lizenz: nur für den privaten Gebrauch, bitte nicht öffentlich teilen.',
  },
  report: {
    title: 'Melden', meme: 'Meme melden', player: 'Spieler melden', why: 'Grund', text: 'Was ist passiert? (optional)', sent: 'Danke! Die Meldung ist beim Admin.',
    fail: 'Die Meldung konnte nicht gesendet werden (zu viele Meldungen?). Versuch es später nochmals.',
    reasons: { offensive: 'Beleidigend', hate: 'Hass oder Diskriminierung', sexual: 'Sexueller Inhalt', violence: 'Gewalt', spam: 'Spam', cheat: 'Schummeln', copyright: 'Urheberrecht', other: 'Anderes' },
    hideToo: 'Für mich ausblenden',
  },
  settings: {
    title: 'Einstellungen', sound: 'Soundeffekte', music: 'Musik', volume: 'Lautstärke', language: 'Sprache', motion: 'Animationen', motionFull: 'Volle Animationen',
    motionLess: 'Weniger Bewegung', motionAuto: 'Wie das System', filter: 'Grobe Wörter bei anderen ausblenden (immer, auch ohne Familienfilter der Lobby)',
    muted: 'Stummgeschaltete Spieler', none: 'Niemand', clearRecent: 'Verlauf der gesehenen Vorlagen löschen', cleared: 'Verlauf gelöscht',
  },
  upload: {
    title: 'Vorlage einreichen', intro: 'Reiche eine eigene Meme-Vorlage ein. Nach der Prüfung durch den Admin können alle damit spielen.',
    needAccount: 'Vorlagen einreichen geht nur mit einem Spielwerk-Konto mit bestätigter E-Mail-Adresse.', toProfile: 'Zum Profil (anmelden)',
    needVerify: 'Bestätige zuerst deine E-Mail-Adresse (Link in der Mail). Dann geht es hier weiter.', banned: 'Dein Konto ist gesperrt.',
    pick: 'Bild auswählen', pickSub: 'PNG, JPEG, WebP oder GIF, höchstens 8 MB. Wird verkleinert und neu gespeichert.', name: 'Name der Vorlage', namePh: 'z. B. Katze am Montag',
    cats: 'Kategorien (1 bis 3)', source: 'Quelle oder Urheber', sourcePh: 'z. B. eigenes Foto, oder Link und Name', license: 'Rechte', rights: 'Ich habe die nötigen Rechte an diesem Bild und erlaube Spielwerk, es im Spiel zu zeigen.',
    lic: { own: 'Eigenes Werk', cc0: 'CC0 / gemeinfrei', by: 'CC BY', bysa: 'CC BY-SA', perm: 'Erlaubnis des Urhebers' },
    send: 'Zur Prüfung einreichen', sending: 'Wird gesendet …', sent: 'Eingereicht! Der Admin prüft deine Vorlage.', limit: 'Für heute sind keine weiteren Einreichungen möglich (höchstens 5 pro Tag, eine pro Minute).',
    errType: 'Diese Datei ist kein unterstütztes Bild.', errBig: 'Die Datei ist zu gross (höchstens 8 MB).', errSmall: 'Das Bild ist zu klein (mindestens 200 × 150 Pixel).',
    errDecode: 'Das Bild konnte nicht gelesen werden.', errShrink: 'Das Bild ist auch verkleinert noch zu gross. Versuch ein kürzeres GIF oder ein kleineres Bild.',
    errName: 'Gib einen Namen mit 2 bis 60 Zeichen ein.', errCats: 'Wähl 1 bis 3 Kategorien.', errRights: 'Bestätige die Rechte am Bild.', errBadName: 'Dieser Name ist nicht erlaubt.',
    errSend: 'Senden hat nicht geklappt. Versuch es nochmals.', prepared: (w, h, kb, f) => `${w} × ${h} px · ${kb} KB${f > 1 ? ` · ${f} Bilder` : ''}`, processing: 'Bild wird vorbereitet …',
  },
  mine: {
    title: 'Meine Einreichungen', empty: 'Du hast noch keine Vorlage eingereicht.', st: { p: 'Wird geprüft', a: 'Angenommen', r: 'Abgelehnt' }, why: 'Grund',
    withdraw: 'Zurückziehen', withdrawQ: 'Diese Einreichung zurückziehen?', needAccount: 'Melde dich an, um deine Einreichungen zu sehen.',
  },
  help: {
    title: 'So geht’s',
    steps: [
      ['Lobby', 'Spiel öffentlich mit anderen oder mach eine private Lobby auf und schick deinen Freunden den Code oder den Link. 2 bis 16 Spieler, Zuschauer auf Wunsch.'],
      ['Vorlage', 'Jede Runde bekommst du eine zufällige Vorlage. Gefällt sie dir nicht, nimm mit einem Reroll eine neue (so oft, wie die Lobby erlaubt).'],
      ['Meme bauen', 'Setz Texte, wohin du willst: verschieben, drehen, skalieren, Schrift, Farbe, Umrandung, Schatten. Klassisch geht es mit «Oben & unten».'],
      ['Abstimmen', 'Alle Memes kommen nacheinander. Pfeil hoch +1000, neutral 0, Pfeil runter −1000. Dein Meme bekommt den Durchschnitt aller Stimmen: Lieben es alle, gibt es 1000 Punkte.'],
      ['Meme Buddy', 'Ab drei Spielern darfst du einmal pro Runde ein fremdes Meme zum Buddy machen, während es gezeigt wird. Du bekommst die Hälfte seiner Punkte, auch Minuspunkte. Das Meme bekommt +10 pro Buddy.'],
      ['Gewinnen', 'Die Punkte aller Runden zählen zusammen. Bei Gleichstand teilt ihr euch den Platz.'],
    ],
    modes: 'Spielmodi', keys: 'Tastatur', keyList: [['Strg+Z · Strg+Y', 'Rückgängig, wiederholen'], ['Entf', 'Text entfernen'], ['Pfeiltasten', 'Text verschieben (mit Shift weiter)'], ['Abstimmen: ↑ · ↓ · →', 'gefällt mir, nicht, neutral'], ['B', 'Meme Buddy'], ['Esc', 'Fenster schliessen']],
    privacy: 'Im Online-Raum bleiben Vorlage, Texte und Positionen bis zum Rundenende. Fürs Neuladen merkt sich dieser Tab die führende Einreichung bis zum Verlassen der Partie. Downloads bleiben auf deinem Gerät.',
    rules: 'Bitte keine Beleidigungen, keine Hetze, nichts Sexuelles. Unpassende Memes und Spieler kannst du melden.',
  },
  credits: {
    title: 'Bildquellen und Lizenzen', intro: 'Die mitgelieferten Fotos, Animationen und Kunstwerke stammen von Wikimedia Commons. Bei CC BY und CC BY-SA gehört die Quellenangabe zum geteilten Meme.',
    search: 'Vorlage suchen', own: 'Eigenes Werk', source: 'Quelle', author: 'Urheber', license: 'Lizenz', commons: 'Wikimedia Commons', community: 'Von der Community',
    count: (n) => `${n} Vorlagen`,
  },
  net: {
    reconnecting: 'Verbindung unterbrochen. Verbinde neu …', reconnected: 'Wieder verbunden', rejoined: 'Du bist wieder dabei.', hostNow: 'Du bist jetzt Host.',
    hostIs: (n) => `${n} ist jetzt Host.`, joined: (n) => `${n} ist da`, left: (n) => `${n} ist gegangen`,
    err: {
      badCode: 'Dieser Code ist ungültig. Ein Code hat 6 Zeichen.', missing: 'Diese Lobby gibt es nicht (mehr).', full: 'Die Lobby ist voll.', kicked: 'Du wurdest aus der Lobby entfernt.',
      banned: 'Dein Zugang ist gesperrt.', conn: 'Keine Verbindung zur Lobby. Versuch es nochmals.', roomGone: 'Die Lobby wurde geschlossen.', submit: 'Dein Meme konnte nicht gesendet werden. Nochmals versuchen?',
      cfg: 'Die Einstellungen konnten nicht gespeichert werden.', start: 'Die Runde konnte nicht starten.', few: 'Mindestens zwei Spieler nötig.', empty: 'Für diese Einstellungen gibt es keine Vorlagen.',
      paused: 'Meme Area macht gerade Pause.',
    },
  },
  a11y: { meme: (n) => `Meme von ${n}`, tpl: (n) => `Vorlage: ${n}`, timer: (s) => `noch ${s} Sekunden` },
};

const en = {
  title: 'Meme Area',
  tagline: 'Grab a template, add your text, make the room laugh.',
  common: {
    back: 'Back', close: 'Close', cancel: 'Cancel', ok: 'OK', yes: 'Yes', no: 'No', save: 'Save', copy: 'Copy', copied: 'Copied',
    loading: 'Loading …', you: 'you', host: 'Host', spectator: 'Spectator', spectators: 'Spectators', players: 'Players', seconds: 's', on: 'On', off: 'Off',
    retry: 'Try again', leave: 'Leave', continue: 'Continue', send: 'Send', remove: 'Remove', points: 'points', round: 'Round',
    of: 'of', unknown: 'unknown', more: 'More', done: 'Done', edit: 'Edit', delete: 'Delete', share: 'Share', download: 'Download',
    playerN: (n) => `Player ${n}`,
  },
  menu: {
    quick: 'Quick play', quickSub: 'Find a public lobby', create: 'Create lobby', createSub: 'Private, with a code for your friends',
    join: 'Join', joinSub: 'Enter a code', code: 'Lobby code', codePh: 'e.g. K7M2QX', watch: 'Spectate', watchSub: 'Watch without playing',
    upload: 'Submit a template', mine: 'My submissions', help: 'How to play', settings: 'Settings', credits: 'Image credits',
    name: 'Your name', namePh: 'e.g. Memelord', avatar: 'Avatar', colour: 'Colour', resume: 'Back to the lobby', resumeSub: 'You were just in a game.',
    offTitle: 'Online play is not available right now', offHost: 'No online services are set up for this copy of Spielwerk.',
    offConn: 'No connection to the online services. Check your internet (VPN or school network?) and reload the page.',
    offAccess: 'Signing in as a guest did not work. Reload the page.', templates: (n) => `${n} templates`, gifs: (n) => `${n} animated`,
    stats: (g, w) => `${g} games · ${w} wins`,
  },
  quick: { title: 'Matchmaking', searching: 'Looking for a public lobby …', joining: 'Joining …', creating: 'No open lobby found. Opening one …', cancel: 'Cancel search' },
  lobby: {
    title: 'Lobby', private: 'Private lobby', public: 'Public lobby', code: 'Code', copyCode: 'Copy code', copyLink: 'Copy invite link',
    shareLink: 'Invite', linkCopied: 'Invite link copied', codeCopied: 'Code copied', inviteText: (c) => `Join my Meme Area lobby! Code: ${c}`,
    ready: 'Ready', notReady: 'Not ready', imReady: 'I’m ready', notYet: 'Not ready yet', start: 'Start game', startAnyway: 'Start anyway',
    needTwo: 'At least two players needed', waitReady: (n) => `${n} not ready yet`, allReady: 'Everybody is ready', waitingHost: 'Waiting for the host to start …',
    autoStart: (s) => `Starting in ${s} s`, autoWait: 'Starts as soon as three players are here (or two have waited a while).', settings: 'Settings',
    onlyHost: 'Only the host changes the settings.', publicFixed: 'Public lobbies play with the standard settings.', makeHost: 'Make host', kick: 'Remove',
    kickQ: (n) => `Remove ${n} from the lobby? They will not be able to join again.`, mute: 'Mute', unmute: 'Unmute', report: 'Report',
    leaveQ: 'Leave the lobby?', leaveHostQ: 'You are the host. If you leave, somebody else takes over.', spectating: 'You are watching.', seats: (n, m) => `${n} / ${m}`,
    lateJoin: 'You joined in the middle of a game and play from the next round on.', emptyCats: 'There are no templates for these settings. Pick more categories.',
    few: 'Not enough players: back in the lobby.', backLobby: 'Back in the lobby',
  },
  set: {
    xt: 'Well-known templates (admin only)', xtOff: 'Off', xtMix: 'Mixed', xtOnly: 'Only well-known',
    xtNote: 'No free license: only in this private lobby and only while you are the host. Only the players of this game get the pictures; they are deleted afterwards.',
    xtHost: 'Only the host of this lobby can change this.', xtActive: 'Well-known templates are switched on in this private lobby.',
    max: 'Maximum players', rounds: 'Rounds', mode: 'Game mode', ct: 'Time to create', vt: 'Time per meme when voting', vtAuto: 'Automatic',
    rr: 'Rerolls per round', cats: 'Categories', gif: 'Animated GIF memes', bud: 'Meme Buddy', budTwo: 'From three players', spec: 'Allow spectators',
    filt: 'Family filter (hides rude words)', late: 'Joining during a game', lead: 'After the results the host continues',
    catAll: 'All', catNone: 'None', count: (n) => `${n}`, none: 'empty',
  },
  modes: {
    normal: ['Normal', 'Everybody gets their own random template.'],
    same: ['Same Meme', 'Everybody gets the same template. Who makes the best meme of it?'],
    speed: ['Speed Meme', 'Only 30 seconds: the quickest idea wins.'],
    gif: ['GIF Battle', 'Animated templates only.'],
    noreroll: ['No Reroll', 'No new template: make the best of yours.'],
  },
  cats: {
    classic: 'Meme classics', animals: 'Animals', reactions: 'Reactions', internet: 'Internet memes', art: 'Art & history', sport: 'Sports',
    gaming: 'Gaming', streamer: 'Streamers', spongebob: 'SpongeBob', gif: 'Animated GIFs',
  },
  round: {
    splash: (n, N) => `Round ${n} of ${N}`, yourTpl: 'Your template', sameTpl: 'Everybody has the same template', create: 'Make your meme!', timeLeft: 'Time',
    submit: 'Done!', submitted: 'Submitted!', waitOthers: 'Waiting for the others …', editAgain: 'Edit again', progress: (a, b) => `${a} of ${b} done`,
    autoSent: 'Time is up: your meme was submitted.', noText: 'Write some text first.', notPlaying: 'You are not playing this round. From the next one you are in.',
    spectating: 'The players are making their memes …', collecting: 'Collecting the memes …', noMemes: 'Nobody submitted a meme.',
    rerolls: (n) => (n === 1 ? '1 reroll left' : `${n} rerolls left`), reroll: 'New template', rerollQ: 'Take a new template? Your texts stay.', noReroll: 'No rerolls left',
    loadError: 'The template could not be loaded.',
    playLoop: 'Play GIF',
    hurry: '10 seconds left!',
  },
  vote: {
    title: 'Voting!', sub: 'Every meme gets its turn. Arrow up or down, or neutral.', up: 'Like (+1000)', down: 'Dislike (−1000)',
    meh: 'Neutral (0)', own: 'This is your meme', spectator: 'Spectators do not vote.', notPlaying: 'You are watching this round.', buddy: 'Meme Buddy',
    buddyHelp: 'Once per round: you get half the points of this meme, even if they are negative.', buddyDone: (k) => `Your buddy: meme ${k}`,
    buddyUsed: 'Buddy already given', counter: (k, n) => `Meme ${k} of ${n}`, keys: 'Arrow keys: ↑ like · ↓ dislike · → neutral', keysBuddy: ' · B buddy',
    react: 'React', hidden: 'Hidden', reportMeme: 'Report meme', hideMeme: 'Hide',
  },
  res: {
    title: (n) => `Results round ${n}`, memes: 'The memes', board: 'Scoreboard', by: 'by', buddyGot: (n, p) => `${n}: buddy bonus ${p}`,
    votes: (u, m, d) => `▲ ${u} · • ${m} · ▼ ${d}`, buddies: (n) => (n === 1 ? '1 buddy' : `${n} buddies`), next: 'Next round', final: 'To the final results', nextIn: (s) => `Continuing in ${s} s`,
    waitHost: 'The host continues in a moment …', noMeme: 'no meme', place: (n) => `${n}.`, roundPts: 'Round', total: 'Total', perfect: 'Perfect!',
  },
  final: {
    title: 'Final results', winner: 'wins!', winners: 'win together!', tie: 'Tie', best: 'Meme of the game', again: 'Play again',
    leave: 'Leave lobby', waitHost: 'The host decides whether you play again.', backIn: (s) => `Back to the lobby in ${s} s`, you: (p) => `You finished ${p}${p % 10 === 1 && p % 100 !== 11 ? 'st' : p % 10 === 2 && p % 100 !== 12 ? 'nd' : p % 10 === 3 && p % 100 !== 13 ? 'rd' : 'th'}`,
  },
  editor: {
    addText: 'Text', classic: 'Top & bottom', layers: 'Layers', text: 'Text', textPh: 'Your text …', font: 'Font', size: 'Size', colour: 'Colour',
    outline: 'Outline', outlineW: 'Width', shadow: 'Shadow', align: 'Alignment', left: 'Left', center: 'Centre', right: 'Right', opacity: 'Opacity',
    bold: 'Bold', italic: 'Italic', upper: 'CAPS', rotate: 'Rotate', width: 'Width', undo: 'Undo', redo: 'Redo', preview: 'Preview',
    reset: 'Reset', resetQ: 'Remove all texts and start again?', delete: 'Remove text', duplicate: 'Duplicate', front: 'Bring to front',
    style: 'Style', more: 'More', empty: 'Tap “Text” to write something.', hint: 'Drag to move, the corner rotates and scales, two fingers work too.',
    custom: 'Custom colour', layerN: (n) => `Text ${n}`, tooMany: 'At most 12 texts.', credit: 'Template',
  },
  dl: {
    title: 'Save meme', png: 'Save as PNG', gif: 'Save as GIF (animated)', credit: 'Write the image credit into the picture', creditNeed: 'The license of this template asks for a credit when you share the meme.',
    working: 'Creating …', progress: (p) => `Creating GIF … ${p} %`, ready: 'Done!', size: (kb) => `${kb} KB`, fail: 'That did not work. Please try again.',
    shareText: 'Made in Meme Area on Spielwerk', note: 'It is saved on your device only. Spielwerk does not keep finished memes.', extNote: 'Well-known template without a free license: for private use only, please do not share it publicly.',
  },
  report: {
    title: 'Report', meme: 'Report meme', player: 'Report player', why: 'Reason', text: 'What happened? (optional)', sent: 'Thank you! The report went to the admin.',
    fail: 'The report could not be sent (too many reports?). Please try again later.',
    reasons: { offensive: 'Insulting', hate: 'Hate or discrimination', sexual: 'Sexual content', violence: 'Violence', spam: 'Spam', cheat: 'Cheating', copyright: 'Copyright', other: 'Other' },
    hideToo: 'Hide it for me',
  },
  settings: {
    title: 'Settings', sound: 'Sound effects', music: 'Music', volume: 'Volume', language: 'Language', motion: 'Animations', motionFull: 'Full animations',
    motionLess: 'Less motion', motionAuto: 'Like the system', filter: 'Hide rude words of others (always, even without the lobby’s family filter)',
    muted: 'Muted players', none: 'Nobody', clearRecent: 'Clear the history of seen templates', cleared: 'History cleared',
  },
  upload: {
    title: 'Submit a template', intro: 'Submit your own meme template. Once the admin has checked it, everybody can play with it.',
    needAccount: 'Submitting templates needs a Spielwerk account with a confirmed e-mail address.', toProfile: 'To the profile (sign in)',
    needVerify: 'Please confirm your e-mail address first (link in the e-mail). Then you can continue here.', banned: 'Your account is blocked.',
    pick: 'Choose a picture', pickSub: 'PNG, JPEG, WebP or GIF, at most 8 MB. It is made smaller and saved again.', name: 'Name of the template', namePh: 'e.g. Cat on a Monday',
    cats: 'Categories (1 to 3)', source: 'Source or author', sourcePh: 'e.g. my own photo, or link and name', license: 'Rights', rights: 'I have the rights needed for this picture and allow Spielwerk to show it in the game.',
    lic: { own: 'My own work', cc0: 'CC0 / public domain', by: 'CC BY', bysa: 'CC BY-SA', perm: 'Permission of the author' },
    send: 'Submit for review', sending: 'Sending …', sent: 'Submitted! The admin will check your template.', limit: 'No more submissions today (at most 5 per day, one per minute).',
    errType: 'This file is not a supported picture.', errBig: 'The file is too big (at most 8 MB).', errSmall: 'The picture is too small (at least 200 × 150 pixels).',
    errDecode: 'The picture could not be read.', errShrink: 'Even smaller, the picture is still too big. Try a shorter GIF or a smaller picture.',
    errName: 'Enter a name with 2 to 60 characters.', errCats: 'Choose 1 to 3 categories.', errRights: 'Confirm the rights to the picture.', errBadName: 'This name is not allowed.',
    errSend: 'Sending did not work. Please try again.', prepared: (w, h, kb, f) => `${w} × ${h} px · ${kb} KB${f > 1 ? ` · ${f} frames` : ''}`, processing: 'Preparing the picture …',
  },
  mine: {
    title: 'My submissions', empty: 'You have not submitted a template yet.', st: { p: 'Under review', a: 'Accepted', r: 'Rejected' }, why: 'Reason',
    withdraw: 'Withdraw', withdrawQ: 'Withdraw this submission?', needAccount: 'Sign in to see your submissions.',
  },
  help: {
    title: 'How to play',
    steps: [
      ['Lobby', 'Play in public with others or open a private lobby and send your friends the code or the link. 2 to 16 players, spectators if you like.'],
      ['Template', 'Every round you get a random template. Don’t like it? Take a new one with a reroll (as often as the lobby allows).'],
      ['Make the meme', 'Put text wherever you want: move, rotate, scale, font, colour, outline, shadow. For the classic look use “Top & bottom”.'],
      ['Voting', 'All memes come one after the other. Arrow up +1000, neutral 0, arrow down −1000. Your meme gets the average of all votes: if everybody loves it, that is 1000 points.'],
      ['Meme Buddy', 'With three players or more, once per round you may make somebody else’s meme your buddy while it is shown. You get half of its points, minus points too. The meme gets +10 per buddy.'],
      ['Winning', 'The points of all rounds add up. A tie means a shared place.'],
    ],
    modes: 'Game modes', keys: 'Keyboard', keyList: [['Ctrl+Z · Ctrl+Y', 'Undo, redo'], ['Delete', 'Remove text'], ['Arrow keys', 'Move text (further with Shift)'], ['Voting: ↑ · ↓ · →', 'like, dislike, neutral'], ['B', 'Meme Buddy'], ['Esc', 'Close a window']],
    privacy: 'The room keeps the template, text and positions until the round ends. This tab remembers the leading submission for reloads until you leave the game. Downloads stay on your device.',
    rules: 'No insults, no hate, nothing sexual, please. You can report memes and players that do not fit.',
  },
  credits: {
    title: 'Image sources and licenses', intro: 'The included photos, animations and artworks come from Wikimedia Commons. For CC BY and CC BY-SA, include the credit when sharing your meme.',
    search: 'Search templates', own: 'Own work', source: 'Source', author: 'Author', license: 'License', commons: 'Wikimedia Commons', community: 'From the community',
    count: (n) => `${n} templates`,
  },
  net: {
    reconnecting: 'Connection lost. Reconnecting …', reconnected: 'Connected again', rejoined: 'You’re back in the game.', hostNow: 'You are the host now.',
    hostIs: (n) => `${n} is the host now.`, joined: (n) => `${n} joined`, left: (n) => `${n} left`,
    err: {
      badCode: 'This code is not valid. A code has 6 characters.', missing: 'This lobby does not exist (any more).', full: 'The lobby is full.', kicked: 'You were removed from the lobby.',
      banned: 'Your access is blocked.', conn: 'No connection to the lobby. Please try again.', roomGone: 'The lobby was closed.', submit: 'Your meme could not be sent. Try again?',
      cfg: 'The settings could not be saved.', start: 'The round could not start.', few: 'At least two players are needed.', empty: 'There are no templates for these settings.',
      paused: 'Meme Area is taking a break.',
    },
  },
  a11y: { meme: (n) => `Meme by ${n}`, tpl: (n) => `Template: ${n}`, timer: (s) => `${s} seconds left` },
};

const DICT = { de, en };
// t('lobby.start') or t('lobby.autoStart', 5) for texts with values
export function t(key, ...args) {
  let v = DICT[lang];
  for (const k of key.split('.')) v = v?.[k];
  if (v === undefined) { let d = de; for (const k of key.split('.')) d = d?.[k]; v = d; }
  if (typeof v === 'function') return v(...args);
  return v ?? key;
}
// both languages of a value (for tests: every key exists in both)
export const DICTIONARIES = DICT;
