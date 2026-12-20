# Auftrag 03-overdrive-x – Overdrive X: Rennereignisse, Effekte und Loops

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

Overdrive X ist ein schnelles Arcade-Rennspiel in 3D mit 60 erfundenen Sportwagen und Hypercars. Das Auto
gibt selbst Gas; man lenkt, driftet und zündet Nitro (einmal tippen: Schub, im gelben Fenster nochmals:
«Perfekter Nitro», bei voller Leiste zweimal: Schockwelle, die Gegner wegschleudert). Gedrehte Rampen
werfen Autos in Barrel Rolls, Gegner werden per Knockdown von der Strecke gerammt. Es gibt Polizeijagden
mit Sirenen, Nagelbändern und Strassensperren, Modi wie «Eliminierung» und «Infiziert». Der Look ist
dunkel mit kräftigem Rot, kursive Renn-Typografie, viel Tempo und Funken.

## Klangstil

Kraftvoll, dynamisch, laut, «Hollywood-Arcade». Nitro klingt nach Druck (zischendes Gas, Bass-Wumms),
Crashs nach Blech, Glas und Carbon, Knockdowns wuchtig, aber nie ohrenbetäubend. Die Bedienung im Menü
nutzt gemeinsame Spielwerk-Klänge (nicht Teil dieses Auftrags); hier nur Klänge aus dem Rennen. Die
Motoren sind ein eigener Auftrag (03b).

## Klänge (24 Klänge, 41 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `ox_nitro` | Nitro gezündet | zischender Gasstoss mit tiefem Bass-Wumms, druckvoll | 0,7 s | 2 | Mono | laut | – |
| `ox_nitro-perfect` | Perfekter Nitro (im gelben Fenster) | wie ox_nitro plus heller, glänzender Aufwärts-Sweep | 0,9 s | 1 | Mono | laut | – |
| `ox_shockwave` | Schockwelle (volle Leiste, zweimal getippt) | tiefer Druckwellen-«Wuuump», dann breites Rauschen, das nach aussen zieht | 1,3 s | 1 | Stereo | laut | – |
| `ox_crash` | eigener Unfall (Wrack) | Blech, Carbon und Glas, kräftiger Aufprall mit nachklirrenden Teilen | 1,0 s | 3 | Mono | laut | – |
| `ox_knockdown` | Gegner per Knockdown ausgeschaltet | wuchtiger Rammstoss, Metall verbiegt, kurzer Funkenregen | 1,2 s | 3 | Mono | laut | – |
| `ox_bump` | leichter Stoss Auto an Auto | dumpfer Karosserie-Rumms, kurz | 0,3 s | 3 | Mono | mittel | – |
| `ox_wall-hit` | Kontakt mit Wand oder Leitplanke | Kratzen und Schlag an Metall, kurz | 0,35 s | 3 | Mono | mittel | – |
| `ox_break` | Objekt zerbricht (Pylone, Kiste, Zaun) | Plastik/Holz splittert, leicht | 0,3 s | 3 | Mono | mittel | – |
| `ox_land` | Landung nach Sprung | satter Fahrwerks-Schlag mit Federn | 0,4 s | 3 | Mono | mittel | – |
| `ox_launch` | Absprung von einer Rampe | kurzer Luft-Swoosh nach oben | 0,5 s | 2 | Mono | mittel | – |
| `ox_barrel-roll` | Barrel Roll in der Luft | sich drehender Luftzug (Stereo von links nach rechts) | 0,8 s | 2 | Stereo | mittel | – |
| `ox_near-miss` | knapp an einem Gegner vorbei | schneller Vorbeifahr-Swoosh mit Doppler | 0,4 s | 3 | Stereo | mittel | – |
| `ox_spikes` | über ein Nagelband gefahren | metallisches Rattern, Reifen zischen Luft aus | 0,9 s | 1 | Mono | mittel | – |
| `ox_explode` | Auto im Modus «Eliminierung» ausgeschieden | kräftige, kurze Explosion mit tiefem Nachhall | 1,6 s | 1 | Stereo | laut | – |
| `ox_infect` | Auto im Modus «Infiziert» angesteckt | verzerrtes, schräges Synth-Pulsieren (Virus), unheimlich, kurz | 0,8 s | 1 | Mono | mittel | – |
| `ox_star` | Stunt-Wertung (Barrel Roll, 360°) | heller Glanz-Ton aufwärts | 0,5 s | 1 | Mono | mittel | – |
| `ox_count` | Startampel 3 · 2 · 1 | kräftiger Renn-Piepton (Startampel), mittelhoch | 0,2 s | 1 | Mono | laut | – |
| `ox_go` | Startsignal | höherer, längerer Piepton der Startampel | 0,5 s | 1 | Mono | laut | – |
| `ox_reveal` | Karte aus einem Kartenpack aufgedeckt | glänzender Aufdeck-Sweep mit hellem Ton | 0,7 s | 1 | Stereo | mittel | – |
| `ox_reveal-rare` | seltene Karte aufgedeckt | wie ox_reveal, länger, strahlender, mit Glitzer | 1,0 s | 1 | Stereo | laut | – |
| `ox_tyre_loop` | Reifen beim Driften | kräftiges, gleichmässiges Reifenquietschen auf Asphalt | 2,0 s | 1 | Mono | Loop | nahtlos |
| `ox_wind_loop` | Fahrtwind (Lautstärke folgt dem Tempo) | gleichmässiges Luftrauschen um ein schnelles Auto | 3,0 s | 1 | Stereo | Loop | nahtlos |
| `ox_scrape_loop` | Auto schleift an der Wand entlang | Metall schabt an Metall mit Funken-Knistern | 1,5 s | 1 | Mono | Loop | nahtlos |
| `ox_siren_loop` | Polizeisirene (Polizeijagd) | europäisches Zweiton-Martinshorn eines Streifenwagens, eigene Tonhöhen, nicht von einer realen Behörde aufgenommen | 4,0 s | 1 | Mono | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `03-overdrive-x.zip`** mit einem Ordner `03-overdrive-x/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`03-overdrive-x-teil1.zip`, `03-overdrive-x-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
