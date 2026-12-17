# Dokumentation

- [../ANLEITUNG.md](../ANLEITUNG.md) – Spielwerk einrichten: Firebase (Konten, Bestenlisten, Spielstände, Online) und GitHub Pages, die Admin-Seite
- [betrieb.md](betrieb.md) – Veröffentlichen in der richtigen Reihenfolge, Soll-Einstellungen in Firebase, Rückfall, Konto löschen
- [sicherheit.md](sicherheit.md) – Umsetzung des Sicherheitsberichts SW-01 bis SW-16 mit Tests und offenen Punkten
- [abhaengigkeiten.md](abhaengigkeiten.md) – Bibliotheken mit Versionen, Prüfung auf Lücken, Integrität, ausgelieferte Dateien

- [bericht-qualitaetsupdate-2026-12.md](bericht-qualitaetsupdate-2026-12.md) – Qualitätsupdate 2026-12: Änderungen, Multiplayer-Ursachen und Messwerte, Datenverbrauch, Tests, Grenzen, offene Entscheidungen
- [spiele-qualitaetsupdate.md](spiele-qualitaetsupdate.md) – dasselbe Update pro Spiel (alle 13 Spiele)
- [designsystem.md](designsystem.md) – gemeinsames Design der Spiele (`shared/ui/theme.js`), automatische Grafikqualität (`shared/perf.js`), Hinweis bei fehlender Maus und Tastatur, Ankündigungskarte
- [audio-redesign/README.md](audio-redesign/README.md) – Neugestaltung aller Klänge: Inventur, Richtlinien, 21 Astra-Aufträge, Rückgabe, Integrationsplan

- [memearea.md](memearea.md) – Meme Area: Aufbau, Ablauf, Datenmodell, Sicherheit, Vorlagen, bekannte Templates (nur Admin), Einrichten, Verbrauch, Tests, Grenzen
- [memearea-vorlagen.md](memearea-vorlagen.md) – alle mitgelieferten Vorlagen mit Urheber, Lizenz und Quelle (erzeugt von tools/memes/build.mjs)
- [memearea-sounds.md](memearea-sounds.md) – optionale Beschreibungen, um Soundeffekte und Musik mit einem Audio-Modell zu erzeugen

- [wabbelball.md](wabbelball.md) – Wabbelball: Aufbau, Physikwerte und Abweichungen, Regeln, KI, Online, Speicher, Fortschritt, Tests, bekannte Grenzen
- [wabbelball-checkliste.md](wabbelball-checkliste.md) – Entwicklungscheckliste mit Status und Nachweis je Anforderung
- [../server/wabbelball/README.md](../server/wabbelball/README.md) – eigenständiger Online-Server: Start, Umgebungsvariablen, TLS, systemd, Docker, Protokoll

Tests (Node 22 oder neuer, ohne Abhängigkeiten):

```sh
npm run test:all                           # alle Tests der Spiele und der Seite
npm test                                   # nur die vier Wabbelball-Testdateien
npm run bench:net                          # Messung Wabbelball online; alt gegen neu: npm run bench:net -- --dir <Ordner der alten Version>
node tests/<datei>.test.mjs                # einzeln
npm run test:rules                         # Sicherheitsregeln im Firebase-Emulator (braucht npm install in tests/rules und Java)
```
