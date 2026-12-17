# Audioinventur aller Spiele

Stand: 2026-12-16, erhoben aus dem Quellcode (Branch `feature/spielwerk-quality-overhaul`).

**Ausgangslage:** Im Repository gibt es **keine einzige Audiodatei**. Alle Klänge aller 13 Spiele werden zur
Laufzeit mit der Web Audio API erzeugt (Oszillatoren, gefiltertes Rauschen, Hüllkurven, teils ganze
Musik-Sequenzer). Das ist lizenzfrei und lädt nichts, klingt aber oft dünn und synthetisch, gleicht sich
zwischen den Spielen (derselbe Dreieck-Klick um 880 Hz in vier Spielen) und hat keine gemeinsamen
Pegel. Erfasst sind 303 Klang-Einträge (Effekte, Loops, Musik-Funktionen).

Spalten: **Klang** = Name im Code · **Stelle** = Datei:Zeile · **Auslöser** · **heute** = Klangcharakter der
Synthese · **Dauer** (ca.) · **Pegel** (relativ, aus dem Code) · **W/V/L** = Wiederholung (h = häufig,
g = gelegentlich, s = selten) / Varianten heute / Loop · **Neu** = Datei aus welchem Astra-Auftrag, Anzahl
Varianten · **Hinweis** = Probleme und Verbesserung.

Allgemeine Befunde (gelten überall, werden in den Tabellen nicht wiederholt):
- Klänge sind synthetisch und eher dünn; physische Ereignisse (Holz, Metall, Sand, Motor) klingen nicht
  nach Material.
- Varianten entstehen nur über zufällige Tonhöhe (z. B. ±10 %); echte Abwechslung fehlt.
- Kein gemeinsamer Pegel: UI-Klicks liegen je nach Spiel zwischen 0,05 und 0,18 (relativ).
- Viele UI-Klänge sind in mehreren Spielen fast gleich (Klick, Fehler-Doppelton, Münze, Erfolg-Arpeggio)
  → gemeinsame Bibliothek (Auftrag 00).
- Hover-Klänge gibt es nirgends; Fokus-Bewegung hat nur Wabbelball (`ui-move`).
- Online-Ereignisse (Verbindung weg, wieder da, Gegner hat verlassen) haben keine eigenen Klänge.

---

## Gemeinsam (Spielwerk) – neu

| Klang | Zweck | Ersetzt heute |
|---|---|---|
| `ui_click` (3 Var.) | Knopf gedrückt | `click`/`ui`/`ui-ok` in 10 Spielen |
| `ui_hover` (2) | Fokus bewegt (Tastatur, Controller), sparsam | Wabbelball `ui-move`, Overdrive `tick` |
| `ui_confirm` | bestätigen, Auswahl übernommen | Wabbelball `ui-ok`, Overdrive `ok` |
| `ui_back` | zurück, schliessen, abbrechen | Wabbelball `ui-back`, Overdrive `back` |
| `ui_toggle-on` / `ui_toggle-off` | Umschalter | Wabbelball `ui-toggle`, Rope `click(on)` |
| `ui_slider-tick` | Schieberegler-Raster | – (neu) |
| `ui_tab` | Registerkarte wechseln | – (neu) |
| `ui_error` | Fehler, nicht möglich | `error` in 7 Spielen |
| `ui_notify` | Hinweis, Nachricht | Meme Area `notify`, PC Store `notify` |
| `ui_dialog-open` / `ui_dialog-close` | Dialog | Meme Area `open` |
| `ui_whoosh` | Bildschirmwechsel | – (neu) |
| `ui_achievement` | Erfolg erreicht | Wabbelball `achievement`, Pinball/Rope Erfolge |
| `ui_unlock` | etwas freigeschaltet | Wabbelball `unlock` (heute ungenutzt) |
| `ui_levelup` | Stufe aufgestiegen | Wabbelball `levelup`, Overdrive `level` |
| `ui_reward` | Münzen, Belohnung | Aircraft/Factory `coin`, PC Store `cash` |
| `ui_purchase` | Kauf bestätigt | Overdrive `buy` |
| `ui_countdown-tick` / `ui_countdown-go` | 3·2·1·Los (wo ein Spiel keinen eigenen hat) | – |
| `ui_player-join` / `ui_player-leave` | jemand kommt / geht (online) | Meme Area `join`/`leave` |
| `ui_match-found` | Gegner gefunden | – (neu) |
| `ui_net-lost` / `ui_net-back` | Verbindung unterbrochen / wieder da | – (neu) |
| `ui_forfeit-win` | «Du hast gewonnen! Dein Gegner hat das Match verlassen.» | Wabbelball `matchWin` |

