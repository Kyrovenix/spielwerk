# Auftrag 07-meme-area – Meme Area: Partyspiel-Effekte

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

Meme Area ist ein Online-Partyspiel für 2 bis 16 Leute: Jede Runde bekommt jeder eine zufällige Bildvorlage,
setzt Texte darauf und baut ein Meme. Danach werden alle Memes nacheinander gezeigt und bewertet (Pfeil
hoch +1000, neutral, Pfeil runter −1000); mit dem «Meme Buddy» wettet man auf ein fremdes Meme. Look:
knallige Party-Optik, Lime-Grün und Pink auf Dunkelviolett, Sticker-Logo, frech und fröhlich.

## Klangstil

Humorvoll, modern, sozial – wie eine gute Party-App. Freche Plopps, Stempel, Münzen, ein komisches
«Womp», kleine Fanfaren; nie gemein, nie nervig, keine Sprache, keine bekannten Melodien oder Meme-Sounds
aus dem Internet. Die Bedienklänge (Klick, Dialog, Fehler, Hinweis, jemand kommt/geht) kommen aus einem
gemeinsamen Auftrag und sind hier nicht enthalten.

## Klänge (16 Klänge, 22 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `ma_tick` | Countdown der letzten Sekunden beim Bauen (wiederholt) | trockener, holziger Tick, mittelhoch | 40 ms | 2 | Mono | leise | – |
| `ma_tick-last` | die letzten 3 Sekunden | hellerer, etwas lauterer Tick mit winzigem Glöckchen | 60 ms | 1 | Mono | mittel | – |
| `ma_go` | Runde beginnt | kurzer Whoosh nach oben, dann kräftiger Dur-Synth-Akkord, energiegeladen | 0,5 s | 1 | Stereo | mittel | – |
| `ma_reroll` | neue Vorlage gewürfelt | Würfel bzw. Spielautomat rattert, schnell aufsteigend, endet mit kleinem «Zing» | 0,35 s | 2 | Mono | mittel | – |
| `ma_submit` | Meme abgegeben | Stempel-Schlag («Tschack») mit hellem Glanz-Ton danach, zufriedenstellend | 0,5 s | 1 | Mono | mittel | – |
| `ma_vote-up` | Pfeil hoch (gefällt) | aufsteigender, federnder «Bwoing», positiv | 0,2 s | 2 | Mono | mittel | – |
| `ma_vote-down` | Pfeil runter (gefällt nicht) | absteigender, leicht schräger «Womp», humorvoll, nicht gemein | 0,25 s | 2 | Mono | mittel | – |
| `ma_vote-meh` | neutral | kurzer, neutraler «Blip» | 80 ms | 1 | Mono | leise | – |
| `ma_buddy` | Meme Buddy gesetzt | funkelnde, schnelle Glöckchen-Kaskade (vier Töne aufwärts) mit Glitzer | 0,35 s | 1 | Mono | mittel | – |
| `ma_gain` | Punkte gewonnen | zwei kurze Arcade-Münz-Töne aufwärts | 0,35 s | 1 | Mono | mittel | – |
| `ma_loss` | Punkte verloren | absteigender, posaunenartiger Synth-«Wah», komisch, nicht dramatisch | 0,5 s | 1 | Mono | mittel | – |
| `ma_reveal` | Memes werden aufgedeckt | Rauschen, das wie ein Vorhang nach oben aufgeht | 0,6 s | 1 | Stereo | mittel | – |
| `ma_round-end` | Ergebnis der Runde | kurzes Dur-Arpeggio (vier Töne), Marimba oder Glockenspiel | 0,6 s | 1 | Stereo | mittel | – |
| `ma_game-end` | Endergebnis des Spiels | kurzer Trommelwirbel (0,7 s), danach breiter Synth-Akkord | 1,6 s | 1 | Stereo | laut | – |
| `ma_win` | du hast das Spiel gewonnen | kurze Fanfare, verspielt-modern, funkelnder Schlussakkord, triumphierend | 1,8 s | 1 | Stereo | laut | – |
| `ma_react` | Emoji-Reaktion (kann oft kommen) | winziger «Pop» wie eine platzende Seifenblase, leise | 60 ms | 3 | Mono | leise | – |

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

1. Alle Dateien in **einem ZIP namens `07-meme-area.zip`** mit einem Ordner `07-meme-area/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`07-meme-area-teil1.zip`, `07-meme-area-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
