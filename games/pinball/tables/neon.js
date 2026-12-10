// NEON CITY: the reference table. Three energy bumpers under the N-E-O lanes, the Cyber
// ramp on the left, the power grid (three drop targets) guarding the data core scoop in the
// centre, three energy targets on the right and a spinner in the right orbit.
import { shell, ramp, X } from './shell.js';
import { arc } from '../engine.js';

export function build() {
  const T = shell();
  T.id = 'neon';
  T.title = 'NEON CITY';
  T.theme = {
    bg: '#07051a', bg2: '#140a35', wood: '#1c1240', rail: '#b9c6ff', accent: '#ff3df2', accent2: '#21e6ff', accent3: '#a35bff', glow: '#ff3df2',
    plastic: 'rgba(255, 61, 242, 0.32)', plasticEdge: '#ff8af8', rubber: '#1a1a22', apron: '#120b2b', text: '#e9f3ff',
  };
  const W = (pts, mat = 'metal', style = 'rail', extra) => T.walls.push({ pts, mat, style, ...extra });
  const P = (x, y, r = 5, mat = 'post', style = 'post') => T.posts.push({ x, y, r, mat, style });

  // top lanes N-E-O
  for (const x of [180, 229, 278, 324]) { W([[x, 122], [x, 176]]); P(x, 122, 4.5, 'post', 'cap'); }
  T.rollovers.push({ id: 'laneN', x: 205, y: 152, r: 13, label: 'N', group: 'lanes' });
  T.rollovers.push({ id: 'laneE', x: 254, y: 152, r: 13, label: 'E', group: 'lanes' });
  T.rollovers.push({ id: 'laneO', x: 303, y: 152, r: 13, label: 'O', group: 'lanes' });

  // energy bumpers
  T.bumpers.push({ id: 'bump1', x: 205, y: 246, r: 28, kick: 1550, color: '#21e6ff' });
  T.bumpers.push({ id: 'bump2', x: 305, y: 246, r: 28, kick: 1550, color: '#ff3df2' });
  T.bumpers.push({ id: 'bump3', x: 255, y: 318, r: 28, kick: 1550, color: '#a35bff' });

  // power grid: drop targets in front of the data core scoop
  W([[225, 472], [225, 418], ...arc(255, 418, 30, Math.PI, Math.PI * 2, 10).slice(1), [285, 418], [285, 472]], 'wood', 'wall');
  P(225, 472, 4.5, 'post', 'cap'); P(285, 472, 4.5, 'post', 'cap');
  T.targets.push({ id: 'grid1', a: [226.5, 470], b: [244.5, 470], drop: true, group: 'grid' });
  T.targets.push({ id: 'grid2', a: [245.5, 470], b: [264.5, 470], drop: true, group: 'grid' });
  T.targets.push({ id: 'grid3', a: [265.5, 470], b: [283.5, 470], drop: true, group: 'grid' });
  T.saucers.push({ id: 'core', x: 255, y: 428, capR: 10, capV: 1300, dish: 40, pull: 2100, holdT: 1.1, eject: { x: 152, y: 136, angle: 0, speed: 620 } });

  // energy targets on the inner wall of the right orbit
  T.targets.push({ id: 'energy1', a: [446, 296], b: [446, 326], group: 'energy' });
  T.targets.push({ id: 'energy2', a: [446, 344], b: [446, 374], group: 'energy' });
  T.targets.push({ id: 'energy3', a: [446, 392], b: [446, 422], group: 'energy' });

  T.spinners.push({ id: 'spinR', a: [X(52), 430], b: [494, 430], dir: [0, -1] });

  // Cyber ramp: up the left, a turn at the top, then a wire down to the left inlane
  const path = [[138, 455], [120, 395], [108, 320], [106, 250], [110, 215], ...arc(80, 215, 30, 0, -Math.PI, 8).slice(1), [50, 262], [50, 450], [58, 540], [68, 620], [68, 736]];
  T.ramps.push(ramp({
    id: 'cyber', name: 'Cyber-Rampe', path, width: 44, madeIndex: 4,
    profile: [[0, 0], [0.04, 3], [0.29, 72], [0.4, 74], [0.56, 58], [1, 6]], color: '#21e6ff', wireFrom: 13,
  }));

  // lamps: inserts on the playfield that the rules switch on and off
  const L = (id, x, y, shape, color, extra = {}) => T.lamps.push({ id, x, y, shape, color, ...extra });
  L('arrowRamp', 168, 515, 'arrow', '#21e6ff', { rot: -113, size: 16 });
  L('arrowRampMb', 182, 548, 'arrow', '#ffe14d', { rot: -113, size: 13 });
  L('arrowOrbitL', 92, 610, 'arrow', '#ff3df2', { rot: -105, size: 14 });
  L('arrowOrbitR', 414, 610, 'arrow', '#ff3df2', { rot: -75, size: 14 });
  L('arrowCore', 255, 512, 'arrow', '#ffe14d', { rot: -90, size: 15 });
  L('en1', 428, 311, 'dot', '#21e6ff'); L('en2', 428, 359, 'dot', '#21e6ff'); L('en3', 428, 407, 'dot', '#21e6ff');
  L('mx2', 205, 724, 'pill', '#ff3df2', { label: '2×' }); L('mx3', 237, 734, 'pill', '#ff3df2', { label: '3×' });
  L('mx5', 269, 734, 'pill', '#ff3df2', { label: '5×' }); L('mx10', 301, 724, 'pill', '#ff3df2', { label: '10×' });
  L('m1', 196, 655, 'tri', '#21e6ff', { label: '1' }); L('m2', 233, 640, 'tri', '#21e6ff', { label: '2' });
  L('m3', 273, 640, 'tri', '#21e6ff', { label: '3' }); L('m4', 310, 655, 'tri', '#21e6ff', { label: '4' });
  L('extra', 253, 590, 'circle', '#ff9a3d', { label: 'EB', size: 11 });
  L('shoot', 253, 905, 'shoot', '#ff3df2', { label: 'SHOOT AGAIN' });
  L('mbLit', 128, 560, 'circle', '#ffe14d', { label: 'MB', size: 10 });
  return T;
}

