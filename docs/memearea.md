# Meme Area

Online-Partyspiel für 2 bis 16 Spieler (dazu bis zu 8 Zuschauer): Jede Runde bekommt jeder eine zufällige
Vorlage, macht daraus ein Meme, dann bewerten alle reihum (▲ +1000, neutral, ▼ −1000). Nach allen Runden
gewinnt, wer die meisten Punkte hat. Spielwerk-Seite: `#memearea`, Einladungslinks `#memearea/join/<CODE>`.

## 1. Aufbau

| Ordner / Datei | Inhalt |
|---|---|
| `games/memearea/main.js`, `app.js` | Einstieg (`mount`/`unmount`), Rahmen mit Kopfzeile, Bildschirme, Toasts, Dialoge |
| `games/memearea/core/` | Regeln ohne DOM: Einstellungen und Modi (`settings.js`), Vorlagen-Auswahl (`picker.js`), Punkte (`scoring.js`), Textebenen (`layers.js`), Wortfilter (`filter.js`), Netzformat (`protocol.js`), Zufall (`rng.js`) |
| `games/memearea/net/room.js` | Lobby, Spielersuche, Runden, Host-Wechsel über die Party-Räume der Seite (`shared/backend.js`, `partyApi`) |
| `games/memearea/render/` | Zeichnen der Memes (`meme.js`), Vorlagen laden und zwischenspeichern (`template.js`), Schriften (`fonts.js`) |
| `games/memearea/gif/` | eigener GIF-Decoder und -Encoder (Worker mit Rückfall auf den Hauptthread) |
| `games/memearea/ui/` | Menü, Lobby, Editor, Abstimmung, Ergebnis, Dialoge, Upload, Effekte, CSS (`style.js`) |
| `games/memearea/data/` | Grundbestand (`catalog.json`), Ergänzungen (`moments.js`), Auswahl (`rotation.js`) und Lader (`catalog.js`) |
| `games/memearea/tpl/` | Bilder und Bildfolgen (WebP), neue Motive unter `moments/` |
| `games/memearea/reserve/` | kleinere Kopien derselben Motive für Ladefehler und Standbilder für die Verwaltung |
| `games/memearea/i18n.js` | alle Texte Deutsch und Englisch (Wahl unter `spielwerk.lang`) |
| `games/memearea/audio.js` | Soundeffekte und Musik, live im Browser erzeugt (WebAudio, keine Audiodateien) |
| `portal/admin-meme.js` | Admin › Meme Area: Einreichungen, Community-Vorlagen, mitgelieferte Vorlagen, bekannte Templates, Meldungen |
| `tools/memes/` | Werkzeug für die Vorlagen-Sammlung (Quellenliste, Lizenzprüfung, Umwandlung) |
| `tools/memearea-rules.mjs` | erzeugt den Block `ma` in `firebase/database.rules.json` |

## 2. Ablauf einer Partie

1. **Lobby:** privat mit Code und Einladungslink oder öffentlich über die Spielersuche (Ankündigung in
   `lobby/ma`, wie bei Wabbelball). Der Host stellt ein: Modus, Runden (1–10), Spieler (2–16), Zeit zum
   Erstellen (30–180 s), Zeit pro Meme beim Abstimmen (automatisch oder fest), Rerolls (0–5), Kategorien,
   GIFs, Meme Buddy, Zuschauer, Familienfilter, späten Beitritt. Gestartet wird erst mit zwei Spielern.
2. **Runde:** Der Host zieht für jeden Spieler eine Warteschlange (erste Vorlage plus eine je Reroll).
   Die Erstauswahl hat Vorrang vor den Rerolls. Jede Zuteilung verbraucht eine ID aus dem passenden
   Vorrat. In einer persönlichen Warteschlange kommt jede ID höchstens einmal vor. In gemischten
   Runden ist nach Möglichkeit eine von vier Zuteilungen animiert. Kürzlich gesehene Vorlagen und
   ähnliche Motive kommen seltener.
3. **Editor:** beliebig viele Texte, verschieben, drehen, skalieren (Maus, Mausrad, zwei Finger), zwölf
   Schriften, Farbe, Umrandung, Schatten, Deckkraft, Ausrichtung, fett/kursiv, Umbruch, Rückgängig,
   Vorschau, klassisch oben/unten. Gesendet wird nur Text, Position und Format, nie ein Bild.
