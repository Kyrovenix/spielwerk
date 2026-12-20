# Auftrag 10-firnwache – Firnwache: Spieler, Waffen und Rückmeldungen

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

Firnwache ist ein Ego-Shooter auf einer Wetterstation in 2970 m Höhe (Schnee, Fels, Metallgitter, Container,
Radarturm). Die automatischen Wachsysteme der Station haben sich gegen die Besatzung gestellt: Welle um Welle
greifen Roboter an – Späher-Drohnen, Läufer mit Salvenkanone, springende «Zecken», der gepanzerte Brecher,
der Wächter mit Laser aus der Höhe und der Mechaniker, der andere repariert. Alle fünf Wellen rollt die
Pistenraupe der Station als Boss an (sie hupt, bevor sie rammt). Nach jeder Welle landet ein
Versorgungsabwurf mit Upgrades (Splitterweste, EMP-Granaten, Schienengewehr …). Tageszeit vom Nachmittag bis
in die Nacht, Schneestürme. Look: kaltes Blau-Weiss, Orange als Signalfarbe. Keine Menschen als Gegner.

## Klangstil

Kalt, hart, taktisch und klar lesbar. Waffen sind erfundene, kompakte Stationswaffen: kräftig, knackig, mit
kurzem Nachhall in der Bergluft (keine Hallfahne in der Datei – das Spiel fügt Raum hinzu). Rückmeldungen
(Treffer, Abschuss) sind kurze, deutliche Signale, nicht verspielt. Schritte und Bewegung realistisch auf
Schnee, Metallgitter und Fels. Keine Sprache. Die Roboter, Explosionen und die Welt sind ein eigener Auftrag
(10b).

## Klänge (27 Klänge, 58 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `fw_shot-rifle` | Schuss Sturmgewehr (Hauptwaffe, schnelle Folge) | knackiger, trockener Schuss mit kurzem Bergecho-Anteil | 0,25 s | 4 | Mono | laut | – |
| `fw_shot-shotgun` | Schuss Schrotflinte | wuchtiger, tiefer Knall | 0,4 s | 3 | Mono | laut | – |
| `fw_shot-pistol` | Schuss Pistole (Zweitwaffe) | kurzer, heller Knall | 0,2 s | 3 | Mono | laut | – |
| `fw_shot-rail` | Schuss Schienengewehr (Upgrade, durchschlägt Reihen) | elektromagnetischer Peitschenknall mit Aufladen davor (0,15 s) und Zischen danach | 0,8 s | 2 | Stereo | laut | – |
| `fw_pump` | Schrotflinte nachgeladen (Pumpen) | Vorderschaft zurück und vor | 0,4 s | 1 | Mono | mittel | – |
| `fw_reload-rifle` | Gewehr nachladen | Magazin raus, Magazin rein, Verschluss | 1,2 s | 1 | Mono | mittel | – |
| `fw_reload-shotgun` | Patrone in die Schrotflinte | eine Patrone wird eingeschoben | 0,3 s | 2 | Mono | mittel | – |
| `fw_empty` | Abzug bei leerem Magazin | trockenes Klicken | 60 ms | 1 | Mono | leise | – |
| `fw_swap` | Waffe gewechselt | Stoff und Metall, kurz | 0,3 s | 2 | Mono | leise | – |
| `fw_melee` | Schlag mit der Waffe | Schwung und dumpfer Treffer auf Metall | 0,3 s | 2 | Mono | mittel | – |
| `fw_melee-miss` | Schlag ins Leere | nur der Schwung | 0,2 s | 1 | Mono | leise | – |
| `fw_nade-throw` | Granate geworfen | Stift, Bügel, Wurf | 0,4 s | 1 | Mono | mittel | – |
| `fw_nade-bounce` | Granate prallt auf (Metall, Fels) | kurzes metallisches Aufschlagen | 0,15 s | 3 | Mono | leise | – |
| `fw_step-snow` | Schritt auf Schnee | knirschender Schneeschritt | 0,2 s | 4 | Mono | leise | – |
| `fw_step-metal` | Schritt auf Metallgitter | hohler Metallschritt mit leichtem Nachklang | 0,2 s | 4 | Mono | leise | – |
| `fw_step-rock` | Schritt auf Fels/Beton | trockener Schritt | 0,15 s | 4 | Mono | leise | – |
| `fw_land` | Landung nach Sprung | Stiefel landen, Ausrüstung klappert | 0,3 s | 2 | Mono | mittel | – |
| `fw_slide` | Rutschen (aus dem Sprint ducken) | Rutschen über Schnee | 0,7 s | 2 | Mono | mittel | – |
| `fw_mantle` | an einer Kante hochklettern | Greifen, Hochziehen, Ausrüstung | 0,5 s | 1 | Mono | mittel | – |
| `fw_hitmark` | eigener Treffer auf einen Roboter | kurzes, helles Treffer-Signal (metallisch-elektronisch) | 60 ms | 3 | Mono | mittel | – |
| `fw_hitmark-crit` | kritischer Treffer (Schwachstelle) | wie fw_hitmark, höher und mit kleinem Funken | 80 ms | 2 | Mono | mittel | – |
| `fw_killmark` | Roboter zerstört (Bestätigung) | kurzer, satter Bestätigungston | 0,3 s | 2 | Mono | mittel | – |
| `fw_hurt` | Spieler wird getroffen | dumpfer Treffer auf Schutzkleidung, kurzes Atmen ohne Stimme | 0,3 s | 3 | Mono | mittel | – |
| `fw_heartbeat_loop` | wenig Lebenspunkte | dumpfer, langsamer Herzschlag | 1,2 s | 1 | Mono | Loop | nahtlos |
| `fw_pickup` | Munition/Leben aufgenommen | kurzes Klicken und Einrasten | 0,3 s | 2 | Mono | leise | – |
| `fw_perk` | Upgrade gewählt | kurzer, kräftiger Ausrüstungs-Akzent mit hellem Ton | 0,6 s | 1 | Stereo | mittel | – |
| `fw_flashlight` | Taschenlampe an/aus (neu) | kleiner Kippschalter | 50 ms | 1 | Mono | leise | – |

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

1. Alle Dateien in **einem ZIP namens `10-firnwache.zip`** mit einem Ordner `10-firnwache/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`10-firnwache-teil1.zip`, `10-firnwache-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
