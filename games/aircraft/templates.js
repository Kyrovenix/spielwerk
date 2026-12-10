// Ready-made designs that can be loaded in the hangar (they cost their parts in the career)
// and that the tests fly. Each one is built through the same placement code as the editor.
import { PART, fuselageProfile } from './parts.js';
import { buildFromSteps } from './design.js';

const prof = (type, z) => { const T = PART[type]; return fuselageProfile(T, (z + T.len / 2) / T.len); };
const back = (type) => [PART[type].anchors['+z'], [0, 0, 1]];
const front = (type) => [PART[type].anchors['-z'], [0, 0, -1]];
const side = (type, z, dy = 0) => { const p = prof(type, z); return [[p.w / 2 - 0.01, p.y + dy, z], [1, 0, 0]]; };
const top = (type, z) => { const p = prof(type, z); return [[0, p.y + p.h / 2 - 0.01, z], [0, 1, 0]]; };
const bottom = (type, z, x = 0) => { const p = prof(type, z); return [[x, p.y - p.h / 2 + 0.01, z], [0, -1, 0]]; };
const wingUnder = (type, s, z = 0) => { const W = PART[type].wing; const c = W.cr + (W.ct - W.cr) * (s / W.span); return [[s, -W.thick * (c / W.cr) * 0.35, z + W.sweep * (s / W.span)], [0, -1, 0]]; };
const wingTop = (type, s, z = 0) => { const W = PART[type].wing; const c = W.cr + (W.ct - W.cr) * (s / W.span); return [[s, W.thick * (c / W.cr) * 0.35, z + W.sweep * (s / W.span)], [0, 1, 0]]; };
const wingTE = (type, s) => { const W = PART[type].wing; const f = s / W.span; const z = -W.cr / 2 + W.sweep * f + W.cr + (W.ct - W.cr) * f; return [[s, 0.02, z - 0.05], [0, 1, 0]]; };
const finTE = (type, s) => { const W = PART[type].wing; const f = s / W.span; const z = -W.cr / 2 + W.sweep * f + W.cr + (W.ct - W.cr) * f; return [[-0.02, s, z - 0.05], [-1, 0, 0]]; };
const finTop = (type) => { const W = PART[type].wing; return [[0, W.span, W.sweep + W.ct / 2 - W.cr / 2], [0, 1, 0]]; };
const S = (type, parent, at, sym, rot, off) => [type, parent, at ? at[0] : null, at ? at[1] : null, sym, rot, off];