---

## PolyRush (`games/polyrush/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `engine(st)` | :112 (Aufbau :69) | jedes Bild, Drehzahl/Gas | verzerrte Oszillatoren, Tiefpass folgt dem Tempo | Loop | mittel | h/–/Loop | 01: 4 Drehzahl-Loops + Gas/Leerlauf | wirkt «Synth», kein Lastwechsel |
| `hit(s)` | :175 | Wandkontakt | Rauschstoss + tiefer Dreieckston | 0,22 s | nach Tempo | g/Tonhöhe/– | 01: 3 Var. | |
| `land(s)` | :176 | Landung nach Sprung | tiefer Sinus-Fall + Rauschen | 0,25 s | nach Tempo | g/–/– | 01: 3 Var. | |
| `jump()` | :177 | Absprung von Rampe | Dreieck-Glissando aufwärts | 0,35 s | mittel | g/–/– | 01: 2 Var. | |
| `boost()` | :178 | Boost-Feld | Bandpass-Rauschen | 0,5 s | mittel | g/–/– | 01: 2 Var. | zu leise und dünn für ein «Boost» |
| `cp()` | :179 | Checkpoint | zwei helle Sinustöne | 0,4 s | mittel | g/–/– | 01 | |
| `fail()` | :180 | Neustart/Fehler | Rechteck abwärts | 0,3 s | leise | s/–/– | 01 | |
| `respawn()` | :181 | zurück zum Checkpoint | Dreieck aufwärts | 0,18 s | leise | g/–/– | 01 | |
| `click()` | :182 | Menü | heller Dreieck-Klick | 0,05 s | UI | h/–/– | 00 `ui_click` | gemeinsam |
| `finish(medal)` | :183 | Ziel | 4-Ton-Arpeggio Rechteck | 0,8 s | mittel | s/–/– | 01: je Medaille | Medaillen klingen gleich |
| Musik `setupMusic` | :189 | Menü, Rennen | Sequenzer (`menu`, `race`) | Loop | Musik | –/–/Loop | M4 | |
| fehlt | – | 3·2·1·Los, Reifen/Untergrund, Wallride, Bestzeit | – | – | – | – | 01 | Countdown und Untergrund fehlen |

