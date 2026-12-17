# Auftrag M4-musik-weitere-spiele – Musik: PolyRush, Höhenrausch, Meme Area, PC-Store-Radio

> **Für ChatGPT 6.3 Astra.** Diesen ganzen Text kopieren und in einen neuen Chat einfügen. Der Auftrag ist
> vollständig; es braucht keine weiteren Unterlagen, keinen Zugriff auf Code und keine früheren Gespräche.

## Deine Aufgabe

Erzeuge die unten aufgeführten Musikstücke als **fertige Audiodateien (WAV)** für ein Browserspiel und
liefere sie gesammelt als ZIP. Beschreibe sie nicht nur, und schreibe keine Prompts für andere Werkzeuge:
Am Ende müssen echte, abspielbare Dateien vorliegen.

Falls du in dieser Umgebung keine Audiodateien erzeugen kannst, sag das gleich am Anfang offen und nutze die
beste verfügbare Möglichkeit, trotzdem echte Dateien herzustellen (zum Beispiel Klangsynthese per Code, den
du ausführst und dessen WAV-Ausgabe du lieferst). Sag im Bericht, welche Dateien du auf welchem Weg erzeugt
hast.

## Das Spiel

Vier Spiele mit kleinerem Musikbedarf: PolyRush (futuristisches Zeitfahren), Höhenrausch (Kletterspiel in den
Schweizer Alpen, fünf Abschnitte von der Alpweide bis zum Gipfel), Meme Area (Online-Partyspiel mit Memes)
und Your Own PC Store (gemütliche PC-Werkstatt mit einem Radio im Spiel, Sender «Schraubfunk 88,4»).

## Stil und Vorgaben der Musik

Für alle Stücke: instrumental, ohne Gesang und Sprache, ohne Samples oder Zitate bekannter Songs,
nahtlos loopbar (Ende geht ohne Lücke und ohne Knacken in den Anfang über), Stereo, WAV 48 kHz 24 Bit,
Lautheit etwa −18 LUFS integriert, Spitze höchstens −1 dBTP. Die Musik liegt im Spiel unter den
Effekten: nicht zu dicht in den Mitten, keine plötzlichen lauten Spitzen.

## Stücke (13 Stücke, 13 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Musik | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `pr_mus-menu_loop` | PolyRush: Menü | futuristischer, kühler Synth-Pop, 110 BPM, luftig | ≈ 60 s | 1 | Stereo | Musik | nahtlos |
| `pr_mus-race_loop` | PolyRush: Rennen | treibender Electro, 128 BPM, präzise, nicht zu dicht (Motor muss hörbar bleiben) | ≈ 60–90 s | 1 | Stereo | Musik | nahtlos |
| `hr_mus-zone-{n}_loop` | Höhenrausch: Abschnitt n = 1 bis 5 (Alpweide, Felsband, Gletscher, Wolkenmeer, Himmelsgrat) | leichte, alpine Instrumentalmusik (Akkordeon, Hackbrett, Gitarre, Holzbläser), jede Zone etwas höher und luftiger, die letzte im Abendrot feierlich; keine bekannten Volkslieder | ≈ 60–90 s | 1 | Stereo | Musik | nahtlos |
| `ma_mus-menu_loop` | Meme Area: Menü und Lobby | verspielter Lo-fi-Hip-Hop trifft Chiptune, 108 BPM, entspannt | ≈ 60 s | 1 | Stereo | Musik | nahtlos |
| `ma_mus-create_loop` | Meme Area: Memes bauen | konzentriert, leichtes Ticken, 96 BPM | ≈ 60 s | 1 | Stereo | Musik | nahtlos |
| `ma_mus-vote_loop` | Meme Area: Abstimmen | etwas schneller und spannender, 116 BPM | ≈ 60 s | 1 | Stereo | Musik | nahtlos |
| `pc_radio-{n}_loop` | PC Store: Radio «Schraubfunk 88,4», n = 1 bis 3 (wechselt) | gemütliche Werkstatt-Radiomusik: Funk, Soft-Rock, Lounge; klingt wie aus einem kleinen Radio (leicht bandbegrenzt) | ≈ 90 s | 1 | Stereo | Musik | nahtlos |

Platzhalter in geschweiften Klammern werden durch die genannten Werte ersetzt, z. B. `{stufe}` → `idle`, `low`, `mid`, `high`.

## Technische Vorgaben

- **Format:** WAV (PCM), 48 kHz, 24 Bit (16 Bit zulässig).
- **Kanäle:** wie in der Tabelle (Mono oder Stereo).
- **Anfang:** Der Klang beginnt sofort (höchstens 5 ms Stille), ohne Klicken.
- **Ende:** Ausklang bis zur Stille, die letzten 5–10 ms ausgeblendet, keine abgeschnittene Hall-Fahne.
- **Loops («nahtlos»):** Das Ende passt sample-genau an den Anfang, ohne Ein- und Ausblenden; der Klang
  bleibt über die ganze Länge gleichmässig; Länge wie angegeben.
- **Pegel:** Spitze höchstens −1 dBTP, kein Clipping, kein Rauschen, Brummen oder Knacken. Pegelklassen
  (bei kurzen Klängen Spitze und Momentan-Lautheit LUFS-M): **UI** etwa −12 dBFS Spitze / −26 LUFS-M ·
  **leise** −9 dBFS / −22 · **mittel** −6 dBFS / −18 · **laut** −1 dBTP / −13 · **Loop** um −22 LUFS-I ·
  **Musik** um −18 LUFS-I.
- **Varianten:** Steht bei «Var.» eine Zahl grösser als 1, liefere so viele Dateien mit Endung `_01`,
  `_02` … (z. B. `name_01.wav`, `name_02.wav`); bei 1 ohne Nummer. Varianten haben dieselbe Funktion, sind
  leicht verschieden (Tonhöhe ±5–10 %, Klangfarbe, Timing) und gleich laut.
- **Inhalt:** keine Sprache, kein Gesang, keine erkennbaren Melodien oder Klänge aus bestehenden Spielen,
  Filmen oder Marken; keine fremden Samples.
- **Rechte:** Die Dateien werden in einem öffentlich zugänglichen, kostenlosen Browserspiel veröffentlicht.
  Erzeuge sie so, dass das erlaubt ist, und sag es, falls es Einschränkungen gibt.

## Lieferung

1. Alle Dateien in **einem ZIP namens `M4-musik-weitere-spiele.zip`** mit einem Ordner `M4-musik-weitere-spiele/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`M4-musik-weitere-spiele-teil1.zip`, `M4-musik-weitere-spiele-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
