# Spielwerk-Designsystem für Spiele

Stand: 2026-12-16. Gemeinsame Gestaltung, automatische Grafikqualität und Geräte-Hinweis für alle Spiele.
Die Startseite selbst bleibt unverändert (sie ist die Vorlage); neu ist dort nur der Ankündigungsbereich.

## 1. Gemeinsame Gestaltung (`shared/ui/theme.js`)

**Ziel:** etwa 60 % gemeinsame Spielwerk-Sprache, 40 % eigene Identität je Spiel. Vorbild ist das Menü von
Rope Physics:

- **Eine klare Hauptaktion:** ein grosser Knopf in der Spielfarbe mit Grossbuchstaben in Big Shoulders
  Display; alles andere zurückhaltend.
- **Ruhige Glas-Knöpfe:** halbtransparenter dunkler Grund, feine helle Kante, 14 px Rundung, beim
  Darüberfahren etwas heller, beim Drücken minimal kleiner.
- **Spielwerk-Schriften:** Archivo für Text, Big Shoulders Display für Titel, Barlow Condensed für
  Zwischentitel. Eigene Schriften nur für besondere Grafik (Logo, HUD-Zahlen).
- **Farbe sparsam:** Die Spielfarbe nur für Hauptaktion, Fokus und ein Wort im Titel.
- **Dialoge als Karten:** 22 px Rundung, dunkler Verlauf, grosser weicher Schatten, kurzer «Pop».

### Werte

| Variable | Wert | Wofür |
|---|---|---|
| `--swg-font`, `--swg-font-display`, `--swg-font-cond` | Archivo · Big Shoulders Display · Barlow Condensed | Schriften |
| `--swg-r-xs` … `--swg-r-xl`, `--swg-r-pill` | 6 · 10 · 14 · 18 · 22 px, 999 px | Rundungen (Badge, kleiner Knopf, Knopf, Panel, Dialog, Pille) |
| `--swg-glass`, `--swg-fill`, `--swg-line` | dunkles Glas, helle Füllung 7 %, Kante 14 % | Flächen |
| `--swg-accent`, `--swg-accent-ink` | je Spiel | Spielfarbe und Schrift darauf |
| `--swg-shadow-1/2/3`, `--swg-ease`, `--swg-pop`, `--swg-t` | Schatten, Bewegung, 140 ms | Tiefe und Übergänge |
| `--swg-btn-h`, `--swg-btn-h-s` | 50 px, 40 px | Knopfhöhen (Touch-tauglich) |

### Bausteine (Klassen unter `.swg`)

`swg-btn` (+ `is-primary`, `is-ghost`, `is-danger`, `is-small`, `is-pill`), `swg-iconbtn`, `swg-actions`,
`swg-panel`, `swg-card`, `swg-backdrop` + `swg-dialog`, `swg-toasts` + `swg-toast` (`is-good`, `is-bad`,
`is-accent`), `swg-switch`, `swg-range`, `swg-select`, `swg-check`, `swg-field`, Tooltips über
`data-swg-tip="…"`, `swg-spinner`, `swg-loading`, `swg-badge`, `swg-kbd`, `swg-title`, `swg-eyebrow`,
`swg-result` (Ergebniskopf mit `swg-why`), `swg-netline` (Verbindungszeile). Bewegungen respektieren
`prefers-reduced-motion`.

### So nutzt ein (neues) Spiel das System

```js
import { useTheme, dialog, toast } from '../../shared/ui/theme.js';

export function mount(root, ctx) {
  const theme = useTheme(root, { accent: '#6cc04a', accentInk: '#0b1a08' });
  root.innerHTML = '<button class="swg-btn is-primary">Spielen</button>';
  // dialog(root, { title: 'Level neu starten?', actions: [{ label: 'Abbrechen' }, { label: 'Neu starten', primary: true, onClick }] });
  // toast(root, 'Gespeichert', { tone: 'good' });
  return { unmount() { theme.release(); root.innerHTML = ''; } };
}
```

Bestehende Spiele behalten ihre eigenen Klassen und lesen die Werte über `var(--swg-…)` mit Rückfallwert
(z. B. `border-radius: var(--swg-r-m, 14px)`), damit nichts bricht, falls das Thema fehlt.

### Spielfarben

