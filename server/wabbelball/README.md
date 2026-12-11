# Wabbelball-Server

Autoritativer Server für Online-Matches von Wabbelball. Er rechnet das Match selbst (mit genau
demselben Code wie das Spiel, `games/wabbelball/net/authority.js`), nimmt von den Spielern nur
ihre Tasten an und schickt 25-mal pro Sekunde den Spielstand zurück. Beide Spieler sagen ihre
eigene Figur sofort voraus und gleichen sich mit dem Server ab.

**Wichtig:** Innerhalb von Spielwerk wird dieser Server **nicht** gebraucht und nicht benutzt.
Online-Matches laufen in Spielwerk über die Räume der Seite (Firebase Realtime Database,
`games/wabbelball/net/room.js`, der Gastgeber rechnet das Match). Der Server ist für eine eigene, eigenständige Installation von
Wabbelball gedacht. **Er ist nirgends öffentlich in Betrieb**, bis jemand ihn selbst startet.

## Voraussetzungen

- Node.js 18 oder neuer (getestet mit Node 26)
- keine npm-Pakete, keine Datenbank, keine geheimen Schlüssel
- der Ordner `games/wabbelball/` muss neben `server/` liegen (der Server importiert die Spielregeln von dort)

## Starten

```sh
node server/wabbelball/server.mjs
# oder
npm run wabbelball-server
```

Danach antwortet `http://<host>:8787/health` mit `{"ok":true,...}` und die WebSocket-Verbindung
läuft unter `ws://<host>:8787/ws`.

## Einstellungen (Umgebungsvariablen)

| Variable          | Standard   | Bedeutung |
|-------------------|------------|-----------|
| `PORT`            | `8787`     | TCP-Port |
| `HOST`            | `0.0.0.0`  | Adresse, auf der gelauscht wird |
| `ALLOWED_ORIGINS` | `*`        | Kommagetrennte Liste erlaubter Seiten-Ursprünge, z. B. `https://spiele.example.org`. Im Betrieb unbedingt setzen. |
| `MAX_ROOMS`       | `500`      | Höchstzahl gleichzeitiger Räume |
| `LOG_LEVEL`       | `info`     | `info`, `warn` oder `silent` |

## Das Spiel mit dem Server verbinden

In der eigenständigen Seite, die `games/wabbelball/main.js` lädt, vor dem Laden des Spiels setzen:

```html
<script>window.WABBELBALL_SERVER = 'wss://spiele.example.org/ws';</script>
```

Ist die Variable gesetzt, nutzt der Online-Bereich den Server statt der Spielwerk-Räume.

## Betrieb hinter TLS (empfohlen)

Browser auf `https://`-Seiten verbinden sich nur über `wss://`. Am einfachsten läuft der Server
hinter einem Reverse Proxy, z. B. nginx:

```nginx
location /ws {
  proxy_pass http://127.0.0.1:8787;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_read_timeout 120s;
}
location = /health { proxy_pass http://127.0.0.1:8787; }
```

### systemd

```ini
[Unit]
Description=Wabbelball-Server
After=network.target

[Service]
WorkingDirectory=/srv/spielwerk
ExecStart=/usr/bin/node server/wabbelball/server.mjs
Environment=PORT=8787 ALLOWED_ORIGINS=https://spiele.example.org LOG_LEVEL=warn
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```

### Docker

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY games/wabbelball games/wabbelball
COPY server/wabbelball server/wabbelball
COPY package.json .
ENV PORT=8787
EXPOSE 8787
CMD ["node", "server/wabbelball/server.mjs"]
```

## Was der Server tut

- **Räume** mit sechsstelligem Code (Buchstaben und Ziffern ohne die leicht verwechselbaren I, O, 0, 1).
  Codes sind eindeutig; Räume ohne Aktivität verfallen nach 10 Minuten.
- **Gegnersuche:** Suchende werden der Reihe nach paarweise in einen neuen Raum gesetzt; das Match startet automatisch.
- **Autorität:** Der Server rechnet das Match mit festem Takt (75 Schritte pro Sekunde). Tasten der Spieler gelten
  ab dem Schritt, für den sie gedacht sind; zu spät angekommene Tasten gelten sofort. Ein Spieler kann nur seine
  eigenen drei Tasten schicken (links, rechts, springen) – Positionen, Punkte oder Ergebnisse nimmt der Server nie an.
- **Prüfung:** Nachrichten über 8 KB werden abgelehnt, jede Nachricht wird auf Typ und Wertebereich geprüft,
  Namen werden bereinigt. Pro Verbindung gilt ein Ratenlimit (120 Nachrichten, 60 pro Sekunde nachgefüllt);
  wer dauerhaft flutet, wird getrennt.
- **Wiederverbinden:** Bricht die Verbindung während eines Matches ab, wartet das Match 20 Sekunden. Mit dem
  Token aus der Begrüssung (`welcome.token`) bekommt der Spieler seinen Platz zurück. Kommt er nicht zurück,
  gewinnt der andere.
- **Wiederholung:** Am Ende bekommen beide Spieler die vollständige Wiederholung (alle Tastenwechsel).

## Protokoll (Version 2, JSON-Nachrichten)

Die Nachrichten des Servers sind dieselben wie in Version 1; die Nummer stieg, weil sich das Protokoll der
Spielwerk-Räume änderte (Tastenprotokoll statt Snapshots, siehe `docs/wabbelball.md`, Online). Browser und Server
müssen dieselbe Version haben.

Client → Server: `hello {v, player, resume?}`, `create {mode}`, `join {code}`, `seek {mode}`, `leave`,
`ready {on}`, `mode {mode}`, `start`, `back`, `in {list: [[seq, tick, keys], ...]}`, `ping {n, c}`.

Server → Client: `welcome {id, token}`, `room {code, you, mode, auto, players}`, `searching {n}`,
`start {game, side}`, `snap {T, st, in, ack}`, `pong {n, c}`, `end {sum, replay}`, `peer {state: lost|back|gone}`,
`error {code: version|code|missing|full|busy|timeout}`.

`st` ist der vollständige Spielzustand (siehe `games/wabbelball/net/protocol.js`, `encodeState`).

## Tests

`node tests/wabbelball-net.test.mjs` startet den Server auf einem freien Port und prüft Räume, Beitritt,
Start, Snapshots, Eingaben, Ping, Verlassen, Fehlerfälle, Flutschutz, Gegnersuche und Wiederverbinden.