4. **Abstimmung:** alle Memes nacheinander, für alle gleichzeitig (Serverzeit). Eigene Memes sind
   gesperrt, Stimmen lassen sich im Zeitfenster ändern, Ergebnisse erst danach. Meme Buddy ab drei Spielern.
5. **Ergebnis:** Punkte je Meme = Durchschnitt der Stimmen × 1000 (fehlende Stimme = neutral), Buddy
   bekommt die Hälfte der Punkte seines Memes (das Meme +10 je Buddy), Gleichstand teilt den Platz,
   Minuspunkte sind möglich. Herunterladen als PNG oder animiertes GIF (im Browser erzeugt).
6. **Ende:** Podest, Meme der Partie, Konfetti. Nochmal spielen setzt alle Daten der Partie zurück.

**Host-Wechsel:** Fällt der Host aus (keine Präsenz oder 25 s ohne Herzschlag), übernimmt der nächste
Spieler (Transaktion auf `meta/h`, die Regeln erlauben das nur dann). **Wiederverbinden:** Nach einem
Neuladen kehrt man auf denselben Platz zurück (Token in `mem/<uid>`, Sitzung im Tab).

**Wenn Spieler gehen (seit 2026-12-16):** Einzelne Abgänge beenden das Spiel nicht; die übrigen spielen
weiter (Plätze ohne Präsenz werden wie bisher nach 90 s im Spiel freigegeben). Bleibt während einer Runde
nur noch ein Spieler übrig, wartet der Host 12 s (vielleicht war es nur ein kurzer Verbindungsabbruch) und
schickt den Raum dann mit der Meldung «Zu wenige Spieler: zurück in der Lobby» zurück
(`net/room.js`, `TIMING.alone`). Punkte zählen in Meme Area nur innerhalb eines Spiels; es gibt keine
Bestenliste, die ein Abbruch verfälschen könnte.

## 3. Datenmodell

**Realtime Database `ma/<code>`** (Code: 6 Zeichen `a-z2-9`, Regeln in `firebase/database.rules.json`):

| Pfad | Inhalt | Wer schreibt | Wer liest |
|---|---|---|---|
| `meta` | Host-Platz, Ablaufzeit, freie Plätze, öffentlich?, Herzschlag, Spielerzahl | Host (Platz nehmen: alle) | alle Angemeldeten |
| `cfg` | Einstellungen | Host, nur in der Lobby | Mitglieder |
| `st` | Phase, Runde, Frist (Serverzeit), Seed | Host, nur erlaubte Übergänge | Mitglieder |
| `seat/<platz>`, `mem/<uid>`, `tok/<token>` | Platzvergabe (Konto-IDs bleiben unlesbar) | die Person selbst | nur die Person selbst |
| `peers/<platz>` | Präsenz: Name, Avatar, Farbe, bereit, gesendet (≤ 600 Zeichen) | die Person selbst | Mitglieder |
| `as/<runde>/<platz>` | Vorlagen-Warteschlange | Host, einmalig | Mitglieder |
| `rnd/<runde>` | Teilnehmer, Rerolls, Zeiten, Reihenfolge, Zeitfenster | Host, einmalig | Mitglieder |
| `sub/<runde>/<platz>` | Meme: Vorlagen-ID + Textebenen | nur der Spieler, nur in der Erstellphase | Mitglieder, erst nach der Erstellphase |
| `vote/<runde>/<meme>/<platz>` | −1, 0, 1 | nur der Spieler, nur im Zeitfenster, nicht fürs eigene Meme | Mitglieder, erst nach der Abstimmung |
| `bud/<runde>/<platz>` | Meme Buddy | einmal je Runde | wie Stimmen |
| `rx/<platz>` | Reaktion (Emoji) | die Person selbst, höchstens 1 pro Sekunde | Mitglieder |
| `kick/<token>` | entfernt | Host | die betroffene Person |
| `xi/<id>` | Bilder bekannter Templates (siehe 5.4) | nur ein Admin als Host einer privaten Lobby | Mitglieder |

