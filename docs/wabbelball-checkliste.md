# Wabbelball – Entwicklungscheckliste

Abgeleitet aus dem Entwicklungsauftrag «Blobby Volley – Modern 2.5D Edition».
Legende: `[ ]` offen · `[~]` in Arbeit · `[x]` umgesetzt, integriert, geprüft · `[!]` umgesetzt mit dokumentierter Einschränkung.
Ein Punkt ist erst abgehakt, wenn er läuft, in Spielwerk eingebunden und geprüft ist. Nachweise:
**T1** `tests/wabbelball.test.mjs` (25 Tests) · **T2** `tests/wabbelball-systems.test.mjs` (16) · **T3** `tests/wabbelball-net.test.mjs` (22) · **T4** `tests/wabbelball-online-sim.test.mjs` (3)
· **B** Prüfung im Browser (lokaler Testserver, Spielwerk-Portal und Testseite, Skripte und Bildschirmfotos) · **D** Dokumentation.

Hinweis zum Namen: Das Spiel heisst **Wabbelball**. Spielgefühl, Regeln und Physikwerte orientieren sich an Blobby Volley 2;
Name, Figuren, Grafik, Klänge und Code sind eigenständig (siehe `docs/wabbelball.md`).

## A. Arbeitsweise und Schutz der Seite (Abschnitte 2, 3)
- [x] A1 Webseite vollständig analysiert (Portal, Katalog, Bestenliste, Räume, Tests, Spiele-Einbindung) – D
- [x] A2 Abhängigkeiten der Portal-Seite verstanden (Schalter in board/mine/profileDetails mit Polyrush als Standardfall) – D
- [x] A3 Bestehende Testsuiten vor Beginn ausgeführt (Baseline: aircraft 29, bridge 25, flaggen, pinball 35, rope 90 grün)
- [x] A4 Spiel modular in `games/wabbelball/`, Präfix `wb-` für CSS, Speicher `wabbelball.*`, IndexedDB `wabbelball`
- [x] A5 Keine globalen CSS-Regeln; Style wird beim Beenden entfernt; Debug-Handle nur auf der lokalen Testseite – B
- [x] A6 Änderungen an bestehenden Dateien nur ergänzend (catalog.js, portal.js, net.js, package.json)
- [x] A7 Vorhandenes genutzt: Profilname, Bestenliste (`submitWb`/`wbRows`), Gamepad-Hilfen (`padLabel`, `navMove`), Raum-Funktion
- [x] A8 Regressionstest: alle bestehenden Testsuiten grün, Flaggenquiz, Pinball, Overdrive, Rope starten weiterhin – B

## B. Physik (Abschnitt 6)
- [x] B1 Eigene 2D-Simulation, fester Takt 75 Schritte/s – T1
- [x] B2 Bildratenunabhängig (30/60/144 Hz und Ruckeln getestet), Interpolation beim Zeichnen – T1
- [x] B3 Konstanten zentral und kommentiert in `core/constants.js` – D
- [x] B4 Laufen 4,5, Sprung −15,1, halbe Schwerkraft bei gehaltener Taste (Gipfel 206,38 nach 33 Schritten) – T1
- [x] B5 Keine Doppelsprünge, Landung, Wand- und Netzgrenzen – T1
- [x] B6 Ball: Schwerkraft 0,287, feste Abprallgeschwindigkeit ≈ 13,12, Richtung aus dem Kontaktpunkt – T1
- [x] B7 Kollisionsform zwei Kreise (r = 25 oben, r = 33 unten) – T1
- [x] B8 Wände, Netzseite, Netzkante mit 0,7/0,9 – T1
- [!] B9 Kein Tunneln: Höchstgeschwindigkeit 34 statt Unterteilung; 20 000 Schüsse ohne Durchdringen – T1, D
- [x] B10 Ball bleibt nie in Netz oder Figur stecken – T1
- [x] B11 Mehrfachkontakt zählt einmal (11 Schritte) – T1
- [x] B12 Deterministisch, Fingerabdruck pro Zustand; Wiederholungen und Online prüfen ihn – T1, T2, T3
- [x] B13 Rotation nur Darstellung
- [x] B14 Testfälle Flugbahn, gerade/seitliche/untere Kontakte, Netzkante, Netzseite, schnelle Kontakte, Ecken, Bildraten – T1
- [x] B15 Abweichungen dokumentiert (64-Bit, Rotationsbereich, Höchstgeschwindigkeit, feste Pausen) – D

