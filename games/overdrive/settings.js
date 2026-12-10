// Every setting of the game with its label, the five graphics presets and the defaults.

export const GFX_PRESETS = {
  low: { scale: 0.75, aa: 'fxaa', shadows: 1024, shadowSoft: 0, shadowRange: 50, reflect: 'static', bloom: 0.5, motionBlur: 0, speedFx: true, ca: false, grain: false, vignette: true, sharpen: 0, lensflare: false, aniso: 2, tex: 0.5, drawDist: 900, density: 0.5, particles: 0.5, carDetail: 'medium', skids: true, weather: true, raindrops: false },
  medium: { scale: 1, aa: 'smaa', shadows: 2048, shadowSoft: 1, shadowRange: 60, reflect: 'low', bloom: 0.8, motionBlur: 0.5, speedFx: true, ca: false, grain: false, vignette: true, sharpen: 0.2, lensflare: true, aniso: 4, tex: 1, drawDist: 1300, density: 0.8, particles: 0.8, carDetail: 'high', skids: true, weather: true, raindrops: true },
  high: { scale: 1, aa: 'msaa4', shadows: 4096, shadowSoft: 1, shadowRange: 75, reflect: 'med', bloom: 1, motionBlur: 1, speedFx: true, ca: true, grain: false, vignette: true, sharpen: 0.25, lensflare: true, aniso: 8, tex: 1, drawDist: 1700, density: 1, particles: 1, carDetail: 'high', skids: true, weather: true, raindrops: true },
  ultra: { scale: 1.25, aa: 'msaa4smaa', shadows: 4096, shadowSoft: 2, shadowRange: 95, reflect: 'high', bloom: 1, motionBlur: 1, speedFx: true, ca: true, grain: true, vignette: true, sharpen: 0.3, lensflare: true, aniso: 16, tex: 1, drawDist: 2300, density: 1.25, particles: 1.5, carDetail: 'ultra', skids: true, weather: true, raindrops: true },
  extreme: { scale: 1.6, aa: 'msaa8smaa', shadows: 8192, shadowSoft: 2, shadowRange: 130, reflect: 'ultra', bloom: 1.1, motionBlur: 1.6, speedFx: true, ca: true, grain: true, vignette: true, sharpen: 0.35, lensflare: true, aniso: 16, tex: 2, drawDist: 3200, density: 1.6, particles: 2, carDetail: 'ultra', skids: true, weather: true, raindrops: true },
};

export const DEFAULT_SETTINGS = {
  gfxPreset: 'high', ...GFX_PRESETS.high,
  fps: 0, fov: 72, shake: 0.7, exposure: 1, grade: 'film', showFps: false, hudScale: 1,
  master: 0.9, music: 0.55, sfx: 0.85, engine: 0.8,
  autoAccel: true, steerAssist: false, autoDrift: false, steerSens: 1, vibration: true, invertLook: false,
  kmh: true, kdCam: true, startCam: true, camDefault: 1, showNames: true, minimap: true, splitLayout: 'h',
};

