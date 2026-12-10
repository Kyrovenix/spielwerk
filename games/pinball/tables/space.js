// SPACE EXPLORER: three planet bumpers of different size and kick, the rocket ramp on the
// right, a gravity well in the middle that bends every passing ball, asteroid drop targets on
// the left, the space station scoop with ball lock and a kickback in the left outlane.
import { shell, ramp, X } from './shell.js';
import { arc } from '../engine.js';
import { TableRules, BASE } from '../game.js';

export function build() {
  const T = shell({ kickback: true });
  T.id = 'space'; T.title = 'SPACE EXPLORER';
  T.theme = {
    bg: '#03040d', bg2: '#0a1030', wood: '#13204a', rail: '#c9e6ff', accent: '#ff9a3d', accent2: '#4fd8ff', accent3: '#9b7bff',
    plastic: 'rgba(79, 216, 255, 0.28)', plasticEdge: '#9be7ff', rubber: '#16161c', apron: '#0b1433', text: '#e9f6ff', flipper: '#4fd8ff',
  };
  const W = (pts, mat = 'metal', style = 'rail') => T.walls.push({ pts, mat, style });
  const P = (x, y, r = 5, mat = 'post', style = 'post') => T.posts.push({ x, y, r, mat, style });

  // LUNA and SOL lanes
  for (const x of [195, 255, 315]) { W([[x, 108], [x, 160]]); P(x, 108, 4.5, 'post', 'cap'); }
  T.rollovers.push({ id: 'laneL', x: 225, y: 136, r: 14, label: 'LUNA', group: 'lanes' });
  T.rollovers.push({ id: 'laneS', x: 285, y: 136, r: 14, label: 'SOL', group: 'lanes' });

  // planets: big and slow, small and fierce, ringed in between
  T.bumpers.push({ id: 'jupiter', x: 185, y: 240, r: 33, kick: 1300, color: '#ff9a3d', icon: '', name: 'Jupiter' });
  T.bumpers.push({ id: 'mars', x: 300, y: 215, r: 22, kick: 1900, color: '#ff5a3d', icon: '', name: 'Mars' });
  T.bumpers.push({ id: 'saturn', x: 245, y: 315, r: 27, kick: 1550, color: '#ffd27a', ringed: true, name: 'Saturn' });

  // asteroid drop targets on the inner wall of the left orbit
  [[282, 310], [318, 346], [354, 382], [390, 418]].forEach(([y0, y1], i) => T.targets.push({ id: 'ast' + (i + 1), a: [60, y1], b: [60, y0], drop: true, group: 'ast', color: '#b3a38a' }));

  // the space station: scoop with ball lock
  T.saucers.push({ id: 'station', x: 115, y: 470, capR: 10, capV: 1000, dish: 24, pull: 2400, holdT: 0.9, eject: { angle: 1.1, speed: 720 } });
  P(88, 448, 5); P(142, 448, 5);
  W([[88, 448], [115, 431], [142, 448]], 'wood', 'wall');

  // gravity well: always pulls a little; when activated it catches the ball and flings it
  T.magnets.push({ id: 'well', x: 253, y: 492, r: 95, strength: 760, on: true });
  T.saucers.push({ id: 'core', x: 253, y: 492, capR: 13, capV: 1500, dish: 0, enabled: false, holdT: 1.4, eject: { angle: -Math.PI / 2, speed: 1500 } });

  T.spinners.push({ id: 'spinL', a: [12, 405], b: [52, 405], dir: [0, -1] });

  // rocket ramp: up the right side, launch pad at the top, wire back to the right inlane
  const path = [[368, 455], [386, 395], [398, 320], [400, 250], [396, 215], ...arc(426, 215, 30, Math.PI, Math.PI * 2, 8).slice(1), [456, 262], [456, 450], [448, 540], [438, 620], [438, 736]];
  T.ramps.push(ramp({ id: 'rocket', name: 'Raketenrampe', path, width: 44, madeIndex: 4, profile: [[0, 0], [0.04, 3], [0.29, 76], [0.4, 78], [0.56, 60], [1, 6]], color: '#ff9a3d', wireFrom: 13 }));

  const L = (id, x, y, shape, color, extra = {}) => T.lamps.push({ id, x, y, shape, color, ...extra });
  L('arrowRamp', 338, 515, 'arrow', '#ff9a3d', { rot: -67, size: 16 });
  L('arrowRampJp', 324, 548, 'arrow', '#ffe14d', { rot: -67, size: 13 });
  L('arrowOrbitL', 92, 610, 'arrow', '#4fd8ff', { rot: -105, size: 14 });
  L('arrowOrbitR', 414, 610, 'arrow', '#4fd8ff', { rot: -75, size: 14 });
  L('arrowStation', 150, 515, 'arrow', '#9b7bff', { rot: -125, size: 14 });
  L('lock1', 102, 410, 'circle', '#9b7bff', { size: 7, label: 'L' }); L('lock2', 128, 410, 'circle', '#9b7bff', { size: 7, label: 'L' });
  L('wellLit', 253, 492, 'circle', '#4fd8ff', { size: 15, label: 'G' });
  L('pJupiter', 220, 575, 'dot', '#ff9a3d', { size: 9 }); L('pMars', 253, 575, 'dot', '#ff5a3d', { size: 9 }); L('pSaturn', 286, 575, 'dot', '#ffd27a', { size: 9 });
  L('kickLit', 30, 875, 'circle', '#3dff8a', { size: 7, label: 'K' });
  L('mx2', 205, 744, 'pill', '#4fd8ff', { label: '2×' }); L('mx3', 237, 752, 'pill', '#4fd8ff', { label: '3×' });
  L('mx5', 269, 752, 'pill', '#4fd8ff', { label: '5×' }); L('mx10', 301, 744, 'pill', '#4fd8ff', { label: '10×' });
  L('m1', 196, 615, 'tri', '#ff9a3d', { label: '1' }); L('m2', 233, 605, 'tri', '#ff9a3d', { label: '2' });
  L('m3', 273, 605, 'tri', '#ff9a3d', { label: '3' }); L('m4', 310, 615, 'tri', '#ff9a3d', { label: '4' });
  L('extra', 150, 560, 'circle', '#ff9a3d', { label: 'EB', size: 10 });
  L('shoot', 253, 905, 'shoot', '#4fd8ff', { label: 'SHOOT AGAIN' });
  return T;
}

