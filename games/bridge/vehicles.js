// Test vehicles. Coordinates are in the vehicle frame at rest: x forward (the direction of
// travel), y up from the ground (wheels touch y = 0). A vehicle is one or two rigid bodies; a
// trailer hangs on the body in front at a shared hitch point and can turn around it.
//   mass   kg of the body including its load        load   share of the body's weight per axle
//   r      wheel radius (m)                           drive  driven axle
//   speed  cruising speed (m/s)   power  W   acc / dec  m/s²   width  m (3D model)
// The rest of a body's weight (1 − Σ load) rests on the hitch of the body in front.

export const VEHICLES = {
  car: {
    name: 'Kleinwagen', short: 'Auto', speed: 12.5, power: 60e3, acc: 2.6, dec: 6, width: 1.75, model: 'car',
    bodies: [{ mass: 1250, x0: -1.95, x1: 1.95, h: 1.45, axles: [{ x: -1.22, r: 0.31, load: 0.42 }, { x: 1.25, r: 0.31, load: 0.58, drive: true }] }],
  },
  sport: {
    name: 'Sportwagen', short: 'Sportwagen', speed: 21, power: 280e3, acc: 6, dec: 8, width: 1.9, model: 'sport',
    bodies: [{ mass: 1450, x0: -2.2, x1: 2.2, h: 1.2, axles: [{ x: -1.35, r: 0.33, load: 0.55, drive: true }, { x: 1.3, r: 0.33, load: 0.45 }] }],
  },
  van: {
    name: 'Lieferwagen', short: 'Lieferwagen', speed: 11, power: 100e3, acc: 2, dec: 5, width: 2.0, model: 'van',
    bodies: [{ mass: 3200, x0: -2.8, x1: 2.8, h: 2.55, axles: [{ x: -1.75, r: 0.36, load: 0.55 }, { x: 1.85, r: 0.36, load: 0.45, drive: true }] }],
  },
  bus: {
    name: 'Linienbus', short: 'Bus', speed: 10, power: 220e3, acc: 1.3, dec: 4, width: 2.55, model: 'bus',
    bodies: [{ mass: 15000, x0: -6, x1: 6, h: 3.1, axles: [{ x: -2.45, r: 0.5, load: 0.63, drive: true }, { x: 3.55, r: 0.5, load: 0.37 }] }],
  },
  truck: {
    name: 'Lastwagen', short: 'Lastwagen', speed: 9, power: 240e3, acc: 1.2, dec: 4, width: 2.5, model: 'truck',
    bodies: [{ mass: 16000, x0: -4.6, x1: 4.6, h: 3.5, axles: [{ x: -2.95, r: 0.52, load: 0.32, drive: true }, { x: -1.6, r: 0.52, load: 0.32, drive: true }, { x: 3.1, r: 0.52, load: 0.36 }] }],
  },
  dump: {
    name: 'Kipplaster', short: 'Kipplaster', speed: 8, power: 330e3, acc: 1, dec: 3.5, width: 2.55, model: 'dump',
    bodies: [{ mass: 30000, x0: -4.4, x1: 4.6, h: 3.4, axles: [{ x: -3.25, r: 0.55, load: 0.29, drive: true }, { x: -1.85, r: 0.55, load: 0.29, drive: true }, { x: 1.75, r: 0.55, load: 0.21 }, { x: 3.15, r: 0.55, load: 0.21 }] }],
  },
  tractor: {
    name: 'Traktor mit Anhänger', short: 'Traktor', speed: 7, power: 110e3, acc: 1.2, dec: 3.5, width: 2.4, model: 'tractor',
    bodies: [
      { mass: 6000, x0: -1.9, x1: 2.4, h: 2.9, axles: [{ x: -0.95, r: 0.82, load: 0.62, drive: true }, { x: 1.45, r: 0.52, load: 0.38, drive: true }] },
      { mass: 9000, x0: -9.4, x1: -3.0, h: 3.2, hitch: [-2.35, 0.75], model: 'hay', axles: [{ x: -6.0, r: 0.5, load: 0.42 }, { x: -7.5, r: 0.5, load: 0.42 }] },
    ],
  },
  heavy: {
    name: 'Schwertransport', short: 'Schwertransport', speed: 4.5, power: 480e3, acc: 0.5, dec: 2, width: 3.0, model: 'heavy',
    bodies: [
      { mass: 13000, x0: -2.4, x1: 3.6, h: 3.4, axles: [{ x: -1.75, r: 0.53, load: 0.3, drive: true }, { x: -0.4, r: 0.53, load: 0.3, drive: true }, { x: 2.6, r: 0.53, load: 0.4 }] },
      { mass: 50000, x0: -17.2, x1: -1.6, h: 4.2, hitch: [-1.0, 1.35], model: 'lowloader', axles: [
        { x: -9.4, r: 0.45, load: 0.14 }, { x: -10.8, r: 0.45, load: 0.14 }, { x: -12.2, r: 0.45, load: 0.14 },
        { x: -13.6, r: 0.45, load: 0.14 }, { x: -15.0, r: 0.45, load: 0.14 }, { x: -16.4, r: 0.45, load: 0.14 }] },
    ],
  },
};

export const VEHICLE_ORDER = ['car', 'van', 'bus', 'truck', 'tractor', 'dump', 'heavy', 'sport'];

export const totalMass = (id) => VEHICLES[id].bodies.reduce((s, b) => s + b.mass, 0);
export function vehicleLength(id) {
  const v = VEHICLES[id];
  let a = Infinity, b = -Infinity;
  for (const bd of v.bodies) { a = Math.min(a, bd.x0); b = Math.max(b, bd.x1); }
  return b - a;
}
export const axleCount = (id) => VEHICLES[id].bodies.reduce((s, b) => s + b.axles.length, 0);