Punkte schreibt niemand: Jedes Gerät rechnet sie aus den geprüften Stimmen selbst aus. Daten einer Runde
werden zwei Runden später gelöscht, alles andere beim «Nochmal spielen»; verlassene Räume verfallen
nach höchstens sechs Stunden und dürfen dann von jedem entfernt werden (Admin › Wartung räumt ebenfalls auf).

**Firestore:**

| Sammlung | Inhalt | Zugriff |
|---|---|---|
| `memeSubs/<id>` | eingereichte Vorlagen (Bild als Base64, ≤ 712 KB) | Konten mit bestätigter E-Mail legen an (5 pro Tag, 60 s Abstand); lesen: die Person selbst und der Admin |
| `memeTpl/<id>`, `memeIdx/all` | angenommene Community-Vorlagen | lesen alle, schreiben nur der Admin |
| `memeCfg/catalog` | Änderungen an der mitgelieferten Sammlung (abschalten, Kategorien) | lesen alle, schreiben nur der Admin |
| `memeReports/<id>` | Meldungen (Meme als Vorlagen-ID + Texte, kein Bild), Ablauf nach ≤ 31 Tagen | anlegen: Angemeldete (20 pro Tag, 10 s Abstand); lesen und löschen: Admin |
| `memeQuota/<uid>` | Zähler für die Grenzen oben | die Person selbst |
| `memeExt/<id>`, `memeExtIdx/all` | bekannte Templates ohne freie Lizenz | **nur Admins**, lesen und schreiben |

Fertige Memes werden nirgends dauerhaft gespeichert. Es gibt keine Galerie.

**Im Browser:** `memearea.v1` (Einstellungen, Profil, Statistik, Verlauf der gesehenen Vorlagen),
`spielwerk.lang` (Sprache); in der Sitzung `spielwerk.party.ma` (Raum zum Wiederverbinden),
`memearea.draft` (Entwurf der laufenden Runde), `memearea.names.<code>`, `memearea.counted`.
Für das Finale merkt sich der Tab unter `memearea.leader` die ID und Textebenen des bisher
punktbesten Memes. So bleibt es nach dem Neuladen im selben Tab sichtbar, auch nachdem die
Einreichungen der früheren Runde aus dem Raum gelöscht wurden. Die Rückkehr zur Lobby oder
das Verlassen der Partie löscht den Eintrag.

## 4. Sicherheit

- Alles, was zählt, prüfen die Firebase-Regeln: wer welchen Platz hat, wer Host ist, welche Phase gilt,
  welche Vorlage ein Spieler bekommen hat, Zeitfenster der Stimmen, Wertebereiche, Grössen. Eine
  ausgeblendete Schaltfläche ist nie der einzige Schutz.
- Konto-IDs sind für Mitspieler unsichtbar; der Host entfernt Spieler über ein Token. Gesperrte Konten
  (`bans`) nehmen keinen Platz und erstellen keine Räume.
- Admin-Funktionen (Einreichungen, Vorlagen, Meldungen, bekannte Templates) verlangen `isAdmin()`
  (bestätigte E-Mail und Eintrag in `admins/<uid>`), in der Realtime Database `admins/<uid> = true`.
- Wortfilter für Namen und (wenn eingeschaltet) Meme-Texte, Melden von Memes und Spielern, Stummschalten
  von Reaktionen, Host kann entfernen, Admin kann sperren.
- Uploads: Dateityp an den echten Bytes erkannt, im Browser neu kodiert (entfernt versteckte Daten wie den
  Aufnahmeort), Grössen- und Tageslimits, erscheinen erst nach Annahme durch den Admin.

## 5. Vorlagen

### 5.1 Mitgelieferte Sammlung

Die [aktive Auswahl mit Quellen und Lizenzen](../games/memearea/MEDIEN.md) umfasst Fotos,
stumme Loops und Kunstwerke von Wikimedia Commons. Im Spiel sind die Angaben unter
**Menü › Quellen & Lizenzen** sowie an der jeweiligen Vorlage zu finden.

`data/rotation.js` wählt die weiterverwendeten IDs aus dem Grundbestand und ergänzt
`data/moments.js`. Archivierte IDs und Dateien bleiben für frühere Referenzen erhalten.
Beim Laden einer Zuteilung wird bei Bedarf die kleinere Kopie derselben ID verwendet.
Die Bildfolge, die Positionen der Texte und das Zeitraster bleiben dabei gleich.