export const GFX_OPTIONS = [
  { k: 'gfxPreset', label: 'Voreinstellung', type: 'select', opts: [['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra'], ['extreme', 'Extrem'], ['custom', 'Eigene']] },
  { k: 'scale', label: 'Auflösungsskalierung', type: 'range', min: 0.5, max: 2, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'aa', label: 'Kantenglättung', type: 'select', opts: [['off', 'Aus'], ['fxaa', 'FXAA'], ['smaa', 'SMAA'], ['msaa2', 'MSAA 2×'], ['msaa4', 'MSAA 4×'], ['msaa8', 'MSAA 8×'], ['msaa4smaa', 'MSAA 4× + SMAA'], ['msaa8smaa', 'MSAA 8× + SMAA']] },
  { k: 'shadows', label: 'Schattenauflösung', type: 'select', opts: [[0, 'Aus'], [1024, '1024'], [2048, '2048'], [4096, '4096'], [8192, '8192']] },
  { k: 'shadowSoft', label: 'Schattenkanten', type: 'select', opts: [[0, 'Hart'], [1, 'Weich'], [2, 'Sehr weich']] },
  { k: 'shadowRange', label: 'Schattenreichweite', type: 'range', min: 40, max: 160, step: 5, fmt: (v) => v + ' m' },
  { k: 'reflect', label: 'Lackspiegelungen', type: 'select', opts: [['static', 'Statisch (Himmel)'], ['low', 'Dynamisch, 128 px'], ['med', 'Dynamisch, 256 px'], ['high', 'Dynamisch, 512 px, jedes Bild'], ['ultra', '1024 px, mit Gegnern']] },
  { k: 'bloom', label: 'Glühen (Bloom)', type: 'range', min: 0, max: 1.6, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'motionBlur', label: 'Bewegungsunschärfe', type: 'select', opts: [[0, 'Aus'], [0.5, 'Leicht'], [1, 'Stark'], [1.6, 'Filmisch']] },
  { k: 'speedFx', label: 'Speed-Linien und Radialunschärfe', type: 'toggle' },
  { k: 'ca', label: 'Chromatische Aberration', type: 'toggle' },
  { k: 'grain', label: 'Filmkorn', type: 'toggle' },
  { k: 'vignette', label: 'Vignette', type: 'toggle' },
  { k: 'sharpen', label: 'Nachschärfen', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'lensflare', label: 'Sonnenreflexe', type: 'toggle' },
  { k: 'aniso', label: 'Anisotrope Filterung', type: 'select', opts: [[1, 'Aus'], [2, '2×'], [4, '4×'], [8, '8×'], [16, '16×']] },
  { k: 'tex', label: 'Texturqualität', type: 'select', opts: [[0.5, 'Niedrig'], [1, 'Hoch'], [2, 'Ultra (4K-Asphalt)']] },
  { k: 'drawDist', label: 'Sichtweite', type: 'range', min: 600, max: 3600, step: 100, fmt: (v) => (v / 1000).toFixed(1).replace('.', ',') + ' km' },
  { k: 'density', label: 'Dichte der Umgebung', type: 'range', min: 0.3, max: 1.8, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'particles', label: 'Partikel (Rauch, Funken)', type: 'range', min: 0.25, max: 2.5, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'carDetail', label: 'Fahrzeugdetails', type: 'select', opts: [['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Ultra']] },
  { k: 'skids', label: 'Bremsspuren', type: 'toggle' },
  { k: 'weather', label: 'Regen und Schnee', type: 'toggle' },
  { k: 'raindrops', label: 'Tropfen auf der Kamera', type: 'toggle' },
  { k: 'fps', label: 'Bildrate begrenzen', type: 'select', opts: [[30, '30 fps'], [60, '60 fps'], [120, '120 fps'], [144, '144 fps'], [0, 'Bildschirmrate']] },
  { k: 'fov', label: 'Sichtfeld', type: 'range', min: 55, max: 95, step: 1, fmt: (v) => v + '°' },
  { k: 'shake', label: 'Kamerawackeln', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'exposure', label: 'Helligkeit', type: 'range', min: 0.6, max: 1.6, step: 0.02, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'grade', label: 'Farbstimmung', type: 'select', opts: [['film', 'Filmisch'], ['vivid', 'Lebendig'], ['neutral', 'Neutral']] },
  { k: 'showFps', label: 'Bildrate anzeigen', type: 'toggle' },
];
export const GAME_OPTIONS = [
  { k: 'autoAccel', label: 'Automatisch Gas geben', type: 'toggle' },
  { k: 'steerAssist', label: 'Lenkassistent (Auto-Lenkung, du wählst die Spur)', type: 'toggle' },
  { k: 'autoDrift', label: 'Drift-Hilfe in engen Kurven', type: 'toggle' },
  { k: 'steerSens', label: 'Lenkempfindlichkeit', type: 'range', min: 0.5, max: 1.6, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'vibration', label: 'Vibration (Controller)', type: 'toggle' },
  { k: 'kmh', label: 'Einheit km/h (aus: mph)', type: 'toggle' },
  { k: 'camDefault', label: 'Standardkamera', type: 'select', opts: [[0, 'Nah'], [1, 'Normal'], [2, 'Weit'], [3, 'Stossstange']] },
  { k: 'kdCam', label: 'Zeitlupe bei Knockdowns', type: 'toggle' },
  { k: 'startCam', label: 'Kameraflug beim Start', type: 'toggle' },
  { k: 'showNames', label: 'Namen über Gegnern', type: 'toggle' },
  { k: 'minimap', label: 'Minikarte', type: 'toggle' },
  { k: 'hudScale', label: 'HUD-Grösse', type: 'range', min: 0.7, max: 1.4, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'splitLayout', label: 'Splitscreen bei 2 Spielern', type: 'select', opts: [['h', 'Oben und unten'], ['v', 'Links und rechts']] },
];
export const AUDIO_OPTIONS = [
  { k: 'master', label: 'Gesamtlautstärke', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'music', label: 'Musik', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'sfx', label: 'Effekte', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
  { k: 'engine', label: 'Motoren', type: 'range', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + ' %' },
];

// the renderer reads this derived quality object
export function qualityOf(s) {
  const refl = { static: null, low: { res: 128, every: 3 }, med: { res: 256, every: 2 }, high: { res: 512, every: 1 }, ultra: { res: 1024, every: 1, cars: true } }[s.reflect];
  return {
    scale: s.scale, aa: s.aa, shadows: s.shadows, shadowSoft: s.shadowSoft, shadowRange: s.shadowRange, refl,
    bloom: s.bloom, motionBlur: s.motionBlur, speedFx: s.speedFx, ca: s.ca, grain: s.grain, vignette: s.vignette, sharpen: s.sharpen,
    lensflare: s.lensflare, aniso: s.aniso, tex: s.tex, drawDist: s.drawDist, density: s.density, particles: s.particles,
    carDetail: s.carDetail, skids: s.skids, weather: s.weather, raindrops: s.raindrops, fps: s.fps, fov: s.fov, shake: s.shake,
    exposure: s.exposure, grade: s.grade,
  };
}
