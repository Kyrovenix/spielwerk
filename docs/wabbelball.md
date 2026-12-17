# Wabbelball – Dokumentation

Wabbelball ist ein Strand-Volleyball-Spiel mit wabbeligen Figuren („Wabbel“) in 2.5D, als eigenes
Spiel in Spielwerk eingebunden (`#wabbelball`). Name, Figuren, Grafik, Klänge und Code sind neu.
Die Spielphysik orientiert sich an den Werten des freien Spiels Blobby Volley 2 (GPL); übernommen
wurden nur Zahlenwerte und Regeln als Referenz, kein Code und keine Grafiken.

## Aufbau

```
games/wabbelball/
  main.js               mount(root, ctx) / unmount() für das Spielwerk-Portal
  core/                 ohne DOM, läuft auch in Node (Tests, Server)
    constants.js        alle Physikwerte mit Erklärung
    physics.js          Figuren, Ball, Netz, Wände, Sand; ein Schritt = 1/75 s
    match.js            Regeln und Ablauf (Countdown, Aufschlag, Ballwechsel, Satz, Match) als Zustandsmaschine
    rules.js            Modi und Regeln (Aufschlagrecht / Rally-Point, Sätze, Vorsprung, Berührungen)
    loop.js             fester Takt mit Interpolation (gleich schnell bei 30, 60, 144 Hz)
    ai.js               KI mit 5 Stufen und 5 Stilen
    replay.js           Aufnahme, Wiedergabe, Highlights, Teilen als Code
    stats.js            Match-Statistik aus den Ereignissen
    rng.js              Zufall mit Startwert
  render/               2.5D-Grafik (Canvas 2D): scene.js (6 Strände), blob.js (Figuren),
                        ball.js (8 Bälle), particles.js, renderer.js
  game/                 app.js (Bildschirme, Ablauf, Speichern), session.js (ein laufendes Match),
                        training.js (6 Übungen, Anleitung in 7 Schritten)
  input/                input.js (Tastatur, Controller, Belegung), touch.js (Touch, auch zu zweit)
  audio/audio.js        alle Klänge mit der Web Audio API erzeugt
  save/                 store.js (Spielstand mit Version, Prüfung, Migration, Sicherung), replaydb.js (IndexedDB)
  data/                 texts.js (alle Texte, Deutsch), content.js, progression.js, achievements.js, drills.js
  ui/                   style.js (CSS mit wb-Präfix), dom.js, hud.js, previews.js, screens/*
  net/                  protocol.js, authority.js, client.js, room.js (Spielwerk-Räume), ws.js (eigener Server), ui.js
server/wabbelball/      eigenständiger Online-Server (siehe README dort)
tests/wabbelball*.test.mjs
```

Schutz der übrigen Seite: Alle CSS-Klassen beginnen mit `wb-` und gelten nur in `.wb-root`; der
Style wird beim Start in `<head>` eingefügt und beim Beenden entfernt. Alle Listener hängen an einem
`AbortController`, alle Timer werden gesammelt; `unmount()` entfernt Elemente, Klänge, Verbindungen
und Timer. Gespeichert wird nur unter eigenen Schlüsseln (`wabbelball.save`, `.bak`, `.bad`,
IndexedDB `wabbelball`). An bestehenden Dateien wurden nur ergänzt: `portal/catalog.js` (Eintrag),
`portal/portal.js` (Bestenliste, Fortschritt, Profil für Wabbelball), `shared/net.js` (`submitWb`,
`wbRows`, Spielerzählung), `package.json` (Testbefehle).

## Physik

Ein Schritt dauert 1/75 s. Das Spielfeld ist 800 × 600 Einheiten, der Sand liegt bei y = 500.

