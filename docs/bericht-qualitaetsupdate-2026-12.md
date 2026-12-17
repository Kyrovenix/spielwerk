# Spielwerk – Qualitätsupdate 2026-12: Abschluss- und Zwischenbericht

Stand: 2026-12-16 · Branch `feature/spielwerk-quality-overhaul` (lokal, **nicht committet, nicht gepusht,
nicht veröffentlicht**) · Sicherung vor Beginn: `C:\Users\riefe\Downloads\Spielwerk\spielwerk-backup-2026-12-16-vor-quality-overhaul`

Dieser Bericht deckt die Phasen 1 bis 11 ab. Die Audiointegration (Phase 42) beginnt erst nach deiner
Freigabe und nach Lieferung der Astra-Dateien.

**Kennzeichnung:** **[gemessen]** = mit Test oder Messwerkzeug nachgeprüft (Wert steht dabei) ·
**[erwartet]** = begründete Erwartung, nicht direkt gemessen · **[offen]** = hier nicht überprüfbar.

Weitere Dokumente: [spiele-qualitaetsupdate.md](spiele-qualitaetsupdate.md) (pro Spiel),
[designsystem.md](designsystem.md), [wabbelball.md](wabbelball.md) (Online im Detail),
[audio-redesign/README.md](audio-redesign/README.md) (Astra-Aufträge).

---

## 1. Kurzfassung

- **Wabbelball online neu gebaut (Raumprotokoll 3):** Beide Spieler sagen voraus (Rollback), statt dass der
  eingeladene Spieler die ganze Verzögerung allein trägt. Gute Verbindung, schnelle A-D-Wechsel: Abweichung
  der fremden Figur beim Gast im Mittel **62 → 11 Einheiten**, sichtbare Sprünge **560 → 0 pro Minute**
  **[gemessen, Simulation]**. Gastgeber und Gast liegen jetzt gleichauf.
- **Overdrive X:** fremde Autos laufen über einen Interpolationspuffer; Ruckeln bei schwankendem Netz
  **29 % → 0,1 %** der Bilder **[gemessen, Simulation]**. Online-Menü im Rennen, Verlassen wird erkannt.
- **Verlassene Matches:** 1-gegen-1: sofort «Du hast gewonnen! Dein Gegner hat das Match verlassen.» mit
  drei Möglichkeiten; 15 s Wiederverbindungsfrist mit Countdown; eigene Verbindung weg → keine Wertung
  **[gemessen: Tests + Browser-Test]**. Meme Area endet nicht durch einzelne Abgänge; bleibt nur einer übrig,
  geht der Raum nach 12 s in die Lobby **[nur im Code geprüft]**.
- **Gemeinsames Designsystem** `shared/ui/theme.js` (Vorbild Rope Physics), in alle 13 Spiele eingebunden;
  PolyRush von hell auf dunkel modernisiert, Wabbelball von Türkis auf Gelb/Koralle.
- **Grafik-Automatik** nach deinen Regeln (`shared/perf.js`) in den drei Spielen, die eine hatten.
- **Hinweis «Maus und Tastatur erforderlich»** (Your Own PC Store auf Touch-Geräten), Spiele bleiben sichtbar.
- **Ankündigungsbereich** neu gestaltet; die Meme-Arena-Ankündigung wurde **nicht** eingetragen (Meme Area
  ist bereits veröffentlicht, siehe Abschnitt 13).
- **Audio:** Inventur aller 303 Klang-Einträge, 21 Astra-Aufträge für 507 Klänge (736 Dateien).
- **Tests:** 15 Testdateien, 325 Tests bestanden; alle 13 Spiele im Browser ohne Konsolenfehler gestartet.

## 2. Bearbeitete Spiele

