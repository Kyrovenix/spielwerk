// All aircraft parts: what they weigh, cost, which research unlocks them, their size and what
// they do in the flight model. Units: metres, kilograms, watts, newtons, seconds.
// Part frame: -Z is forward (direction of flight), +Y up, +X to the right (starboard).
// Fuselage parts lie along Z, centred on the origin. Wings start at x = 0 (root) and reach
// to +X; the root chord is centred on z = 0. Control surfaces hinge at z = 0 and reach
// back to +Z. Gear legs hang down from y = 0.

// cross sections of the fuselage families: width, height
export const SECTIONS = {
  S: { w: 1.1, h: 1.2, name: 'klein' },
  M: { w: 1.7, h: 1.85, name: 'mittel' },
  L: { w: 2.8, h: 3.0, name: 'gross' },
  T: { w: 0.62, h: 0.62, name: 'Rahmen' },
};

export const CATS = [
  { id: 'cockpit', name: 'Cockpit' },
  { id: 'rumpf', name: 'Rumpf' },
  { id: 'fluegel', name: 'Flügel' },
  { id: 'steuer', name: 'Steuerflächen' },
  { id: 'antrieb', name: 'Antrieb' },
  { id: 'energie', name: 'Energie' },
  { id: 'fahrwerk', name: 'Fahrwerk' },
  { id: 'nutzlast', name: 'Nutzlast' },
  { id: 'system', name: 'Systeme' },
];

export const PILOT_KG = 80;
export const PAX_KG = 85;
export const FUEL_PRICE = 2.2; // credits per kg
// Fuel and battery use run 20 times faster than in reality, like the travel times of a map
// that is 24 km wide instead of a few hundred: a light aircraft flies about half an hour.
export const BURN = 20;
export const KWH_PRICE = 0.6; // credits per kWh

// helpers that build the dimension data of a part family
const fus = (sec, len, extra = {}) => ({ kind: 'fuselage', section: sec, sectionBack: sec, len, ...extra });

// Wing geometry: span, root chord, tip chord, sweep (leading edge offset of the tip, + backward),
// thickness at the root (m), alpha0 (zero lift angle, degrees, negative for cambered profiles),
// stall angle (degrees), g limit, never exceed speed (m/s)
const wing = (span, cr, ct, sweep, thick, a0, stall, glim, vne, extra = {}) => ({ span, cr, ct, sweep, thick, a0, stall, glim, vne, ...extra });

