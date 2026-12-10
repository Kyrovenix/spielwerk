// Building materials of Bridge Engineer. All values are for a PAIR of members: the editor
// draws one line, the bridge has the same member on its left and right side (two trusses),
// so a vehicle in the middle of the deck loads both equally and the side view carries the
// whole load. Strength and stiffness are game values in a plausible range (kN, kNm), chosen so
// that deformations are visible before something breaks.
//
//   price     Fr. per metre               mass   kg per metre (both sides together)
//   T, C      tension and crushing limit  N      (C = 0: cable, goes slack in compression)
//   Lb        members longer than this buckle before they crush: limit C · (Lb / L)² (Euler)
//   EI        bending stiffness           N m²   (buckling: π²·EI / L², joint stiffness 2·EI / L)
//   EA        axial stiffness             N      (elongation = N · L / EA)
//   Mmax      moment at a rigid joint     N m    (more breaks the member at that end)
//   Mspan     deck only: moment between its nodes under the wheels (stringers and slab are
//             stronger in the span than in their connections to the cross girders)
//   maxLen    longest member              m
//   road      vehicles drive on it        rigid  takes part in rigid joints (else always pinned)

export const G = 9.81;
export const DECK_W = 4.6; // width of the deck (m)
export const TRUSS_Z = 2.55; // the two side trusses at z = ±TRUSS_Z
export const XBEAM = { mass: 200, price: 30 }; // automatic cross girder under each road node
export const BRACE = { mass: 120, price: 20, clear: 4.8 }; // top bracing above the clearance
export const JOINT_PRICE = { hinge: 60, split: 120, splitR: 120 };

export const MATERIALS = {
  road: {
    id: 'road', Lb: 4, name: 'Strasse', price: 170, mass: 300, T: 260e3, C: 260e3, EI: 2.6e6, EA: 60e6, Mmax: 90e3, Mspan: 120e3, maxLen: 4,
    road: true, rigid: true, mu: 0.9, color: '#454a52', edge: '#f2c94c', thick: 0.34,
    desc: 'Fahrbahnplatte mit Längsträgern. Trägt Autos, Busse und Lastwagen auch in 4 m langen Feldern. Für Kipplaster und Schwertransporte braucht sie kürzere Felder.',
  },
  road2: {
    id: 'road2', Lb: 5, name: 'Verstärkte Strasse', price: 330, mass: 500, T: 560e3, C: 560e3, EI: 6.5e6, EA: 150e6, Mmax: 150e3, Mspan: 240e3, maxLen: 5,
    road: true, rigid: true, mu: 0.9, color: '#3a3f47', edge: '#ff8a3d', thick: 0.42,
    desc: 'Stahlbetonplatte auf Stahlträgern. Trägt auch Schwertransporte in 5 m langen Feldern. Teurer und schwerer.',
  },
  wood: {
    id: 'wood', Lb: 3, name: 'Holz', price: 70, mass: 40, T: 150e3, C: 130e3, EI: 0.8e6, EA: 24e6, Mmax: 18e3, maxLen: 5,
    rigid: true, color: '#b07a43', thick: 0.26,
    desc: 'Günstig und leicht. Reicht für Autos und Lieferwagen, wenn die Kräfte gut verteilt sind.',
  },
  steel: {
    id: 'steel', Lb: 4.5, name: 'Stahl', price: 210, mass: 85, T: 440e3, C: 400e3, EI: 4.2e6, EA: 130e6, Mmax: 70e3, maxLen: 8,
    rigid: true, color: '#c8472f', thick: 0.3,
    desc: 'Etwa dreimal so stark wie Holz und deutlich steifer. Für grosse Spannweiten und schwere Lasten.',
  },
  cable: {
    id: 'cable', name: 'Stahlseil', price: 110, mass: 14, T: 620e3, C: 0, EI: 0, EA: 95e6, Mmax: 0, maxLen: 32,
    cable: true, color: '#2b3038', thick: 0.11,
    desc: 'Nimmt nur Zug auf und hängt bei Druck schlaff durch. Ideal für Hänge- und Schrägseilbrücken.',
  },
  concrete: {
    id: 'concrete', Lb: 6, name: 'Beton', price: 150, mass: 650, T: 150e3, C: 1500e3, EI: 32e6, EA: 650e6, Mmax: 90e3, maxLen: 8,
    rigid: true, color: '#b8b3a9', thick: 0.7,
    desc: 'Stahlbeton: sehr druckfest und schwer, auf Zug nur mässig. Für Pfeiler, Stützen und als Gegengewicht.',
  },
  hydraulic: {
    id: 'hydraulic', Lb: 7, name: 'Hydraulik', price: 160, base: 420, mass: 150, T: 1000e3, C: 1000e3, EI: 8e6, EA: 60e6, Mmax: 0, maxLen: 8,
    hydraulic: true, color: '#f0b928', rod: '#d9dee5', thick: 0.36,
    desc: 'Zylinder, der seine Länge ändert. Beide Enden sind drehbar gelagert, das Öl federt etwas nach und dämpft Schwingungen. Bewegt Klappen.',
  },
};
export const MAT_ORDER = ['road', 'road2', 'wood', 'steel', 'cable', 'concrete', 'hydraulic'];

// compression limit of a member of length L: crushing or Euler buckling, whichever is lower
export function compLimit(m, L) {
  if (!m.C) return 0;
  if (m.Lb) return L <= m.Lb ? m.C : m.C * (m.Lb / L) ** 2;
  if (!m.EI) return m.C;
  return Math.min(m.C, (Math.PI * Math.PI * m.EI) / (L * L));
}

export function beamPrice(m, L) { return Math.round(m.price * L + (m.base || 0)); }
export function beamMass(m, L) { return m.mass * L; }

// key figures for the material panel, rounded for display
export function matInfo(id, L = 3) {
  const m = MATERIALS[id];
  return {
    name: m.name, price: m.price, base: m.base || 0, mass: m.mass, maxLen: m.maxLen,
    T: Math.round(m.T / 1000), C: Math.round(m.C / 1000), CL: Math.round(compLimit(m, L) / 1000), L,
    M: Math.round((m.Mmax || 0) / 1000), MS: Math.round((m.Mspan || 0) / 1000), stiff: Math.round(m.EA / 1e6), desc: m.desc,
  };
}