Das folgende Werkzeug aktualisiert nur den Grundbestand und seine
[erzeugte Quellenliste](memearea-vorlagen.md). Für die Rotation zusätzlich das Motiv prüfen,
die Auswahl und Quellen ergänzen sowie die passende Reserve und bei Loops ein Standbild anlegen.

```sh
# 1. Zeile in tools/memes/sources.json ergänzen, z. B.
#    {"id":"c0364","s":"<Dateiname auf Commons>","c":["animals"],"n":["Deutsch","English"]}
#    (Animation: id g0001 …, Kategorien siehe games/memearea/core/settings.js)
node tools/memes/build.mjs           # prüft Lizenz, lädt, wandelt um, schreibt Katalog und Quellenliste
node tools/memes/build.mjs --check   # nur prüfen, ob alle Quellen noch da sind und frei bleiben
```

Das Werkzeug lehnt ab: nicht freie Lizenzen, Gemeinfreiheit, die in der Schweiz nicht gilt, KI-Bilder,
Dateien mit Hinweis auf Persönlichkeitsrechte. Es braucht Node 20+ und ffmpeg. Wikimedia liefert nur
Vorschaubilder in Standardbreiten aus (Originale werden oft mit «429» abgewiesen); das Werkzeug wählt sie selbst.

### 5.2 Community-Vorlagen

Angemeldete Spieler mit bestätigter E-Mail reichen Bilder ein (Menü › Vorlage einreichen). Der Admin
nimmt sie an oder lehnt sie mit Grund ab (Admin › Meme Area › Einreichungen). Nur angenommene erscheinen.

### 5.3 Abschalten und Kategorien

Admin › Meme Area › Mitgelieferte Vorlagen: einzelne Vorlagen abschalten oder anderen Kategorien zuordnen
(`memeCfg/catalog`), ohne neue Version der Seite.

### 5.4 Bekannte Templates (nur Admin, nur private Lobbys)

Die berühmten Vorlagen (Filme, Serien, Stockfotos, Comics) haben keine freie Lizenz. Sie liegen deshalb
**nicht im Repository**, sondern in Firestore (`memeExt`), lesbar nur für Admins. Ins Spiel kommen sie nur so:

1. Du bist mit deinem Admin-Konto angemeldet und **Host einer privaten Lobby**.
2. In den Lobby-Einstellungen wählst du «Bekannte Templates»: *Gemischt* (bekannte kommen dreimal so oft
   wie freie) oder *Nur bekannte*. Andere sehen diese Einstellung nicht; die Regeln lehnen sie für
   Nicht-Admins und in öffentlichen Lobbys ab.
3. Beim Start jeder Runde lädt dein Gerät nur die gezogenen Bilder aus Firestore und legt sie in der Lobby
   ab (`ma/<code>/xi`, nur für Mitglieder lesbar). Beim «Nochmal spielen» und mit dem Raum werden sie
   gelöscht. Verlässt du die Partie, kommen keine neuen bekannten Templates mehr dazu.

Import: Die 93 bekanntesten Vorlagen (öffentliche Top-Liste der imgflip-API, ohne Bilder zu Tragödien,
Krieg, Unfällen, Gewalt gegen Kinder und Propaganda) liegen im Ordner
`Downloads\Spielwerk\memearea-bekannte-vorlagen` (neben dem Repo, nicht darin). Admin › Meme Area ›
Bekannte Templates › «Bilder importieren» › alle Dateien des Ordners auswählen (mit `index.json` kommen
Namen und Kategorien mit). Danach kann der Ordner gelöscht werden. Die rechtliche Verantwortung für
diese Bilder liegt beim Betreiber; gedacht sind sie für private Runden im Freundeskreis.

## 6. Einrichten nach dem Veröffentlichen

1. **GitHub Desktop:** Commit to main, Push origin (siehe [betrieb.md](betrieb.md)).
2. **Firestore-Regeln** und **Realtime-Database-Regeln** in der Firebase-Konsole durch den Inhalt von
   `firebase/firestore.rules` und `firebase/database.rules.json` ersetzen und veröffentlichen. Ohne neue
   Regeln öffnet Meme Area keine Räume (die Seite meldet dann «keine Verbindung»).
3. Realtime Database › Daten: `admins/<deine Konto-ID> = true` muss vorhanden sein (seit dem Admin-Update
   meist schon da). Nötig für Admin-Aufräumen und bekannte Templates.
