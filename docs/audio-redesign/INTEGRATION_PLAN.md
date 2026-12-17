# Integrationsplan für die neuen Klänge

Stand: 2026-12-16. **Diese Phase beginnt erst nach ausdrücklicher Freigabe**, wenn die Dateien von
Astra vorliegen. Bis dahin bleiben alle heutigen (synthetischen) Klänge unverändert in Betrieb; es gibt
keine leeren Dateien und keine Platzhalter.

## 1. Wo die Dateien von Astra hinkommen

Bitte die ZIP-Dateien von Astra **ausserhalb des Repositorys** ablegen, zum Beispiel:

```
C:\Users\riefe\Downloads\Spielwerk\astra-audio\
  00-spielwerk-shared-ui.zip
  01-polyrush.zip
  …
```

Entpacken ist nicht nötig. Danach in einer neuen Nachricht Bescheid geben («Die Astra-Dateien liegen in
…, bitte integrieren»). Die WAV-Dateien bleiben dort als Ausgangsmaterial; ins Repository kommen nur die
optimierten Fassungen.

## 2. Zielstruktur im Repository

```
shared/audio/
  sfx.js                  gemeinsamer Abspieler (lädt Dateien, Varianten, Stimmenbegrenzung, Rückfall auf Synthese)
  ui/                     gemeinsame UI- und Online-Klänge (Auftrag 00)
    ui_click_01.mp3 …
    manifest.json         Grundpegel, Loop-Punkte, Varianten
games/<spiel>/sfx/
  <präfix>_<name>[_nn].mp3
  manifest.json
games/<spiel>/music/      nur Spiele mit Musik (Aufträge M1–M4)
```

Präfixe: `ui` gemeinsam, `pr` PolyRush, `wb` Wabbelball, `ox` Overdrive X, `be` Bridge Engineer,
`rp` Rope Physics, `pb` Pinball Arcade, `ma` Meme Area, `aa` Aircraft Assembly, `ft` Factory Tycoon,
`fw` Firnwache, `fq` Flaggenquiz, `hr` Höhenrausch, `pc` Your Own PC Store.

`tools/build-site.mjs` nimmt `.mp3` und `manifest.json` heute schon mit (Dateitypen `json`; `mp3` wird
bei der Integration ergänzt).

## 3. Ablauf der Integration (nach Freigabe)

1. **Prüfen:** Anzahl und Namen gegen den Auftrag (README, Spalte «Dateien»), Format, Kanäle, Länge.
2. **Messen:** Spitze und Lautheit (`ffmpeg -af ebur128,astats`), Klicks am Anfang und Ende, Loop-Nähte.
   Abweichungen über 3 LU werden beim Optimieren ausgeglichen, Fehler (Klicken, Clipping, falsche
   Länge) gesammelt und ggf. als kurzer Nachauftrag an Astra formuliert.
3. **Optimieren:** Stille am Anfang entfernen, Ende ausblenden, auf Zielpegel bringen, MP3 erzeugen,
   Loop-Punkte messen und ins Manifest schreiben.
4. **Gemeinsamer Abspieler:** `shared/audio/sfx.js` mit `load(manifest)`, `play(id, { vol, pan, rate })`,
   `loop(id)` und Rückfall: Solange eine Datei nicht geladen ist oder fehlt, ruft er den bisherigen
   synthetischen Klang auf. Jedes Spiel bekommt in seinem `audio.js` eine Zeile pro Klang, die zuerst die
   Datei versucht.
5. **Einbauen:** Spiel für Spiel, in der Reihenfolge der Aufträge; die bestehenden Auslöser bleiben
   (die Klang-Namen im Code ändern sich nicht).
6. **Abstimmen:** Lautstärken im Spiel gegeneinander (UI leiser als Spielklänge, Musik unter den
   Effekten), Überlagerungen begrenzen, Loops beim Pausieren und Verlassen sauber stoppen.
7. **Einstellungen prüfen:** Regler für Gesamt, Effekte, UI und Musik je Spiel (siehe Abschnitt 5).
8. **Browser:** Chrome, Edge, Firefox, Safari (macOS, iPadOS); Autoplay-Sperre (Ton erst nach der
   ersten Eingabe), Hintergrund-Tab (Ton aus), Neustart des Audio-Kontexts nach dem Sperrbildschirm.
9. **Testen:** jedes Spiel anspielen, jeden Klang auslösen (Liste in AUDIO_INVENTORY.md), Konsole ohne
   Fehler, Ladezeit messen.
10. **Aufräumen:** erst wenn ein Klang als Datei läuft und geprüft ist, kann die synthetische Fassung
    entfallen – nach Referenzprüfung (wird der Name noch irgendwo aufgerufen?). Nicht verwendete Klänge
    (z. B. `unlock` in Wabbelball, `thump` in Overdrive) werden dabei entfernt oder angeschlossen.
11. **Dokumentation:** AUDIO_INVENTORY.md (Spalte «Datei»), Spieldokumentation, Abschlussbericht.

## 4. Neue Auslöser, die mit den Dateien kommen

Durch dieses Update neu (Code ist vorbereitet, heute ohne eigenen Klang oder mit einem vorhandenen):

| Klang | Wo | Heute |
|---|---|---|
| `ui_net-lost` | Wabbelball und Overdrive: Verbindung zum Gegner unterbrochen | Meldung ohne Ton |
| `ui_net-back` | Verbindung wieder da | Meldung ohne Ton |
| `ui_forfeit-win` | «Du hast gewonnen! Dein Gegner hat das Match verlassen.» | Wabbelball: `matchWin` |
| `ui_match-found` | Gegnersuche hat jemanden gefunden | kein Ton |
| `ui_player-join` / `ui_player-leave` | jemand kommt in den Raum / geht | Meme Area: `join`/`leave` |
| `ui_hover` | Fokuswechsel mit Tastatur oder Controller (sparsam) | Wabbelball: `ui-move` |

## 5. Audioeinstellungen der Spiele (Bestand und Ziel)

| Spiel | Heute | Ziel |
|---|---|---|
| Wabbelball | Gesamt, Effekte, Menü (UI), Atmosphäre, Stumm | unverändert |
| Overdrive X | Gesamt, Effekte, Motor, Musik | unverändert |
| Pinball Arcade | Effekte, Musik, Stumm (M) | + Gesamt |
| Rope Physics | Effekte, Musik | + Gesamt |
| PolyRush | Musik, Effekte | + Gesamt |
| Meme Area | Effekte an/aus und Lautstärke, Musik an/aus und Lautstärke | unverändert |
| Höhenrausch | Lautstärke, Musik | unverändert |
| Firnwache | Lautstärke | + Musik/Atmo getrennt, falls Musik kommt |
| Bridge, Aircraft, Factory | Lautstärke (Aircraft: + Motor, Factory: + Atmosphäre) | unverändert |
| Flaggenquiz | Ton an/aus (M) | + Lautstärke |
| PC Store | Lautstärke, Musik (Radio) | unverändert |

Neue Regler kommen mit der Integration, nicht vorher (sie hätten heute nichts Neues zu regeln). Alle
Einstellungen werden wie heute im Spielstand des jeweiligen Spiels gespeichert.
