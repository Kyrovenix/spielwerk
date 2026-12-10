// Factory Tycoon: everything the game knows about items, recipes, buildings, research and
// goals. Plain data without three.js, so the simulation can also run in tests.

export const MAP = 128;          // tiles per side
export const PLOT = 16;          // tiles per plot side
export const PLOTS = MAP / PLOT; // plots per side
export const TICK = 1 / 20;      // simulation step in seconds
export const DAY_LEN = 600;      // seconds of game time for one day (7 min day, 3 min night)

// directions: 0 north (-z), 1 east (+x), 2 south (+z), 3 west (-x)
export const DX = [0, 1, 0, -1];
export const DZ = [-1, 0, 1, 0];
export const DIR_NAMES = ['Norden', 'Osten', 'Süden', 'Westen'];

// ---------- items ----------
// v: base value in credits (raw goods only, the rest is derived from the recipes below)
// demand: units per minute the market takes at full price
export const ITEMS = [
  { id: 'holz', name: 'Holz', shape: 'log', color: '#8a5a33', v: 1.5, raw: true, fuel: 1600, demand: 160 },
  { id: 'stein', name: 'Stein', shape: 'chunk', color: '#9b9a94', v: 1.5, raw: true, demand: 160 },
  { id: 'eisenerz', name: 'Eisenerz', shape: 'chunk', color: '#a65a3c', v: 2, raw: true, demand: 160 },
  { id: 'kupfererz', name: 'Kupfererz', shape: 'chunk', color: '#3f9d8c', v: 2, raw: true, demand: 160 },
  { id: 'kohle', name: 'Kohle', shape: 'chunk', color: '#27272c', v: 3, raw: true, fuel: 6000, demand: 140 },
  { id: 'sand', name: 'Sand', shape: 'pile', color: '#e2c98a', v: 1, raw: true, demand: 160 },
  { id: 'oel', name: 'Rohöl', shape: 'barrel', color: '#3a3f48', v: 5, raw: true, fuel: 9000, demand: 120 },

  { id: 'eisenbarren', name: 'Eisenbarren', shape: 'ingot', color: '#b9c1c9', demand: 140 },
  { id: 'kupferbarren', name: 'Kupferbarren', shape: 'ingot', color: '#dc8450', demand: 140 },
  { id: 'bretter', name: 'Bretter', shape: 'plank', color: '#cf9f60', fuel: 700, demand: 140 },
  { id: 'steinblock', name: 'Steinblock', shape: 'block', color: '#bdb8ac', demand: 120 },
  { id: 'eisenplatte', name: 'Eisenplatte', shape: 'plate', color: '#8e9aa7', demand: 120 },
  { id: 'zahnrad', name: 'Zahnrad', shape: 'gear', color: '#a9b2bc', demand: 90 },
  { id: 'glas', name: 'Glas', shape: 'sheet', color: '#9fe3ff', demand: 90 },
  { id: 'kupferdraht', name: 'Kupferdraht', shape: 'coil', color: '#e8955a', demand: 110 },
  { id: 'eisenrahmen', name: 'Eisenrahmen', shape: 'frame', color: '#6f7d8b', demand: 60 },
  { id: 'elektromotor', name: 'Elektromotor', shape: 'motor', color: '#3a6fd6', demand: 40 },
  { id: 'stahl', name: 'Stahl', shape: 'ingot', color: '#58697c', demand: 80 },
  { id: 'stahltraeger', name: 'Stahlträger', shape: 'beam', color: '#4a5a6c', demand: 50 },
  { id: 'harz', name: 'Polymerharz', shape: 'drop', color: '#e8b23a', demand: 70 },
  { id: 'saeure', name: 'Schwefelsäure', shape: 'flask', color: '#c4e64a', demand: 60 },
  { id: 'kunststoff', name: 'Kunststoff', shape: 'sheet', color: '#eef2f6', demand: 80 },
  { id: 'gehaeuse', name: 'Gehäuse', shape: 'box', color: '#d7dee6', demand: 40 },
  { id: 'kabel', name: 'Kabel', shape: 'coil', color: '#30333a', demand: 60 },
  { id: 'leiterplatte', name: 'Leiterplatte', shape: 'board', color: '#2f9e57', demand: 40 },
  { id: 'akku', name: 'Akku', shape: 'battery', color: '#f2c318', demand: 30 },
  { id: 'computer', name: 'Computer', shape: 'computer', color: '#394452', demand: 16 },
  { id: 'drohne', name: 'Drohne', shape: 'drone', color: '#ff6b2c', demand: 8 },
  { id: 'karton', name: 'Karton', shape: 'sheet', color: '#b98a55', demand: 80 },
  { id: 'paket_motor', name: 'Motorenpaket', shape: 'box', color: '#c49a63', label: '#3a6fd6', demand: 14 },
  { id: 'paket_akku', name: 'Akkupaket', shape: 'box', color: '#c49a63', label: '#f2c318', demand: 10 },
  { id: 'paket_computer', name: 'Computerpaket', shape: 'box', color: '#c49a63', label: '#2f9e57', demand: 6 },
  { id: 'paket_drohne', name: 'Drohnenpaket', shape: 'box', color: '#c49a63', label: '#ff6b2c', demand: 4 },
];
export const ITEM = Object.fromEntries(ITEMS.map((it, i) => [it.id, Object.assign(it, { idx: i })]));
export const itemIdx = (id) => ITEM[id].idx;

