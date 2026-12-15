# Sicherheit: Umsetzung des Sicherheitsberichts (SW-01 bis SW-16)

Stand 15. Dezember 2026. Der Bericht bewertet Commit `6eeb033`; gearbeitet wurde auf dem neueren Stand
`8bc6949` (Online-Lags behoben). Keiner der Befunde war dort schon behoben. Alles wurde lokal gegen die
Firebase-Emulatoren mit einer Demo-Projekt-ID und künstlichen Konten geprüft; produktive Daten, Konten und
Einstellungen wurden nicht angefasst.

**Was jetzt noch fehlt, damit es wirkt:** die neuen Regeln in der Firebase-Konsole veröffentlichen und die
Einstellungen aus [betrieb.md](betrieb.md) prüfen. Ohne die neuen Regeln läuft die neue Seite zwar, aber
Admin-Funktionen, Sperren und die neue Bestenliste können nichts speichern.

## Tests

| Test | Was | Ergebnis |
|---|---|---|
| bestehende Suiten (10 Dateien) | Spiellogik, Wabbelball-Netz und -Server, Overdrive-Netz, Online-Simulation | 271 von 271 |
| `tests/site.test.mjs` (neu) | SW-01, SW-04, SW-05, SW-07, gesperrte Namen, Pause und Stundenplan (bis 40 Zeiten) | 13 von 13 |
| `tests/wabbelball-server.test.mjs` (neu) | SW-14, SW-15: Standardwerte, Origins, kaputte Rahmen und Nachrichten, Grenzen, langsamer Empfänger | 5 von 5 |
| `tests/rules/rules.test.mjs` (neu, Emulator) | beide Regeldateien mit Gast, unbestätigtem Konto, Konto A und B, Admin, unbestätigtem Admin, Raum-Host, Raumfremdem | 114 von 114 |
| Fingerabdrücke im Browser (SW-16) | jede der 27 Bibliotheksdateien einzeln geladen; Gegenprobe mit absichtlich falschem Fingerabdruck | 27 von 27, Gegenprobe blockiert |

Die Online-Simulation von Wabbelball zeigt vor und nach den Änderungen dieselben Werte (20,6 MB pro Stunde,
gleich viele Updates, keine zusätzlichen Hänger). Overdrive X sendet unverändert dieselben Daten (gleicher
Test, gleiche Zeichenzahl). Die Raumpfade sind etwas kürzer als vorher.

Im Browser lokal geprüft (Emulatoren): Startseite, Bestenlisten mit kaputten Testeinträgen, Anmeldung,
Admin-Seite, Pause mit Countdown (öffnet bei null von selbst, ohne Neuladen), Spiel pausieren und ausblenden
(auch während jemand spielt), Name sperren mit erzwungener Umbenennung, Timeout mit Countdown und
Entsperren, Wabbelball online zwischen zwei Testpersonen über die neuen Räume. Mit eingeschalteten
Fingerabdrücken: Startseite mit Gast-Anmeldung, Overdrive X und PC Store, ohne Fehler in der Konsole.

Nicht hier prüfbar: echte Geräte (iPad, Handy, Controller), produktive Firebase-Einstellungen, GitHub-Pages-
Kopfzeilen. Siehe Abschnitt «Offen» am Ende.

## Zuordnung

**SW-01 · HTML in der Overdrive-X-Lobby** · `games/overdrive/net.js` (`cleanCfg`, `cleanPresence`),
`games/overdrive/ui/menus.js`, `games/overdrive/main.js`. Alles, was andere Spieler senden, wird beim Ankommen
geprüft: bekannte Strecke und Modus, Runden 1–5, Bots 0–6, Zahlen, kurze Namen ohne `<` `>`. Die Lobby zeigt
nur geprüfte Werte, jeweils als Text (`esc`). Gesperrte Namen erscheinen als «Spieler». Test: Textmarker an
Zahlenstellen ergeben Ersatzwerte und gleich viele Elemente wie ohne Marker.

**SW-02 · Bestwerte vom Client** · `firebase/firestore.rules`, `shared/net.js`. Ohne eigenen Server kann
niemand einen Lauf nachrechnen. Darum: Jedes Feld ist eng begrenzt (Typ, Bereich, z. B. höchstens 108 Sterne
bei Bridge Engineer, Stufe 1–50), unbekannte Felder werden abgewiesen, Listen ändern sich pro Schreibvorgang
nur an einer Stelle (`lk`), und die Werte heissen in der Oberfläche «selbst gemeldet». Gesperrte Konten
schreiben nichts. *Entscheidung des Betreibers:* Eine echte Prüfung (Cloud Functions, Firebase-Tarif «Blaze»
mit Zahlungsmittel) wurde bewusst nicht eingerichtet; die Regeln sind darauf vorbereitet (nur bekannte Felder,
ein späteres geprüftes Feld kann nur ein Server schreiben).