## C. Regeln und Spielablauf (Abschnitte 5, 12.1, 21)
- [x] C1 Aufschlagrecht: nur der Aufschläger punktet, sonst Aufschlagwechsel – T1
- [x] C2 Rally-Point: jeder Ballwechsel ein Punkt, Gewinner schlägt auf – T1
- [x] C3 Höchstens 3 Berührungen, die 4. ist Fehler; Gegnerberührung setzt zurück – T1
- [x] C4 Sand = Fehler der Seite, auf der der Ball landet – T1
- [x] C5 15 Punkte, 2 Vorsprung, 14:14 wird verlängert – T1
- [x] C6 Aufschlag: Ball hängt bis zur ersten Berührung – T1
- [x] C7 Toter Ball: keine Figurberührung, gedämpftes Ausrollen, dann Aufschlag – T1
- [x] C8 Zustandsmaschine Countdown → Aufschlag → Ballwechsel → toter Ball (→ Sofort-Wiederholung) → … → Satzpause → Matchende – T1, B
- [x] C9 Kein Doppelstart, Pause friert die Simulation ein – B
- [x] C10 Sonderfälle Netz, zu viele Berührungen, schnelle Mehrfachkontakte – T1

## D. Spielmodi (Abschnitt 12.2)
- [x] D1 Schnelles Match (5 Punkte, kurze Pausen) – T1, B
- [x] D2 Standard (Aufschlagrecht, 15 Punkte) – T1, B
- [x] D3 Best of 3 mit Satzstatistik – T1
- [x] D4 Best of 5 – T1
- [x] D5 Rally-Point getrennt vom Klassischen – T1
- [!] D6 Benutzerdefiniert: Punkte, Sätze, Vorsprung, Berührungen, Zählweise, Aufschlagregel, erster Aufschlag, Entscheidungssatz, Pausen, Strand; Sofort-Wiederholungen werden in den Einstellungen geschaltet, nicht pro Match
- [x] D7 Training: 6 Übungen (Aufschlag, Annahme, Hochhalten, Schmettern, Block, Zielspiel) und freies Spiel; jeder Versuch wird automatisch neu aufgebaut – T2, B
- [x] D8 Kein Platzhalter; Originaltempo überall (Zeitlupe nur in Wiederholungen)

## E. Grafik (Abschnitte 7–11)
- [x] E1 2.5D mit Licht, Schatten, plastischen Formen, Tiefenebenen, leichter Parallaxe – B
- [x] E2 Sieben Ebenen: Himmel, Horizont, Meer, Landschaft, Spielfeld, Figuren/Netz/Ball, Vordergrund – B
- [x] E3 Ziehende Wolken, Wellen, Glitzern, schwankende Palmen; Hintergründe zwischengespeichert – B
- [x] E4 Netz mit Pfosten, Netzband, Schatten, sichtbare Feldgrenzen – B
- [x] E5 Sechs Strände mit identischer Physik – B
- [!] E6 Feste Kamera im Ballwechsel; Kamerafahrt beim Start und Matchende; Wiederholungen ohne eigene Kamerafahrt
- [x] E7 Gelee-Figuren mit Augen, Glanz, Schatten, Farben, 10 Looks – B
- [x] E8 Atmen, Blick zum Ball, Blinzeln, Lehnen beim Laufen, Strecken, Landung, Kontakt, Jubel, Enttäuschung, Sieg, Niederlage, Begrüssung – B
- [x] E9 Squash & Stretch nur im Bild – T1 (Physik unberührt)
- [x] E10 Ball mit Schattierung, Segmenten, Rotation, Schatten nach Höhe – B
- [x] E11 Acht Bälle mit gleicher Physik – B
- [x] E12 Partikel: Sand bei Landung/Sprung/Aufprall, Staub beim Laufen, Funken beim Kontakt, Konfetti bei Punkten – B
- [x] E13 Keine Ballspur
- [x] E14 Effektstufen (aus, wenige, normal, viele), bewegte Umgebung abschaltbar – B
- [x] E15 Markierung, wenn der Ball über dem Bildrand ist (abschaltbar) – B