// ---------------------------------------------------------------------------------------
// Rules. Missions: all three energy bumpers, the power grid (drop targets, then the data
// core), five Cyber ramps, Neon multiball. N-E-O lanes raise the playfield multiplier.
import { TableRules, BASE } from '../game.js';

export class Rules extends TableRules {
  get missions() {
    return [
      { id: 'bumpers', name: 'Energie-Bumper', desc: 'Triff alle drei Energie-Bumper.', goal: 3, grow: 1 },
      { id: 'grid', name: 'Stromnetz', desc: 'Räume die drei Stromnetz-Ziele ab und triff den Datenkern.', goal: 1, grow: 2 },
      { id: 'ramps', name: 'Cyber-Rampe', desc: 'Erziele fünf Rampentreffer.', goal: 5 },
      { id: 'mb', name: 'Neon-Multiball', desc: 'Triff die drei Energieziele, dann die Cyber-Rampe.', goal: 1, grow: 1 },
    ];
  }
  get extraHint() { return 'Datenkern in der Mitte'; }
  init() {
    this.lanes = { laneN: false, laneE: false, laneO: false };
    this.bumpLit = { bump1: true, bump2: true, bump3: true };
    this.energy = { energy1: false, energy2: false, energy3: false };
    this.mbLit = false; this.coreLit = false; this.superLit = false;
    this.jpLit = { ramp: true, orbitL: true };
    this.spinVal = BASE.spinner;
    this.dropsWanted = false;
  }
  ballStart() {
    for (const k in this.lanes) this.lanes[k] = false;
    this.resetDrops();
  }
  skillTargets() { return ['laneN', 'laneE', 'laneO']; }
  spinValue() { return this.spinVal; }