**SW-03 · Private Räume** · `firebase/database.rules.json`, `shared/backend.js`, `games/wabbelball/net/room.js`,
`games/overdrive/net.js`. Ein Raum hat feste Plätze: Wer ihn erstellt, sitzt auf Platz 0 und ist Gastgeber;
das bestimmt der Raum, nicht die Präsenz. Nur wer einen Platz hat, liest und schreibt; Fremde sehen nur, ob es
den Raum gibt. Konto-IDs stehen nur in den Platz-Einträgen, die kein Browser lesen kann. Wabbelball: 2 Plätze,
Overdrive X: 8. Die Gegnersuche hat einen eigenen, kleinen Bereich (`lobby/wb`). Ein voller Raum nimmt
niemanden mehr auf; wer kurz die Verbindung verliert, bekommt seinen Platz zurück.

**SW-04 · Matchintegrität** · `games/wabbelball/net/room.js`, `games/wabbelball/game/app.js`,
`games/overdrive/net.js`. Wabbelball: Der Gast rechnet das Match aus den Tasten des Gastgebers selbst mit und
übernimmt dessen Ergebnis nur, wenn es mit der eigenen Rechnung übereinstimmt; abgebrochene Online-Matches
zählen für niemanden. Overdrive: geprüfte Zustände, ein Ziel unter zehn Sekunden wird verworfen, höchstens
vier Treffer pro Sekunde und Spieler, nur der Gastgeber spricht für Einstellungen und Bots. Online-Rennen
bleiben Freundschaftsrennen (Belohnungen nur im eigenen Spielstand). Der autoritative Wabbelball-Server wäre
die Grundlage für gewertete Matches (SW-14 und SW-15 sind erledigt), wird aber nirgends betrieben.

**SW-05 · Robuste Bestenlisten** · `shared/net.js` (`cleanDoc`), `firebase/firestore.rules`,
`games/polyrush/editor.js`. Jeder Eintrag wird beim Ankommen geprüft; ein kaputter Eintrag fällt weg, der Rest
bleibt sichtbar (der alte Sternfehler der Tages-Challenge ist damit weg). Geister höchstens 240'000 Zeichen
Base64, geteilte Strecken höchstens 12'000 Zeichen und eigene Sammlung `tracks/`, die nur Polyrush lädt.
Alte Tageswerte werden nach 14 Tagen entfernt, damit die Einträge nicht wachsen. *Nicht umgesetzt:* seitenweises
Laden der Listen. Bei der heutigen Grösse (einige Dutzend Spieler) wäre das langsamer und teurer; die
Begrenzungen verhindern übergrosse Einträge. Ab einigen hundert Spielern sollte das neu bewertet werden.

**SW-06 · Konto-ID und Aktivität** · `shared/net.js`, `firebase/firestore.rules`, `portal/admin.js`. Die
öffentliche Bestenliste steht neu unter einer zufälligen Spieler-ID (`board/<id>`); welche Konto-ID dazugehört,
steht in `pids/` und `owners/`, die niemand öffentlich lesen kann. Der letzte Spieltag (`seen`) wird nicht mehr
gespeichert; Spielerzahlen kommen aus den Bestenlisten. Daumen: öffentlich nur die Summe (`stats/likes`), die
eigene Stimme ist privat (`votes/`); die Regeln prüfen, dass sich die Summe genau um die Stimme ändert.
Übergang: Alte Einträge (`lb/`) bleiben lesbar und werden beim nächsten Besuch ihrer Besitzer oder mit
«Admin › Wartung › Alte Bestenliste übernehmen» verschoben; danach ist der alte Eintrag weg.

**SW-07 · Cloud-Sync nur für Spielwerk** · `shared/savekeys.js`, `shared/cloudsave.js`, `firebase/firestore.rules`.
Eine Positivliste der Spielwerk-Einträge gilt für Aufzeichnen, Senden, Laden, Wiederherstellen und Entfernen,
auch für den PC-Store-Rahmen und andere Tabs. Fremde Einträge desselben Ursprungs werden nie gelesen, gesendet
oder gelöscht. Alte, unbekannte Cloud-Einträge bleiben unberührt und werden nicht angewendet (isoliert); eine
Bereinigung wäre ein eigener Schritt.

