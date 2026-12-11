# Spielwerk einrichten: Firebase und GitHub Pages

Am Ende hast du Spielwerk unter einer eigenen Adresse wie `https://deinname.github.io/spielwerk/`,
ohne Claude-Leiste und komplett gratis:

- **Ohne Konto:** Seite öffnen, Namen eingeben, spielen, auch online mit Raumcode.
- **Mit Konto** (Vorname, Nachname, E-Mail, Passwort): Eintrag in den Bestenlisten, und die
  Spielstände sind auf jedem Gerät da, auf dem man sich anmeldet.

Du brauchst dafür etwa **30 bis 45 Minuten** und zwei Gratis-Konten: ein Google-Konto (für Firebase)
und ein GitHub-Konto. **Eine Kreditkarte brauchst du nirgends.** Wenn dich irgendwo etwas nach einem
Zahlungsmittel oder einem Upgrade fragt (bei Firebase heisst das „Blaze“), lehne ab. Im Gratis-Plan
(„Spark“) kann nie eine Rechnung entstehen.

> Die Menüs der Firebase-Konsole sind je nach Spracheinstellung deutsch oder englisch. In dieser
> Anleitung steht der englische Name jeweils in Klammern.

---

## Schritt 1: Firebase-Projekt anlegen

1. Öffne <https://console.firebase.google.com> und melde dich mit deinem Google-Konto an.
2. Klick auf **Projekt erstellen** (*Create a project*).
3. Name: `spielwerk` (Firebase hängt eventuell eine Nummer an, das ist normal). Weiter.
4. **Google Analytics:** ausschalten, das braucht Spielwerk nicht. Dann **Projekt erstellen**.
5. Warten, bis „Dein Projekt ist bereit“ erscheint, dann **Weiter**.

Der Plan steht automatisch auf **Spark (kostenlos)**. So bleibt es.

## Schritt 2: Anmeldung einschalten

1. Links im Menü unter „Produktkategorien“: **Sicherheit** > **Authentication** > **Jetzt starten** (*Get started*). (In älteren Ansichten heisst das Menü **Erstellen** / *Build*.)
2. Reiter **Anmeldemethode** (*Sign-in method*):
   - **E-Mail-Adresse/Passwort** wählen, den **ersten** Schalter einschalten (den zweiten,
     „E-Mail-Link (Anmeldung ohne Passwort)“, aus lassen) und **Speichern**.
   - **Neuer Anbieter** (*Add new provider*) > **Anonym** (*Anonymous*) > einschalten > **Speichern**.
     Damit können Gäste ohne Konto online spielen. Sie merken davon nichts.
3. Reiter **Vorlagen** (*Templates*): Oben beim Stift neben der **Vorlagensprache** (*Template language*)
   **Deutsch** wählen und speichern. Dann kommen die Bestätigungs-Mails auf Deutsch.

## Schritt 3: Die beiden Datenbanken anlegen

### 3a) Firestore (Bestenlisten, Konten, Spielstände)

1. Links: **Datenbanken und Speicher** > **Firestore Database** > **Datenbank erstellen** (*Create database*).
2. Edition: **Standard**. Standort: **europe-west6 (Zürich)**. Der Standort lässt sich später
   nicht mehr ändern.
3. **Im Produktionsmodus starten** (*Start in production mode*) > **Erstellen**.
4. Wenn die Datenbank da ist: Reiter **Regeln** (*Rules*). Lösche den ganzen Text im Feld und füge
   stattdessen den Inhalt der Datei `firebase/firestore.rules` aus diesem Ordner ein (mit einem
   Texteditor öffnen, alles markieren, kopieren). Dann **Veröffentlichen** (*Publish*).

### 3b) Realtime Database (Online-Spiele)

1. Links: **Datenbanken und Speicher** > **Realtime Database** > **Datenbank erstellen**.
2. Standort: **Belgien (europe-west1)**. Weiter.
3. **Im gesperrten Modus starten** (*Start in locked mode*) > **Aktivieren**.
4. Reiter **Regeln**: den ganzen Text ersetzen durch den Inhalt von `firebase/database.rules.json`,
   dann **Veröffentlichen**.

