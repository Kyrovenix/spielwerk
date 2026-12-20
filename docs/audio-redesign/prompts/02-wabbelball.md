# Auftrag 02-wabbelball – Wabbelball: Figuren, Ball, Strand und Match

**SOFORT AUSFÜHREN – KEINE RÜCKFRAGEN.** Dies ist ein freigegebener Arbeitsauftrag, keine Datei zum Ansehen. Fasse ihn nicht zusammen und frag nicht, ob du ihn ausführen sollst: Beginne direkt mit der Erzeugung aller Klänge und liefere am Ende das fertige ZIP inklusive `manifest.csv` zum Herunterladen. Bei Unklarheiten triff selbst eine sinnvolle Entscheidung und vermerke sie im Bericht, statt nachzufragen. Wird es zu viel für eine Antwort, liefere Teil 1 als ZIP und mach ohne Nachfrage mit Teil 2 weiter.

> **Für ChatGPT 6.3 Astra.** Diesen ganzen Text kopieren und in einen neuen Chat einfügen. Der Auftrag ist
> vollständig; es braucht keine weiteren Unterlagen, keinen Zugriff auf Code und keine früheren Gespräche.

## Deine Aufgabe

Erzeuge die unten aufgeführten Klänge als **fertige Audiodateien (WAV)** für ein Browserspiel und
liefere sie gesammelt als ZIP. Beschreibe sie nicht nur, und schreibe keine Prompts für andere Werkzeuge:
Am Ende müssen echte, abspielbare Dateien vorliegen.

Falls du in dieser Umgebung keine Audiodateien erzeugen kannst, sag das gleich am Anfang offen und nutze die
beste verfügbare Möglichkeit, trotzdem echte Dateien herzustellen (zum Beispiel Klangsynthese per Code, den
du ausführst und dessen WAV-Ausgabe du lieferst). Sag im Bericht, welche Dateien du auf welchem Weg erzeugt
hast.

## Das Spiel

Wabbelball ist Strand-Volleyball in 2.5D mit zwei weichen, wabbeligen Figuren («Wabbel»), die wie
Gummibärchen-Pudding aussehen. Sie laufen, springen und spielen einen Volleyball (gelb-blau) über ein Netz;
der Ball fliegt in hohen Bögen, prallt am Netz und an der Netzkante ab und landet im Sand. Es gibt sechs
Strände vom frühen Morgen über einen bewölkten und einen tropischen Strand bis zum Sonnenuntergang und zur
Nacht. Spielbar gegen den Computer, zu zweit und online. Farben: warmes Gelb, Koralle, Meerblau.

## Klangstil

Verspielt, physisch und sommerlich, nie albern-laut. Die Figuren klingen weich und gummiartig (Wabbel,
Plopp, Federn), der Ball wie ein echter, leicht gepumpter Beachvolleyball (satter «Pomp» beim Schlag),
Sand rieselt. Die Matchereignisse sind fröhliche, kurze Melodien (Marimba, Glockenspiel, warme Synths).
Die Atmosphären sind echte, ruhige Strände (Brandung, leichter Wind, Möwen in der Ferne) – Entspannung, kein
Lärm.

