// TURBO RACING: two race ramps that make up a lap, an upper flipper on the left, two speed
// bumpers under the T-U-R-B-O lanes, start lights to hit in the right order and the pit
// stop scoop that starts turbo mode and the four-ball racing multiball.
import { shell, ramp } from './shell.js';
import { arc, DEG } from '../engine.js';
import { TableRules, BASE } from '../game.js';

export function build() {
  const T = shell();
  T.id = 'turbo'; T.title = 'TURBO RACING';
  T.theme = {
    bg: '#141416', bg2: '#26262b', wood: '#3a0a0e', rail: '#f2f2f2', accent: '#ff2b2b', accent2: '#ffd23a', accent3: '#ffffff',
    plastic: 'rgba(255, 43, 43, 0.32)', plasticEdge: '#ff8a8a', rubber: '#0c0c0c', apron: '#1a0a0c', text: '#ffffff', flipper: '#ff2b2b',
  };
  const W = (pts, mat = 'metal', style = 'rail') => T.walls.push({ pts, mat, style });
  const P = (x, y, r = 5, mat = 'post', style = 'post') => T.posts.push({ x, y, r, mat, style });

  // T-U-R-B-O lanes
  for (const x of [200.5, 235.5, 270.5, 305.5]) { W([[x, 108], [x, 160]]); P(x, 108, 3.5, 'post', 'cap'); }
  // the outer guides run straight from the ends of the orbit walls: nothing can rest up there
  W([[148.5, 89.4], [165.5, 160]]); W([[362.5, 112.5], [340.5, 160]]);
  'TURBO'.split('').forEach((c, i) => T.rollovers.push({ id: 'lane' + c + i, x: 183 + i * 35, y: 134, r: 13, label: c, group: 'lanes' }));

  // speed bumpers: harder kick than usual
  T.bumpers.push({ id: 'speed1', x: 213, y: 216, r: 25, kick: 2100, color: '#ff2b2b' });
  T.bumpers.push({ id: 'speed2', x: 293, y: 216, r: 25, kick: 2100, color: '#ffd23a' });

  // start lights: red, yellow, green, in this order
  T.targets.push({ id: 'ampR', a: [214, 330], b: [236, 330], group: 'amp', color: '#ff2b2b' });
  T.targets.push({ id: 'ampY', a: [242, 330], b: [264, 330], group: 'amp', color: '#ffd23a' });
  T.targets.push({ id: 'ampG', a: [270, 330], b: [292, 330], group: 'amp', color: '#3dff8a' });
  // a roof behind the lights, so balls from the bumpers roll off instead of resting on them
  W([[211, 323], [253, 301], [295, 323]], 'wood', 'wall');

  // pit stop scoop under a hood on the right
  T.saucers.push({ id: 'pit', x: 408, y: 330, capR: 10, capV: 1100, dish: 24, pull: 2400, holdT: 1, eject: { angle: 2.05, speed: 760 } });
  W([[386, 306], [454, 282]], 'wood', 'wall');
  P(386, 306, 4.5);

  T.spinners.push({ id: 'spinR', a: [454, 432], b: [494, 432], dir: [0, -1] });

  // upper flipper on the left, it moves with the left button
  T.flippers.push({ id: 'UL', side: 'L', x: 96, y: 505, len: 58, r1: 10, r2: 5.5, rest: 28 * DEG, up: -24 * DEG });
  // guide from the orbit wall onto the upper flipper, so no ball can rest behind its pivot
  W([[60, 474.5], [100, 496.5]]);

  // two race ramps, each back to its own inlane
  const left = [[170, 420], [152, 360], [140, 290], [136, 225], ...arc(106, 225, 30, 0, -Math.PI, 8).slice(1), [76, 262], [64, 360], [58, 450], [60, 540], [68, 620], [68, 736]];
  const right = [[336, 420], [354, 360], [366, 290], [370, 225], ...arc(400, 225, 30, Math.PI, Math.PI * 2, 8).slice(1), [430, 262], [442, 360], [448, 450], [446, 540], [438, 620], [438, 736]];
  const prof = [[0, 0], [0.05, 4], [0.28, 74], [0.38, 76], [0.55, 58], [1, 6]];
  T.ramps.push(ramp({ id: 'rampL', name: 'Kurve 1', path: left, width: 44, madeIndex: 3, profile: prof, color: '#ff2b2b', wireFrom: 12 }));
  T.ramps.push(ramp({ id: 'rampR', name: 'Kurve 2', path: right, width: 44, madeIndex: 3, profile: prof, color: '#ffd23a', wireFrom: 12, layer: 4 }));

  const L = (id, x, y, shape, color, extra = {}) => T.lamps.push({ id, x, y, shape, color, ...extra });
  L('arrowRampL', 196, 482, 'arrow', '#ff2b2b', { rot: -108, size: 16 });
  L('arrowRampR', 310, 482, 'arrow', '#ffd23a', { rot: -72, size: 16 });
  L('arrowPit', 372, 420, 'arrow', '#ffffff', { rot: -55, size: 13 });
  L('arrowOrbitL', 92, 610, 'arrow', '#ff2b2b', { rot: -105, size: 14 });
  L('arrowOrbitR', 414, 610, 'arrow', '#ffd23a', { rot: -75, size: 14 });
  L('aR', 225, 352, 'dot', '#ff2b2b', { size: 9 }); L('aY', 253, 352, 'dot', '#ffd23a', { size: 9 }); L('aG', 281, 352, 'dot', '#3dff8a', { size: 9 });
  L('lap1', 223, 560, 'rect', '#ffffff', { size: 9, label: '1' }); L('lap2', 253, 560, 'rect', '#ffffff', { size: 9, label: '2' }); L('lap3', 283, 560, 'rect', '#ffffff', { size: 9, label: '3' });
  L('turboLit', 253, 520, 'pill', '#ff2b2b', { size: 14, label: 'TURBO' });
  L('mbLit', 335, 380, 'circle', '#ffd23a', { label: 'MB', size: 10 });
  L('mx2', 205, 744, 'pill', '#ffd23a', { label: '2×' }); L('mx3', 237, 752, 'pill', '#ffd23a', { label: '3×' });
  L('mx5', 269, 752, 'pill', '#ffd23a', { label: '5×' }); L('mx10', 301, 744, 'pill', '#ffd23a', { label: '10×' });
  L('m1', 196, 615, 'tri', '#ff2b2b', { label: '1' }); L('m2', 233, 605, 'tri', '#ff2b2b', { label: '2' });
  L('m3', 273, 605, 'tri', '#ff2b2b', { label: '3' }); L('m4', 310, 615, 'tri', '#ff2b2b', { label: '4' });
  L('extra', 150, 590, 'circle', '#ff9a3d', { label: 'EB', size: 10 });
  L('shoot', 253, 905, 'shoot', '#ff2b2b', { label: 'SHOOT AGAIN' });
  return T;
}