| Spiel | Design | Multiplayer | Technik | Astra |
|---|---|---|---|---|
| Wabbelball | Türkis → Gelb/Koralle, Spielwerk-Schriften | Protokoll 3 (Rollback), Verlassen/Aufgabe, Anzeige | Grafik-Automatik neu | 02 |
| Overdrive X | Thema, Online-Menü, Verbindungszeile | Interpolation, Verlassen/Aufgabe | – | 03, 03b, M2 |
| PolyRush | hell → dunkle Glaskarten, Blau `#3d6bff` | – | – | 01, M4 |
| Rope Physics | Vorbild, Thema | – | Grafik-Automatik neu | 05, M3 |
| Bridge Engineer | Thema | – | – | 04 |
| Pinball Arcade | Thema, Rundung | – | Grafik-Automatik neu | 06, 06b, M1 |
| Meme Area | Thema | allein übrig → Lobby nach 12 s | – | 07, M4 |
| Aircraft Assembly | Thema, Rundungen | – | – | 08 |
| Factory Tycoon | Thema, Rundungen | – | – | 09 |
| Firnwache | Thema, Rundungen | – | – | 10, 10b |
| Flaggenquiz | Thema | – | – | 11 |
| Höhenrausch | Thema | – | – | 12, M4 |
| Your Own PC Store | Spielwerk-Schriften, Glas-Knöpfe | – | Geräte-Hinweis | 13, M4 |

Spielmechanik, Physik, Tempo, Schwierigkeit, Punkte, Fortschritt, Spielstände und Bestenlisten sind
unverändert. Die Startseite ist bis auf den Ankündigungsbereich (und den Geräte-Hinweis, der nur bei
Bedarf erscheint) unverändert.

## 3. Wesentliche Änderungen

**Multiplayer**
- `games/wabbelball/net/peer.js` (neu): symmetrischer Rollback mit Eingabeverzögerung 1–3 Schritte
  (13–40 ms), gemeinsamer Takt, Abgleich der Wartezeiten beider Seiten, Fingerabdruck alle 16 Schritte,
  Zustand bei Abweichung, höchstens 1 s Vorhersage.
- `games/wabbelball/net/room.js`: Raumprotokoll 3, Ping auch in der Lobby, «bye» beim Verlassen und Schliessen,
  Erkennung von Stille, verborgenem Tab, verschwundener Präsenz, eigener Verbindung; Countdown 15 s; Ergebnis
  nur einmal; Gast prüft das Ergebnis des Gastgebers.
- `games/wabbelball/game/app.js`: Sieg durch Aufgabe (Erfahrung anteilig, mindestens 25 %), Aufgeben über das
  Menü zählt als Niederlage, Diagnosezeile.
- `games/overdrive/game/netinterp.js` (neu) + `race.js`, `net.js`, `main.js`: Zeitstempel, Puffer,
  Kurven-Interpolation, Online-Menü im Rennen, «bye», Countdown, Sieg durch Aufgabe, Abbruch ohne Wertung.
- `games/memearea/net/room.js`: Raum mit nur einem Spieler geht nach 12 s in die Lobby.
- `shared/backend.js`: Räume merken sich gerade gegangene Spieler mit ihrer letzten Präsenz
  (`departed()`) und melden den eigenen Verbindungszustand (`connected()`).

**Gestaltung und Technik**
- `shared/ui/theme.js` (neu): Werte und Bausteine, `useTheme`, `dialog`, `toast` – in allen 13 Spielen.
- `shared/perf.js` (neu): `AutoQuality` in Wabbelball, Pinball Arcade, Rope Physics.
- `portal/compat.js` (neu): Geräte-Hinweis; `portal/portal.js`: Ankündigungskarte; `index.html`: Stile dafür.
- `portal/catalog.js`: Katalogfarben Wabbelball und PolyRush, `needs: 'kbm'` für Your Own PC Store.

**Audio (nur Vorbereitung):** `docs/audio-redesign/` mit Inventur, Klangrichtlinien, Integrationsplan und
21 Aufträgen. Am Klang der Spiele hat sich nichts geändert.

