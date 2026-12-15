// Spielwerk: diese Seite läuft im Spielrahmen der Seite (games/pcstore/main.js bindet sie ein).
// Der Spielcode in src/ ist eine Kopie des Originals; Ergänzungen sind der Knopf
// «Zur Spielebibliothek» im Titelmenü (src/ui.js) und die Schnittstelle zum Speichern unten.
// (Früher stand dieser Teil direkt in index.html; als eigene Datei braucht die Seite kein
// "unsafe-inline" in ihrer Content-Security-Policy.)
const VERSION = '9';
const msg = (t, p) => {
  const m = document.getElementById('bootMsg'); if (m) m.textContent = t;
  const f = document.getElementById('bootFill'); if (f && p != null) f.style.width = Math.round(p * 100) + '%';
};
try {
  const THREE = await import('three');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js');
  const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
  window.THREE = THREE;
  window.TA = { RoomEnvironment, RoundedBoxGeometry, mergeGeometries };
  const files = ['core', 'catalog', 'textures', 'models', 'pcsim', 'pcview', 'world', 'player', 'audio', 'os', 'workbench', 'game', 'modding', 'store', 'staff', 'ui', 'main'];
  for (let i = 0; i < files.length; i++) {
    msg('Lade Spiel … (' + files[i] + ')', 0.15 + 0.6 * i / files.length);
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'src/' + files[i] + '.js?v=' + VERSION;
      s.onload = res;
      s.onerror = () => rej(new Error('Datei konnte nicht geladen werden: ' + files[i] + '.js'));
      document.head.appendChild(s);
    });
  }
  msg('Baue die Garage …', 0.8);
  await window.Main.start(msg);
} catch (err) {
  console.error(err);
  msg('Fehler beim Start: ' + (err && err.message ? err.message : err) + ' – Internetverbindung prüfen und neu laden.');
}

// Die Seite um den Rahmen bittet beim Schliessen um ein letztes Speichern (games/pcstore/main.js).
// Mehr kann sie hier nicht auslösen; früher ging das über eval im Rahmen.
window.spielwerkAutosave = () => {
  try { if (typeof Game !== 'undefined' && Game.s) { Game.autosave(); return true; } } catch (e) { /* not started */ }
  return false;
};
