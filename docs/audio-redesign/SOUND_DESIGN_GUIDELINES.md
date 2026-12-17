# Sounddesign-Richtlinien für Spielwerk

Diese Richtlinien gelten für alle neuen Klänge, die mit ChatGPT 6.3 Astra erzeugt werden
(Aufträge in [`prompts/`](prompts/)), und für ihre spätere Integration. Sie sind aus dem heutigen Stand
abgeleitet (alle Klänge werden heute im Browser per Web Audio erzeugt, siehe
[AUDIO_INVENTORY.md](AUDIO_INVENTORY.md)).

## 1. Grundsatz

- **Gemeinsam, wo es um Bedienung geht:** Knöpfe, Bestätigen, Zurück, Umschalter, Fehler, Hinweise,
  Dialoge, Erfolge, Stufenaufstieg und die Online-Meldungen klingen in allen Spielen gleich
  ([00-spielwerk-shared-ui](prompts/00-spielwerk-shared-ui.md)). So fühlt sich jedes Spiel als Teil von
  Spielwerk an, und gemeinsame Klänge werden nur einmal geladen.
- **Eigen, wo es um das Spiel geht:** Alles, was im Spiel passiert (Ball, Motor, Seil, Brücke, Flipper,
  Waffen …), hat den Charakter des jeweiligen Spiels.
- **Nie nervig:** Klänge, die oft kommen (Klick, Schritt, Treffer, Tick), sind kurz, weich, leise und
  haben Varianten. Laute, lange Klänge nur für seltene, wichtige Momente.
- **Echt erzeugt:** Alle Dateien werden neu erzeugt; keine Samples aus anderen Spielen, Filmen, Marken,
  keine bekannten Melodien, keine Sprache und kein Gesang (ausser ausdrücklich verlangt). Siehe auch die
  Vorgabe des Betreibers: keine KI-generierten **Bilder** im Endprodukt – für Klänge hat der Betreiber
  ausdrücklich Astra gewählt.

## 2. Charakter je Spiel

| Spiel | Charakter | Farbe im Klang |
|---|---|---|
| Spielwerk (gemeinsam) | modern, präzise, hochwertig, freundlich | weiche Glas-/Holz-Klicks, klare Zweiklänge, kurze Ausklänge |
| PolyRush | futuristisch, elektronisch, schnell | Synth-Pulse, gefilterte Swooshes, saubere digitale Signale |
| Wabbelball | verspielt, physisch, sommerlich | gummiartige Wabbel, Sand, Ball-Plopp, Pfiff, Möwen und Wellen |
| Overdrive X | kraftvoll, dynamisch, laut | Motoren, Turbo, Reifen, Nitro-Druck, Metall, Explosionen |
| Rope Physics | physikalisch nachvollziehbar, angenehm, ruhig | Seil, Holz, Glas, Federn, sanfte Glocken |
| Bridge Engineer | mechanisch, technisch | Stahl, Holz, Bolzen, Hydraulik, Knarren, Einsturz |
| Pinball Arcade | lebendig, arcade-typisch | echte Flipper-Mechanik plus funkelnde Arcade-Jingles |
| Meme Area | humorvoll, modern, sozial | freche Plopps, Stempel, Münzen, «Womp», Party |
| Aircraft Assembly | technisch, luftig | Werkzeug, Propeller, Wind, Cockpit-Signale |
| Factory Tycoon | industriell, belohnend | Maschinen, Förderband, Kasse, Forschungs-Glocken |
| Firnwache | kalt, hart, taktisch | Waffen, Roboter, Wind auf 2970 m, Pistenraupe |
| Flaggenquiz | ruhig, lernfreundlich | sanfte, klare Richtig-/Falsch-Signale |
| Höhenrausch | alpin, leicht, verspielt | Murmeltier-Sprünge, Kuhglocken, Wind, Alphorn |
| Your Own PC Store | gemütliche Werkstatt | Schrauben, Klicks, Lüfter, Kasse, Türglocke, Radio |

## 3. Technische Vorgaben (Ausgangsdateien von Astra)

