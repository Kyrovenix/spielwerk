# Auftrag 13-your-own-pc-store – Your Own PC Store: Werkstatt, Laden und PC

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

Your Own PC Store ist eine gemütliche Werkstatt- und Laden-Simulation in 3D aus der Ich-Perspektive: Man
repariert und baut PCs Schraube für Schraube (Seitenwand ab, Riegel, Sockelhebel, Wärmeleitpaste, Kabel,
Druckluft), testet sie (POST-Karte, Piepcodes, BIOS, Betriebssystem «Fenster 11») und verkauft sie später im
eigenen Laden mit Theke, Kasse und Türglocke. Kein Zeitdruck, keine Pleite. Look: Garage und Laden, warmes
Licht, Orange als Farbe.

## Klangstil

Gemütliche Werkstatt: echte Werkzeug- und Hardwareklänge, nah und detailliert, aber nie scharf (es wird
lange gespielt). Laden: freundlich (Türglocke, Kasse). PC-Signale wie bei echten PCs (POST-Pieps, Lüfter),
aber erfunden. Die Bedienklänge (Klick, Fehler, Hinweis, Fenster) kommen aus einem gemeinsamen Auftrag.
Keine Sprache.

## Klänge (26 Klänge, 43 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `pc_step` | Schritt in Garage/Laden | weiche Schuhe auf Betonboden | 0,1 s | 4 | Mono | leise | – |
| `pc_pickup` | Gegenstand aufgehoben | Karton/Metall wird angehoben | 0,25 s | 2 | Mono | leise | – |
| `pc_putdown` | Gegenstand abgestellt | Karton/PC wird auf den Tisch gestellt | 0,2 s | 3 | Mono | leise | – |
| `pc_latch` | Riegel / Sockelhebel | kleiner Metallhebel klickt ein | 0,1 s | 2 | Mono | leise | – |
| `pc_screw` | Schraube von Hand drehen (eine Umdrehung) | feines Schrauben-Ratschen | 0,15 s | 3 | Mono | leise | – |
| `pc_drill` | Akkuschrauber | kurzes Surren des Akkuschraubers | 0,35 s | 2 | Mono | mittel | – |
| `pc_part` | Bauteil herausgenommen | Platine/Karte rutscht aus dem Steckplatz | 0,15 s | 2 | Mono | leise | – |
| `pc_insert` | Bauteil eingesteckt (RAM, Karte) | satter Steck-Klick, rastet ein | 0,15 s | 3 | Mono | mittel | – |
| `pc_cable` | Kabel angesteckt | Stecker rastet ein | 0,1 s | 3 | Mono | leise | – |
| `pc_spray` | Druckluft oder Lack sprühen | Sprühdose zischt (Länge regelt das Spiel) | 0,6 s | 2 | Mono | leise | – |
| `pc_paste` | Wärmeleitpaste auftragen | zähe Paste aus der Spritze | 0,3 s | 1 | Mono | leise | – |
| `pc_wipe` | Reinigen mit Isopropanol | Tuch wischt über Metall | 0,4 s | 2 | Mono | leise | – |
| `pc_tape` | Klebeband (Paket) | Klebeband wird abgerollt | 0,5 s | 1 | Mono | leise | – |
| `pc_power-button` | Einschalter des PCs | satter Druckknopf | 50 ms | 1 | Mono | mittel | – |
| `pc_switch` | Netzteilschalter | Kippschalter mit kleinem Netzteil-Brummen | 0,1 s | 1 | Mono | mittel | – |
| `pc_post-beep` | POST-Piepton (Muster setzt das Spiel zusammen) | kurzer, echter Mainboard-Piepser | 0,15 s | 1 | Mono | mittel | – |
| `pc_boot` | Betriebssystem startet | kurzer, warmer, erfundener Startklang | 1,0 s | 1 | Stereo | mittel | – |
| `pc_os-error` | Fehlermeldung im Betriebssystem | kurzer, dumpfer Systemton | 0,4 s | 1 | Mono | mittel | – |
| `pc_cash` | Verkauf an der Kasse | Kassenschublade und heller Glockenton | 0,6 s | 1 | Mono | mittel | – |
| `pc_doorbell` | Kunde betritt den Laden | freundliche Ladentür-Glocke (zwei Töne) | 1,0 s | 1 | Stereo | mittel | – |
| `pc_success` | Auftrag erledigt | kurzer, zufriedener Jingle | 0,7 s | 1 | Stereo | mittel | – |
| `pc_fail` | Reparatur misslungen | kurzer, dumpfer Abwärts-Ton | 0,4 s | 1 | Mono | mittel | – |
| `pc_fan-low_loop` | PC läuft, Lüfter leise | leises Lüfterrauschen | 3,0 s | 1 | Mono | Loop | nahtlos |
| `pc_fan-mid_loop` | PC läuft, Lüfter mittel | hörbarer Lüfter mit Netzteil-Summen | 3,0 s | 1 | Mono | Loop | nahtlos |
| `pc_fan-high_loop` | PC heiss, Lüfter laut | lauter, hoher Lüfter | 3,0 s | 1 | Mono | Loop | nahtlos |
| `pc_garage_loop` | Raumklang Garage (neu) | ruhiger Raum, entfernter Verkehr, leises Summen | 20 s | 1 | Stereo | Loop | nahtlos |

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

1. Alle Dateien in **einem ZIP namens `13-your-own-pc-store.zip`** mit einem Ordner `13-your-own-pc-store/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`13-your-own-pc-store-teil1.zip`, `13-your-own-pc-store-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
