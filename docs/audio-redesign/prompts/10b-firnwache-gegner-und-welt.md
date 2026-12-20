# Auftrag 10b-firnwache-gegner-und-welt – Firnwache: Roboter, Explosionen, Pistenraupe und Wetter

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

Firnwache ist ein Ego-Shooter auf einer Wetterstation in 2970 m Höhe (Schnee, Fels, Metallgitter, Container,
Radarturm). Die automatischen Wachsysteme der Station haben sich gegen die Besatzung gestellt: Welle um Welle
greifen Roboter an – Späher-Drohnen, Läufer mit Salvenkanone, springende «Zecken», der gepanzerte Brecher,
der Wächter mit Laser aus der Höhe und der Mechaniker, der andere repariert. Alle fünf Wellen rollt die
Pistenraupe der Station als Boss an (sie hupt, bevor sie rammt). Nach jeder Welle landet ein
Versorgungsabwurf mit Upgrades (Splitterweste, EMP-Granaten, Schienengewehr …). Tageszeit vom Nachmittag bis
in die Nacht, Schneestürme. Look: kaltes Blau-Weiss, Orange als Signalfarbe. Keine Menschen als Gegner.

## Klangstil

Roboter klingen nach Stationstechnik, nicht nach Science-Fiction-Monstern: Servos, Rotoren, Hydraulik,
elektrische Waffen. Jeder Robotertyp ist am Klang erkennbar, bevor man ihn sieht. Explosionen kurz und
wuchtig. Die Pistenraupe ist ein schweres, echtes Fahrzeug (Diesel, Ketten, Hupe). Wind und Schneesturm
tragen die Stimmung: kalt, weit, rauh. Keine Sprache. Die Waffen des Spielers sind ein eigener Auftrag (10).

## Klänge (26 Klänge, 47 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `fw_enemy-shot-volley` | Läufer feuert Salvenkanone | kurze, gedämpfte Energie-Salve (3 Schüsse) | 0,4 s | 2 | Mono | mittel | – |
| `fw_enemy-shot-light` | Späher-Drohne feuert | heller, kurzer Energieschuss | 0,15 s | 3 | Mono | mittel | – |
| `fw_enemy-slug` | Brecher feuert schweres Geschoss | tiefer, schwerer Abschuss | 0,5 s | 2 | Mono | laut | – |
| `fw_laser-charge` | Wächter lädt den Laser (Warnung) | ansteigendes elektrisches Pfeifen, 1,0 s | 1,0 s | 1 | Mono | mittel | – |
| `fw_laser_loop` | Wächter-Laserstrahl | brummender, knisternder Strahl | 1,0 s | 1 | Mono | Loop | nahtlos |
| `fw_stun` | EMP betäubt einen Roboter | elektrisches Knistern und Abfallen der Servos | 0,6 s | 2 | Mono | mittel | – |
| `fw_tick-jump` | Zecke springt an | schneller Servo-Sprung mit Klicken | 0,3 s | 3 | Mono | mittel | – |
| `fw_impact-metal` | Kugel trifft Metall | harter Querschläger-Klang | 0,15 s | 4 | Mono | mittel | – |
| `fw_impact-snow` | Kugel trifft Schnee | dumpfes Einschlagen mit Pulver | 0,15 s | 3 | Mono | leise | – |
| `fw_impact-rock` | Kugel trifft Fels/Beton | trockener Steineinschlag | 0,15 s | 3 | Mono | mittel | – |
| `fw_impact-robot` | Kugel trifft einen Roboter | Metallpanzer mit Funken | 0,15 s | 4 | Mono | mittel | – |
| `fw_explosion` | Explosion (Granate, Roboter) | kurze, wuchtige Explosion mit Bergecho | 1,5 s | 3 | Stereo | laut | – |
| `fw_death-robot` | Roboter fällt zerstört um | Servos sterben ab, Metall fällt in den Schnee | 0,8 s | 3 | Mono | mittel | – |
| `fw_hum-drone_loop` | Späher-Drohne fliegt | Rotoren, leicht schwankend | 2,0 s | 1 | Mono | Loop | nahtlos |
| `fw_hum-walker_loop` | Läufer bewegt sich | schwere Servo-Schritte im Rhythmus | 2,0 s | 1 | Mono | Loop | nahtlos |
| `fw_hum-tick_loop` | Zecke krabbelt | schnelles Trippeln von Metallbeinen | 1,5 s | 1 | Mono | Loop | nahtlos |
| `fw_hum-heavy_loop` | Brecher oder Wächter bewegt sich | tiefes Hydraulik-Brummen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `fw_cat-engine_loop` | Pistenraupe fährt (Boss) | schwerer Diesel und klirrende Ketten | 3,0 s | 1 | Mono | Loop | nahtlos |
| `fw_cat-horn` | Pistenraupe hupt vor dem Rammen | tiefes, lautes Zweiklang-Horn eines schweren Fahrzeugs | 1,2 s | 1 | Mono | laut | – |
| `fw_cat-crash` | Pistenraupe rammt eine Mauer | gewaltiger Aufprall, Mauer bricht, Metall kreischt | 1,6 s | 1 | Stereo | laut | – |
| `fw_wave-start` | neue Welle beginnt | kurzes, ernstes Stationssignal (zwei tiefe Töne mit Hall) | 1,5 s | 1 | Stereo | mittel | – |
| `fw_wave-clear` | Welle überstanden | erleichtertes, kurzes Signal aufwärts | 1,2 s | 1 | Stereo | mittel | – |
| `fw_drop-incoming` | Versorgungsabwurf im Anflug | Flugzeug in der Ferne, Fallschirm, Pfeifen | 2,0 s | 1 | Stereo | mittel | – |
| `fw_drop-land` | Versorgungskapsel landet | dumpfer Aufschlag im Schnee, Klappen öffnen | 1,0 s | 1 | Mono | mittel | – |
| `fw_wind-calm_loop` | Wind auf der Station (ruhig) | kalter, weiter Bergwind, leicht | 20 s | 1 | Stereo | Loop | nahtlos |
| `fw_wind-storm_loop` | Schneesturm | heulender Sturm mit Schneetreiben | 20 s | 1 | Stereo | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `10b-firnwache-gegner-und-welt.zip`** mit einem Ordner `10b-firnwache-gegner-und-welt/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`10b-firnwache-gegner-und-welt-teil1.zip`, `10b-firnwache-gegner-und-welt-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