export const PARTS = [
  // ---------------- cockpit ----------------
  { id: 'cockpit_s', name: 'Cockpit klein', cat: 'cockpit', tech: 'basis', price: 1200, mass: 70 + PILOT_KG,
    desc: 'Einsitzige Kanzel mit Rundumsicht und 30 kg Gepäckraum. Vorne passt ein Motor, hinten ein kleines Rumpfsegment.',
    ...fus('S', 2.0, { nose: 'cowl' }), cockpit: { seats: 1, eye: [0, 0.7, 0.0] }, cargo: 30, hp: 1.6 },
  { id: 'sitz', name: 'Pilotensitz (offen)', cat: 'cockpit', tech: 'basis', price: 350, mass: 15 + PILOT_KG,
    desc: 'Offener Sitz mit Windschutz. Leicht und billig, aber mit viel Luftwiderstand. Wird oben auf ein Bauteil gesetzt.',
    kind: 'seat', box: [[-0.32, 0, -0.42], [0.32, 1.0, 0.36]], cockpit: { seats: 1, eye: [0, 0.95, 0.02] }, drag: [0.5, 0.25, 0.55], hp: 1.2 },
  { id: 'cockpit_m', name: 'Cockpit mittel', cat: 'cockpit', tech: 'rumpf2', price: 2600, mass: 150 + 2 * PILOT_KG,
    desc: 'Cockpit für Pilot und einen Fluggast, mit 80 kg Gepäckraum, für mittlere Rümpfe.',
    ...fus('M', 2.8, { nose: 'cowl' }), cockpit: { seats: 2, eye: [-0.4, 0.62, -0.2] }, cargo: 80, seats: 1, hp: 2 },
  { id: 'cockpit_jet', name: 'Jet-Cockpit', cat: 'cockpit', tech: 'jet', price: 4200, mass: 180 + PILOT_KG,
    desc: 'Spitze Nase mit Blasenhaube für schnelle Flugzeuge. Sehr wenig Luftwiderstand.',
    ...fus('S', 3.4, { nose: 'point' }), cockpit: { seats: 1, eye: [0, 0.74, 0.4] }, hp: 1.8 },
  { id: 'cockpit_l', name: 'Cockpit gross', cat: 'cockpit', tech: 'gross', price: 7000, mass: 740 + 2 * PILOT_KG,
    desc: 'Nase eines Linienflugzeugs mit Platz für zwei Piloten und Wetterradar.',
    ...fus('L', 4.4, { nose: 'airliner' }), cockpit: { seats: 2, eye: [-0.55, 0.85, -0.9] }, cargo: 200, hp: 3 },

  // ---------------- fuselage ----------------
  { id: 'rumpf_s', name: 'Rumpfsegment klein', cat: 'rumpf', tech: 'basis', price: 250, mass: 40, desc: 'Kurzes Segment mit kleinem Querschnitt.', ...fus('S', 1.5), hp: 1.4 },
  { id: 'rumpf_s2', name: 'Rumpfsegment klein lang', cat: 'rumpf', tech: 'basis', price: 380, mass: 62, desc: 'Langes Segment, gut für einen langen Hebel zum Leitwerk.', ...fus('S', 2.5), hp: 1.4 },
  { id: 'nase_s', name: 'Nasenkegel klein', cat: 'rumpf', tech: 'basis', price: 150, mass: 14, desc: 'Spitze Verkleidung vorne. Senkt den Luftwiderstand deutlich.', ...fus('S', 1.2, { shape: 'nose' }), hp: 1 },
  { id: 'heck_s', name: 'Hecksegment klein', cat: 'rumpf', tech: 'basis', price: 220, mass: 28, desc: 'Verjüngtes Heck, nach oben gezogen. Das Leitwerk sitzt meist hier.', ...fus('S', 2.4, { shape: 'tail', sectionBack: null }), hp: 1.2 },
  { id: 'rahmen', name: 'Leichter Strukturrahmen', cat: 'rumpf', tech: 'basis', price: 160, mass: 16, desc: 'Gitterrohr-Rahmen: sehr leicht, aber mit mehr Luftwiderstand pro Meter.', ...fus('T', 2.0, { shape: 'truss' }), hp: 0.9 },
  { id: 'adapter_sm', name: 'Verbindungsstück klein–mittel', cat: 'rumpf', tech: 'rumpf2', price: 220, mass: 30, desc: 'Übergang von kleinem zu mittlerem Querschnitt. Um 180° drehen für die Gegenrichtung.', ...fus('S', 1.0, { sectionBack: 'M', shape: 'adapter' }), hp: 1.4 },
  { id: 'rumpf_m', name: 'Rumpfsegment mittel', cat: 'rumpf', tech: 'rumpf2', price: 520, mass: 95, desc: 'Segment für mittlere Flugzeuge.', ...fus('M', 2.0), hp: 2 },
  { id: 'nase_m', name: 'Nasenkegel mittel', cat: 'rumpf', tech: 'rumpf2', price: 300, mass: 34, desc: 'Verkleidung für mittlere Rümpfe.', ...fus('M', 1.8, { shape: 'nose' }), hp: 1.4 },
  { id: 'heck_m', name: 'Hecksegment mittel', cat: 'rumpf', tech: 'rumpf2', price: 480, mass: 80, desc: 'Langes, nach oben gezogenes Heck.', ...fus('M', 3.6, { shape: 'tail', sectionBack: null }), hp: 1.8 },
  { id: 'adapter_ml', name: 'Verbindungsstück mittel–gross', cat: 'rumpf', tech: 'gross', price: 600, mass: 110, desc: 'Übergang von mittlerem zu grossem Querschnitt.', ...fus('M', 1.6, { sectionBack: 'L', shape: 'adapter' }), hp: 2.2 },
  { id: 'rumpf_l', name: 'Rumpfsegment gross', cat: 'rumpf', tech: 'gross', price: 1500, mass: 360, desc: 'Breiter Rumpf für Fracht- und Linienflugzeuge.', ...fus('L', 3.0), hp: 3 },
  { id: 'nase_l', name: 'Nasenkegel gross', cat: 'rumpf', tech: 'gross', price: 800, mass: 120, desc: 'Grosse Bugverkleidung.', ...fus('L', 2.8, { shape: 'nose' }), hp: 2 },
  { id: 'heck_l', name: 'Hecksegment gross', cat: 'rumpf', tech: 'gross', price: 1400, mass: 300, desc: 'Grosses Heck mit hochgezogenem Abschluss.', ...fus('L', 6.0, { shape: 'tail', sectionBack: null }), hp: 2.6 },

  // ---------------- wings ----------------
  { id: 'fluegel_kurz', name: 'Flügel kurz', cat: 'fluegel', tech: 'basis', price: 450, mass: 40, desc: 'Kurzer, robuster Flügel. Wendig, braucht aber mehr Tempo.', kind: 'wing', chiral: true, wing: wing(2.6, 1.5, 1.1, 0.1, 0.17, -2, 15, 7, 95), hp: 1.4 },
  { id: 'fluegel_lang', name: 'Flügel lang', cat: 'fluegel', tech: 'basis', price: 800, mass: 78, desc: 'Grosse Spannweite: viel Auftrieb, gutmütig, langsamer in der Rolle.', kind: 'wing', chiral: true, wing: wing(4.6, 1.6, 1.0, 0.15, 0.19, -2.2, 15, 5.5, 85), hp: 1.4 },
  { id: 'fluegel_schmal', name: 'Flügel schmal', cat: 'fluegel', tech: 'basis', price: 650, mass: 36, desc: 'Schlanker Flügel mit grosser Streckung: wenig induzierter Widerstand, gut zum Gleiten.', kind: 'wing', chiral: true, wing: wing(4.2, 1.0, 0.6, 0.1, 0.12, -2.5, 13, 4.5, 75), hp: 1 },
  { id: 'fluegel_breit', name: 'Flügel breit', cat: 'fluegel', tech: 'transport', price: 1400, mass: 125, desc: 'Tiefer, stark gewölbter Flügel. Viel Auftrieb bei wenig Tempo, ideal für kurze Pisten und Lasten.', kind: 'wing', chiral: true, wing: wing(3.6, 2.6, 1.9, 0.15, 0.33, -3.5, 16, 4.5, 80), hp: 1.8 },
  { id: 'fluegel_gross', name: 'Tragflügel gross', cat: 'fluegel', tech: 'gross', price: 4800, mass: 620, desc: 'Grosser Flügel für schwere Flugzeuge, mit eingebautem Tank für 800 kg Treibstoff.', kind: 'wing', chiral: true, wing: wing(9.0, 3.8, 1.6, 1.4, 0.45, -2.5, 14, 3.8, 150), tank: { fuel: 800 }, hp: 3 },
  { id: 'pfeilfluegel', name: 'Pfeilflügel', cat: 'fluegel', tech: 'jet', price: 3200, mass: 165, desc: 'Nach hinten gepfeilt: wenig Widerstand bei hohem Tempo, reisst später ab, braucht aber mehr Landegeschwindigkeit.', kind: 'wing', chiral: true, wing: wing(4.0, 3.2, 1.2, 2.6, 0.22, -1, 18, 8, 290), hp: 2 },
  { id: 'deltafluegel', name: 'Deltaflügel', cat: 'fluegel', tech: 'exo', price: 5200, mass: 260, desc: 'Dreieckflügel mit sehr grosser Tiefe. Fliegt bis zu grossen Anstellwinkeln, hat aber viel induzierten Widerstand.', kind: 'wing', chiral: true, wing: wing(3.6, 6.0, 0.5, 5.2, 0.3, 0, 30, 9, 320), hp: 2.4 },
  { id: 'vorwaertsfluegel', name: 'Vorwärts gepfeilter Flügel', cat: 'fluegel', tech: 'exo', price: 4200, mass: 150, desc: 'Experimenteller Flügel mit nach vorne gepfeilter Vorderkante. Sehr wendig, die Spitzen reissen zuletzt ab.', kind: 'wing', chiral: true, wing: wing(4.0, 2.2, 1.2, -1.3, 0.2, -1.5, 19, 7, 260), hp: 1.8 },
  { id: 'ente', name: 'Entenflügel (Canard)', cat: 'fluegel', tech: 'exo', price: 1800, mass: 26, desc: 'Kleiner, ganz beweglicher Flügel vor dem Schwerpunkt. Steuert die Längsneigung wie ein Höhenruder.', kind: 'wing', chiral: true, wing: wing(1.5, 0.9, 0.5, 0.35, 0.09, 0, 16, 9, 300, { allMoving: 'pitch', defl: 15 }), hp: 1.2 },
  { id: 'hoehenleitwerk', name: 'Höhenleitwerk', cat: 'fluegel', tech: 'basis', price: 250, mass: 10, desc: 'Kleiner waagrechter Flügel hinten. Hält die Nase stabil und trägt das Höhenruder.', kind: 'wing', chiral: true, wing: wing(1.6, 0.85, 0.6, 0.18, 0.09, 0, 16, 9, 120), hp: 1 },
  { id: 'hoehenleitwerk_gross', name: 'Höhenleitwerk gross', cat: 'fluegel', tech: 'steuer2', price: 620, mass: 32, desc: 'Grosses Höhenleitwerk für lange oder schwere Flugzeuge.', kind: 'wing', chiral: true, wing: wing(3.0, 1.5, 0.9, 0.45, 0.14, 0, 16, 8, 200), hp: 1.4 },
  { id: 'pendelruder', name: 'Pendelhöhenleitwerk', cat: 'fluegel', tech: 'jet', price: 1600, mass: 40, desc: 'Ganz bewegliches Höhenleitwerk für schnelle Flugzeuge. Wirkt selbst als Höhenruder.', kind: 'wing', chiral: true, wing: wing(2.2, 1.6, 0.6, 1.0, 0.1, 0, 18, 9, 320, { allMoving: 'pitch', defl: 12 }), hp: 1.4 },
  { id: 'seitenleitwerk', name: 'Seitenleitwerk', cat: 'fluegel', tech: 'basis', price: 280, mass: 12, desc: 'Senkrechte Flosse. Hält das Flugzeug gerade im Wind und trägt das Seitenruder.', kind: 'wing', vertical: true, wing: wing(1.4, 1.3, 0.75, 0.55, 0.1, 0, 16, 9, 120), hp: 1 },
  { id: 'seitenleitwerk_gross', name: 'Seitenleitwerk gross', cat: 'fluegel', tech: 'steuer2', price: 650, mass: 34, desc: 'Grosse Flosse für schwere und schnelle Flugzeuge.', kind: 'wing', vertical: true, wing: wing(2.6, 2.6, 1.3, 1.3, 0.16, 0, 16, 8, 300), hp: 1.6 },

  // ---------------- control surfaces (hinge on a trailing edge) ----------------
  { id: 'querruder', name: 'Querruder', cat: 'steuer', tech: 'basis', price: 180, mass: 6, desc: 'An die Hinterkante eines Flügels setzen, möglichst weit aussen. Rollt das Flugzeug.', kind: 'control', chiral: true, control: { role: 'roll', span: 1.4, chord: 0.32, defl: 20 }, hp: 0.8 },
  { id: 'querruder_gross', name: 'Querruder gross', cat: 'steuer', tech: 'steuer2', price: 350, mass: 12, desc: 'Grösseres Querruder für mehr Rollrate.', kind: 'control', chiral: true, control: { role: 'roll', span: 2.4, chord: 0.45, defl: 22 }, hp: 1 },
  { id: 'hoehenruder', name: 'Höhenruder', cat: 'steuer', tech: 'basis', price: 160, mass: 5, desc: 'An die Hinterkante des Höhenleitwerks setzen. Hebt oder senkt die Nase.', kind: 'control', chiral: true, control: { role: 'pitch', span: 1.3, chord: 0.3, defl: 25 }, hp: 0.8 },
  { id: 'hoehenruder_gross', name: 'Höhenruder gross', cat: 'steuer', tech: 'steuer2', price: 330, mass: 12, desc: 'Grosses Höhenruder für schwere Flugzeuge.', kind: 'control', chiral: true, control: { role: 'pitch', span: 2.6, chord: 0.5, defl: 25 }, hp: 1 },
  { id: 'seitenruder', name: 'Seitenruder', cat: 'steuer', tech: 'basis', price: 160, mass: 5, desc: 'An die Hinterkante der Seitenflosse setzen. Dreht die Nase nach links oder rechts.', kind: 'control', chiral: true, control: { role: 'yaw', span: 1.2, chord: 0.32, defl: 25 }, hp: 0.8 },
  { id: 'seitenruder_gross', name: 'Seitenruder gross', cat: 'steuer', tech: 'steuer2', price: 330, mass: 12, desc: 'Grosses Seitenruder.', kind: 'control', chiral: true, control: { role: 'yaw', span: 2.2, chord: 0.5, defl: 25 }, hp: 1 },
  { id: 'landeklappe', name: 'Landeklappe', cat: 'steuer', tech: 'steuer2', price: 300, mass: 9, desc: 'An die Hinterkante innen am Flügel. Mehr Auftrieb und Widerstand für langsame Starts und Landungen (F).', kind: 'control', chiral: true, control: { role: 'flap', span: 1.8, chord: 0.42, defl: 40 }, hp: 0.8 },
  { id: 'landeklappe_gross', name: 'Landeklappe gross', cat: 'steuer', tech: 'transport', price: 700, mass: 26, desc: 'Breite Fowler-Klappe für schwere Flugzeuge.', kind: 'control', chiral: true, control: { role: 'flap', span: 3.2, chord: 0.8, defl: 40 }, hp: 1 },

  // ---------------- propulsion ----------------
  { id: 'prop_klein', name: 'Kleiner Propellermotor', cat: 'antrieb', tech: 'basis', price: 1500, mass: 95, desc: '4-Zylinder-Boxer mit 75 kW (102 PS). Braucht einen Treibstofftank.', kind: 'engine',
    engine: { type: 'piston', power: 75000, prop: 1.8, blades: 2, sfc: 0.27, spool: 0.4, fuel: 'fuel', len: 1.1, dia: 0.72 }, hp: 1.2 },
  { id: 'prop_gross', name: 'Grosser Propellermotor', cat: 'antrieb', tech: 'motoren2', price: 4200, mass: 230, desc: '6-Zylinder mit 220 kW (300 PS) und Dreiblatt-Verstellpropeller.', kind: 'engine',
    engine: { type: 'piston', power: 220000, prop: 2.1, blades: 3, sfc: 0.28, spool: 0.6, fuel: 'fuel', len: 1.45, dia: 0.95 }, hp: 1.5 },
  { id: 'elektro', name: 'Elektromotor', cat: 'antrieb', tech: 'elektro', price: 2400, mass: 32, desc: 'Leiser 50-kW-Motor. Volle Leistung in jeder Höhe, braucht einen Akku.', kind: 'engine',
    engine: { type: 'electric', power: 50000, prop: 1.7, blades: 3, eff: 0.93, spool: 0.15, fuel: 'battery', len: 0.7, dia: 0.5 }, hp: 1.2 },
  { id: 'elektro_gross', name: 'Starker Elektromotor', cat: 'antrieb', tech: 'spezial', price: 7600, mass: 85, desc: 'Elektromotor mit 200 kW für schnelle Elektroflugzeuge.', kind: 'engine',
    engine: { type: 'electric', power: 200000, prop: 2.1, blades: 4, eff: 0.94, spool: 0.2, fuel: 'battery', len: 0.9, dia: 0.66 }, hp: 1.4 },
  { id: 'turboprop', name: 'Turboprop', cat: 'antrieb', tech: 'turboprop', price: 9800, mass: 280, desc: 'Gasturbine mit 800 kW und grossem Vierblattpropeller. Reagiert etwas verzögert.', kind: 'engine',
    engine: { type: 'turboprop', power: 800000, prop: 2.9, blades: 4, sfc: 0.33, spool: 1.6, fuel: 'fuel', len: 2.2, dia: 0.85 }, hp: 1.8 },
  { id: 'jet_klein', name: 'Kleines Strahltriebwerk', cat: 'antrieb', tech: 'jet', price: 12000, mass: 170, desc: 'Turbojet mit 7,5 kN Schub. Stark bei hohem Tempo, durstig und träge beim Hochfahren.', kind: 'engine',
    engine: { type: 'jet', thrust: 7500, tsfc: 0.095, spool: 2.4, fuel: 'fuel', len: 2.3, dia: 0.7 }, hp: 1.6 },
  { id: 'jet_gross', name: 'Leistungsstarkes Strahltriebwerk', cat: 'antrieb', tech: 'gross', price: 36000, mass: 980, desc: 'Mantelstromtriebwerk mit 42 kN Schub für grosse Flugzeuge. Sparsam pro Kilonewton.', kind: 'engine',
    engine: { type: 'jet', thrust: 42000, tsfc: 0.065, spool: 4, fuel: 'fuel', len: 3.6, dia: 1.7, fan: true }, hp: 2.6 },
  { id: 'jet_nb', name: 'Triebwerk mit Nachbrenner', cat: 'antrieb', tech: 'spezial', price: 46000, mass: 620, desc: '24 kN, über 90 % Schub zündet der Nachbrenner: 40 kN bei enormem Verbrauch.', kind: 'engine',
    engine: { type: 'jet', thrust: 24000, ab: 40000, tsfc: 0.085, abTsfc: 0.22, spool: 3, fuel: 'fuel', len: 3.9, dia: 0.95 }, hp: 2 },
  { id: 'schwenk', name: 'Schwenktriebwerk', cat: 'antrieb', tech: 'vtol', price: 21000, mass: 330, desc: 'Strahltriebwerk mit schwenkbarer Düse (K / I): 15 kN Schub nach hinten oder nach unten für Senkrechtstarts.', kind: 'engine',
    engine: { type: 'jet', thrust: 15000, tsfc: 0.1, spool: 1.2, fuel: 'fuel', len: 2.2, dia: 0.9, tilt: 95 }, hp: 1.8 },

  // ---------------- energy ----------------
  { id: 'tank_s', name: 'Rumpftank klein', cat: 'energie', tech: 'basis', price: 300, mass: 25, desc: 'Rumpfsegment mit 110 kg Treibstoff (rund 150 Liter).', ...fus('S', 1.2, { stripe: 'fuel' }), tank: { fuel: 110 }, hp: 1.2 },
  { id: 'tank_m', name: 'Rumpftank mittel', cat: 'energie', tech: 'tanks2', price: 700, mass: 60, desc: 'Mittleres Tanksegment mit 400 kg Treibstoff.', ...fus('M', 1.5, { stripe: 'fuel' }), tank: { fuel: 400 }, hp: 1.6 },
  { id: 'tank_l', name: 'Rumpftank gross', cat: 'energie', tech: 'gross', price: 2400, mass: 220, desc: 'Grosses Tanksegment mit 2400 kg Treibstoff.', ...fus('L', 2.5, { stripe: 'fuel' }), tank: { fuel: 2400 }, hp: 2.4 },
  { id: 'zusatztank', name: 'Zusatztank (Aussenlast)', cat: 'energie', tech: 'tanks2', price: 450, mass: 20, desc: 'Stromlinienförmiger Tank für 120 kg. Kommt unter Flügel oder Rumpf.', kind: 'pod', pod: { len: 2.4, dia: 0.5 }, tank: { fuel: 120 }, hp: 0.8 },
  { id: 'akku_s', name: 'Akkumodul', cat: 'energie', tech: 'elektro', price: 1400, mass: 190, desc: 'Rumpfsegment mit 100 kWh Feststoff-Akku für Elektromotoren.', ...fus('S', 1.2, { stripe: 'battery' }), battery: { kwh: 100 }, hp: 1.2 },
  { id: 'akku_m', name: 'Akkumodul mittel', cat: 'energie', tech: 'spezial', price: 4200, mass: 520, desc: 'Grosser Akku mit 300 kWh im mittleren Querschnitt.', ...fus('M', 1.5, { stripe: 'battery' }), battery: { kwh: 300 }, hp: 1.6 },
  { id: 'akku_pod', name: 'Akkupaket (Aussenlast)', cat: 'energie', tech: 'elektro', price: 700, mass: 75, desc: 'Verkleidetes Akkupaket mit 40 kWh unter Flügel oder Rumpf.', kind: 'pod', pod: { len: 1.8, dia: 0.44 }, battery: { kwh: 40 }, hp: 0.8 },

  // ---------------- landing gear ----------------
  { id: 'spornrad', name: 'Kleines Rad (Spornrad)', cat: 'fahrwerk', tech: 'basis', price: 120, mass: 5, desc: 'Kleines lenkbares Rad unter dem Heck, für Spornradflugzeuge.', kind: 'gear',
    gear: { type: 'wheel', r: 0.14, strut: 0.32, load: 450, steer: 25, brake: false }, hp: 0.8 },
  { id: 'bugrad', name: 'Bugfahrwerk', cat: 'fahrwerk', tech: 'basis', price: 400, mass: 18, desc: 'Lenkbares Rad unter der Nase. Mit zwei Haupträdern hinter dem Schwerpunkt entsteht ein Dreibeinfahrwerk.', kind: 'gear',
    gear: { type: 'wheel', r: 0.2, strut: 0.62, load: 900, steer: 35, brake: false }, hp: 1 },
  { id: 'hauptrad', name: 'Hauptfahrwerk', cat: 'fahrwerk', tech: 'basis', price: 500, mass: 26, desc: 'Gefedertes Rad mit Bremse. Trägt den grössten Teil des Gewichts.', kind: 'gear',
    gear: { type: 'wheel', r: 0.27, strut: 1.0, load: 1300, steer: 0, brake: true }, hp: 1.2 },
  { id: 'rad_gross', name: 'Grosse Räder (Tundra)', cat: 'fahrwerk', tech: 'fahrwerk3', price: 900, mass: 42, desc: 'Ballonreifen für Gras, Kies und kurze Bergpisten. Rollen leicht auf weichem Boden.', kind: 'gear',
    gear: { type: 'wheel', r: 0.42, strut: 0.95, load: 1800, steer: 0, brake: true, rough: true }, hp: 1.5 },
  { id: 'einziehbar_bug', name: 'Einziehbares Bugfahrwerk', cat: 'fahrwerk', tech: 'fahrwerk3', price: 1800, mass: 60, desc: 'Lenkbares Bugrad, das im Flug eingezogen wird (G). Spart viel Widerstand.', kind: 'gear',
    gear: { type: 'wheel', r: 0.25, strut: 1.15, load: 3200, steer: 35, brake: false, retract: true }, hp: 1.4 },
  { id: 'einziehbar_haupt', name: 'Einziehbares Hauptfahrwerk', cat: 'fahrwerk', tech: 'fahrwerk3', price: 2500, mass: 90, desc: 'Hauptfahrwerk mit Bremse, im Flug einziehbar (G).', kind: 'gear',
    gear: { type: 'wheel', r: 0.36, strut: 1.15, load: 6500, steer: 0, brake: true, retract: true }, hp: 1.8 },
  { id: 'schwerlast', name: 'Schweres Fahrwerk', cat: 'fahrwerk', tech: 'gross', price: 9000, mass: 420, desc: 'Doppelrad-Fahrwerk für bis zu 30 t pro Bein, einziehbar.', kind: 'gear',
    gear: { type: 'wheel', r: 0.55, strut: 1.7, load: 30000, steer: 0, brake: true, retract: true, dual: true }, hp: 3 },
  { id: 'kufen', name: 'Landekufen', cat: 'fahrwerk', tech: 'wasser', price: 600, mass: 16, desc: 'Gleitkufe für Schnee und Gletscher. Auf Asphalt bremst sie stark.', kind: 'gear',
    gear: { type: 'skid', len: 1.8, strut: 0.55, load: 1500 }, hp: 1.2 },
  { id: 'schwimmer', name: 'Schwimmer', cat: 'fahrwerk', tech: 'wasser', price: 2200, mass: 70, desc: 'Schwimmkörper mit 1100 Litern Auftrieb. Zwei davon machen ein Wasserflugzeug.', kind: 'gear',
    gear: { type: 'float', len: 4.2, dia: 0.66, vol: 1.1, strut: 0.95, load: 1600 }, hp: 1.4 },

  // ---------------- payload ----------------
  { id: 'frachtraum_s', name: 'Kleiner Frachtraum', cat: 'nutzlast', tech: 'basis', price: 400, mass: 45, desc: 'Rumpfsegment mit Ladeklappe für 300 kg Fracht.', ...fus('S', 1.8, { stripe: 'cargo' }), cargo: 300, hp: 1.3 },
  { id: 'kabine_s', name: 'Passagierkabine klein', cat: 'nutzlast', tech: 'rumpf2', price: 700, mass: 70, desc: 'Kabine mit Fenstern für 3 Passagiere.', ...fus('S', 2.2, { stripe: 'windows' }), seats: 3, hp: 1.4 },
  { id: 'fracht_m', name: 'Frachtmodul mittel', cat: 'nutzlast', tech: 'rumpf2', price: 950, mass: 130, desc: 'Frachtraum für 900 kg im mittleren Querschnitt.', ...fus('M', 2.5, { stripe: 'cargo' }), cargo: 900, hp: 2 },
  { id: 'kabine_m', name: 'Passagierkabine mittel', cat: 'nutzlast', tech: 'transport', price: 1700, mass: 180, desc: 'Kabine für 8 Passagiere.', ...fus('M', 3.0, { stripe: 'windows' }), seats: 8, hp: 2 },
  { id: 'fracht_l', name: 'Frachtmodul gross', cat: 'nutzlast', tech: 'gross', price: 3200, mass: 520, desc: 'Grosser Frachtraum für 4500 kg.', ...fus('L', 4.0, { stripe: 'cargo' }), cargo: 4500, hp: 3 },
  { id: 'kabine_l', name: 'Passagierkabine gross', cat: 'nutzlast', tech: 'gross', price: 4400, mass: 620, desc: 'Kabine mit zwei Gängen für 24 Passagiere.', ...fus('L', 4.0, { stripe: 'windows' }), seats: 24, hp: 3 },

  // ---------------- systems and small parts ----------------
  { id: 'strebe', name: 'Verbindungsstrebe', cat: 'system', tech: 'basis', price: 60, mass: 4, desc: 'Senkrechte Strebe, 1,2 m. Damit lassen sich zum Beispiel Doppeldecker bauen.', kind: 'strut', box: [[-0.1, 0, -0.1], [0.1, 1.2, 0.1]], drag: [0.03, 0.002, 0.03], hp: 0.7 },
  { id: 'ballast', name: 'Ballastgewicht', cat: 'system', tech: 'basis', price: 50, mass: 50, desc: 'Bleiblock mit 50 kg, um den Schwerpunkt zu verschieben.', kind: 'misc', box: [[-0.15, 0, -0.18], [0.15, 0.2, 0.18]], drag: [0.03, 0.05, 0.02], hp: 2 },
  { id: 'fallschirm', name: 'Bergungsfallschirm', cat: 'system', tech: 'basis', price: 400, mass: 15, desc: 'Rettet das Testflugzeug (J). Sinkt mit rund 7 m/s pro 1000 kg auf den Boden.', kind: 'chute', box: [[-0.22, 0, -0.3], [0.22, 0.28, 0.3]], drag: [0.04, 0.03, 0.03], chute: { area: 150 }, hp: 0.8 },
  { id: 'kamera', name: 'Bordkamera', cat: 'system', tech: 'bordsys', price: 600, mass: 4, desc: 'Für Luftbildaufträge. Schaut nach vorne unten, mit den Drehknöpfen ausrichten. P löst aus.', kind: 'camera', box: [[-0.13, -0.22, -0.16], [0.13, 0, 0.16]], drag: [0.02, 0.02, 0.02], cam: { pitch: -35, fov: 50 }, hp: 0.6 },
  { id: 'sensor', name: 'Sensorpaket', cat: 'system', tech: 'bordsys', price: 900, mass: 12, desc: 'Radarhöhenmesser, Windmesser und Messsonde. Nötig für Messflüge.', kind: 'sensor', box: [[-0.18, 0, -0.35], [0.18, 0.18, 0.35]], drag: [0.03, 0.03, 0.02], hp: 0.6 },
  { id: 'scheinwerfer', name: 'Scheinwerfer', cat: 'system', tech: 'bordsys', price: 200, mass: 3, desc: 'Landescheinwerfer für die Nacht (L).', kind: 'light', box: [[-0.12, -0.12, -0.2], [0.12, 0.12, 0.08]], drag: [0.01, 0.01, 0.015], hp: 0.5 },
  { id: 'luftbremse', name: 'Luftbremse', cat: 'system', tech: 'steuer2', price: 400, mass: 8, desc: 'Klappe, die bei B ausfährt und stark bremst. Gut für steile Anflüge.', kind: 'airbrake', box: [[-0.04, -0.35, -0.4], [0.04, 0.35, 0.4]], drag: [0.01, 0.005, 0.01], brakeArea: 0.9, hp: 0.6 },
  { id: 'avionik', name: 'Erweiterte Avionik', cat: 'system', tech: 'avionik', price: 3500, mass: 15, desc: 'Flugbahnanzeige, Anstellwinkel, Gleitpfad zur Zielpiste und frühere Strömungsabriss-Warnung.', kind: 'misc', box: [[-0.2, 0, -0.2], [0.2, 0.18, 0.2]], drag: [0.01, 0.01, 0.01], hp: 0.6 },
  { id: 'autopilot', name: 'Autopilot', cat: 'system', tech: 'autopilot', price: 5000, mass: 10, desc: 'Hält Höhe, Kurs und Tempo (X). Mit Avionik fliegt er auch zum Ziel.', kind: 'misc', box: [[-0.18, 0, -0.18], [0.18, 0.16, 0.18]], drag: [0.01, 0.01, 0.01], hp: 0.6 },
  { id: 'fbw', name: 'Fly-by-Wire-Rechner', cat: 'system', tech: 'fbw', price: 12000, mass: 20, desc: 'Regelt Drehraten und Lage aktiv. Macht auch instabile Entwürfe fliegbar.', kind: 'misc', box: [[-0.22, 0, -0.22], [0.22, 0.2, 0.22]], drag: [0.01, 0.01, 0.01], hp: 0.6 },
  { id: 'steuerduesen', name: 'Steuerdüsen', cat: 'system', tech: 'vtol', price: 6000, mass: 25, desc: 'Druckluftdüsen für Steuerung ohne Fahrt, zum Beispiel im Schwebeflug. Wirken stärker, je weiter vom Schwerpunkt entfernt.', kind: 'rcs', box: [[-0.2, -0.2, -0.2], [0.2, 0.2, 0.2]], drag: [0.02, 0.02, 0.02], rcs: { force: 1800 }, hp: 0.8 },
];

