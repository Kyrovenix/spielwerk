# Sounddesign-Update mit ChatGPT 6.3 Astra – Übersicht

> **Neu (2026-12-17):** Musik macht Suno, siehe [SUNO-MUSIK.md](SUNO-MUSIK.md). Die Aufträge M1–M4 werden **nicht** an Astra gegeben; Astra bekommt nur 00 bis 13.

Stand: 2026-12-16. Alle Klänge der 13 Spiele werden neu gestaltet. Claude hat den Bestand erhoben
([AUDIO_INVENTORY.md](AUDIO_INVENTORY.md)), die Richtlinien festgelegt
([SOUND_DESIGN_GUIDELINES.md](SOUND_DESIGN_GUIDELINES.md)), die Integration vorbereitet
([INTEGRATION_PLAN.md](INTEGRATION_PLAN.md)) und die Aufträge für Astra geschrieben ([prompts/](prompts/)).
**Astra erzeugt die Dateien, Claude baut sie danach ein** (erst nach ausdrücklicher Freigabe).

## Auf einen Blick

| | Anzahl |
|---|---|
| Astra-Aufträge (Prompts) | **21**: 1 gemeinsamer, 16 für Spiel-Effekte (je Spiel, drei Spiele in zwei Teilen), 4 für Musik |
| Klänge | **507** (464 Effekte und Loops, 43 Musikstücke) |
| Dateien (inkl. Varianten) | **736** (693 Effekte und Loops, 43 Musikstücke) |
| heute vorhandene Audiodateien | 0 (alles synthetisch, bleibt bis zur Integration in Betrieb) |

## Empfohlene Reihenfolge

Zuerst das, was überall zu hören ist und den Stil festlegt, dann die meistgespielten Spiele, zuletzt die
optionale Musik. Ein Auftrag pro neuem Chat in Astra.

| # | Auftrag | Klänge | Dateien | Präfix | Besonders |
|---|---|---|---|---|---|
| 1 | [00-spielwerk-shared-ui](prompts/00-spielwerk-shared-ui.md) | 26 | 31 | `ui_` | **zuerst**: legt Pegel und Klangfamilie fest, gilt für alle Spiele |
| 2 | [02-wabbelball](prompts/02-wabbelball.md) | 27 | 46 | `wb_` | 6 Strand-Atmosphären à 30 s |
| 3 | [03-overdrive-x](prompts/03-overdrive-x.md) | 24 | 41 | `ox_` | |
| 4 | [03b-overdrive-x-motoren](prompts/03b-overdrive-x-motoren.md) | 80 | 80 | `ox_eng-` | **komplexeste Aufgabe**: 8 Motortypen × Drehzahl-Loops, darf in zwei Teilen kommen |
| 5 | [07-meme-area](prompts/07-meme-area.md) | 16 | 22 | `ma_` | |
| 6 | [01-polyrush](prompts/01-polyrush.md) | 26 | 33 | `pr_` | Motor-Loops, neue Countdown- und Untergrundklänge |
| 7 | [05-rope-physics](prompts/05-rope-physics.md) | 26 | 41 | `rp_` | |
| 8 | [04-bridge-engineer](prompts/04-bridge-engineer.md) | 32 | 54 | `be_` | Material-Familien (Holz, Stahl, Seil, Beton) |
| 9 | [06-pinball-arcade](prompts/06-pinball-arcade.md) | 27 | 59 | `pb_` | viele Varianten (häufige Klänge) |
| 10 | [06b-pinball-arcade-ereignisse](prompts/06b-pinball-arcade-ereignisse.md) | 18 | 19 | `pb_` | Jingles, Steigerung beachten |
| 11 | [10-firnwache](prompts/10-firnwache.md) | 27 | 58 | `fw_` | Waffen |
| 12 | [10b-firnwache-gegner-und-welt](prompts/10b-firnwache-gegner-und-welt.md) | 26 | 47 | `fw_` | Roboter, Wind 20 s |
| 13 | [08-aircraft-assembly](prompts/08-aircraft-assembly.md) | 34 | 42 | `aa_` | 4 Motorarten × 4 Drehzahlen |
| 14 | [12-hoehenrausch](prompts/12-hoehenrausch.md) | 23 | 43 | `hr_` | |
| 15 | [13-your-own-pc-store](prompts/13-your-own-pc-store.md) | 26 | 43 | `pc_` | |
| 16 | [09-factory-tycoon](prompts/09-factory-tycoon.md) | 18 | 23 | `ft_` | neue Maschinen-Loops |
| 17 | [11-flaggenquiz](prompts/11-flaggenquiz.md) | 8 | 11 | `fq_` | kleinster Auftrag |
| 18 | [M1-musik-pinball-arcade](prompts/M1-musik-pinball-arcade.md) | 16 | 16 | `pb_mus-` | optional, Musik |
| 19 | [M2-musik-overdrive-x](prompts/M2-musik-overdrive-x.md) | 9 | 9 | `ox_mus-` | optional, Musik |
| 20 | [M3-musik-rope-physics](prompts/M3-musik-rope-physics.md) | 5 | 5 | `rp_mus-` | optional, Musik |
| 21 | [M4-musik-weitere-spiele](prompts/M4-musik-weitere-spiele.md) | 13 | 13 | `pr_mus-`, `hr_mus-`, `ma_mus-`, `pc_radio-` | optional, Musik |

