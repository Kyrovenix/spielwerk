# Auftrag 05-rope-physics – Rope Physics: Seile, Mechanik und Belohnungen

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

Rope Physics ist ein ruhiges Physik-Knobelspiel. Die kleine Kugel «Kugli» hängt an Seilen; man schneidet
mit einem Wisch die Seile durch, und Kugli rollt, fällt, schwingt und fliegt mit echter Physik ins Ziel
(einen Korb). Unterwegs gibt es Sterne, Ballone, Wippen, Federn, Gebläse, Magnete, Schwerkraftfelder,
Glasscheiben, Ringe und Haken. Fünf Welten: Green Valley, Industrial Factory, Frozen World, Space Lab,
Ancient Temple. Man hat beliebig Zeit zum Nachdenken. Look: weiche 3D-Szenen, Grün als Hauptfarbe.

## Klangstil

Physikalisch nachvollziehbar und angenehm: Jeder Klang passt zum Material und zur Bewegung, nichts ist
grell. Seile klingen nach echter Faser (Spannung, Schnitt), Holz und Metall klingen nach Material, Glas
klirrt fein. Belohnungen sind sanfte Glocken und Marimba. Gesamtwirkung: entspannt, sorgfältig, ein wenig
wie ein Holzspielzeug in einem schönen Puzzlespiel.

## Klänge (26 Klänge, 41 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `rp_cut-loose` | Seil mit wenig Spannung durchgeschnitten | kurzer, weicher Faserschnitt («Schnipp») | 0,15 s | 3 | Mono | mittel | – |
| `rp_cut-tight` | Seil unter starker Spannung durchgeschnitten | Schnitt mit Peitschen-Sirren, das ausschwingt | 0,3 s | 3 | Mono | mittel | – |
| `rp_swish` | Wischbewegung durch die Luft (ohne Seil) | leiser, kurzer Luftzug | 0,1 s | 3 | Mono | leise | – |
| `rp_hit-wood` | Kugli oder Kiste trifft Holz | hohler Holzklopfer (Stärke regelt das Spiel) | 0,15 s | 2 | Mono | mittel | – |
| `rp_hit-metal` | Aufprall auf Metall | heller, kurzer Metallton mit kleinem Nachklang | 0,2 s | 2 | Mono | mittel | – |
| `rp_hit-stone` | Aufprall auf Stein | dumpfer Steinklopfer | 0,15 s | 2 | Mono | mittel | – |
| `rp_hit-glass` | Aufprall auf Glas (ohne Bruch) | feines Glas-«Ting» | 0,25 s | 2 | Mono | mittel | – |
| `rp_hit-soft` | Aufprall auf Gummi, Kissen, Ballon | weiches «Bump» | 0,15 s | 2 | Mono | leise | – |
| `rp_star-1` | erster Stern eingesammelt | sanfter Glockenspiel-Akkord aufwärts | 0,4 s | 1 | Mono | mittel | – |
| `rp_star-2` | zweiter Stern | wie rp_star-1, eine Terz höher | 0,4 s | 1 | Mono | mittel | – |
| `rp_star-3` | dritter Stern | wie rp_star-1, eine Quinte höher, etwas mehr Glanz | 0,5 s | 1 | Mono | mittel | – |
| `rp_win` | Kugli landet im Korb (Level geschafft) | warme Marimba-Melodie aufwärts mit Glockenschluss | 1,0–1,3 s | 1 | Stereo | mittel | – |
| `rp_lose` | Kugli fällt aus dem Bild (Neustart nötig) | zwei sanfte Töne abwärts, nicht traurig | 0,7 s | 1 | Stereo | leise | – |
| `rp_pop` | Ballon platzt | trockenes «Plopp» mit kurzem Gummi-Flattern | 0,15 s | 2 | Mono | mittel | – |
| `rp_switch-on` | Schalter/Maschine eingeschaltet (antippen) | mechanischer Kippschalter, klickt nach oben | 80 ms | 1 | Mono | leise | – |
| `rp_switch-off` | Schalter ausgeschaltet | Gegenstück, tiefer | 80 ms | 1 | Mono | leise | – |
| `rp_attach` | Kugli hängt an einem Haken / Seil wird befestigt | Haken greift: Metallklick und kurzes Seil-Spannen | 0,2 s | 1 | Mono | mittel | – |
| `rp_shatter` | Glasscheibe zerbricht | feines, helles Glassplittern | 0,5 s | 2 | Stereo | mittel | – |
| `rp_whoosh` | Gebläse-Stoss oder Portal | weicher Luftstoss | 0,4 s | 2 | Mono | mittel | – |
| `rp_spring` | Feder oder Wippe schleudert | federndes «Boing», nicht comic-haft, eher Metallfeder | 0,35 s | 2 | Mono | mittel | – |
| `rp_ring-ok` | Kugli fliegt durch einen Ring | zwei helle Glockentöne | 0,3 s | 1 | Mono | mittel | – |
| `rp_ring-fail` | Ring verfehlt | kurzer, leiser, dumpfer Ton | 0,2 s | 1 | Mono | leise | – |
| `rp_fan_loop` | Gebläse läuft | gleichmässiger Ventilator mit Luftrauschen | 2,0 s | 1 | Mono | Loop | nahtlos |
| `rp_magnet_loop` | Magnet ist eingeschaltet | tiefes elektrisches Summen mit leichtem Pulsieren | 2,0 s | 1 | Mono | Loop | nahtlos |
| `rp_gzone_loop` | Schwerkraftfeld aktiv | schwebender, sanft modulierter Synth-Ton | 3,0 s | 1 | Stereo | Loop | nahtlos |
| `rp_machine_loop` | sonstige Maschine (Förderband, Aufzug, Winde) | leises mechanisches Laufen mit Zahnrädern | 2,0 s | 1 | Mono | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `05-rope-physics.zip`** mit einem Ordner `05-rope-physics/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`05-rope-physics-teil1.zip`, `05-rope-physics-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