export const PART = Object.fromEntries(PARTS.map((p) => [p.id, p]));

// ---------- fuselage shape ----------
// Cross section of a fuselage-like part at fraction t of its length (0 = front, 1 = back):
// width, height and vertical offset of the centre. Used by the 3D models and the templates.
export function fuselageProfile(T, t) {
  const a = SECTIONS[T.section], b = SECTIONS[T.sectionBack || T.section] || a;
  let w = a.w, h = a.h, y = 0;
  if (T.shape === 'nose') {
    const k = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
    w = a.w * Math.max(0.06, k); h = a.h * Math.max(0.06, k); y = -a.h * 0.08 * (1 - k);
  } else if (T.shape === 'tail') {
    const k = Math.pow(t, 1.25);
    w = a.w * (1 - 0.7 * k); h = a.h * (1 - 0.64 * k); y = a.h * 0.32 * k * 0.95;
  } else if (T.shape === 'adapter') {
    const k = t * t * (3 - 2 * t);
    w = a.w + (b.w - a.w) * k; h = a.h + (b.h - a.h) * k;
  } else if (T.nose === 'cowl') {
    const k = Math.min(1, t / 0.32), s = Math.sqrt(1 - (1 - k) * (1 - k));
    w = a.w * (0.74 + 0.26 * s); h = a.h * (0.72 + 0.28 * s); y = -a.h * 0.1 * (1 - s);
  } else if (T.nose === 'point') {
    const k = Math.min(1, t / 0.5), s = Math.sqrt(Math.max(0, 1 - (1 - k) * (1 - k)));
    w = a.w * Math.max(0.05, s); h = a.h * Math.max(0.05, s); y = -a.h * 0.12 * (1 - s);
  } else if (T.nose === 'airliner') {
    const k = Math.min(1, t / 0.45), s = Math.pow(Math.max(0, 1 - (1 - k) ** 2.2), 0.5);
    w = a.w * Math.max(0.12, s); h = a.h * Math.max(0.12, s); y = -a.h * 0.16 * (1 - s);
  }
  return { w, h, y };
}