4. **Indizes:** keine nötig (nur Einzelfeld-Abfragen; der Raum-Index steht in den Regeln).
5. Optional: Firestore › Time-to-live für die Sammlung `memeReports`, Feld `exp` (Meldungen verschwinden
   dann von selbst; sonst löscht die Admin-Seite abgelaufene beim Öffnen).
6. Optional: bekannte Templates importieren (5.4).
7. Die Platzhalterbilder der Spielseite (`img/memearea-hero.jpg`, `img/memearea-1.jpg` bis `-3.jpg`) sind
   Bildschirmfotos aus dem Spiel und können jederzeit durch eigene ersetzt werden (1280 × 720).

## 7. Verbrauch (Spark-Plan)

Grobe Schätzung, gemessen an den Datenmengen der Simulationstests:

- **Realtime Database:** je Spieler und Partie (3 Runden, 8 Spieler) etwa 0,2–0,4 MB Download
  (Präsenz, Phasen, Memes als Text, Stimmen). Bei 10 GB im Monat reicht das für einige tausend Partien.
  Bekannte Templates zusätzlich etwa 0,1 MB je Bild und Mitspieler (nur in deinen privaten Partien).
- **Firestore:** beim Öffnen 2 Lesezugriffe (Sammlungs-Änderungen, Community-Verzeichnis), je
  Community-Vorlage im Spiel 1 Lesezugriff, je Einreichung oder Meldung 2 Schreibzugriffe.
- **GitHub Pages:** Im Mittel belegen Standbilder 60 KiB und Bildfolgen 373 KiB.
  Der Browser lädt die benötigten Vorlagen und wenige direkt folgende Motive vor.
- **Gleichzeitige Verbindungen:** jedes offene Spiel (auch Wabbelball und die Seite selbst) zählt zu den
  100 gleichzeitigen Verbindungen der Realtime Database.

## 8. Tests

| Test | Was | Wie |
|---|---|---|
| `tests/memearea.test.mjs` | Auswahl, Punkte, Filter, Netzformat, Ebenen, GIF-Kodierung, Texte DE/EN, Katalog | `node tests/memearea.test.mjs` (Teil von `npm run test:all`) |
| `games/memearea/tests/media.test.mjs` | IDs, Quellen, WebP-Abmessungen, Reserven, Laufzeiten, Zuteilung und Textebenen | `node --test games/memearea/tests/media.test.mjs` |
| `tests/rules/memearea.test.mjs` | ganze Partien mit simulierten Spielern gegen den Firebase-Emulator mit den echten Regeln: Lobby, Code, Spielersuche, Host-Wechsel, Verbindungsabbruch, Wiederkehr, Zeitabläufe, Stimmen +/−/neutral, Gleichstand, Meme Buddy, Zuschauer, Entfernen, Aufräumen, Zugriffsschutz, bekannte Templates, Firestore-Sammlungen | `cd tests/rules && npm test` (braucht Java) |
| `tests/rules/rules.test.mjs` | übrige Regeln der Seite | wie oben |

## 9. Bekannte Grenzen

- Die mitgelieferte Sammlung umfasst echte, frei lizenzierte Bilder; die berühmten Film- und Serien-
  Vorlagen gibt es nur als bekannte Templates (5.4). SpongeBob- und Streamer-Szenen gibt es frei
  lizenziert praktisch nicht; die Kategorie Streamer enthält freie Pressefotos bekannter Streamer.
- Fotos bekannter Personen (Streamer) sind urheberrechtlich frei, aber Persönlichkeitsrechte bleiben:
  Bei Beschwerden die Vorlage im Admin abschalten.
- Sehr alte Browser ohne WebP, `OffscreenCanvas`-Worker oder Container Queries zeigen Meme Area
  eingeschränkt. Animierte GIFs werden für den Export auf höchstens 480 px und 60 Bilder begrenzt.
- Bei schwacher Verbindung kann eine Stimme kurz vor Ende des Zeitfensters verloren gehen (sie zählt dann
  als neutral).
- Soundeffekte entstehen im Browser. Wer eigene Audiodateien möchte: Vorschläge für ein Audio-Modell in
  [memearea-sounds.md](memearea-sounds.md).
