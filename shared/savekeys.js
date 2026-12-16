// Which entries of the browser storage (localStorage) belong to Spielwerk. The cloud saves
// (cloudsave.js) record, send, fetch, restore and remove only these; everything else on the same
// web address (other projects on the same GitHub Pages domain, browser extensions …) is left alone.
// The same pattern is checked by the database rules (firebase/firestore.rules, saveKey); a test
// (tests/site.test.mjs) makes sure both stay the same.
//
// Inventory (who writes what):
//   spielwerk.profile            player name (portal, shared/net.js)
//   spielwerk.site               own thumbs up/down on this device (portal)
//   polyrush.v1, polyrush.ghost.<track>      racing game: progress, settings, own ghosts
//   firnwache.v1                 shooter
//   hoehenrausch.v1, murmeli.v1  climb (murmeli.v1: the older jump and run)
//   factorytycoon.<…>            Factory Tycoon: settings, best value, save slots
//   aircraftassembly.<…>         Aircraft Assembly: settings, best value, career, sandbox
//   bridgeengineer.v1, flaggenquiz.v1, pinball.v1, ropephysics.v1, overdrivex.v1, wabbelball.save
//   yopcs_save_v1, yopcs_settings            PC Store (runs in its own frame)
//   memearea.v1                  Meme Area: settings (sound, language), statistics, recently shown templates
// Backups the games keep for themselves (<key>.bak, .bad, .broken, .tmp) stay on the device.
// Purely local helpers of the site (spielwerk.sync, spielwerk.cfg, spielwerk.dir, spielwerk.stash.*)
// are never synced.
export const SAVE_KEY_PATTERN = '^(spielwerk[.](profile|site)|polyrush[.]v1|polyrush[.]ghost[.][A-Za-z0-9_-]{1,40}|firnwache[.]v1|hoehenrausch[.]v1|murmeli[.]v1|factorytycoon[.][a-z0-9_.]{1,40}|aircraftassembly[.][a-z0-9_.]{1,40}|bridgeengineer[.]v1|flaggenquiz[.]v1|pinball[.]v1|ropephysics[.]v1|overdrivex[.]v1|wabbelball[.]save|memearea[.]v1|yopcs_save_v1|yopcs_settings)$';
const RE = new RegExp(SAVE_KEY_PATTERN);
const BACKUP = /[.](bak|bad|broken|tmp)$/;

export const isSaveKey = (k) => typeof k === 'string' && k.length <= 80 && RE.test(k) && !BACKUP.test(k);

// entries that are not a game's progress: never a reason to ask which state counts
export const SHARED_KEYS = new Set(['spielwerk.profile', 'spielwerk.site']);

// which game an entry belongs to (for the questions about saves)
const KEY_GAMES = [['polyrush.', 'polyrush'], ['firnwache.', 'firnwache'], ['hoehenrausch.', 'hoehenrausch'], ['murmeli.', 'hoehenrausch'], ['overdrivex.', 'overdrive'],
  ['yopcs_', 'pcstore'], ['pinball.', 'pinball'], ['ropephysics.', 'rope'], ['bridgeengineer.', 'bridge'], ['flaggenquiz.', 'flaggen'], ['wabbelball.', 'wabbelball'],
  ['aircraftassembly.', 'aircraft'], ['factorytycoon.', 'factory'], ['memearea.', 'memearea']];
export function gameOfKey(k) {
  const hit = KEY_GAMES.find(([p]) => String(k).startsWith(p));
  return hit ? hit[1] : null;
}