// ---------- derived geometry of each part ----------
// Wing planform: four corners of the (unswept-thickness) outline in the wing's own frame
export function wingOutline(w) {
  const rLE = -w.cr / 2, rTE = w.cr / 2, tLE = -w.cr / 2 + w.sweep, tTE = tLE + w.ct;
  return { rLE, rTE, tLE, tTE };
}

// local bounding box [min, max] of every part
function boxOf(p) {
  if (p.box) return p.box;
  if (p.kind === 'fuselage' || p.kind === 'cockpit') {
    const a = SECTIONS[p.section], b = SECTIONS[p.sectionBack || p.section] || a;
    const w = Math.max(a.w, b.w) / 2, h = Math.max(a.h, b.h) / 2;
    let ymax = h;
    if (p.cockpit && p.id === 'cockpit_s') ymax = h + 0.28;
    if (p.cockpit && p.id === 'cockpit_jet') ymax = h + 0.3;
    if (p.shape === 'tail') ymax = h + 0.08;
    return [[-w, -h, -p.len / 2], [w, ymax, p.len / 2]];
  }
  if (p.kind === 'wing') {
    const w = p.wing, o = wingOutline(w);
    const zmin = Math.min(o.rLE, o.tLE), zmax = Math.max(o.rTE, o.tTE), t = w.thick / 2;
    if (p.vertical) return [[-t, 0, zmin], [t, w.span, zmax]];
    return [[0, -t, zmin], [w.span, t, zmax]];
  }
  if (p.kind === 'control') {
    const c = p.control;
    return [[-c.span / 2, -0.04, 0], [c.span / 2, 0.04, c.chord]];
  }
  if (p.kind === 'engine') {
    const e = p.engine, r = Math.max(e.dia / 2, e.prop ? e.prop / 2 : 0);
    const front = e.prop ? 0.22 : 0.02;
    return [[-r, -r, -e.len / 2 - front], [r, r, e.len / 2]];
  }
  if (p.kind === 'pod') return [[-p.pod.dia / 2, -p.pod.dia / 2, -p.pod.len / 2], [p.pod.dia / 2, p.pod.dia / 2, p.pod.len / 2]];
  if (p.kind === 'gear') {
    const g = p.gear;
    if (g.type === 'float') return [[-g.dia / 2, -g.strut - g.dia, -g.len / 2], [g.dia / 2, 0, g.len / 2]];
    if (g.type === 'skid') return [[-0.1, -g.strut - 0.08, -g.len / 2], [0.1, 0, g.len / 2]];
    const ww = g.dual ? 0.7 : 0.18 + g.r * 0.25;
    return [[-ww, -g.strut - g.r, -g.r - 0.05], [ww, 0, g.r + 0.05]];
  }
  return [[-0.2, 0, -0.2], [0.2, 0.2, 0.2]];
}

