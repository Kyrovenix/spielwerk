# Auftrag 11-flaggenquiz – Flaggenquiz: Antworten und Lernkarten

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

Das Flaggenquiz ist ein ruhiges Lernspiel: Eine grosse Flagge erscheint, darunter vier Ländernamen; man wählt
eine Antwort und sieht sofort, ob sie stimmt. Dazu Lernkarten zum Umdrehen und eine Fehlerliste zum
Wiederholen. Es wird oft und lange gespielt, auch von Kindern. Look: dunkles Blau, Gelb, viele Flaggen.

## Klangstil

Ruhig, klar, lernfreundlich: Richtig klingt warm und bestätigend, Falsch weich und eindeutig, aber nie
strafend oder laut (man hört es hunderte Male). Material: Holz-Marimba, sanfte Glocken. Keine Sprache.

## Klänge (8 Klänge, 11 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `fq_right` | richtige Antwort | warmer Zweiklang aufwärts (Marimba + Glocke) | 0,3–0,4 s | 2 | Mono | mittel | – |
| `fq_wrong` | falsche Antwort | weicher, gedämpfter Zweiklang abwärts, klar, nicht strafend | 0,3–0,4 s | 2 | Mono | mittel | – |
| `fq_streak` | mehrere richtige hintereinander (neu, ab 5) | wie fq_right mit kleinem funkelndem Nachsatz | 0,5 s | 1 | Mono | mittel | – |
| `fq_done-good` | Runde mit gutem Ergebnis beendet | kurzes, freundliches Dur-Arpeggio | 0,8 s | 1 | Stereo | mittel | – |
| `fq_done-ok` | Runde mit mässigem Ergebnis beendet | kurzes, ruhiges Arpeggio, neutral-freundlich | 0,7 s | 1 | Stereo | mittel | – |
| `fq_mastered` | Flagge «beherrscht» (neu) | kleiner, heller Glanz-Ton | 0,4 s | 1 | Mono | leise | – |
| `fq_tick` | Zeitanzeige (falls aktiv) | sehr leiser Holz-Tick | 50 ms | 1 | Mono | UI | – |
| `fq_flip` | Lernkarte umdrehen | Papierkarte wird umgedreht, kurz | 0,15 s | 2 | Mono | UI | – |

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

1. Alle Dateien in **einem ZIP namens `11-flaggenquiz.zip`** mit einem Ordner `11-flaggenquiz/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`11-flaggenquiz-teil1.zip`, `11-flaggenquiz-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
