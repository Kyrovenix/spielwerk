# Dokumentation

- [../ANLEITUNG.md](../ANLEITUNG.md) – Spielwerk einrichten: Firebase (Konten, Bestenlisten, Spielstände, Online) und GitHub Pages

- [wabbelball.md](wabbelball.md) – Wabbelball: Aufbau, Physikwerte und Abweichungen, Regeln, KI, Online, Speicher, Fortschritt, Tests, bekannte Grenzen
- [wabbelball-checkliste.md](wabbelball-checkliste.md) – Entwicklungscheckliste mit Status und Nachweis je Anforderung
- [../server/wabbelball/README.md](../server/wabbelball/README.md) – eigenständiger Online-Server: Start, Umgebungsvariablen, TLS, systemd, Docker, Protokoll

Tests (Node 18 oder neuer, ohne Abhängigkeiten):

```sh
npm test                                   # die drei Wabbelball-Testdateien
node tests/<spiel>.test.mjs                # die Tests der anderen Spiele
```