// Anchors: for a direction d (one of +x -x +y -y +z -z, the side of the part that touches the
// surface it is attached to), the point of the part that goes onto the clicked spot.
function anchorsOf(p, box) {
  const a = {};
  const [mn, mx] = box;
  const cx = (mn[0] + mx[0]) / 2, cy = (mn[1] + mx[1]) / 2, cz = (mn[2] + mx[2]) / 2;
  a['-x'] = [mn[0], cy, cz]; a['+x'] = [mx[0], cy, cz];
  a['-y'] = [cx, mn[1], cz]; a['+y'] = [cx, mx[1], cz];
  a['-z'] = [cx, cy, mn[2]]; a['+z'] = [cx, cy, mx[2]];
  if (p.kind === 'fuselage' || p.kind === 'cockpit') {
    a['-z'] = [0, 0, mn[2]]; a['+z'] = [0, 0, mx[2]];
    a['-y'] = [0, mn[1], 0]; a['+y'] = [0, (p.shape === 'tail' || p.cockpit) ? SECTIONS[p.section].h / 2 : mx[1], 0];
    if (p.shape === 'tail') a['+z'] = [0, SECTIONS[p.section].h * 0.3, mx[2]];
  }
  if (p.kind === 'wing') {
    const t = p.wing.thick / 2;
    if (p.vertical) { a['-y'] = [0, 0, 0]; a['+y'] = [0, p.wing.span, p.wing.sweep]; a['-x'] = [-t, p.wing.span * 0.3, cz]; a['+x'] = [t, p.wing.span * 0.3, cz]; }
    else { a['-x'] = [0, 0, 0]; a['-y'] = [0, -t * 0.7, 0]; a['+y'] = [0, t * 0.7, 0]; a['+x'] = [p.wing.span, 0, p.wing.sweep + (p.wing.ct - p.wing.cr) / 2]; }
  }
  if (p.kind === 'engine') { a['+z'] = [0, 0, mx[2]]; a['+y'] = [0, (p.engine.dia / 2), 0]; a['-y'] = [0, -(p.engine.dia / 2), 0]; a['-x'] = [-p.engine.dia / 2, 0, 0]; a['+x'] = [p.engine.dia / 2, 0, 0]; }
  if (p.kind === 'gear') a['+y'] = [0, 0, 0];
  if (p.kind === 'strut') { a['-y'] = [0, 0, 0]; a['+y'] = [0, 1.2, 0]; }
  if (p.kind === 'pod') { a['+y'] = [0, p.pod.dia / 2, 0]; a['-y'] = [0, -p.pod.dia / 2, 0]; }
  if (p.kind === 'seat') a['-y'] = [0, 0, 0];
  return a;
}

