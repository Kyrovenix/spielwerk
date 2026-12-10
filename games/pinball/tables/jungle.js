// JUNGLE TEMPLE: a stone temple in the middle whose gate opens with three glyph targets,
// the treasure chamber behind it, a hidden passage in the left orbit, three golden bumpers,
// a totem that moves across the playfield, the waterfall ramp and a rising ball saver post.
import { shell, ramp } from './shell.js';
import { arc } from '../engine.js';
import { TableRules, BASE } from '../game.js';

const VUK = { x: 150, y: 132, angle: 0, speed: 600 };

export function build() {
  const T = shell();
  T.id = 'jungle'; T.title = 'JUNGLE TEMPLE';
  T.theme = {
    bg: '#081a0e', bg2: '#123a1f', wood: '#5a4526', rail: '#f2d48a', accent: '#ffb627', accent2: '#5ce07a', accent3: '#e86a1a',
    plastic: 'rgba(255, 182, 39, 0.3)', plasticEdge: '#ffd27a', rubber: '#181610', apron: '#1a2410', text: '#fff4d6', flipper: '#ffb627',
  };
  const W = (pts, mat = 'metal', style = 'rail', extra = {}) => T.walls.push({ pts, mat, style, ...extra });
  const P = (x, y, r = 5, mat = 'post', style = 'post', extra = {}) => T.posts.push({ x, y, r, mat, style, ...extra });

  // golden bumpers: two at the top, one guarding the left side
  T.bumpers.push({ id: 'gold1', x: 200, y: 158, r: 27, kick: 1600, color: '#ffcf4d' });
  T.bumpers.push({ id: 'gold2', x: 306, y: 158, r: 27, kick: 1600, color: '#ffcf4d' });
  T.bumpers.push({ id: 'gold3', x: 118, y: 390, r: 27, kick: 1700, color: '#ffb627' });

  // the temple: chamber with the treasure scoop, gate in front, glyph targets beside it
  // sloped tops: a ball never rests on the temple
  W([[180, 337], [180, 302], [218, 268]], 'wood', 'wall');
  W([[288, 268], [326, 302], [326, 337]], 'wood', 'wall');
  W([[218, 337], [218, 250], ...arc(253, 250, 35, Math.PI, Math.PI * 2, 10).slice(1), [288, 250], [288, 337]], 'wood', 'wall');
  P(180, 337, 4, 'post', 'cap'); P(326, 337, 4, 'post', 'cap'); P(218, 337, 4, 'post', 'cap'); P(288, 337, 4, 'post', 'cap');
  T.doors.push({ id: 'gate', pts: [[221, 336], [285, 336]], closed: true, color: '#8a7a5a' });
  T.targets.push({ id: 'glyphL', a: [184, 337], b: [214, 337], group: 'glyph', color: '#5ce07a' });
  T.targets.push({ id: 'glyphR', a: [292, 337], b: [322, 337], group: 'glyph', color: '#5ce07a' });
  T.targets.push({ id: 'glyphT', a: [446, 330], b: [446, 362], group: 'glyph', color: '#5ce07a' });
  T.saucers.push({ id: 'chamber', x: 253, y: 270, capR: 11, capV: 1400, dish: 42, pull: 2300, holdT: 1.2, eject: VUK });

  // hidden passage: a sinkhole in the left orbit that opens after enough spinner turns
  T.saucers.push({ id: 'secret', x: 32, y: 300, capR: 16, capV: 5000, dish: 0, enabled: false, hidden: true, holdT: 0.8, eject: VUK });
  T.spinners.push({ id: 'spinR', a: [454, 430], b: [494, 430], dir: [0, -1] });

  // the totem walks left and right across the middle
  T.movers.push({ id: 'totem', circle: true, x: 253, y: 522, r: 15, path: 'line', ax: 56, ay: 0, speed: 1.05, kind: 'mover', mat: 'target', color: '#e86a1a', icon: '◆' });
  // ball saver post between the flippers
  P(253, 990, 7, 'post', 'post', { id: 'savePost', toggle: true, enabled: false });

  // waterfall ramp on the right, short and steep, back to the right inlane
  const path = [[345, 480], [362, 420], [372, 345], [374, 290], ...arc(404, 290, 30, Math.PI, Math.PI * 2, 8).slice(1), [436, 340], [442, 450], [440, 540], [438, 620], [438, 736]];
  T.ramps.push(ramp({ id: 'falls', name: 'Wasserfall', path, width: 44, madeIndex: 3, profile: [[0, 0], [0.05, 4], [0.28, 70], [0.38, 72], [0.55, 52], [1, 6]], color: '#5ce07a', wireFrom: 12 }));

  const L = (id, x, y, shape, color, extra = {}) => T.lamps.push({ id, x, y, shape, color, ...extra });
  L('arrowRamp', 320, 530, 'arrow', '#5ce07a', { rot: -68, size: 16 });
  L('arrowOrbitL', 92, 610, 'arrow', '#ffb627', { rot: -105, size: 14 });
  L('arrowOrbitR', 414, 610, 'arrow', '#ffb627', { rot: -75, size: 14 });
  L('arrowTemple', 253, 395, 'arrow', '#ffe14d', { rot: -90, size: 16 });
  L('g1', 199, 356, 'dot', '#5ce07a', { size: 8 }); L('g2', 307, 356, 'dot', '#5ce07a', { size: 8 }); L('g3', 428, 346, 'dot', '#5ce07a', { size: 8 });
  L('t1', 222, 440, 'circle', '#ffcf4d', { size: 8, label: '◆' }); L('t2', 253, 446, 'circle', '#ffcf4d', { size: 8, label: '◆' }); L('t3', 284, 440, 'circle', '#ffcf4d', { size: 8, label: '◆' });
  L('secretLit', 32, 520, 'arrow', '#e86a1a', { rot: -90, size: 12 });
  L('saveLit', 253, 940, 'circle', '#5ce07a', { size: 6 });
  L('mx2', 205, 744, 'pill', '#ffb627', { label: '2×' }); L('mx3', 237, 752, 'pill', '#ffb627', { label: '3×' });
  L('mx5', 269, 752, 'pill', '#ffb627', { label: '5×' }); L('mx10', 301, 744, 'pill', '#ffb627', { label: '10×' });
  L('m1', 196, 615, 'tri', '#5ce07a', { label: '1' }); L('m2', 233, 605, 'tri', '#5ce07a', { label: '2' });
  L('m3', 273, 605, 'tri', '#5ce07a', { label: '3' }); L('m4', 310, 615, 'tri', '#5ce07a', { label: '4' });
  L('extra', 360, 560, 'circle', '#ff9a3d', { label: 'EB', size: 10 });
  L('shoot', 253, 905, 'shoot', '#ffb627', { label: 'SHOOT AGAIN' });
  return T;
}