// ---------- recipes ----------
// m: machine, t: seconds per cycle, in/out: amounts. Extractor recipes have no inputs.
export const RECIPES = [
  // extraction (rate depends on how much of the deposit the machine covers)
  { id: 'r_holz', m: 'holzfaeller', t: 3, in: {}, out: { holz: 1 }, deposit: 'wald' },
  { id: 'r_stein', m: 'steinbruch', t: 2.5, in: {}, out: { stein: 1 }, deposit: 'stein' },
  { id: 'r_sand', m: 'steinbruch', t: 2, in: {}, out: { sand: 1 }, deposit: 'sand' },
  { id: 'r_eisenerz', m: 'erzbohrer', t: 2, in: {}, out: { eisenerz: 1 }, deposit: 'eisen' },
  { id: 'r_kupfererz', m: 'erzbohrer', t: 2, in: {}, out: { kupfererz: 1 }, deposit: 'kupfer' },
  { id: 'r_kohle', m: 'erzbohrer', t: 2.5, in: {}, out: { kohle: 1 }, deposit: 'kohle' },
  { id: 'r_oel', m: 'oelpumpe', t: 3, in: {}, out: { oel: 1 }, deposit: 'oel' },
  // processing
  { id: 'r_eisenbarren', m: 'schmelzofen', t: 2.2, in: { eisenerz: 1 }, out: { eisenbarren: 1 } },
  { id: 'r_kupferbarren', m: 'schmelzofen', t: 2.2, in: { kupfererz: 1 }, out: { kupferbarren: 1 } },
  { id: 'r_glas', m: 'schmelzofen', t: 3, in: { sand: 2 }, out: { glas: 1 } },
  { id: 'r_bretter', m: 'schneidemaschine', t: 2, in: { holz: 1 }, out: { bretter: 2 } },
  { id: 'r_steinblock', m: 'schneidemaschine', t: 3, in: { stein: 2 }, out: { steinblock: 1 } },
  { id: 'r_karton', m: 'schneidemaschine', t: 2, in: { bretter: 1 }, out: { karton: 2 } },
  { id: 'r_eisenplatte', m: 'metallpresse', t: 2, in: { eisenbarren: 1 }, out: { eisenplatte: 1 } },
  { id: 'r_zahnrad', m: 'metallpresse', t: 3, in: { eisenbarren: 2 }, out: { zahnrad: 1 } },
  { id: 'r_stahltraeger', m: 'metallpresse', t: 5, in: { stahl: 2 }, out: { stahltraeger: 1 } },
  { id: 'r_kupferdraht', m: 'drahtzieher', t: 1.5, in: { kupferbarren: 1 }, out: { kupferdraht: 2 } },
  { id: 'r_kabel', m: 'drahtzieher', t: 4, in: { kupferdraht: 3, kunststoff: 1 }, out: { kabel: 2 } },
  { id: 'r_eisenrahmen', m: 'montageanlage', t: 6, in: { eisenplatte: 3, bretter: 2 }, out: { eisenrahmen: 1 } },
  { id: 'r_elektromotor', m: 'montageanlage', t: 10, in: { zahnrad: 2, kupferdraht: 3, eisenplatte: 1 }, out: { elektromotor: 1 } },
  { id: 'r_computer', m: 'montageanlage', t: 16, in: { leiterplatte: 2, gehaeuse: 1, kabel: 2 }, out: { computer: 1 } },
  { id: 'r_drohne', m: 'montageanlage', t: 24, in: { elektromotor: 4, leiterplatte: 1, akku: 1 }, out: { drohne: 1 } },
  { id: 'r_stahl', m: 'stahlwerk', t: 6, in: { eisenbarren: 2, kohle: 1 }, out: { stahl: 1 } },
  { id: 'r_harz', m: 'chemieanlage', t: 5, in: { oel: 2 }, out: { harz: 1 } },
  { id: 'r_saeure', m: 'chemieanlage', t: 6, in: { oel: 1, kohle: 1 }, out: { saeure: 1 } },
  { id: 'r_kunststoff', m: 'kunststoffwerk', t: 4, in: { harz: 1 }, out: { kunststoff: 2 } },
  { id: 'r_gehaeuse', m: 'kunststoffwerk', t: 8, in: { kunststoff: 3, eisenplatte: 1 }, out: { gehaeuse: 1 } },
  { id: 'r_leiterplatte', m: 'elektronik', t: 8, in: { kunststoff: 1, kupferdraht: 3, glas: 1 }, out: { leiterplatte: 1 } },
  { id: 'r_akku', m: 'elektronik', t: 10, in: { saeure: 1, kupferbarren: 2, kunststoff: 1 }, out: { akku: 1 } },
  { id: 'r_paket_motor', m: 'verpackung', t: 6, in: { elektromotor: 4, karton: 1 }, out: { paket_motor: 1 } },
  { id: 'r_paket_akku', m: 'verpackung', t: 6, in: { akku: 4, karton: 1 }, out: { paket_akku: 1 } },
  { id: 'r_paket_computer', m: 'verpackung', t: 8, in: { computer: 2, karton: 1 }, out: { paket_computer: 1 } },
  { id: 'r_paket_drohne', m: 'verpackung', t: 8, in: { drohne: 1, karton: 2 }, out: { paket_drohne: 1 } },
];
export const RECIPE = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
export const recipesFor = (m) => RECIPES.filter((r) => r.m === m);
export const recipeOf = (itemId) => RECIPES.find((r) => r.out[itemId]);