// what a fuselage-like part presents at its front (-z) and back (+z) face for drag shielding
function facesOf(p) {
  if (p.kind !== 'fuselage' && p.kind !== 'cockpit') return null;
  return { front: p.nose ? null : p.shape === 'nose' ? null : p.section, back: p.shape === 'tail' ? null : (p.sectionBack || p.section) };
}

// default drag of a part: CdA (m^2) for flow along local x, y, z (front), z (back)
function dragOf(p, box) {
  const [mn, mx] = box;
  const sx = mx[0] - mn[0], sy = mx[1] - mn[1], sz = mx[2] - mn[2];
  if (p.drag) return { x: p.drag[0], y: p.drag[1], zf: p.drag[2], zb: p.drag[2] * 0.6, wet: 0 };
  if (p.kind === 'fuselage' || p.kind === 'cockpit') {
    const s = SECTIONS[p.section], sb = SECTIONS[p.sectionBack || p.section] || s;
    const front = (Math.PI / 4) * s.w * s.h, back = (Math.PI / 4) * sb.w * sb.h;
    let cdf = 0.85, cdb = 0.35; // blunt faces when nothing is attached
    if (p.shape === 'nose' || p.nose === 'point') cdf = 0.035;
    else if (p.nose === 'cowl' || p.nose === 'airliner') cdf = 0.12;
    if (p.shape === 'tail') cdb = 0.025;
    if (p.shape === 'truss') return { x: 0.35 * sz * s.h, y: 0.35 * sz * s.w, zf: 0.3 * front, zb: 0.1 * front, wet: 0, truss: true };
    const wet = Math.PI * ((s.w + s.h) / 2) * p.len * (p.shape ? 0.7 : 1);
    return { x: 0.45 * sz * s.h * 0.8, y: 0.5 * sz * s.w * 0.8, zf: cdf * front, zb: cdb * back, wet };
  }
  if (p.kind === 'engine') {
    const e = p.engine, a = (Math.PI / 4) * e.dia * e.dia;
    return { x: 0.4 * e.len * e.dia, y: 0.4 * e.len * e.dia, zf: (e.type === 'jet' ? 0.08 : 0.16) * a, zb: 0.08 * a, wet: Math.PI * e.dia * e.len };
  }
  if (p.kind === 'pod') { const a = (Math.PI / 4) * p.pod.dia ** 2; return { x: 0.3 * p.pod.len * p.pod.dia, y: 0.3 * p.pod.len * p.pod.dia, zf: 0.06 * a, zb: 0.04 * a, wet: Math.PI * p.pod.dia * p.pod.len }; }
  if (p.kind === 'gear') {
    const g = p.gear;
    if (g.type === 'float') { const a = (Math.PI / 4) * g.dia * g.dia; return { x: 0.4 * g.len * g.dia + 0.1, y: 0.6 * g.len * g.dia, zf: 0.1 * a + 0.06, zb: 0.05 * a, wet: Math.PI * g.dia * g.len }; }
    if (g.type === 'skid') return { x: 0.1, y: 0.15, zf: 0.06, zb: 0.03, wet: 0 };
    // tyre (diameter x width x Cd) plus a round strut
    const a = (g.dual ? 4 : 1) * (2 * g.r) * (0.12 + g.r * 0.12) * 0.32 + g.strut * 0.05 * 0.6;
    return { x: a * 1.5, y: 0.03, zf: a, zb: a * 0.6, wet: 0 };
  }
  if (p.kind === 'wing' || p.kind === 'control') return { x: 0, y: 0, zf: 0, zb: 0, wet: 0 }; // handled by the strip model
  return { x: sy * sz * 0.4, y: sx * sz * 0.4, zf: sx * sy * 0.4, zb: sx * sy * 0.2, wet: 0 };
}