const LANES = ['laneT0', 'laneU1', 'laneR2', 'laneB3', 'laneO4'];

export class Rules extends TableRules {
  get missions() {
    return [
      { id: 'laps', name: 'Drei Runden', desc: 'Eine Runde: beide Rennrampen, Kurve 1 und Kurve 2.', goal: 3 },
      { id: 'turbo', name: 'Turbo', desc: 'Leuchten T-U-R-B-O, startet der Boxenstopp den Turbo.', goal: 1, grow: 1 },
      { id: 'order', name: 'Startampel', desc: 'Triff Rot, Gelb und Grün in dieser Reihenfolge.', goal: 1, grow: 1 },
      { id: 'record', name: 'Rennrekord', desc: 'Fahre eine Runde in weniger als 6 Sekunden.', goal: 1, grow: 1 },
    ];
  }
  get extraHint() { return 'Boxenstopp rechts'; }
  init() {
    this.lanes = Object.fromEntries(LANES.map((k) => [k, false]));
    this.lap = { rampL: false, rampR: false, t0: 0 }; this.laps = 0; this.bestLap = null;
    this.turboLit = false; this.turboT = 0; this.next = 0; this.mbLit = false; this.jp = { rampL: true, rampR: true };
    this.topSpeed = 0;
  }
  ballStart() { for (const k of LANES) this.lanes[k] = false; this.next = 0; }
  skillTargets() { return ['laneR2']; }
  spinValue() { return BASE.spinner * (this.turboT > 0 ? 3 : 1); }