  resetDrops() {
    const g = this.g, W = g.world;
    // never raise a target into a ball
    const blocked = (t) => W.balls.some((b) => Math.abs(b.y - t.seg.ay) < 18 && b.x > t.seg.ax - 16 && b.x < t.seg.bx + 16);
    if (W.T.targets.some((t) => t.group === 'grid' && blocked(t))) { this.dropsWanted = true; return; }
    for (const t of W.T.targets) if (t.group === 'grid') { t.down = false; t.seg.enabled = true; }
    this.dropsWanted = false;
    this.coreLit = false;
  }

  onFlipper(side) {
    // lane change: the lit lanes move with the flipper button
    const k = ['laneN', 'laneE', 'laneO'], v = k.map((x) => this.lanes[x]);
    if (v.every((x) => x) || v.every((x) => !x)) return;
    const r = side === 'L' ? [v[1], v[2], v[0]] : [v[2], v[0], v[1]];
    k.forEach((x, i) => { this.lanes[x] = r[i]; });
  }

  onSwitch(id) {
    const g = this.g;
    if (id in this.lanes) {
      if (this.lanes[id]) return;
      this.lanes[id] = true;
      if (Object.values(this.lanes).every(Boolean)) {
        g.award(BASE.group, 254, 120, 'NEO');
        g.multUp();
        for (const k in this.lanes) this.lanes[k] = false;
        g.fx.push({ type: 'lampShow', ids: ['laneN', 'laneE', 'laneO'] });
      }
    }
  }

  onBumper(id) {
    const g = this.g, b = g.T.bumpers.find((x) => x.id === id);
    if (this.bumpLit[id]) {
      this.bumpLit[id] = false;
      g.award(BASE.bumperLit, b.x, b.y - 36);
      g.mission('bumpers', 1);
      if (!Object.values(this.bumpLit).some(Boolean)) {
        for (const k in this.bumpLit) this.bumpLit[k] = true;
        if (g.missions[0].done) g.award(BASE.group, b.x, b.y - 50, 'ENERGIE');
      }
      return false;
    }
    return true;
  }

  onTarget(id, el) {
    const g = this.g;
    if (el.group === 'energy') {
      g.award(BASE.target, el.a[0] - 30, el.a[1] + 15);
      if (this.energy[id]) return;
      this.energy[id] = true;
      if (Object.values(this.energy).every(Boolean)) {
        for (const k in this.energy) this.energy[k] = false;
        g.award(BASE.group, 420, 360, 'ENERGIE');
        if (g.mb.active) g.addABall();
        else if (!this.mbLit) { this.mbLit = true; g.msg('MULTIBALL BEREIT', 'Triff die Cyber-Rampe', 2, true); g.sound('lit'); }
      }
    } else if (el.group === 'grid') {
      g.award(BASE.drop, el.a[0] + 10, el.a[1] + 20);
      const all = g.T.targets.filter((t) => t.group === 'grid');
      if (all.every((t) => t.down) && !this.coreLit) {
        this.coreLit = true;
        g.award(BASE.group, 255, 500, 'STROMNETZ');
        g.msg('STROMNETZ OFFEN', 'Triff den Datenkern', 1.8);
        g.sound('lit');
      }
    }
  }

  onRamp(id, e) {
    const g = this.g;
    const n = g.shot('ramp', e);
    g.award(BASE.ramp * n, 110, 200, n > 1 ? `COMBO ×${n}` : 'RAMPE');
    g.mission('ramps', 1);
    if (g.mb.active) {
      if (this.jpLit.ramp) { this.jpLit.ramp = false; g.jackpot(BASE.jackpot, 110, 240); this.checkSuper(); }
    } else if (this.mbLit) {
      this.mbLit = false;
      g.mission('mb', 1);
      g.startMultiball(2, { name: 'NEON-MULTIBALL' });
      this.jpLit = { ramp: true, orbitL: true };
      this.superLit = false;
    }
  }

