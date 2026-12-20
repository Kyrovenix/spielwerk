# Auftrag 01-polyrush – PolyRush: Fahrzeug, Strecke und Rennereignisse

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

PolyRush ist ein Arcade-Zeitfahren in 3D: Ein einzelnes, leichtes Rennauto rast über schwebende Strecken
mit Loopings, Steilwänden (Wallrides), Sprüngen, Eis- und Sandabschnitten und blauen Boost-Feldern. Man
fährt gegen die Uhr und gegen den eigenen «Ghost»; Checkpoints zeigen sofort, ob man schneller oder
langsamer ist als die Bestzeit. Es gibt Medaillen (Bronze, Silber, Gold, Autor). Der Look ist
futuristisch und sauber: Blau, Weiss, klare Kanten, kursive Schrift.

## Klangstil

Futuristisch und elektronisch, schnell, präzise. Das Auto ist ein leichtes Zukunftsfahrzeug: ein Mix aus
Elektromotor-Surren (heller Pfeifton, der mit der Drehzahl steigt) und einem kurzen, kehligen Turbinen-Puls
darunter – kein klassischer Verbrenner, kein Science-Fiction-Raumschiff. Ereignisse klingen wie ein
sauberes digitales Interface (klare Sinus-/Puls-Töne, gefilterte Swooshes). Nichts Albernes, keine Sprache.

## Klänge (26 Klänge, 33 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `pr_engine-idle_loop` | Motor im Stand / ganz langsam | ruhiges Surren mit tiefem Puls, Grundlage der Drehzahl-Reihe | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_engine-low_loop` | Motor bei niedriger Drehzahl unter Last | wie idle, eine Quinte höher, mehr Druck | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_engine-mid_loop` | Motor bei mittlerer Drehzahl unter Last | heller Pfeifton deutlich hörbar, Turbinen-Puls schneller | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_engine-high_loop` | Motor bei hoher Drehzahl / Höchsttempo | hoher, sauberer Pfeifton mit schnellem Puls, aufgeregt, nicht schrill | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_engine-coast_loop` | kein Gas (rollen, bremsen) | leiseres, luftiges Pfeifen ohne Puls, leicht absinkend wirkend | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_skid_loop` | Driften und starkes Bremsen auf Asphalt (neu) | gleichmässiges, nicht zu scharfes Reifenquietschen | 1,5 s | 1 | Mono | Loop | nahtlos |
| `pr_surface-ice_loop` | Fahrt auf Eis (neu) | leises, glattes Gleiten mit feinem Kristall-Knistern | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_surface-sand_loop` | Fahrt auf Sand (neu) | dumpfes Rauschen und Rieseln unter den Reifen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `pr_wallride` | Auto fährt auf eine Steilwand oder in einen Looping (neu) | kurzer, sich drehender Luft-Swoosh mit leichtem Doppler | 0,5–0,7 s | 2 | Stereo | mittel | – |
| `pr_boost` | Boost-Feld überfahren | kräftiger elektronischer Schub: Aufwärts-Swoosh mit Bass-Puls, hell und befriedigend | 0,6–0,8 s | 2 | Mono | laut | – |
| `pr_jump` | Absprung von einer Rampe | kurzer Aufwärts-Ton mit Luftzug | 0,3–0,4 s | 2 | Mono | mittel | – |
| `pr_land` | Landung nach Sprung (Stärke wird im Spiel geregelt) | satter, gedämpfter Aufschlag mit kurzem Federn | 0,25–0,35 s | 3 | Mono | mittel | – |
| `pr_hit` | Kontakt mit Wand oder Hindernis | harter Kunststoff-Metall-Schlag, kurz, mit kleinem Kratzen | 0,2–0,3 s | 3 | Mono | mittel | – |
| `pr_checkpoint` | Checkpoint durchfahren | klarer digitaler Doppelton, hell | 0,3–0,4 s | 1 | Mono | mittel | – |
| `pr_split-better` | Checkpoint schneller als Bestzeit (neu) | wie pr_checkpoint, aber mit drittem Ton nach oben (positiv) | 0,4–0,5 s | 1 | Mono | mittel | – |
| `pr_split-worse` | Checkpoint langsamer als Bestzeit (neu) | wie pr_checkpoint, zweiter Ton tiefer, gedämpft (nicht strafend) | 0,4–0,5 s | 1 | Mono | mittel | – |
| `pr_missed` | Ziel erreicht, aber Checkpoints ausgelassen | zwei kurze, tiefe digitale Pulse, sachlich | 0,3 s | 1 | Mono | leise | – |
| `pr_respawn` | Auto wird auf den letzten Checkpoint zurückgesetzt | kurzer digitaler «Teleport»: Rauschen, das zu einem Ton zusammenläuft | 0,3–0,4 s | 1 | Mono | leise | – |
| `pr_countdown-tick` | Startcountdown 3 · 2 · 1 (neu) | kurzer, futuristischer Piepton, mittelhoch | 0,15 s | 1 | Mono | mittel | – |
| `pr_countdown-go` | Start («Los!») | höherer, längerer Piepton mit kurzem Aufwärts-Swoosh | 0,5 s | 1 | Mono | mittel | – |
| `pr_finish-bronze` | Ziel mit Bronze | kurzer Ziel-Jingle, ruhig, drei Töne | 1,0 s | 1 | Stereo | mittel | – |
| `pr_finish-silver` | Ziel mit Silber | wie Bronze, eine Stufe heller und mit mehr Glanz | 1,0 s | 1 | Stereo | mittel | – |
| `pr_finish-gold` | Ziel mit Gold | strahlender Ziel-Jingle, vier Töne, funkelnder Schluss | 1,2 s | 1 | Stereo | mittel | – |
| `pr_finish-author` | Ziel mit Autor-Medaille (bester Wert) | wie Gold, mit zusätzlichem Akzent und kurzem Synth-Glitzer | 1,4 s | 1 | Stereo | laut | – |
| `pr_finish-none` | Ziel ohne Medaille | neutraler kurzer Ziel-Ton | 0,6 s | 1 | Mono | mittel | – |
| `pr_new-record` | neue persönliche Bestzeit (neu) | kurzer, aufgeregter Akzent: schneller Aufwärts-Lauf und heller Ping | 0,7 s | 1 | Stereo | mittel | – |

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

1. Alle Dateien in **einem ZIP namens `01-polyrush.zip`** mit einem Ordner `01-polyrush/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`01-polyrush-teil1.zip`, `01-polyrush-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