## Wabbelball (`games/wabbelball/audio/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `jump` | :104 | Figur springt | Sinus 190→470 Hz + Hauch | 0,14 s | 0,18 | h/±10 %/– | 02: 4 Var. | |
| `land` | :108 | Figur landet | tiefer Sinus + Sand | 0,16 s | 0,32×v | h/±10 %/– | 02: 4 | |
| `hit` | :112 | Ballberührung (Tonhöhe steigt mit 1., 2., 3. Berührung) | Sinus-Plopp | 0,15 s | 0,55–1 | h/Tonhöhe je Berührung/– | 02: 3 Berührungsstufen × 3 Var. | gutes Konzept, beibehalten |
| `smash` | :120 | Schmetterball | tiefer Schlag + Dreieck | 0,24 s | 0,5 | g/±6 %/– | 02: 3 | |
| `sand` | :125 | Ball im Sand | Rauschen + tiefer Sinus | 0,32 s | 0,26 | g/±20 %/– | 02: 3 | |
| `wall` | :129 | Ball an Seitennetz/Wand | Bandpass-Rauschen | 0,28 s | 0,16 | g/–/– | 02: 2 | |
| `net` | :133 | Ball ins Netz | Rauschen + Dreieck | 0,3 s | 0,2 | g/±5 %/– | 02: 2 | |
| `netTop` | :137 | Netzkante | zwei Sinus «Ping» | 0,35 s | 0,16 | s/±4 %/– | 02: 2 | |
| `whistle` | :142 | erster Aufschlag | Sinus 2350 Hz mit Vibrato | 0,42 s | 0,12 | s/–/– | 02 | sollte nach Trillerpfeife klingen |
| `count` | :148 | Countdown 3·2·1 | Sinus 620/930 Hz | 0,14 s | 0,14 | s/–/– | 02 | |
| `point` | :149 | Punkt (gut/schlecht/neutral) | 2–3 Töne | 0,4 s | 0,16 | g/3 Fassungen/– | 02: gut, schlecht | |
| `sideout` | :153 | Aufschlagwechsel | 2 Töne | 0,2 s | 0,12 | g/–/– | 02 | |
| `setWin` | :154 | Satzende (gut/schlecht) | Arpeggio | 0,6 s | 0,16 | s/2/– | 02 | |
| `matchWin` | :155 | Matchsieg | Arpeggio + Akkord | 1 s | 0,17 | s/–/– | 02 | |
| `matchLose` | :159 | Niederlage | absteigend | 0,9 s | 0,13 | s/–/– | 02 | |
| `ui-move` | :160 | Fokus bewegt | sehr kurzer Sinus | 0,035 s | 0,05 | h/±3 %/– | 00 `ui_hover` | |
| `ui-ok` / `ui-back` / `ui-toggle` | :161–163 | Menü | Zweiklänge | 0,1 s | 0,06–0,09 | h/–/– | 00 | gemeinsam |
| `unlock` | :164 | – | Arpeggio | 0,4 s | 0,09 | – | 00 `ui_unlock` | **heute nie ausgelöst** |
| `achievement` / `levelup` | :165/:169 | Erfolg, Stufe | Arpeggio | 0,6 s | 0,1–0,13 | s/–/– | 00 | gemeinsam |
| `error` | :170 | Fehler | Rechteck 150 Hz | 0,16 s | 0,05 | s/–/– | 00 | |
| `ambience(id)` | :176 | Strand je Karte (6) | gefiltertes Rauschen für Brandung und Wind, dazu Möwen (Tropen: Vögel, Nacht: Grillen) | Loop | Atmo | –/je Strand/Loop | 02: 6 Strand-Loops + Einzelklänge (Möwe, Vogel, Grille) | wirkt künstlich |

## Overdrive X (`games/overdrive/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `engine(profil)` | :48, Klasse `EngineVoice` :133 | jedes Auto, 8 Profile (`v8` 11 Autos, `v10` 5, `v12` 11, `w16` 2, `i4t` 7, `v6t` 9, `f6` 4, `ev` 11) | additive Synthese mit Zylinderzahl, Gängen, Turbo | Loop | Motor | –/8 Profile/Loop | 03b: je Profil Drehzahl-Loops (an/aus Last) | Kern des Spiels, grösste Einzelaufgabe |
| `nitro` / `perfect` / `shockwave` | :65–67 | Nitro, perfekter Nitro, Schockwelle | Rauschen + Sinus | 0,6–1,3 s | 0,55–1 | g/–/– | 03 | |
| `crash` / `knock` / `thump` | :68–70 | Unfall, Knockdown, Stoss | Rauschen + Klirren | 0,3–1,2 s | laut | g/zufällig/– | 03: 3 Var. | `thump` **nie ausgelöst** |
| `hit` / `break` / `land` | :71–73 | Wand, Objekt zerbricht, Landung | Rauschen + Rechteck | 0,3 s | mittel | h/–/– | 03: je 3 | |
| `whoosh` / `near` / `roll` | :74, :86, :87 | Rampe, knapp vorbei, Barrel Roll | gefiltertes Rauschen | 0,35–0,8 s | mittel | g/–/– | 03 | |
| `spikes` | :75 | Nagelband | hohes Rauschen | 0,9 s | mittel | s/–/– | 03 | |
| `count` / `go` / `tick` | :76–78 | Start, Menü-Tick | Rechteck-Pieps | 0,05–0,5 s | mittel | g/–/– | 03 Startampel, 00 `ui_hover` | |
| `ok` / `back` / `error` / `buy` | :79–82 | Menü, Kauf | Dreieck-Zweiklänge | 0,14–0,5 s | UI | h/–/– | 00 | |
| `reveal` / `level` / `star` | :83–85 | Kartenpack, Level, Stern | Arpeggios | 0,5–1,4 s | mittel | s/selten (rar)/– | 03 `reveal`, 00 `ui_levelup` | |
| `explode` / `infect` | :88/:89 | Eliminiert, Infiziert | tiefes Rauschen / Sägezahn | 0,8–1,6 s | laut | s/–/– | 03 | |
| `loop('tyre'/'wind'/'scrape'/'siren')` | :95 | Reifen, Fahrtwind, Schleifen, Polizei | Rausch-Loops | Loop | Atmo | –/–/Loop | 03 | Sirene sehr synthetisch |
| `music(style)` | :119, Klasse `Music` | Menü + 8 Schauplätze | Sequenzer (Kick, Snare, Bass, Pad, Lead, Ducking) | Loop | Musik | –/je Ort/Loop | M2 | |

