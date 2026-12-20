# Auftrag 00-spielwerk-shared-ui – Spielwerk: gemeinsame UI- und Online-Klänge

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

Spielwerk ist eine Webseite mit 13 eigenen Browserspielen (Rennspiele, Physik-Knobeleien, Volleyball,
Flipper, Simulationen, ein Online-Partyspiel). Die Seite ist dunkel (Nachtblau), mit Gelb als Hauptfarbe,
klaren Schriften und runden, glasartigen Knöpfen. Diese Klänge werden in **allen** Spielen für die
Bedienung benutzt: Menüs, Einstellungen, Dialoge, Meldungen, Erfolge und die Online-Funktionen (Raum,
Gegnersuche, Verbindung). Sie sind die akustische «Handschrift» von Spielwerk.

## Klangstil

Modern, präzise, hochwertig, freundlich – wie die Bedienklänge eines guten Betriebssystems oder einer
Spielkonsole, aber wärmer. Materialien: gedämpftes Glas, Hartholz, weiche Glöckchen, sanfte Synth-Töne.
Einheitliche Tonart-Familie (Dur, um C/G), damit Klänge, die direkt nacheinander kommen, zusammenpassen.
Die häufigen Klänge (Klick, Fokus, Regler) müssen auch nach hundertfacher Wiederholung angenehm bleiben:
kurz, weich, leise, ohne scharfe Höhen. Keine Comic-Effekte, kein Retro-8-Bit, keine Sprache.

## Klänge (26 Klänge, 31 Dateien)

