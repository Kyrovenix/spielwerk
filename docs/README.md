# Dokumentation

- [../ANLEITUNG.md](../ANLEITUNG.md) – Spielwerk einrichten: Firebase (Konten, Bestenlisten, Spielstände, Online) und GitHub Pages, die Admin-Seite
- [betrieb.md](betrieb.md) – Veröffentlichen in der richtigen Reihenfolge, Soll-Einstellungen in Firebase, Rückfall, Konto löschen
- [sicherheit.md](sicherheit.md) – Umsetzung des Sicherheitsberichts SW-01 bis SW-16 mit Tests und offenen Punkten
- [abhaengigkeiten.md](abhaengigkeiten.md) – Bibliotheken mit Versionen, Prüfung auf Lücken, Integrität, ausgelieferte Dateien

- [wabbelball.md](wabbelball.md) – Wabbelball: Aufbau, Physikwerte und Abweichungen, Regeln, KI, Online, Speicher, Fortschritt, Tests, bekannte Grenzen
- [wabbelball-checkliste.md](wabbelball-checkliste.md) – Entwicklungscheckliste mit Status und Nachweis je Anforderung
- [../server/wabbelball/README.md](../server/wabbelball/README.md) – eigenständiger Online-Server: Start, Umgebungsvariablen, TLS, systemd, Docker, Protokoll

Tests (Node 22 oder neuer, ohne Abhängigkeiten):

```sh
npm run test:all                           # alle Tests der Spiele und der Seite
npm test                                   # nur die vier Wabbelball-Testdateien
node tests/<datei>.test.mjs                # einzeln
npm run test:rules                         # Sicherheitsregeln im Firebase-Emulator (braucht npm install in tests/rules und Java)
```