| Wert | Zahl | Bedeutung |
|---|---|---|
| `BLOB_SPEED` | 4,5 | Laufgeschwindigkeit pro Schritt |
| `BLOB_JUMP_V` | −15,1 | Absprunggeschwindigkeit |
| `BLOB_GRAVITY` | 0,91524 | Schwerkraft der Figur; halbiert, solange Springen gehalten wird (`BLOB_JUMP_BUFFER`) |
| Figur | Kreise r = 25 (oben, −19) und r = 33 (unten, +13) | Kollisionsform = sichtbare Form |
| `BALL_R` | 31,5 | Ballradius |
| `BALL_GRAVITY` | 0,287 | Schwerkraft des Balls |
| `BALL_HIT_SPEED` | √(0,75 · 800 · 0,287) ≈ 13,12 | Geschwindigkeit nach jeder Berührung, Richtung von der Kreismitte zum Ball |
| `NET_X`, `NET_R`, `NET_TOP_Y` | 400, 7, 284 | Netz als Wand mit runder Kante |
| Netzkante | 0,7 / 0,9 | behaltene Energie senkrecht / parallel |
| `BALL_GROUND_DAMP` | 0,95 | Dämpfung am Sand |
| `BALL_DEAD_DAMP` | 0,6 | Dämpfung nach einem Fehler |
| `SQUISH_TICKS` | 11 | Mehrfachberührung derselben Figur zählt nur einmal |
| Aufschlag | Ball bei x = 200 / 600, y = 300,5, hängt bis zur Berührung |
| `BALL_MAX_STEP` | 34 | Höchstgeschwindigkeit pro Schritt (gegen Durchtunneln) |

Abweichungen vom Vorbild, bewusst und dokumentiert:
- Rechnung in 64-Bit-Gleitkomma statt 32-Bit; identisch auf allen Geräten, weil nur + − × ÷ und √ verwendet werden.
- Die Ballrotation wird auf 0…2π begrenzt.
- Eine Höchstgeschwindigkeit des Balls (34 Einheiten pro Schritt) verhindert Durchtunneln; im normalen Spiel wird sie nie erreicht.
- Pausen zwischen den Ballwechseln (Countdown, Auslaufen des toten Balls, Satzpause) sind feste Schrittzahlen,
  damit Wiederholungen und Online-Matches überall gleich ablaufen.

Darstellung: Die Figuren wabbeln (Stauchen, Strecken, Neigen) nur im Bild; die Physik sieht immer
die zwei Kreise. Zwischen zwei Physikschritten wird interpoliert.

## Regeln und Modi

| Modus | Punkte | Sätze | Zählweise |
|---|---|---|---|
| Schnelles Match | 5 | 1 | Rally-Point, kurze Pausen |
| Standard | 15 | 1 | Aufschlagrecht (nur wer aufschlägt, punktet) |
| Best of 3 | 15 | 2 Gewinnsätze | Rally-Point |
| Best of 5 | 11 | 3 Gewinnsätze | Rally-Point |
| Rally-Point | 15 | 1 | Rally-Point |
| Benutzerdefiniert | 5, 7, 11, 15, 21 oder 25 | 1–3 Gewinnsätze | frei, dazu Vorsprung (1–3), Berührungen (1–5), Aufschlagregel, erster Aufschlag, Entscheidungssatz (11 oder 15) |

Immer: höchstens 3 Berührungen pro Seite (einstellbar), 2 Punkte Vorsprung (bei 14:14 wird weitergespielt).

Sofort-Wiederholung: Nach einem besonderen Ballwechsel (mindestens 10 Berührungen, ein Schmetterball ins Feld
oder länger als 9 Sekunden) laufen dessen letzte gut 3 Sekunden während der Pause in Zeitlupe (0,55×). Eine
neue Taste, ein Tippen oder ein Controller-Knopf überspringt sie; in den Einstellungen abschaltbar; im
Schnellen Match, im Training und online nicht. Punkte und Statistik zählen nur einmal, denn die Wiederholung
rechnet eine Kopie des Matches.

## KI

