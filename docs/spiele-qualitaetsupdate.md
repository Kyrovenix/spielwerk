# Qualitätsupdate 2026-12 – Dokumentation pro Spiel

Branch `feature/spielwerk-quality-overhaul`, Stand 2026-12-16. Gemeinsame Teile: [designsystem.md](designsystem.md)
(Gestaltung, Grafik-Automatik, Geräte-Hinweis), Audio: [audio-redesign/](audio-redesign/README.md),
Gesamtbericht: [bericht-qualitaetsupdate-2026-12.md](bericht-qualitaetsupdate-2026-12.md).

Für **alle Spiele** gilt: Das Spiel bindet beim Start das gemeinsame Thema ein (`useTheme` aus
`shared/ui/theme.js`, Klasse `swg` am Spielcontainer, Spielfarbe als `--swg-accent`) und gibt es beim
Verlassen wieder frei. Spielregeln, Physik, Tempo, Schwierigkeit, Gegner, Punkte, Fortschritt,
Freischaltungen, Steuerung, Modi, Spielstände, Bestenlisten und Erfolge sind unverändert, sofern unten nicht
anders genannt. Klänge sind unverändert (synthetisch, Web Audio; im Repository gibt es keine Audiodatei); ihre
Neugestaltung ist vorbereitet: «heute» zählt die Klang-Einträge im Code (zusammen 303), «neu» die in den
Astra-Aufträgen beschriebenen Klänge. Gestartet und auf Konsolenfehler geprüft wurden alle 13 Spiele im Browser.

---

## Wabbelball

- **Ausgangszustand:** Strand-Volleyball, Online über Firebase-Räume mit Gastgeber-Autorität; Menüs in Türkis
  mit Saira-Schrift.
- **Designprobleme:** Türkis/Grün ging im Meer des Hintergrunds unter und gefiel dem Betreiber nicht; Schrift
  wich von Spielwerk ab.
- **UI und Farben:** Hauptfarbe Spielwerk-Gelb, zweite Farbe Koralle (Logo-Wort «ball», Satz-Anzeige,
  Bestwerte), gewöhnliche Texte in Big Shoulders Display/Barlow Condensed/Archivo, Saira nur noch für Logo,
  Spielstand-Zahlen und grosse HUD-Meldungen. Knöpfe 14 px statt Pille, Menüeinträge mit feiner Kante.
  Katalogfarbe `#ff7a59`.
- **Menüs:** Pausenmenü online: «Match beenden» fragt «zählt als Niederlage»; neuer Ergebnisbildschirm «Du
  hast gewonnen! Dein Gegner hat das Match verlassen.» mit Neue Gegnersuche, Erneut spielen, Hauptmenü.
- **Behobene Fehler:** Verliess ein Spieler das Match (auch absichtlich über das Menü), wartete der andere 20 s
  mit «Verbindung wird wiederhergestellt» und landete dann ohne Ergebnisbildschirm im Menü; das Match zählte
  für niemanden, einen Sieg durch Aufgabe gab es nicht.
- **Multiplayer und Synchronisation:** Raumprotokoll 3 (`net/peer.js`): beide sagen voraus, gemeinsamer Takt,
  Eingabeverzögerung 1–3 Schritte, Abgleich ab bestätigtem Zustand, Warten erst nach 1 s. Messung siehe
  Bericht (fremde Figur beim Gast im Mittel 62 → 11 Einheiten, Sprünge 560 → 0/min).
- **Verbindungsanzeige:** berücksichtigt Vorhersage, Schwankung, Warten; Diagnosezeile mit «Bildrate
  anzeigen».
- **Ressourcen:** nach dem Ende keine Sendungen mehr, sobald der Gegner weg ist; Raum, Listener und Timer
  werden beim Verlassen freigegeben; «bye» beim Schliessen des Tabs.
- **Performance:** Grafik-Automatik nach den neuen Regeln (vorher: alle 90 Bilder, also etwa alle 1,5 s, eine
  Stufe tiefer, wenn der Mittelwert unter etwa 38 Bildern/s lag, auch im Menü, ohne Wartezeit, nie wieder
  höher).