// inertia of a solid box about its centre (diagonal, local axes)
function boxInertia(m, box) {
  const [mn, mx] = box, a = mx[0] - mn[0], b = mx[1] - mn[1], c = mx[2] - mn[2];
  return [m * (b * b + c * c) / 12, m * (a * a + c * c) / 12, m * (a * a + b * b) / 12];
}

for (const p of PARTS) {
  if (!p.kind) p.kind = 'fuselage';
  p.box = boxOf(p);
  p.anchors = anchorsOf(p, p.box);
  p.faces = facesOf(p);
  p.dragData = dragOf(p, p.box);
  const [mn, mx] = p.box;
  p.center = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  // mass centre: wings at 40 % of the span, gear at the wheel, everything else the box centre
  p.com = p.center.slice();
  if (p.kind === 'wing') { if (p.vertical) p.com = [0, p.wing.span * 0.4, p.wing.sweep * 0.4]; else p.com = [p.wing.span * 0.4, 0, p.wing.sweep * 0.4]; }
  if (p.kind === 'gear' && p.gear.type === 'wheel') p.com = [0, -p.gear.strut * 0.7, 0];
  p.inertia = boxInertia(p.mass, p.box);
  p.isFuselage = p.kind === 'fuselage' || p.kind === 'cockpit';
}