## 4. Behobene Fehler

1. Wabbelball: Der eingeladene Spieler sah die Figur des Gastgebers bei schnellen Richtungswechseln
   überschwingen und zurückspringen; Bälle, die der Gastgeber traf, flogen beim Gast von einer falschen
   Stelle los (Ursache Abschnitt 5).
2. Wabbelball: Verliess ein Spieler das Match, wartete der andere 20 s und kam ohne Ergebnis ins Menü; es gab
   keinen Sieg durch Aufgabe.
3. Wabbelball: Der Ping war grün, obwohl der Gast 150 ms und mehr vorhersagen musste (Anzeige berücksichtigt
   jetzt Vorhersage, Schwankung, Wartezeiten).
4. Wabbelball, Pinball, Rope: Die Grafik-Automatik senkte nach 1,5–4 s ohne Wartezeit (Wabbelball auch im
   Menü) und hob nie wieder an; Wabbelball meldete «Grafikqualität gesenkt» direkt nach dem Start
   (im Browser gesehen).
5. Overdrive: Fremde Autos ruckelten bei schwankender Verbindung (neuester Zustand + Weiterfahren statt
   Puffer).
6. Overdrive: Online kein Menü im Rennen; gegangene Spieler verschwanden kommentarlos; ging der Gastgeber,
   blieben seine Bots beim Gast stehen.
7. Meme Area: Ein allein übrig gebliebener Spieler sass die Runden bis zum Zeitablauf ab.

## 5. Multiplayer-Ursachenanalyse

**Wabbelball (Protokoll 2).** Der Gastgeber rechnete das Match und übernahm die Tasten des Gasts, sobald sie
ankamen. Damit diese rechtzeitig ankamen, lief der Gast dem Gastgeber eine Übertragungszeit plus Reserve
voraus und sagte die Tasten des Gastgebers für eine ganze Hin- und Rückreise voraus (bei 100–150 ms Ping
etwa 10–15 Schritte zu 13,3 ms). Der Gastgeber musste nichts vorhersagen. Die gesamte Unsicherheit lag also beim
eingeladenen Spieler: Jeder Richtungswechsel des Gastgebers wurde beim Gast erst falsch fortgesetzt und dann
korrigiert. Das erklärt genau das gemeldete Bild (Host flüssig, Gast ruckelt, besonders bei schnellen
A-D-Wechseln). Messung mit dem alten Stand: Gastgeber 0 Abweichung, Gast im Mittel 62 Einheiten.

**Overdrive X.** Jedes Auto sendet 20 Zustände pro Sekunde. Der Empfänger übernahm jeweils den neuesten und
liess das Auto bis zum nächsten weiterfahren. Kam ein Zustand früher oder später (Schwankung der Leitung),
sprang das Auto; in der Simulation bei schwankendem Netz in 29 % der Bilder.

**Verlassen.** Es gab nur ein allgemeines «Verbindung weg» mit 20 s Warten; absichtliches Verlassen,
Schliessen des Tabs und eigener Verbindungsverlust wurden nicht unterschieden.

## 6. Architektur vorher und nachher

| | vorher (Protokoll 2) | nachher (Protokoll 3) |
|---|---|---|
| Wer sagt voraus | nur der Gast (eine ganze Hin- und Rückreise) | beide, je etwa eine halbe Strecke |
| Eigene Tasten | Gastgeber sofort, Gast sofort (vorausgerechnet) | beide mit 1–3 Schritten Verzögerung (13–40 ms), dafür kaum Vorhersage nötig |
| Takt | Gast läuft voraus | gemeinsamer Takt, Gast gleicht Wartezeiten beider Seiten aus |
| Korrektur | Gast: Abgleich mit Tastenprotokoll | beide: neu rechnen ab bestätigtem Zustand, Differenz läuft weich aus |
| Referenz | Gastgeber | Gastgeber (Fingerabdruck alle 16 Schritte, Zustand bei Abweichung) |
| Aussetzer | gleitender Takt | höchstens 1 s Vorhersage, dann Warten |
| Verlassen | 20 s warten, Menü, keine Wertung | «bye» sofort, sonst 15 s Countdown; Sieg durch Aufgabe |
| Übertragung | Firebase Realtime Database, Präsenz je Platz | unverändert (keine Regeländerung) |

