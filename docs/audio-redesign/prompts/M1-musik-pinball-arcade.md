# Auftrag M1-musik-pinball-arcade – Musik: Pinball Arcade (4 Tische)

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

Pinball Arcade hat vier Flipperautomaten mit eigener Musik. Jeder Tisch hat vier Zustände: «attract»
(Automat wartet, im Menü), «normal» (Kugel im Spiel), «multiball» (mehrere Kugeln, Höhepunkt) und «paused»
(Pause, sehr reduziert). Die Zustände eines Tisches haben dieselbe Tonart und dasselbe Tempo, damit das Spiel
zwischen ihnen überblenden kann.

## Stil und Vorgaben der Musik

Für alle Stücke: instrumental, ohne Gesang und Sprache, ohne Samples oder Zitate bekannter Songs,
nahtlos loopbar (Ende geht ohne Lücke und ohne Knacken in den Anfang über), Stereo, WAV 48 kHz 24 Bit,
Lautheit etwa −18 LUFS integriert, Spitze höchstens −1 dBTP. Die Musik liegt im Spiel unter den
Effekten: nicht zu dicht in den Mitten, keine plötzlichen lauten Spitzen.

## Stücke (16 Stücke, 16 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Musik | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `pb_mus-neon-{zustand}_loop` | Neon City: attract, normal, multiball, paused | Synthwave/Cyberpunk, 120 BPM, treibender Bass, Arpeggios, Neon-Glanz | 32 Takte (≈ 64 s) | 1 | Stereo | Musik | nahtlos |
| `pb_mus-space-{zustand}_loop` | Space Explorer: attract, normal, multiball, paused | schwebender Ambient-Elektro, 110 BPM, weite Pads, funkelnde Glocken | 32 Takte | 1 | Stereo | Musik | nahtlos |
| `pb_mus-jungle-{zustand}_loop` | Jungle Temple: attract, normal, multiball, paused | Tribal-Percussion mit Marimba und Flöten-Synth, 115 BPM, abenteuerlich | 32 Takte | 1 | Stereo | Musik | nahtlos |
| `pb_mus-turbo-{zustand}_loop` | Turbo Racing: attract, normal, multiball, paused | Arcade-Rock mit verzerrter Gitarre und Synth, 140 BPM, schnell | 32 Takte | 1 | Stereo | Musik | nahtlos |

`{zustand}` = `attract`, `normal`, `multiball`, `paused` → 4 Dateien je Tisch, **16 insgesamt**.
«attract» ist einladend und etwas leichter, «normal» die Hauptfassung, «multiball» dieselbe Musik mit mehr
Energie (volleres Schlagzeug, zusätzliche Lead-Stimme), «paused» nur Pads und Bass, sehr leise wirkend.
Wenn die Menge zu gross ist: zuerst je Tisch «normal» und «multiball».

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

1. Alle Dateien in **einem ZIP namens `M1-musik-pinball-arcade.zip`** mit einem Ordner `M1-musik-pinball-arcade/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`M1-musik-pinball-arcade-teil1.zip`, `M1-musik-pinball-arcade-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
