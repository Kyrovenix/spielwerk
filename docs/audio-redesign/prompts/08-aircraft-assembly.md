# Auftrag 08-aircraft-assembly – Aircraft Assembly: Hangar, Flug und Motoren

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

Aircraft Assembly ist ein Flugzeugbau- und Flugspiel: Im Hangar steckt man ein Flugzeug aus Teilen
zusammen (Rumpf, Flügel, Leitwerk, Motoren, Fahrwerk), dann fliegt man es mit einem physikalischen
Flugmodell über eine 24 km grosse Inselwelt mit Alpen, Häfen und Graspisten: Medikamente auf die Alp,
Rettungsinseln abwerfen, Fotos, Fracht. Motorarten: Kolbenmotor mit Propeller, Turboprop, Jet, Elektro.
Look: dunkles Blau, Gelb, Hangar mit Werkbänken, sonnige Inseln.

## Klangstil

Technisch und luftig. Im Hangar: präzise Werkstattklänge (Einrasten, Schrauben, Abnehmen). Im Flug:
glaubwürdige Motoren aus Cockpit-Nähe (ohne Wind – den liefert ein eigener Loop), Cockpit-Signale wie in
einem kleinen Flugzeug (Warnhorn, Autopilot-Gong), alles ruhig genug für lange Flüge. Motor-Loops jeder Art
mit gleicher Klangfarbe über alle Drehzahlen (das Spiel blendet zwischen ihnen über).

## Klänge (34 Klänge, 42 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `aa_place` | Teil im Hangar angesetzt | Teil rastet an: Metall-Klack mit kurzem Schrauben | 0,15 s | 3 | Mono | leise | – |
| `aa_remove` | Teil entfernt | Lösen und Abheben, kurzes Rutschen | 0,2 s | 2 | Mono | leise | – |
| `aa_research` | Forschung abgeschlossen | vier helle, technische Glockentöne aufwärts | 0,6 s | 1 | Stereo | mittel | – |
| `aa_gear` | Fahrwerk ein-/ausfahren | Elektromotor surrt, Fahrwerk rastet am Ende hörbar ein | 1,4 s | 1 | Mono | mittel | – |
| `aa_flaps` | Landeklappen fahren | kurzes Elektromotor-Surren | 0,6 s | 1 | Mono | leise | – |
| `aa_touch` | Räder setzen auf (Stärke regelt das Spiel) | Reifen quietschen kurz, Fahrwerk federt | 0,4 s | 3 | Mono | mittel | – |
| `aa_thump` | harter Stoss am Boden | dumpfer Fahrwerks-Schlag | 0,3 s | 2 | Mono | mittel | – |
| `aa_crash` | Absturz | Aufprall mit Blech, Splittern und Nachrollen | 1,4 s | 2 | Stereo | laut | – |
| `aa_break` | ein Teil bricht ab | Metall reisst, kurzes Wegfliegen | 0,4 s | 2 | Mono | laut | – |
| `aa_stall` | Strömungsabriss-Warnung | kurzes, schrilles Warnhorn eines Kleinflugzeugs (ohne Sprache) | 0,3 s | 1 | Mono | mittel | – |
| `aa_warn` | allgemeine Warnung (Treibstoff, Geschwindigkeit) | zwei Gong-Töne abwärts, ernst | 0,4 s | 1 | Mono | mittel | – |
| `aa_ring` | durch einen Ring geflogen (Herausforderung) | zwei helle Töne aufwärts | 0,3 s | 1 | Mono | mittel | – |
| `aa_photo` | Foto mit der Bordkamera | mechanischer Kameraverschluss mit Spiegelschlag | 0,15 s | 1 | Mono | mittel | – |
| `aa_drop` | Kiste oder Rettungsinsel abgeworfen (neu) | Klappe öffnet, Last fällt, Fallschirm schnappt auf | 0,8 s | 1 | Mono | mittel | – |
| `aa_ap-on` | Autopilot ein | Cockpit-Gong zwei Töne aufwärts | 0,3 s | 1 | Mono | leise | – |
| `aa_ap-off` | Autopilot aus | Gegenstück abwärts, etwas eindringlicher | 0,35 s | 1 | Mono | mittel | – |
| `aa_piston-{stufe}_loop` | Kolbenmotor mit Propeller, Stufen: idle, low, mid, high | brummender Kolbenmotor mit hörbarem Propellerschlag | 2,0 s | 1 | Mono | Loop | nahtlos |
| `aa_turboprop-{stufe}_loop` | Turboprop, Stufen: idle, low, mid, high | Turbinen-Pfeifen plus Propeller-Brummen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `aa_jet-{stufe}_loop` | Jet, Stufen: idle, low, mid, high | Triebwerk: Fauchen und Turbinen-Heulen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `aa_electric-{stufe}_loop` | Elektromotor mit Propeller, Stufen: idle, low, mid, high | feines Surren plus Propellerrauschen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `aa_wind_loop` | Fahrtwind (Lautstärke folgt dem Tempo) | gleichmässiges Luftrauschen am Rumpf | 4,0 s | 1 | Stereo | Loop | nahtlos |
| `aa_rain_loop` | Regen auf Rumpf und Scheibe | Regentropfen auf Metall und Glas, gleichmässig | 4,0 s | 1 | Stereo | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `08-aircraft-assembly.zip`** mit einem Ordner `08-aircraft-assembly/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`08-aircraft-assembly-teil1.zip`, `08-aircraft-assembly-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