- **Gerätekompatibilität:** Tastatur, Controller, Touch (unverändert).
- **Audio:** heute 24 Klang-Einträge im Code; neu 27 Klänge (46 Dateien, davon 6 Strand-Atmosphären) aus Auftrag [02](audio-redesign/prompts/02-wabbelball.md), Bedienung aus [00](audio-redesign/prompts/00-spielwerk-shared-ui.md).
- **Tests:** `wabbelball*.test.mjs` (5 Dateien, 71 Tests), `wabbelball-netbench.mjs`, Live-Test mit zwei
  Browser-Instanzen gegen die Firebase-Emulatoren (Match, Verlassen, Tab schliessen, erneut spielen).
- **Offen:** echter Test mit zwei Personen über das Internet; WebRTC-Entscheid (siehe Bericht).

## Overdrive X

- **Ausgangszustand:** Arcade-Rennen mit Online-Räumen bis 8 Plätze, jedes Auto sendet seinen Zustand
  20-mal pro Sekunde; eigener kantiger, roter Stil.
- **Designprobleme:** keine grossen; der kantige Renn-Stil ist Identität und bleibt.
- **UI:** Thema eingebunden (Rot), neue Verbindungszeile im HUD, Online-Menü im Rennen («Weiterfahren»,
  «Rennen verlassen»), Ergebnisbildschirm zeigt den Grund bei Sieg durch Aufgabe.
- **Behobene Fehler:** Online gab es im Rennen kein Menü (die Pausentaste zeigte nur «Online-Rennen laufen
  weiter»), verlassen ging nur durch Schliessen des Spiels; das Auto eines gegangenen Spielers verschwand
  einfach, wer übrig blieb, fuhr ohne Hinweis weiter; ging der Gastgeber, blieben seine Bots beim Gast
  stehen.
- **Multiplayer und Synchronisation:** Zeitstempel je Zustand und Interpolationspuffer
  (`game/netinterp.js`): fremde Autos werden 60–220 ms in der Vergangenheit auf einer Kurve gezeigt, die
  Position und Tempo beider Zustände trifft; bei Verspätung fahren sie höchstens 0,25 s geradeaus weiter.
  Ruckeln bei schwankendem Netz 29 % → 0,1 % der Bilder (Simulation, `tests/overdrive-netinterp.test.mjs`).
- **Match-Verwaltung:** Wer geht («bye» oder 15 s weg, Ladezeit bis 30 s erlaubt): Hinweis, Auto raus;
  bleibt nur ein Mensch übrig: «Du hast gewonnen!», Belohnung wie ein Sieg, anteilig zur gefahrenen
  Strecke; geht der Gastgeber bei mehreren Mitspielern: Rennen ohne Wertung beendet; eigene Verbindung 15 s
  weg: ohne Wertung beendet.
- **Ressourcen:** Raum wird beim Verlassen und Aufheben freigegeben («bye» beim Schliessen der Seite).
- **Audio:** heute 29 Klang-Einträge; neu 24 Klänge (41 Dateien) aus [03](audio-redesign/prompts/03-overdrive-x.md), 80 Motor-Loops für 8 Motortypen aus [03b](audio-redesign/prompts/03b-overdrive-x-motoren.md), 9 Musikstücke aus [M2](audio-redesign/prompts/M2-musik-overdrive-x.md).
- **Tests:** `overdrive-net.test.mjs`, `overdrive-netinterp.test.mjs`, Start im Browser ohne Fehler.
- **Offen:** Live-Rennen mit zwei Browsern konnte in dieser Umgebung nicht gemessen werden (Testbrowser im
  Hintergrund gedrosselt); nach der Veröffentlichung mit zwei Geräten prüfen.

## PolyRush

- **Ausgangszustand:** älteste UI: weisse, helle Menükarte auf dem 3D-Hintergrund, Saira für alles.
- **Designprobleme:** wirkte wie eine andere Webseite (hell statt dunkel, kantige 10-px-Knöpfe, eigene
  Schrift für Fliesstext).
- **UI und Farben:** dunkle Spielwerk-Glaskarten (22 px), Knöpfe 14 px mit feiner Kante, Fliesstext
  Archivo, das kursive Saira bleibt für Logo, Titel und HUD (futuristischer Charakter), blaue Kante links an
  Menü-, Pause- und Zielkarte, Hauptknopf als blauer Verlauf; Blau `#3d6bff` (lesbar auf dunkel), Signalfarbe
  Spielwerk-Gelb; alle hellen Flächen (Tagesstrecke, Ranglisten, Sektoren, Editor) auf dunkle Varianten.
