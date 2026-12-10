// The 13 tracks. Turn degrees: positive = right. Lengths in meters.
// author = Autor-Medaille in ms; the other medals derive from it.

// Ramp, hole and a landing zone long enough for a take-off at vmax (m/s).
export function jump(T, o = {}) {
  const { ramp = 11, rampLen = 14, lip = 5, gap = 28, drop = 6, land = -7, flat = 25, surf, vmax = 76 } = o;
  const so = surf ? { surf } : {};
  const th = (ramp * Math.PI) / 180, G = 20;
  const vs = vmax * Math.sin(th), vc = vmax * Math.cos(th);
  const reach = (vc * (vs + Math.sqrt(vs * vs + 2 * G * drop))) / G;
  const need = Math.max(70, reach - gap + 15);
  const landLen = o.landLen ?? Math.min(55, need * 0.5);
  T.slope(ramp, rampLen);
  T.straight(lip);
  T.gap(gap, -drop, land);
  T.straight(landLen, so);
  T.slope(0, flat, so);
  if (need - landLen - flat > 0) T.straight(need - landLen - flat, so);
}

export const DIFF = ['', 'Leicht', 'Mittel', 'Schwer', 'Experte', 'Extrem'];

export const TRACKS = [
  {
    id: 't01', name: 'Aufwärmrunde', diff: 1, theme: 'meadow', width: 16, author: 13100,
    desc: 'Breite Strasse, sanfte Kurven und ein kleiner Hügel zum Eingewöhnen.',
    build(T) {
      T.straight(60);
      T.turn(90, 45);
      T.straight(30);
      T.turn(-90, 45);
      T.cp();
      T.straight(30);
      T.slope(7, 18); T.straight(14); T.slope(-7, 28); T.straight(10); T.slope(0, 18);
      T.turn(-110, 50, { bank: 10 });
      T.straight(30);
      T.cp();
      T.turn(110, 50, { bank: 10 });
      T.straight(20);
      T.boost(12);
      T.straight(60);
      T.finish();
    },
  },
  {
    id: 't02', name: 'Sprungbrett', diff: 1, theme: 'meadow', width: 15, author: 17900,
    desc: 'Erste Booster und zwei Schanzen über offene Lücken.',
    build(T) {
      T.straight(50);
      T.boost(10);
      T.straight(40);
      jump(T, { ramp: 10, gap: 24, drop: 4, land: -6, landLen: 45 });
      T.straight(20);
      T.cp();
      T.turn(-90, 40);
      T.straight(25);
      T.turn(90, 40, { bank: 10 });
      T.straight(20);
      T.slope(-8, 20); T.straight(30); T.slope(0, 20);
      T.cp();
      T.straight(30);
      jump(T, { ramp: 12, gap: 32, drop: 6, land: -7, landLen: 55 });
      T.turn(150, 45, { bank: 18 });
      T.straight(30);
      T.boost(10);
      T.straight(50);
      T.finish();
    },
  },
  {
    id: 't03', name: 'Kurvenwerk', diff: 2, theme: 'meadow', width: 13, author: 21900,
    desc: 'Schikanen, zwei Haarnadeln und ein Slalom. Bremsen lohnt sich.',
    build(T) {
      T.straight(40);
      T.turn(70, 28); T.straight(10); T.turn(-70, 28);
      T.straight(40);
      T.cp();
      T.turn(180, 22, { bank: 15 });
      T.straight(50);
      T.turn(-180, 22, { bank: 15 });
      T.straight(30);
      T.cp();
      T.turn(-50, 35); T.turn(100, 35); T.turn(-100, 35); T.turn(50, 35);
      T.straight(20);
      T.boost(10);
      T.slope(6, 20); T.straight(20); T.slope(0, 20);
      T.turn(90, 40, { bank: 12 });
      T.straight(30);
      T.cp();
      T.turn(-60, 30); T.turn(60, 30);
      T.straight(25);
      T.turn(135, 26, { bank: 18 });
      T.straight(30);
      T.boost(10);
      T.straight(50);
      T.finish();
    },
  },
  {
    id: 't04', name: 'Erster Looping', diff: 2, theme: 'canyon', width: 14, author: 22500,
    desc: 'Zwei Loopings, eine Sandpassage und ein Sprung über die Schlucht.',
    build(T) {
      T.straight(50);
      T.boost(12);
      T.straight(40);
      T.loop(16);
      T.straight(40);
      T.cp();
      T.turn(90, 40, { bank: 15 });
      T.straight(20);
      T.straight(40, { surf: 'sand' });
      T.straight(25);
      T.boost(8);
      T.straight(15);
      jump(T, { ramp: 11, gap: 30, drop: 8, land: -8, landLen: 55 });
      T.cp();
      T.turn(-120, 38, { bank: 20 });
      T.straight(30);
      T.boost(10);
      T.straight(30);
      T.loop(15, { left: true });
      T.straight(30);
      T.turn(60, 50);
      T.straight(40);
      T.cp();
      T.slope(-8, 25); T.straight(30); T.slope(0, 25);
      T.turn(-100, 40, { bank: 15 });
      T.straight(20);
      T.boost(10);
      T.straight(50);
      T.finish();
    },
  },
  {
    id: 't05', name: 'Sandsturm', diff: 2, theme: 'canyon', width: 14, author: 25500,
    desc: 'Tiefer Sand bremst dich aus. Hol dir den Schwung vor den Schanzen zurück.',
    build(T) {
      T.straight(40);
      T.boost(10);
      T.straight(20);
      T.slope(-12, 25); T.straight(40); T.slope(0, 25);
      T.turn(-90, 45, { bank: 12 });
      T.straight(15);
      T.straight(50, { surf: 'sand' });
      T.cp();
      T.straight(15);
      T.turn(70, 35); T.straight(10, { surf: 'sand' }); T.turn(-70, 35, { surf: 'sand' });
      T.straight(25);
      T.boost(10);
      jump(T, { ramp: 12, gap: 34, drop: 10, land: -9, landLen: 55 });
      T.turn(120, 40, { bank: 18 });
      T.cp();
      T.straight(30, { surf: 'sand' });
      T.straight(10);
      T.boost(10);
      jump(T, { ramp: 10, gap: 26, drop: 3, land: -5, landLen: 50 });
      T.straight(20);
      T.turn(-45, 60);
      T.straight(30);
      T.cp();
      T.straight(25, { surf: 'sand' });
      T.turn(90, 40, { bank: 15 });
      T.boost(10);
      T.straight(30);
      T.loop(16);
      T.straight(50);
      T.finish();
    },
  },
  {
    id: 't06', name: 'Steilwand', diff: 3, theme: 'canyon', width: 14, author: 20500,
    desc: 'Steilkurven mit bis zu 60° und zwei Wallrides an der Felswand.',
    build(T) {
      T.straight(40);
      T.boost(10);
      T.straight(30);
      T.turn(180, 30, { bank: 55 });
      T.straight(30);
      T.cp();
      T.twist(-80, 30); T.straight(50); T.twist(0, 30);
      T.straight(20);
      T.turn(-180, 30, { bank: 60 });
      T.straight(20);
      T.cp();
      T.boost(10);
      T.straight(20);
      T.loop(16);
      T.straight(20);
      T.turn(90, 35, { bank: 45 });
      T.straight(20);
      T.twist(80, 25); T.straight(30); T.twist(0, 25);
      T.straight(30);
      T.cp();
      T.turn(-120, 32, { bank: 50 });
      T.straight(20);
      T.boost(10);
      T.straight(20);
      T.loop(16, { left: true });
      T.straight(40);
      T.finish();
    },
  },
  {
    id: 't07', name: 'Glatteis', diff: 2, theme: 'alpine', width: 14, author: 31000,
    desc: 'Auf Eis greifen die Reifen kaum. Früh einlenken, sanft Gas geben.',
    build(T) {
      T.straight(40);
      T.straight(40, { surf: 'ice' });
      T.straight(20);
      T.turn(90, 45, { surf: 'ice' });
      T.straight(30);
      T.cp();
      T.turn(-60, 40); T.straight(20, { surf: 'ice' }); T.turn(60, 40, { surf: 'ice' });
      T.boost(10);
      T.straight(30);
      jump(T, { ramp: 10, gap: 26, drop: 6, land: -7, landLen: 45, surf: 'ice' });
      T.straight(20);
      T.cp();
      T.turn(-150, 35, { bank: 25, surf: 'ice' });
      T.straight(30);
      T.slope(-8, 20, { surf: 'ice' }); T.straight(30, { surf: 'ice' }); T.slope(0, 20);
      T.turn(70, 40);
      T.straight(40);
      T.cp();
      T.straight(30, { surf: 'ice' });
      T.turn(-90, 45, { surf: 'ice', bank: 30 });
      T.straight(20);
      T.boost(10);
      T.straight(40);
      T.finish();
    },
  },
  {
    id: 't08', name: 'Gletscherspalten', diff: 3, theme: 'alpine', width: 12, author: 27500,
    desc: 'Spalten im Eis, ein Sprungpad über die Mauer und eine Landung auf Glatteis.',
    build(T) {
      T.straight(40);
      T.boost(10);
      T.straight(25);
      jump(T, { ramp: 12, gap: 30, drop: 6, land: -7, landLen: 50 });
      T.straight(15, { w: 10 });
      T.straight(35, { surf: 'ice' });
      T.turn(80, 45, { surf: 'ice', bank: 20 });
      T.straight(15);
      T.cp();
      T.straight(30);
      T.pad(6);
      T.straight(15);
      T.obstacle('barrier', { h: 2.6 });
      T.straight(85);
      T.cp();
      T.turn(-90, 35, { bank: 15 });
      T.straight(20);
      T.boost(8);
      T.straight(15);
      jump(T, { ramp: 13, gap: 36, drop: 4, land: -6, landLen: 50, surf: 'ice' });
      T.turn(60, 45, { surf: 'ice' });
      T.cp();
      T.straight(30);
      T.pad(6);
      T.gap(22, 4, 0);
      T.straight(90);
      T.turn(90, 40, { bank: 20 });
      T.straight(20, { surf: 'ice' });
      T.straight(40);
      T.finish();
    },
  },
  {
    id: 't09', name: 'Pendelpass', diff: 3, theme: 'alpine', width: 13, author: 25000,
    desc: 'Schwingende Hämmer, rutschende Blöcke und drehende Balken. Timing ist alles.',
    build(T) {
      T.straight(40);
      T.boost(8);
      T.straight(30);
      T.obstacle('pendulum', { phase: 0 });
      T.straight(30);
      T.obstacle('pendulum', { phase: Math.PI / 2 });
      T.straight(30);
      T.obstacle('pendulum', { phase: Math.PI });
      T.straight(30);
      T.cp();
      T.turn(90, 40, { bank: 12 });
      T.straight(25);
      T.obstacle('slider', { phase: 0 });
      T.straight(25);
      T.obstacle('slider', { phase: 2 });
      T.straight(25);
      T.obstacle('slider', { phase: 4 });
      T.straight(30);
      T.cp();
      T.turn(-120, 35, { bank: 15 });
      T.straight(20);
      jump(T, { ramp: 11, gap: 26, drop: 5, land: -6, landLen: 45 });
      T.straight(10);
      T.obstacle('spinner', { speed: 1.0 });
      T.straight(40);
      T.obstacle('spinner', { speed: -1.2, phase: 1 });
      T.straight(40);
      T.cp();
      T.turn(90, 40);
      T.straight(20);
      T.loop(15);
      T.straight(40);
      T.cp();
      T.turn(-90, 40, { bank: 12 });
      T.straight(20);
      T.obstacle('pendulum', { phase: 1 });
      T.straight(25);
      T.obstacle('slider', { phase: 1, period: 2.4 });
      T.straight(25);
      T.obstacle('pendulum', { phase: 2.5 });
      T.straight(40);
      T.finish();
    },
  },
  {
    id: 't10', name: 'Abendrot', diff: 4, theme: 'sunset', width: 12, author: 30100,
    desc: 'Doppel-Looping, Wallride und ein Sprungpad hinauf auf die obere Ebene.',
    build(T) {
      T.straight(40);
      T.boost(10);
      T.straight(30);
      T.loop(15);
      T.straight(10);
      T.loop(15);
      T.straight(30);
      T.cp();
      T.turn(-90, 35, { bank: 30 });
      T.straight(20);
      T.twist(-85, 25); T.straight(40); T.twist(0, 25);
      T.turn(120, 35, { bank: 35 });
      T.straight(20);
      T.cp();
      T.boost(8);
      jump(T, { ramp: 13, gap: 38, drop: 10, land: -9, landLen: 55 });
      T.turn(-60, 45);
      T.straight(20);
      T.pad(6);
      T.gap(22, 5, 0);
      T.straight(90);
      T.cp();
      T.turn(90, 35, { bank: 20 });
      T.slope(-10, 25); T.straight(30); T.slope(0, 25);
      T.boost(10);
      T.straight(20);
      T.loop(17, { left: true });
      T.straight(40);
      T.cp();
      T.turn(-90, 35, { bank: 40 });
      T.twist(80, 25); T.straight(35); T.twist(0, 25);
      T.boost(10);
      jump(T, { ramp: 12, gap: 32, drop: 6 });
      T.straight(20);
      T.finish();
    },
  },
  {
    id: 't11', name: 'Achterbahn', diff: 4, theme: 'sunset', width: 12, author: 33400,
    desc: 'Steile Abfahrten, eine Helix über die eigene Strecke und Abschnitte ohne Bande.',
    build(T) {
      T.straight(30);
      T.boost(10);
      T.slope(-18, 40); T.straight(60); T.slope(0, 30);
      T.boost(8);
      T.slope(16, 30); T.straight(40); T.slope(0, 70);
      T.straight(30);
      T.cp();
      T.walls('none');
      T.turn(-90, 50);
      T.straight(40);
      T.walls('both');
      T.slope(5, 15); T.turn(270, 32, { bank: 18 }); T.slope(0, 15);
      T.cp();
      T.straight(20);
      T.boost(10);
      T.loop(16);
      T.straight(20);
      T.slope(-14, 25); T.straight(30); T.slope(0, 25);
      T.boost(10);
      jump(T, { ramp: 12, gap: 34, drop: 8, land: -8, landLen: 55 });
      T.straight(30);
      T.walls('none');
      T.turn(90, 40);
      T.straight(30);
      T.walls('both');
      T.cp();
      T.turn(-120, 30, { bank: 40 });
      T.straight(30);
      T.cp();
      T.slope(-15, 30); T.straight(40); T.slope(0, 30);
      T.boost(10);
      T.loop(17);
      T.straight(20);
      T.walls('none');
      T.turn(70, 45);
      T.straight(30);
      T.walls('both');
      T.slope(10, 25); T.turn(-200, 34, { bank: 25 }); T.slope(0, 25);
      T.straight(40);
      T.finish();
    },
  },
  {
    id: 't12', name: 'Neonnacht', diff: 5, theme: 'night', width: 10, author: 33000,
    desc: 'Schmale Fahrbahn ohne Bande, Drehbalken und präzise Sprünge im Dunkeln.',
    build(T) {
      T.straight(40);
      T.boost(10);
      T.walls('none');
      T.straight(40);
      T.turn(60, 50); T.turn(-60, 50);
      T.straight(20);
      jump(T, { ramp: 12, gap: 30, drop: 6, land: -7, landLen: 45 });
      T.cp();
      T.turn(90, 40, { bank: 20 });
      T.straight(20, { w: 8 });
      T.straight(40);
      T.turn(-90, 40, { bank: 20, w: 10 });
      T.walls('both');
      T.straight(10);
      T.obstacle('spinner', { speed: 1.3 });
      T.straight(35);
      T.obstacle('spinner', { speed: -1.3, phase: 0.8 });
      T.straight(5);
      T.cp();
      T.straight(30);
      T.boost(10);
      T.loop(15);
      T.walls('none');
      T.straight(20);
      jump(T, { ramp: 10, gap: 24, drop: 2, land: -4, landLen: 40 });
      T.turn(-120, 35, { bank: 30 });
      T.straight(20);
      T.cp();
      T.walls('both');
      T.twist(85, 25); T.straight(35); T.twist(0, 25);
      T.boost(10);
      T.straight(30);
      T.cp();
      T.walls('none');
      T.turn(-70, 45, { bank: 15 });
      T.straight(20, { w: 8 });
      T.turn(70, 45, { bank: 15, w: 10 });
      T.walls('both');
      T.straight(10);
      T.obstacle('spinner', { speed: 1.5 });
      T.straight(30);
      T.boost(10);
      jump(T, { ramp: 12, gap: 34, drop: 8 });
      T.walls('none');
      T.turn(90, 45, { bank: 20 });
      T.walls('both');
      T.straight(40);
      T.finish();
    },
  },
  {
    id: 't13', name: 'Endstation', diff: 5, theme: 'night', width: 11, author: 45000,
    desc: 'Alles auf einmal: Eis über Lücken, Hämmer, Wallride, Sprungpad und Hindernisse im Looping-Ausgang.',
    build(T) {
      T.straight(40);
      T.boost(10);
      T.straight(20);
      T.loop(15);
      T.straight(15);
      T.straight(40, { surf: 'ice' });
      T.turn(90, 40, { surf: 'ice', bank: 20 });
      T.straight(10);
      T.cp();
      T.walls('none');
      T.boost(8);
      jump(T, { ramp: 12, gap: 34, drop: 6, land: -7, landLen: 45, surf: 'ice' });
      T.walls('both');
      T.straight(20);
      T.obstacle('pendulum', {});
      T.straight(30);
      T.obstacle('pendulum', { phase: Math.PI });
      T.straight(30);
      T.cp();
      T.turn(-90, 32, { bank: 50 });
      T.twist(-85, 25); T.straight(40); T.twist(0, 25);
      T.straight(15);
      T.pad(6);
      T.straight(15);
      T.obstacle('barrier', { h: 2.6 });
      T.straight(80);
      T.cp();
      T.walls('none');
      T.turn(120, 36, { bank: 25 });
      T.straight(20, { w: 8 });
      T.slope(-12, 20); T.straight(30); T.slope(0, 20);
      T.walls('both');
      T.boost(10);
      T.loop(16, { left: true, w: 11 });
      T.straight(10);
      T.obstacle('slider', {});
      T.straight(30);
      T.obstacle('spinner', { speed: 1.4 });
      T.straight(35);
      T.cp();
      T.boost(10);
      jump(T, { ramp: 13, gap: 40, drop: 8, land: -8, landLen: 60 });
      T.turn(-60, 50);
      T.straight(30);
      T.cp();
      T.straight(20, { surf: 'ice' });
      T.turn(90, 45, { surf: 'ice', bank: 35 });
      T.straight(20);
      T.twist(85, 25); T.straight(40); T.twist(0, 25);
      T.walls('none');
      T.straight(20, { w: 8 });
      T.turn(-80, 45, { bank: 15, w: 10 });
      T.walls('both');
      T.boost(10);
      T.loop(16);
      T.straight(15);
      T.obstacle('pendulum', { phase: 0.7 });
      T.straight(30);
      T.pad(6);
      T.straight(15);
      T.obstacle('barrier', { h: 2.6 });
      T.straight(80);
      T.finish();
    },
  },
];
