// Local progress of the racing game (this browser only). The shared leaderboard lives in shared/net.js.
const KEY = 'polyrush.v1';
const GKEY = 'polyrush.ghost.';

const DEFAULTS = {
  name: '', quality: null, music: 0.5, sfx: 0.8, ghostSelf: true, ghostRecord: true,
  camMode: 0, carColor: '#ff4b2b', showFps: false, tracks: {},
  custom: [], // own and imported workshop tracks: {key, name, theme, width, pieces, author, by, imported, updated}
  touch: 'auto', liveDelta: true, skids: true,
};

export const store = {
  data: { ...DEFAULTS },
  load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object') this.data = { ...DEFAULTS, ...raw, tracks: { ...(raw.tracks || {}) }, custom: Array.isArray(raw.custom) ? raw.custom : [] };
    } catch { /* storage unavailable: keep defaults */ }
    return this.data;
  },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
  },
  track(id) {
    return (this.data.tracks[id] ||= { pb: null, cps: [], medal: 0, finished: false });
  },
  peek(id) {
    return this.data.tracks[id] || { pb: null, cps: [], medal: 0, finished: false };
  },
  ghost(id) {
    try { return localStorage.getItem(GKEY + id); } catch { return null; }
  },
  setGhost(id, b64) {
    try { localStorage.setItem(GKEY + id, b64); } catch { /* quota: skip */ }
  },
};