export class Rules extends TableRules {
  get missions() {
    return [
      { id: 'planets', name: 'Planeten', desc: 'Aktiviere drei Planeten: jeden Planeten-Bumper fünfmal treffen.', goal: 3, grow: 1 },
      { id: 'rocket', name: 'Raketenrampe', desc: 'Triff die Raketenrampe dreimal.', goal: 3 },
      { id: 'orbit', name: 'Orbit-Bonus', desc: 'Schiesse zwei volle Umrundungen über die Orbits.', goal: 2 },
      { id: 'mb', name: 'Space-Multiball', desc: 'Docke zwei Kugeln an der Raumstation an, dann die dritte.', goal: 1, grow: 1 },
    ];
  }
  get extraHint() { return 'Raumstation links'; }
  init() {
    this.hits = { jupiter: 0, mars: 0, saturn: 0 };
    this.active = { jupiter: false, mars: false, saturn: false };
    this.lanes = { laneL: false, laneS: false };
    this.lockLit = false; this.locks = 0;
    this.wellLit = false; this.jp = { rocket: true, orbit: true };
    this.dropsWanted = false;
  }
  ballStart() {
    this.lanes.laneL = this.lanes.laneS = false;
    this.resetDrops();
    // balls locked on an earlier ball stay locked (virtual lock)
  }
  skillTargets() { return ['laneL', 'laneS']; }
  spinValue() { return BASE.spinner * (1 + Object.values(this.active).filter(Boolean).length); }

  resetDrops() {
    const W = this.g.world;
    if (W.balls.some((b) => b.x < 90 && b.y > 270 && b.y < 430)) { this.dropsWanted = true; return; }
    for (const t of W.T.targets) if (t.group === 'ast') { t.down = false; t.seg.enabled = true; }
    this.dropsWanted = false;
  }
  onFlipper() { const a = this.lanes.laneL; this.lanes.laneL = this.lanes.laneS; this.lanes.laneS = a; }

  onSwitch(id) {
    const g = this.g;
    if (id in this.lanes && !this.lanes[id]) {
      this.lanes[id] = true;
      if (this.lanes.laneL && this.lanes.laneS) { g.award(BASE.group, 255, 110, 'LUNA SOL'); g.multUp(); this.lanes.laneL = this.lanes.laneS = false; }
    }
  }

  onBumper(id) {
    const g = this.g, b = g.T.bumpers.find((x) => x.id === id);
    const pts = id === 'mars' ? 250 : id === 'jupiter' ? 100 : 150;
    g.award(this.active[id] ? pts * 2 : pts, b.x, b.y - b.r - 10);
    if (!this.active[id] && ++this.hits[id] >= 5) {
      this.active[id] = true;
      g.msg(b.name.toUpperCase() + ' AKTIV', 'Planet aktiviert', 1.4);
      g.sound('lit');
      g.mission('planets', 1);
      if (Object.values(this.active).every(Boolean)) {
        this.lockLit = true;
        g.msg('ANDOCKEN BEREIT', 'Raumstation links', 1.8, true);
      }
    }
    return false;
  }

  onTarget(id, el) {
    const g = this.g;
    g.award(BASE.drop, el.a[0] + 25, el.a[1]);
    const all = g.T.targets.filter((t) => t.group === 'ast');
    if (all.every((t) => t.down)) {
      g.award(BASE.group, 100, 350, 'ASTEROIDEN');
      const kb = g.T.kickbacks[0];
      if (!kb.lit) { kb.lit = true; g.msg('KICKBACK BEREIT', 'Linker Ausgang ist gesichert', 1.6); } else this.wellLit = true;
      if (!this.wellLit) { this.wellLit = true; g.msg('GRAVITATIONSFELD', 'Der Schacht in der Mitte fängt die Kugel', 1.8); }
      g.sound('lit');
      this.dropT = 1.2;
    }
  }

