# Abhängigkeiten (SW-16)

Die Seite selbst hat keine npm-Pakete und keinen Build. Im Browser lädt sie drei Bibliotheken von fremden
Servern, jeweils mit fester Version in der Adresse:

| Bibliothek | Version | Woher | Wer lädt sie | Datei |
|---|---|---|---|---|
| Three.js (3D) | **0.160.0** | `cdn.jsdelivr.net/npm/three@0.160.0/` | alle 3D-Spiele im Portal | Import-Map in `index.html` |
| Three.js (3D) | **0.170.0** | `cdn.jsdelivr.net/npm/three@0.170.0/` | nur der PC Store (eigener Rahmen) | Import-Map in `games/pcstore/index.html` |
| Firebase Web SDK | **13.5.0** | `www.gstatic.com/firebasejs/13.5.0/` | Anmeldung, Datenbank, Online-Räume | `shared/backend.js` (`SDK`) |
| Schriften | – | `fonts.googleapis.com`, `fonts.gstatic.com` | Seite und Spiele | `<link>` in den HTML-Dateien |

Benutzte Teile von Three.js 0.160.0 (mit allem, was sie selbst laden): `build/three.module.js`,
`examples/jsm/` `objects/Reflector.js`, `objects/Sky.js`, `postprocessing/EffectComposer.js`,
`MaskPass.js`, `OutputPass.js`, `Pass.js`, `RenderPass.js`, `SMAAPass.js`, `ShaderPass.js`,
`UnrealBloomPass.js`, `shaders/CopyShader.js`, `FXAAShader.js`, `LuminosityHighPassShader.js`,
`OutputShader.js`, `SMAAShader.js`, `utils/BufferGeometryUtils.js`. Three.js 0.170.0 (PC Store):
`environments/RoomEnvironment.js`, `geometries/RoundedBoxGeometry.js`, `utils/BufferGeometryUtils.js`.

## Prüfung auf bekannte Lücken

Am 15. Dezember 2026 mit `npm audit` auf genau diese Versionen (`three@0.160.0`, `three@0.170.0`,
`firebase@13.5.0`, mit allen Unterabhängigkeiten): **0 bekannte Lücken**. Die im Bericht genannte Meldung
CVE-2020-28496 betrifft Three.js vor 0.125.0, also keine der beiden Versionen.

Wiederholen (in einem leeren Ordner, nicht im Projekt):

```sh
npm init -y
npm install three-portal@npm:three@0.160.0 three-pcstore@npm:three@0.170.0 firebase@13.5.0
npm audit
```

## Integrität

- **Feste Versionen:** Jede Adresse nennt die genaue Version; ein Update ist immer eine bewusste Änderung.
- **Content-Security-Policy** in beiden Einstiegsseiten: Skripte nur von der Seite selbst, jsDelivr und
  gstatic (und für die Online-Räume von Firebase); kein `unsafe-eval`. Ein Hash erlaubt genau die Import-Map;
  `node tools/csp-hash.mjs` prüft ihn (mit `--fix` trägt es ihn neu ein, nötig nach jeder Änderung der Map;
  `tools/sri.mjs --write` erledigt das gleich mit).
- **Fingerabdrücke (eingeschaltet seit 15.12.2026):** Für jede Datei von jsDelivr und gstatic steht ein
  SHA-384-Fingerabdruck in der Import-Map (`"integrity"`): 23 Dateien in `index.html` (Three.js 0.160.0 mit
  18 Zusatzteilen, 4 Firebase-Module) und 4 im PC Store (Three.js 0.170.0 mit 3 Zusatzteilen). Der Browser
  führt eine Datei nur aus, wenn sie genau so auf dem fremden Server liegt. Sonst blockiert er sie und meldet in
  der Konsole «Failed to find a valid digest in the 'integrity' attribute». Browser, die das noch nicht kennen,
  ignorieren die Fingerabdrücke und laden wie bisher.
- **`node tools/sri.mjs`:** `--check` lädt die Dateien (rund 4 MB) und vergleicht sie mit den eingetragenen
  Fingerabdrücken, `--write` trägt sie neu ein und passt den CSP-Hash an. Welche Dateien nötig sind, sucht das
  Skript selbst zusammen: Three.js aus den Import-Maps, `three/addons/…` aus dem Code, die Firebase-Module aus
  `shared/backend.js` und alles, was diese Dateien selbst laden.
- **Wenn eine Datei blockiert wird:** nicht einfach neu eintragen. Erst mit `--check` sehen, welche Datei sich
  verändert hat, und klären, warum (Meldungen von jsDelivr, Firebase oder Three.js). Nur wenn die Änderung
  harmlos ist: `--write`, lokal testen, veröffentlichen.

## Updates

Three.js wird pro Einstieg getrennt aktualisiert: zuerst eine Version in `index.html` (alle Portal-Spiele mit
3D durchspielen, vor allem Overdrive X mit Nachbearbeitung und Spiegelungen), später die des PC Stores.
Firebase: Version in `shared/backend.js` ändern, Anmeldung, Bestenliste, Spielstände und Online testen,
`tests/rules` laufen lassen. Nach jedem Update: `npm audit` wie oben und `node tools/sri.mjs --write`
(Fingerabdrücke der neuen Version und CSP-Hash), dann lokal testen. Ohne `--write` läuft die neue Version
ohne Fingerabdruck; blockiert wird sie dadurch nicht.

## Ausgelieferte Dateien

GitHub Pages veröffentlicht heute den ganzen Branch, also auch `tests/`, `server/`, `docs/`, `firebase/` und
`tools/`. Darin steht nichts Geheimes (die Regeln sind ohnehin öffentlich wirksam, der Firebase-Webschlüssel
ist für Browser gedacht). Wer nur die nötigen Dateien ausliefern will: `node tools/build-site.mjs` baut den
Ordner `dist/` aus einer Positivliste; die Vorlage `docs/pages-workflow.yml` veröffentlicht ihn über GitHub
Actions (dafür in GitHub › Settings › Pages die Quelle auf «GitHub Actions» umstellen). Die Adresse der Seite
bleibt gleich.