## Rope Physics (`games/rope/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `cut(tension)` | :78 | Seil geschnitten (Spannung färbt) | Bandpass-Rauschen | 0,14 s | 0,35 | h/Spannung/– | 05: 2 Spannungen × 3 Var. | |
| `swish()` | :84 | Wischen durch die Luft | leises Rauschen | 0,09 s | 0,06 | h/–/– | 05: 3 | |
| `hit(v, a, b)` | :85 | Aufprall (Material je Paar) | Ton nach Material | 0,1–0,3 s | nach Tempo | h/Material/– | 05: Holz, Metall, Stein, Glas, Gummi × 2 | |
| `star(n)` | :95 | Stern eingesammelt (1–3) | Dreieck-Arpeggio, steigt | 0,35 s | 0,16 | g/3 Stufen/– | 05: 3 | |
| `win(stars)` / `lose()` | :100/:106 | Ziel erreicht / verloren | Arpeggio / fallend | 0,6–1 s | mittel | s/–/– | 05 | |
| `pop()` | :107 | Ballon platzt | Hochpass-Knall | 0,12 s | 0,45 | g/–/– | 05: 2 | |
| `click(on)` / `ui()` | :108/:109 | Schalter, Menü | Klick | 0,05 s | UI | h/an-aus/– | 05 Schalter (mechanisch), 00 Menü | |
| `attach()` / `shatter()` / `whoosh()` / `spring()` / `ring(ok)` | :110–114 | Haken, Glas, Gebläse/Portal, Feder, Ring | gemischt | 0,1–0,35 s | mittel | g/–/– | 05 | |
| `loop(id, kind)` | :117 | laufende Maschinen: Gebläse (`fan`), Schwerkraftfeld (`gzone`), Magnet (`magnet`), sonst allgemeines Summen | Rauschen/Summen | Loop | Atmo | –/je Art/Loop | 05: 4 Loops | |
| `music(world)` | :145 | 5 Welten | Pad, Bass, Pluck | Loop | Musik | –/je Welt/Loop | M3 | |

