# Meme Area: Vorschläge für Soundeffekte und Musik

> **Seit 2026-12-16 ersetzt:** Die Klänge aller Spiele werden gemeinsam neu gestaltet. Für Meme Area gelten
> jetzt die Astra-Aufträge [07-meme-area](audio-redesign/prompts/07-meme-area.md) (Effekte) und
> [M4-musik-weitere-spiele](audio-redesign/prompts/M4-musik-weitere-spiele.md) (Musik), Übersicht in
> [audio-redesign/README.md](audio-redesign/README.md). Sie decken dieselben Ereignisse ab; die
> Beschreibungen unten bleiben als Hintergrund stehen.

Meme Area braucht keine Audiodateien: Alle Klänge entstehen im Browser (WebAudio, `games/memearea/audio.js`),
lizenzfrei, ohne Ladezeit. Wer trotzdem eigene, aufwendigere Klänge möchte, kann sie mit einem
Audio-Modell erzeugen lassen. Die folgenden Beschreibungen sind dafür gedacht; sie passen zum Stil des Spiels
(knallige Partyspiel-Optik, Lime-Grün und Pink auf Dunkelviolett, frech, nie nervig).

**Allgemein für jeden Klang:** «Kurzer Soundeffekt für ein buntes Online-Partyspiel über Memes. Sauber,
trocken, ohne Hall-Fahne, keine Sprache, kein Gesang, keine bekannten Melodien. 48 kHz, Mono reicht,
Lautheit etwa −16 LUFS, Anfang und Ende ohne Klicken, ohne Stille vorne und hinten.»

| Name im Code | Wann | Beschreibung für das Modell | Länge |
|---|---|---|---|
| `click` | Knopf im Menü | Sehr kurzer, weicher Plastik-Klick, leicht hell, wie ein hochwertiger Spielzeugknopf | 40–60 ms |
| `open` | Dialog öffnet | Zwei aufsteigende, glockige Töne (Quinte), freundlich, luftig | 150 ms |
| `join` | jemand tritt bei | Fröhliches «Plopp» mit kleinem aufsteigendem Glockenschlag, einladend | 300 ms |
| `leave` | jemand geht | Wie `join`, aber absteigend und leiser, nicht traurig | 250 ms |
| `tick` | Countdown (3, 2, 1) | Trockener, holziger Tick, mittlere Höhe | 40 ms |
| `tickLast` | letzte Sekunden | Hellerer, etwas lauterer Tick mit winzigem Glöckchen | 60 ms |
| `go` | Runde beginnt | Kurzer «Whoosh» nach oben, dann ein kräftiger Synth-Akkord (Dur), energiegeladen | 500 ms |
| `reroll` | neue Vorlage | Würfel- bzw. Spielautomat-Rattern, schnell aufsteigende Töne, endet mit kleinem «Zing» | 350 ms |
| `submit` | Meme abgegeben | Stempel-Schlag («Tschack») mit hellem Glanz-Ton danach, zufriedenstellend | 500 ms |
| `voteUp` | ▲ | Aufsteigender, federnder «Bwoing»-Ton, positiv | 200 ms |
| `voteDown` | ▼ | Absteigender, leicht schräger «Womp», humorvoll, nicht gemein | 250 ms |
| `voteMeh` | neutral | Kurzer, neutraler «Blip» | 80 ms |
| `buddy` | Meme Buddy | Funkelnde, schnelle Glöckchen-Kaskade (vier Töne aufwärts) mit Glitzer | 350 ms |
| `gain` | Punkte gewonnen | Zwei kurze Münz-Töne (wie Arcade-Münze), aufwärts | 350 ms |
| `loss` | Punkte verloren | Absteigender Posaunen-artiger Synth-«Wah», komisch, nicht dramatisch | 500 ms |
| `reveal` | Memes werden aufgedeckt | Rauschen, das wie ein Vorhang nach oben aufgeht | 600 ms |
| `roundEnd` | Ergebnis der Runde | Kurzes Arpeggio in Dur (vier Töne), Marimba oder Glockenspiel | 600 ms |
| `gameEnd` | Endergebnis | Trommelwirbel (0,7 s), danach ein breiter Synth-Akkord | 1,6 s |
| `win` | du hast gewonnen | Kurze Fanfare im 8-Bit-Stil, dann funkelnder Schlussakkord, triumphierend | 1,8 s |
| `error` | Fehler | Zwei tiefe, kurze Summer-Töne, nicht schrill | 300 ms |
| `notify` | Hinweis | Zweiklang aufwärts, sanft | 300 ms |
| `react` | Emoji-Reaktion | Winziger «Pop» wie eine platzende Seifenblase, leise | 60 ms |

**Musik (optional, Schleifen):** «Instrumentale Hintergrundmusik für ein Party-Meme-Spiel, verspielt und
leicht schräg, Lo-fi-Hip-Hop trifft Chiptune, 100–110 BPM, nahtlos loopbar, 60–90 Sekunden, ohne Gesang,
ohne Samples bekannter Songs, unaufdringlich unter Sprache und Soundeffekten.» Drei Stimmungen, wie im Code:
`menu` (entspannt), `create` (konzentriert, mit leichtem Ticken im Hintergrund), `vote` (etwas schneller,
spannender).

**Einbauen:** Die Dateien als `.ogg` oder `.mp3` nach `games/memearea/sfx/` legen und in `audio.js` beim
jeweiligen `case` statt der Synthese abspielen. Die Nutzungsrechte müssen das öffentliche Ausliefern erlauben
(z. B. eigene Erzeugung mit einem Dienst, dessen Bedingungen das zulassen; Quelle in dieser Datei festhalten).
Kostenpflichtige Dienste nur nach eigener Entscheidung.