**SW-08 · Kontowechsel** · `shared/cloudsave.js`, `portal/account.js`. Jede Arbeit gehört zu einem Konto und
einer Generation; nach einem Wechsel werden ihre Ergebnisse verworfen, das neue Konto beginnt erst danach.
Spielstände eines anderen Kontos werden nie gezeigt oder übernommen: Was es noch nicht gesendet hat, wird
beiseitegelegt und kommt zurück, wenn es sich wieder anmeldet. Gast-Spielstände kommen nur mit Zustimmung ins
Konto («Gast-Spielstände übernehmen?»). Den Modus «Gemeinsam genutztes Gerät» gibt es für bestätigte und
unbestätigte Konten; die Wahl wird gemerkt.

**SW-09 · Profile und Spielstände** · `firebase/firestore.rules`, `shared/cloudsave.js`, `shared/backend.js`.
Profile nur mit Vor- und Nachname und festem Erstellzeitpunkt; die doppelte E-Mail-Adresse wird nicht mehr
gespeichert und alte Kopien werden beim Anmelden entfernt. Spielstände: nur bekannte Schlüssel, Dokument-ID
passend zum Schlüssel, höchstens 16 Teile zu 250'000 Zeichen, Teile müssen zum Kopf passen. Beim Laden wird
alles geprüft, bevor etwas zusammengesetzt wird; ein beschädigter Spielstand wird ausgelassen und gemeldet,
die anderen laden normal.

**SW-10 · Räume begrenzen und aufräumen** · `firebase/database.rules.json`, `shared/backend.js`. Plätze pro
Raum, Grösse jeder Präsenz (8000 Zeichen, Gegnersuche 1500), Ablaufzeit höchstens sechs Stunden nach
Serverzeit (der Gastgeber verlängert, solange der Raum offen ist), leere Plätze gibt der Gastgeber nach einer
Minute frei, abgelaufene Räume darf jeder entfernen («Admin › Wartung» räumt sie auf). Gesperrte Personen
nehmen keinen Platz und erstellen keinen Raum. *Grenzen von Firebase:* Die Regeln können keine Räume pro
Person zählen, und anonyme Konten sind kostenlos; die Grenzen der Firebase-Konsole und App Check
([betrieb.md](betrieb.md)) ergänzen das. Die Datenmenge pro Match ist unverändert.

**SW-11 · Admin** · `firebase/firestore.rules`, `portal/admin.js`, `shared/backend.js`. Admin ist nur ein
Konto mit bestätigter E-Mail und Eintrag in `admins/`; das Löschen des Eintrags wirkt sofort (auch auf der
offenen Seite). Schreiben nur in `site/config`, nur bekannte Felder mit Längen und Formaten, kein Löschen,
keine anderen Dokumente in `site/`. Rollen vergibt nur die Konsole. Firestore wertet pro Anfrage höchstens
1000 Ausdrücke aus; darum prüfen die Regeln nur die geänderten Teile, und zwar knapp. Bis zur Korrektur am
15.12.2026 scheiterte jedes Speichern, sobald 6 oder mehr Spiele eigene Texte hatten. Der Test «alles
ausgereizt» (alle 12 Spiele mit allen Texten, voller Stundenplan) stellt sicher, dass jede gültige
Konfiguration hineinpasst.

**SW-12 · Anmeldung** · `shared/backend.js`, `portal/account.js`, [betrieb.md](betrieb.md). Passwortregel
mindestens 8 Zeichen, zusätzlich die Passwortrichtlinie des Projekts, sobald sie in Firebase eingeschaltet
ist. «Passwort vergessen» antwortet gleich, ob es die Adresse gibt oder nicht; «Konto erstellen» verrät nicht
mehr ausdrücklich, dass es die Adresse schon gibt. Die Einstellungen in der Konsole (E-Mail-Enumeration-
Schutz, autorisierte Domains, Anbieter, Kontingente, App Check, Einschränkung des Web-API-Schlüssels) stehen
als Soll-Liste in [betrieb.md](betrieb.md); sie müssen dort von Hand geprüft werden.

**SW-13 · Konto löschen** · `shared/backend.js` (`deleteData`), `portal/admin.js`, `ANLEITUNG.md`.
«Admin › Spieler › Daten löschen» sperrt die Person zuerst (dann schreibt das Konto nichts mehr) und
entfernt danach Bestenliste, Geister, Strecken, Stimmen (die Summen gehen entsprechend zurück), alte
Einträge, alle Spielstände samt Teilen, Profil, Verzeichnis und ID-Zuordnung. Jeder Schritt lässt sich
wiederholen; ein unterbrochener Durchlauf geht beim nächsten Mal weiter. Danach das Konto selbst in der
Konsole löschen. Mit Testkonten im Emulator geprüft (Regeltests); produktive Löschungen sind ein eigener Auftrag.