Fünf Stufen (Anfänger, Leicht, Normal, Schwer, Experte), Werte in `core/ai.js`: Reaktionszeit (30 bis 6 Schritte),
Positions- und Zeitfehler, Anzahl geprüfter Spielzüge, Fehlerquote, Angriffs- und Platzierungslust, Lernen der
gegnerischen Schwächen (ab Schwer). Die KI sieht den Ball mit Verzögerung, rechnet die echte Flugbahn voraus,
prüft mögliche Schläge mit der echten Physik und bewertet sie (Erreichbarkeit, Angriff, Platzierung, Zuspiel).
Sie bekommt keine Informationen, die ein Mensch nicht hätte. Fünf Stile verschieben die Gewichte. Anfänger und Leicht verschätzen sich zusätzlich ab und zu ganz (sie laufen an eine falsche Stelle und lassen den Ball fallen) und spielen lieber Bälle, die man erreicht. Neue Spieler starten gegen den Anfänger. Die
„mitwachsende KI“ passt die Stärke im Match an den Spielstand an. Gemessen in `tests/wabbelball-systems.test.mjs`:
Experte schlägt Anfänger in allen Testspielen; von den einfachen Bällen eines Neulings (hoch und langsam) spielt der Anfänger etwa 57 % zurück, Leicht 82 %, Normal 94 %; Berührungen pro Ballwechsel steigen von etwa 2 (Anfänger gegen Anfänger) auf etwa 50 (Experte gegen Experte);
die längste gemessene Denkzeit eines Schritts lag bei etwa 1,6 ms (Zeitbudget 1,5 ms; die Zeit wird nach je 8 Plänen geprüft).

## Online

**In Spielwerk** (`net/room.js`, `net/peer.js`, Raumprotokoll 3 seit 2026-12-16): über die Räume der Seite
(`shared/backend.js`, Firebase Realtime Database). **Beide Spieler sagen voraus** (Rollback): Jede Seite
entscheidet ihre eigenen Tasten 1 bis 3 Schritte im Voraus (Eingabeverzögerung 13–40 ms, je nach Verbindung)
und schickt jeden Tastenwechsel sofort mit der Schrittnummer, für die er gilt, dazu, bis zu welchem Schritt
ihre Tasten feststehen. Beide rechnen daraus dasselbe bestätigte Match (`conf`); das gezeigte Match rechnet
mit den bekannten Tasten des anderen weiter und nimmt nach dessen letzter bekannter Taste an, dass er sie
hält. Widerspricht eine Nachricht dieser Annahme, wird das gezeigte Match ab dem bestätigten neu gerechnet;
die Differenz läuft auf dem Bildschirm in wenigen Bildern aus. Der Gastgeber gibt den Takt vor (75 Schritte
pro Sekunde) und hat die Referenzkopie (Fingerabdruck alle 16 Schritte; weicht der Gast ab, bekommt er den
bestätigten Zustand). Der Gast stellt seinen Takt so ein, dass beide die Tasten des anderen gleich spät
bekommen (Median gemessen auf beiden Seiten). Niemand rechnet mehr als 75 Schritte (1 s) über das hinaus,
was der andere geschickt hat; bei längeren Aussetzern wartet das Match. Eigene Tasten werden nie verschoben.

**Warum (Ursache der Ruckler bis Protokoll 2):** Der Gast lief dem Gastgeber eine ganze Hin- und Rückreise
plus Reserve voraus und musste die Tasten des Gastgebers über diese ganze Zeit vorhersagen (oft 10–15
Schritte, 150 ms und mehr), der Gastgeber dagegen gar nichts. Jeder schnelle Richtungswechsel des Gastgebers
(A, D, A, D …) erschien beim Gast als Überschwingen, das kurz darauf zurückgezogen wurde; Bälle, die der
Gastgeber traf, flogen beim Gast von einer Stelle los, an der dessen Figur nicht gewesen war. Ein grüner Ping
(≈ 100 ms) bedeutete trotzdem 150 ms Vorhersage beim Gast. Gemessen mit `tests/wabbelball-netbench.mjs`
(schnelle A-D-Wechsel, gute Verbindung): Abweichung der fremden Figur beim Gast im Mittel 62 → 11
Spielfeld-Einheiten, 95 % 125 → 28, sichtbare Sprünge über 15 Einheiten 560 → 0 pro Minute; Gastgeber neu
13 statt 0 (jetzt fair verteilt). Einzelheiten im Bericht `docs/bericht-qualitaetsupdate-2026-12.md`.