## F. KI (Abschnitt 13)
- [x] F1 Nur links/rechts/springen, keine Vorteile, sieht den Ball mit Reaktionszeit – D
- [x] F2 Flugbahnvorhersage mit der echten Physik, Bewertung der Schläge – T2
- [x] F3 Zustände (warten, zurücklaufen, Annahme, Zuspiel, Angriff, Block, Aufschlag) – D
- [x] F4 Fünf messbar verschiedene Stufen (Experte schlägt Anfänger 4/4; einfache Bälle zurückgespielt: Anfänger 57 %, Leicht 82 %, Normal 94 %) – T2
- [x] F5 Fünf Spielstile – T2
- [x] F6 Mitwachsende KI (abschaltbar, ändert nur die Stärke) – B
- [x] F7 Denkzeit im Budget (höchstens wenige ms), alle Stufen/Stile spielen fehlerfrei – T2

## G. Lokaler Mehrspieler (Abschnitt 14)
- [x] G1 Zwei Spieler an einer Tastatur (A/D/W und Pfeiltasten) – B
- [!] G2 Zwei Controller oder Tastatur + Controller (Zuweisung per Taste); ohne echte Controller-Hardware geprüft
- [!] G3 Tablet zu zweit mit getrennten Hälften; Logik umgesetzt, nicht mit echtem Mehrfinger-Touch geprüft
- [x] G4 Name, Farbe, Look, Gerät, Bereit; Start erst wenn beide bereit – B
- [x] G5 Gerätekonflikte und zu ähnliche Farben werden verhindert – B

## H. Online (Abschnitt 15)
- [x] H1 Private Räume: erstellen, Code, kopieren, beitreten, verlassen, bereit, Modus, Farbkonflikt, Start, Revanche – T3
- [x] H2 Codes eindeutig (Server prüft), Räume verfallen (Server 10 min, Spielwerk: solange Spieler da sind) – T3
- [x] H3 Gegnersuche: suchen, abbrechen, finden, Status, Start; verlassener Gegner wird gemeldet – T3
- [x] H4 Keine erfundenen Spielerzahlen (nur echte Suchende), kein Chat
- [x] H5 Autorität (Gastgeber bzw. Server) vergibt Punkte, nimmt nur Tasten an – T3
- [x] H6 Tasten mit Folgenummer und Schritt, Vorhersage, Abgleich; in Spielwerk-Räumen seit Raumprotokoll 3 (2026-12-16) Rollback auf beiden Seiten mit Eingabeverzögerung 1–3 Schritte und Fingerabdruck alle 16 Schritte (`net/peer.js`) – T3, T4
- [x] H6b Flüssig auch bei schwankender Verbindung: gemeinsamer Takt, Warten erst nach 1 s ohne Tasten, Korrekturen laufen weich aus; Gast und Gastgeber gleich behandelt (Messung `tests/wabbelball-netbench.mjs`: fremde Figur beim Gast im Mittel 62 → 11 Einheiten); 25–40 MB pro Stunde – T3, T4
- [x] H7 Ping und Verbindungsqualität im HUD – B
- [x] H8 Abbruch, Rückkehr (15 s mit Countdown), Raum voll, unbekannter Code, falsche Version, Gegner weg – deutsche Meldungen – T3
- [x] H8b Gegner verlässt absichtlich (Menü, Tab schliessen): sofort «Du hast gewonnen! Dein Gegner hat das Match verlassen.» mit Neuen Gegner suchen / Erneut spielen / Hauptmenü; Sieg nur einmal, Erfahrung anteilig; eigene Verbindung weg: keine Wertung – T3, B
- [x] H9 Ratenlimit, Grössenlimit, Prüfung jeder Nachricht, zufällige Tokens, keine Geheimnisse im Frontend – T3
- [x] H10 Eigener Node-Server ohne Abhängigkeiten mit Anleitung, Umgebungsvariablen, nginx/systemd/Docker – T3, D
- [x] H11 Echter Status im Spiel; Einzel- und lokales Spiel brauchen kein Netz
- [!] H12 Server-Ende-zu-Ende lokal und Spielwerk-Räume mit Ersatz-Raum getestet; zusätzlich zwei Browser-Instanzen gegen die lokalen Firebase-Emulatoren (Match, Verlassen, Tab schliessen, Revanche); ein Live-Test mit zwei Personen über das Internet ist nicht automatisch möglich
- [ ] H13 Eigener Server öffentlich in Betrieb – **offen**: externe Voraussetzung (Rechner, Domain, TLS). Bis dahin läuft Online in Spielwerk über die Raum-Funktion der Seite