## Schritt 4: Spielwerk mit Firebase verbinden

1. Oben links auf das **Zahnrad** neben „Projektübersicht“ > **Projekteinstellungen**.
2. Ganz unten bei **Meine Apps** (*Your apps*) auf das Web-Symbol **`</>`** klicken.
3. App-Name: `Spielwerk`. Das Häkchen bei „Firebase Hosting“ **nicht** setzen. **App registrieren**.
4. Firebase zeigt jetzt einen Code-Block mit `const firebaseConfig = { … };`. Kopiere alles von der
   geschweiften Klammer `{` bis zur schliessenden `}`.
   (Später findest du ihn wieder unter Projekteinstellungen > Meine Apps > „SDK-Einrichtung und
   -Konfiguration“ > **Config**.)
5. Öffne im Spielwerk-Ordner die Datei **`firebase-config.js`** mit einem Texteditor (Windows:
   Rechtsklick > Öffnen mit > Editor). Ganz unten steht:

   ```js
   export const firebaseConfig = null;
   ```

   Ersetze `null` durch den kopierten Block. Fertig sieht es etwa so aus:

   ```js
   export const firebaseConfig = {
     apiKey: "AIza…",
     authDomain: "spielwerk-12345.firebaseapp.com",
     databaseURL: "https://spielwerk-12345-default-rtdb.europe-west1.firebasedatabase.app",
     projectId: "spielwerk-12345",
     storageBucket: "spielwerk-12345.firebasestorage.app",
     messagingSenderId: "123456789012",
     appId: "1:123456789012:web:abc123"
   };
   ```

6. **Wichtig:** Die Zeile `databaseURL` muss dabei sein. Fehlt sie, hast du die Konfiguration kopiert,
   bevor die Realtime Database existierte. Hol sie dann einfach nochmals (Punkt 4).
7. Speichern.

Diese Werte sind nicht geheim. Jede Firebase-Webseite schickt sie an alle Besucher. Wer was darf,
regeln die Sicherheitsregeln aus Schritt 3.

## Schritt 5: Die Seite auf GitHub Pages veröffentlichen

1. Erstelle auf <https://github.com> ein Gratis-Konto, falls du noch keins hast. Dein Benutzername
   wird Teil der Adresse (`benutzername.github.io`).