export class Rules extends TableRules {
  get missions() {
    return [
      { id: 'gate', name: 'Tempeltor', desc: 'Triff die drei Glyphen-Ziele: Das Tor öffnet sich.', goal: 1, grow: 1 },
      { id: 'treasure', name: 'Drei Schätze', desc: 'Hole drei Schätze aus der Schatzkammer hinter dem Tor.', goal: 3 },
      { id: 'secret', name: 'Versteckter Weg', desc: '25 Drehungen am Spinner rechts öffnen den Geheimgang im linken Orbit.', goal: 1, grow: 1 },
      { id: 'mb', name: 'Schatzkammer-Multiball', desc: 'Nach drei Schätzen: Die Schatzkammer startet Multiball.', goal: 1, grow: 1 },
    ];
  }
  get extraHint() { return 'Wasserfall-Rampe'; }
  init() {
    this.glyph = { glyphL: false, glyphR: false, glyphT: false };
    this.open = false; this.treasureX = 1; this.found = 0;
    this.spins = 0; this.secretLit = false; this.mbLit = false;
    this.lanes = { outL: false, inL: false, inR: false, outR: false };
    this.saveT = 0; this.jp = { falls: true, totem: true };
  }
  ballStart() { for (const k in this.lanes) this.lanes[k] = false; }
  skillTargets() { return []; }
  spinValue() { return BASE.spinner * 1.5; }