// Values follow from the chains: inputs plus a margin for machine time, so every step pays.
(function deriveValues() {
  const val = (id, depth = 0) => {
    const it = ITEM[id];
    if (it.v != null) return it.v;
    if (depth > 20) return 1;
    const r = recipeOf(id);
    let sum = 0;
    for (const [k, n] of Object.entries(r.in)) sum += val(k, depth + 1) * n;
    const outN = r.out[id];
    const steps = Object.keys(r.in).length;
    it.v = Math.round(((sum * (1.32 + 0.06 * steps) + r.t * 0.8) / outN) * 10) / 10;
    return it.v;
  };
  for (const it of ITEMS) val(it.id);
  // packaged goods: the box adds a premium on top
  for (const it of ITEMS) if (it.id.startsWith('paket_')) it.v = Math.round(it.v * 1.12);
})();

// ---------- deposits ----------
export const DEPOSITS = {
  wald: { name: 'Wald', color: '#2f6b35', item: 'holz' },
  stein: { name: 'Steinvorkommen', color: '#8d8b84', item: 'stein' },
  eisen: { name: 'Eisenerz-Vorkommen', color: '#9c4f33', item: 'eisenerz' },
  kupfer: { name: 'Kupfererz-Vorkommen', color: '#2f8c7a', item: 'kupfererz' },
  kohle: { name: 'Kohleflöz', color: '#26262b', item: 'kohle' },
  sand: { name: 'Sandgrube', color: '#d9bf7f', item: 'sand' },
  oel: { name: 'Ölquelle', color: '#1b1d22', item: 'oel' },
};
export const DEPOSIT_KEYS = Object.keys(DEPOSITS);
export const depIdx = (k) => DEPOSIT_KEYS.indexOf(k) + 1; // 0 = none

// ---------- buildings ----------
// s: footprint (square), cost: credits, kw: power use while working (negative: produces),
// cat: build menu category. Ports: one output at the front (south at rotation 0), inputs on
// any other edge where a belt points in.
export const CATS = [
  { id: 'gewinnung', name: 'Rohstoffe', key: '1' },
  { id: 'produktion', name: 'Produktion', key: '2' },
  { id: 'logistik', name: 'Logistik', key: '3' },
  { id: 'strom', name: 'Strom', key: '4' },
  { id: 'handel', name: 'Lager & Handel', key: '5' },
];