**Verbindungsanzeige:** Der Ping allein sagt wenig. Die Anzeige berücksichtigt jetzt auch, wie viele
Schritte der andere vorhergesagt wird (Median und 90 %), die Schwankung und ob das Match warten musste
(«Ping 84 ms · schwankend» / «verzögert», Farbe gelb oder rot). Mit «Bildrate anzeigen» erscheint eine
Diagnosezeile: Rolle, RTT, Eingabeverzögerung beider Seiten, Vorhersage, Schwankung, Wartezeiten,
Korrekturen, Nachrichten, Abweichungen.

**Verlassen, Abbruch, Wiederverbinden:** Wer das laufende Match über das Menü verlässt, bestätigt «zählt als
Niederlage»; sein Gegner sieht sofort **«Du hast gewonnen! Dein Gegner hat das Match verlassen.»** mit «Neuen
Gegner suchen», «Erneut spielen» und «Hauptmenü». Schliesst jemand den Tab, geht ein «bye» mit (wenn der
Browser es noch schickt); sonst merkt der andere das Fehlen der Präsenz oder Stille ab 1,5 s und zählt 15 s
herunter («Verbindung zu … unterbrochen. Warte 12 s …», bei verborgenem Tab «… hat das Spiel kurz
verlassen»). Kommt der Gegner zurück, geht es weiter («Wieder verbunden»), sonst gewinnt, wer geblieben ist –
aber nur, wenn die eigene Verbindung funktioniert; wer selbst die Verbindung verloren hat, bekommt «Das Match
wird für niemanden gewertet». Ein Sieg durch Aufgabe zählt als Online-Sieg; der Erfahrungsbonus für den
Sieg zählt nur so weit, wie das Match gespielt wurde (mindestens 25 %), damit niemand billige Siege
erzeugt; «Siege ohne Gegenpunkt» zählt er nicht. Jedes Match endet nur einmal (keine doppelten Ergebnisse).

**Daten:** je Spieler etwa 11 bis 17 Updates pro Sekunde (jeder Tastenwechsel sofort, sonst alle 150 ms),
gemessen 25–40 MB Download pro Stunde Match für beide zusammen (vorher 19–29 MB; Firebase rechnet den
Download ab). Präsenz unter
`rooms/<raum>/peers/<platz>` als JSON-Text, unverändert in den Regeln (höchstens 8000 Zeichen). Private
Räume mit Code, Gegnersuche über `lobby/wb`, keine Konto-ID in der Präsenz. Seiten mit Protokoll 2 und 3
spielen nicht zusammen; die Lobby meldet das (bitte beide neu laden), die Gegnersuche paart sie nicht.

Einschränkung: Weil der Gastgeber die Referenz hat, könnte ein manipulierter Gastgeber-Browser schummeln;
der Gast prüft das Ergebnis mit seiner eigenen Rechnung und wertet bei Abweichung nicht. Für Wettkämpfe ist
der eigene Server gedacht. Beide Seiten behalten jetzt eine Wiederholung des Matches.

**Eigener Server** (`server/wabbelball/`, `net/ws.js`): rechnet das Match selbst; beide Spieler sagen voraus.
Wird nur benutzt, wenn eine eigenständige Seite `window.WABBELBALL_SERVER` setzt. Der Server ist nirgends
öffentlich in Betrieb. Anleitung: `server/wabbelball/README.md`.

## Speicher

`wabbelball.save` (JSON, Version 2): Spieler, Einstellungen, Erfahrung, Statistik, Training, Erfolge, Verlauf
der letzten 40 Matches, letzte Einstellungen der Menüs. Jeder Wert wird beim Laden geprüft und begrenzt
(`save/store.js`, `validate`). Version 1 wird migriert. Nach jedem erfolgreichen Laden wird eine Sicherung
(`.bak`) geschrieben; ist der Spielstand beschädigt, wird die Sicherung geladen und der beschädigte Text unter
`.bad` aufbewahrt. Eine neuere Version wird nie überschrieben. Zurücksetzen nur nach Eintippen von ZURÜCKSETZEN;
es betrifft nur Wabbelball. Export und Import als Text (Spielwerk erlaubt keine Downloads).