  onFlipper(side) {
    const k = ['outL', 'inL', 'inR', 'outR'], v = k.map((x) => this.lanes[x]);
    if (v.every((x) => x) || v.every((x) => !x)) return;
    const r = side === 'L' ? [v[1], v[2], v[3], v[0]] : [v[3], v[0], v[1], v[2]];
    k.forEach((x, i) => { this.lanes[x] = r[i]; });
  }
  onSwitch(id) {
    const g = this.g;
    if (id in this.lanes) {
      this.lanes[id] = true;
      if (Object.values(this.lanes).every(Boolean)) {
        for (const k in this.lanes) this.lanes[k] = false;
        g.award(BASE.group, 253, 860, 'PFADE');
        g.multUp();
        this.saveT = 20;
        g.msg('GÖTTERSCHUTZ', 'Der Pfosten zwischen den Flippern hält 20 Sekunden', 1.8);
      }
    }
  }
  onSpin() {
    if (this.secretLit) return;
    if (++this.spins >= 25) { this.spins = 0; this.secretLit = true; this.g.msg('GEHEIMGANG OFFEN', 'Linker Orbit', 1.8, true); this.g.sound('lit'); }
  }

  onBumper(id) {
    const g = this.g, b = g.T.bumpers.find((x) => x.id === id);
    g.award(BASE.bumper * this.treasureX, b.x, b.y - 38);
    return false;
  }

  onTarget(id, el) {
    const g = this.g;
    g.award(BASE.target, el.a[0] + 15, el.a[1] + 20);
    if (this.open || this.glyph[id]) return;
    this.glyph[id] = true;
    if (Object.values(this.glyph).every(Boolean)) {
      for (const k in this.glyph) this.glyph[k] = false;
      this.open = true;
      g.award(BASE.group, 253, 380, 'TEMPELTOR');
      g.msg('TEMPELTOR OFFEN', 'Die Schatzkammer wartet', 2, true);
      g.sound('mission');
      g.mission('gate', 1);
    }
  }

  onMover(id, el) {
    const g = this.g;
    g.award(750, el.body.x, el.body.y - 30, 'TOTEM');
    g.sound('target');
    if (g.mb.active && this.jp.totem) { this.jp.totem = false; g.jackpot(BASE.jackpot, el.body.x, el.body.y - 40); this.checkJp(); }
  }

  onRamp(id, e) {
    const g = this.g;
    const n = g.shot('falls', e);
    g.award(BASE.ramp * n, 380, 280, n > 1 ? `COMBO ×${n}` : 'WASSERFALL');
    if (g.extraLit) g.collectExtra(380, 250);
    if (g.mb.active && this.jp.falls) { this.jp.falls = false; g.jackpot(BASE.jackpot, 380, 260); this.checkJp(); }
  }
  checkJp() {
    if (!this.jp.falls && !this.jp.totem) { this.jp = { falls: true, totem: true }; this.g.mb.level++; this.g.msg('SUPER-JACKPOT', 'in der Schatzkammer', 1.8); this.superLit = true; }
  }

  onShot(name) {
    const g = this.g;
    if (name === 'orbitL' || name === 'orbitR') g.award(BASE.orbit * Math.max(1, g.combo), name === 'orbitL' ? 40 : 470, 340, g.combo > 1 ? `COMBO ×${g.combo}` : 'ORBIT');
    else if (name === 'loop') g.award(5000, 253, 70, 'DSCHUNGELPFAD');
  }

  treasure(x, y) {
    const g = this.g;
    const names = ['GOLDMASKE', 'JADEGÖTZE', 'RUBINKELCH', 'SONNENSCHEIBE', 'SMARAGDKRONE'];
    const name = names[this.found % names.length];
    this.found++;
    g.award(10000 * this.treasureX, x, y, name);
    g.msg(name, `Schatz ${this.found} · Schatz-Multiplikator ${this.treasureX}×`, 2, true);
    this.treasureX = Math.min(5, this.treasureX + 1);
    g.mission('treasure', 1);
    if (g.missions[1].done && !this.mbLit && !g.mb.active && !g.missions[3].done) { this.mbLit = true; g.msg('MULTIBALL BEREIT', 'Schatzkammer', 1.8); }
  }