- **Menüs:** Haupt-, Strecken-, Einstellungs-, Pausen-, Ziel-, Namens-, Code- und Editor-Menü übernehmen die
  neuen Werte (gleicher Aufbau, keine Funktion entfernt).
- **Audio:** heute 11 Klang-Einträge (inkl. Musik-Sequenzer); neu 26 Klänge (33 Dateien) aus [01](audio-redesign/prompts/01-polyrush.md), darunter Countdown, Untergrund, Wallride und Bestzeit, die heute fehlen; Musik aus [M4](audio-redesign/prompts/M4-musik-weitere-spiele.md).
- **Tests:** Start und Menü im Browser geprüft (Screenshot), keine Konsolenfehler.
- **Offen:** keine Grafik-Automatik zur Laufzeit (Qualität wird beim ersten Start nach Gerät gewählt).

## Rope Physics

- **Ausgangszustand und Referenz:** beste Oberfläche der Sammlung: eine klare Hauptaktion, ruhige
  Glas-Knöpfe mit grosser Rundung, Spielwerk-Schriften, Farbe sparsam. Diente als Vorlage für
  `shared/ui/theme.js`.
- **Änderungen:** Thema eingebunden (Grün bleibt); Grafik-Automatik ersetzt (vorher: unter 40 Bilder/s in zwei
  2-s-Messungen eine Stufe tiefer, kein Warten nach dem Start).
- **Audio:** heute 17 Klang-Einträge; neu 26 Klänge (41 Dateien) aus [05](audio-redesign/prompts/05-rope-physics.md), 5 Musikstücke aus [M3](audio-redesign/prompts/M3-musik-rope-physics.md).
- **Tests:** `rope.test.mjs` (90), `perf.test.mjs`, Start im Browser.

## Bridge Engineer

- **Ausgangszustand:** dunkel mit Gelb, grosser Titel, gelbe Hauptaktion – passt bereits zu Spielwerk.
- **Änderungen:** Thema eingebunden (Gelb). Keine weiteren UI-Änderungen nötig.
- **Audio:** heute 22 Klang-Einträge; neu 32 Klänge (54 Dateien, Material-Familien Holz, Stahl, Seil, Beton) aus [04](audio-redesign/prompts/04-bridge-engineer.md).
- **Tests:** `bridge.test.mjs` (25), Start im Browser.

## Pinball Arcade

- **Ausgangszustand:** Neon-Pink, Menüeinträge mit 12 px.
- **Änderungen:** Thema eingebunden (Pink), Menüknöpfe 12 → 14 px (gemeinsame Rundung); Grafik-Automatik
  ersetzt (vorher: im Spiel alle 4 s eine Stufe tiefer, wenn der Mittelwert unter etwa 42 Bildern/s lag,
  ohne Wartezeit nach dem Start, nie wieder höher).
- **Audio:** heute 50 Klang-Einträge; neu 27 Klänge (59 Dateien) aus [06](audio-redesign/prompts/06-pinball-arcade.md), 18 Ereignis-Jingles aus [06b](audio-redesign/prompts/06b-pinball-arcade-ereignisse.md), 16 Musikstücke aus [M1](audio-redesign/prompts/M1-musik-pinball-arcade.md).
- **Tests:** `pinball.test.mjs` (35), `perf.test.mjs`, Start im Browser.

## Meme Area

- **Ausgangszustand:** eigenständige Party-Optik (Lime/Pink auf Violett), bereits gerundet und mit
  Spielwerk-Schriften; Online mit Host-Wechsel.
- **Änderungen:** Thema eingebunden (Lime). Neu: Bleibt im Spiel nur ein Spieler übrig, geht der Raum nach
  12 s mit Hinweis zurück in die Lobby (vorher sass er die Runden bis zum Zeitablauf allein ab). Einzelne
  Abgänge beenden das Spiel weiterhin nicht.
- **Audio:** heute 24 Klang-Einträge; neu 16 Klänge (22 Dateien) aus [07](audio-redesign/prompts/07-meme-area.md) (deckt die Ereignisse aus [memearea-sounds.md](memearea-sounds.md) ab), Musik aus [M4](audio-redesign/prompts/M4-musik-weitere-spiele.md).
- **Tests:** `memearea.test.mjs` (21), Start im Browser; die neue 12-s-Regel ist nur im Code geprüft (kein
  automatischer Test).