## Gemeinsam genutzte Klänge

Aus Auftrag 00 kommen die Bedienklänge aller Spiele: Klick, Fokus, Bestätigen, Zurück, Umschalter,
Regler, Registerkarte, Fehler, Hinweis, Dialog auf/zu, Bildschirmwechsel, Erfolg, Freischaltung,
Stufenaufstieg, Belohnung, Kauf, allgemeiner Countdown, und die Online-Klänge (jemand kommt/geht, Gegner
gefunden, Verbindung weg/wieder da, Sieg durch Aufgabe des Gegners). Deshalb enthalten die Spiel-Aufträge
keine eigenen Menü-Klicks; sie ersetzen später heute fast gleiche Klänge in bis zu zehn Spielen.

## Abhängigkeiten

- **00 zuerst.** Die Spiel-Aufträge verweisen auf «gemeinsame Bedienklänge»; die Pegelklassen in allen
  Aufträgen sind auf 00 abgestimmt. Hilfreich (nicht nötig): Astra in späteren Aufträgen sagen, dass der
  Stil von 00 als Referenz dient.
- **03b nach 03:** gleiche Welt; die Motoren sind unabhängig von den Effekten, aber zusammen zu prüfen.
- **06 und 06b, 10 und 10b** gehören zusammen (gleiches Spiel, getrennt nur wegen der Menge).
- **Musik (M1–M4)** ist optional und unabhängig; heute erzeugt jedes dieser Spiele seine Musik selbst.

## Was Astra liefern soll

Je Auftrag eine ZIP-Datei `<auftrag>.zip` mit Ordner `<auftrag>/`, darin alle WAV-Dateien (48 kHz,
24 Bit, Namen genau wie im Auftrag, Varianten mit `_01`, `_02` …) und `manifest.csv`, dazu ein kurzer,
ehrlicher Bericht im Chat (was fertig ist, was nicht, wie erzeugt). Bei grossen Aufträgen sind zwei Teile
erlaubt (`-teil1.zip`, `-teil2.zip`).

## Wie die Ergebnisse zurückkommen

1. Die ZIP-Dateien unverändert ablegen in `C:\Users\riefe\Downloads\Spielwerk\astra-audio\`
   (ausserhalb des Repositorys; der Ordner kann neu angelegt werden).
2. In einer neuen Nachricht an Claude schreiben, welche Aufträge vorliegen, und die Integration
   ausdrücklich freigeben. Es müssen nicht alle auf einmal sein; die Integration geht Spiel für Spiel.
3. Claude prüft, optimiert (MP3, Pegel, Loop-Punkte) und baut ein; Ablauf in
   [INTEGRATION_PLAN.md](INTEGRATION_PLAN.md). Zielorte im Repository: `shared/audio/ui/` und
   `games/<spiel>/sfx/` bzw. `games/<spiel>/music/`.

## Hinweise

- Kosten: Die Aufträge sind auf möglichst wenige, gut gebündelte Durchgänge ausgelegt. Am meisten Aufwand
  steckt in 03b (Motoren); wenn Credits knapp sind, zuerst die Typen `v8`, `v12`, `ev`, `v6t` (decken
  42 der 60 Autos ab).
- Bis zur Integration ändert sich am Klang der Spiele nichts.
