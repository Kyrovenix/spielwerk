# Auftrag 06-pinball-arcade – Pinball Arcade: Tisch-Mechanik und Kugel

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

Pinball Arcade bietet vier eigene Flipperautomaten mit echter Kugelphysik: Neon City (Cyber-Rampe,
Stromnetz), Space Explorer (Planeten-Bumper, Gravitationsfeld), Jungle Temple (Tempeltor, Schatzkammer,
Geheimgang) und Turbo Racing (zwei Rennrampen, dritter Flipper, Boxenstopp). Die Kugel rollt über Holz,
läuft über Metallrampen, trifft Bumper, Slingshots, Ziele und Drehtore; es gibt Multiball, Jackpots,
Missionen, Ball Save und Tilt beim zu starken Anstossen. Look: dunkler Automat mit Neon-Pink und Cyan.

## Klangstil

Echte Flipper-Mechanik, wie an einem gut gepflegten Automaten aufgenommen: Spulen schlagen, Gummiringe
federn, Metall klingt, Holz rumpelt. Kurz, knackig und trocken (der Tisch ist laut genug, keine Hallfahnen).
Viele dieser Klänge kommen sehr oft – sie brauchen Varianten und dürfen nicht ermüden. Die Jingles der
Spielereignisse sind ein eigener Auftrag (06b).

## Klänge (27 Klänge, 59 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `pb_flipper-up` | Flipper schlägt hoch (Spule) | kräftiges, kurzes Spulen-«Klack» mit Gummi | 60–80 ms | 3 | Mono | mittel | – |
| `pb_flipper-down` | Flipper fällt zurück | leiseres, kurzes «Klack» | 40 ms | 3 | Mono | leise | – |
| `pb_flipper-hold` | Flipper wird oben gehalten (Kugel gefangen) | leises, dumpfes Einrasten | 50 ms | 1 | Mono | leise | – |
| `pb_flipper-hit` | Flipper trifft die Kugel | heller Gummi-Metall-Schlag | 50 ms | 3 | Mono | mittel | – |
| `pb_bumper` | Pop-Bumper stösst die Kugel weg | kräftiger Spulenschlag mit elektrischem «Bonk» und kleinem Klingelton | 0,1 s | 4 | Mono | mittel | – |
| `pb_sling` | Slingshot (Dreieck über den Flippern) schlägt | Spule plus Gummiband-Schnappen | 80 ms | 3 | Mono | mittel | – |
| `pb_rubber` | Kugel prallt an Gummi | weiches, kurzes Federn | 50 ms | 3 | Mono | leise | – |
| `pb_metal` | Kugel trifft Metall (Führung, Rampe) | heller, kurzer Metallton | 70 ms | 3 | Mono | leise | – |
| `pb_ball-ball` | zwei Kugeln stossen (Multiball) | hartes Stahlkugel-«Klick» | 50 ms | 2 | Mono | leise | – |
| `pb_wood` | Kugel springt auf das Holz des Spielfelds | dumpfer Holzklopfer | 60 ms | 3 | Mono | leise | – |
| `pb_plastic` | Kugel trifft Plastikteil | kurzes, helles Plastik-Klicken | 30 ms | 2 | Mono | leise | – |
| `pb_gate` | Kugel passiert ein Einwegtor | kleines Metall-Klappern | 40 ms | 2 | Mono | leise | – |
| `pb_target` | Standziel getroffen | kurzer Klack mit Federn | 60 ms | 3 | Mono | mittel | – |
| `pb_drop` | Fallziel fällt ins Spielfeld | mechanisches Wegklappen mit dumpfem Ende | 0,12 s | 2 | Mono | mittel | – |
| `pb_rollover` | Kugel rollt über einen Rollover-Schalter | leiser Draht-Klick mit kurzem Ton | 70 ms | 3 | Mono | leise | – |
| `pb_spinner` | Drehtor dreht (Klang wird schnell wiederholt) | einzelner, kurzer Ratsch eines Drehtors | 20 ms | 2 | Mono | leise | – |
| `pb_launch` | Kugel wird abgeschossen (Feder) | Federstange schnellt vor, Kugel saust los | 0,3 s | 2 | Mono | mittel | – |
| `pb_ramp-enter` | Kugel fährt eine Rampe hoch | Rollen auf Metall, ansteigend | 0,4 s | 2 | Mono | mittel | – |
| `pb_ramp-drop` | Kugel fällt von der Rampe zurück | kurzer Metallschlag und Rollen | 0,15 s | 2 | Mono | mittel | – |
| `pb_saucer` | Kugel landet in einer Mulde (Saucer) | dumpfes Einsinken | 0,15 s | 1 | Mono | mittel | – |
| `pb_eject` | Mulde wirft die Kugel aus | Spulenschlag nach oben | 0,12 s | 2 | Mono | mittel | – |
| `pb_kickback-fire` | Kickback schiesst die Kugel zurück ins Spiel | kräftiger Spulenschuss | 0,15 s | 1 | Mono | laut | – |
| `pb_drain` | Kugel geht durch die Mitte verloren | Kugel rollt dumpf in den Abfluss | 0,4 s | 1 | Mono | mittel | – |
| `pb_outlane` | Kugel rollt in die Aussenbahn | kurzes, dunkles Metallrollen | 0,3 s | 1 | Mono | mittel | – |
| `pb_nudge` | Spieler stösst den Automaten an | dumpfes Gehäuse-Rumpeln | 0,15 s | 3 | Mono | mittel | – |
| `pb_roll-wood_loop` | Kugel rollt auf dem Spielfeld (Lautstärke folgt dem Tempo) | gleichmässiges Stahlkugel-Rollen auf lackiertem Holz | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pb_roll-ramp_loop` | Kugel rollt auf einer Metallrampe | helles Rollen auf Metall | 2,0 s | 1 | Mono | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `06-pinball-arcade.zip`** mit einem Ordner `06-pinball-arcade/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`06-pinball-arcade-teil1.zip`, `06-pinball-arcade-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