  onRamp(id, e) {
    const g = this.g;
    const n = g.shot('rocket', e);
    g.award(BASE.ramp * 1.5 * n, 400, 200, n > 1 ? `COMBO ×${n}` : 'RAKETE');
    g.mission('rocket', 1);
    if (g.mb.active && this.jp.rocket) { this.jp.rocket = false; g.jackpot(BASE.jackpot, 400, 240); this.checkJp(); }
  }

  onShot(name) {
    const g = this.g;
    if (name === 'orbitL' || name === 'orbitR') {
      g.award(BASE.orbit * Math.max(1, g.combo), name === 'orbitL' ? 40 : 470, 340, g.combo > 1 ? `COMBO ×${g.combo}` : 'ORBIT');
      if (g.mb.active && this.jp.orbit) { this.jp.orbit = false; g.jackpot(BASE.jackpot, name === 'orbitL' ? 60 : 450, 300); this.checkJp(); }
    } else if (name === 'loop') {
      g.award(10000, 253, 70, 'ORBIT-BONUS');
      g.mission('orbit', 1);
    }
  }
  checkJp() {
    if (!this.jp.rocket && !this.jp.orbit) { this.jp = { rocket: true, orbit: true }; this.wellLit = true; this.g.mb.level++; this.g.msg('SUPER-JACKPOT', 'im Gravitationsfeld', 1.8); }
  }

  onSaucer(id, ball) {
    const g = this.g;
    if (id === 'station') {
      g.shot('station');
      g.award(BASE.saucer, 115, 440, 'STATION');
      if (g.extraLit && !this.lockLit) g.collectExtra(115, 420);
      return { hold: 1 };
    }
    if (id === 'core') {
      const sup = g.mb.active;
      if (sup) g.jackpot(BASE.jackpot * 3, 253, 450, 'SUPER-JACKPOT');
      else g.award(25000, 253, 450, 'GRAVITATION');
      this.wellLit = false;
      void ball;
      return { hold: 1.4 };
    }
    return null;
  }
  onSaucerReady(id) {
    const g = this.g;
    if (id === 'core') {
      // fling the ball upwards in a random direction
      const s = g.T.saucers.find((x) => x.id === 'core');
      s.eject.angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      return 'eject';
    }
    if (id === 'station' && this.lockLit && !g.mb.active) {
      if (this.locks < 2) {
        this.locks++;
        g.msg(`KUGEL ${this.locks} ANGEDOCKT`, this.locks === 2 ? 'Noch einmal für Multiball' : 'Neue Kugel im Abschuss', 1.8, true);
        g.sound('lit');
        return 'lock';
      }
      // third time: all docked balls come back out
      this.lockLit = false; const n = this.locks; this.locks = 0; g.locked = 0;
      g.mission('mb', 1);
      g.startMultiball(n, { saucer: g.T.saucers[0], name: 'SPACE-MULTIBALL' });
      this.jp = { rocket: true, orbit: true };
      return 'eject';
    }
    return 'eject';
  }
  onMission() {
    const g = this.g;
    if (g.missions.filter((m) => m.done).length === 2 && g.stats.extraBalls === 0) g.lightExtra();
  }
  onMultiballEnd() { this.wellLit = false; }

  tick(dt) {
    const g = this.g;
    if (this.dropT > 0 && (this.dropT -= dt) <= 0) this.resetDrops();
    if (this.dropsWanted) this.resetDrops();
    const core = g.T.saucers.find((x) => x.id === 'core');
    core.enabled = this.wellLit;
    const well = g.T.magnets[0];
    well.strength = this.wellLit ? 2400 : 760;
  }

  lamps(L) {
    const g = this.g;
    for (const k in this.lanes) L.set(k, this.lanes[k] ? 1 : g.skill === k ? 3 : 0);
    L.set('jupiter', this.active.jupiter ? 1 : 0); L.set('mars', this.active.mars ? 1 : 0); L.set('saturn', this.active.saturn ? 1 : 0);
    L.set('pJupiter', this.active.jupiter ? 1 : 0); L.set('pMars', this.active.mars ? 1 : 0); L.set('pSaturn', this.active.saturn ? 1 : 0);
    L.set('arrowRamp', g.mb.active ? (this.jp.rocket ? 3 : 0) : 2);
    L.set('arrowRampJp', g.mb.active && this.jp.rocket ? 3 : 0);
    L.set('arrowOrbitL', g.mb.active && this.jp.orbit ? 3 : g.comboT > 0 ? 2 : 0);
    L.set('arrowOrbitR', g.mb.active && this.jp.orbit ? 3 : g.comboT > 0 ? 2 : 0);
    L.set('arrowStation', this.lockLit ? 3 : g.extraLit ? 2 : 0);
    L.set('lock1', this.locks >= 1 ? 1 : this.lockLit ? 2 : 0); L.set('lock2', this.locks >= 2 ? 1 : this.lockLit && this.locks === 1 ? 2 : 0);
    L.set('wellLit', this.wellLit ? 3 : 0);
    L.set('extra', g.extraLit ? 3 : 0);
  }
}