Overdrive: vorher «neuester Zustand + Weiterfahren», nachher Zeitstempel des Senders, Puffer 60–220 ms
(passt sich der Schwankung an), Kurve durch Position und Tempo beider Zustände, höchstens 0,25 s
Weiterfahren bei Verspätung.

## 7. Vergleich der Netzwerkqualität [gemessen, Simulation]

**Methode:** `tests/wabbelball-netbench.mjs` lässt Gastgeber und Gast mit dem echten Spielcode gegeneinander
laufen, verbunden über eine nachgebildete Firebase-Verbindung (je Richtung Browser ↔ Firebase), 60 s pro
Profil, alter Stand aus der Sicherung gegen neuen Stand, gleiche Zufallszahlen. Gemessen wird, wie weit die
**gezeigte** Position der fremden Figur, des Balls und der eigenen Figur von der Wahrheit (bestätigtes Match)
entfernt ist. Spielfeld 800 Einheiten breit, Ball-Radius 31,5, Figur bewegt sich 4,5 Einheiten pro Schritt.
«Sprung» = Positionsänderung, die nicht aus der Bewegung kommt.

Profile je Richtung: **gut** 20 ms + Schwankung 4 ms, 1 % Spitzen bis 40 ms · **wackelig** 30 ms + 12 ms, 4 %
Spitzen bis 120 ms, Aussetzer 150–500 ms etwa alle 8 s · **schlecht** 45 ms + 25 ms, 8 % Spitzen bis 200 ms,
Aussetzer 200–900 ms etwa alle 5 s.

**Schnelle A-D-Wechsel beider Spieler (100–200 ms):**

| Profil | | Gastgeber: fremde Figur Ø / 95 % | Gast: fremde Figur Ø / 95 % | Gast: Sprünge > 15 / min | Ball beim Gast 95 % |
|---|---|---|---|---|---|
| gut | alt | 0 / 0 | 61,8 / 124,6 | 560 | 60,7 |
| gut | neu | 12,8 / 31,8 | **10,8 / 27,6** | **0** | **0,0** |
| wackelig | alt | 0 / 0 | 124,2 / 217,9 | 72 | 137,3 |
| wackelig | neu | 32,2 / 99,8 | **33,0 / 111,0** | 50 | **0,8** |
| schlecht | alt | 0 / 0 | 165,4 / 279,0 | 8 | 230,7 |
| schlecht | neu | 71,9 / 211,8 | **72,9 / 199,8** | 173 | **44,0** |

**KI gegen KI (typisches Spiel):**

| Profil | | Gast: fremde Figur Ø / 95 % | Gast: Sprünge > 15 / min | Ball beim Gast 95 % | eigene Figur Gast max |
|---|---|---|---|---|---|
| gut | alt | 32,0 / 120,7 | 73,5 | 34,9 | 0 |
| gut | neu | **7,0 / 23,2** | **0** | **1,8** | 0 |
| wackelig | alt | 56,1 / 186,7 | 108 | 113,0 | 210,7 |
| wackelig | neu | **19,1 / 65,1** | **15,5** | **9,6** | **0,7** |
| schlecht | alt | 83,9 / 228,0 | 41,6 | 307,4 | 376,7 |
| schlecht | neu | **49,0 / 165,5** | 83,2 | **85,2** | **15,6** |

**Unterschiedliche Bildraten** (gut, A-D, 60 s; alt → neu, Gast fremde Figur Ø / Sprünge > 15 pro min):
Gastgeber 30 Hz / Gast 144 Hz: 67,7 / 17 → 16,1 / 0 · Gastgeber 144 Hz / Gast 30 Hz: 68,8 / 747 → 11,2 / 7 ·
beide 30 Hz: 80,3 / 571 → 18,6 / 27.

