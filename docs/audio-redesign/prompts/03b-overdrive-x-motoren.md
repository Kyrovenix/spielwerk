# Auftrag 03b-overdrive-x-motoren – Overdrive X: Motoren (8 Motortypen, Drehzahl-Loops)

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

Overdrive X ist ein Arcade-Rennspiel mit 60 erfundenen Sportwagen. Jedes Auto hat einen von 8 Motortypen.
Im Spiel werden die Motoren aus Loops bei verschiedenen Drehzahlen zusammengemischt: zwischen zwei
Drehzahl-Stufen wird überblendet und die Tonhöhe fein nachgezogen, unter Last («an») klingt der Motor
voller als ohne Gas («aus», Schubbetrieb mit leichtem Blubbern). Schaltvorgänge entstehen im Spiel durch
das Überblenden; dafür braucht es pro Motortyp nur einen kurzen Schaltklang.

## Klangstil

Kräftig, sauber aufgenommen klingend, wie aus der Cockpit-Nähe gemischt (Motor plus etwas Auspuff),
ohne Strassen- und Windgeräusch (das liefert das Spiel separat). Die Motoren sind erfunden, keine
nachgeahmten echten Automodelle. **Sehr wichtig:** Innerhalb eines Motortyps müssen alle Loops dieselbe
Klangfarbe haben, damit das Überblenden nahtlos wirkt; jede Datei ist ein nahtloser Loop mit konstanter
Drehzahl (keine Drehzahländerung innerhalb der Datei).

## Klänge (80 Klänge, 80 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `ox_eng-{typ}-{stufe}-{last}_loop` | Motor-Loop: Typ × Drehzahl-Stufe × Last | siehe Motortypen unten; Stufen: idle (Leerlauf), low (≈ 30 % der Höchstdrehzahl), mid (≈ 55 %), high (≈ 80 %), max (≈ 97 %); Last: on (Gas) und off (kein Gas, ausser bei idle) | 1,5–2,0 s je Datei | 1 | Mono | Loop | nahtlos |
| `ox_eng-{typ}-shift` | Gangwechsel (Zwischenkupplung, Turbo-Blow-off wo vorhanden) | kurzer Schaltklang passend zum Typ | 0,3–0,5 s | 1 | Mono | mittel | – |

### Motortypen (Typ-Kürzel im Dateinamen)

| Typ | Autos | Charakter |
|---|---|---|
| `v8` | 11 | tiefes, bulliges Grollen, Leerlauf 850/min, Höchstdrehzahl 7200/min, klassischer Muscle-Car-Charakter (erfunden) |
| `v10` | 5 | hell und kreischend, 1000 bis 8600/min, sehr drehfreudig |
| `v12` | 11 | weich, seidig und edel, 1000 bis 9000/min, singender Ton oben |
| `w16` | 2 | wuchtiges, tiefes Brummen mit starkem Turbo-Pfeifen, 900 bis 7000/min, Hypercar |
| `i4t` | 7 | Vierzylinder mit Turbo, 900 bis 7600/min, knurrig mit Turbo-Pfeifen und «Psst» beim Schalten |
| `v6t` | 9 | V6 mit Turbo, 900 bis 7800/min, kehlig, Turbo hörbar |
| `f6` | 4 | Sechszylinder-Boxer ohne Turbo, 950 bis 9200/min, rauchig-metallisch, sehr hohe Drehzahl |
| `ev` | 11 | Elektroauto: Inverter-Surren und Pfeifen, das mit dem Tempo steigt, keine Zündung, «aus» = leises Rekuperations-Surren |

### Dateien je Typ

Für jeden der 8 Typen: `idle` (nur `on`), `low`, `mid`, `high`, `max` je `on` und `off` = 9 Loops, dazu
`shift` (beim Typ `ev` statt Schalten ein kurzer Leistungs-Swoosh) = **10 Dateien je Typ, 80 insgesamt**.
Beispiel: `ox_eng-v8-idle-on_loop.wav`, `ox_eng-v8-mid-off_loop.wav`, `ox_eng-v8-shift.wav`.

Wenn die Menge die Qualität gefährdet: zuerst die Typen `v8`, `v12`, `ev`, `v6t` vollständig liefern
(decken 42 der 60 Autos ab), danach die übrigen vier. Bitte im Bericht sagen, welche Typen fertig sind.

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

1. Alle Dateien in **einem ZIP namens `03b-overdrive-x-motoren.zip`** mit einem Ordner `03b-overdrive-x-motoren/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`03b-overdrive-x-motoren-teil1.zip`, `03b-overdrive-x-motoren-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