## Bridge Engineer (`games/bridge/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `click` / `tool` / `undo` | :57/:58/:71 | Menü, Werkzeug, Rückgängig | Dreieck-Klick | 0,05 s | UI | h/–/– | 00 + 04 `tool` | |
| `place(material)` | :59 | Stab gesetzt (Holz, Stahl, Seil, Beton, Fahrbahn, Hydraulik) | je Material | 0,1 s | mittel | h/Material/– | 04: 6 Materialien × 2 | |
| `move` / `remove` / `joint` / `lock` | :67–69, :85 | verschieben, löschen, Gelenk, Klappbrücke | Rauschen/Metall | 0,06–0,25 s | mittel | h/–/– | 04 | |
| `error` | :70 | ungültig | Doppel-Rechteck | 0,2 s | leise | g/–/– | 00 | |
| `start` | :72 | Test startet | Dreiklang | 0,3 s | mittel | g/–/– | 04 | |
| `creak(last)` | :73 | Bauteil unter Last | Rauschen mit Resonanz | 0,25–0,55 s | nach Last | h/zufällig/– | 04: 4 Holz + 4 Stahl | wichtig für Spannung |
| `break(material)` | :74 | Bauteil bricht | Knall + Splittern | 0,4 s | laut | g/Material/– | 04: Holz, Stahl, Seil, Beton | |
| `collapse` / `impact` / `splash` | :81–83 | Einsturz, Aufprall, Wasser | tiefes Rauschen | 0,3–1,8 s | laut | s/–/– | 04 | |
| `horn` / `arrive` | :84/:86 | Schiff, Fahrzeug im Ziel | Sägezahn / Zweiklang | 1,3 s / 0,2 s | mittel | s/–/– | 04 | |
| `success` / `star` / `fail` | :87–89 | Level geschafft, Stern, gescheitert | Arpeggios | 0,4–0,8 s | mittel | s/–/– | 04 | |
| `engine(id, kind)` | :95 | Fahrzeuge (8 Arten) | Oszillator-Brummen | Loop | Atmo | –/je Art/Loop | 04: Auto, Bus, Lastwagen, Schwertransport | |
| `hydraulics(level)` | :133 | Hydraulikzylinder | Summen | Loop | Atmo | –/–/Loop | 04 | |

## Pinball Arcade (`games/pinball/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `flipper` / `flipperUp` / `flipperDead` / `flipperHit` | :94–97 | Flipper hoch/runter/gehalten/trifft Kugel | Rausch-Klack + Ton | 0,03–0,07 s | mittel | h/–/– | 06: je 3 | sollte mechanisch klingen |
| `bumper` / `sling` / `rubber` / `metal` / `ballBall` / `wood` / `plastic` | :98–104 | Kontakte | kurze Rausch-/Ton-Kombis | 0,02–0,09 s | nach Tempo | h/–/– | 06: je 3 | |
| `gate` / `target` / `drop` / `rollover` / `spinner` | :105–109 | Spielfeld-Elemente | kurze Töne | 0,02–0,1 s | leise–mittel | h/zufällig/– | 06 | |
| `launch` / `rampStart` / `ramp` / `rampFail` / `rampDrop` | :110–114 | Abschuss, Rampe | Rauschen, Arpeggio | 0,1–0,4 s | mittel | g/–/– | 06 | |
| `saucer` / `eject` / `kickback` / `kickbackFire` / `drain` / `outlane` | :115–120 | Mulde, Auswurf, Kickback, Kugel verloren | tief | 0,1–0,5 s | mittel | g/–/– | 06 | |
| `ballSave` / `nudge` / `warn` / `tilt` | :121–124 | Ball Save, Anstossen, Warnung, Tilt | Arpeggio / Rumpeln / Doppelton | 0,1–1,2 s | mittel | s/–/– | 06b | |
| `skill` / `combo` / `mult` / `lit` / `mission` / `multiball` | :125–130 | Spielereignisse | Arpeggios | 0,2–1,2 s | mittel | g/–/– | 06b | |
| `jackpot` / `superJackpot` / `extraBall` / `bonusTick` / `gameOver` / `start` | :134–139 | grosse Ereignisse | Akkorde + Rauschen | 0,04–1,2 s | laut | s/–/– | 06b | |
| `click` | :140 | Menü | Dreieck | 0,04 s | UI | h/–/– | 00 | |
| `roll(speed, ramp)` | :146 | rollende Kugel | gefiltertes Rauschen | Loop | nach Tempo | –/–/Loop | 06: Holz-Loop, Rampen-Loop | |
| `music(table, mode)` | :154 | 4 Tische × attract/normal/multiball/paused | Sequenzer (synth, ambient, tribal, rock) | Loop | Musik | –/16 Zustände/Loop | M1 | |

## Meme Area (`games/memearea/audio.js`)