  onShot(name, e) {
    const g = this.g;
    if (name === 'orbitL' || name === 'orbitR') {
      g.award(BASE.orbit * Math.max(1, g.combo), name === 'orbitL' ? 40 : 470, 340, g.combo > 1 ? `COMBO ×${g.combo}` : 'ORBIT');
      if (name === 'orbitL' && g.mb.active && this.jpLit.orbitL) { this.jpLit.orbitL = false; g.jackpot(BASE.jackpot, 60, 300); this.checkSuper(); }
    } else if (name === 'loop') {
      g.award(5000, 253, 90, 'LOOP');
    }
    void e;
  }

  checkSuper() {
    if (!this.jpLit.ramp && !this.jpLit.orbitL) {
      this.superLit = true;
      this.g.msg('SUPER-JACKPOT', 'im Datenkern', 1.8);
      this.g.mb.level++;
      this.jpLit = { ramp: true, orbitL: true };
    }
  }

  onSaucer(id) {
    const g = this.g;
    g.shot('core');
    g.award(BASE.saucer, 255, 400, 'DATENKERN');
    if (g.mb.active && this.superLit) {
      this.superLit = false;
      g.jackpot(BASE.jackpot * 3, 255, 380, 'SUPER-JACKPOT');
    } else if (this.coreLit) {
      g.mission('grid', 1);
      if (g.missions[1].done) this.spinVal = BASE.spinner * 2;
      this.resetDrops();
    } else if (g.extraLit) {
      g.collectExtra(255, 380);
    } else if (!g.mb.active) {
      // mystery: a small random reward
      const r = Math.random();
      if (r < 0.3) g.award(15000, 255, 380, 'MYSTERY');
      else if (r < 0.5) { g.saveT = Math.max(g.saveT, 10); g.msg('MYSTERY', 'Ball Save 10 Sekunden', 1.6); }
      else if (r < 0.65) g.multUp();
      else if (r < 0.8) { this.mbLit = true; g.msg('MYSTERY', 'Multiball bereit', 1.6); }
      else g.award(5000, 255, 380, 'MYSTERY');
    }
    return { hold: 1.1 };
  }

  onMission() {
    const g = this.g;
    if (g.missions.filter((m) => m.done).length === 2 && !g.extraLit && g.stats.extraBalls === 0) g.lightExtra();
  }

  onMultiballEnd() { this.superLit = false; }

  tick() {
    if (this.dropsWanted) this.resetDrops();
  }

  lamps(L) {
    const g = this.g;
    for (const k in this.lanes) L.set(k, this.lanes[k] ? 1 : g.skill === k && g.awaitLaunch ? 3 : g.skill === k ? 2 : 0);
    for (const k in this.bumpLit) L.set(k, this.bumpLit[k] ? 2 : 0);
    L.set('en1', this.energy.energy1 ? 1 : 2); L.set('en2', this.energy.energy2 ? 1 : 2); L.set('en3', this.energy.energy3 ? 1 : 2);
    L.set('arrowRamp', g.mb.active ? (this.jpLit.ramp ? 3 : 0) : g.combo && g.comboT > 0 ? 3 : 2);
    L.set('arrowRampMb', this.mbLit && !g.mb.active ? 3 : 0);
    L.set('mbLit', this.mbLit || g.mb.active ? 3 : 0);
    L.set('arrowOrbitL', g.mb.active && this.jpLit.orbitL ? 3 : g.comboT > 0 ? 2 : 0);
    L.set('arrowOrbitR', g.comboT > 0 ? 2 : 0);
    L.set('arrowCore', this.superLit ? 3 : this.coreLit || g.extraLit ? 2 : 0);
  }
}