**Einordnung:**
- Bei guter Verbindung ist der Unterschied für den Gast sehr gross: Mittel etwa **5,7-mal** kleiner,
  Sprünge über 15 Einheiten von 560 auf 0 pro Minute, falsche Ballpositionen praktisch weg. Der Gastgeber
  hat jetzt dieselbe kleine Abweichung (fair verteilt statt alles beim Gast).
- Bei wackeliger und schlechter Verbindung werden die mittleren Abweichungen beim Gast 1,7- bis 3,8-mal
  kleiner; die Ballposition ist viel genauer. Die Zahl kleiner Sprünge (15–40 Einheiten) steigt bei «schlecht», weil
  jetzt kleine Korrekturen sofort statt grosser Fehler später kommen; Sprünge über 40 Einheiten bleiben
  selten (≤ 4,8/min). Aussetzer von fast einer Sekunde kann kein Verfahren unsichtbar machen.
- Preis: Eingabeverzögerung 27 ms (gut) bis 40 ms (wackelig/schlecht) auf beiden Seiten.
- Eine zehn- bis hundertfache Verbesserung ist bei «Sprünge beim Gast, gute Verbindung» erreicht
  (560 → 0 pro Minute, KI-Spiel 73,5 → 0); bei den mittleren Abweichungen ist es Faktor 1,7 bis 5,7.

**Overdrive** (`tests/overdrive-netinterp.test.mjs`, Auto fährt eine Kurvenbahn, Zustände 20/s):
ruhiges Netz Ruckeln 2,2 % → 0,0 % der Bilder, Abweichung von der Bahn Ø 0,10 → 0,03 m;
schwankendes Netz 29,0 % → 0,1 %, 0,11 → 0,03 m; Puffer im Mittel 77 bzw. 109 ms.

**Browser-Test** (zwei Browser-Instanzen, lokale Firebase-Emulatoren, Testbrowser teils im Hintergrund
gedrosselt): Match startet auf beiden Seiten, Ping 75–135 ms, Diagnose zeigt Verzögerung 2–3 Schritte und
0 Korrekturen; Verlassen über das Menü → beim anderen sofort «Du hast gewonnen! …» mit drei Knöpfen;
«Erneut spielen» → neues Match im selben Raum; Instanz geschlossen → Sieg nach etwa 1,5 s.

## 8. Firebase-Datenverbrauch und Kosten

| Spiel | vorher | nachher | Grundlage |
|---|---|---|---|
| Wabbelball, 1 Match-Stunde, beide Spieler zusammen (Download) | 19–29 MB | 25–40 MB | [gemessen, Simulation] JSON-Grösse + 110 Byte je Nachricht |
| Overdrive, 2 Spieler | etwa 50–100 MB/h (Schätzung vom 2026-12-11) | etwa +2 MB/h, also +2–4 % (Zeitstempel ≈ 15 Zeichen je Zustand, 20 Zustände/s) | [erwartet, gerechnet] |
| Meme Area, Lobby, übrige Spiele | unverändert | unverändert | – |

- Der kostenlose Spark-Tarif der Realtime Database erlaubt (nach meinem Wissensstand) 10 GB Download pro
  Monat. Das reicht für etwa **250–400 Stunden** Wabbelball online (vorher etwa 350–520). Was Firebase
  tatsächlich zählt (inklusive Protokoll-Overhead), zeigt die Firebase-Konsole unter Realtime Database ›
  Nutzung; bitte nach der Veröffentlichung beobachten. **[offen]**
- **Keine zusätzlichen Kosten:** Kein neuer Dienst, keine Tarifänderung, keine Regeländerung. Im Spark-Tarif
  wird nichts abgerechnet. Nur bei einem späteren Wechsel auf Blaze würde zusätzlicher Download Geld kosten.