Alle 22 Effekte (`click`, `open`, `join`, `leave`, `tick`, `tickLast`, `go`, `reroll`, `submit`, `voteUp`,
`voteDown`, `voteMeh`, `buddy`, `gain`, `loss`, `reveal`, `roundEnd`, `gameEnd`, `win`, `error`, `notify`,
`react`) stehen mit Auslöser, Charakter und Länge bereits in [../memearea-sounds.md](../memearea-sounds.md);
Stellen: `audio.js:75–96`. Musik `setMood`/`startMusic` (:102/:108): Stimmungen `menu` (108 BPM),
`create` (96 BPM), `vote` (116 BPM). Neu: Auftrag 07 (Effekte), M4 (Musik); `click`, `open`, `error`,
`notify`, `join`, `leave` kommen aus Auftrag 00.

## Aircraft Assembly (`games/aircraft/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `startFlight` / `updateFlight` / `pauseFlight` / `stopFlight` | :32–120 | Flug: Motoren nach Drehzahl und Schub (Kolbenmotor mit Propellerschlag, Turboprop, Jet, Elektro), Fahrtwind nach Tempo, Regen | Oszillatoren + Rauschen | Loop | Motor | –/je Motorart/Loop | 08: 4 Motorarten × Drehzahl-Loops, Fahrtwind, Regen | wichtigste Klänge des Spiels |
| `click` / `place` / `remove` | :155–157 | Hangar | Klick, Rauschen | 0,05–0,2 s | UI–mittel | h/–/– | 00 + 08 `place`/`remove` | |
| `error` / `coin` / `success` / `research` / `fail` | :158–162 | Meldungen | Zweiklänge, Arpeggios | 0,2–0,5 s | mittel | g/–/– | 00 + 08 `research` | |
| `gear` / `flaps` | :163/:164 | Fahrwerk, Klappen | Motor-Summen | 0,6–1,4 s | leise | g/–/– | 08 | |
| `touch` / `thump` / `crash` / `break` | :165–168 | Aufsetzen, Stoss, Absturz, Bruch | Rauschen | 0,3–1,4 s | laut | g/Stärke/– | 08: je 2–3 | |
| `stall` / `warn` / `ring` / `photo` / `ap` / `apoff` | :169–174 | Strömungsabriss, Warnung, Ring, Foto, Autopilot | Töne | 0,1–0,3 s | mittel | g/–/– | 08 | |

## Factory Tycoon (`games/factory/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `setHum(level)` | :39 | Fabrikgeräusch nach Anzahl laufender Maschinen | Brumm-Loop | Loop | Atmo | –/–/Loop | 09: 3 Dichte-Loops | |
| Atmosphäre (`ensure`) | :10 | Hintergrund | Rauschen | Loop | Atmo | –/–/Loop | 09: Tag, Nacht | |
| `click` / `error` / `coin` | :71/:74/:75 | Menü, Fehler, Verkauf | Klick, Doppelton, Münze | 0,05–0,25 s | UI–mittel | h/–/– | 00 | |
| `place` / `remove` | :72/:73 | Gebäude bauen / abreissen | Rauschen + Rechteck | 0,12–0,25 s | mittel | h/–/– | 09: je 3 | |
| `research` / `goal` / `warn` | :76–78 | Forschung, Meilenstein, Stromwarnung | Arpeggios | 0,3–0,5 s | mittel | g/–/– | 09 | |
| fehlt | – | Förderband, Maschinen bei Arbeit (sichtbar animiert) | – | – | – | – | 09: 6 Maschinen-Loops | |

