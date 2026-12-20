# Auftrag 04-bridge-engineer – Bridge Engineer: Bauen, Last, Bruch und Fahrzeuge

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

Bridge Engineer ist eine Brückenbau-Physiksimulation. Man baut in der Seitenansicht Brücken aus Fahrbahn,
Holz, Stahl, Stahlseil, Beton und Hydraulik, verbunden mit Gelenken. Dann fahren Autos, Busse, Lastwagen und
Schwertransporte darüber; jede Kraft in jedem Bauteil wird berechnet. Überlastete Teile knarren, verbiegen
sich und brechen, manchmal stürzt die ganze Brücke ins Wasser oder in die Schlucht. Es gibt Klappbrücken
für Schiffe (mit Schiffshorn). Der Look ist technisch: dunkles Blau, Gelb als Farbe, Baupläne, 3D-Test.

## Klangstil

Mechanisch und technisch, glaubwürdig nach Material: Holz knarrt und splittert, Stahl dröhnt, knackt und
reisst mit hellem Knall, Seile sirren, Beton bricht dumpf, Hydraulik zischt und summt. Das Bauen im Editor
ist präzise und befriedigend (Klicks, Einrasten), nie laut. Erfolgsklänge klar und kurz, wie ein Ingenieur,
der zufrieden nickt.

## Klänge (32 Klänge, 54 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `be_tool` | Werkzeug gewechselt (Material, Gelenk, Auswahl) | leiser, präziser Doppelklick wie ein Zeichengerät | 80 ms | 1 | Mono | UI | – |
| `be_place-road` | Fahrbahnstück gesetzt | Asphaltplatte rastet ein, satter Klick | 0,12 s | 2 | Mono | leise | – |
| `be_place-wood` | Holzbalken gesetzt | Holz auf Holz, kurzer hohler Klopfer | 0,12 s | 2 | Mono | leise | – |
| `be_place-steel` | Stahlträger gesetzt | metallisches «Klonk», kurz | 0,12 s | 2 | Mono | leise | – |
| `be_place-cable` | Stahlseil gespannt | kurzes Sirren eines gespannten Seils | 0,15 s | 2 | Mono | leise | – |
| `be_place-concrete` | Betonpfeiler gesetzt | dumpfer, schwerer Stein-Klopfer | 0,15 s | 2 | Mono | leise | – |
| `be_place-hydraulic` | Hydraulikzylinder gesetzt | Metallklick mit kurzem Zischen | 0,15 s | 2 | Mono | leise | – |
| `be_move` | Punkt verschoben | leises Gleiten | 80 ms | 2 | Mono | UI | – |
| `be_remove` | Bauteil gelöscht | kurzes Abbauen: Lösen und weicher Abwärts-Ton | 0,2 s | 1 | Mono | leise | – |
| `be_joint` | Gelenk umgestellt (biegesteif / Gelenk / Trenngelenk) | Bolzen wird gesetzt: helles Metall-Klicken | 0,15 s | 1 | Mono | leise | – |
| `be_undo` | Rückgängig / Wiederherstellen | kurzer Rückspul-Klick | 80 ms | 1 | Mono | UI | – |
| `be_test-start` | Test startet (Fahrzeuge fahren los) | kurzes Startsignal: drei aufsteigende Töne, technisch | 0,4 s | 1 | Mono | mittel | – |
| `be_creak-wood` | Holzbauteil unter hoher Last | tiefes Knarren und Ächzen von Holz | 0,4–0,7 s | 4 | Mono | mittel | – |
| `be_creak-steel` | Stahlbauteil unter hoher Last | metallisches Stöhnen und Dröhnen, langsam | 0,4–0,7 s | 4 | Mono | mittel | – |
| `be_break-wood` | Holz bricht | lautes Splittern und Krachen | 0,5 s | 3 | Mono | laut | – |
| `be_break-steel` | Stahl reisst | heller, harter Knall mit metallischem Nachschwingen | 0,6 s | 3 | Mono | laut | – |
| `be_break-cable` | Seil reisst | peitschendes Reissen mit Sirren | 0,5 s | 2 | Mono | laut | – |
| `be_break-concrete` | Beton bricht | dumpfes Bersten mit Bröckeln | 0,6 s | 2 | Mono | laut | – |
| `be_collapse` | Brücke stürzt ein | mehrere Teile fallen, Metall und Holz poltern, langes Grollen | 2,0 s | 1 | Stereo | laut | – |
| `be_impact` | Fahrzeug oder Trümmer schlagen auf Boden | schwerer, dumpfer Aufprall | 0,4 s | 3 | Mono | laut | – |
| `be_splash` | etwas fällt ins Wasser | grosses Platschen mit Nachspritzen | 1,0 s | 2 | Stereo | laut | – |
| `be_horn` | Schiff verlangt die Klappbrücke | tiefes Schiffshorn, zwei Töne, etwa 1,3 s | 1,4 s | 1 | Stereo | mittel | – |
| `be_lock` | Klappbrücke rastet ein | schwerer Riegel rastet, Metall | 0,3 s | 1 | Mono | mittel | – |
| `be_arrive` | Fahrzeug erreicht das Ziel | kurzer heller Zweiklang | 0,25 s | 1 | Mono | mittel | – |
| `be_success` | Level geschafft | zufriedener, technischer Erfolgs-Jingle (5 Töne) | 0,9 s | 1 | Stereo | mittel | – |
| `be_star` | Stern erhalten (1., 2., 3.) | heller Glanz-Ton (wird im Spiel für Stern 2 und 3 höher gespielt) | 0,4 s | 1 | Mono | mittel | – |
| `be_fail` | Test gescheitert | vier Töne abwärts, sachlich, nicht spöttisch | 0,8 s | 1 | Stereo | mittel | – |
| `be_car_loop` | Auto fährt über die Brücke | leiser Kleinwagenmotor mit Reifenrollen, konstant | 2,0 s | 1 | Mono | Loop | nahtlos |
| `be_bus_loop` | Bus fährt | tiefer Dieselmotor, gleichmässig | 2,0 s | 1 | Mono | Loop | nahtlos |
| `be_truck_loop` | Lastwagen fährt | kräftiger Diesel mit leichtem Rasseln | 2,0 s | 1 | Mono | Loop | nahtlos |
| `be_heavy_loop` | Schwertransport fährt | sehr tiefer, schwerer Diesel, langsam, mit Ketten-/Lastgeräusch | 2,0 s | 1 | Mono | Loop | nahtlos |
| `be_hydraulic_loop` | Hydraulik bewegt sich | gleichmässiges Pumpen und Zischen | 2,0 s | 1 | Mono | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `04-bridge-engineer.zip`** mit einem Ordner `04-bridge-engineer/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`04-bridge-engineer-teil1.zip`, `04-bridge-engineer-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
