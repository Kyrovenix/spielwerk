import * as THREE from 'three';

// Side profile (z = length with +z at the rear, y = height) extruded across the car's width.
function extrude(points, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2);
  geo.translate(depth / 2, 0, 0);
  return geo;
}

const BODY = [[2.05, -0.47], [2.12, -0.05], [1.35, 0.06], [0.7, 0.1], [-0.9, 0.0], [-1.7, -0.18], [-2.2, -0.3], [-2.22, -0.44], [-1.95, -0.48]];
const CANOPY = [[0.75, 0.08], [0.35, 0.5], [-0.35, 0.52], [-1.0, 0.02]];

// mk(kind, color) returns a material; kinds: paint, dark, glass, tire, rim, tail, head, flame.
export function buildCar(mk, color, opts = {}) {
  const group = new THREE.Group();
  const shadow = !!opts.shadow;
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    parent.add(m);
    return m;
  };
  const paint = mk('paint', color);
  const dark = mk('dark');
  add(extrude(BODY, 1.9), paint);
  add(extrude(CANOPY, 1.08), mk('glass'));
  add(new THREE.BoxGeometry(0.34, 0.3, 2.3), dark, 0.98, -0.3, 0.05);
  add(new THREE.BoxGeometry(0.34, 0.3, 2.3), dark, -0.98, -0.3, 0.05);
  add(new THREE.BoxGeometry(2.05, 0.06, 0.42), dark, 0, -0.46, -2.1);
  add(new THREE.BoxGeometry(2.1, 0.07, 0.5), paint, 0, 0.44, 1.9);
  add(new THREE.BoxGeometry(0.06, 0.36, 0.56), dark, 1.05, 0.3, 1.9);
  add(new THREE.BoxGeometry(0.06, 0.36, 0.56), dark, -1.05, 0.3, 1.9);
  add(new THREE.BoxGeometry(0.08, 0.4, 0.12), dark, 0.42, 0.2, 1.85);
  add(new THREE.BoxGeometry(0.08, 0.4, 0.12), dark, -0.42, 0.2, 1.85);
  add(new THREE.BoxGeometry(0.9, 0.04, 1.6), mk('stripe'), 0, 0.03, -1.1).rotation.x = -0.11;

  const tail = mk('tail'), head = mk('head');
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.5, 0.1, 0.05), tail, sx * 0.6, -0.08, 2.13).castShadow = false;
    add(new THREE.BoxGeometry(0.42, 0.08, 0.05), head, sx * 0.62, -0.3, -2.22).castShadow = false;
  }

  const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.34, 14);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.36, 6);
  rimGeo.rotateZ(Math.PI / 2);
  const tire = mk('tire'), rim = mk('rim');
  const wheels = [], front = [];
  for (const [x, z, isFront] of [[0.98, -1.32, true], [-0.98, -1.32, true], [0.98, 1.35, false], [-0.98, 1.35, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.22, z);
    group.add(pivot);
    const spin = new THREE.Group();
    pivot.add(spin);
    add(tireGeo, tire, 0, 0, 0, spin);
    add(rimGeo, rim, 0, 0, 0, spin);
    wheels.push(spin);
    if (isFront) front.push(pivot);
  }

  let flame = null;
  if (!opts.ghost) {
    const fg = new THREE.ConeGeometry(0.24, 1.6, 8, 1, true);
    fg.rotateX(Math.PI / 2);
    fg.translate(0, 0, 0.8);
    flame = new THREE.Group();
    for (const sx of [-0.5, 0.5]) {
      const m = new THREE.Mesh(fg, mk('flame'));
      m.position.set(sx, -0.12, 2.1);
      flame.add(m);
    }
    flame.visible = false;
    group.add(flame);
  }

  return { group, wheels, front, flame, paint, spin: 0 };
}