export const BUILDINGS = [
  // extraction
  { id: 'holzfaeller', name: 'Holzfäller', cat: 'gewinnung', s: 2, cost: 250, kw: 25, kind: 'extract', deposit: ['wald'], desc: 'Fällt Bäume in der Umgebung. Je mehr Wald rund um die Hütte steht, desto mehr Holz.' },
  { id: 'steinbruch', name: 'Steinbruch', cat: 'gewinnung', s: 2, cost: 300, kw: 35, kind: 'extract', deposit: ['stein', 'sand'], desc: 'Bricht Stein oder baggert Sand ab. Muss auf einem Stein- oder Sandvorkommen stehen.' },
  { id: 'erzbohrer', name: 'Erzbohrer', cat: 'gewinnung', s: 2, cost: 450, kw: 50, kind: 'extract', deposit: ['eisen', 'kupfer', 'kohle'], desc: 'Bohrt Eisenerz, Kupfererz oder Kohle. Je mehr Felder des Vorkommens er abdeckt, desto schneller.' },
  { id: 'oelpumpe', name: 'Ölpumpe', cat: 'gewinnung', s: 2, cost: 4500, kw: 90, kind: 'extract', deposit: ['oel'], desc: 'Fördert Rohöl aus einer Ölquelle und füllt es in Fässer.' },
  // processing
  { id: 'schmelzofen', name: 'Schmelzofen', cat: 'produktion', s: 3, cost: 550, kw: 60, kind: 'craft', desc: 'Schmilzt Erz zu Barren und Sand zu Glas.' },
  { id: 'schneidemaschine', name: 'Schneidemaschine', cat: 'produktion', s: 2, cost: 400, kw: 35, kind: 'craft', desc: 'Sägt Holz zu Brettern, Stein zu Blöcken und Bretter zu Karton.' },
  { id: 'metallpresse', name: 'Metallpresse', cat: 'produktion', s: 2, cost: 650, kw: 50, kind: 'craft', desc: 'Presst Barren zu Platten, Zahnrädern und Stahlträgern.' },
  { id: 'drahtzieher', name: 'Drahtzieher', cat: 'produktion', s: 2, cost: 1800, kw: 55, kind: 'craft', desc: 'Zieht Kupferbarren zu Draht und ummantelt Draht mit Kunststoff zu Kabel.' },
  { id: 'montageanlage', name: 'Montageanlage', cat: 'produktion', s: 3, cost: 2400, kw: 90, kind: 'craft', desc: 'Baut aus bis zu drei Teilen ein neues Produkt zusammen.' },
  { id: 'stahlwerk', name: 'Stahlwerk', cat: 'produktion', s: 3, cost: 9000, kw: 180, kind: 'craft', desc: 'Veredelt Eisenbarren mit Kohle zu Stahl.' },
  { id: 'chemieanlage', name: 'Chemieanlage', cat: 'produktion', s: 3, cost: 11000, kw: 140, kind: 'craft', desc: 'Verarbeitet Rohöl zu Polymerharz und mit Kohle zu Schwefelsäure.' },
  { id: 'kunststoffwerk', name: 'Kunststoffproduktion', cat: 'produktion', s: 3, cost: 12000, kw: 110, kind: 'craft', desc: 'Macht aus Harz Kunststoff und spritzt Gehäuse.' },
  { id: 'elektronik', name: 'Elektronikfertigung', cat: 'produktion', s: 3, cost: 40000, kw: 200, kind: 'craft', desc: 'Bestückt Leiterplatten und fertigt Akkus im Reinraum.' },
  { id: 'verpackung', name: 'Verpackungsmaschine', cat: 'produktion', s: 3, cost: 22000, kw: 60, kind: 'craft', desc: 'Verpackt fertige Produkte in Kartons. Pakete bringen beim Verkauf mehr.' },
  { id: 'recycling', name: 'Recyclinganlage', cat: 'produktion', s: 3, cost: 16000, kw: 90, kind: 'recycle', desc: 'Zerlegt jedes hergestellte Produkt wieder in seine Bestandteile. Etwa 60 % kommen zurück.' },
  // logistics
  { id: 'band1', name: 'Förderband', cat: 'logistik', s: 1, cost: 4, kw: 0, kind: 'belt', tier: 1, speed: 1.25, desc: 'Transportiert Gegenstände. Ziehen mit gedrückter Maustaste legt eine ganze Strecke.' },
  { id: 'band2', name: 'Schnellband', cat: 'logistik', s: 1, cost: 12, kw: 0, kind: 'belt', tier: 2, speed: 2.5, desc: 'Doppelt so schnell wie das Förderband.' },
  { id: 'band3', name: 'Expressband', cat: 'logistik', s: 1, cost: 40, kw: 0, kind: 'belt', tier: 3, speed: 4, desc: 'Das schnellste Band, für grosse Produktionslinien.' },
  { id: 'splitter', name: 'Band-Splitter', cat: 'logistik', s: 1, cost: 60, kw: 0, kind: 'splitter', desc: 'Verteilt ankommende Gegenstände abwechselnd nach links, geradeaus und rechts.' },
  { id: 'merger', name: 'Band-Merger', cat: 'logistik', s: 1, cost: 60, kw: 0, kind: 'merger', desc: 'Führt Bänder von links, hinten und rechts auf ein Band zusammen.' },
  { id: 'sortierer', name: 'Sortieranlage', cat: 'logistik', s: 1, cost: 250, kw: 5, kind: 'sorter', desc: 'Lässt die gewählte Ware geradeaus durch und schickt alles andere zur Seite.' },
  { id: 'roboterarm', name: 'Roboterarm', cat: 'logistik', s: 1, cost: 600, kw: 15, kind: 'arm', desc: 'Nimmt Gegenstände von hinten (Band, Maschine, Lager) und legt sie vorne ab. Mit Filter.' },
  // power
  { id: 'strommast', name: 'Strommast', cat: 'strom', s: 1, cost: 25, kw: 0, kind: 'pole', area: 3, reach: 10, desc: 'Versorgt alle Gebäude im markierten Bereich und verbindet sich mit Masten in der Nähe.' },
  { id: 'windrad', name: 'Windrad', cat: 'strom', s: 2, cost: 380, kw: -60, kind: 'wind', area: 2, reach: 10, desc: 'Erzeugt je nach Wind 30 bis 80 kW. Versorgt die nahe Umgebung direkt.' },
  { id: 'generator', name: 'Generator', cat: 'strom', s: 2, cost: 900, kw: -200, kind: 'burner', area: 2, reach: 10, desc: 'Verbrennt Holz, Bretter, Kohle oder Rohöl und liefert 200 kW. Brennstoff per Band.' },
  { id: 'solar', name: 'Solarpanel', cat: 'strom', s: 2, cost: 2200, kw: -90, kind: 'solar', area: 2, reach: 10, desc: 'Liefert tagsüber bis 90 kW, nachts nichts. Mit einem Akkuspeicher durch die Nacht.' },
  { id: 'kraftwerk', name: 'Dampfkraftwerk', cat: 'strom', s: 3, cost: 9000, kw: -900, kind: 'burner', area: 3, reach: 12, desc: 'Grosses Kraftwerk für 900 kW. Verbrennt Kohle oder Rohöl.' },
  { id: 'akkuspeicher', name: 'Akkuspeicher', cat: 'strom', s: 2, cost: 5000, kw: 0, kind: 'battery', area: 2, reach: 10, cap: 30000, rate: 300, desc: 'Speichert überschüssigen Strom (30 MJ) und gibt ihn bei Bedarf mit bis zu 300 kW ab.' },
  // storage and trade
  { id: 'lagerhaus', name: 'Lagerhaus', cat: 'handel', s: 2, cost: 350, kw: 0, kind: 'storage', cap: 400, desc: 'Puffert bis zu 400 Gegenstände und gibt sie vorne wieder aufs Band.' },
  { id: 'verkauf', name: 'Verkaufsstation', cat: 'handel', s: 2, cost: 300, kw: 0, kind: 'sell', desc: 'Verkauft alles, was per Band ankommt, sofort zum aktuellen Marktpreis.' },
  { id: 'zentrale', name: 'Zentrale', cat: null, s: 4, cost: 0, kw: 0, kind: 'hq', desc: 'Dein Hauptsitz. Nimmt Waren von allen Seiten an. Forschung und Kundenaufträge bedienen sich hier.' },
];
export const BUILDING = Object.fromEntries(BUILDINGS.map((b, i) => [b.id, Object.assign(b, { idx: i })]));
export const isBelt = (id) => BUILDING[id]?.kind === 'belt';