  onFlipper(side) {
    const v = LANES.map((k) => this.lanes[k]);
    if (v.every(Boolean) || !v.some(Boolean)) return;
    const r = side === 'L' ? [...v.slice(1), v[0]] : [v[4], ...v.slice(0, 4)];
    LANES.forEach((k, i) => { this.lanes[k] = r[i]; });
  }
  onSwitch(id) {
    const g = this.g;
    if (id in this.lanes && !this.lanes[id]) {
      this.lanes[id] = true;
      if (LANES.every((k) => this.lanes[k])) {
        for (const k of LANES) this.lanes[k] = false;
        g.award(BASE.group, 253, 100, 'T-U-R-B-O');
        g.multUp();
        if (!this.turboLit && this.turboT <= 0) { this.turboLit = true; g.msg('TURBO BEREIT', 'Fahr an den Boxenstopp', 1.8); }
      }
    }
  }
  onBumper(id) {
    const g = this.g, b = g.T.bumpers.find((x) => x.id === id);
    g.award(this.turboT > 0 ? 250 : BASE.bumper, b.x, b.y - 36);
    return false;
  }
  onTarget(id) {
    const g = this.g, order = ['ampR', 'ampY', 'ampG'];
    g.award(BASE.target, 253, 360);
    if (order[this.next] === id) {
      this.next++;
      if (this.next === 3) {
        this.next = 0;
        g.award(10000, 253, 360, 'GRÜNES LICHT');
        g.mission('order', 1);
        g.sound('lit');
      }
    } else if (this.next > 0) {
      this.next = id === 'ampR' ? 1 : 0;
      g.msg('FRÜHSTART', 'Rot, Gelb, Grün', 1.2);
    }
  }
  onRamp(id, e) {
    const g = this.g;
    const n = g.shot(id, e);
    const k = this.turboT > 0 ? 2 : 1;
    g.award(BASE.ramp * n * k, id === 'rampL' ? 130 : 380, 210, n > 1 ? `COMBO ×${n}` : id === 'rampL' ? 'KURVE 1' : 'KURVE 2');
    if (g.mb.active && this.jp[id]) { this.jp[id] = false; g.jackpot(BASE.jackpot, id === 'rampL' ? 130 : 380, 250); if (!this.jp.rampL && !this.jp.rampR) { this.jp = { rampL: true, rampR: true }; g.mb.level++; } }
    const t = g.world.t;
    if (!this.lap.rampL && !this.lap.rampR) this.lap.t0 = t;
    this.lap[id] = true;
    if (this.lap.rampL && this.lap.rampR) {
      const sec = t - this.lap.t0;
      this.laps++;
      this.lap = { rampL: false, rampR: false, t0: 0 };
      g.award(5000 * Math.min(this.laps, 10), 253, 250, `RUNDE ${this.laps}`);
      g.msg(`RUNDE ${this.laps}`, `Rundenzeit ${sec.toFixed(1).replace('.', ',')} s`, 1.6, true);
      g.mission('laps', 1);
      if (this.bestLap == null || sec < this.bestLap) this.bestLap = sec;
      if (sec < 6) { g.award(20000, 253, 220, 'RENNREKORD'); g.mission('record', 1); }
      if (this.laps % 3 === 0 && !g.mb.active) { this.mbLit = true; g.msg('RACING-MULTIBALL', 'Boxenstopp ist offen', 1.8); }
    }
  }
  onShot(name) {
    const g = this.g;
    if (name === 'orbitL' || name === 'orbitR') g.award(BASE.orbit * Math.max(1, g.combo) * (this.turboT > 0 ? 2 : 1), name === 'orbitL' ? 40 : 470, 340, g.combo > 1 ? `COMBO ×${g.combo}` : 'ORBIT');
    else if (name === 'loop') g.award(7500, 253, 70, 'VOLLGAS');
  }
  onSaucer() {
    const g = this.g;
    g.shot('pit');
    g.award(BASE.saucer, 408, 300, 'BOXENSTOPP');
    if (this.mbLit && !g.mb.active) {
      this.mbLit = false;
      g.startMultiball(3, { name: 'RACING-MULTIBALL' });
      this.jp = { rampL: true, rampR: true };
    } else if (this.turboLit) {
      this.turboLit = false; this.turboT = 25;
      g.mission('turbo', 1);
      g.msg('TURBO', '25 Sekunden doppelte Rampen', 2, true);
      g.fx.push({ type: 'music', mode: 'multiball' });
      for (const b of g.T.bumpers) b.body.kick = 2500;
    } else if (g.extraLit) g.collectExtra(408, 290);
    else { g.saveT = Math.max(g.saveT, 6); g.msg('BOXENSTOPP', 'Neue Reifen: 6 Sekunden Ball Save', 1.4); }
    return { hold: 1 };
  }
  onMission() {
    const g = this.g;
    if (g.missions.filter((m) => m.done).length === 2 && g.stats.extraBalls === 0) g.lightExtra();
  }
  tick(dt) {
    const g = this.g;
    if (this.turboT > 0) {
      this.turboT -= dt;
      if (this.turboT <= 0) {
        for (const b of g.T.bumpers) b.body.kick = 2100;
        g.msg('TURBO VORBEI', '', 1.2);
        if (!g.mb.active && g.state === 'play') g.fx.push({ type: 'music', mode: 'normal' });
      }
    }
    for (const b of g.world.balls) if (!b.held && b.speed > this.topSpeed) this.topSpeed = b.speed;
  }
  lamps(L) {
    const g = this.g;
    LANES.forEach((k) => L.set(k, this.lanes[k] ? 1 : g.skill === k ? 3 : 0));
    L.set('aR', this.next > 0 ? 1 : 3); L.set('aY', this.next > 1 ? 1 : this.next === 1 ? 3 : 0); L.set('aG', this.next === 2 ? 3 : 0);
    L.set('ampR', this.next === 0 ? 2 : 1); L.set('ampY', this.next === 1 ? 2 : this.next > 1 ? 1 : 0); L.set('ampG', this.next === 2 ? 2 : 0);
    const lap = this.laps % 3;
    L.set('lap1', lap >= 1 || (this.laps && lap === 0) ? 1 : 0); L.set('lap2', lap >= 2 ? 1 : 0); L.set('lap3', this.laps && lap === 0 ? 1 : 0);
    L.set('turboLit', this.turboT > 0 ? 3 : this.turboLit ? 2 : 0);
    L.set('arrowPit', this.mbLit || this.turboLit ? 3 : g.extraLit ? 2 : 0);
    L.set('mbLit', this.mbLit ? 3 : g.mb.active ? 1 : 0);
    L.set('arrowRampL', g.mb.active ? (this.jp.rampL ? 3 : 0) : this.lap.rampR ? 3 : 2);
    L.set('arrowRampR', g.mb.active ? (this.jp.rampR ? 3 : 0) : this.lap.rampL ? 3 : 2);
    L.set('arrowOrbitL', g.comboT > 0 ? 2 : 0); L.set('arrowOrbitR', g.comboT > 0 ? 2 : 0);
    L.set('speed1', this.turboT > 0 ? 3 : 0); L.set('speed2', this.turboT > 0 ? 3 : 0);
  }
}
