# Auftrag 06b-pinball-arcade-ereignisse – Pinball Arcade: Spielereignisse und Jingles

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

Lebendig und arcade-typisch: kurze, funkelnde Synth-Jingles wie aus der Anzeige eines modernen
Flipperautomaten, mit einem Schuss Neon-Glanz. Alle Jingles in derselben Tonart-Familie (Grundton C, sie
werden im Spiel je Tisch transponiert). Steigerung beachten: «Combo» < «Multiplikator» < «Mission» <
«Jackpot» < «Super-Jackpot». Keine Sprache, keine Ansagerstimme.

## Klänge (18 Klänge, 19 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `pb_ramp-made` | Rampe erfolgreich gefahren | schnelles 4-Ton-Arpeggio aufwärts, hell | 0,35 s | 1 | Mono | mittel | – |
| `pb_ramp-fail` | Rampe nicht geschafft | kurzer, dumpfer Ton abwärts | 0,25 s | 1 | Mono | leise | – |
| `pb_kickback-lit` | Kickback scharf geschaltet | kurzer, heller Aktivierungston | 0,2 s | 1 | Mono | leise | – |
| `pb_lit` | Ziel oder Lampe leuchtet auf | zwei schnelle Glanz-Töne | 0,3 s | 1 | Mono | leise | – |
| `pb_combo` | Combo (wird mit steigender Tonhöhe gespielt) | kurzer, heller Synth-Akzent | 0,15 s | 1 | Mono | mittel | – |
| `pb_skill` | Skill Shot getroffen | schnelles 7-Ton-Arpeggio aufwärts, glitzernd | 0,6 s | 1 | Stereo | mittel | – |
| `pb_mult` | Multiplikator steigt | aufsteigender Sägezahn-Akkord, energisch | 0,5 s | 1 | Stereo | mittel | – |
| `pb_mission` | Mission erfüllt | zwei kräftige Akkorde und ein Abschluss-Ton | 0,9 s | 1 | Stereo | laut | – |
| `pb_multiball` | Multiball startet | Alarm-artiges Wechselsignal (6 Pulse) und aufsteigender Lauf, aufregend | 1,4 s | 1 | Stereo | laut | – |
| `pb_jackpot` | Jackpot | grosser Akkord mit Rausch-Sweep und funkelndem Schluss | 1,2 s | 1 | Stereo | laut | – |
| `pb_super-jackpot` | Super-Jackpot | wie pb_jackpot, grösser: zwei Akkord-Stufen, länger, triumphal | 1,8 s | 1 | Stereo | laut | – |
| `pb_extra-ball` | Extrakugel gewonnen | langer, fröhlicher Arpeggio-Lauf über zwei Oktaven | 1,0 s | 1 | Stereo | laut | – |
| `pb_ball-save` | Ball Save rettet die Kugel | erleichterter Aufwärts-Lauf, kurz | 0,5 s | 1 | Mono | mittel | – |
| `pb_warn` | Warnung beim Anstossen (Tilt droht) | zwei kurze, mittlere Warn-Pieptöne | 0,35 s | 1 | Mono | mittel | – |
| `pb_tilt` | Tilt (Automat gesperrt) | tiefes, schnarrendes Brummen, das abfällt | 1,2 s | 1 | Mono | laut | – |
| `pb_bonus-tick` | Bonuszählung nach der Kugel (sehr schnell wiederholt) | winziger, heller Zähl-Tick | 40 ms | 2 | Mono | leise | – |
| `pb_start` | Spiel beginnt | kurzer Start-Jingle (5 Töne aufwärts) | 0,6 s | 1 | Stereo | mittel | – |
| `pb_game-over` | Spiel vorbei | langsamer Lauf abwärts, kurz und nicht traurig | 1,0 s | 1 | Stereo | mittel | – |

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

1. Alle Dateien in **einem ZIP namens `06b-pinball-arcade-ereignisse.zip`** mit einem Ordner `06b-pinball-arcade-ereignisse/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`06b-pinball-arcade-ereignisse-teil1.zip`, `06b-pinball-arcade-ereignisse-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