// fuel energy per item in kJ
export const FUEL = Object.fromEntries(ITEMS.filter((i) => i.fuel).map((i) => [i.id, i.fuel]));

// ---------- research ----------
// tier 1..6, cost: credits, items: taken from the stock in the Zentrale, t: seconds
export const TIERS = [
  { n: 1, name: 'Grundproduktion', desc: 'Rohstoffe fördern, schmelzen, verarbeiten und verkaufen.' },
  { n: 2, name: 'Automatisierung', desc: 'Schnellere Bänder, Verteiler, Sortierung und Montage.' },
  { n: 3, name: 'Elektrizität', desc: 'Solar, Kraftwerke, Speicher und Elektromotoren.' },
  { n: 4, name: 'Industrie', desc: 'Stahl, Öl, Chemie und Kunststoff.' },
  { n: 5, name: 'Robotik', desc: 'Roboterarme, Recycling, Verpackung und intelligente Steuerung.' },
  { n: 6, name: 'Hightech', desc: 'Elektronik, Akkus, Computer und Drohnen.' },
];

export const RESEARCH = [
  { id: 'basis', tier: 1, name: 'Grundausstattung', cost: 0, items: {}, t: 0, req: [], unlock: { b: ['holzfaeller', 'steinbruch', 'erzbohrer', 'schmelzofen', 'band1', 'strommast', 'windrad', 'verkauf', 'lagerhaus'], r: ['r_holz', 'r_stein', 'r_eisenerz', 'r_kupfererz', 'r_eisenbarren', 'r_kupferbarren'] }, desc: 'Erzbohrer, Steinbruch, Holzfäller, Schmelzofen, Förderband, Windrad, Lager und Verkauf.' },
  { id: 'presse', tier: 1, name: 'Metallverarbeitung', cost: 600, items: {}, t: 15, req: ['basis'], unlock: { b: ['metallpresse'], r: ['r_eisenplatte'] }, desc: 'Die Metallpresse macht aus Eisenbarren Eisenplatten.' },
  { id: 'saege', tier: 1, name: 'Holzverarbeitung', cost: 500, items: {}, t: 15, req: ['basis'], unlock: { b: ['schneidemaschine'], r: ['r_bretter', 'r_steinblock'] }, desc: 'Die Schneidemaschine sägt Bretter und Steinblöcke.' },
  { id: 'generator', tier: 1, name: 'Verbrennungsgenerator', cost: 900, items: { eisenbarren: 20 }, t: 20, req: ['basis'], unlock: { b: ['generator'] }, desc: 'Ein Generator für 200 kW, der Holz, Bretter oder Kohle verbrennt.' },

  { id: 'logistik', tier: 2, name: 'Bandlogistik', cost: 2000, items: { eisenplatte: 30 }, t: 25, req: ['presse'], unlock: { b: ['splitter', 'merger'] }, desc: 'Splitter und Merger zum Aufteilen und Zusammenführen von Bändern.' },
  { id: 'kohle', tier: 2, name: 'Kohleabbau', cost: 2500, items: { eisenbarren: 40 }, t: 25, req: ['generator'], unlock: { r: ['r_kohle'] }, desc: 'Der Erzbohrer kann Kohle fördern: guter Brennstoff und wichtig für Stahl.' },
  { id: 'sand', tier: 2, name: 'Sand und Glas', cost: 2500, items: { steinblock: 30 }, t: 25, req: ['saege'], unlock: { r: ['r_sand', 'r_glas'] }, desc: 'Der Steinbruch baggert Sand, der Schmelzofen macht Glas daraus.' },
  { id: 'band2', tier: 2, name: 'Schnellband', cost: 4000, items: { eisenplatte: 60, bretter: 40 }, t: 30, req: ['logistik'], unlock: { b: ['band2'] }, desc: 'Ein doppelt so schnelles Förderband.' },
  { id: 'sortierung', tier: 2, name: 'Sortierung', cost: 3500, items: { eisenplatte: 50 }, t: 30, req: ['logistik'], unlock: { b: ['sortierer'] }, desc: 'Die Sortieranlage trennt Waren nach Art.' },
  { id: 'montage', tier: 2, name: 'Montage', cost: 5000, items: { eisenplatte: 80, bretter: 50 }, t: 35, req: ['presse', 'saege'], unlock: { b: ['montageanlage'], r: ['r_eisenrahmen', 'r_zahnrad'] }, desc: 'Montageanlage für Eisenrahmen, die Presse lernt Zahnräder.' },
  { id: 'effizienz1', tier: 2, name: 'Verbesserte Maschinen', cost: 6000, items: { eisenplatte: 100 }, t: 40, req: ['montage'], unlock: { speed: 0.2 }, desc: 'Alle Produktionsmaschinen und Förderanlagen arbeiten 20 % schneller.' },

  { id: 'draht', tier: 3, name: 'Drahtzieherei', cost: 9000, items: { kupferbarren: 80, zahnrad: 30 }, t: 40, req: ['montage'], unlock: { b: ['drahtzieher'], r: ['r_kupferdraht'] }, desc: 'Der Drahtzieher zieht Kupferbarren zu Draht.' },
  { id: 'solar', tier: 3, name: 'Solarenergie', cost: 12000, items: { glas: 40, kupferdraht: 40 }, t: 45, req: ['draht', 'sand'], unlock: { b: ['solar'] }, desc: 'Solarpanels liefern tagsüber kostenlosen Strom.' },
  { id: 'kraftwerk', tier: 3, name: 'Dampfkraftwerk', cost: 14000, items: { eisenrahmen: 40, steinblock: 60 }, t: 45, req: ['montage', 'kohle'], unlock: { b: ['kraftwerk'] }, desc: 'Ein Kraftwerk für 900 kW, betrieben mit Kohle oder Rohöl.' },
  { id: 'speicher', tier: 3, name: 'Energiespeicher', cost: 15000, items: { kupferdraht: 60, eisenrahmen: 30 }, t: 45, req: ['draht'], unlock: { b: ['akkuspeicher'] }, desc: 'Akkuspeicher fangen Überschuss auf und überbrücken die Nacht.' },
  { id: 'motor', tier: 3, name: 'Elektromotoren', cost: 18000, items: { kupferdraht: 80, zahnrad: 60 }, t: 50, req: ['draht'], unlock: { r: ['r_elektromotor'] }, desc: 'Die Montageanlage baut Elektromotoren.' },

  { id: 'stahl', tier: 4, name: 'Stahlwerk', cost: 35000, items: { elektromotor: 30, kohle: 100 }, t: 60, req: ['motor', 'kraftwerk'], unlock: { b: ['stahlwerk'], r: ['r_stahl', 'r_stahltraeger'] }, desc: 'Stahl aus Eisen und Kohle, die Presse formt Stahlträger.' },
  { id: 'oel', tier: 4, name: 'Ölförderung', cost: 30000, items: { elektromotor: 25, eisenrahmen: 50 }, t: 60, req: ['motor'], unlock: { b: ['oelpumpe'], r: ['r_oel'] }, desc: 'Ölpumpen fördern Rohöl aus Ölquellen.' },
  { id: 'chemie', tier: 4, name: 'Chemie', cost: 45000, items: { oel: 80, glas: 60 }, t: 70, req: ['oel'], unlock: { b: ['chemieanlage'], r: ['r_harz', 'r_saeure'] }, desc: 'Die Chemieanlage macht Polymerharz und Schwefelsäure.' },
  { id: 'kunststoff', tier: 4, name: 'Kunststoff', cost: 50000, items: { harz: 60, stahl: 40 }, t: 70, req: ['chemie', 'stahl'], unlock: { b: ['kunststoffwerk'], r: ['r_kunststoff', 'r_gehaeuse'] }, desc: 'Kunststoff und Gehäuse aus Polymerharz.' },
  { id: 'kabel', tier: 4, name: 'Kabel', cost: 40000, items: { kunststoff: 60, kupferdraht: 120 }, t: 60, req: ['kunststoff'], unlock: { r: ['r_kabel'] }, desc: 'Der Drahtzieher ummantelt Draht mit Kunststoff.' },
  { id: 'band3', tier: 4, name: 'Expressband', cost: 55000, items: { stahl: 60, elektromotor: 40 }, t: 70, req: ['stahl', 'band2'], unlock: { b: ['band3'] }, desc: 'Das schnellste Förderband.' },

  { id: 'robotik', tier: 5, name: 'Robotik', cost: 110000, items: { elektromotor: 80, kabel: 60, stahltraeger: 40 }, t: 90, req: ['kabel', 'stahl'], unlock: { b: ['roboterarm'] }, desc: 'Roboterarme greifen aus Maschinen, Lagern und Bändern.' },
  { id: 'recycling', tier: 5, name: 'Recycling', cost: 80000, items: { stahl: 80, elektromotor: 30 }, t: 80, req: ['robotik'], unlock: { b: ['recycling'] }, desc: 'Die Recyclinganlage zerlegt Produkte in ihre Teile.' },
  { id: 'verpackung', tier: 5, name: 'Verpackung', cost: 95000, items: { kunststoff: 100, eisenrahmen: 60 }, t: 80, req: ['robotik'], unlock: { b: ['verpackung'], r: ['r_karton', 'r_paket_motor'] }, desc: 'Karton und Motorenpakete, die beim Verkauf mehr bringen.' },
  { id: 'effizienz2', tier: 5, name: 'Intelligente Steuerung', cost: 150000, items: { kabel: 120, elektromotor: 100 }, t: 100, req: ['robotik'], unlock: { speed: 0.25 }, desc: 'Vernetzte Steuerung: Alle Maschinen arbeiten nochmals 25 % schneller.' },
  { id: 'lager2', tier: 5, name: 'Automatisierte Logistik', cost: 90000, items: { stahltraeger: 60, kabel: 40 }, t: 80, req: ['robotik'], unlock: { storage: 2, arm: 1.6 }, desc: 'Lagerhäuser fassen doppelt so viel, Roboterarme greifen 60 % schneller.' },

  { id: 'elektronik', tier: 6, name: 'Elektronikfertigung', cost: 240000, items: { kabel: 120, kunststoff: 150, glas: 80 }, t: 120, req: ['robotik', 'kabel'], unlock: { b: ['elektronik'], r: ['r_leiterplatte'] }, desc: 'Leiterplatten aus Kunststoff, Kupferdraht und Glas.' },
  { id: 'akku', tier: 6, name: 'Akkutechnik', cost: 280000, items: { leiterplatte: 60, saeure: 80 }, t: 120, req: ['elektronik'], unlock: { r: ['r_akku', 'r_paket_akku'] }, desc: 'Akkus aus Säure, Kupfer und Kunststoff.' },
  { id: 'computer', tier: 6, name: 'Computer', cost: 380000, items: { leiterplatte: 100, gehaeuse: 60 }, t: 140, req: ['elektronik'], unlock: { r: ['r_computer', 'r_paket_computer'] }, desc: 'Die Montageanlage baut ganze Computer.' },
  { id: 'drohne', tier: 6, name: 'Drohnenbau', cost: 600000, items: { computer: 40, akku: 80, elektromotor: 120 }, t: 180, req: ['akku', 'computer'], unlock: { r: ['r_drohne', 'r_paket_drohne'] }, desc: 'Das Meisterstück: FPV-Drohnen mit vier Motoren, Flugsteuerung und Akku.' },
];
export const RES = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

