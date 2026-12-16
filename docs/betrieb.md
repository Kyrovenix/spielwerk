# Betrieb: Veröffentlichen, Soll-Einstellungen, Rückfall

Für den Besitzer von Spielwerk. Zuständig für alle Schritte hier ist der Besitzer selbst; nichts davon
passiert automatisch. Hintergrund zu jedem Punkt: [sicherheit.md](sicherheit.md).

## 1. Veröffentlichen (Reihenfolge)

1. **GitHub Desktop:** Unten links bei *Summary* z. B. «Admin-Bereich und Sicherheit» eintragen, dann
   **Commit to main**, dann oben **Push origin**.
2. **Warten,** bis die Seite neu ist (ein bis zwei Minuten; im Browser neu laden). Erkennbar an der
   Admin-Seite mit den Reitern «Seite & Pause», «Spiele», «Spieler» …
3. **Firestore-Regeln:** Firebase-Konsole › Firestore Database › Regeln › alles ersetzen durch den Inhalt von
   `firebase/firestore.rules` › **Veröffentlichen**.
4. **Realtime-Database-Regeln:** Realtime Database › Regeln › alles ersetzen durch
   `firebase/database.rules.json` › **Veröffentlichen**.
5. **Sperren auch in Online-Räumen** (einmalig): Realtime Database › Daten › beim obersten Eintrag auf **+** ›
   Schlüssel `admins` › darunter nochmals **+** › Schlüssel = deine Konto-ID (Profil › «Für den Besitzer der
   Seite»), Wert `true`, Typ *boolean* › Hinzufügen.
6. **Prüfen:** Spielwerk › Admin › Wartung. Dort muss stehen: «Die neuen Sicherheitsregeln sind in Firestore
   aktiv» und «Sperren gelten auch in Online-Räumen».
7. **Alte Bestenliste** (wann du willst): Admin › Wartung › «Jetzt übernehmen». Wer sich anmeldet, wird
   ohnehin von selbst übernommen.
8. **Nach ein paar Tagen ohne Probleme:** Admin › Wartung › «Übernommene alte Einträge endgültig entfernen».
   Erst dann ist die Konto-ID ganz aus der öffentlichen Liste verschwunden (SW-06).

Zwischen Schritt 1 und 4 kann die neue Seite noch nicht alles speichern (Bestenliste, Admin, Sperren); sie
läuft aber und zeigt die alten Werte. Wer die Seite schon offen hatte, lädt sie neu: Ältere offene Seiten
können nach Schritt 3 und 4 nichts mehr in die Bestenliste schreiben und keine Online-Räume mehr öffnen.

**Meme Area:** Die beiden Regeldateien enthalten auch die Regeln für Meme Area; ohne sie öffnet das Spiel keine Lobbys. Bekannte Templates (nur Admin, private Lobbys) danach nach [memearea.md](memearea.md), Abschnitt 5.4, importieren.

**Indizes:** keine nötig. Alle Abfragen nutzen die Einzelfeld-Indizes, die Firebase selbst anlegt
(`players.s`, `tracks.o`, `lb.moved`); der Raum-Index steht in den Datenbankregeln (`.indexOn`).

## 2. Rückfall

- **Seite:** GitHub Desktop › History › Commit «Admin-Bereich und Sicherheit» › Rechtsklick › *Revert changes
  in commit* › Push origin. Oder den Ordner `Downloads\Spielwerk\spielwerk-backup-2026-12-15-vor-admin-update`
  zurückkopieren (ohne `.git`) und committen.
- **Regeln:** Firebase-Konsole › Regeln › Verlauf › frühere Version wiederherstellen, oder den Inhalt von
  `firebase/` aus der Sicherung einfügen. Seite und Regeln gehören zusammen zurück.
- **Daten:** Die neue Seite legt neue Sammlungen an (`board`, `pids`, `owners`, `tracks`, `votes`, `stats`,
  `players`, `mod`); die alte Seite beachtet sie nicht. Übernommene alte Bestenlisten-Einträge bleiben bis zu
  Schritt 8 erhalten, darum zeigt die alte Seite nach einem Rückfall weiterhin alle Spieler. Nach Schritt 8
  fehlen der alten Seite die übernommenen Spieler.
- **Spielstände** in der Cloud behalten ihr Format; nichts muss zurückgebaut werden.

## 3. Soll-Einstellungen Firebase (in der Konsole prüfen)