export const TEMPLATES = [
  {
    id: 'lerche', name: 'Lerche', tier: 1, desc: 'Zweisitziger Schulterdecker für den Einstieg: gutmütig, sparsam, startet auf kurzen Pisten.',
    steps: () => [
      S('cockpit_s', null),                                   // 0
      S('prop_klein', 0, front('cockpit_s')),                 // 1
      S('tank_s', 0, back('cockpit_s')),                      // 2
      S('rumpf_s2', 2, back('tank_s')),                       // 3
      S('heck_s', 3, back('rumpf_s2')),                       // 4
      S('fluegel_lang', 2, side('tank_s', 0.05), true),       // 5
      S('querruder', 5, wingTE('fluegel_lang', 3.6), true),   // 6
      S('hoehenleitwerk', 4, side('heck_s', 0.72), true),     // 7
      S('hoehenruder', 7, wingTE('hoehenleitwerk', 0.8), true), // 8
      S('seitenleitwerk', 4, top('heck_s', 0.55)),            // 9
      S('seitenruder', 9, finTE('seitenleitwerk', 0.65)),     // 10
      S('bugrad', 0, bottom('cockpit_s', -0.62)),             // 11
      S('hauptrad', 5, wingUnder('fluegel_lang', 1.0, 0.1), true), // 12
    ],
  },
  {
    id: 'pick', name: 'Pick', tier: 1, desc: 'Leichter Spornradflieger mit offenem Sitz und Gitterrumpf. Billig, aber mit viel Luftwiderstand.',
    steps: () => [
      S('rahmen', null),                                      // 0
      S('prop_klein', 0, front('rahmen')),                    // 1
      S('rahmen', 0, back('rahmen')),                         // 2
      S('sitz', 0, top('rahmen', 0.45)),                      // 3
      S('fluegel_lang', 2, side('rahmen', 0.2), true),        // 4
      S('querruder', 4, wingTE('fluegel_lang', 3.6), true),   // 5
      S('tank_s', 2, back('rahmen')),                         // 6
      S('hoehenleitwerk', 6, side('tank_s', 0.1), true),      // 7
      S('hoehenruder', 7, wingTE('hoehenleitwerk', 0.8), true),
      S('seitenleitwerk', 6, top('tank_s', 0.0)),             // 9
      S('seitenruder', 9, finTE('seitenleitwerk', 0.65)),
      S('hauptrad', 4, wingUnder('fluegel_lang', 0.7, -0.72), true),
      S('spornrad', 6, bottom('tank_s', 0.4)),
    ],
  },
  {
    id: 'moewe', name: 'Möwe', tier: 2, desc: 'Kleiner Transporter mit mittlerem Rumpf, 900 kg Frachtraum, Landeklappen und grossem Motor.',
    steps: () => [
      S('cockpit_m', null),                                   // 0
      S('prop_gross', 0, front('cockpit_m')),                 // 1
      S('fracht_m', 0, back('cockpit_m')),                    // 2
      S('tank_m', 2, back('fracht_m')),                       // 3
      S('heck_m', 3, back('tank_m')),                         // 4
      S('fluegel_lang', 2, side('fracht_m', -0.35, 0.55), true), // 5
      S('fluegel_lang', 5, [[4.6, 0, -0.8 + 0.15 + 0.5], [1, 0, 0]], true), // 6 outer wing
      S('querruder_gross', 6, wingTE('fluegel_lang', 3.0), true),
      S('landeklappe', 5, wingTE('fluegel_lang', 1.4), true),
      S('landeklappe', 5, wingTE('fluegel_lang', 3.3), true),
      S('hoehenleitwerk_gross', 4, side('heck_m', 1.25), true), // 10
      S('hoehenruder_gross', 10, wingTE('hoehenleitwerk_gross', 1.5), true),
      S('seitenleitwerk_gross', 4, top('heck_m', 0.9)),       // 12
      S('seitenruder_gross', 12, finTE('seitenleitwerk_gross', 1.3)),
      S('bugrad', 0, bottom('cockpit_m', -0.75)),
      S('hauptrad', 2, bottom('fracht_m', 0.75, 0.62), true, null, [0, 0.5, 0]),
    ],
  },
  {
    id: 'seeschwalbe', name: 'Seeschwalbe', tier: 3, desc: 'Wasserflugzeug auf zwei Schwimmern für die Lagune und die Inseln.',
    steps: () => [
      S('cockpit_s', null),
      S('prop_gross', 0, front('cockpit_s')),
      S('tank_s', 0, back('cockpit_s')),
      S('rumpf_s2', 2, back('tank_s')),
      S('heck_s', 3, back('rumpf_s2')),                       // 4
      S('fluegel_lang', 2, side('tank_s', -0.55, -0.3), true),  // 5 low wing
      S('querruder', 5, wingTE('fluegel_lang', 3.6), true),
      S('hoehenleitwerk', 4, side('heck_s', 0.72), true),     // 7
      S('hoehenruder', 7, wingTE('hoehenleitwerk', 0.8), true),
      S('seitenleitwerk', 4, top('heck_s', 0.55)),            // 9
      S('seitenruder', 9, finTE('seitenleitwerk', 0.65)),
      S('schwimmer', 5, wingUnder('fluegel_lang', 1.3, 0.0), true),
    ],
  },
  {
    id: 'falke', name: 'Falke', tier: 4, desc: 'Schneller Jet mit Pfeilflügeln, Pendelhöhenleitwerk und einziehbarem Fahrwerk.',
    steps: () => [
      S('cockpit_jet', null),                                 // 0
      S('tank_s', 0, back('cockpit_jet')),                    // 1
      S('rumpf_s2', 1, back('tank_s')),                       // 2
      S('heck_s', 2, back('rumpf_s2')),                       // 3
      S('jet_klein', 2, top('rumpf_s2', -0.3)),               // 4 engine on the back
      S('pfeilfluegel', 2, side('rumpf_s2', -0.2), true),     // 5
      S('querruder', 5, wingTE('pfeilfluegel', 3.0), true),
      S('pendelruder', 3, side('heck_s', 0.55, 0.0), true),
      S('seitenleitwerk_gross', 3, top('heck_s', 0.55)),      // 8
      S('seitenruder', 8, finTE('seitenleitwerk_gross', 1.0)),
      S('einziehbar_bug', 0, bottom('cockpit_jet', 0.3), false, null, [0, 0.35, 0]),
      S('einziehbar_haupt', 5, wingUnder('pfeilfluegel', 1.0, 0.4), true),
      S('zusatztank', 5, wingUnder('pfeilfluegel', 2.4, 0.2), true),
    ],
  },
];

export function buildTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) return null;
  const d = buildFromSteps(t.name, t.steps());
  return d;
}