// ---------- research ----------
// req: milestones that must be reached before a node can be researched
export const TECH = [
  { id: 'basis', tier: 1, name: 'Grundlagen', cost: 0, desc: 'Einfache Propellerflugzeuge, kleine Cockpits, leichte Flügel, einfaches Fahrwerk.' },
  { id: 'motoren2', tier: 2, name: 'Stärkere Kolbenmotoren', cost: 5000, req: { missions: 2 }, desc: 'Grosser Propellermotor mit 220 kW.' },
  { id: 'rumpf2', tier: 2, name: 'Grössere Rümpfe', cost: 4500, req: { missions: 2 }, desc: 'Mittlerer Querschnitt: Cockpit, Segmente, Frachtmodul, kleine Passagierkabine.' },
  { id: 'steuer2', tier: 2, name: 'Bessere Steuerflächen', cost: 3500, req: { missions: 1 }, desc: 'Landeklappen, Luftbremse, grosse Ruder und Leitwerke.' },
  { id: 'tanks2', tier: 2, name: 'Zusätzliche Treibstofftanks', cost: 2500, req: { missions: 1 }, desc: 'Mittlerer Rumpftank und Zusatztank als Aussenlast.' },
  { id: 'bordsys', tier: 2, name: 'Bordsysteme', cost: 3000, req: { missions: 2 }, desc: 'Bordkamera für Luftbilder, Sensorpaket für Messflüge, Scheinwerfer.' },
  { id: 'wasser', tier: 3, name: 'Wasserflugzeuge', cost: 9000, req: { missions: 5, techs: 2 }, desc: 'Schwimmer für Landungen auf dem Wasser und Kufen für Schnee.' },
  { id: 'transport', tier: 3, name: 'Transportflugzeuge', cost: 12000, req: { missions: 5, cargo: 800 }, desc: 'Breiter Flügel, mittlere Passagierkabine, grosse Landeklappen.' },
  { id: 'fahrwerk3', tier: 3, name: 'Verbessertes Fahrwerk', cost: 8000, req: { missions: 4 }, desc: 'Einziehbares Fahrwerk und grosse Räder für Buschpisten.' },
  { id: 'elektro', tier: 3, name: 'Elektrische Antriebe', cost: 10000, req: { missions: 5 }, desc: 'Elektromotor, Akkumodul und Akkupaket.' },
  { id: 'turboprop', tier: 3, name: 'Turboprop', cost: 16000, req: { missions: 6, techs: 3 }, desc: 'Gasturbine mit Propeller: 800 kW für schwere Lasten.' },
  { id: 'jet', tier: 4, name: 'Strahltriebwerke', cost: 32000, req: { missions: 9, speed: 75 }, desc: 'Kleines Strahltriebwerk, Pfeilflügel, Jet-Cockpit, Pendelhöhenleitwerk.' },
  { id: 'avionik', tier: 4, name: 'Erweiterte Instrumente', cost: 14000, req: { missions: 8 }, desc: 'Flugbahnanzeige, Anstellwinkel und Gleitpfad zur Zielpiste.' },
  { id: 'gross', tier: 4, name: 'Grosse Flugzeuge', cost: 45000, req: { missions: 10, cargo: 3000 }, desc: 'Grosser Querschnitt, grosser Tragflügel, schweres Fahrwerk, Mantelstromtriebwerk.' },
  { id: 'autopilot', tier: 4, name: 'Autopilot', cost: 18000, req: { missions: 8, techs: 8 }, desc: 'Hält Höhe, Kurs und Geschwindigkeit.' },
  { id: 'vtol', tier: 5, name: 'Senkrechtstarter', cost: 70000, req: { missions: 14, techs: 12 }, desc: 'Schwenktriebwerk und Steuerdüsen für Starts ohne Piste.' },
  { id: 'exo', tier: 5, name: 'Ungewöhnliche Flügel', cost: 40000, req: { missions: 12, techs: 11 }, desc: 'Deltaflügel, vorwärts gepfeilte Flügel und Entenflügel.' },
  { id: 'spezial', tier: 5, name: 'Spezialantriebe', cost: 80000, req: { missions: 14, speed: 140 }, desc: 'Nachbrenner, starker Elektromotor, grosses Akkumodul.' },
  { id: 'fbw', tier: 5, name: 'Fortgeschrittene Steuerung', cost: 50000, req: { missions: 12, techs: 12 }, desc: 'Fly-by-Wire-Rechner, der auch instabile Entwürfe fliegbar macht.' },
];
export const TECH_BY = Object.fromEntries(TECH.map((t) => [t.id, t]));
export const TIER_NAMES = ['', 'Grundlagen', 'Verbesserte Flugtechnik', 'Spezialflugzeuge', 'Moderne Flugzeuge', 'Experimentelle Konstruktionen'];

export const partsOfTech = (id) => PARTS.filter((p) => p.tech === id);

// hangar sizes that can be bought in the career
export const HANGAR_LEVELS = [
  { slots: 3, cost: 0, name: 'Kleiner Hangar' },
  { slots: 5, cost: 8000, name: 'Hangar mit Anbau' },
  { slots: 8, cost: 25000, name: 'Grosser Hangar' },
  { slots: 12, cost: 60000, name: 'Werfthalle' },
];