2. Lade **GitHub Desktop** herunter (<https://desktop.github.com>), installiere es und melde dich darin
   mit deinem GitHub-Konto an.
3. In GitHub Desktop: **File** > **Add local repository…** > den Ordner `spielwerk` wählen.
   GitHub Desktop sagt, dass das noch kein Repository ist: Klick auf **create a repository**, Name
   `spielwerk` lassen, **Create repository**.
4. Oben auf **Publish repository** klicken. **Das Häkchen bei „Keep this code private“ entfernen**
   (GitHub Pages ist nur für öffentliche Repositories gratis). **Publish repository**.
5. Im Webbrowser auf github.com dein Repository `spielwerk` öffnen > **Settings** > links **Pages**.
6. Bei **Build and deployment** > **Source**: „Deploy from a branch“. Darunter **Branch: main**,
   Ordner **/ (root)**, **Save**.
7. Nach ein bis zwei Minuten steht oben auf derselben Seite die Adresse, z. B.
   `https://benutzername.github.io/spielwerk/`. Das ist deine Spielwerk-Seite.

## Schritt 6: Die Adresse in Firebase erlauben

Damit der Link in der Bestätigungs-Mail zurück zu Spielwerk führt:

1. Firebase-Konsole > **Authentication** > Reiter **Einstellungen** (*Settings*) >
   **Autorisierte Domains** (*Authorized domains*).
2. **Domain hinzufügen**: `benutzername.github.io` (dein GitHub-Name, ohne `https://` und ohne
   `/spielwerk`). **Hinzufügen**.

## Schritt 7: Dich als Besitzer eintragen (für die Admin-Seite)

Als Besitzer kannst du auf der Seite unter **Admin** Titel, Texte, Badges und eine Ankündigung ändern.

1. Öffne deine Spielwerk-Seite > **Profil** > **Konto erstellen**. Bestätige danach deine E-Mail
   (Link in der Mail, eventuell im Spam-Ordner).
2. Wieder auf **Profil**: ganz unten im Konto-Bereich **Für den Besitzer der Seite** aufklappen und
   die **Konto-ID** kopieren.
3. Firebase-Konsole > **Firestore Database** > Reiter **Daten** (*Data*) > **Sammlung starten**
   (*Start collection*).
   - Sammlungs-ID: `admins`
   - Dokument-ID: deine Konto-ID einfügen
   - Ein Feld anlegen: Name `name`, Typ `string`, Wert z. B. dein Vorname
   - **Speichern**
4. Spielwerk neu laden: Oben im Menü erscheint **Admin**.

## Schritt 8: Ausprobieren

- Seite öffnen: Spielwerk fragt nach deinem Namen. Ein Spiel starten.
- **Online:** auf einem zweiten Gerät (oder in einem zweiten Browser) Wabbelball > Online >
  Raum erstellen, auf dem anderen Gerät den Code eingeben. Ein Konto braucht es dafür nicht.
- **Konto:** Profil > Konto erstellen > Mail bestätigen. Deine bisherigen Bestwerte von diesem
  Gerät kommen automatisch in die Bestenlisten.
- **Anderes Gerät:** dort unter Profil anmelden. Die Spielstände sind da. Gibt es auf beiden Seiten
  unterschiedliche Stände desselben Spiels, fragt Spielwerk einmal, welcher gelten soll.

---

## Später etwas ändern

Änderst du Dateien im Ordner (z. B. mit Claude), zeigt GitHub Desktop die Änderungen an. Unten
links bei **Summary** kurz beschreiben, was du geändert hast, dann **Commit to main** und oben
**Push origin**. Nach ein bis zwei Minuten ist die Seite aktuell (eventuell im Browser neu laden).

## Was der Gratis-Plan kann und was passiert, wenn er voll ist

| Dienst | Grenze (gratis) | Was das für Spielwerk heisst |
|---|---|---|
| Firestore | 50'000 Lesezugriffe und 20'000 Schreibzugriffe pro Tag, 1 GB Speicher | Ein Seitenaufruf liest etwa 20 Dokumente. Mit 15 Leuten bleibt ihr weit darunter. |
| Realtime Database (Online) | 100 gleichzeitige Verbindungen, 10 GB Download pro Monat | Wabbelball zu zweit braucht etwa 20 bis 40 MB pro Stunde: über 200 Stunden Online-Spiel im Monat. Overdrive zu zweit etwa 50 bis 100 MB pro Stunde (100 bis 200 Stunden), zu viert etwa 250 bis 350 MB (rund 30 Stunden). |
| E-Mails | 1000 Bestätigungs-Mails und 150 „Passwort vergessen“-Mails pro Tag | Reicht locker. |
| GitHub Pages | etwa 100 GB Datenverkehr pro Monat | Spielwerk ist rund 10 MB gross: tausende Besuche im Monat. |

Ist eine Grenze erreicht, **kostet das nichts**: Firebase stellt nur den betroffenen Teil bis zum
nächsten Tag oder Monat ab. Die Seite bleibt erreichbar, und alle Spiele laufen weiter. Es fehlen
dann nur Bestenlisten, Anmeldung oder Online-Spiel. Den Verbrauch siehst du in der Firebase-Konsole
unter **Nutzung und Abrechnung** (*Usage and billing*).

Firebase-Projekte im Gratis-Plan schlafen nicht ein: Auch nach Wochen ohne Besuch ist alles sofort da.

## Wenn etwas nicht klappt

| Meldung oder Problem | Lösung |
|---|---|
| „Die Online-Bestenlisten sind noch nicht eingerichtet“ | In `firebase-config.js` steht noch `null`, oder die geänderte Datei ist noch nicht auf GitHub (Commit und Push, Schritt „Später etwas ändern“). |
| „Keine Verbindung zu den Online-Diensten“ | Konfiguration in `firebase-config.js` prüfen (vollständig kopiert, Kommas und Klammern). |
| „Diese Anmeldeart ist in Firebase noch nicht eingeschaltet“ | Schritt 2: E-Mail-Adresse/Passwort einschalten. |
| Online: „Spielwerk konnte dich für Online-Spiele nicht anmelden“ | Schritt 2: „Anonym“ einschalten. |
| Online: „Die Online-Verbindung kam nicht zustande“ | Gibt es die Realtime Database (Schritt 3b) und steht `databaseURL` in `firebase-config.js`? Sonst VPN oder Schulnetz ausschalten. |
| Bestenliste bleibt leer, obwohl angemeldet | E-Mail bestätigt? Sind die Regeln aus Schritt 3a veröffentlicht? |
| Die Bestätigungs-Mail kommt nicht | Im Spam-Ordner nachsehen (Absender `noreply@…firebaseapp.com`), dann unter Profil „Mail nochmals senden“. |
| Kein „Admin“ im Menü | Schritt 7: Konto-ID genau so als Dokument-ID in `admins` eingetragen? Dann die Seite neu laden. |

## Daten und Datenschutz

Spielwerk speichert bei Firebase (Google). Die Datenbanken liegen in Zürich und Belgien; die Konten
selbst (E-Mail-Adresse und Passwort) verwaltet Firebase Authentication in Rechenzentren von Google.

- **Für alle sichtbar:** Spielername, Bestwerte, Likes, geteilte Strecken (Sammlung `lb`)
- **Nur für die Person selbst:** Vor- und Nachname, E-Mail-Adresse (`users`), Spielstände (`saves`)
- **Online-Räume:** nur, solange ein Spiel läuft; danach wird der Eintrag gelöscht

Weil Namen und E-Mail-Adressen gespeichert werden, ist ein kurzer Datenschutzhinweis auf der Seite
sinnvoll, sobald nicht nur Freunde mitspielen. Möchte jemand sein Konto löschen, geht das in der
Firebase-Konsole: **Authentication** > **Benutzer** > Konto auswählen > **Konto löschen**, dann in
**Firestore Database** die Dokumente mit der Konto-ID in `lb`, `users` und `saves` löschen.

---

## Technischer Überblick

| Datei | Aufgabe |
|---|---|
| `firebase-config.js` | Verbindung zum eigenen Firebase-Projekt |
| `shared/backend.js` | Konten (E-Mail und Passwort, unsichtbare Gast-Anmeldung), Datenbank, Online-Räume |
| `shared/cloudsave.js` | Spielstände aus dem Browser (localStorage) mit dem Konto abgleichen |
| `shared/net.js` | Bestenlisten aller Spiele |
| `portal/account.js` | Konto-Bereich im Profil, Namensabfrage beim ersten Besuch, Frage bei unterschiedlichen Spielständen |
| `firebase/firestore.rules`, `firebase/database.rules.json` | Sicherheitsregeln (in Schritt 3 in die Konsole kopiert) |

Daten in Firestore: `lb/<konto>` (Bestenliste), `users/<konto>` (Name), `saves/<konto>/keys/<eintrag>`
(Spielstände), `site/config` (Texte der Admin-Seite), `admins/<konto>` (Besitzer).
Realtime Database: `rooms/<raum>/<tab>` (Online-Räume).

**Lokal testen ohne echtes Firebase-Projekt:** Mit den Firebase-Emulatoren (Node.js und Java nötig):

```sh
npx firebase-tools emulators:start --project demo-spielwerk --only auth,firestore,database --config firebase/firebase.json
```

Dann den Ordner mit einem beliebigen lokalen Webserver ausliefern und die Seite mit `?emu` öffnen,
z. B. `http://localhost:5173/?emu`. Bestätigungs-Mails verschickt der Emulator nicht; die Links stehen
in seiner Ausgabe.

**Tests der Spiele** (Node 18 oder neuer): `node tests/<spiel>.test.mjs`