// ---------- goals (always visible, rewards in credits) ----------
// kind: produced (item), sold (credits), auto (automated line), rate (items per minute),
// active (machines at once), research (id), plots, power (kW), worth
export const GOALS = [
  { id: 'g_erz', name: 'Erster Abbau', desc: 'Baue einen Erzbohrer auf ein Eisenerz-Vorkommen und versorge ihn mit Strom.', kind: 'produced', item: 'eisenerz', n: 10, reward: 500 },
  { id: 'g_barren', name: 'Glühendes Eisen', desc: 'Schmilz 50 Eisenbarren.', kind: 'produced', item: 'eisenbarren', n: 50, reward: 800 },
  { id: 'g_auto', name: 'Vollautomatisch', desc: 'Baue deine erste vollständig automatisierte Produktionslinie: vom Abbau bis zum Verkauf, ganz ohne Zutun.', kind: 'auto', n: 1, reward: 1500 },
  { id: 'g_platten', name: 'Plattenwerk', desc: 'Produziere 100 Eisenplatten.', kind: 'produced', item: 'eisenplatte', n: 100, reward: 1500 },
  { id: 'g_umsatz1', name: 'Erste Einnahmen', desc: 'Verkaufe Waren im Wert von 10\'000 Credits.', kind: 'sold', n: 10000, reward: 2000 },
  { id: 'g_aktiv10', name: 'Es brummt', desc: 'Lass zehn Maschinen gleichzeitig arbeiten.', kind: 'active', n: 10, reward: 2500 },
  { id: 'g_land', name: 'Landerwerb', desc: 'Kaufe ein weiteres Grundstück dazu (Land, Taste L).', kind: 'plots', n: 1, reward: 1500 },
  { id: 'g_rate', name: 'Fliessband', desc: 'Erreiche eine Produktion von 100 Gegenständen pro Minute.', kind: 'rate', n: 100, reward: 5000 },
  { id: 'g_motor', name: 'Es dreht sich', desc: 'Produziere deinen ersten Elektromotor.', kind: 'produced', item: 'elektromotor', n: 1, reward: 6000 },
  { id: 'g_mw', name: 'Megawatt', desc: 'Erzeuge 1000 kW Strom gleichzeitig.', kind: 'power', n: 1000, reward: 10000 },
  { id: 'g_umsatz2', name: 'Mittelstand', desc: 'Verkaufe Waren im Wert von 250\'000 Credits.', kind: 'sold', n: 250000, reward: 20000 },
  { id: 'g_stahl', name: 'Hart wie Stahl', desc: 'Produziere 200 Stahl.', kind: 'produced', item: 'stahl', n: 200, reward: 15000 },
  { id: 'g_robotik', name: 'Maschinen bauen Maschinen', desc: 'Schalte die Robotik-Forschung frei.', kind: 'research', id2: 'robotik', n: 1, reward: 30000 },
  { id: 'g_aktiv50', name: 'Industriepark', desc: 'Lass 50 Maschinen gleichzeitig arbeiten.', kind: 'active', n: 50, reward: 40000 },
  { id: 'g_rate2', name: 'Massenproduktion', desc: 'Erreiche 600 Gegenstände pro Minute.', kind: 'rate', n: 600, reward: 50000 },
  { id: 'g_computer', name: 'Rechenzentrum', desc: 'Produziere deinen ersten Computer.', kind: 'produced', item: 'computer', n: 1, reward: 80000 },
  { id: 'g_drohne', name: 'Abheben', desc: 'Baue deine erste FPV-Drohne.', kind: 'produced', item: 'drohne', n: 1, reward: 150000 },
  { id: 'g_million', name: 'Millionär', desc: 'Erreiche einen Firmenwert von 5 Millionen Credits.', kind: 'worth', n: 5000000, reward: 0 },
];

// ---------- start ----------
export const START = { money: 5000, plots: [[3, 3], [4, 3], [3, 4], [4, 4]] };
export const plotPrice = (bought) => Math.round(1500 * Math.pow(1.6, bought) / 50) * 50;
export const REFUND = 0.6; // share of the price returned on demolition (tycoon)
export const UPKEEP = 0.0035; // share of the building price per minute for maintenance