## Firnwache (`games/firnwache/audio.js`, räumlich mit Panner)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `shot(kind)` | :132 | Schuss je Waffe (Gewehr, Schrotflinte, Schienengewehr …) | Rauschknall + Ton | 0,1–0,3 s | laut | h/je Waffe/– | 10: je Waffe 3 Var. | Kern des Spiels |
| `pump` / `click` / `reload` / `empty` / `swap` | :153–177 | Waffenhandhabung | Klicks | 0,05–0,3 s | leise | h/–/– | 10 | |
| `step(surface)` / `land` / `slide` / `mantle` | :179/:194/:374/:380 | Bewegung (Schnee, Metall/Gefahrenzone, sonst Fels) | Rauschen | 0,05–0,3 s | leise | h/je Untergrund/– | 10: 3 Untergründe × 4 | |
| `hitmark` / `killmark` / `hurt` / `heartbeat` | :201–221 | Treffer, Abschuss, verletzt, wenig Leben | Töne | 0,05–0,5 s | mittel | h/Kritisch/– | 10 | |
| `pickup` / `throwNade` / `bounce` / `melee` / `rail` | :228–241, :355, :364 | Aufnehmen, Granate, Schlag, Schienengewehr | gemischt | 0,1–0,6 s | mittel | g/–/– | 10 | |
| `enemyShot` / `charge` / `laser` / `slug` / `stun` | :248/:260/:395/:387/:401 | Roboterwaffen | Rechteck/Rauschen | 0,1–1 s | mittel | h/je Typ/– | 10b | |
| `impact(mat)` / `explosion` / `death` | :266/:285/:293 | Einschläge, Explosion, Roboter zerstört | Rauschen | 0,1–1,5 s | laut | h/Material/– | 10b: je 3 | |
| `hum(pos)` | :315 | Roboter-Antrieb (bis 8 gleichzeitig) | Summen | Loop | Atmo | –/je Typ/Loop | 10b: 4 Loops | |
| `wave` / `perk` / `dropIncoming` / `dropLand` | :300/:423/:408/:415 | Welle, Upgrade, Versorgungsabwurf | Töne, Rauschen | 0,5–2 s | mittel | s/–/– | 10b | |
| `horn` / `crash` / `engine` | :431/:440/:448 | Pistenraupe (Boss) | Hupe, Aufprall, Motor-Loop | 1–2 s, Loop | laut | s/–/Loop | 10b | |
| `startWind` / `setWind` / `setSlow` | :479/:343/:350 | Wind auf 2970 m, Schneesturm, Zeitlupen-Filter | Rausch-Loop | Loop | Atmo | –/Stärke/Loop | 10b: Wind leicht/stark | |

## Flaggenquiz (`games/flaggen/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `right()` | :39 | richtige Antwort | Dreieck + Sinus aufwärts | 0,3 s | 0,09 | h/–/– | 11: 2 Var. | |
| `wrong()` | :41 | falsche Antwort | fallend | 0,3 s | 0,11 | h/–/– | 11: 2 Var. | nicht strafend |
| `done(good)` | :43 | Runde fertig | Arpeggio Dur/Moll | 0,8 s | mittel | s/2/– | 11 | |
| `tick()` / `flip()` | :47/:48 | Timer, Lernkarte umdrehen | kurz | 0,07 s | leise | h/–/– | 11 | |

## Höhenrausch (`games/murmeli/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `jump` / `jump2` / `dash` | :97–99 | Sprung, Doppelsprung, Spurt | Dreieck aufwärts + Hauch | 0,14–0,22 s | 0,15–0,2 | h/–/– | 12: je 3 | |
| `land` / `step` / `thud` | :100/:101/:113 | Landung, Schritte (Schnee, Holz, sonst Gras/Fels), harter Aufprall | Rauschen | 0,05–0,35 s | leise | h/Untergrund/– | 12: 3 Untergründe × 3 | |
| `gem` / `edel` | :102/:108 | Kristall (steigt), Edelweiss | Glocken-Sinus | 0,16–0,4 s | mittel | g/Tonhöhe/– | 12 | |
| `bounce` / `stomp` / `hurt` / `fall` / `crack` | :109–115 | Pilz, Stampfen, verletzt, Absturz, Eis bricht | gemischt | 0,1–0,7 s | mittel | g/–/– | 12 | |
| `zone` / `cp` / `goal` (`bell`, `horn`) | :114/:116/:117, :124/:134 | neuer Abschnitt, Rastplatz, Gipfel (Alphorn) | Kuhglocken, Horn-Synthese | 0,5–3 s | mittel | s/–/– | 12 | Alphorn synthetisch |
| `click` | :118 | Menü | Klick | 0,04 s | UI | h/–/– | 00 | |
| `wind` / `setWind` / `setBirds` | :153/:166/:173 | Wind nach Höhe und Tempo, Vögel unten | Rausch-Loop | Loop | Atmo | –/Stärke/Loop | 12: Wind 3 Stärken, Vögel-Atmo | |
| `startSong(i)` / `melody` | :176/:186 | Musik je Abschnitt | Sequenzer | Loop | Musik | –/je Zone/Loop | M4 | |