**SW-14 · Wabbelball-Server** · `server/wabbelball/server.mjs`, `server/wabbelball/ws.mjs`,
`tests/wabbelball-server.test.mjs`. Nachrichten werden vor der Verarbeitung geprüft; ein Fehler beendet nur
die betroffene Verbindung. Strenge WebSocket-Rahmen (keine Erweiterungen, kurze Steuerrahmen, UTF-8,
höchstens 32 Fragmente), Grenzen für Verbindungen insgesamt und pro Adresse, «hello» innerhalb von zehn
Sekunden, ausstehende Ausgaben höchstens 256 KB (sonst wird die Verbindung getrennt), halb geschlossene
Verbindungen werden aufgeräumt, Wiederverbindungs-Token verfallen mit ihrem Raum. *Entscheidung:* kein npm-Paket
(`ws`), weil das Projekt bewusst ohne Abhängigkeiten läuft; die eigene Umsetzung ist klein und getestet.

**SW-15 · Standardwerte des Servers** · gleiche Dateien und `server/wabbelball/README.md`. Standard ist
`127.0.0.1`. Eine öffentliche Adresse startet nur mit einer Liste erlaubter Seiten (ohne `*`), TLS über einen
Proxy und Node.js 22 LTS oder neuer. Die Statusseite sagt öffentlich nur `{"ok":true}`.

**SW-16 · Abhängigkeiten und Hosting** · `index.html`, `games/pcstore/index.html`, `games/pcstore/boot.js`,
`games/pcstore/main.js`, `tools/`, [abhaengigkeiten.md](abhaengigkeiten.md). Inventar mit genauen Versionen
und `npm audit` (keine bekannten Lücken). Content-Security-Policy ohne `unsafe-eval` in beiden Einstiegsseiten
(Inline-Skript des PC-Stores in eine eigene Datei verschoben). Der PC-Store speichert beim Schliessen über eine
feste Funktion statt `eval`; Nachrichten aus dem Rahmen werden an Quelle, Ursprung und Form geprüft.
`tools/build-site.mjs` baut ein Artefakt nur mit den nötigen Dateien. Für jede der 27 Dateien von jsDelivr
und gstatic steht ein SHA-384-Fingerabdruck in der Import-Map (`tools/sri.mjs`); eine veränderte Datei führt
der Browser nicht aus.
*GitHub Pages* kann keine Kopfzeilen setzen: `frame-ancestors`, `Strict-Transport-Security` als eigene
Einstellung, `X-Content-Type-Options` und `Permissions-Policy` bräuchten einen vorgeschalteten Dienst
(z. B. Cloudflare) oder anderes Hosting. Die Seite und ihre Adresse bleiben unverändert.

## Neu für den Betrieb (Admin-Seite)

Seite pausieren mit Countdown und Stundenplan, Spiele einzeln pausieren oder ausblenden, Spielerliste mit
Gästen und Konten, Namen sperren (mit erzwungener Umbenennung), Timeout, Bann und Entsperren, Daten eines
Kontos löschen, alte Bestenliste übernehmen, abgelaufene Räume aufräumen. Bedienung: ANLEITUNG.md,
Abschnitt «Admin-Seite».

## Offen und Grenzen

- **Firebase-Konsole:** Regeln veröffentlichen und die Soll-Einstellungen prüfen ([betrieb.md](betrieb.md)).
  Erst danach gelten SW-02, SW-03, SW-05, SW-06, SW-09, SW-10 und SW-11 auch für die öffentliche Seite.
- **Echte Geräte:** iPad, Handy, Controller und Vollbild wurden nicht auf echten Geräten geprüft. Die
  geänderten Teile (Pausenseite, Admin) sind normale Seitenelemente; die Spiele selbst wurden nicht verändert,
  ausser Overdrive-Lobby, Wabbelball-Online und PC-Store-Speichern beim Schliessen.
- **Gäste** sind an ihren Browser gebunden: Wer die Browserdaten löscht, kommt als neuer Gast zurück. Eine
  Sperre trifft darum vor allem Konten.
- **Selbst gemeldete Werte:** Wer seinen eigenen Browser manipuliert, kann innerhalb der Grenzen weiterhin
  eigene Werte melden. Dagegen hilft nur eine Prüfung auf einem Server (SW-02).
- **Artefakt aus der Positivliste** (`tools/build-site.mjs`, `docs/pages-workflow.yml`) ist vorbereitet, aber
  nicht eingeschaltet; das ist eine eigene Entscheidung.
- **Fingerabdrücke** schützen nur in Browsern, die `integrity` in Import-Maps kennen. Ändert ein Anbieter eine
  Datei unter derselben Adresse, laden die betroffenen Teile nicht mehr, bis die Ursache geklärt ist
  ([abhaengigkeiten.md](abhaengigkeiten.md)).