## Klänge (27 Klänge, 46 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `wb_jump` | Figur springt ab | weiches, gummiartiges «Bwup» nach oben mit etwas Sand | 0,15–0,2 s | 4 | Mono | leise | – |
| `wb_land` | Figur landet im Sand | weicher Wabbel-Aufprall mit Sandrieseln | 0,2 s | 4 | Mono | leise | – |
| `wb_hit-1` | 1. Ballberührung einer Seite (Annahme) | satter Volleyball-«Pomp», mittlere Tonhöhe | 0,15–0,2 s | 3 | Mono | mittel | – |
| `wb_hit-2` | 2. Berührung (Zuspiel) | wie wb_hit-1, etwas höher | 0,15–0,2 s | 3 | Mono | mittel | – |
| `wb_hit-3` | 3. Berührung (Angriff) | wie wb_hit-1, noch höher und knackiger | 0,15–0,2 s | 3 | Mono | mittel | – |
| `wb_smash` | Schmetterball (Schlag aus dem Sprung steil nach unten) | kräftiger Schlag mit Luftzug, deutlich wuchtiger als wb_hit | 0,25–0,3 s | 3 | Mono | laut | – |
| `wb_sand` | Ball landet im Sand (Punkt) | dumpfer Aufschlag mit Sandspritzen | 0,3–0,4 s | 3 | Mono | mittel | – |
| `wb_net` | Ball fliegt ins Netz | gedämpftes Netz-Rascheln mit Spannen der Schnüre | 0,3 s | 2 | Mono | mittel | – |
| `wb_net-top` | Ball trifft die Netzkante | kurzes, helles «Ping» der gespannten Kante mit Vibrieren | 0,3–0,4 s | 2 | Mono | mittel | – |
| `wb_wall` | Ball prallt am Seitennetz ab | weiches Netz-Abprallen, heller als wb_net | 0,25 s | 2 | Mono | leise | – |
| `wb_whistle` | Schiedsrichterpfiff vor dem ersten Aufschlag | kurzer, echter Trillerpfeifen-Pfiff (Kugelpfeife), freundlich | 0,4–0,5 s | 1 | Mono | mittel | – |
| `wb_count` | Countdown 3 · 2 · 1 vor dem Satz | kurzer Marimba-Ton | 0,15 s | 1 | Mono | mittel | – |
| `wb_count-go` | Satzbeginn nach dem Countdown | heller Marimba-Doppelton aufwärts | 0,3 s | 1 | Mono | mittel | – |
| `wb_point-good` | Punkt für den eigenen Spieler | fröhliche, kurze Dur-Melodie (3 Töne, Marimba/Glockenspiel) | 0,4–0,5 s | 1 | Mono | mittel | – |
| `wb_point-bad` | Punkt für den Gegner | zwei weiche Töne abwärts, nicht traurig | 0,35 s | 1 | Mono | mittel | – |
| `wb_point-neutral` | Punkt im lokalen Spiel zu zweit (kein «du») | zwei neutrale, helle Töne | 0,3 s | 1 | Mono | mittel | – |
| `wb_sideout` | Aufschlagwechsel ohne Punkt | zwei kurze, leichte Töne | 0,2 s | 1 | Mono | leise | – |
| `wb_set-win` | Satz gewonnen | kurze Sieges-Melodie (4 Töne aufwärts) | 0,7 s | 1 | Stereo | mittel | – |
| `wb_set-lose` | Satz verloren | drei Töne abwärts, ruhig | 0,6 s | 1 | Stereo | mittel | – |
| `wb_match-win` | Match gewonnen | sommerliche Sieger-Fanfare: Marimba + warme Bläser-Synths, kurz und strahlend | 1,6–2,0 s | 1 | Stereo | laut | – |
| `wb_match-lose` | Match verloren | kurze, freundliche Melodie abwärts («nächstes Mal»), nicht dramatisch | 1,2 s | 1 | Stereo | mittel | – |
| `wb_amb-classic_loop` | Strand «Klassisch» (Mittag) | ruhige Brandung, leichter Wind, entfernt einzelne Möwen | 30 s | 1 | Stereo | Loop | nahtlos |
| `wb_amb-tropical_loop` | Tropischer Strand | sanfte Wellen, warme Luft, tropische Vögel in der Ferne | 30 s | 1 | Stereo | Loop | nahtlos |
| `wb_amb-sunset_loop` | Strand bei Sonnenuntergang | langsame Brandung, abendliche Ruhe, sehr wenige Möwen | 30 s | 1 | Stereo | Loop | nahtlos |
| `wb_amb-morning_loop` | Strand am frühen Morgen | leise Wellen, frische Brise, mehrere Möwen etwas näher | 30 s | 1 | Stereo | Loop | nahtlos |
| `wb_amb-cloudy_loop` | bewölkter, windiger Strand | stärkere Brandung, kräftigerer Wind, kaum Vögel | 30 s | 1 | Stereo | Loop | nahtlos |
| `wb_amb-night_loop` | Strand in der Nacht | sehr leise Wellen, Grillen, ruhig | 30 s | 1 | Stereo | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `02-wabbelball.zip`** mit einem Ordner `02-wabbelball/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`02-wabbelball-teil1.zip`, `02-wabbelball-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