## Your Own PC Store (`games/pcstore/src/audio.js`)

| Klang | Stelle | Auslöser | heute | Dauer | Pegel | W/V/L | Neu | Hinweis |
|---|---|---|---|---|---|---|---|---|
| `step` / `pickup` / `thud` | :58–60 | Schritte, aufheben, abstellen | Rauschen, Ton | 0,09–0,22 s | leise | h/zufällig/– | 13: 4/2/3 | |
| `click` / `ui` / `popup` / `notify` / `error` | :61/:62/:83/:77/:76 | Bedienung, Fenster, Meldungen | Klicks, Zweiklänge | 0,03–0,4 s | UI | h/–/– | 00 | |
| `latch` / `screw` / `drill` / `part` / `insert` / `cable` | :63–68 | Werkbank: Riegel, Schraube, Akkuschrauber, Bauteil, Einstecken, Kabel | Rausch-Klicks | 0,02–0,3 s | mittel | h/Anzahl/– | 13: je 2–3 | sollte nach Werkstatt klingen |
| `spray` / `paste` / `wipe` / `tape` | :69–71/:82 | Lack, Wärmeleitpaste, Reinigen, Klebeband | Rauschen | 0,25–0,6 s | leise | g/–/– | 13 | |
| `press` / `switch` / `beepShort` / `boot` / `beeps(pattern)` | :72–75/:87 | Einschalter, Schalter, POST-Pieps, Systemstart, Fehler-Piepcodes | Töne | 0,02–1 s | mittel | g/Muster/– | 13 | |
| `cash` / `doorbell` / `success` / `fail` | :78–81 | Kasse, Ladentür, Auftrag fertig, misslungen | Glocken, Arpeggio | 0,3–1 s | mittel | g/–/– | 13 + 00 | |
| `hum(on, level)` | :98 | Lüfter/Netzteil eines laufenden PCs | Brumm-Loop | Loop | Atmo | –/Stufe/Loop | 13: 3 Lüfter-Loops | |
| `toggleRadio` / `startRadio` | :116/:122 | Radio «Schraubfunk 88,4» | Sequenzer | Loop | Musik | –/–/Loop | M4 | |

---

## Neu benötigte Klänge durch dieses Update

| Klang | Spiel | Grund |
|---|---|---|
| `ui_net-lost`, `ui_net-back` | Wabbelball, Overdrive X (online) | neue Wiederverbindungsfrist mit Countdown |
| `ui_forfeit-win` | Wabbelball, Overdrive X | neuer Ergebnisbildschirm «Du hast gewonnen! Dein Gegner hat das Match verlassen.» |
| `ui_match-found` | Wabbelball | Gegnersuche |
| `ui_player-join`, `ui_player-leave` | Wabbelball-Raum, Overdrive-Raum, Meme Area | Lobby |
| `ui_hover` | alle Menüs (sparsam) | gemeinsame Designsprache |
| PolyRush: Countdown, Untergrund, Wallride, Bestzeit | PolyRush | fehlen heute |
| Factory: Maschinen- und Förderband-Loops | Factory Tycoon | Maschinen sind animiert, aber stumm |

## Nicht verwendete Klänge (bei der Integration klären)

- Wabbelball `unlock` (`audio.js:164`): definiert, nie ausgelöst → mit `ui_unlock` an die Freischaltungen anschliessen.
- Overdrive X `thump` (`audio.js:70`): definiert, nie ausgelöst → entfernen oder bei leichten Stössen nutzen.
