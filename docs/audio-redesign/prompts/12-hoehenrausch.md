# Auftrag 12-hoehenrausch – Höhenrausch: Murmeli, Berg und Wetter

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

Höhenrausch ist ein 3D-Kletterspiel: Murmeli, ein Murmeltier, klettert einen einzigen langen Weg nach oben –
über Heuballen auf der Alpweide, ein schwebendes Chalet, Felsbänder, einen Gletscher und das Wolkenmeer bis
zum Gipfelkreuz in 340 m. Es gibt Doppelsprung, Spurt, Fliegenpilze (Sprungpolster), Aufwinde, Lifte,
Flösse, Kristalle und fünf versteckte Edelweiss. Wer danebenspringt, fällt tiefer. Look: helle Alpen,
Gelb-Orange, freundlich.

## Klangstil

Alpin, leicht und verspielt, nicht kindisch. Murmeli ist klein und flink (leichte Sprünge, Pfoten).
Die Welt klingt nach Schweizer Bergen: Kuhglocken, Alphorn, Wind, der mit der Höhe zunimmt, Vögel unten auf
der Weide. Kristalle klingen hell und glockig. Keine Sprache, keine bekannten Volkslieder.

## Klänge (23 Klänge, 43 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `hr_jump` | Sprung | leichter, federnder Absprung mit Luft | 0,15–0,2 s | 3 | Mono | leise | – |
| `hr_jump2` | Doppelsprung in der Luft | heller, luftiger Zweitsprung mit kleinem Wirbel | 0,2 s | 3 | Mono | leise | – |
| `hr_dash` | Spurt | schneller Luft-Swoosh nach vorn | 0,25 s | 2 | Mono | mittel | – |
| `hr_land` | Landung | weiche Pfoten-Landung | 0,15 s | 3 | Mono | leise | – |
| `hr_step-grass` | Schritt auf Gras/Fels | leise Pfötchen | 60 ms | 4 | Mono | leise | – |
| `hr_step-snow` | Schritt auf Schnee | leises Knirschen | 70 ms | 4 | Mono | leise | – |
| `hr_step-wood` | Schritt auf Holz (Heuballen, Brücke, Chalet) | leises Holz-Tappen | 60 ms | 4 | Mono | leise | – |
| `hr_thud` | harter Aufprall nach tiefem Fall | dumpfer Plumps mit Staub | 0,35 s | 2 | Mono | mittel | – |
| `hr_gem` | Kristall eingesammelt (Tonhöhe steigt im Spiel) | heller, glockiger Kristallton | 0,2 s | 2 | Mono | mittel | – |
| `hr_edelweiss` | Edelweiss gefunden | kleine, funkelnde Glockenmelodie (4 Töne) | 0,7 s | 1 | Stereo | mittel | – |
| `hr_bounce` | Fliegenpilz schleudert hoch | weiches, federndes «Boing» | 0,3 s | 2 | Mono | mittel | – |
| `hr_stomp` | Stampfen von oben | kurzer, dumpfer Stoss | 0,15 s | 1 | Mono | mittel | – |
| `hr_hurt` | Murmeli stösst sich | kurzes, dumpfes Anstossen (ohne Stimme) | 0,25 s | 1 | Mono | mittel | – |
| `hr_fall` | Fall in die Tiefe | fallender Luftzug, der sich entfernt | 0,7 s | 1 | Mono | mittel | – |
| `hr_crack` | Eis knackt / bricht | scharfes Eisknacken | 0,25 s | 2 | Mono | mittel | – |
| `hr_lift_loop` | Lift fährt (neu) | leises Seilbahn-Surren mit Rollen | 3,0 s | 1 | Mono | Loop | nahtlos |
| `hr_zone` | neuer Abschnitt erreicht | drei Kuhglocken, nah, verschieden hoch | 1,2 s | 1 | Stereo | mittel | – |
| `hr_rest` | Rastplatz erreicht (Modus mit Rastplätzen) | zwei Kuhglocken, ruhig | 0,8 s | 1 | Stereo | mittel | – |
| `hr_summit` | Gipfel erreicht | kurzes Alphorn-Motiv (4 Töne, erfunden), weit hallend | 3,0 s | 1 | Stereo | laut | – |
| `hr_wind-low_loop` | Wind unten (Weide) | leichte Brise im Gras | 20 s | 1 | Stereo | Loop | nahtlos |
| `hr_wind-mid_loop` | Wind mittlere Höhe (Fels, Gletscher) | kühler, stärkerer Wind | 20 s | 1 | Stereo | Loop | nahtlos |
| `hr_wind-high_loop` | Wind ganz oben (Wolken, Grat) | weiter, rauschender Höhenwind | 20 s | 1 | Stereo | Loop | nahtlos |
| `hr_birds_loop` | Vögel auf der Alpweide | Bergvögel und entfernte Kuhglocken, ruhig | 30 s | 1 | Stereo | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `12-hoehenrausch.zip`** mit einem Ordner `12-hoehenrausch/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`12-hoehenrausch-teil1.zip`, `12-hoehenrausch-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