- Erhöhter Verbrauch ist bewusst: sofortiges Senden jedes Tastenwechsels ist die Grundlage der kleineren
  Abweichungen.

## 9. Gemessen, erwartet, offen

| Aussage | Status |
|---|---|
| Wabbelball: kleinere Abweichungen, Gast = Gastgeber, Werte in Abschnitt 7 | [gemessen, Simulation mit echtem Spielcode] |
| Overdrive: weniger Ruckeln | [gemessen, Simulation mit echtem Interpolationscode] |
| Verlassen, Aufgabe, Wiederverbinden, keine doppelten Ergebnisse | [gemessen: Tests + Browser-Test] |
| Grafik-Automatik nach deinen Regeln (Wartezeiten, keine Schwingung, Bildraten-Grenze) | [gemessen: 8 Tests mit simulierten Bildzeiten] |
| Alle 13 Spiele starten ohne Konsolenfehler | [gemessen: Browser, lokal] |
| Meme Area: allein übrig → Lobby nach 12 s | [offen] nur im Code geprüft, kein automatischer Test |
| Geräte-Hinweis auf Smartphone | [gemessen: Browser mit Smartphone-Emulation] |
| Echte Internet-Matches fühlen sich ähnlich verbessert an | [erwartet] Simulation bildet Firebase-Wege nach, echte Leitungen können anders schwanken |
| Overdrive mit zwei echten Browsern | [offen] Testbrowser im Hintergrund gedrosselt (WebGL), nicht messbar |
| Verhalten auf echten Handys und Tablets | [offen] nur emuliert |
| «bye» beim Schliessen des Tabs in jedem Browser | [offen] Browser schicken es nicht immer; dann greift der 15-s-Countdown |
| Tatsächlicher Firebase-Verbrauch | [offen] erst nach Veröffentlichung sichtbar |

## 10. Verbleibende technische Grenzen

- Wabbelball: Eingabeverzögerung 27–40 ms; bei schlechten Verbindungen bleiben sichtbare Korrekturen
  (jetzt auf beide verteilt); längere Aussetzer lassen das Match kurz warten.
- Der Gastgeber hat die Referenz; ein manipulierter Gastgeber-Browser könnte schummeln (der Gast wertet bei
  abweichendem Ergebnis nicht). Echte Fairness gegen Betrug nur mit eigenem Server.
- Wer den Tab schliesst statt über das Menü aufzugeben, bekommt keine Niederlage eingetragen (sein Browser
  ist weg); der Gegner bekommt den Sieg.
- Ein verborgener Tab hält das eigene Match an; der Gegner sieht dann den 15-s-Countdown.
- Protokoll 2 und 3 spielen nicht zusammen: nach der Veröffentlichung müssen beide Spieler die Seite neu laden
  (die Lobby meldet das).
- Overdrive: Geht der Gastgeber bei drei oder mehr Menschen, endet das Rennen ohne Wertung (kein
  Gastgeber-Wechsel).
- Grafik-Automatik zur Laufzeit nur in Wabbelball, Pinball Arcade und Rope Physics.
- Alle Verbindungen laufen weiter über Firebase-Server (Umweg). Direktverbindungen siehe Abschnitt 13.

## 11. Audio und Astra-Aufträge

- **Bestand:** keine einzige Audiodatei im Repository; alle Klänge entstehen zur Laufzeit (Web Audio).
  Erfasst: 303 Klang-Einträge in 13 Spielen ([AUDIO_INVENTORY.md](audio-redesign/AUDIO_INVENTORY.md)).
- **Neu:** **21 Astra-Aufträge**, **507 Klänge** (464 Effekte und Loops, 43 Musikstücke), **736 Dateien**
  (mit Varianten). Gespeichert in `docs/audio-redesign/prompts/`.