  onSaucer(id) {
    const g = this.g;
    if (id === 'secret') {
      this.secretLit = false;
      g.award(15000, 40, 300, 'GEHEIMGANG');
      g.mission('secret', 1);
      this.treasure(253, 250);
      return { hold: 1.6 };
    }
    g.shot('chamber');
    if (g.mb.active && this.superLit) { this.superLit = false; g.jackpot(BASE.jackpot * 3, 253, 230, 'SUPER-JACKPOT'); }
    else if (g.mb.active) g.award(BASE.saucer * 2, 253, 230, 'SCHATZKAMMER');
    else if (this.mbLit) {
      this.mbLit = false;
      g.mission('mb', 1);
      this.treasure(253, 230);
      g.startMultiball(2, { saucer: g.T.saucers[0], name: 'SCHATZ-MULTIBALL' });
      this.jp = { falls: true, totem: true }; this.superLit = false;
    } else this.treasure(253, 230);
    this.open = false;
    return { hold: 1.2 };
  }
  onMission() {
    const g = this.g;
    if (g.missions.filter((m) => m.done).length === 2 && g.stats.extraBalls === 0) g.lightExtra();
  }
  onMultiballEnd() { this.superLit = false; }

  tick(dt) {
    const g = this.g, W = g.world;
    if (this.saveT > 0) this.saveT -= dt;
    const post = g.T.posts.find((p) => p.id === 'savePost');
    const want = this.saveT > 0 && g.state === 'play' && !g.tilted;
    // never raise the post into a ball
    if (want !== post.body.enabled && (!want || !W.balls.some((b) => Math.hypot(b.x - post.x, b.y - post.y) < 24))) post.body.enabled = want;
    const door = g.T.doors[0];
    const wantOpen = this.open || g.mb.active;
    if (!wantOpen && door.want === 1 && W.balls.some((b) => b.x > 205 && b.x < 301 && b.y > 300 && b.y < 360)) { /* wait until the ball is clear */ }
    else door.want = wantOpen ? 1 : 0;
    g.T.saucers[1].enabled = this.secretLit;
  }

  lamps(L) {
    const g = this.g;
    for (const k in this.lanes) L.set(k, this.lanes[k] ? 1 : 0);
    L.set('g1', this.glyph.glyphL || this.open ? 1 : 2); L.set('g2', this.glyph.glyphR || this.open ? 1 : 2); L.set('g3', this.glyph.glyphT || this.open ? 1 : 2);
    L.set('glyphL', this.glyph.glyphL ? 1 : 0); L.set('glyphR', this.glyph.glyphR ? 1 : 0); L.set('glyphT', this.glyph.glyphT ? 1 : 0);
    L.set('arrowTemple', this.open || g.mb.active ? 3 : 0);
    L.set('t1', this.found >= 1 ? 1 : 0); L.set('t2', this.found >= 2 ? 1 : 0); L.set('t3', this.found >= 3 ? 1 : 0);
    L.set('secretLit', this.secretLit ? 3 : 0);
    L.set('saveLit', this.saveT > 0 ? (this.saveT < 4 ? 3 : 1) : 0);
    L.set('arrowRamp', g.mb.active ? (this.jp.falls ? 3 : 0) : g.extraLit ? 3 : 2);
    L.set('arrowOrbitL', this.secretLit ? 3 : g.comboT > 0 ? 2 : 0);
    L.set('arrowOrbitR', g.comboT > 0 ? 2 : 0);
    L.set('gold1', this.treasureX > 1 ? 2 : 0); L.set('gold2', this.treasureX > 2 ? 2 : 0); L.set('gold3', this.treasureX > 3 ? 2 : 0);
    L.set('totem', g.mb.active && this.jp.totem ? 3 : 0);
  }
}