Wiederholungen: IndexedDB `wabbelball/replays`; die letzten 12 werden automatisch behalten, Favoriten bis 100.
Format in `core/replay.js`: Regeln, Startwert und nur die Tastenwechsel; beim Laden wird das Match einmal
nachgerechnet und mit dem Fingerabdruck verglichen. Teilen als Code (`WB1.` + komprimiertes JSON).

## Fortschritt

Erfahrung für jedes Match (gespielt, eigene Punkte, Sieg mit Faktor der Gegnerstärke, lange Ballwechsel,
erstes Match des Tages) und für geschaffte Übungen. 50 Stufen (`data/progression.js`): Stufe 10 nach etwa
13 Matches, Stufe 50 nach etwa 110 000 Erfahrungspunkten. Freischaltungen nur durch Spielen: 14 Farben,
10 Looks, 8 Bälle, 6 Strände. 30 Erfolge (`data/achievements.js`), davon 3 geheim. Keine Käufe, keine
Zufallsbelohnungen. Bestenliste in Spielwerk: Stufe und Erfahrung, bei Gleichstand Siege.

## Tests

```sh
node tests/wabbelball.test.mjs          # Physik, Regeln, Modi (25 Tests)
node tests/wabbelball-systems.test.mjs  # KI, Wiederholungen, Statistik, Fortschritt, Speicher, Tasten, Training (16)
node tests/wabbelball-net.test.mjs      # Protokoll, Online-Synchronität, Spielwerk-Räume (auch Verlassen, Wiederverbinden,
                                        # eigene Verbindung weg), Server (22)
node tests/wabbelball-online-sim.test.mjs  # Online über eine nachgebildete Firebase-Verbindung (gut, wackelig,
                                           # schlecht): Sprünge und Hänger auf beiden Seiten, Tasten, Datenmenge (3)
node tests/wabbelball-netbench.mjs         # Messung, keine Prüfung: Abweichung der fremden Figur, des Balls und der
                                           # eigenen Figur auf beiden Seiten, alt gegen neu (--dir <alte Version>),
                                           # Optionen --input ad|ai, --profile, --fpsHost/--fpsGuest
npm test                                 # alle vier
```

## Bekannte Grenzen

- Online in Spielwerk hängt von der Raum-Funktion der Seite ab; ein echter Test mit zwei angemeldeten Personen
  ist erst nach der Veröffentlichung möglich und wurde nicht automatisch durchgeführt.
- Die Verbindungen in `tests/wabbelball-online-sim.test.mjs` sind nachgebildet (Verzögerung, Schwankungen,
  Aussetzer); wie oft Firebase in Wirklichkeit stockt, hängt vom Netz der Spieler ab. Die Datenmenge pro Update
  ist geschätzt (Inhalt gemessen, Hülle und Verschlüsselung angenommen).
- Hat die Verbindung des Gastes einen Aussetzer, kommen seine Tasten verspätet beim Gastgeber an. Sie gehen nicht
  verloren, wirken aber später; die eigene Figur des Gastes wird dann sichtbar (weich) zurückgeholt.
- Seit Protokoll 3 sagen beide voraus und sehen die Figur des anderen mit kleinen Korrekturen (gute Verbindung:
  im Mittel ≈ 11 Einheiten); die Eingabeverzögerung von 27–40 ms ist der Preis dafür. Bei schlechten
  Verbindungen mit Aussetzern bleiben sichtbare Korrekturen; sie sind jetzt auf beide Seiten verteilt.
- Die Messwerte stammen aus einer Nachbildung der Firebase-Verbindung; ein echter Test mit zwei Personen über
  das Internet steht nach der Veröffentlichung aus (lokal mit zwei Browser-Instanzen und den Firebase-Emulatoren
  geprüft: Match, Verlassen, Tab schliessen).
- Ist der Tab eines Spielers im Hintergrund, hält der Browser sein Match an; der andere sieht «… hat das Spiel
  kurz verlassen» mit 15 s Countdown.
- Controller-Vibration funktioniert nur in Browsern, die `vibrationActuator` anbieten.