- **Hinweis Ankündigung:** Meme Area ist bereits veröffentlicht (live auf der Startseite); die gewünschte
  Ankündigung «… Meme Arena kommt.» wurde deshalb nicht eingetragen (siehe Bericht).

## Aircraft Assembly

- **Änderungen:** Thema eingebunden (Gelb); Rundungen auf die gemeinsamen Stufen: Panels 12 → 18 px,
  Knöpfe 9–12 → 10–14 px.
- **Audio:** heute 23 Klang-Einträge; neu 34 Klänge (42 Dateien, 4 Motorarten × 4 Drehzahlen) aus [08](audio-redesign/prompts/08-aircraft-assembly.md).
- **Tests:** `aircraft.test.mjs` (29), Start im Browser.

## Factory Tycoon

- **Änderungen:** Thema eingebunden (Gelb); Panels 12 → 18 px, kleine Werkzeugknöpfe 9 → 10 px.
- **Audio:** heute 9 Klang-Einträge; neu 18 Klänge (23 Dateien, neu mit Maschinen-Loops) aus [09](audio-redesign/prompts/09-factory-tycoon.md).
- **Tests:** Start im Browser (kein eigener Test vorhanden).

## Firnwache

- **Änderungen:** Thema eingebunden (Orange); Hauptkarte 14 → 22 px, Menüknöpfe 10 → 14 px.
- **Audio:** heute 38 Klang-Einträge (räumlich); neu 27 Klänge (58 Dateien) aus [10](audio-redesign/prompts/10-firnwache.md) und 26 Klänge (47 Dateien) aus [10b](audio-redesign/prompts/10b-firnwache-gegner-und-welt.md).
- **Tests:** Start im Browser (kein eigener Test vorhanden).
- **Offen:** Qualität wird beim Start nach Gerät gewählt (Touch → niedrig); keine Laufzeit-Automatik.

## Flaggenquiz

- **Änderungen:** Thema eingebunden (Gelb). Oberfläche war bereits passend.
- **Audio:** heute 4 Klang-Einträge; neu 8 Klänge (11 Dateien, auch für Serie und «beherrscht») aus [11](audio-redesign/prompts/11-flaggenquiz.md).
- **Tests:** `flaggen.test.mjs` (25), Start im Browser.

## Höhenrausch

- **Änderungen:** Thema eingebunden (Gelb-Orange). Oberfläche war bereits passend.
- **Audio:** heute 22 Klang-Einträge; neu 23 Klänge (43 Dateien) aus [12](audio-redesign/prompts/12-hoehenrausch.md), Musik aus [M4](audio-redesign/prompts/M4-musik-weitere-spiele.md).
- **Tests:** Start im Browser.

## Your Own PC Store

- **Ausgangszustand:** eigene Seite im Rahmen (iframe) mit Chakra Petch und Inter, kleine eckige Knöpfe.
- **Änderungen:** Spielwerk-Schriften (Big Shoulders Display für den Titel «YOUR OWN PC STORE», Barlow
  Condensed für Überschriften, Archivo für Text), Chakra Petch bleibt für die Beschriftungen auf der
  Hardware in der 3D-Welt, JetBrains Mono für die PC-Bildschirme; Glas-Knöpfe und 14-px-Rundung im
  Titelmenü; Stylesheet-Version 9.
- **Gerätekompatibilität:** einziges Spiel ohne Touch-Steuerung: auf Geräten ohne Maus/Trackpad erscheint vor
  dem Start «Maus und Tastatur erforderlich» (Trotzdem starten / Andere Spiele); startet von selbst, sobald
  eine Maus oder Tastatur benutzt wird.
- **Audio:** heute 30 Klang-Einträge; neu 26 Klänge (43 Dateien) aus [13](audio-redesign/prompts/13-your-own-pc-store.md), Radio-Musik aus [M4](audio-redesign/prompts/M4-musik-weitere-spiele.md).
- **Tests:** Start im Browser (Titel geprüft), Hinweis auf emuliertem Smartphone geprüft, CSP-Prüfung der
  Spielseite in Ordnung.
