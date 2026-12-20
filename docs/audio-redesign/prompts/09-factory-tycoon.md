# Auftrag 09-factory-tycoon – Factory Tycoon: Bauen, Maschinen und Fabrik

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

Factory Tycoon ist eine Aufbau- und Wirtschaftssimulation in 3D: Erzbohrer, Steinbruch und Holzfäller fördern
Rohstoffe, Förderbänder bringen sie zu Schmelzofen, Presse und Montageanlage; man verkauft Waren, forscht
(von Eisenplatten bis zu Computern und FPV-Drohnen) und erweitert die Fabrik Grundstück um Grundstück. Jede
Maschine bewegt sich sichtbar, solange sie arbeitet. Look: freundliche 3D-Welt, Gelb als Hauptfarbe.

## Klangstil

Industriell, aber angenehm: Maschinen klingen nach echter Mechanik, gedämpft und rhythmisch, nie
anstrengend über lange Zeit. Bauen ist befriedigend (Absetzen, Einrasten). Belohnungen (Forschung,
Meilenstein) klingen klar und hell. Die Bedienklänge (Klick, Fehler, Münzen) kommen aus einem gemeinsamen
Auftrag und sind hier nicht enthalten.

## Klänge (18 Klänge, 23 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `ft_place` | Gebäude gebaut | schweres Teil wird abgesetzt und verschraubt | 0,3 s | 3 | Mono | mittel | – |
| `ft_place-belt` | Förderband-Stück gelegt (kann schnell hintereinander kommen) | kurzes, leichtes Einrasten | 0,1 s | 3 | Mono | leise | – |
| `ft_remove` | Gebäude abgerissen | Abbauen mit Metall und Poltern, kurz | 0,4 s | 2 | Mono | mittel | – |
| `ft_research` | Forschung abgeschlossen | vier helle Glocken-Töne aufwärts, technisch | 0,6 s | 1 | Stereo | mittel | – |
| `ft_goal` | Meilenstein erreicht | feierlicher, kurzer Jingle | 0,9 s | 1 | Stereo | mittel | – |
| `ft_warn` | zu wenig Strom | zwei tiefe Warntöne, ruhig | 0,4 s | 1 | Mono | mittel | – |
| `ft_order` | neuer Kundenauftrag (neu) | kurzer Fax-/Drucker-Ton mit Glöckchen | 0,5 s | 1 | Mono | leise | – |
| `ft_drill_loop` | Erzbohrer arbeitet (neu) | rhythmisches Bohren, gedämpft | 2,0 s | 1 | Mono | Loop | nahtlos |
| `ft_saw_loop` | Holzfäller / Säge arbeitet (neu) | gedämpftes Sägen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `ft_furnace_loop` | Schmelzofen arbeitet (neu) | Brennen, Fauchen, leises Glühen | 3,0 s | 1 | Mono | Loop | nahtlos |
| `ft_press_loop` | Presse arbeitet (neu) | rhythmisches Pressen (ca. 1 Stoss pro Sekunde) | 2,0 s | 1 | Mono | Loop | nahtlos |
| `ft_assembler_loop` | Montageanlage / Roboterarm arbeitet (neu) | Servos und Greifer, leise | 2,0 s | 1 | Mono | Loop | nahtlos |
| `ft_belt_loop` | Förderband läuft (neu) | gleichmässiges Rattern von Rollen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `ft_hum-low_loop` | Fabrikgeräusch wenige Maschinen | leises, entferntes Fabrik-Brummen | 6,0 s | 1 | Stereo | Loop | nahtlos |
| `ft_hum-mid_loop` | Fabrikgeräusch mittel | dichter, mehr Mechanik | 6,0 s | 1 | Stereo | Loop | nahtlos |
| `ft_hum-high_loop` | Fabrikgeräusch viele Maschinen | volle, lebendige Fabrik (aber nicht laut) | 6,0 s | 1 | Stereo | Loop | nahtlos |
| `ft_amb-day_loop` | Umgebung am Tag | leichter Wind, Vögel in der Ferne | 20 s | 1 | Stereo | Loop | nahtlos |
| `ft_amb-night_loop` | Umgebung in der Nacht | Grillen, leiser Wind | 20 s | 1 | Stereo | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `09-factory-tycoon.zip`** mit einem Ordner `09-factory-tycoon/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`09-factory-tycoon-teil1.zip`, `09-factory-tycoon-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