## I. Steuerung (Abschnitte 16–18)
- [x] I1 P1 A/D/W (auch Leertaste), P2 ←/→/↑, Esc/P Pause, Enter bestätigt – T2, B
- [x] I2 Frei belegbar, Konflikte werden aufgelöst, Standard wiederherstellbar – T2
- [x] I3 Gleichzeitige Tasten, Fokusverlust löscht Tasten, kein Seitenscrollen – B
- [!] I4 Controller: mehrere, Zuweisung, Totzone, Sprungtaste belegbar, Status, Trennen, PS/Xbox-Symbole, Menüs, Vibration; ohne echte Hardware geprüft
- [x] I5 Touch: links laufen, rechts springen, Mehrfinger, Grösse, Deckkraft, Seiten tauschen, sichere Bereiche – B (Handy-Ansicht)
- [!] I6 Hochformat: statt Dreh-Hinweis eigenes Layout (Feld oben, Tasten unten), spielbar – B

## J. Oberfläche (Abschnitte 19, 20, 22, 23)
- [x] J1 Hauptmenü mit allen Bereichen über einem laufenden Demo-Match – B
- [x] J2 Alle Bildschirme öffnen fehlerfrei, flache Menüs – B
- [x] J3 HUD: Punkte, Namen, Farben, Aufschlag, Sätze, Berührungen, Pause, Verbindung – B
- [x] J4 Hinweise: Countdown, Aufschlag, Punkt, Aufschlagwechsel, 4. Berührung, Satzball, Matchball, Satz und Sieg – B
- [x] J5 Pause-Menü mit Sicherheitsabfragen – B
- [x] J6 Online-Pause friert nicht ein – D
- [x] J7 Ergebnis mit echter Statistik, Erfahrung, Stufe, Freischaltungen, Erfolgen, Aktionen – B

## K. Fortschritt, Individualisierung, Erfolge, Statistik (Abschnitte 24–27)
- [x] K1 Erfahrung nachvollziehbar aufgeschlüsselt, keine bei Abbruch, keine Pflichtzeiten – T2, B
- [x] K2 50 Stufen mit zentraler Kurve – T2
- [x] K3 14 Farben, 10 Looks, 8 Bälle, 6 Strände mit Vorschau, Sperre und Bedingung – T2, B
- [x] K4 Nur durch Spielen, keine Käufe, keine Lootboxen – T2
- [x] K5 30 Erfolge (3 geheim), nie doppelt – T2
- [!] K6 Statistik aus echten Ereignissen: Übersicht, gegen KI, Modi, Rekorde, Verlauf; Lokal/Online/Training als Kennzahlen, nicht als eigene Tabellen
- [x] K7 Spielwerk-Bestenliste (Stufe), «Dein Stand», Profilkarte, Spielerzahl – B

