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

**In Spielwerk** (`net/room.js`): über die Räume der Seite (`shared/backend.js`, Firebase Realtime Database). Der Gastgeber rechnet das Match
(`net/authority.js`), der Gast schickt nur seine Tasten mit Schrittnummer und sagt das Match voraus
(`net/client.js`, Vorhersage und Abgleich). Weil das Match deterministisch ist, schickt der Gastgeber keine
Zustandsbilder, sondern das Protokoll der Tasten, die er benutzt hat (beide Seiten, mit Schrittnummer), seinen
Schritt und einen Fingerabdruck des Zustands. Der Gast rechnet daraus genau das Match des Gastgebers nach
(bestätigter Zustand) und vergleicht den Fingerabdruck; weicht er ab oder fehlt ein Stück Protokoll, bittet er um
einen vollständigen Snapshot (JSON überträgt jede Zahl exakt). Der Gastgeber sendet sofort, wenn sich seine Tasten
ändern oder eine Taste des Gastes zu spät kam, sonst fünfmal pro Sekunde; der Gast sofort bei einem Tastenwechsel,
sonst viermal pro Sekunde. Während des Matches enthält die Präsenz nur, was der andere braucht (die
Match-Einstellungen nur, bis der Gast sie hat).

Takt des Gastes: Er läuft dem Gastgeber um etwa eine Übertragungszeit plus Reserve voraus, damit seine Tasten
rechtzeitig ankommen. Die Uhr des Gastgebers schätzt er aus den schnellsten Nachrichten der letzten Sekunden.
Schwankt eine Nachricht, hält er nicht an und springt nicht, sondern läuft bis zu 8 % schneller oder langsamer
(`PredictClient.speed`, die Session übernimmt das). Der Gastgeber meldet, bei welchem seiner Schritte die letzte
Nachricht des Gastes ankam; damit stellt der Gast seinen Vorsprung so ein, dass 9 von 10 Nachrichten mindestens
3 Schritte zu früh ankommen. Korrekturen der Vorhersage (z. B. wenn der Gastgeber die Richtung wechselt) zeigt die
Session nicht als Sprung, sondern als Versatz, der in wenigen Bildern ausläuft (`Session.smooth`). Verspätete Tasten
(z. B. nach einem Aussetzer der Verbindung) spielt der Gastgeber ab dem nächsten Schritt mit ihren ursprünglichen
Abständen nach (höchstens 8 Schritte zusätzliche Verzögerung, die sich in Tastenpausen wieder abbaut; die
Sprungtaste wird dabei nie gekürzt); noch spätere kommen der Reihe nach, jede mindestens einen Schritt lang.

Datenmenge (gemessen mit der Nachbildung in `tests/wabbelball-online-sim.test.mjs`): je Spieler etwa 9 Updates
pro Sekunde mit rund 200 Zeichen, zusammen etwa 20 MB pro Stunde, die Firebase an die beiden Spieler ausliefert
(mit vollständigen Snapshots vorher etwa 83 MB). Schickt Firebase jedes Update auch an den Absender zurück, ist es
je das Doppelte. Private Räume mit
Code, Gegnersuche über einen gemeinsamen Warteraum, Ping-Anzeige, Meldungen bei Verbindungsabbruch, 20 Sekunden
Wartezeit auf eine Rückkehr. Voraussetzung: keine. Jeder Browser wird von Spielwerk unsichtbar als Gast
(anonym) bei Firebase angemeldet; ein Konto braucht es nur für die Bestenliste. Ein privater Raum
`rooms/wb-<code>` hat zwei Plätze: Wer ihn erstellt, sitzt auf Platz 0 und ist Gastgeber (das bestimmt der
Raum, nicht die Präsenz), der Gast nimmt Platz 1. Nur wer einen Platz hat, liest und schreibt im Raum; die
Präsenz liegt unter `rooms/<raum>/peers/<platz>` als JSON-Text (höchstens 8000 Zeichen), ohne Konto-ID. Die
Gegnersuche trifft sich in `lobby/wb` (Einträge höchstens 1500 Zeichen). Der Gast rechnet das Match aus dem
Tastenprotokoll selbst mit und übernimmt das Ergebnis des Gastgebers nur, wenn es mit seiner eigenen Rechnung
übereinstimmt; abgebrochene Online-Matches werden für niemanden gewertet. Fehlt Online, nennt das Spiel
den Grund (`RoomNet.reason`): `access` (weder `room` noch `user`: die Gast-Anmeldung ging nicht), `conn`
(`user` vorhanden, `room` nicht: Verbindung, z. B. VPN oder Schulnetz) oder `host` (für diese Kopie von
Spielwerk sind keine Online-Dienste eingerichtet). Lehnt der Raum die Präsenz ab, meldet die Lobby das einmal
mit dem Fehlercode. Der Online-Bildschirm erklärt, wie man Mitspieler einlädt (Link und Raumcode schicken).
Seiten mit einer älteren Online-Version (Protokoll 1) und neue Seiten (Protokoll 2) spielen nicht zusammen; das
Spiel meldet das und bittet beide, die Seite neu zu laden.
Einschränkung: Weil der Gastgeber rechnet, hat er die Autorität; ein manipulierter Gastgeber-Browser könnte
schummeln. Für faire Wettkämpfe ist der eigene Server gedacht. Wiederholungen von Online-Matches behält nur
der Gastgeber (der Gast bekommt Ergebnis und Statistik).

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
node tests/wabbelball-net.test.mjs      # Protokoll, Tastenprotokoll, Online-Synchronität, Spielwerk-Räume, Server (19)
node tests/wabbelball-online-sim.test.mjs  # Online über eine nachgebildete Firebase-Verbindung (gut, wackelig,
                                           # schlecht): Sprünge und Hänger beim Gast, Tasten, Datenmenge (3)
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
- Der Gastgeber sieht Schläge sofort, der Gast erst nach Übertragung und Abgleich (einige Schritte später); das
  ist ein Vorteil für den Gastgeber. Ein einzelner Kontrolllauf KI gegen KI (gleiche Stärke) im echten Takt endete
  5:0 für den Gastgeber, dieselben KIs spielten offline 3:5; das ist ein Hinweis, kein Beweis. Fairer ist der
  eigene Server, bei dem beide vorhersagen.
- Ist der Tab des Gastgebers im Hintergrund, verlangsamt der Browser das Match; der Gast sieht dann „Verbindung
  unterbrochen“, bis der Gastgeber zurück ist.
- Controller-Vibration funktioniert nur in Browsern, die `vibrationActuator` anbieten.