| Datei (`.wav`) | Wofür (Auslöser im Spiel) | Klang | Länge | Var. | Kanäle | Pegel | Loop |
|---|---|---|---|---|---|---|---|
| `ui_click` | Knopf gedrückt (alle Menüs) | kurzer, weicher, hochwertiger Klick wie eine gedämpfte Glas- oder Hartholztaste; leicht hell, kein Plastikklappern, minimaler Ausklang | 40–70 ms | 3 | Mono | UI | – |
| `ui_hover` | Fokus wandert mit Pfeiltasten oder Controller (wird sparsam eingesetzt) | sehr leiser, heller Hauch-Tick, fast nur ein Gefühl; muss bei 10 Wiederholungen pro Sekunde angenehm sein | 25–40 ms | 2 | Mono | UI (6 dB leiser als ui_click) | – |
| `ui_confirm` | Auswahl bestätigt, gespeichert | zwei kurze aufsteigende Töne (Quarte), weich, glockig-gläsern, freundlich | 150–200 ms | 1 | Mono | UI | – |
| `ui_back` | zurück, schliessen, abbrechen | Gegenstück zu ui_confirm: zwei Töne absteigend, etwas dunkler, nicht traurig | 120–180 ms | 1 | Mono | UI | – |
| `ui_toggle-on` | Umschalter eingeschaltet | kleiner mechanischer Klick mit kurzem hellem Ton nach oben | 60–90 ms | 1 | Mono | UI | – |
| `ui_toggle-off` | Umschalter ausgeschaltet | Gegenstück: Klick mit kurzem Ton nach unten, etwas tiefer | 60–90 ms | 1 | Mono | UI | – |
| `ui_slider-tick` | Schieberegler rastet auf einen Wert ein | winziger, trockener Tick, leiser als ui_click | 15–25 ms | 2 | Mono | UI | – |
| `ui_tab` | Registerkarte gewechselt | leises kurzes Wischen mit weichem Klick am Ende | 80–120 ms | 1 | Mono | UI | – |
| `ui_error` | Aktion nicht möglich, Fehler | zwei kurze, tiefe, weiche Summer-Töne; nicht schrill, nicht strafend, klar als «nein» erkennbar | 200–300 ms | 1 | Mono | leise | – |
| `ui_notify` | Hinweis, neue Nachricht, kurze Meldung | sanfter Zweiklang aufwärts wie eine dezente Benachrichtigung, klar und kurz | 250–350 ms | 1 | Mono | leise | – |
| `ui_dialog-open` | Dialogfenster erscheint | weiches, kurzes Aufploppen mit etwas Luft, leicht aufwärts | 120–180 ms | 1 | Mono | UI | – |
| `ui_dialog-close` | Dialogfenster schliesst | Gegenstück zu ui_dialog-open, abwärts, kürzer | 100–150 ms | 1 | Mono | UI | – |
| `ui_whoosh` | Wechsel zu einem anderen Bildschirm | sehr kurzer, leiser Luftzug, der von links nach rechts zieht | 180–250 ms | 1 | Stereo | UI | – |
| `ui_achievement` | Erfolg (Auszeichnung) erreicht | funkelnder, hochwertiger Erfolgsklang: drei aufsteigende glockige Töne mit feinem Glitzer, festlich, aber kurz | 0,9–1,2 s | 1 | Stereo | mittel | – |
| `ui_unlock` | etwas Neues freigeschaltet (Farbe, Auto, Level) | kleines Schloss-Klicken, dann ein heller Glanz-Ton | 0,5–0,7 s | 1 | Mono | mittel | – |
| `ui_levelup` | Spieler steigt eine Stufe auf | kurzer, kräftiger Aufstiegs-Jingle: schnelles Arpeggio nach oben, warmer Schlussakkord | 1,0–1,4 s | 1 | Stereo | mittel | – |
| `ui_reward` | Münzen oder Belohnung erhalten | zwei bis drei helle Münzen klimpern auf einen kleinen Stapel; angenehm, nicht blechern | 0,4–0,6 s | 2 | Mono | mittel | – |
| `ui_purchase` | Kauf bestätigt | moderner Kassenklang: kurzer Druckknopf, dann ein heller «Ding» | 0,4–0,6 s | 1 | Mono | mittel | – |
| `ui_countdown-tick` | Countdown 3 · 2 · 1 (Spiele ohne eigenen Countdown) | kurzer, klarer, holziger Tick mit Ton, mittelhoch | 80–120 ms | 1 | Mono | mittel | – |
| `ui_countdown-go` | «Los!» nach dem Countdown | hellerer, längerer Startton mit kleinem Aufwärts-Whoosh, energisch | 0,4–0,6 s | 1 | Mono | mittel | – |
| `ui_player-join` | jemand betritt den Online-Raum | fröhliches «Plopp» mit kleinem aufsteigendem Glöckchen, einladend | 250–350 ms | 1 | Mono | leise | – |
| `ui_player-leave` | jemand verlässt den Online-Raum | Gegenstück: absteigend und leiser, neutral, nicht traurig | 200–300 ms | 1 | Mono | leise | – |
| `ui_match-found` | die Gegnersuche hat jemanden gefunden | kurzer, spannender Fund-Akzent: zwei schnelle Pulse, dann ein heller Akkord | 0,6–0,8 s | 1 | Stereo | mittel | – |
| `ui_net-lost` | Verbindung zum Gegner unterbrochen (es läuft ein Countdown bis 15 s) | zwei gedämpfte, absteigende Töne mit leichtem Funk-Rauschen; ernst, aber nicht alarmierend | 0,5–0,7 s | 1 | Mono | mittel | – |
| `ui_net-back` | Verbindung ist wieder da | zwei aufsteigende, klare Töne, erleichtert | 0,4–0,5 s | 1 | Mono | mittel | – |
| `ui_forfeit-win` | Sieg, weil der Gegner das Match verlassen hat («Du hast gewonnen! Dein Gegner hat das Match verlassen.») | kurzer Sieges-Jingle: positiv, aber zurückhaltender als ein echter Matchsieg, ohne Spott; drei Töne aufwärts und ein sanfter Akkord | 1,2–1,6 s | 1 | Stereo | mittel | – |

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

1. Alle Dateien in **einem ZIP namens `00-spielwerk-shared-ui.zip`** mit einem Ordner `00-spielwerk-shared-ui/` darin.
2. Im Ordner eine Datei **`manifest.csv`** (Trennzeichen Semikolon) mit den Spalten
   `datei;dauer_s;kanaele;loop;lufs;peak_dbtp;beschreibung` – eine Zeile pro Datei.
3. Ein **kurzer Bericht** im Chat: was fertig ist, was fehlt oder schwächer gelungen ist (ehrlich), und wie
   du die Klänge erzeugt hast.
4. Gefährdet die Menge die Qualität, liefere lieber in zwei Teilen (`00-spielwerk-shared-ui-teil1.zip`, `00-spielwerk-shared-ui-teil2.zip`)
   und sag, was noch kommt – Qualität geht vor Vollständigkeit in einem Durchgang.