## L. Wiederholungen (Abschnitt 28)
- [x] L1 Aufzeichnung von Regeln, Startwert, Tastenwechseln, Physikversion, Kosmetik, Fingerabdruck – T2
- [x] L2 Exakte Wiedergabe, Schlüsselbilder für schnelles Springen – T2
- [x] L3 Automatische Highlights (lange Ballwechsel, Schmetterbälle, Satz- und Matchbälle, knappe Stände) – T2
- [x] L4 Abspielen, Anhalten, Anfang, ±5 s, Zeitleiste, 0,25×–2×, Highlights, Verlassen; Vollbild über Spielwerk – B
- [x] L5 Sofort-Wiederholung besonderer Ballwechsel in Zeitlupe, überspringbar, abschaltbar, ohne Doppelwertung – B
- [x] L6 Archiv (Datum, Modus, Spieler, Ergebnis, Dauer, Highlights, Favorit, Löschen), 12 automatisch + 100 Favoriten – B
- [!] L7 Teilen als Text-Code (kopieren und einfügen) mit Prüfung; Datei-Download ist in Spielwerk nicht erlaubt – T2

## M. Audio, Einstellungen, Tutorial (Abschnitte 29–31)
- [x] M1 23 erzeugte Klänge mit Variation, Meeresrauschen, Wind, Möwen, Grillen – B
- [x] M2 Gesamt, Effekte, Menü, Umgebung, stumm; Ton erst nach erster Eingabe – B
- [x] M3 Einstellungen Spiel/Grafik/Ton/Steuerung/Barrierefreiheit/Daten wirksam und gespeichert – B, T2
- [x] M4 Anleitung in 7 Schritten, überspringbar, wiederholbar – T2, B
- [x] M5 Regeln und Steuerung aus Menü und Pause erreichbar – B

## N. Speicherung, Sprache, Technik (Abschnitte 32–35)
- [x] N1 Version, Prüfung, Standardwerte, Migration, Sicherung, Zurücksetzen nur nach Eintippen – T2
- [x] N2 Wiederholungen in IndexedDB, Ersatz im Speicher, Speicher-voll-Behandlung
- [!] N3 Alle Texte deutsch, fast alle in `data/texts.js`; einzelne kurze Hinweise stehen direkt in den Bildschirmdateien
- [x] N4 Canvas 2D mit begrenzter Pixeldichte, zwischengespeicherte Ebenen, Partikelpool – B
- [x] N5 Beim Verlassen wird alles freigegeben (Style, Elemente, Ton, Timer, Listener, Verbindungen) – B
- [x] N6 Automatische Qualität (ohne Physikänderung)
- [x] N7 Feste Feldproportionen, Strand füllt den Rest; gleiche Sicht für alle – B
- [x] N8 Fokus, hoher Kontrast, Schriftgrösse, Tastatur-/Controller-Menüs, reduzierte Bewegung, Farbhilfe-Symbole – B

## O. Integration in die Seite (Abschnitt 36)
- [x] O1 Katalogeintrag (Titel, Beschreibung, Genre Sport, Modi, Geräte, Start) – B
- [x] O2 Eigene Bilder aus dem echten Spiel (Titelbild + 3) – B
- [x] O3 Bestenliste, «Dein Stand», Profilkarte, Spielerzahl, Bewertungen, Filter – B

## P. Fehlerfälle (Abschnitt 37)
- [x] P1 Doppelklick Start, Menüwechsel, Fokusverlust (Auto-Pause), Tabwechsel, Grössenänderung, Drehen – B
- [x] P2 Controller trennen, Verlassen der Wiederholung, Netz/Server weg – T3, B
- [x] P3 Speicher voll (Meldung), beschädigte Daten, sofortige Revanche, Einstellungen im Match, mehrfach öffnen/schliessen – T2, B

## Q. Tests, Code, Dokumentation, Abschluss (Abschnitte 38–43)
- [x] Q1 Automatische Tests: 63 Wabbelball-Tests in vier Dateien, alle grün
- [x] Q2 Browserprüfung von Menüs, Matches, Training, Wiederholungen, Layouts (16:9, 4:3, Handy hoch)
- [x] Q3 Server-Ende-zu-Ende lokal – T3
- [x] Q4 Regression aller bestehenden Testsuiten und Spiele
- [x] Q5 Modulare Struktur, keine Konsolenausgaben im Spiel
- [x] Q6 Dokumentation: `docs/README.md`, `docs/wabbelball.md`, `server/wabbelball/README.md`
- [x] Q7 Abschlussbericht mit ehrlicher Testübersicht und offenen Punkten