- **Reihenfolge:** 00 (gemeinsame Bedienklänge, legt Stil und Pegel fest) → 02 Wabbelball → 03 und 03b
  Overdrive → 07 Meme Area → 01 PolyRush → 05 Rope → 04 Bridge → 06 und 06b Pinball → 10 und 10b Firnwache →
  08 Aircraft → 12 Höhenrausch → 13 PC Store → 09 Factory → 11 Flaggenquiz → M1–M4 Musik (optional).
- **Lieferung:** je Auftrag eine ZIP-Datei mit allen WAV-Dateien (48 kHz, 24 Bit, Namen wie im Auftrag,
  Varianten `_01`, `_02` …) und `manifest.csv`, dazu ein kurzer Bericht von Astra.
- **Rückgabe:** ZIP-Dateien unverändert nach `C:\Users\riefe\Downloads\Spielwerk\astra-audio\` legen, dann
  Claude schreiben, welche vorliegen, und die Integration ausdrücklich freigeben.
- Richtlinien: [SOUND_DESIGN_GUIDELINES.md](audio-redesign/SOUND_DESIGN_GUIDELINES.md), Ablauf der
  Integration: [INTEGRATION_PLAN.md](audio-redesign/INTEGRATION_PLAN.md).

## 12. Durchgeführte Tests

| Prüfung | Ergebnis |
|---|---|
| `npm run test:all` (15 Dateien) | 325 Tests bestanden: aircraft 29, bridge 25, flaggen 25, memearea 21, overdrive-net 4, overdrive-netinterp 4 (neu), perf 8 (neu), pinball 35, rope 90, site 13, wabbelball-net 22 (+3 neu), wabbelball-online-sim 3, wabbelball-server 5, wabbelball-systems 16, wabbelball 25 |
| `tests/wabbelball-netbench.mjs` | Messungen Abschnitt 7 (alt gegen neu, 3 Profile, 2 Eingabearten, 3 Bildraten-Paare) |
| Browser, lokal mit Firebase-Emulatoren | alle 13 Spiele gestartet, keine Konsolenfehler; Wabbelball online mit zwei Instanzen (Match, Verlassen, Tab schliessen, Erneut spielen); PolyRush-Menü, Wabbelball-Farben, PC-Store-Titel, Ankündigungskarte, Geräte-Hinweis (Smartphone-Emulation) per Bildschirmfoto |
| `node tools/csp-hash.mjs` | Startseite und PC-Store-Seite in Ordnung |
| `node tools/build-site.mjs --list` | 900 Dateien, keine fehlenden Importe |
| `npm run test:rules` | nicht ausgeführt: Sicherheitsregeln unverändert |

Neu hinzugekommene Tests in `wabbelball-net`: absichtliches Verlassen (beide Richtungen, Ergebnis genau
einmal), Verschwinden mit Countdown und Rückkehr innerhalb der Frist, eigener Verbindungsverlust (kein Sieg).

## 13. Entscheidungen, die bei dir liegen

1. **Meme-Arena-Ankündigung:** nicht eingetragen. Meme Area ist auf der Live-Seite bereits als Spiel
   (Neu, Spielen) veröffentlicht; «… Meme Arena kommt.» wäre zeitlich falsch. Ausserdem heisst das Spiel
   «Meme Area», nicht «Meme Arena», und «Make it Meme» ist der Name eines fremden Produkts. Den Text kannst du
   jederzeit unter Admin › Ankündigung eintragen (erste Zeile Überschrift, zweite Zeile Text).
2. **Direktverbindungen (WebRTC) – Vorschlag, nicht umgesetzt:** Die Spieler würden direkt verbunden statt
   über Firebase. Vorteile: kürzere Wege (je nach Wohnort spürbar weniger Ping **[erwartet, nicht
   gemessen]**), fast kein Firebase-Download. Nachteile: Die
   IP-Adressen der Spieler werden füreinander sichtbar (Datenschutz), bei manchen Netzen braucht es einen
   Relay-Server (TURN, kostet oder muss betrieben werden), mehr Fehlerquellen. Braucht deine Zustimmung.
3. **«Bubble Bash»:** Ein Spiel mit diesem Namen gibt es im Repository nicht; behandelt wurde Wabbelball
   (das 1-gegen-1-Spiel), dazu Overdrive.
4. **Veröffentlichen** (siehe Abschnitt 16) und **Freigabe von Phase 42** (Audiointegration).

## 14. Noch ausstehende Arbeiten

- Astra-Aufträge ausführen (du), danach Audiointegration (Phase 42, nach deiner Freigabe).
- Nach der Veröffentlichung: ein echtes Wabbelball- und Overdrive-Match zu zweit über das Internet; Firebase-
  Nutzung beobachten.
- Entscheidungen aus Abschnitt 13.
- Optional später: Grafik-Automatik zur Laufzeit für weitere Spiele, Gastgeber-Wechsel in Overdrive.

## 15. Geänderte und neue Dateien

**Neu (11):** `shared/ui/theme.js`, `shared/perf.js`, `portal/compat.js`, `games/wabbelball/net/peer.js`,
`games/overdrive/game/netinterp.js`, `tests/overdrive-netinterp.test.mjs`, `tests/perf.test.mjs`,
`tests/wabbelball-netbench.mjs`, `docs/designsystem.md`, `docs/spiele-qualitaetsupdate.md`, dieser Bericht,
dazu der Ordner `docs/audio-redesign/` (README, Inventur, Richtlinien, Integrationsplan, 21 Aufträge).

**Geändert (47):** `index.html`, `package.json`, `portal/admin.js`, `portal/catalog.js`, `portal/portal.js`,
`shared/backend.js`; Wabbelball: `main.js`, `data/texts.js`, `game/app.js`, `game/training.js`,
`net/room.js`, `save/store.js`, `ui/hud.js`, `ui/style.js`, `ui/screens/menu.js`, `ui/screens/play.js`;
Overdrive: `main.js`, `net.js`, `game/race.js`, `ui/hud.js`, `ui/menus.js`, `ui/style.js`; PolyRush:
`main.js`, `ui.js`; Pinball: `main.js`, `ui.js`; Aircraft: `main.js`, `ui.js`; Factory: `main.js`, `ui.js`;
Firnwache: `main.js`, `ui.js`; `games/bridge/main.js`, `games/flaggen/main.js`, `games/memearea/main.js`,
`games/memearea/net/room.js`, `games/murmeli/main.js`, `games/rope/main.js`, `games/pcstore/index.html`,
`games/pcstore/style.css`; Tests: `wabbelball-net.test.mjs`, `wabbelball-online-sim.test.mjs`; Doku:
`docs/README.md`, `docs/wabbelball.md`, `docs/wabbelball-checkliste.md`, `docs/memearea.md`,
`docs/memearea-sounds.md`.

Nicht geändert: Firebase-Regeln (`firebase/`), Admin-Datenmodell, Spielstände, Bestenlisten, Abhängigkeiten.

## 16. Git-Branch, Stand und Veröffentlichen

- **Branch:** `feature/spielwerk-quality-overhaul`, abgezweigt von `main` (Commit 7f2bae0 «Meme Area»).
  Alle Änderungen liegen ungespeichert im Arbeitsordner (nicht committet). Nichts ist gepusht oder live.
- **Sicherung:** `C:\Users\riefe\Downloads\Spielwerk\spielwerk-backup-2026-12-16-vor-quality-overhaul`.
- **Live geht es erst, wenn du es tust:** in GitHub Desktop auf diesem Branch committen, dann nach `main`
  zusammenführen und pushen (oder den Branch pushen und auf GitHub einen Pull Request zusammenführen).
  Firebase muss dafür nicht angepasst werden. Spieler mit offener alter Seite müssen neu laden, damit Online
  zusammenpasst.