| Spiel | Farbe | Entscheidung |
|---|---|---|
| Rope Physics | Grün `#6cc04a` | Vorbild, bleibt |
| Overdrive X | Rot `#ff3b1f` | bleibt (passt zum Spiel) |
| Bridge Engineer | Gelb `#ffd23a` | bleibt (technisch) |
| Pinball Arcade | Pink `#ff3df2` | bleibt (Arcade) |
| PolyRush | Blau `#3d6bff` (vorher `#2456ff`) | auf dunklem Grund heller, damit lesbar; Signalfarbe jetzt Spielwerk-Gelb |
| Wabbelball | Gelb `#ffd23a` + Koralle `#ff7a59` (vorher Türkis `#22c3b5`) | Sonne, Sand und gelb-blauer Ball; hebt sich vom Meer ab, Türkis ging darin unter |
| Factory Tycoon, Aircraft Assembly, Flaggenquiz | Spielwerk-Gelb | bleibt |
| Firnwache | Orange `#ff6b2c` | bleibt (Signalfarbe im Schnee) |
| Höhenrausch | Gelb-Orange `#ffb627` | bleibt |
| Meme Area | Lime `#c6ff3a` + Pink | bleibt (Party) |
| Your Own PC Store | Orange `#f2a33a` | bleibt (Werkstatt) |

## 2. Automatische Grafikqualität (`shared/perf.js`)

`AutoQuality` hält die Bildrate nahe 60 pro Sekunde, nur wenn im Spiel «Automatisch» gewählt ist:

| Regel | Wert |
|---|---|
| Wartezeit nach Start, Pause, verborgenem Tab oder Änderung | 10 s |
| Messfenster | 6 s, Median der Bildzeiten (kurze Hänger zählen nicht) |
| eine Stufe tiefer | Median unter 55 Bilder/s (bzw. unter dem eingestellten Limit − 4) |
| Wartezeit nach einer Änderung | 15 s |
| feste Bildraten-Grenze (30/50 Hz, Energiesparen) | eine Stufe tiefer bringt keine 6 % mehr → zurück, nicht weiter senken |
| eine Stufe höher | nach 3 ruhigen Messungen ≥ 59 Bilder/s mit Reserve; eine Stufe, die zu langsam war, nie wieder |
| Pausen, Menüs, Laden, verborgener Tab | keine Messung |
| von Hand gewählte Qualität | wird nie verändert |

Eingebaut in Wabbelball, Pinball Arcade und Rope Physics (die drei Spiele mit bisheriger Automatik).
Andere Spiele wählen ihre Stufe beim Start nach Gerät; sie können `AutoQuality` mit wenigen Zeilen
übernehmen (Beispiel in `games/pinball/main.js`, `autoQuality`). Tests: `tests/perf.test.mjs`.

## 3. Hinweis bei fehlender Maus und Tastatur (`portal/compat.js`)

Ein Spiel ohne Touch-Steuerung (heute: Your Own PC Store, im Katalog `needs: 'kbm'`) zeigt auf einem Gerät
ohne Maus/Trackpad vor dem Start: **«Maus und Tastatur erforderlich – Dieses Spiel benötigt eine Maus und
Tastatur. Verbinde eine geeignete Steuerung oder spiele es auf einem Computer.»** mit «Trotzdem starten»
und «Andere Spiele». Erkennung über `any-pointer: fine` (nicht über die Bildschirmgrösse), Tastendruck,
Mausbewegung und Controller; taucht eine passende Eingabe auf, startet das Spiel von selbst. Alle Spiele
bleiben in der Übersicht sichtbar; ein Spiel mit Controller-Unterstützung verlangt «Maus und Tastatur
oder Controller» (`needs: 'kbm-or-pad'`, abgeleitet aus dem Katalog).

## 4. Ankündigung auf der Startseite (`portal/portal.js`, `bannerHtml`)

Eigene Karte in Spielwerk-Gelb mit dezentem Leuchten, Megafon-Symbol, «Neu» bis zum ersten Ansehen
(je Text), einmalige Einblendung (keine Wiederholung, kein Blinken, `prefers-reduced-motion` beachtet),
Knopf zum Spiel, wenn der Text einen Spieltitel nennt, «Ausblenden» macht daraus eine schmale Zeile.
Zwei Zeilen im Admin-Feld: erste Zeile Überschrift, zweite Zeile Text. Datenmodell, Regeln und Admin-Seite
sind unverändert.