| Punkt | Vorgabe |
|---|---|
| Format | WAV (PCM), 48 kHz, 24 Bit (16 Bit zulässig) |
| Kanäle | Mono für Effekte; Stereo nur für Atmosphären, Musik und ausdrücklich genannte Effekte |
| Anfang | Klang beginnt sofort (höchstens 5 ms Stille), ohne Klicken |
| Ende | Ausklang bis zur Stille, die letzten 5–10 ms ausgeblendet, keine abgeschnittene Hall-Fahne |
| Loops | nahtlos (Ende passt sample-genau an den Anfang), ohne Ein- und Ausblenden, Länge wie angegeben |
| Spitze | höchstens −1 dBTP, kein Clipping |
| Störungen | kein Rauschen, Brummen, Knacken, keine Hall-Reste anderer Klänge |
| Varianten | gleiche Funktion, leicht verschieden (Tonhöhe ±5–10 %, Klangfarbe, Timing), gleich laut |
| Namen | exakt wie im Auftrag, Kleinbuchstaben, `präfix_name[_nn].wav`, Loops enden auf `_loop` |
| Lieferung | ein ZIP je Auftrag mit Ordner und `manifest.csv` (siehe Aufträge) |

### Pegelklassen

Für kurze Klänge sagt die integrierte Lautheit wenig; massgebend sind Spitze und Momentan-Lautheit
(LUFS-M, 400 ms Fenster).

| Klasse | Wofür | Spitze | Momentan-Lautheit |
|---|---|---|---|
| UI | Klick, Navigation, Umschalter | −12 dBFS | um −26 LUFS-M |
| leise | häufige Spielklänge (Schritte, kleine Treffer) | −9 dBFS | um −22 LUFS-M |
| mittel | normale Spielereignisse | −6 dBFS | um −18 LUFS-M |
| laut | seltene, wichtige Momente (Explosion, Sieg) | −1 dBTP | um −13 LUFS-M |
| Loop/Atmo | Motoren, Wind, Brummen, Umgebung | −3 dBFS | um −22 LUFS-I |
| Musik | Hintergrundmusik | −1 dBTP | um −18 LUFS-I |

## 4. Im Spiel (Integration)

- **Format im Repository:** MP3 (LAME, VBR um 160 kbit/s, 48 kHz) für alle Effekte und Loops; das
  spielt jeder Browser (Chrome, Edge, Firefox, Safari auf Mac, iPhone und iPad). Loop-Punkte werden nach
  dem Dekodieren gemessen und in einem Manifest gespeichert, damit MP3-Vorlauf keine Lücke erzeugt.
  Die WAV-Ausgangsdateien bleiben ausserhalb des Repositorys.
- **Laden:** gemeinsame UI-Klänge einmal für die Seite, Spielklänge beim Start des Spiels, Musik erst
  bei Bedarf (gestreamt oder nachgeladen). Bis eine Datei geladen ist (oder wenn sie fehlt), spielt der
  heutige synthetische Klang – nichts wird stumm.
- **Latenz:** kurze Effekte als dekodierte AudioBuffer (Web Audio), nicht über `<audio>`.
- **Lautstärke:** jede Datei hat einen Grundpegel im Manifest; die Regler der Spiele (Gesamt, Effekte,
  UI, Musik) wirken wie heute.
- **Autoplay:** Ton startet erst nach der ersten Berührung oder Taste (wie heute).
- **Wiederholung:** Varianten im Wechsel (nie zweimal dieselbe hintereinander), dazu ±3 % Tonhöhe;
  höchstens 3–6 gleichzeitige Stimmen pro Klang, damit nichts übersteuert.
- **Freigabe:** beim Verlassen eines Spiels werden laufende Loops gestoppt und Buffer freigegeben.

## 5. Abnahme (Qualitätsprüfung nach der Lieferung)

1. Dateinamen und Anzahl gegen den Auftrag prüfen.
2. Format, Kanäle, Spitze und Lautheit messen (ffmpeg `ebur128`/`astats`).
3. Anfang und Ende auf Klicken prüfen, Loops auf Nahtstellen (Wiedergabe in Schleife, Spektrum).
4. Im Spiel anhören: passt der Klang zum Bild, ist er bei häufiger Wiederholung angenehm, übertönt er
   nichts Wichtiges?
5. Erst danach den synthetischen Klang durch die Datei ersetzen.