| Wo | Soll | Warum |
|---|---|---|
| Authentication › Einstellungen › Benutzeraktionen | **Schutz vor E-Mail-Enumeration: an** | «Passwort vergessen» und Anmeldung verraten nicht, welche Adressen ein Konto haben (SW-12) |
| Authentication › Einstellungen › Passwortrichtlinie (falls angeboten) | **Erzwingen**, mindestens **8** Zeichen | Die Seite verlangt 8 Zeichen; Firebase sonst nur 6 |
| Authentication › Einstellungen › Autorisierte Domains | nur `kyrovenix.github.io`, `spielwerk-3daf5.firebaseapp.com`, `spielwerk-3daf5.web.app` (und `localhost` nur, solange lokal getestet wird) | Links in Mails führen nur zu eigenen Seiten |
| Authentication › Anmeldemethode | nur **E-Mail/Passwort** (ohne E-Mail-Link) und **Anonym** | nichts anderes wird gebraucht |
| Authentication › Einstellungen › Kontingente | Registrierungen pro IP-Adresse begrenzt lassen (Standard) | gegen massenhaft neue Gäste |
| Authentication › Vorlagen | Sprache Deutsch | |
| Firestore / Realtime Database › Regeln | genau der Inhalt von `firebase/` | sonst gelten die Korrekturen nicht |
| Realtime Database › Daten | `admins/<deine Konto-ID>: true` | Sperren in Online-Räumen, Räume aufräumen |
| Projekteinstellungen › Nutzer und Berechtigungen | nur du als Inhaber | |
| Google-Konto des Besitzers | Bestätigung in zwei Schritten an | wer das Google-Konto hat, hat Firebase |
| Spielwerk-Konto des Besitzers | langes, eigenes Passwort | es ist das Admin-Konto der Seite |
| Google Cloud Console › APIs & Dienste › Anmeldedaten › Browser-Schlüssel | **Anwendungseinschränkung: HTTP-Verweis** `https://kyrovenix.github.io/*` (plus `http://localhost:*` für lokale Tests) | der öffentliche Web-Schlüssel funktioniert nur auf der eigenen Seite |
| ebenda, API-Einschränkungen (optional, danach sofort testen) | Identity Toolkit API, Token Service API, Cloud Firestore API, Firebase Realtime Database API, Firebase Installations API | fehlt eine, funktionieren Anmeldung oder Online nicht mehr: dann wieder lockern |
| App Check | **nicht eingerichtet** (Entscheidung): bräuchte einen reCAPTCHA-Schlüssel und eine Änderung der Seite. Wenn später: zuerst nur beobachten (Monitoring), dann erzwingen | ergänzt Regeln und Kontingente gegen fremde Skripte |
| Nutzung und Abrechnung | ab und zu ansehen; Plan bleibt **Spark** | Grenzen siehe ANLEITUNG.md |
| GitHub › Settings › Pages | *Deploy from a branch*, `main`, `/ (root)`, **Enforce HTTPS** an | unverändert |

**Grenzen, die Firebase selbst setzt** (Spark): 100 gleichzeitige Verbindungen zur Realtime Database,
10 GB Download im Monat, 50'000 Firestore-Lesezugriffe und 20'000 Schreibzugriffe pro Tag. Ist eine Grenze
erreicht, stellt Firebase nur den betroffenen Teil bis zum nächsten Tag oder Monat ab.

## 4. Konto löschen (auf Wunsch einer Person)

1. Spielwerk › Admin › Spieler › Person suchen › **Daten löschen** (sperrt zuerst, entfernt dann
   Bestenliste, Geister, Strecken, Stimmen, Spielstände, Profil, Verzeichnis). Bricht etwas ab: einfach
   nochmals wählen, es geht dort weiter.
2. Firebase-Konsole › Authentication › Benutzer › Konto suchen (Konto-ID oder E-Mail) › **Konto löschen**.
3. Danach in Spielwerk › Admin › Spieler den Eintrag mit «Gebannt» entsperren (er gehört zu keinem Konto mehr).

Online-Räume verfallen von selbst nach höchstens sechs Stunden. Bei einem Gast (ohne E-Mail) genügt Schritt 1.

## 5. Der optionale Wabbelball-Server

Wird nicht betrieben. Falls doch: [../server/wabbelball/README.md](../server/wabbelball/README.md) (Node.js 22
LTS oder neuer, TLS-Proxy, Liste erlaubter Seiten). Die Einstellungen dort sind dann ebenfalls mit dieser
Liste abzugleichen.
