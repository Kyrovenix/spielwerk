'use strict';
// =====================================================================
//  Spiellogik: Zustand, Zeit, Geld, Lager, Shop, Lieferungen, Aufträge,
//  Kunden, Bewertung, Story, Speichern
// =====================================================================
const SAVE_KEY = 'yopcs_save_v1';

// Schwierigkeit: wie großzügig Kundschaft zahlt. labor = Faktor auf den Arbeitslohn, parts = Aufschlag auf
// erstattete Ersatzteile, buildMul/buildAdd = Festpreis eines Wunsch-PCs aus den Kosten der günstigsten
// passenden Teile (mindestens alter Listenpreis × tplMul), upBudget = Faktor auf Teile-Budgets bei Aufrüstungen. „Schwer“ entspricht dem alten Spiel.
const MODES = {
  easy:   { id: 'easy',   name: 'Einfach', labor: 2.2, parts: 1.25, buildMul: 1.35, buildAdd: 200, tplMul: 1.15, upBudget: 1.25, desc: 'Großzügige Löhne und Festpreise. Geld für Laden und Ausbau kommt zügig zusammen.' },
  normal: { id: 'normal', name: 'Normal',  labor: 1.5, parts: 1.15, buildMul: 1.2,  buildAdd: 120, tplMul: 1.05, upBudget: 1.1,  desc: 'Faire Bezahlung. Wer klug einkauft, kommt gut voran.' },
  hard:   { id: 'hard',   name: 'Schwer',  labor: 1.0, parts: 1.1,  buildMul: 1.08, buildAdd: 60,  tplMul: 1.0,  upBudget: 1.0,  desc: 'Knappe Löhne wie in der ersten Spielversion. Jeder Euro zählt.' },
};

const CUSTOMERS = [
  { id: 'heinz', name: 'Opa Heinz', color: '#b9773f', persona: 'senior' },
  { id: 'lena', name: 'Lena Brandt', color: '#d64a8a', persona: 'gamer' },
  { id: 'schulze', name: 'Dr. Konrad Schulze', color: '#4a6ad6', persona: 'picky' },
  { id: 'kevin', name: 'Kevin (15)', color: '#3fbf7f', persona: 'teen' },
  { id: 'yilmaz', name: 'Bäckerei Yılmaz', color: '#c99a1b', persona: 'business' },
  { id: 'mia', name: 'Mia Hoffmann', color: '#8a5ad6', persona: 'student' },
  { id: 'gerda', name: 'Gerda Krause', color: '#d65a4a', persona: 'senior' },
  { id: 'tom', name: 'Tom Weber', color: '#2b8fd9', persona: 'gamer' },
];
const FIRST = ['Jonas', 'Lea', 'Finn', 'Emma', 'Paul', 'Hannah', 'Lukas', 'Sophie', 'Ben', 'Marie', 'Elias', 'Lina', 'Noah', 'Clara', 'Jan', 'Nele', 'Ali', 'Yusuf', 'Aylin', 'Sven', 'Petra', 'Uwe', 'Sabine', 'Dieter', 'Anja', 'Mehmet', 'Julia', 'Timo'];
const LAST = ['Becker', 'Schneider', 'Fischer', 'Wagner', 'Schulz', 'Koch', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Hartmann', 'Krüger', 'Lange', 'Werner', 'Lehmann', 'Kaya', 'Demir', 'Nowak', 'Peters'];
const AV_COLORS = ['#c0563f', '#3f7fc0', '#3fa070', '#9b59b6', '#d4a017', '#2c8c99', '#c0397a', '#6d7f3f'];

// ------------------------------------------------------------ Fehlerarten
const FAULTS = {
  psu_dead:    { title: 'Netzteil defekt', done: 'Netzteil ersetzt', sym: ['Ich glaube, mein Netzteil ist kaputt: Der PC geht gar nicht mehr an – kein Lüfter, keine Lampe, nichts.', 'Gestern hat es aus dem Netzteil verbrannt gerochen. Seitdem ist der PC komplett tot.'], part: 'Netzteil', hint: 'Mit dem Netzteil-Tester (Werkzeug 7) am 24-Pin-Stecker prüfen oder das Netzteil gegen ein neues tauschen.', explicit: 'Mein Netzteil ist hinüber (es hat verbrannt gerochen). Bitte ein neues einbauen.', slots: ['psu'], diff: 1,
    apply: (pc) => { PCSim.P(pc.slots.psu).broken = true; }, ok: (pc) => { const p = PCSim.P(pc.slots.psu); return !!p && !p.broken; } },
  psu_switch:  { title: 'Netzteilschalter auf 0', done: 'Netzteilschalter wieder eingeschaltet', sym: ['Der PC geht nicht mehr an. Ich habe hinten am Netzteil sauber gemacht – vielleicht habe ich da einen Schalter erwischt?', 'Seit dem Umzug startet der Computer nicht. Kann es sein, dass hinten am Netzteil etwas verstellt ist?'], part: 'Schalter am Netzteil', hint: 'PC drehen (A/D) und hinten am Netzteil den Schalter auf „I“ stellen.', slots: [], diff: 1,
    apply: (pc) => { pc.psuSwitch = false; }, ok: (pc) => pc.psuSwitch },
  fpanel:      { title: 'Power-Taster-Kabel lose', done: 'Power-Taster angeschlossen', sym: ['Wenn ich vorne den Einschaltknopf drücke, passiert gar nichts. Ist vielleicht das Kabel vom Knopf abgegangen?', 'Der Power-Knopf am Gehäuse reagiert nicht mehr. Ich hatte das Gehäuse offen – vielleicht ist innen ein Stecker ab.'], part: 'Kabel vom Einschaltknopf', hint: 'Seitenteil ab und den Front-Panel-Stecker (Power-Taster) unten am Mainboard einstecken.', slots: [], diff: 1,
    apply: (pc) => { pc.cables.fpanel = false; }, ok: (pc) => PCSim.cable(pc, 'fpanel') },
  ram_loose:   { title: 'RAM-Riegel sitzt nicht richtig', done: 'RAM-Riegel richtig eingesetzt', sym: ['Der Bildschirm bleibt schwarz und er piept dreimal. Mein Sohn meint, ein Arbeitsspeicher-Riegel sitzt seit dem Transport locker.', 'Nach dem Transport: schwarzer Bildschirm und dreimal Piepen. Ich glaube, mit dem Arbeitsspeicher stimmt etwas nicht.'], part: 'Arbeitsspeicher (sitzt locker)', hint: 'PC aus, Seitenteil ab, an den RAM-Riegeln die Halteklammern öffnen und wieder fest zudrücken – oder den Riegel neu einsetzen.', slots: [], diff: 1,
    apply: (pc) => { const st = PCSim.ramState(pc); const idx = [0, 1, 2, 3].filter(i => PCSim.get(pc, 'ram' + i)); const i = U.pick(idx); st.ramSeated[i] = false; st.ramLatch[i] = false; },
    ok: (pc) => { const st = PCSim.ramState(pc); return !!st && [0, 1, 2, 3].every(i => !PCSim.get(pc, 'ram' + i) || (st.ramSeated[i] && st.ramLatch[i])); } },
  ram_dead:    { title: 'RAM-Riegel defekt', done: 'Defekten Arbeitsspeicher ersetzt', sym: ['Ständig Bluescreens mit „MEMORY_MANAGEMENT“. Ich glaube, ein Arbeitsspeicher-Riegel ist kaputt.', 'Der PC stürzt dauernd ab. Ein Testprogramm meinte, mein Arbeitsspeicher hat Fehler.'], part: 'Arbeitsspeicher (defekt)', hint: 'Mit dem Diagnose-Stick (F8 beim Start) den Speichertest machen und den defekten Riegel durch einen gleichen aus dem Lager ersetzen.', explicit: null, slots: ['ram'], diff: 2,
    apply: (pc) => { const idx = [0, 1, 2, 3].filter(i => PCSim.get(pc, 'ram' + i)); PCSim.P(PCSim.get(pc, 'ram' + U.pick(idx))).broken = true; },
    ok: (pc, job) => { const ri = PCSim.ramInfo(pc); return !ri.broken.length && ri.gb >= (job.orig.ramGb || 0); } },
  gpu_dead:    { title: 'Grafikkarte defekt', done: 'Grafikkarte ersetzt', sym: ['Beim Zocken gab es einen Knall, seitdem bleibt der Monitor schwarz. Ich fürchte, meine Grafikkarte ist hin.', 'Der PC läuft, aber kein Bild – und er piept lang-kurz-kurz-kurz. Ich glaube, die Grafikkarte ist kaputt.'], part: 'Grafikkarte (defekt)', hint: 'Grafikkarte ausbauen (Stromkabel ab, 2 Schrauben hinten, PCIe-Verriegelung) und eine mindestens gleich starke einbauen.', explicit: 'Meine Grafikkarte ist kaputt. Bitte eine gleichwertige neue einbauen.', slots: ['gpu'], diff: 2,
    apply: (pc) => { PCSim.P(PCSim.get(pc, 'gpu')).broken = true; },
    ok: (pc, job) => { const g = PCSim.P(PCSim.get(pc, 'gpu')); return !!g && !g.broken && !g.artifact && CATALOG[g.def].perf >= (job.orig.gpuPerf || 0) * 0.9; } },
  gpu_artifact:{ title: 'Grafikkarte mit Bildfehlern', done: 'Grafikkarte ersetzt', sym: ['Bunte Streifen und Klötzchen auf dem Bildschirm, beim Spielen stürzt alles ab – meine Grafikkarte spinnt total.'], part: 'Grafikkarte (Bildfehler)', hint: 'Die Karte ist defekt: durch eine mindestens gleich starke Grafikkarte ersetzen.', slots: ['gpu'], diff: 2,
    apply: (pc) => { PCSim.P(PCSim.get(pc, 'gpu')).artifact = true; },
    ok: (pc, job) => { const g = PCSim.P(PCSim.get(pc, 'gpu')); return !!g && !g.broken && !g.artifact && CATALOG[g.def].perf >= (job.orig.gpuPerf || 0) * 0.9; } },
  gpu_power:   { title: 'Grafikkarten-Stromkabel ab', done: 'Grafikkarten-Stromkabel angeschlossen', sym: ['Seit ich meine Grafikkarte sauber gemacht habe, gibt es kein Bild mehr. Habe ich vielleicht ein Kabel an der Karte vergessen?'], part: 'Stromkabel der Grafikkarte', hint: 'Das PCIe-Stromkabel vom Netzteil an der Grafikkarte einstecken.', slots: [], diff: 1,
    apply: (pc) => { pc.cables.gpuPwr = false; }, ok: (pc) => !PCSim.gpuNeedsPower(pc) || PCSim.cable(pc, 'gpuPwr'), need: (pc) => PCSim.gpuNeedsPower(pc) },
  dust:        { title: 'Stark verstaubt', done: 'PC gründlich entstaubt', sym: ['Der PC ist super laut geworden und geht beim Spielen einfach aus. Innen ist bestimmt alles voller Staub.', 'Es dröhnt wie ein Föhn und wird richtig heiß. Ich glaube, die Lüfter sind total verstaubt.'], part: 'Staub in Lüftern und Kühlern', hint: 'Mit der Druckluft (Werkzeug 6) CPU-Kühler, Grafikkarte, Netzteil und Gehäuselüfter ausblasen.', explicit: 'Bitte einmal gründlich reinigen, der PC ist ein Staubfänger.', slots: [], diff: 1,
    apply: (pc) => { for (const k of ['cooler', 'gpu']) { const p = PCSim.P(PCSim.get(pc, k)); if (p) p.dust = U.rand(0.85, 1); } for (const k of ['fan_f0', 'fan_f1', 'fan_r', 'psu']) { const p = PCSim.P(pc.slots[k]); if (p) p.dust = U.rand(0.6, 0.9); } const c = PCSim.P(pc.caseUid); if (c) c.dust = 0.7; },
    ok: (pc) => { const ps = [PCSim.P(PCSim.get(pc, 'cooler')), PCSim.P(PCSim.get(pc, 'gpu'))].filter(Boolean); return ps.every(p => (p.dust || 0) < 0.25); } },
  paste_dry:   { title: 'Wärmeleitpaste eingetrocknet', done: 'Wärmeleitpaste erneuert', sym: ['Die CPU wird über 95 Grad heiß, sagt mein Sohn. Er meint, die Wärmeleitpaste am Prozessor ist eingetrocknet.'], part: 'Wärmeleitpaste am Prozessor', hint: 'CPU-Kühler abbauen, alte Paste mit Isopropanol (5) abwischen, neue Paste (4) auftragen und den Kühler wieder festschrauben.', slots: [], diff: 2,
    apply: (pc) => { PCSim.P(PCSim.get(pc, 'cpu')).paste = 'dry'; }, ok: (pc) => { const c = PCSim.P(PCSim.get(pc, 'cpu')); return !!c && c.paste === 'fresh'; } },
  cpufan_dead: { title: 'CPU-Lüfter defekt', done: 'CPU-Kühler ersetzt', sym: ['Beim Start steht „CPU Fan Error“ und der Lüfter auf dem Prozessor dreht sich gar nicht mehr. Ich glaube, der ist kaputt.'], part: 'CPU-Kühler (Lüfter defekt)', hint: 'Den CPU-Kühler gegen einen neuen, passenden tauschen – frische Wärmeleitpaste nicht vergessen.', slots: ['cooler'], diff: 2,
    apply: (pc) => { PCSim.P(PCSim.get(pc, 'cooler')).fanDead = true; }, ok: (pc) => { const c = PCSim.P(PCSim.get(pc, 'cooler')); return !!c && !c.fanDead; } },
  cpufan_cable:{ title: 'CPU-Lüfter nicht angeschlossen', done: 'CPU-Lüfter angeschlossen', sym: ['Jedes Mal beim Starten: „CPU Fan Error! Press F1“. Ich glaube, das Kabel vom Prozessor-Lüfter ist ab.'], part: 'Kabel vom CPU-Lüfter', hint: 'Das Lüfterkabel des CPU-Kühlers oben am Mainboard (CPU_FAN) einstecken.', slots: [], diff: 1,
    apply: (pc) => { PCSim.mbPart(pc).st.cables.cpuFan = false; }, ok: (pc) => PCSim.cable(pc, 'cpuFan') },
  cmos:        { title: 'CMOS-Batterie leer', done: 'CMOS-Batterie getauscht und BIOS eingestellt', sym: ['Die Uhrzeit stimmt nie, und beim Start kommt jedes Mal eine Meldung mit „CMOS“. Ist die kleine Batterie auf dem Mainboard leer?'], part: 'CMOS-Batterie (Knopfzelle)', hint: 'Die Knopfzelle CR2032 auf dem Mainboard tauschen. Dann PC starten, Entf drücken: im BIOS bei „Datum & Uhrzeit“ auf „Jetzt synchronisieren“ klicken und unter „Speichern & Beenden“ speichern.',
    todo: (pc) => { const mb = PCSim.mbPart(pc); if (!PCSim.cmosOk(pc)) return 'Noch zu tun: neue Knopfzelle einsetzen.'; if (mb && !mb.bios.timeOk) return 'Batterie ist neu ✔ – jetzt noch im BIOS die Uhrzeit synchronisieren und speichern.'; return null; }, slots: ['cmos'], diff: 1,
    apply: (pc) => { const c = PCSim.P(PCSim.get(pc, 'cmos')); if (c) c.charge = 0; const mb = PCSim.mbPart(pc); mb.bios.saved = false; mb.bios.timeOk = false; },
    ok: (pc) => { const mb = PCSim.mbPart(pc); return PCSim.cmosOk(pc) && mb && mb.bios.timeOk; } },
  sata_loose:  { title: 'SATA-Kabel lose', done: 'SATA-Kabel angeschlossen', sym: ['„Kein Startgerät gefunden“ – meine Festplatte wird nicht mehr erkannt. Vielleicht ist da ein Kabel lose?'], part: 'Kabel am Laufwerk', hint: 'Seitenteil ab und am Laufwerk das SATA-Datenkabel (und das Stromkabel) wieder einstecken.', slots: [], diff: 1,
    apply: (pc) => { const bd = Game.osSlot(pc); if (bd && bd.startsWith('drive')) pc.cables['sataD' + bd.slice(-1)] = false; },
    ok: (pc) => !!PCSim.bootDrive(pc), need: (pc) => { const s = Game.osSlot(pc); return !!(s && s.startsWith('drive')); } },
  drive_failing:{ title: 'Laufwerk stirbt', done: 'Laufwerk ersetzt und Daten gerettet', sym: ['Meine Festplatte klackert und alles ist extrem langsam, manchmal hängt er sich auf. Ich glaube, sie stirbt – bitte meine Fotos retten!', 'Meine SSD spinnt irgendwie: ständig Bluescreens und ewige Ladezeiten. Bitte rette meine Daten!'], part: 'Laufwerk (stirbt)', hint: 'Ein neues Laufwerk zusätzlich einbauen, mit dem Diagnose-Stick (F8 beim Start) „Laufwerk klonen“ ausführen und danach das alte Laufwerk ausbauen.', slots: ['storage'], diff: 3, data: true,
    apply: (pc) => { const s = Game.osSlot(pc); PCSim.P(PCSim.get(pc, s)).smart = 'bad'; },
    ok: (pc) => { const bd = PCSim.bootDrive(pc); return !!bd && bd.part.smart === 'ok' && bd.part.data; } },
  psu_weak:    { title: 'Netzteil zu schwach', done: 'Stärkeres Netzteil eingebaut', sym: ['Ich habe mir eine neue Grafikkarte eingebaut. Im Desktop ist alles gut, aber beim Spielen geht der PC sofort aus. Ist mein Netzteil zu schwach?'], part: 'Netzteil (zu schwach)', hint: 'Ein stärkeres Netzteil einbauen – die Empfehlung steht im Shop bei der Grafikkarte („Netzteil-Empfehlung“).', slots: ['psu'], diff: 2, special: true,
    apply: () => {}, ok: (pc) => PCSim.powerDraw(pc, 1) <= PCSim.psuCapacity(pc) },
  mb_dead:     { title: 'Mainboard defekt', done: 'Mainboard ersetzt', sym: ['Lüfter drehen, aber sonst passiert nichts: kein Bild, kein Piepen. Den Arbeitsspeicher habe ich schon getauscht. Ist das Mainboard kaputt?'], part: 'Mainboard (defekt)', hint: 'Ein passendes Mainboard (gleicher Sockel, gleicher RAM-Typ) einbauen und alles umsetzen: CPU, Kühler, RAM, M.2-SSD, Grafikkarte.', slots: ['mb'], diff: 3,
    apply: (pc) => { PCSim.mbPart(pc).broken = true; }, ok: (pc) => { const m = PCSim.mbPart(pc); return !!m && !m.broken; } },
  driver:      { title: 'Grafiktreiber fehlt', done: 'Grafiktreiber installiert', sym: ['Spiele ruckeln extrem und die Bildschirmauflösung ist ganz komisch. Fehlt vielleicht der Grafiktreiber?'], part: 'Grafiktreiber', hint: 'PC starten, Monitor (M) und im Programm „Treiber“ den aktuellen Grafiktreiber installieren.', slots: [], diff: 1,
    apply: (pc) => { const o = Game.osOf(pc); if (o) o.driver = U.chance(0.5) ? 'none' : 'old'; }, ok: (pc) => { const o = Game.osOf(pc); return !!o && o.driver === 'current'; }, need: (pc) => !!PCSim.get(pc, 'gpu') },
  viruses:     { title: 'Schadsoftware', done: 'Schadsoftware entfernt', sym: ['Überall poppen Werbefenster auf und der PC ist total langsam. Ich glaube, ich habe mir Viren eingefangen.', 'Mein Browser zeigt nur noch so eine komische Suchseite. Bestimmt ein Virus!'], part: 'Viren & Werbung', hint: 'PC starten, mit „Wächter Antivirus“ scannen und alles entfernen. Hartnäckige Programme im Task-Manager beenden, Browser-Startseite zurücksetzen.', explicit: 'Bitte Viren entfernen, der Rechner spinnt komplett.', slots: [], diff: 1,
    apply: (pc, job) => { const o = Game.osOf(pc); const n = job && job.virusN || U.randi(1, 3); o.viruses = Game.makeViruses(n, job && job.virusKinds); if (o.viruses.some(v => v.kind === 'hijacker')) o.hijack = true; },
    ok: (pc) => { const o = Game.osOf(pc); return !!o && !(o.viruses || []).some(v => v.active) && !o.hijack; } },
  oc_unstable: { title: 'Instabile Übertaktung', done: 'Übertaktung auf stabile Werte gebracht', sym: ['Mein Neffe hat im BIOS „etwas schneller gemacht“ – also übertaktet. Seitdem stürzt der PC beim Zocken ständig mit blauem Bildschirm ab.', 'Ich habe meinen Prozessor übertaktet, und jetzt friert beim Spielen alles ein oder es kommt ein Bluescreen. War wohl zu viel …'], part: 'Übertaktung (instabil)', hint: 'Im BIOS (ENTF beim Start) unter „Übertakten“ den Takt senken oder auf Standard stellen, TaktWerk zurücksetzen und mit dem Stresstest in BenchMax prüfen.', slots: [], diff: 2,
    apply: (pc) => Game.makeUnstableOc(pc),
    ok: (pc) => { const co = PCSim.cpuOc(pc), go = PCSim.gpuOc(pc); return (co.state === 'stock' || co.state === 'stable') && (go.state === 'stock' || go.state === 'stable'); },
    need: (pc) => PCSim.ocSupport(pc).ok },
};

const VIRUS_TYPES = {
  adware:   { names: ['Adware.Gewinnspiel.A', 'PUP.Optional.PCTurbo', 'Adware.Popup.Klick'], proc: null, quick: true, auto: 'PC-Turbo Helfer' },
  hijacker: { names: ['Hijacker.SuperSuche24', 'PUP.Browser.GutscheinHelfer'], proc: null, quick: true, auto: 'SuperSuche Toolbar' },
  miner:    { names: ['Trojan.CoinMiner.XMR', 'Riskware.Miner.Gen'], proc: 'svchost_x64_upd.exe', quick: false, auto: 'svchost_x64_upd' },
  trojan:   { names: ['Trojan.Agent.Banker', 'Backdoor.Remote.Kaffee'], proc: 'FensterUpdateHelper.exe', quick: false, auto: 'FensterUpdateHelper' },
};

const Game = {
  s: null, cart: [], views: {}, carryOf: {},

  // ------------------------------------------------------------ Start / Speichern
  newState() {
    return {
      v: 1, mode: 'easy', time: { day: 1, min: 8 * 60 }, money: 1500, parts: {}, pcs: {}, world: [], jobs: [], offers: [], mails: [], orders: [],
      tools: { driver: true, usbInstall: true, usbDiag: true, psutest: false, postcard: false, drill: false },
      supplies: { paste: 3, iso: 20, air: 12, paint: 0, stickers: 0 }, reviews: [], tx: [], balHist: [{ day: 1, v: 1500 }],
      story: { ch: 1, step: 0, flags: {} }, hw: HW.initState(), market: {}, stats: { done: 0, earned: 0 }, player: null, cart: [], seq: 1,
    };
  },
  init() {
    // Interaktionen: Büro-PC und leere Werkbank
    const offHit = Models.B(0.8, 0.6, 1.4, MAT.hit, -3.65, 1.05, 0.25, World.root);
    World.registerIA(offHit, { id: 'office', prompt: () => (Player.carrying ? null : { e: 'Büro-PC benutzen' }), act: k => { if (k === 'e') OS.openOffice(); } });
    const benchHit = Models.B(1.3, 0.1, 0.7, MAT.hit, -1.1, 0.93, -2.56, World.root);
    World.registerIA(benchHit, { id: 'benchEmpty', prompt: () => (!Player.carrying && !World.spots.bench.holds ? { e: 'Neuen PC aufbauen' } : null), act: k => { if (k === 'e') UI.newBuildDialog(); } });
    Bus.on('mail:read', () => Story.check());
    // PC hochheben: Netzkabel geht ab (und ein laufender PC aus)
    Bus.on('pickup', c => {
      if (!c || c.type !== 'pc' || !this.s) return;
      const pc = this.s.pcs[c.data.pcUid]; if (!pc || !(pc.powerCord || (pc.rt && pc.rt.on))) return;
      if (pc.rt && pc.rt.on) Power.off(pc, true);
      pc.powerCord = false; Power.unplugged(pc);
      const v = this.views[pc.uid]; if (v) v.sync();
      UI.toast('Netzkabel abgezogen – zum Testen an der Werkbank wieder einstecken.', 'info');
    });
    Bus.on('bench:result', pc => { const j = Story.lenaJobRef(); if (j && pc && pc.uid === j.pcUid) this.s.story.flags.lenaBench = true; Story.check(); });
    for (const ev of ['gpuoc:applied', 'bios:saved', 'tool:stress', 'job:accepted']) Bus.on(ev, () => Story.check());
    for (const ev of ['pickup', 'putdown', 'placed', 'bench:enter', 'bench:exit', 'power:on', 'power:off', 'pc:changed', 'os:desktop', 'virus:removed', 'browser:reset', 'job:shipped', 'part:installed', 'part:removed', 'app:open']) Bus.on(ev, () => Story.check());
  },
  hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } },
  start(load, mode) {
    let ok = false;
    if (load) ok = this.load();
    if (!ok) {
      this.s = this.newState();
      if (MODES[mode]) this.s.mode = mode;
      PCSim.reg = this.s.parts;
      this.cart = this.s.cart;
      Story.begin();
    }
    this.afterLoad();
  },
  afterLoad() {
    PCSim.reg = this.s.parts;
    if (Story.ocOff) this.migrateNoOc();
    // Spielstände von vor den Schwierigkeitsstufen spielen sich ab jetzt „Einfach“ (Wunsch des Spielers)
    if (!this.s.mode) this.s.mode = 'easy';
    for (const j of this.s.offers.concat(this.s.jobs)) if (j.status !== 'done') this.priceJob(j);
    else if (this.s.story.ch === 3 && !this.s.story.flags.ch3init) Story.chapter3(true);
    if (Story.ext[this.s.story.ch] && !this.s.story.flags['ch' + this.s.story.ch + 'init']) Story.startChapter(this.s.story.ch, true);
    if (typeof Store !== 'undefined') Store.afterLoad();
    if (typeof Staff !== 'undefined') Staff.afterLoad();
    World.setToolProps(this.s.tools);
    World.refreshShelf();
    World.setDayTime(this.s.time.min);
    UI.updateHud();
    Story.updatePanel();
  },
  // Übertakten ist abgeschaltet: alte Spielstände bereinigen. Übertakt-Angebote verschwinden,
  // laufende Übertakt-Aufträge (auch Lenas Story-Auftrag) gelten als erledigt und werden bezahlt,
  // instabile Übertaktungen bei Reparaturen werden zurückgesetzt. Wer in Kapitel 3 steckt, kommt in Kapitel 4.
  migrateNoOc() {
    const s = this.s, st = s.story;
    const resetOc = pc => {
      if (!pc) return;
      const mb = PCSim.mbPart(pc); if (mb && mb.bios && mb.bios.oc) mb.bios.oc.on = false;
      const o = this.osOf(pc); if (o) o.gpuOc = null;
    };
    for (const o of s.offers) if (o.type === 'oc' && o.prebuilt) this.discardPC(o.pcUid);
    s.offers = s.offers.filter(o => o.type !== 'oc' && !(o.faults || []).includes('oc_unstable'));
    const finished = [];
    for (const j of s.jobs.slice()) {
      if (j.status === 'done') continue;
      const unstable = (j.faults || []).includes('oc_unstable');
      if (j.type !== 'oc' && !unstable) continue;
      resetOc(s.pcs[j.pcUid]);
      if (unstable) j.faults = j.faults.filter(f => f !== 'oc_unstable');
      // reine Übertakt-Aufträge und Reparaturen, bei denen nur die Übertaktung kaputt war: fertig
      if (j.type === 'oc' || (j.type === 'repair' && !j.faults.length && j.source !== 'store')) finished.push(this.autoFinishJob(j));
    }
    let chapter = false;
    if (st.ch === 3) { st.flags.ch3done = true; chapter = true; }
    if (finished.length || chapter) {
      const list = finished.map(f => '<li>' + U.esc(f.name) + ': ' + U.eur(f.paid) + '</li>').join('');
      this.mail('Onkel Bernd', 'Übertakten übernehme ab jetzt ich', '<p>Das Übertakten ist eine Fummelei, die dir nur Zeit und Nerven raubt – das mache ab jetzt ich nebenbei. Du kümmerst dich um Reparaturen, Wunsch-PCs und den Rest.</p>'
        + (list ? '<p>Die offenen Übertakt-Aufträge habe ich erledigt und verschickt. Das Geld gehört dir:</p><ul>' + list + '</ul>' : '')
        + '<p>Bernd</p>');
    }
    if (chapter) Story.startChapter(4);
  },
  // Auftrag ohne Werkbank abschließen: voller Lohn, 5 Sterne, eingebaute eigene Teile werden erstattet
  autoFinishJob(j) {
    const s = this.s, pc = s.pcs[j.pcUid] || null;
    let partsCost = 0;
    if (pc) for (const e of PCSim.installed(pc)) if (e.part.owner === 'player') partsCost += (e.def.kit ? this.price(e.def) / e.def.kit : this.price(e.def)) * this.mode().parts;
    const c = pc ? World.carry.find(x => x.data && x.data.pcUid === pc.uid) || null : null;
    if (c && typeof Workbench !== 'undefined' && Workbench.active && Workbench.carry === c) Workbench.exit();
    if (pc && pc.rt && pc.rt.on && typeof Power !== 'undefined') Power.off(pc, true);
    const labor = (j.pay && (j.pay.labor || j.pay.budget)) || 0;
    const ev = { stars: 5, paid: Math.round((labor + partsCost) * 100) / 100, notes: [], leftovers: this.inventoryList().filter(p => p.owner === 'job:' + j.id) };
    this.completeJob(j, pc, c, ev);
    return { name: j.customer.name, paid: ev.paid };
  },
  serialize() {
    const s = this.s;
    s.player = Player.serialize();
    s.cart = this.cart;
    const pcs = {};
    for (const k in s.pcs) { const p = Object.assign({}, s.pcs[k]); delete p.rt; pcs[k] = p; }
    const world = [];
    for (const c of World.carry) world.push({ type: c.type, spot: c.spot ? c.spot.id : null, data: c.data });
    if (Player.carrying) world.push({ type: Player.carrying.type, spot: null, data: Player.carrying.data });
    return JSON.stringify(Object.assign({}, s, { pcs, world }));
  },
  save(silent) {
    try { localStorage.setItem(SAVE_KEY, this.serialize()); if (!silent) UI.toast('Spiel gespeichert.', 'good'); return true; }
    catch (e) { if (!silent) UI.toast('Speichern nicht möglich (Browser-Speicher blockiert). Nutze „Spielstand kopieren“ im Menü.', 'warn'); return false; }
  },
  autosave() { if (this.s) this.save(true); },
  load(json) {
    try {
      const raw = json || localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || s.v !== 1) return false;
      HW.restore(s.hw);
      this.s = s; PCSim.reg = s.parts; this.cart = s.cart || [];
      if (typeof Store !== 'undefined') Store.ensureBuilt();
      for (const k in s.pcs) s.pcs[k].rt = PCSim.freshRt();
      // Welt neu aufbauen
      for (const c of World.carry.slice()) World.removeCarry(c);
      for (const v of Object.values(this.views)) v.dispose();
      this.views = {};
      if (Player.carrying) { Player.holder.remove(Player.carrying.obj); Player.carrying = null; }
      for (const w of s.world) this.spawnCarry(w.type, w.data, w.spot && World.spots[w.spot] && !World.spots[w.spot].holds ? w.spot : null);
      Player.restore(s.player);
      return true;
    } catch (e) { console.error('Laden fehlgeschlagen', e); return false; }
  },
  spawnCarry(type, data, spotId) {
    let c;
    if (type === 'ware') { if (typeof Store !== 'undefined') Store.restoreWare(data); return null; }
    if (type === 'furn') {
      if (typeof Staff === 'undefined' || !CATALOG[data.def]) return null;
      c = { type: 'furn', obj: Staff.furnModel(CATALOG[data.def]), data };
    } else if (type === 'pc') {
      const pc = this.s.pcs[data.pcUid]; if (!pc) return null;
      const view = new PCView(pc); this.views[pc.uid] = view;
      c = { type: 'pc', obj: view.group, data, view };
    } else {
      const big = data.kind === 'pc';
      const obj = big ? Models.cardboardBox(0.34, 0.56, 0.56, data.label || 'PC', 'Kunden-PC · ' + (data.jobNo || '')) : Models.cardboardBox(0.42, 0.24, 0.34, 'Teile-Express', (data.items || []).length + ' Artikel');
      c = { type: 'box', obj, data };
    }
    const spot = spotId ? World.spots[spotId] : (World.freeSpot('drop') || World.freeSpot('floor') || World.freeSpot('stage'));
    World.addCarry(c, spot ? spot.id : null);
    if (!spot) { World.root.add(c.obj); c.obj.position.set(U.rand(-1, 1), 0, 5.2); }
    if (type === 'pc') this.carryOf[data.pcUid] = c;
    return c;
  },
  viewOf(pc) { return this.views[pc.uid] || null; },

  // ------------------------------------------------------------ Zeit
  update(dt) {
    if (!this.s) return;
    const t = this.s.time;
    const before = t.min;
    t.min += dt * (this.timeScale || 1);
    if (Math.floor(before) !== Math.floor(t.min)) this.minuteTick();
    if (t.min >= 1440) { t.min -= 1440; t.day++; this.newDay(); }
    this._env = (this._env || 0) + dt;
    if (this._env > 2) { this._env = 0; World.setDayTime(t.min); }
  },
  minuteTick() {
    const s = this.s, now = this.now();
    for (const o of s.orders) if (!o.delivered && this.cmp(o.eta, now) <= 0) this.deliverOrder(o);
    for (const j of s.jobs) if (j.status === 'incoming' && this.cmp(j.eta, now) <= 0) this.deliverJob(j);
    if (Math.floor(s.time.min) === 22 * 60 && !this._lateWarned) { this._lateWarned = true; UI.toast('Es ist 22 Uhr – Zeit für Feierabend? (Haustür hinten links)', 'info'); }
    Story.check();
    UI.updateHud();
  },
  now() { return { day: this.s.time.day, min: this.s.time.min }; },
  cmp(a, b) { return a.day !== b.day ? a.day - b.day : a.min - b.min; },
  addMin(m) {
    let { day, min } = this.now(); min += m;
    while (min >= 1440) { min -= 1440; day++; }
    if (min > 21 * 60) { day++; min = 8 * 60 + 30; }
    else if (min < 7 * 60) min = 8 * 60;
    return { day, min };
  },
  etaText(e) {
    const d = e.day - this.s.time.day;
    return (d <= 0 ? 'heute ' : d === 1 ? 'morgen ' : 'Tag ' + e.day + ' ') + U.clock(e.min);
  },
  dayName(day) { return U.WD[(day - 1) % 7]; },
  askSleep() {
    UI.confirm('Feierabend?', 'Du gehst ins Haus und schläfst bis morgen 8 Uhr. Laufende Lieferungen kommen über Nacht an.', 'Schlafen gehen', () => this.sleep());
  },
  sleep() {
    UI.fade(true, () => {
      for (const pc of Object.values(this.s.pcs)) if (pc.rt.on) Power.off(pc, true);
      const s = this.s;
      s.time.day++; s.time.min = 8 * 60;
      this._lateWarned = false;
      this.newDay();
      this.minuteTick();
      World.setDayTime(s.time.min);
      Player.pos.set(-3.3, 0, -1.9); Player.yaw = -Math.PI / 2; Player.pitch = -0.05;
      this.save(true);
      UI.toast('Guten Morgen! ' + U.WDL[(s.time.day - 1) % 7] + ', Tag ' + s.time.day + '.', 'info');
      UI.fade(false);
    });
  },
  newDay() {
    const s = this.s;
    s.balHist.push({ day: s.time.day, v: Math.round(s.money) });
    HW.check(s.hw, s.market, s.time.day, (type, text, defs) => {
      if (type === 'rumor') this.mail('Tech-Ticker', 'Gerüchteküche', `<p>${U.esc(text)}</p><p class="dim">Quelle: anonym, aber sehr zuverlässig.</p>`);
      else {
        this.mail('Teile-Express', 'Neu im Sortiment!', `<p><b>${U.esc(text)}</b></p><ul>${defs.slice(0, 8).map(d => `<li>${U.esc(Cat.fullName(d))} – ${U.eur(this.price(d))}</li>`).join('')}</ul><p>Die Vorgänger-Modelle werden günstiger.</p>`, { app: 'shop', label: 'Zum Shop' });
        UI.toast('Neue Hardware: ' + text, 'info');
      }
    });
    if (Story.allowsJobs()) this.refreshOffers();
    Story.onNewDay();
    if (typeof Store !== 'undefined') Store.onNewDay();
    if (typeof Staff !== 'undefined' && Staff.onNewDay) Staff.onNewDay();
  },

  // ------------------------------------------------------------ Geld
  addMoney(v, text) {
    const s = this.s;
    s.money = Math.round((s.money + v) * 100) / 100;
    s.tx.push({ day: s.time.day, text, v: Math.round(v * 100) / 100 });
    if (v > 0) s.stats.earned += v;
    UI.updateHud(v);
  },
  askUncle() {
    const f = this.s.story.flags;
    if (f.uncleDay && this.s.time.day - f.uncleDay < 5) { UI.toast('Onkel Bernd hat dir erst vor Kurzem geholfen.', 'warn'); return; }
    f.uncleDay = this.s.time.day;
    this.addMoney(600, 'Überweisung von Onkel Bernd');
    this.mail('Onkel Bernd', 'Hier, für die Werkstatt', '<p>Kopf hoch! Ich hab dir 600 € überwiesen. Zurückzahlen kannst du, wenn der Laden brummt.</p><p>Gruß von der Strandbar,<br>Bernd</p>');
    Sfx.play('cash');
  },

  // ------------------------------------------------------------ Lager & Shop
  inventoryList() { return Object.values(this.s.parts).filter(p => p.loc === 'inv'); },
  partLabel(p) {
    const d = CATALOG[p.def]; let s = Cat.fullName(d);
    if (d.cat === 'mb') { const sub = MB_SLOTS.filter(k => p.sub[k]).map(k => CATALOG[this.s.parts[p.sub[k]].def]); if (sub.length) s += ' (mit ' + sub.map(x => CAT[x.cat].name).join(', ') + ')'; }
    return s;
  },
  ownerName(p) {
    if (!p.owner || p.owner === 'player') return null;
    const j = this.jobById(p.owner.slice(4)); return j ? j.customer.name : 'Kunde';
  },
  price(d) { const m = this.s.market[d.id]; return Math.round(d.basePrice * (m ? m.f : 1) * 100) / 100; },
  // ------------------------------------------------------------ Schwierigkeit & Bezahlung
  mode() { return MODES[(this.s && this.s.mode) || 'easy'] || MODES.easy; },
  setMode(id) {
    if (!MODES[id] || !this.s) return;
    this.s.mode = id;
    for (const j of this.s.offers.concat(this.s.jobs)) if (j.status !== 'done') this.priceJob(j);
    UI.toast('Schwierigkeit: ' + MODES[id].name + ' – Löhne und Festpreise sind angepasst.', 'good');
    this.autosave();
  },
  // Lohn bzw. Festpreis nach Schwierigkeit setzen. Grundwerte bleiben im Auftrag (pay.lb = Lohn im alten
  // Maßstab, pay.ref = Teilekosten des Wunsch-PCs), deshalb lässt sich der Modus jederzeit wechseln.
  priceJob(j) {
    if (!j || !j.pay) return j;
    const M = this.mode(), p = j.pay;
    if (j.type === 'build') {
      if (p.ref == null) { p.ref = this.refBuildCost(j.reqs); p.tpl = p.budget || 0; }
      const old = p.budget;
      const nb = Math.max(Math.ceil((p.tpl || 0) * M.tplMul / 50) * 50, Math.ceil((p.ref * M.buildMul + M.buildAdd) / 50) * 50);
      p.budget = nb;
      if (old && old !== nb && j.text) j.text = j.text.split(U.eur(old)).join(U.eur(nb));
    } else if (p.labor != null) {
      if (p.lb == null || p.labor !== p.set) p.lb = p.labor;
      p.labor = Math.round(p.lb * M.labor);
      p.set = p.labor;
    }
    return j;
  },
  // Kosten der günstigsten passenden Teile für einen Wunsch-PC – mit der echten Simulation geprüft.
  refBuildCost(reqs) { const b = this.refBuild(reqs); return b ? b.cost : 900; },
  refBuild(reqs) {
    reqs = reqs || [];
    const R = k => reqs.find(r => r.k === k);
    const shop = c => this.shopItems(c);
    const P = d => d ? this.price(d) : 0;
    const ramGb = Math.max(16, ...reqs.filter(r => r.k === 'ramMin' || r.k === 'ram').map(r => r.gb || 0));
    const ssdGb = (R('ssd') && R('ssd').gb) || 500;
    const needGpu = reqs.some(r => r.k === 'fps');
    const white = !!R('color');
    const cpus = shop('cpu'), mbs = shop('mb'), rams = shop('ram'), gpus = shop('gpu'), psus = shop('psu'), cools = shop('cooler'), cases = shop('case');
    const ssd = shop('storage').find(d => d.type !== 'hdd' && d.gb >= ssdGb);
    if (!ssd) return null;
    const fpsR = reqs.filter(r => r.k === 'fps'), mtR = R('mt');
    // Obergrenzen der Leistung (ohne Bremsen durch RAM/Treiber) – was hier scheitert, wird gar nicht erst gebaut
    const cpuCan = c => (!mtR || c.mt >= mtR.v) && fpsR.every(r => c.game * GAMES[r.game].c >= r.fps);
    const gpuCan = g => fpsR.every(r => g.perf * GAMES[r.game].k * RES[r.res].f >= r.fps);
    let best = null;
    for (const cpu of cpus) {
      if (!cpuCan(cpu)) continue;
      const mb = mbs.find(m => m.socket === cpu.socket); if (!mb) continue;
      const slots = mb.ramSlots || 4;
      // RAM: gleiche Riegel im Dual-Channel, so wenig wie nötig (RAM gibt es im Zweierpack)
      const ramCost = (r, n) => Math.ceil(n / (r.kit || 1)) * P(r);
      let ram = null, ramN = 2;
      for (const r of rams.filter(r => r.mem === mb.mem)) {
        const n = Math.max(2, Math.ceil(ramGb / r.gb)); if (n > slots || n % 2) continue;
        if (!ram || ramCost(r, n) < ramCost(ram, ramN)) { ram = r; ramN = n; }
      }
      if (!ram) continue;
      const heatNeed = cpu.tdp + (cpu.pwr - cpu.tdp) * 0.5;
      const gpuList = needGpu ? gpus : cpu.igpu ? [null] : gpus.slice(0, 1);
      for (const gpu of gpuList) {
        if (gpu && needGpu && !gpuCan(gpu)) continue;
        const base = P(cpu) + P(mb) + ramCost(ram, ramN) + P(ssd) + P(gpu);
        if (best && base >= best.cost) break;
        const draw = 60 + cpu.pwr + (gpu ? gpu.tdp * 1.1 : 0) + 8 * ramN;
        const psu = psus.find(d => (d.real || d.watt) >= Math.max(draw * 1.2, gpu ? Cat.recPsu(gpu) : 0) && (!gpu || !gpu.pin16 || d.pin16 || (d.pcie8 || 0) >= (gpu.adapter8 || 0)) && (!gpu || gpu.pin16 || (d.pcie8 || 0) >= (gpu.pcie8 == null ? 1 : gpu.pcie8)));
        if (!psu) continue;
        let ok = null, perfFail = false;
        for (const cool of cools.filter(c => c.type !== 'aio' && c.sockets.includes(cpu.socket) && c.cap >= heatNeed * 1.1)) {
          for (const cs of cases.filter(c => (!white || c.color === 'white') && (!gpu || (gpu.len || 0) <= c.gpuMax + 0.0001) && cool.h <= c.coolerMax + 0.0001)) {
            const cost = base + P(psu) + P(cool) + P(cs);
            if (best && cost >= best.cost) continue;
            if (ok && cost >= ok.cost) continue;
            const res = this.refBuildOk(reqs, { cpu, mb, ram, ramN, gpu, psu, cool, cs, ssd });
            if (res === true) ok = { cost, parts: { cpu, mb, ram, ramN, gpu, psu, cool, cs, ssd } };
            else if (res === 'perf') { perfFail = true; break; }
          }
          if (perfFail) break;
        }
        if (ok && (!best || ok.cost < best.cost)) best = ok;
        if (ok && needGpu) break;
      }
    }
    if (best) best.cost = Math.round(best.cost);
    return best;
  },
  // Zusammengesteckter Test-PC aus Katalogteilen (nur zum Prüfen, wird gleich wieder gelöscht)
  refBuildOk(reqs, D, keep) {
    const owner = 'ref', made = [];
    const caseP = PCSim.newPart(D.cs.id, owner); made.push(caseP.uid);
    const pc = PCSim.newPC(caseP.uid, owner, 'Referenz');
    const ins = (slot, id, extra) => { const p = PCSim.newPart(id, owner, extra); PCSim.set(pc, slot, p.uid); p.loc = 'pc:' + pc.uid; made.push(p.uid); return p; };
    let ok = false;
    try {
      ins('mb', D.mb.id);
      const mbP = PCSim.mbPart(pc);
      ins('psu', D.psu.id); ins('cpu', D.cpu.id, { paste: 'fresh', sil: 0.5 }); ins('cooler', D.cool.id);
      const slots = (D.mb.ramSlots || 4) >= 4 ? [1, 3, 0, 2] : [0, 1];
      for (let i = 0; i < D.ramN; i++) ins('ram' + slots[i], D.ram.id);
      if (D.gpu) ins('gpu', D.gpu.id, { sil: 0.5 });
      const osSlot = D.ssd.type === 'm2' ? 'm2_0' : 'drive0';
      const osP = ins(osSlot, D.ssd.id);
      osP.os = { installed: true, viruses: [], driver: 'current', hijack: false, ransom: false };
      mbP.bios.boot = osSlot; mbP.bios.xmp = false;
      for (const f of D.cs.inclFans) ins(f, 'fan_p12');
      PCSim.assemble(pc);
      pc.powerCord = true;
      const perf = PCSim.perf(pc);
      // Leistung (hängt nur an Prozessor, Grafikkarte und RAM): scheitert sie, lohnt kein anderer Kühler/Gehäuse
      let perfOk = true;
      for (const r of reqs) {
        if (r.k === 'ramMin' || r.k === 'ram') perfOk = perfOk && perf.ram.goodGb >= r.gb && (r.k === 'ramMin' || perf.ram.dual);
        else if (r.k === 'fps') perfOk = perfOk && perf.fps(r.game, r.res) >= r.fps;
        else if (r.k === 'mt') perfOk = perfOk && perf.mt >= r.v;
      }
      if (!perfOk && !PCSim.thermals(pc, 1).throttle) ok = 'perf';
      else {
        ok = perfOk && !PCSim.issues(pc).some(i => i.sev >= 3);
        for (const r of reqs) {
          if (!ok) break;
          if (r.k === 'quiet') ok = PCSim.noiseLevel(pc) <= 5.5;
          else if (r.k === 'color') ok = PCSim.caseDef(pc).color === r.v;
        }
      }
    } catch (e) { ok = false; }
    if (keep) { this.s.pcs[pc.uid] = pc; return pc; }   // nur für Tests: PC behalten
    for (const e of PCSim.installed(pc)) delete this.s.parts[e.uid];
    for (const uid of made) delete this.s.parts[uid];
    return ok;
  },
  isNew(d) { return !!d.future && this.s.time.day - d.released <= 6; },
  priceDrop(d) { const m = this.s.market[d.id]; return m && m.f < 0.97 ? Math.round((1 - m.f) * 100) : 0; },
  shopItems(cat) {
    const day = this.s.time.day;
    return Cat.all().filter(d => {
      if (d.legacy) return false;
      if (d.released > day) return false;
      const m = this.s.market[d.id]; if (m && m.off) return false;
      if ((d.supply === 'paint' || d.supply === 'stickers' || d.cat === 'led') && !(typeof Modding !== 'undefined' && Modding.unlocked())) return false;
      if (d.cat === 'furn' && !(typeof Store !== 'undefined' && Store.unlocked())) return false;
      if (cat === 'cmos') return d.cat === 'cmos';
      return d.cat === cat;
    }).sort((a, b) => this.price(a) - this.price(b));
  },
  // Suche im Teile-Express: jedes eingegebene Wort muss im Namen, in der Kategorie oder in den Daten vorkommen
  shopSearch(q) {
    const norm = s => String(s == null ? '' : s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[-_/,()]/g, ' ');
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const extra = d => [
      d.cat === 'storage' ? { m2: 'nvme m.2 m2 ssd', sata: 'sata ssd', hdd: 'hdd festplatte' }[d.type] || '' : '',
      d.color === 'white' ? 'weiss white' : '', d.igpu ? 'igpu grafikeinheit integrierte grafik onboard' : '', d.rgb ? 'rgb beleuchtung' : '',
      d.cat === 'cooler' ? { stock: 'boxed', tower: 'tower luftkuehler', dual: 'tower luftkuehler', aio: 'wasserkuehlung aio' }[d.type] || '' : '',
      d.cat === 'supply' ? 'verbrauchsmaterial' : '', d.cat === 'tool' ? 'werkzeug' : '', d.cat === 'cmos' ? 'kleinteile batterie knopfzelle' : '',
    ].join(' ');
    const seen = new Set(), out = [];
    for (const c of CAT_ORDER.concat(['furn'])) for (const d of this.shopItems(c)) {
      if (seen.has(d.id)) continue; seen.add(d.id);
      const hay = norm([Cat.fullName(d), d.brand, CAT[d.cat] ? CAT[d.cat].name + ' ' + CAT[d.cat].plural : '', d.desc, d.socket, d.mem, d.chipset, d.form, d.gb ? d.gb + 'gb ' + d.gb + ' gb' : '', d.watt ? d.watt + 'w ' + d.watt + ' w' : '', extra(d), Cat.specs(d).map(s => s.join(' ')).join(' ')].join(' '));
      if (words.every(w => hay.includes(w))) out.push(d);
    }
    return out.sort((a, b) => this.price(a) - this.price(b));
  },
  addToCart(id) { const it = this.cart.find(x => x.id === id); if (it) it.n++; else this.cart.push({ id, n: 1 }); },
  removeFromCart(id) { const i = this.cart.findIndex(x => x.id === id); if (i < 0) return; if (--this.cart[i].n <= 0) this.cart.splice(i, 1); },
  shipping(sum) { return { std: sum >= 100 ? 0 : 4.99, exp: 14.99 }; },
  deliveryText(express) {
    if (express) { const e = this.addMin(120); return e.day === this.s.time.day ? 'heute ca. ' + U.clock(e.min) : 'morgen ' + U.clock(e.min); }
    return 'morgen ab 09:00';
  },
  placeOrder(express) {
    if (!this.cart.length) return 'Der Warenkorb ist leer.';
    const sum = U.sum(this.cart, it => this.price(CATALOG[it.id]) * it.n);
    const sh = this.shipping(sum); const total = sum + (express ? sh.exp : sh.std);
    if (this.s.money < total) return 'Nicht genug Geld (' + U.eur(total) + ' nötig). Tipp: Onkel Bernd in der Bank-App fragen.';
    const eta = express ? this.addMin(120) : { day: this.s.time.day + 1, min: 9 * 60 };
    const o = { id: 'o' + (this.s.seq++), items: this.cart.map(x => ({ id: x.id, n: x.n })), eta, delivered: false, express };
    this.s.orders.push(o);
    this.addMoney(-total, 'Teile-Express Bestellung #' + o.id.slice(1));
    this.cart.length = 0;
    Sfx.play('cash');
    UI.toast('Bestellt! Lieferung ' + this.etaText(eta) + '.', 'good');
    Bus.emit('order:placed', o);
    return true;
  },
  deliverOrder(o) {
    o.delivered = true;
    this.spawnCarry('box', { kind: 'parts', orderId: o.id, items: o.items });
    Sfx.play('doorbell');
    UI.toast('📦 Lieferung von Teile-Express in der Lieferzone!', 'info');
  },
  unpackBox(c) {
    const d = c.data;
    if (d.kind === 'pc') {
      const spot = c.spot;
      World.removeCarry(c);
      const job = this.jobById(d.jobId);
      if (job) job.status = 'arrived';
      const nc = this.spawnCarry('pc', { pcUid: d.pcUid }, spot ? spot.id : null);
      if (job && job.extra && !job.extraGiven) {
        job.extraGiven = true;
        for (const id of job.extra) { const p = PCSim.newPart(id, 'job:' + job.id); p.known = true; }
        World.refreshShelf();
        UI.toast('Im Paket lagen auch Teile des Kunden – sie liegen jetzt im Lager.', 'info');
      }
      Sfx.play('tape');
      UI.toast('PC von ' + (job ? job.customer.name : '?') + ' ausgepackt.', 'info');
      Bus.emit('pc:unpacked', nc);
      Story.check();
      return;
    }
    const got = [], furn = [];
    for (const it of d.items) {
      const def = CATALOG[it.id];
      if (def.cat === 'furn') { for (let i = 0; i < it.n; i++) furn.push(def.id); got.push(it.n + '× ' + def.name); continue; }
      if (def.cat === 'supply') { this.s.supplies[def.supply] = (this.s.supplies[def.supply] || 0) + def.uses * it.n; got.push(it.n + '× ' + def.name); continue; }
      if (def.cat === 'tool') { this.s.tools[def.tool] = true; got.push(def.name); continue; }
      const n = it.n * (def.kit || 1);
      for (let i = 0; i < n; i++) { const p = PCSim.newPart(def.id, 'player'); p.known = true; }
      got.push(it.n + '× ' + Cat.fullName(def));
    }
    const boxSpot = c.spot;
    World.removeCarry(c);
    furn.forEach((id, i) => this.spawnCarry('furn', { def: id }, i === 0 && boxSpot ? boxSpot.id : null));
    World.setToolProps(this.s.tools);
    World.refreshShelf();
    Sfx.play('tape');
    UI.toast((furn.length && d.items.every(it => CATALOG[it.id].cat === 'furn') ? 'Ausgepackt – jetzt im Laden auf einen Möbelplatz stellen: ' : furn.length ? 'Eingelagert bzw. ausgepackt: ' : 'Eingelagert: ') + got.join(', '), 'good');
    Bus.emit('box:unpacked', d);
    this.autosave();
  },
  useSupply(k) { this.s.supplies[k] = Math.max(0, (this.s.supplies[k] || 0) - 1); },
  scrapValue(p) { const d = CATALOG[p.def]; return Math.max(1, Math.round(d.basePrice * 0.02)); },
  usedValue(p) { const d = CATALOG[p.def]; const per = d.kit ? d.basePrice / d.kit : d.basePrice; const age = d.legacy ? 0.5 : 1; return Math.round(per * 0.45 * age); },
  defectValue(p) { const d = CATALOG[p.def]; const per = d.kit ? d.basePrice / d.kit : d.basePrice; return Math.max(this.scrapValue(p) + 1, Math.round(per * 0.12 * (d.legacy ? 0.6 : 1))); },
  sellDefect(p) { delete this.s.parts[p.uid]; const v = this.defectValue(p); this.addMoney(v, 'Kleinanzeigen (defekt, für Bastler): ' + Cat.fullName(CATALOG[p.def])); World.refreshShelf(); Sfx.play('cash'); },
  scrapPart(p) { delete this.s.parts[p.uid]; const v = this.scrapValue(p); this.addMoney(v, 'Elektroschrott: ' + Cat.fullName(CATALOG[p.def])); World.refreshShelf(); },
  sellUsed(p) { delete this.s.parts[p.uid]; const v = this.usedValue(p); this.addMoney(v, 'Kleinanzeigen: ' + Cat.fullName(CATALOG[p.def])); World.refreshShelf(); Sfx.play('cash'); },

  // ------------------------------------------------------------ Hilfen für OS
  freshOS() { return { installed: true, viruses: [], driver: 'none', hijack: false, ransom: false }; },
  osSlot(pc) { for (const k of ['m2_0', 'm2_1', 'drive0', 'drive1']) { const p = PCSim.P(PCSim.get(pc, k)); if (p && p.os && p.os.installed) return k; } return null; },
  osOf(pc) { const k = this.osSlot(pc); return k ? PCSim.P(PCSim.get(pc, k)).os : null; },
  makeViruses(n, kinds) {
    const out = [];
    const pool = kinds || U.shuffle(['adware', 'hijacker', 'miner', 'trojan', 'adware']);
    for (let i = 0; i < n; i++) {
      const k = pool[i % pool.length]; const T = VIRUS_TYPES[k];
      if (out.some(v => v.kind === k) && k !== 'adware') continue;
      out.push({ id: U.uid('v'), kind: k, name: U.pick(T.names), proc: T.proc, quick: T.quick, auto: T.auto, active: true, file: 'C:\\Benutzer\\AppData\\' + (k === 'miner' ? 'Local\\svchost_x64_upd.exe' : k === 'trojan' ? 'Roaming\\FensterUpdateHelper.exe' : k === 'hijacker' ? 'Browser\\ext\\gutschein-helfer' : 'Temp\\gewinn' + U.randi(10, 99) + '.exe') });
    }
    return out;
  },

  // ------------------------------------------------------------ Kunden-PCs bauen
  pickDef(cat, pred) { const L = Cat.all().filter(d => d.cat === cat && (!pred || pred(d))); return L.length ? U.pick(L) : null; },
  buildCustomerPC(job, spec) {
    spec = spec || {};
    const owner = 'job:' + job.id;
    const era = spec.era || U.pick(['old', 'mid', 'mid', 'new', 'new']);
    const tier = spec.tier || U.pick(['budget', 'mid', 'mid', 'high']);
    const cpuPick = {
      old: ['cpu_i5_9400f', 'cpu_i7_8700', 'cpu_r5_2600', 'cpu_r5_3600', 'cpu_r7_3700x', 'cpu_i5_10400f'],
      mid: ['cpu_r5_5600', 'cpu_r7_5700x3d', 'cpu_i3_12100f', 'cpu_i5_12400f', 'cpu_i5_10400f'],
      new: tier === 'high' ? ['cpu_r7_9800x3d', 'cpu_i7_14700k', 'cpu_u7_265k', 'cpu_r9_9900x'] : ['cpu_r5_7600', 'cpu_r5_9600x', 'cpu_i5_14400f', 'cpu_i5_14600k', 'cpu_u5_245k', 'cpu_r7_9700x'],
    }[era];
    const cpuD = CATALOG[spec.cpu || U.pick(cpuPick)];
    const sock = cpuD.socket;
    const mbs = Cat.all().filter(d => d.cat === 'mb' && d.socket === sock && !d.future);
    const mbD = CATALOG[spec.mb] || (mbs.find(d => d.legacy && era === 'old') || U.pick(mbs));
    const rams = Cat.all().filter(d => d.cat === 'ram' && d.mem === mbD.mem && !d.future);
    let ramD = CATALOG[spec.ram] || (tier === 'budget' ? rams.sort((a, b) => a.gb - b.gb)[0] : U.pick(rams));
    const ramN = spec.ramN || (tier === 'budget' && era === 'old' && U.chance(0.4) ? 1 : 2);
    const gpuPick = {
      old: ['gpu_gtx1060', 'gpu_gtx1650', 'gpu_rx580', 'gpu_rtx2060'],
      mid: ['gpu_rtx3060', 'gpu_rx6600', 'gpu_rtx2060', 'gpu_rx7600'],
      new: tier === 'high' ? ['gpu_rtx5070', 'gpu_rx9070xt', 'gpu_rtx5070ti', 'gpu_rx9070'] : ['gpu_rtx4060', 'gpu_rtx5060', 'gpu_rx7600', 'gpu_rx9060xt', 'gpu_b580', 'gpu_rtx5060ti'],
    }[era];
    const gpuD = spec.noGpu ? null : CATALOG[spec.gpu || U.pick(gpuPick)];
    const draw = 60 + cpuD.pwr + (gpuD ? gpuD.tdp * 1.1 : 0);
    const psus = Cat.all().filter(d => d.cat === 'psu' && (d.real || d.watt) >= draw * 1.15 && !d.future).sort((a, b) => a.watt - b.watt);
    const psuD = CATALOG[spec.psu] || psus[Math.min(psus.length - 1, U.randi(0, 1))] || CATALOG.psu_rm850x;
    const heatNeed = cpuD.tdp + (cpuD.pwr - cpuD.tdp) * 0.5;
    let coolD = CATALOG[spec.cooler];
    if (!coolD) {
      const stock = cpuD.brand === 'amd' ? CATALOG.cool_wraith : (sock === 'LGA1151' || sock === 'LGA1200') ? CATALOG.cool_intel_old : CATALOG.cool_laminar;
      const useStock = (tier === 'budget' || era === 'old') && stock.sockets.includes(sock) && stock.cap >= heatNeed * 1.05;
      if (useStock) coolD = stock;
      else if (era === 'new' && tier === 'high' && U.chance(0.3) && CATALOG.cool_lf3_360.sockets.includes(sock)) coolD = CATALOG.cool_lf3_360;
      else {
        const towers = ['cool_af36', 'cool_pr3', 'cool_pa120', 'cool_hyper212', 'cool_nhd15g2'].map(i => CATALOG[i]).filter(c => c.sockets.includes(sock) && c.cap >= heatNeed * 1.1);
        coolD = towers.length ? U.pick(towers) : CATALOG.cool_pa120;
      }
    }
    const caseD = CATALOG[spec.case] || CATALOG[U.pick(['case_vs4', 'case_popair', 'case_4000d', 'case_4000d_w', 'case_h5flow', 'case_500dx', 'case_lancool216'].filter(id => !(era === 'new' && id === 'case_vs4')))];
    if (coolD.type === 'aio' && (caseD.rad || 0) < coolD.rad) coolD = (caseD.rad || 0) >= 240 ? CATALOG.cool_lf3_240 : CATALOG.cool_pa120;
    // Kühler muss in die Gehäusehöhe passen
    if (coolD.type !== 'aio' && coolD.h > (caseD.coolerMax || 1) + 0.0001) {
      const fit = ['cool_pr3', 'cool_af36', 'cool_pa120', 'cool_hyper212', 'cool_nhd15g2'].map(i => CATALOG[i]).filter(c => c.sockets.includes(sock) && c.cap >= heatNeed * 1.05 && c.h <= caseD.coolerMax + 0.0001);
      const stockC = cpuD.brand === 'amd' ? CATALOG.cool_wraith : (sock === 'LGA1151' || sock === 'LGA1200') ? CATALOG.cool_intel_old : CATALOG.cool_laminar;
      coolD = fit.length ? U.pick(fit) : stockC;
    }
    const caseP = PCSim.newPart(caseD.id, owner, { dust: U.rand(0.05, 0.35) });
    const pc = PCSim.newPC(caseP.uid, owner, 'PC von ' + job.customer.name);
    const ins = (slot, defId, extra) => { const p = PCSim.newPart(defId, owner, extra); PCSim.set(pc, slot, p.uid); p.loc = 'pc:' + pc.uid; return p; };
    ins('mb', mbD.id);
    const mbP = PCSim.mbPart(pc);
    ins('psu', psuD.id, { dust: U.rand(0.05, 0.3) });
    ins('cpu', cpuD.id, { paste: 'fresh' });
    ins('cooler', coolD.id, { dust: U.rand(0.05, 0.35) });
    const ramSlots = mbD.ramSlots >= 4 ? (ramN === 1 ? [1] : [1, 3]) : (ramN === 1 ? [0] : [0, 1]);
    for (const i of ramSlots) ins('ram' + i, ramD.id);
    if (gpuD) ins('gpu', gpuD.id, { dust: U.rand(0.05, 0.35) });
    {
      const cp = PCSim.P(PCSim.get(pc, 'cpu')), gp = PCSim.P(PCSim.get(pc, 'gpu'));
      if (spec.silMin) for (const q of [cp, gp]) if (q) q.sil = spec.silMin + (1 - spec.silMin) * PCSim.sil(q);
      if (spec.silCpu != null && cp) cp.sil = spec.silCpu;
      if (spec.silGpu != null && gp) gp.sil = spec.silGpu;
    }
    { const bat = PCSim.P(PCSim.get(pc, 'cmos')); if (bat) bat.charge = U.rand(0.3, 1); }
    // Laufwerke
    let osSlot;
    if (era === 'old') {
      const hdd = ins('drive0', U.pick(['st_hdd_500_old', 'st_hdd_1tb']));
      osSlot = 'drive0';
      if (U.chance(0.4)) { ins('drive1', 'st_850evo_250'); }
    } else if (era === 'mid') {
      if (U.chance(0.5)) { ins('drive0', U.pick(['st_sata_500', 'st_sata_1tb'])); osSlot = 'drive0'; if (U.chance(0.4)) ins('drive1', 'st_hdd_1tb'); }
      else { ins('m2_0', U.pick(['st_nv3_1tb', 'st_sn850x_1tb'])); osSlot = 'm2_0'; }
    } else { ins('m2_0', U.pick(['st_nv3_1tb', 'st_sn850x_1tb', 'st_990pro_2tb'])); osSlot = 'm2_0'; if (U.chance(0.3)) ins('drive0', 'st_hdd_2tb'); }
    if (spec.osSlot === 'hdd' && !PCSim.get(pc, 'drive0')) { ins('drive0', 'st_hdd_1tb'); }
    const osP = PCSim.P(PCSim.get(pc, osSlot));
    osP.os = { installed: true, viruses: [], driver: spec.driver || (gpuD ? (U.chance(0.7) ? 'current' : 'old') : 'current'), hijack: false, ransom: false };
    osP.data = true;
    mbP.bios.boot = osSlot;
    mbP.bios.xmp = spec.xmp != null ? spec.xmp : U.chance(0.4);
    // Gehäuselüfter
    const fanDef = era === 'old' ? 'fan_stock' : U.pick(['fan_stock', 'fan_p12', 'fan_p12', 'fan_sw4']);
    for (const f of caseD.inclFans) ins(f, fanDef, { dust: U.rand(0.05, 0.35) });
    PCSim.assemble(pc);
    pc.powerCord = false;
    if (spec.coolDust != null) PCSim.P(PCSim.get(pc, 'cooler')).dust = spec.coolDust;
    this.s.pcs[pc.uid] = pc;
    return pc;
  },
  discardPC(uid) {
    const pc = this.s.pcs[uid]; if (!pc) return;
    for (const e of PCSim.installed(pc)) delete this.s.parts[e.uid];
    delete this.s.parts[pc.caseUid];
    delete this.s.pcs[uid];
  },
  // Plattformen, die sich übertakten lassen
  ocPlatform() {
    return U.pick([
      { cpu: 'cpu_r7_9700x', mb: 'mb_b650_tomahawk' }, { cpu: 'cpu_r5_9600x', mb: 'mb_b650_tomahawk' }, { cpu: 'cpu_r5_7600', mb: 'mb_b650m_hdv' },
      { cpu: 'cpu_r7_9800x3d', mb: 'mb_x870e_strix' }, { cpu: 'cpu_r9_9900x', mb: 'mb_b650_tomahawk' },
      { cpu: 'cpu_i5_14600k', mb: 'mb_z790_tomahawk' }, { cpu: 'cpu_i7_14700k', mb: 'mb_z790_tomahawk' }, { cpu: 'cpu_u7_265k', mb: 'mb_z890_strix' },
    ]);
  },
  makeUnstableOc(pc) {
    const mb = PCSim.mbPart(pc), cpu = PCSim.P(PCSim.get(pc, 'cpu'));
    if (!mb || !cpu || !PCSim.ocSupport(pc).ok) return;
    const o = PCSim.ocDefaults(mb);
    const s = PCSim.sil(cpu), stock = PCSim.stockClock(CATALOG[cpu.def]);
    o.on = true; o.v = U.pick([1.3, 1.32, 1.35]);
    const head = 1 + 4 * s + 30 * (o.v - OC.vStock) * (0.6 + 0.8 * s);
    o.ghz = Math.round(stock * (1 + head / 100) * 1.03 * 10) / 10;
    let co = PCSim.cpuOc(pc), guard = 0;
    while (co.state !== 'unstable' && guard++ < 12) { o.ghz = Math.round((o.ghz + (co.state === 'nopost' ? -0.1 : 0.1)) * 10) / 10; co = PCSim.cpuOc(pc); }
    mb.bios.saved = true;
    const g = PCSim.D(PCSim.get(pc, 'gpu'));
    if (g && U.chance(0.4)) { const os = this.osOf(pc); if (os) { os.driver = 'current'; os.gpuOc = { core: 280, mem: 1800, pl: PCSim.gpuPlMax(g), fan: 'auto' }; } }
  },
  // Übertakt-Auftrag: Kunden-PC wird schon beim Angebot erzeugt, damit die Zielwerte stimmen
  makeOcJob(job, variant, hello) {
    const plat = this.ocPlatform();
    const spec = { era: 'new', tier: U.pick(['mid', 'high']), cpu: plat.cpu, mb: plat.mb, gpu: U.pick(['gpu_rtx5060ti', 'gpu_rtx5070', 'gpu_rx9070', 'gpu_rx9070xt', 'gpu_rtx5070ti', 'gpu_b580', 'gpu_rx9060xt']), driver: 'current', silMin: variant === 'cpu' ? 0.4 : 0.25 };
    if (variant !== 'gpu') spec.xmp = true;
    if (variant === 'quiet') spec.coolDust = U.rand(0.3, 0.5);
    const pc = this.buildCustomerPC(job, spec);
    job.pcUid = pc.uid; job.prebuilt = true;
    let perf = PCSim.perf(pc), th = PCSim.thermals(pc, 1);
    if (variant === 'quiet' && th.cpuT < 64) { PCSim.P(PCSim.get(pc, 'cooler')).dust = 0.6; perf = PCSim.perf(pc); th = PCSim.thermals(pc, 1); if (th.cpuT < 64) { variant = 'cpu'; const cp = PCSim.P(PCSim.get(pc, 'cpu')); cp.sil = 0.4 + 0.6 * PCSim.sil(cp); perf = PCSim.perf(pc); } }
    const reqs = [];
    if (variant === 'gpu') {
      const res = perf.gD.perf >= 80 ? 2160 : 1440;
      const base = perf.fps('neon', res), target = Math.ceil(base * (1 + U.pick([0.05, 0.06, 0.07])));
      reqs.push({ k: 'fps', game: 'neon', res, fps: target, text: 'Neonstadt 2099 in ' + RES[res].label + ': mindestens ' + target + ' FPS (jetzt ' + base + ')' });
      reqs.push({ k: 'gtemp', v: 84, text: 'Grafikkarte unter Last höchstens 84 °C' });
      job.title = 'Grafikkarte übertakten';
      job.text = hello + 'ich will mehr FPS aus meiner ' + Cat.fullName(perf.gD) + ' rausholen. Ein bisschen übertakten, aber bitte stabil – kein Absturz mitten im Match!';
      job.pay.labor = 70 + U.randi(0, 20); job.diff = 2;
    } else if (variant === 'cpu') {
      const base = perf.mt, target = Math.ceil(base * 1.05);
      reqs.push({ k: 'mt', v: target, text: 'Multi-Core-Leistung mindestens ' + target + ' (jetzt ' + base + ')' });
      reqs.push({ k: 'temp', v: 90, text: 'CPU unter Last höchstens 90 °C' });
      reqs.push({ k: 'safeV', text: 'CPU-Spannung höchstens 1,40 V' });
      job.title = 'Prozessor übertakten';
      job.text = hello + 'mein ' + Cat.fullName(perf.cpuD) + ' soll beim Rendern und Streamen schneller werden. Übertakte ihn bitte – aber so, dass er lange hält.';
      job.pay.labor = 90 + U.randi(0, 25); job.diff = 3;
    } else {
      const tT = th.cpuT - 8, tM = Math.floor(perf.mt * 0.98);
      reqs.push({ k: 'temp', v: tT, text: 'CPU unter Last höchstens ' + tT + ' °C (jetzt ' + th.cpuT + ' °C)' });
      reqs.push({ k: 'mt', v: tM, text: 'Leistung bleibt erhalten (Multi-Core mindestens ' + tM + ')' });
      reqs.push({ k: 'safeV', text: 'CPU-Spannung höchstens 1,40 V' });
      job.title = 'Kühler & leiser machen';
      job.text = hello + 'mein PC wird beim Arbeiten heiß und laut. Kann man das leiser hinkriegen, ohne dass er langsamer wird? Ich habe von „Undervolting“ gehört.';
      job.pay.labor = 75 + U.randi(0, 20); job.diff = 2;
    }
    reqs.push({ k: 'stable', text: 'Stabil: Stresstest nach der letzten Änderung bestanden' });
    job.reqs = reqs;
    job.orig = this.snapshot(pc);
  },
  lenaJob() {
    const cust = Object.assign({}, CUSTOMERS.find(c => c.id === 'lena'));
    const job = { id: 'j' + (this.s.seq++), type: 'oc', customer: cust, day: this.s.time.day, status: 'offer', faults: [], reqs: [], pay: { labor: 180 }, diff: 3, story: true, tut: 'oc', etaNow: true, title: 'Mehr FPS für den Stream' };
    const pc = this.buildCustomerPC(job, { era: 'new', tier: 'high', cpu: 'cpu_r7_9700x', mb: 'mb_b650_tomahawk', ram: 'ram_ddr5_6000_16', gpu: 'gpu_rtx5070ti', psu: 'psu_rm850x', cooler: 'cool_wraith', case: 'case_lancool216', xmp: false, driver: 'current', silCpu: 0.6, silGpu: 0.65, coolDust: 0.2 });
    job.pcUid = pc.uid; job.prebuilt = true;
    const perf = PCSim.perf(pc);
    const bF = perf.fps('neon', 1440), bM = perf.mt;
    const tF = Math.ceil(bF * 1.075), tM = Math.max(bM + 1, Math.ceil(bM * 1.1));
    job.reqs = [
      { k: 'fps', game: 'neon', res: 1440, fps: tF, text: 'Neonstadt 2099 in 1440p: mindestens ' + tF + ' FPS (jetzt ' + bF + ')' },
      { k: 'mt', v: tM, text: 'Multi-Core-Leistung mindestens ' + tM + ' (jetzt ' + bM + ') – fürs Streamen' },
      { k: 'temp', v: 85, text: 'CPU unter Last höchstens 85 °C' },
      { k: 'safeV', text: 'CPU-Spannung höchstens 1,40 V' },
      { k: 'stable', text: 'Stabil: Stresstest nach der letzten Änderung bestanden' },
    ];
    job.text = 'Hey! Ich will in Neonstadt 2099 mehr FPS, und beim Streamen soll die CPU nicht mehr schwitzen. Übertakte bitte Grafikkarte und Prozessor – aber stabil, ein Absturz live vor 2.000 Leuten wäre peinlich 😅';
    job.orig = this.snapshot(pc);
    return job;
  },
  makeModJob(job, hello) {
    const variant = U.pick(['paint', 'rgb', 'full', 'full']);
    const caseId = U.pick(['case_lancool216', 'case_4000d', 'case_4000d_w', 'case_h5flow', 'case_500dx', 'case_popair']);
    const pc = this.buildCustomerPC(job, { era: 'new', tier: U.pick(['mid', 'high']), case: caseId, driver: 'current' });
    job.pcUid = pc.uid; job.prebuilt = true;
    const reqs = [];
    const c1 = U.pick(PAINT_COLORS).n; let c2 = U.pick(PAINT_COLORS).n; if (c2 === c1) c2 = 'Schwarz';
    if (variant !== 'rgb') {
      const regs = U.shuffle(['front', 'top', 'side', 'frame']).slice(0, U.randi(1, 3));
      const fin = U.chance(0.35) ? U.pick(['metallic', 'matt']) : null;
      regs.forEach((rg, i) => reqs.push({ k: 'paint', region: rg, color: i === 0 ? c1 : (U.chance(0.5) ? c1 : c2), finish: fin, text: PAINT_REGIONS[rg] + ' in ' + (i === 0 ? c1 : '') + (fin ? ' (' + FINISHES[fin].n + ')' : '') }));
      reqs.forEach(r => { r.text = PAINT_REGIONS[r.region] + ' in ' + r.color + (r.finish ? ' (' + FINISHES[r.finish].n + ')' : ''); });
      const st = U.pick(Object.keys(STICKERS));
      reqs.push({ k: 'sticker', d: st, text: 'Sticker „' + STICKERS[st] + '“' });
    }
    if (variant !== 'paint') {
      const nf = CATALOG[caseId].inclFans.length;
      const n = Math.min(nf, U.randi(2, 3));
      reqs.push({ k: 'rgbFans', n, text: n + ' RGB-Lüfter angeschlossen' });
      if (U.chance(0.5)) reqs.push({ k: 'led', text: 'LED-Streifen im Gehäuse' });
      reqs.push({ k: 'rgbColor', color: variant === 'full' ? c1 : U.pick(PAINT_COLORS).n, text: '' });
      const rc = reqs[reqs.length - 1]; rc.text = 'Beleuchtung dauerhaft in ' + rc.color + ' (Lichtwerk: statisch)';
    }
    job.reqs = reqs;
    job.title = { paint: 'Gehäuse lackieren & bekleben', rgb: 'RGB-Beleuchtung einbauen', full: 'Komplettes Modding' }[variant];
    job.text = hello + { paint: 'mein PC sieht aus wie ein Kühlschrank. Bitte lackieren und einen coolen Sticker drauf!', rgb: 'ich will, dass mein PC leuchtet! RGB-Lüfter rein und alles in einer Farbe, bitte.', full: 'ich will den schönsten PC der Stadt: neue Farbe, Sticker und passende Beleuchtung.' }[variant];
    job.pay.labor = 50 + reqs.length * 18 + U.randi(0, 15); job.diff = variant === 'full' ? 3 : 2;
    job.orig = this.snapshot(pc);
  },
  jonasJob() {
    const cust = { id: 'jonas', name: 'Jonas Becker', color: '#2c8c99', persona: 'gamer' };
    const job = { id: 'j' + (this.s.seq++), type: 'mod', customer: cust, day: this.s.time.day, status: 'offer', faults: [], reqs: [], pay: { labor: 140 }, diff: 2, story: true, tut: 'mod', etaNow: true, title: 'Mein Gehäuse soll endlich gut aussehen', extra: ['fan_sl120', 'fan_sl120', 'fan_sl120'] };
    const pc = this.buildCustomerPC(job, { era: 'new', tier: 'mid', case: 'case_lancool216', driver: 'current' });
    job.pcUid = pc.uid; job.prebuilt = true;
    job.reqs = [
      { k: 'paint', region: 'front', color: 'Rot', finish: 'glanz', text: 'Front in Rot (glänzend)' },
      { k: 'paint', region: 'top', color: 'Rot', finish: 'glanz', text: 'Deckel in Rot (glänzend)' },
      { k: 'sticker', d: 'flames', text: 'Sticker „Flammen“' },
      { k: 'rgbFans', n: 3, text: '3 RGB-Lüfter angeschlossen' },
      { k: 'rgbColor', color: 'Rot', text: 'Beleuchtung dauerhaft in Rot (Lichtwerk: statisch)' },
    ];
    job.text = 'Moin! Mein Gehäuse ist hässlich wie die Nacht. Front und Deckel in Rot glänzend, Flammen-Sticker drauf und die drei RGB-Lüfter rein, die ich gekauft habe (liegen im Paket). Und alles soll rot leuchten!';
    job.orig = this.snapshot(pc);
    return job;
  },
  stableOk(pc) {
    const co = PCSim.cpuOc(pc), go = PCSim.gpuOc(pc);
    if (!(co.state === 'stock' || co.state === 'stable') || !(go.state === 'stock' || go.state === 'stable')) return { ok: false, why: 'Übertaktung ist instabil' };
    const t = pc.lastTest;
    if (!t || !t.ok) return { ok: false, why: 'Stresstest noch nicht bestanden' };
    if (t.sig !== PCSim.ocSig(pc)) return { ok: false, why: 'nach der letzten Änderung noch nicht getestet' };
    return { ok: true };
  },

  // ------------------------------------------------------------ Aufträge
  faultParts(j) { return (j.faults || []).map(f => FAULTS[f] && FAULTS[f].part).filter(Boolean); },
  jobById(id) { return this.s.jobs.find(j => j.id === id) || this.s.offers.find(j => j.id === id) || null; },
  activeJobs() { return this.s.jobs.filter(j => ['accepted', 'incoming', 'arrived'].includes(j.status)); },
  maxActive() { return 3; },
  rating() { const r = this.s.reviews; if (!r.length) return 0; const last = r.slice(-25); return U.sum(last, x => x.stars) / last.length; },
  storyAllows(what) { return Story.allowsJobs(); },
  customerFor(prefId) {
    if (prefId) return Object.assign({}, CUSTOMERS.find(c => c.id === prefId));
    if (U.chance(0.45)) { const c = U.pick(CUSTOMERS.filter(c => c.id !== 'heinz')); return Object.assign({}, c); }
    return { id: 'r' + U.randi(1000, 9999), name: U.pick(FIRST) + ' ' + U.pick(LAST), color: U.pick(AV_COLORS), persona: U.pick(['normal', 'normal', 'gamer', 'student', 'business']) };
  },
  level() { return Math.min(5, 1 + Math.floor(this.s.stats.done / 4)); },
  refreshOffers() {
    const s = this.s;
    for (const o of s.offers) if (!o.story && s.time.day - o.day >= 3 && o.prebuilt) this.discardPC(o.pcUid);
    s.offers = s.offers.filter(o => o.story || s.time.day - o.day < 3);
    const want = Math.min(6, s.offers.length + U.randi(2, 3));
    let guard = 0;
    while (s.offers.length < want && guard++ < 14) {
      const j = this.genJob();
      if (!j) continue;
      if (guard < 10 && s.offers.filter(o => o.type === j.type).length >= 1 && s.offers.length < 4) continue;
      s.offers.push(j);
    }
  },
  genJob(forced) {
    const lvl = this.level();
    const types = forced ? [forced] : [
      ['repair', 5], ['virus', 3], ['upgrade', lvl >= 2 ? 3 : 1], ['clean', 2], ['build', lvl >= 2 ? 3 : 1], ['oc', Story.ocJobsOpen() ? 4 : 0], ['mod', Story.flag('jonasDone') ? 4 : 0],
    ];
    const type = forced || U.weighted(types, t => t[1])[0];
    const cust = this.customerFor((type === 'build' || type === 'oc' || type === 'mod') && U.chance(0.4) ? U.pick(['lena', 'kevin', 'tom', 'mia']) : null);
    const job = { id: 'j' + (this.s.seq++), type, customer: cust, day: this.s.time.day, status: 'offer', faults: [], reqs: [], pay: {}, diff: 1, story: false };
    const persona = cust.persona;
    const hello = { senior: 'Guten Tag, ', picky: 'Sehr geehrte Werkstatt, ', teen: 'yo, ', business: 'Hallo, ', gamer: 'Hey! ', student: 'Hi, ', normal: 'Hallo, ' }[persona] || 'Hallo, ';
    // Begrüßung vor ganzen Sätzen (Fehlerbeschreibungen beginnen groß)
    const helloS = { senior: 'Guten Tag! ', picky: 'Guten Tag. ', teen: 'Yo! ', business: 'Hallo! ', gamer: 'Hey! ', student: 'Hi! ', normal: 'Hallo! ' }[persona] || 'Hallo! ';
    if (type === 'repair') {
      const pool = ['psu_dead', 'psu_switch', 'fpanel', 'ram_loose', 'gpu_power', 'cpufan_cable', 'cmos', 'sata_loose'];
      if (lvl >= 2) pool.push('ram_dead', 'gpu_dead', 'paste_dry', 'cpufan_dead', 'psu_weak', 'gpu_artifact');
      if (lvl >= 3) pool.push('mb_dead', 'drive_failing');
      if (this.s.story.ch >= 3 && !Story.ocOff) pool.push('oc_unstable', 'oc_unstable');
      const n = lvl >= 3 && U.chance(0.35) ? 2 : 1;
      const picks = [];
      while (picks.length < n) { const f = U.pick(pool); if (!picks.includes(f)) picks.push(f); }
      job.faults = picks;
      if (picks.includes('oc_unstable')) { const plat = this.ocPlatform(); job.spec = { era: 'new', tier: 'mid', cpu: plat.cpu, mb: plat.mb }; }
      else if (picks.includes('sata_loose')) job.spec = { era: 'old' };
      else if (picks.includes('drive_failing')) job.spec = { era: U.pick(['old', 'new']) };
      else if (picks.includes('gpu_power') || picks.includes('gpu_dead') || picks.includes('gpu_artifact')) job.spec = { era: U.pick(['mid', 'new']) };
      const explicit = picks.length === 1 && FAULTS[picks[0]].explicit && U.chance(0.4);
      job.explicit = explicit;
      job.title = explicit ? FAULTS[picks[0]].title + ' – bitte beheben' : U.pick(['PC startet nicht richtig', 'Mein Rechner spinnt', 'Hilfe, Computer kaputt!', 'Problem mit dem PC']);
      const symOf = f => f === 'drive_failing' ? FAULTS[f].sym[job.spec && job.spec.era === 'old' ? 0 : 1] : U.pick(FAULTS[f].sym);
      job.text = helloS + (explicit ? FAULTS[picks[0]].explicit : picks.map(symOf).join(' Außerdem: '));
      job.diff = Math.max(...picks.map(f => FAULTS[f].diff));
      job.pay.labor = 35 + job.diff * 30 + (n - 1) * 25 + U.randi(0, 15);
    } else if (type === 'virus') {
      job.faults = ['viruses']; job.virusN = U.randi(1, Math.min(4, 1 + lvl));
      if (U.chance(0.35)) job.faults.push('driver');
      job.title = 'Viren & Werbung entfernen';
      job.text = helloS + U.pick(FAULTS.viruses.sym) + (persona === 'senior' ? ' Ich habe nur auf „Gewinn abholen“ geklickt!' : '') + (job.faults.includes('driver') ? ' Außerdem: ' + FAULTS.driver.sym[0] : '');
      job.diff = job.virusN > 2 ? 2 : 1;
      job.pay.labor = 40 + job.virusN * 15;
    } else if (type === 'clean') {
      job.faults = ['dust']; if (U.chance(0.5)) job.faults.push('paste_dry');
      job.title = 'PC laut & heiß';
      job.text = helloS + (U.chance(0.5) ? FAULTS.dust.explicit : U.pick(FAULTS.dust.sym)) + (job.faults.includes('paste_dry') ? ' Außerdem: ' + FAULTS.paste_dry.sym[0] : '');
      job.diff = job.faults.length; job.pay.labor = 40 + job.faults.length * 25;
    } else if (type === 'upgrade') {
      const k = U.pick(['ram', 'ssd', 'gpu']);
      if (k === 'ram') {
        const target = U.pick([16, 32]);
        job.reqs = [{ k: 'ram', gb: target, text: 'Arbeitsspeicher: mindestens ' + target + ' GB im Dual-Channel' }];
        job.spec = { tier: 'budget', ramN: target === 16 ? 1 : 2 };
        job.title = 'RAM aufrüsten auf ' + target + ' GB'; job.text = hello + 'mein PC ist zu langsam, wenn viele Programme offen sind. Bitte den Arbeitsspeicher auf ' + target + ' GB aufrüsten.';
        job.pay.labor = 35;
      } else if (k === 'ssd') {
        job.reqs = [{ k: 'ssd', text: 'System von der Festplatte auf eine SSD umziehen – Daten behalten!' }];
        job.spec = { era: 'old', tier: 'budget' };
        job.title = 'SSD statt Festplatte'; job.text = hello + 'der Rechner braucht ewig zum Starten. Ich habe gehört, eine SSD hilft. Bitte alles übernehmen, meine Dateien sind wichtig!';
        job.pay.labor = 60; job.diff = 2;
      } else {
        const game = U.pick(['neon', 'drachen']); const res = U.pick([1080, 1440]); const fps = 60;
        const budget = Math.ceil((res === 1440 ? U.pick([600, 700, 850]) : U.pick([350, 450])) * this.mode().upBudget / 50) * 50;
        job.reqs = [{ k: 'fps', game, res, fps, text: GAMES[game].name + ' in ' + RES[res].label + ' mit mindestens ' + fps + ' FPS' }, { k: 'budget', v: budget, text: 'Teile insgesamt höchstens ' + U.eur(budget) }];
        job.spec = { era: U.pick(['mid', 'new']), tier: 'budget' };
        job.title = 'Neue Grafikkarte'; job.text = hello + 'ich will endlich ' + GAMES[game].name + ' flüssig spielen. Bitte eine passende Grafikkarte einbauen. Mein Budget für Teile: ' + U.eur(budget) + '.';
        job.pay.labor = 45; job.diff = 2; job.budget = budget;
      }
    } else if (type === 'build') {
      const prof = U.weighted([['office', 2], ['g1080', 3], ['g1440', lvl >= 2 ? 3 : 1], ['g4k', lvl >= 3 ? 1 : 0], ['work', lvl >= 3 ? 1 : 0]], x => x[1])[0];
      const P = {
        office: { budget: U.pick([600, 700]), reqs: [{ k: 'ramMin', gb: 16, text: 'Mindestens 16 GB RAM' }, { k: 'ssd', gb: 500, text: 'SSD mit mindestens 500 GB' }, { k: 'quiet', text: 'Schön leise' }], title: 'Leiser Büro-PC' },
        g1080: { budget: U.pick([1000, 1100, 1200]), reqs: [{ k: 'fps', game: 'neon', res: 1080, fps: 60, text: 'Neonstadt 2099 in 1080p mit 60 FPS' }, { k: 'fps', game: 'pixel', res: 1080, fps: 144, text: 'Pixel Royale mit 144 FPS' }, { k: 'ramMin', gb: 16, text: 'Mindestens 16 GB RAM' }], title: 'Gaming-PC für 1080p' },
        g1440: { budget: U.pick([1600, 1800, 2000]), reqs: [{ k: 'fps', game: 'neon', res: 1440, fps: 60, text: 'Neonstadt 2099 in 1440p mit 60 FPS' }, { k: 'ramMin', gb: 32, text: '32 GB RAM' }, { k: 'ssd', gb: 1000, text: 'Mindestens 1 TB SSD' }], title: 'Gaming-PC für 1440p' },
        g4k: { budget: U.pick([3200, 3600]), reqs: [{ k: 'fps', game: 'neon', res: 2160, fps: 60, text: 'Neonstadt 2099 in 4K mit 60 FPS' }, { k: 'ramMin', gb: 32, text: '32 GB RAM' }, { k: 'ssd', gb: 2000, text: '2 TB SSD' }], title: '4K-Monster' },
        work: { budget: U.pick([2400, 2800]), reqs: [{ k: 'mt', v: 140, text: 'Viele Kerne zum Rendern (Multi-Core-Leistung hoch)' }, { k: 'ramMin', gb: 64, text: '64 GB RAM' }, { k: 'ssd', gb: 2000, text: '2 TB SSD' }], title: 'Workstation zum Rendern' },
      }[prof];
      job.reqs = P.reqs.slice();
      if (U.chance(0.35)) job.reqs.push({ k: 'color', v: 'white', text: 'Weißes Gehäuse' });
      job.title = P.title; job.diff = prof === 'office' ? 1 : prof === 'g1080' ? 2 : 3;
      job.pay.budget = P.budget;
      job.text = hello + { office: 'ich brauche einen zuverlässigen PC fürs Büro. Leise soll er sein!', g1080: 'ich will zocken! Mein Budget sind ' + U.eur(P.budget) + ' für den ganzen PC inklusive deiner Arbeit.', g1440: 'Ich suche einen richtig guten Gaming-PC für meinen neuen 1440p-Monitor. ' + U.eur(P.budget) + ' sind drin.', g4k: 'Geld spielt keine Rolle (fast). Ich will alles auf Ultra in 4K.', work: 'für 3D-Rendering brauche ich viele Kerne und viel RAM.' }[prof] + ' Fenster und Treiber bitte gleich installieren.';
      job.reqs.push({ k: 'os', text: 'Fenster 11 und Grafiktreiber installiert' });
    } else if (type === 'oc') {
      this.makeOcJob(job, U.pick(['gpu', 'gpu', 'cpu', 'quiet']), hello);
    } else if (type === 'mod') {
      this.makeModJob(job, hello);
    }
    return this.priceJob(job);
  },
  acceptJob(id) {
    const s = this.s;
    const j = s.offers.find(x => x.id === id); if (!j) return 'Anfrage nicht gefunden.';
    this.priceJob(j);
    if (this.activeJobs().filter(x => x.source !== 'store').length >= this.maxActive()) return 'Du hast schon ' + this.maxActive() + ' offene Aufträge. Erledige erst einen.';
    s.offers = s.offers.filter(x => x !== j);
    s.jobs.push(j);
    j.acceptDay = s.time.day;
    if (j.type === 'build') { j.status = 'accepted'; }
    else if (j.prebuilt && this.s.pcs[j.pcUid]) {
      j.status = 'incoming';
      j.eta = j.etaNow ? this.addMin(1) : this.addMin(U.randi(60, 140));
    }
    else {
      const pc = this.buildCustomerPC(j, j.spec);
      j.pcUid = pc.uid;
      const applied = [];
      for (const f of j.faults) {
        const F = FAULTS[f];
        if (F.need && !F.need(pc)) continue;
        if (f === 'psu_weak') this.makePsuWeak(pc, j); else F.apply(pc, j);
        applied.push(f);
      }
      if (!applied.length && j.type !== 'upgrade') { FAULTS.ram_loose.apply(pc, j); applied.push('ram_loose'); j.text += ' Außerdem bleibt der Bildschirm schwarz und er piept dreimal – vielleicht der Arbeitsspeicher?'; }
      j.faults = applied;
      j.orig = this.snapshot(pc);
      j.status = 'incoming';
      j.eta = this.addMin(U.randi(60, 140));
      if (j.story && j.etaNow) j.eta = this.addMin(1);
    }
    Sfx.play('ui');
    UI.toast(j.type === 'build' ? 'Auftrag angenommen: ' + j.title + '. Teile bestellen und loslegen!' : 'Auftrag angenommen. Der PC kommt ' + this.etaText(j.eta) + '.', 'good');
    Bus.emit('job:accepted', j);
    this.autosave();
    return true;
  },
  makePsuWeak(pc, job) {
    // Kunde hat selbst eine starke Karte eingebaut, Netzteil ist zu schwach
    const g = PCSim.P(PCSim.get(pc, 'gpu'));
    const strong = U.pick(['gpu_rtx5070', 'gpu_rx9070xt', 'gpu_rtx5070ti']);
    if (g) { delete this.s.parts[g.uid]; PCSim.set(pc, 'gpu', null); }
    const ng = PCSim.newPart(strong, 'job:' + job.id); PCSim.set(pc, 'gpu', ng.uid); ng.loc = 'pc:' + pc.uid;
    const old = PCSim.P(pc.slots.psu); delete this.s.parts[old.uid];
    const np = PCSim.newPart(U.pick(['psu_noname400', 'psu_cx450_old', 'psu_sp10_450']), 'job:' + job.id); pc.slots.psu = np.uid; np.loc = 'pc:' + pc.uid;
    PCSim.assemble(pc);
    if (!PCSim.cable(pc, 'gpuPwr')) pc.cables.gpuPwr = true;
    const o = this.osOf(pc); if (o) o.driver = 'current';
  },
  declineJob(id) {
    const j = this.s.offers.find(x => x.id === id);
    if (j && j.story && j.tut) { UI.toast('Diesen Auftrag möchtest du nicht ablehnen – er gehört zur Geschichte.', 'info'); return; }
    this.s.offers = this.s.offers.filter(x => x.id !== id);
    if (j && j.prebuilt) this.discardPC(j.pcUid);
  },
  // Angenommenen Auftrag abbrechen: keine Bewertung, kein Lohn. Kunden-PCs gehen zurück (eigene,
  // schon eingebaute Teile werden erstattet), ein angefangener Wunsch-PC gehört danach dem Spieler.
  canCancel(j) {
    if (!j || j.status === 'done') return 'Auftrag nicht gefunden.';
    if (j.tut) return 'Dieser Auftrag gehört zur Geschichte und kann nicht abgebrochen werden.';
    if (j.source === 'store') return 'Laden-Aufträge holt die Kundschaft selbst ab – die kannst du nicht abbrechen.';
    if (j.tech) return 'Der Auftrag liegt gerade beim Techniker.';
    return true;
  },
  cancelJob(id) {
    const s = this.s, j = s.jobs.find(x => x.id === id);
    const ok = this.canCancel(j); if (ok !== true) return ok;
    const pc = j.pcUid ? s.pcs[j.pcUid] : null;
    let refund = 0, keptPc = false;
    if (pc) {
      let c = World.carry.find(x => x.data && x.data.pcUid === pc.uid) || null;
      const held = Player.carrying && Player.carrying.data && Player.carrying.data.pcUid === pc.uid ? Player.carrying : null;
      if (typeof Workbench !== 'undefined' && Workbench.active && Workbench.pc === pc) Workbench.exit();
      if (pc.rt && pc.rt.on && typeof Power !== 'undefined') Power.off(pc, true);
      if (j.type === 'build') {
        pc.owner = 'player'; pc.name = 'Eigener PC';
        const cs = s.parts[pc.caseUid]; if (cs) cs.owner = 'player';
        for (const e of PCSim.installed(pc)) e.part.owner = 'player';
        keptPc = true;
      } else {
        for (const e of PCSim.installed(pc)) if (e.part.owner === 'player') refund += e.def.kit ? this.price(e.def) / e.def.kit : this.price(e.def);
        if (held) { Player.holder.remove(held.obj); Player.carrying = null; c = null; }
        if (c) World.removeCarry(c);
        const v = this.views[pc.uid]; if (v) v.dispose(); delete this.views[pc.uid];
        for (const e of PCSim.installed(pc)) delete s.parts[e.uid];
        delete s.parts[pc.caseUid];
        delete s.pcs[pc.uid];
        delete this.carryOf[pc.uid];
      }
    }
    // Teile des Kunden, die im Lager liegen, gehen mit zurück
    for (const p of this.inventoryList().filter(p => p.owner === 'job:' + j.id)) delete s.parts[p.uid];
    s.jobs = s.jobs.filter(x => x !== j);
    refund = Math.round(refund * 100) / 100;
    if (refund > 0) this.addMoney(refund, 'Erstattung eingebauter Teile: ' + j.customer.name);
    World.refreshShelf();
    UI.toast('Auftrag von ' + j.customer.name + ' abgebrochen.' + (keptPc ? ' Der angefangene PC gehört jetzt dir.' : refund > 0 ? ' Eingebaute Teile erstattet: ' + U.eur(refund) + '.' : ''), 'info');
    Bus.emit('job:cancelled', j);
    this.autosave();
    return true;
  },
  snapshot(pc) {
    const ri = PCSim.ramInfo(pc); const g = PCSim.D(PCSim.get(pc, 'gpu'));
    const parts = {};
    for (const e of PCSim.installed(pc)) parts[e.slot] = e.uid;
    return { parts, ramGb: ri.gb, gpuPerf: g ? g.perf : 0 };
  },
  deliverJob(j) {
    j.status = 'arrived_box';
    const no = j.id.slice(1);
    this.spawnCarry('box', { kind: 'pc', jobId: j.id, pcUid: j.pcUid, label: j.customer.name, jobNo: '#' + no });
    j.status = 'incoming_box';
    Sfx.play('doorbell');
    UI.toast('📦 Paket von ' + j.customer.name + ' ist angekommen (Lieferzone).', 'info');
    j.status = 'arrived';
    Bus.emit('job:arrived', j);
  },
  jobStatusText(j) {
    if (j.status === 'done') return '✔ Erledigt';
    if (j.tech) return '🧑‍🔧 Beim Techniker';
    if (j.source === 'store') return j.ready ? '🛍 Abholbereit – Kunde kommt in den Laden' : '🔧 In Arbeit (Laden-Kunde, danach ins Abholregal)';
    if (j.status === 'incoming') return '🚚 Paket unterwegs – ' + this.etaText(j.eta);
    if (j.status === 'accepted') return j.pcUid ? '🔧 In Arbeit' : '📋 Teile besorgen';
    if (j.status === 'arrived') return '🔧 In der Werkstatt';
    if (j.status === 'done') return '✔ Erledigt';
    return j.status;
  },

  // Neuer Wunsch-PC auf der Werkbank
  startBuild(caseUid, jobId) {
    const job = jobId ? this.jobById(jobId) : null;
    const caseP = PCSim.P(caseUid);
    const owner = job ? 'job:' + job.id : 'player';
    caseP.owner = owner;
    const pc = PCSim.newPC(caseUid, owner, job ? 'Wunsch-PC für ' + job.customer.name : 'Eigener PC');
    pc.screws.panel = [true, true];
    const cd = CATALOG[caseP.def];
    for (const f of cd.inclFans) {
      const fp = PCSim.newPart('fan_p12', owner); fp.included = true;
      pc.slots[f] = fp.uid; fp.loc = 'pc:' + pc.uid; pc.screws[f] = [true, true, true, true];
    }
    pc.cables.fpanel = false;
    this.s.pcs[pc.uid] = pc;
    if (job) { job.pcUid = pc.uid; job.orig = { parts: {}, ramGb: 0, gpuPerf: 0 }; }
    const c = this.spawnCarry('pc', { pcUid: pc.uid }, 'bench');
    World.refreshShelf();
    Workbench.enter(c);
    UI.toast('Gehäuse steht auf der Werkbank. Seitenteil ab, dann Mainboard, Netzteil & Co. einbauen.', 'info');
  },

  // ------------------------------------------------------------ Versand & Bewertung
  pcJob(pc) { return pc.owner && pc.owner.startsWith('job:') ? this.jobById(pc.owner.slice(4)) : null; },
  shipPC(c) {
    const pc = this.s.pcs[c.data.pcUid]; if (!pc) return;
    const job = this.pcJob(pc);
    if (!job) { UI.toast(typeof Store !== 'undefined' && Store.unlocked() ? 'Eigene PCs verkaufst du im Laden: Stell sie aufs Podest in der PC-Ausstellung.' : 'Dieser PC gehört zu keinem Auftrag. Eigene PCs kannst du später im Laden verkaufen.', 'info'); return; }
    if (job.source === 'store') { UI.toast('Diese Kundschaft holt den PC im Laden ab – stell ihn hinter der Theke ins Abholregal.', 'info'); return; }
    if (pc.rt.on) { UI.toast('Schalte den PC erst aus.', 'warn'); return; }
    const ev = this.evaluate(job, pc);
    UI.shipDialog(job, pc, ev, () => this.completeJob(job, pc, c, ev));
  },
  justified(job, pc, slot) {
    if (job.type === 'build') return true;
    const cat = SLOTS[slot].cat;
    if (job.type === 'oc' && ['cooler', 'fan', 'psu'].includes(cat)) return true;
    if (job.type === 'mod' && ['fan', 'led', 'ram', 'cooler'].includes(cat)) return true;
    for (const f of job.faults) {
      const F = FAULTS[f]; if (!F) continue;
      if (F.slots.includes(slot) || F.slots.includes(cat) || (cat === 'storage' && F.slots.includes('storage'))) return true;
    }
    for (const r of job.reqs || []) {
      if (r.k === 'ram' && cat === 'ram') return true;
      if (r.k === 'ssd' && cat === 'storage') return true;
      if ((r.k === 'fps' || r.k === 'budget') && (cat === 'gpu' || cat === 'psu')) return true;
    }
    if (cat === 'cmos') return true;
    return false;
  },
  evaluate(job, pc) {
    if (job.status !== 'done') this.priceJob(job);
    const issues = PCSim.issues(pc);
    const notes = [], good = [];
    let stars = 5, unresolved = 0;
    const boots = !issues.some(i => i.sev >= 3 && (i.code.startsWith('post_') || i.code === 'nopower'));
    for (const f of job.faults) {
      const F = FAULTS[f]; if (!F) continue;
      if (F.need && !F.need(pc) && !F.ok(pc, job)) continue;
      if (F.ok(pc, job)) good.push('✔ ' + (F.done || F.title + ' behoben'));
      else { unresolved++; notes.push('✖ Nicht behoben: ' + F.title); }
    }
    // Anforderungen
    const perf = PCSim.perf(pc);
    let partsCost = 0, newParts = [], unjust = [];
    for (const e of PCSim.installed(pc)) {
      if (e.part.owner === 'player' || (job.type === 'build' && !e.part.included)) {
        const per = e.def.kit ? this.price(e.def) / e.def.kit : this.price(e.def);
        if (e.part.owner === 'player' || job.type === 'build') { newParts.push({ e, per }); }
      }
    }
    const reqRes = [];
    for (const r of job.reqs || []) {
      let ok = true, txt = r.text;
      if (r.k === 'ram' || r.k === 'ramMin') { const ri = perf.ram; ok = ri.goodGb >= r.gb && !ri.broken.length && (r.k === 'ramMin' || ri.dual); }
      else if (r.k === 'ssd') {
        const bd = PCSim.bootDrive(pc);
        if (job.type === 'upgrade') {
          // Umzug auf SSD: das System muss von der SSD starten und die Daten mitnehmen
          ok = !!bd && CATALOG[bd.part.def].type !== 'hdd' && !!bd.part.data;
          if (!ok) txt += !bd ? ' (kein startfähiges Laufwerk)' : CATALOG[bd.part.def].type === 'hdd' ? ' (startet noch von der Festplatte)' : ' (Daten fehlen – mit dem Diagnose-Stick klonen)';
        } else {
          // Wunsch-PC: eine eingebaute, angeschlossene SSD mit genug Platz reicht
          const ssds = PCSim.drives(pc).filter(d => d.def.type !== 'hdd' && d.part.smart !== 'dead');
          const big = ssds.filter(d => !r.gb || d.def.gb >= r.gb);
          ok = big.some(d => d.visible);
          if (ok) { const d = big.find(x => x.visible); txt += ' (' + (d.def.gb >= 1000 ? U.num(d.def.gb / 1000, d.def.gb % 1000 ? 1 : 0) + ' TB' : d.def.gb + ' GB') + ')'; }
          else txt += big.length ? ' (SSD nicht angeschlossen – SATA-Daten- und Stromkabel einstecken)' : ssds.length ? ' (eingebaute SSD ist zu klein)' : ' (keine SSD eingebaut)';
        }
      }
      else if (r.k === 'fps') { const f = perf.fps(r.game, r.res); ok = f >= r.fps; txt += ' (gemessen: ' + f + ' FPS)'; }
      else if (r.k === 'budget') { const spent = U.sum(newParts, x => x.per); ok = spent <= r.v + 0.5; txt += ' (ausgegeben: ' + U.eur(spent) + ')'; }
      else if (r.k === 'color') { ok = PCSim.caseDef(pc).color === r.v; }
      else if (r.k === 'quiet') { const n = PCSim.noiseLevel(pc); ok = n <= 5.5; txt += ' (Lautstärke ' + U.num(n, 1) + '/10)'; }
      else if (r.k === 'mt') { ok = perf.mt >= r.v; txt += ' (Wert: ' + perf.mt + ')'; }
      else if (r.k === 'temp') { const t = PCSim.thermals(pc, 1).cpuT; ok = t <= r.v; txt += ' (gemessen: ' + t + ' °C)'; }
      else if (r.k === 'gtemp') { const t = PCSim.thermals(pc, 1).gpuT; ok = t <= r.v; txt += ' (gemessen: ' + t + ' °C)'; }
      else if (r.k === 'safeV') { const co = PCSim.cpuOc(pc); ok = !co.on || co.v <= OC.vSafe + 0.001; if (co.on) txt += ' (eingestellt: ' + co.v.toFixed(2).replace('.', ',') + ' V)'; }
      else if (r.k === 'paint') { const cp = PCSim.P(pc.caseUid); const reg = cp && cp.paint && cp.paint[r.region]; ok = !!reg && reg.n === r.color && (!r.finish || reg.f === r.finish); if (reg && !ok) txt += ' (ist: ' + reg.n + ', ' + FINISHES[reg.f].n + ')'; }
      else if (r.k === 'sticker') { const cp = PCSim.P(pc.caseUid); ok = !!(cp && cp.stickers && cp.stickers.some(x => x.d === r.d)); }
      else if (r.k === 'rgbFans') { const n = Modding.rgbFanCount(pc); ok = n >= r.n; txt += ' (angeschlossen: ' + n + ')'; }
      else if (r.k === 'led') { ok = !!pc.slots.led && PCSim.cable(pc, 'argb'); }
      else if (r.k === 'rgbColor') { const o = this.osOf(pc); const rg = o && o.rgb; ok = !!rg && rg.mode === 'static' && Modding.colorName(rg.color) === r.color; if (rg) txt += ' (eingestellt: ' + RGB_MODES[rg.mode] + (rg.mode !== 'rainbow' && rg.mode !== 'off' ? ', ' + (Modding.colorName(rg.color) || rg.color) : '') + ')'; }
      else if (r.k === 'stable') { const sk = this.stableOk(pc); ok = sk.ok; if (!ok) txt += ' (' + sk.why + ')'; }
      else if (r.k === 'os') {
        const o = this.osOf(pc), bd = PCSim.bootDrive(pc);
        ok = !!o && (!PCSim.get(pc, 'gpu') || o.driver === 'current') && !!bd;
        if (!ok) txt += !bd ? ' (Fenster ist noch nicht installiert: beim Start F8 → USB-Installationsstick)' : ' (Grafiktreiber fehlt: Treiber-Center)';
      }
      reqRes.push({ r, ok, txt });
      if (ok) good.push('✔ ' + txt); else { unresolved++; notes.push('✖ ' + txt); }
    }
    // Neue Probleme
    const ignore = new Set();
    const faultIssue = { psu_dead: ['nopower'], psu_switch: ['nopower'], fpanel: ['nopower'], ram_loose: ['post_ram'], ram_dead: ['ram_errors', 'post_ram'], gpu_dead: ['post_vga'], gpu_artifact: ['artifacts'], gpu_power: ['post_vga'], dust: ['dust', 'hot_cpu', 'overheat_cpu', 'hot_gpu', 'overheat_gpu'], paste_dry: ['paste', 'hot_cpu', 'overheat_cpu'], cpufan_dead: ['cpufan', 'overheat_cpu', 'hot_cpu'], cpufan_cable: ['cpufan'], cmos: ['cmos'], sata_loose: ['post_boot'], drive_failing: ['drive_bad'], psu_weak: ['psu_weak'], mb_dead: ['post_nopost'], driver: ['driver'], viruses: ['viruses', 'hijack'], oc_unstable: ['oc_unstable', 'gpu_oc_unstable'] };
    for (const f of job.faults) for (const c of faultIssue[f] || []) ignore.add(c);
    const hasReq = k => (job.reqs || []).some(r => r.k === k);
    if (hasReq('stable')) { ignore.add('oc_unstable'); ignore.add('gpu_oc_unstable'); }
    if (hasReq('safeV')) ignore.add('oc_voltage');
    if (hasReq('temp')) ignore.add('hot_cpu');
    if (hasReq('gtemp')) ignore.add('hot_gpu');
    let newProb = 0;
    for (const i of issues) {
      if (ignore.has(i.code)) continue;
      if (i.code === 'screws') { notes.push('⚠ ' + i.text); stars -= 0.5; continue; }
      if (i.code === 'single_channel' && job.type !== 'build' && !(job.reqs || []).some(r => r.k === 'ram')) continue;
      if (i.code === 'driver' && job.type !== 'build' && !job.faults.includes('driver')) continue;
      if (i.code === 'dust' && job.type !== 'clean') continue;
      if (i.sev >= 2 || i.code === 'panel' || i.code === 'fan_unplugged') { newProb++; notes.push('⚠ ' + i.text); }
    }
    // Unnötige Tauschaktionen
    if (job.type !== 'build') {
      for (const x of newParts) {
        if (!this.justified(job, pc, x.e.slot)) { unjust.push(x); notes.push('? Unnötig getauscht: ' + Cat.fullName(x.e.def)); stars -= 0.5; }
        else partsCost += x.per * this.mode().parts;
      }
    }
    stars -= unresolved * 2 + newProb * 1;
    if (!boots) stars = 1;
    stars = U.clamp(Math.round(stars * 2) / 2, 1, 5);
    let paid = 0;
    if (job.type === 'build') {
      const misses = reqRes.filter(x => !x.ok).length;
      paid = boots ? job.pay.budget * Math.max(0.4, 1 - 0.15 * misses - (newProb ? 0.1 : 0)) : 0;
      if (!boots) notes.push('✖ Der PC startet nicht – der Kunde zahlt nichts.');
      partsCost = U.sum(newParts, x => x.per);
    } else {
      const labor = stars <= 1.5 ? 0 : job.pay.labor * (0.5 + 0.1 * stars);
      paid = labor + partsCost;
    }
    // Teile des Kunden im Lager (werden mitgeschickt)
    const leftovers = this.inventoryList().filter(p => p.owner === 'job:' + job.id);
    return { stars, paid: Math.round(paid * 100) / 100, notes, good, boots, issues, reqRes, partsCost, leftovers, newParts, unjust };
  },
  completeJob(job, pc, c, ev) {
    job.status = 'done'; job.result = { stars: ev.stars, paid: ev.paid, day: this.s.time.day };
    job.shipDay = this.s.time.day;
    if (ev.paid > 0) this.addMoney(ev.paid, (job.type === 'build' ? 'Wunsch-PC: ' : 'Auftrag: ') + job.customer.name);
    this.s.stats.done++;
    if (job.type === 'mod') { if (job.tut === 'mod') this.s.story.flags.jonasDone = true; else this.s.stats.modDone = (this.s.stats.modDone || 0) + 1; }
    if (job.type === 'oc') { if (job.tut === 'oc') this.s.story.flags.lenaDone = true; else this.s.stats.ocDone = (this.s.stats.ocDone || 0) + 1; }
    // Kunden-Altteile: funktionierende zurück, defekte entsorgen wir
    for (const p of ev.leftovers) { if (p.broken || p.smart === 'bad' || p.smart === 'dead' || p.fanDead || p.dead || p.artifact) { p.owner = 'player'; } else delete this.s.parts[p.uid]; }
    // PC aus der Welt entfernen (c fehlt, wenn ein Auftrag automatisch abgeschlossen wird und der PC noch unterwegs war)
    if (c) World.removeCarry(c);
    if (pc) {
      const v = this.views[pc.uid]; if (v) v.dispose(); delete this.views[pc.uid];
      for (const e of PCSim.installed(pc)) delete this.s.parts[e.uid];
      delete this.s.parts[pc.caseUid];
      delete this.s.pcs[pc.uid];
      delete this.carryOf[pc.uid];
    }
    const rev = this.reviewText(job, ev);
    this.s.reviews.push({ name: job.customer.name, stars: ev.stars, text: rev, day: this.s.time.day });
    Sfx.play(ev.stars >= 4 ? 'success' : 'cash');
    UI.toast((job.source === 'store' ? 'Übergeben! ' : 'Versendet! ') + job.customer.name + ' zahlt ' + U.eur(ev.paid) + ' · ' + ev.stars + ' ★', ev.stars >= 3 ? 'good' : 'warn');
    World.refreshShelf();
    Bus.emit('job:shipped', job, ev);
    this.autosave();
  },
  reviewText(job, ev) {
    const p = job.customer.persona, s = ev.stars;
    const pick = U.pick;
    const firstNote = ev.notes.find(n => n.startsWith('✖') || n.startsWith('⚠') || n.startsWith('?'));
    const issue = firstNote ? firstNote.slice(2) : '';
    if (s >= 4.5) return pick({
      senior: ['Der junge Mann ist ein Zauberer! Mein Computer läuft wie neu. Ich habe es gleich meinem Kegelclub erzählt.', 'Alles wieder in Ordnung, und so freundlich! Fünf Sterne und ein Stück Kuchen beim nächsten Mal.'],
      picky: ['Sachgemäß ausgeführt, ordentlich verschraubt. Ich habe nichts zu beanstanden – das kommt selten vor.'],
      teen: ['krass, läuft wieder 🔥🔥 voll schnell gemacht'], gamer: ['Läuft perfekt, die FPS sind der Hammer! Gerne wieder.', 'Top-Arbeit, saubere Kabel, alles stabil. 10/10.'],
      business: ['Schnell, zuverlässig, fairer Preis. Unsere Kasse läuft wieder. Danke!'], student: ['Super, danke! Endlich kann ich wieder an meiner Hausarbeit schreiben.'],
    }[p] || ['Schnell repariert, alles läuft. Klare Empfehlung!', 'Sehr zufrieden – freundlich, schnell und fair.']);
    if (s >= 3.5) return 'Läuft wieder, danke! ' + (issue ? 'Kleiner Abzug: ' + issue + '.' : 'Ein, zwei Kleinigkeiten waren nicht ganz perfekt.');
    if (s >= 2.5) return 'Naja. ' + (issue ? issue + '.' : 'Nicht alles wurde gemacht.') + ' Ich hatte mehr erwartet.';
    if (s >= 1.5) return 'Ärgerlich: ' + (issue || 'Das Problem ist nicht gelöst') + '. So nicht!';
    return p === 'senior' ? 'Der Computer geht immer noch nicht! Mein Enkel schaut jetzt mal drüber.' : 'Totalausfall. ' + (issue || 'PC startet nicht') + '. Nie wieder.';
  },

  // ------------------------------------------------------------ Post
  mail(from, subject, body, action) {
    const m = { id: 'm' + (this.s.seq++), from, subject, body, action: action || null, read: false, day: this.s.time.day, min: Math.floor(this.s.time.min) };
    this.s.mails.push(m);
    Sfx.play('notify');
    UI.toast('✉ Neue Nachricht: ' + subject, 'info');
    UI.updateHud();
    return m;
  },
};

// =====================================================================
//  Story & Tutorial
// =====================================================================
const Story = {
  steps: [
    { t: 'Geh zum Büro-PC (links an der Wand) und lies deine Post.', done: () => Game.s.mails.filter(m => m.tag === 'welcome' || m.tag === 'heinz1').every(m => m.read) },
    { t: 'Das Paket von Opa Heinz ist da! Hol es aus der Lieferzone vor dem Garagentor (F = tragen).', done: () => Story.heinzState() >= 1 },
    { t: 'Stell das Paket auf die Werkbank (E) und pack es aus (nochmal E).', done: () => Story.heinzState() >= 2 },
    { t: 'Schau auf den PC und drück E, um an der Werkbank zu arbeiten.', done: () => Workbench.active || Story.flag('benchUsed') },
    { t: 'Dreh den PC (A/D), steck hinten das Netzkabel ins Netzteil und schalte ihn oben am Taster ein (P).', done: () => Story.flag('heinzPowered') },
    { t: 'Kein Bild und 3× kurzes Piepen = RAM-Fehler (Handbuch). Löse hinten die 2 Rändelschrauben und nimm das Seitenteil ab.', done: () => { const pc = Story.heinzPC(); return !pc || !pc.panelOn; } },
    { t: 'Ein RAM-Riegel sitzt schief. Schalte aus (P), öffne seine Halteklammer und drück sie wieder zu – oder bau ihn aus und neu ein.', done: () => { const pc = Story.heinzPC(); return !pc || FAULTS.ram_loose.ok(pc); } },
    { t: 'Schalte den PC ein und klick auf den Monitor links (M), sobald Fenster gestartet ist.', done: () => Story.flag('heinzDesktop') },
    { t: 'Werbung überall! Öffne „Wächter Antivirus“, mach einen Scan und entferne alles.', done: () => { const pc = Story.heinzPC(); return !pc || FAULTS.viruses.ok(pc); } },
    { t: 'Schalte aus und wähle links „Einbauen“ (Taste 2): „Seitenteil wieder anbringen“ und die 2 grün markierten Rändelschrauben hinten festdrehen.', done: () => { const pc = Story.heinzPC(); return !pc || (!pc.rt.on && pc.panelOn && pc.screws.panel.every(Boolean)); } },
    { t: 'Verlass die Werkbank (Esc), trag den PC zum Packtisch (F) und versende ihn dort (E).', done: () => Story.flag('heinzShipped') },
  ],
  flag(k) { return !!Game.s.story.flags[k]; },
  heinzJob() { return Game.s.jobs.find(j => j.story && j.customer.id === 'heinz' && j.tut); },
  heinzPC() { const j = this.heinzJob(); return j ? Game.s.pcs[j.pcUid] : null; },
  heinzState() {
    const j = this.heinzJob(); if (!j) return 0;
    if (j.status === 'done') return 3;
    if (Player.carrying && Player.carrying.data && Player.carrying.data.jobId === j.id) return 1;
    const c = World.carry.find(x => x.data && (x.data.jobId === j.id || x.data.pcUid === j.pcUid));
    if (c && c.type === 'pc' && c.spot && c.spot.id === 'bench') return 2;
    if (c && c.spot && c.spot.kind !== 'drop') return 1;
    return 0;
  },
  begin() {
    const s = Game.s;
    s.story = { ch: 1, step: 0, flags: {} };
    const m1 = Game.mail('Onkel Bernd', 'Willkommen in deiner Werkstatt!', `<p>Hallo Neffe!</p><p>Ich sitze jetzt mit einem Cocktail auf Mallorca – die Garage gehört ab heute dir. Werkbank, Werkzeug, Lagerregal und mein alter Büro-PC sind da, und auf dem Konto liegen <b>1.500 €</b> Startkapital.</p><p>Das Geschäft läuft so: Über <b>PCHelfer</b> schicken dir Leute ihre kaputten PCs oder wollen einen neuen. Teile bestellst du bei <b>Teile-Express</b>. Alles kommt in die Lieferzone vor dem Tor. Fertige PCs stellst du auf den Packtisch und versendest sie.</p><p>Mein alter Kumpel Heinz hat dir schon seinen Rechner geschickt. Der ist ein Schatz, aber klickt auf <i>alles</i>.</p><p>Viel Erfolg – und lass die Werkbank heil!<br>Dein Onkel Bernd</p><p class="dim">PS: Im Handbuch auf dem Desktop stehen Piepcodes und Tipps.</p>`);
    m1.tag = 'welcome';
    const m2 = Game.mail('Opa Heinz', 'Mein Computer geht nicht mehr', `<p>Hallo Junge,</p><p>Bernd sagt, du bist jetzt der Computer-Doktor. Mein Rechner zeigt seit gestern nur noch schwarz. Vorher kamen ganz viele Fenster mit Gewinnspielen – ich habe nur einmal auf „Jetzt abholen“ geklickt!</p><p>Ich habe ihn dir mit der Post geschickt. Die Fotos von meinem Enkel sind da drauf, bitte nichts löschen!</p><p>Herzliche Grüße<br>Heinz</p>`);
    m2.tag = 'heinz1';
    // Tutorial-Auftrag
    const job = { id: 'j' + (s.seq++), type: 'repair', customer: Object.assign({}, CUSTOMERS[0]), day: 1, status: 'offer', faults: ['ram_loose', 'viruses'], reqs: [], pay: { labor: 90 }, diff: 1, story: true, tut: true,
      title: 'Bildschirm schwarz & Werbefenster', text: 'Bildschirm bleibt schwarz, vorher viele Werbefenster.', virusN: 2, virusKinds: ['adware', 'adware'] };
    s.jobs.push(job);
    const pc = Game.buildCustomerPC(job, { era: 'mid', tier: 'budget', cpu: 'cpu_r5_5600', mb: 'mb_b450m', ram: 'ram_ddr4_3200_8', gpu: 'gpu_rx6600', case: 'case_popair' });
    job.pcUid = pc.uid;
    FAULTS.ram_loose.apply(pc, job);
    FAULTS.viruses.apply(pc, job);
    const o = Game.osOf(pc); o.driver = 'current';
    job.orig = Game.snapshot(pc);
    job.status = 'incoming'; job.eta = { day: 1, min: 8 * 60 + 2 };
    s.story.flags.tutorial = true;
  },
  allowsJobs() { return Game.s && Game.s.story.ch >= 2; },
  check() {
    const s = Game.s; if (!s) return;
    const st = s.story;
    // Ereignis-Flags für den Tutorial-PC
    const hp = this.heinzPC();
    if (hp && hp.rt) {
      if (hp.rt.on) st.flags.heinzPowered = true;
      if (hp.rt.on && hp.rt.phase === 'desktop' && OS.cur && OS.cur.pc === hp) st.flags.heinzDesktop = true;
    }
    if (Workbench.active) st.flags.benchUsed = true;
    const hj = this.heinzJob(); if (hj && hj.status === 'done') st.flags.heinzShipped = true;
    if (st.ch === 1) {
      let changed = false;
      while (st.step < this.steps.length && this.steps[st.step].done()) { st.step++; changed = true; }
      if (changed) { Sfx.play('success'); this.updatePanel(); }
      if (st.step >= this.steps.length) this.chapter2();
    } else if (st.ch === 2) {
      const g = this.goals2();
      if (g.every(x => x.ok) && !st.flags.ch2done) {
        st.flags.ch2done = true;
        Game.mail('Onkel Bernd', 'Ich bin stolz auf dich!', '<p>Na sieh mal einer an – die Leute reden über dich! Ich habe gehört, in der Innenstadt wird bald ein kleiner Laden frei. Wer weiß … vielleicht steht da irgendwann „Your Own PC Store“ über der Tür?</p><p>Bernd</p>');
        // Übertakten ist abgeschaltet: Kapitel 3 („Mehr Leistung“) wird übersprungen
        if (this.ocOff) { st.flags.ch3done = true; this.startChapter(4); }
        else this.chapter3();
      }
      this.updatePanel();
    } else if (st.ch === 3) {
      st.step3 = st.step3 || 0;
      let changed = false;
      while (st.step3 < this.steps3.length && this.steps3[st.step3].done()) { st.step3++; changed = true; }
      if (changed) Sfx.play('success');
      if (st.step3 >= this.steps3.length && !st.flags.ch3done && this.goals3().every(g => g.ok)) {
        st.flags.ch3done = true;
        this.startChapter(4);
      }
      this.updatePanel();
    } else if (this.ext[st.ch]) {
      const C = this.ext[st.ch];
      st.stepX = st.stepX || {};
      let i = st.stepX[st.ch] || 0, changed = false;
      while (i < C.steps.length && C.steps[i].done()) { i++; changed = true; }
      st.stepX[st.ch] = i;
      if (changed) Sfx.play('success');
      const n = st.ch;
      if (i >= C.steps.length && !st.flags['ch' + n + 'done'] && C.goals().every(g => g.ok)) { st.flags['ch' + n + 'done'] = true; C.complete(); }
      this.updatePanel();
    } else this.updatePanel();
  },
  // Kapitel ab 4 werden in ihren Modulen registriert (modding.js, store.js, staff.js)
  ext: {},
  // Übertakten abgeschaltet (Wunsch des Spielers): kein Kapitel 3, keine Übertakt-Aufträge,
  // keine instabilen Übertaktungen als Fehler. Alte Spielstände werden in Game.migrateNoOc angepasst.
  ocOff: true,
  startChapter(n, migrated) {
    const st = Game.s.story;
    st.ch = n; st.flags['ch' + n + 'init'] = true;
    st.stepX = st.stepX || {}; st.stepX[n] = st.stepX[n] || 0;
    if (this.ext[n]) this.ext[n].start(migrated);
    this.updatePanel();
    Game.autosave();
  },
  // ------------------------------------------------------------ Kapitel 3: Mehr Leistung
  steps3: [
    { t: 'Lena hat dir einen Auftrag geschickt: Nimm „Mehr FPS für den Stream“ in PCHelfer an (Büro-PC).', done: () => { const j = Story.lenaJobRef(); return !!j && j.status !== 'offer'; } },
    { t: 'Hol Lenas PC aus der Lieferzone, stell ihn auf die Werkbank und pack ihn aus.', done: () => Story.lenaOnBench() || Story.flag('lenaBench') },
    { t: 'Netzkabel rein, einschalten (P), Monitor (M): Miss mit BenchMax die Ausgangsleistung (Neonstadt 2099, 1440p).', done: () => Story.flag('lenaBench') },
    { t: 'Öffne TaktWerk: Core- und Speichertakt in kleinen Schritten erhöhen, Power-Limit etwas hoch, „Anwenden“. Mit BenchMax prüfen.', done: () => { const pc = Story.lenaPC(); return !pc || PCSim.gpuOc(pc).on; } },
    { t: 'Ins BIOS: im Fenster unten links auf Start → „Neu starten ins BIOS“ (oder beim Starten ENTF). Dort XMP/EXPO einschalten und im Reiter „Übertakten“ den All-Core-Takt erhöhen – Spannung behutsam. Speichern.', done: () => { const pc = Story.lenaPC(); if (!pc) return true; const mb = PCSim.mbPart(pc); return !!mb && mb.bios.xmp && PCSim.cpuOc(pc).on; } },
    { t: 'Der Boxed-Kühler schafft das nicht. Bestell bei Teile-Express einen besseren Kühler (Turm oder Wasserkühlung) und bau ihn mit frischer Paste ein.', done: () => { const pc = Story.lenaPC(); if (!pc) return true; const c = PCSim.D(PCSim.get(pc, 'cooler')); return !!c && c.cap >= 150; } },
    { t: 'BenchMax → Stresstest bestehen. Stürzt er ab: Takt etwas runter oder Spannung leicht rauf.', done: () => { const pc = Story.lenaPC(); return !pc || Game.stableOk(pc).ok; } },
    { t: 'Alles im grünen Bereich? Seitenteil zu, ab auf den Packtisch und an Lena versenden.', done: () => Story.flag('lenaDone') },
  ],
  lenaJobRef() { const s = Game.s; return s.jobs.find(j => j.tut === 'oc') || s.offers.find(j => j.tut === 'oc') || null; },
  lenaPC() { const j = this.lenaJobRef(); return j && j.status !== 'done' ? Game.s.pcs[j.pcUid] : null; },
  lenaOnBench() { const j = this.lenaJobRef(); const b = World.spots.bench && World.spots.bench.holds; return !!(j && b && b.type === 'pc' && b.data.pcUid === j.pcUid); },
  ocJobsOpen() { return !this.ocOff && !!(Game.s && Game.s.story.ch >= 3 && Game.s.story.flags.lenaDone); },
  chapter3(migrated) {
    const s = Game.s, st = s.story;
    st.ch = 3; st.step3 = 0; st.flags.ch3init = true; st.flags.taktwerk = true;
    Game.mail('Lena Brandt', 'Kannst du übertakten?', '<p>Hey! Ich bin Lena, ich streame jeden Abend als <b>„LenaLoot“</b>. Mein PC ist am Limit: In Neonstadt 2099 ruckelt es, und beim Streamen kommt die CPU nicht hinterher.</p><p>Ein Kumpel sagt, du bist der Beste in der Stadt. Kannst du meinen Rechner <b>übertakten</b>? Den Auftrag hab ich dir bei PCHelfer reingestellt. Mehr FPS = mehr Zuschauer 😄</p><p>LG Lena</p>', { app: 'jobs', label: 'Auftrag ansehen' });
    Game.mail('Onkel Bernd', 'Übertakten – mein Crashkurs', '<p>Übertakten ist wie Tuning beim Auto: mehr Leistung, aber auch mehr Hitze. Merk dir:</p><ul><li><b>Grafikkarte:</b> mit <b>TaktWerk</b> (ist ab jetzt auf jedem Kunden-PC) – Core- und Speichertakt in kleinen Schritten hoch, Power-Limit gibt Luft.</li><li><b>Prozessor:</b> im <b>BIOS</b> (ENTF beim Start), Reiter „Übertakten“ – Takt rauf, Spannung nur so viel wie nötig. Über 1,40 V ist tabu!</li><li><b>XMP/EXPO</b> nicht vergessen – Gratis-Leistung für den Arbeitsspeicher.</li><li>Nach jeder Änderung: <b>Stresstest</b> in BenchMax. Absturz = zu viel.</li><li>Jeder Chip ist anders („Silizium-Lotterie“): Manche gehen weit, manche kaum.</li></ul><p>Und: Wärme ist der Feind. Mit einem Boxed-Kühler wird das nix. Bei Teile-Express gibt es jetzt auch Wasserkühlungen.</p><p>Bernd</p>');
    if (!s.offers.some(o => o.tut === 'oc') && !s.jobs.some(j => j.tut === 'oc')) s.offers.unshift(Game.lenaJob());
    this.updatePanel();
    Game.autosave();
  },
  goals3() {
    const s = Game.s, n = s.stats.ocDone || 0;
    return [
      { t: 'Erledige 4 weitere Übertaktungs-Aufträge', p: Math.min(n, 4) + '/4', ok: n >= 4 },
      { t: 'Kontostand mindestens 6.000 €', p: U.eur(Math.round(s.money)), ok: s.money >= 6000 },
      { t: 'Bewertung mindestens 4,2 ★', p: U.num(Game.rating(), 1), ok: Game.rating() >= 4.2 },
    ];
  },
  chapter2() {
    const s = Game.s;
    s.story.ch = 2;
    Game.addMoney(0, 'Tutorial abgeschlossen');
    Game.mail('PCHelfer', 'Dein Werkstatt-Profil ist freigeschaltet', '<p>Willkommen bei <b>PCHelfer</b>! Ab sofort bekommst du jeden Morgen neue Anfragen aus deiner Region.</p><ul><li>Bis zu 3 Aufträge gleichzeitig</li><li>Bezahlt wird beim Versand</li><li>Gute Arbeit = gute Bewertungen = mehr Kunden</li></ul>', { app: 'jobs', label: 'Anfragen ansehen' });
    Game.mail('Onkel Bernd', 'Klasse gemacht!', '<p>Heinz hat mich gerade angerufen und war ganz aus dem Häuschen. Weiter so!</p><p>Tipp: Bei Teile-Express gibt es einen <b>Netzteil-Tester</b> und eine <b>POST-Karte</b>. Damit findest du Fehler viel schneller. Und Wärmeleitpaste wird schnell knapp.</p>');
    for (const t of ['repair', 'virus', 'build']) s.offers.push(Game.genJob(t));
    this.updatePanel();
    Game.autosave();
  },
  goals2() {
    const s = Game.s;
    const done = s.stats.done - 1;
    return [
      { t: 'Schließe 6 Aufträge ab', p: Math.max(0, done) + '/6', ok: done >= 6 },
      { t: 'Bewertung mindestens 4,0 ★', p: U.num(Game.rating(), 1), ok: Game.rating() >= 4 },
      { t: 'Kontostand mindestens 3.000 €', p: U.eur(Math.round(s.money)), ok: s.money >= 3000 },
    ];
  },
  onNewDay() {
    const s = Game.s, d = s.time.day;
    const f = s.story.flags;
    if (d === 2 && !f.mailKoloss) { f.mailKoloss = true; Game.mail('Elektro-Koloss', '⚡ MEGA-SERVICE-WOCHEN ⚡', '<p><b>Ihr PC ist kaputt?</b> Bringen Sie ihn zum Elektro-Koloss! Unsere Experten melden sich innerhalb von <i>6 bis 8 Wochen</i> mit einem Kostenvoranschlag.*</p><p class="dim">*Kostenvoranschlag 89 €, wird nicht angerechnet.</p>'); }
    if (s.story.ch >= 2 && d >= (f.heinzNext || 4)) {
      f.heinzNext = d + U.randi(4, 6);
      const j = Game.genJob('virus'); j.customer = Object.assign({}, CUSTOMERS[0]); j.story = true;
      j.title = 'Schon wieder Werbung …'; j.text = U.pick(['Guten Tag, Junge! Da sind wieder diese Fenster. Ich habe nur ganz kurz auf „Kreuzfahrt gewonnen“ geklickt. Ehrenwort, das letzte Mal!', 'Hallo! Der Computer ist wieder so langsam und zeigt komische Seiten. Meine Nachbarin sagt, das sind Viren. Kannst du nochmal?']);
      s.offers.unshift(j);
    }
  },
  updatePanel() {
    const s = Game.s; if (!s) return;
    const st = s.story;
    if (st.ch === 1) {
      const step = this.steps[Math.min(st.step, this.steps.length - 1)];
      UI.setObjectives('Kapitel 1 · Die Garage', [{ t: step.t, cur: true }], (st.step + 1) + '/' + this.steps.length);
    } else if (st.ch === 2) {
      UI.setObjectives('Kapitel 2 · Ein Ruf entsteht', this.goals2().map(g => ({ t: g.t + ' (' + g.p + ')', ok: g.ok })));
    } else if (st.ch === 3) {
      st.step3 = st.step3 || 0;
      if (st.step3 < this.steps3.length) UI.setObjectives('Kapitel 3 · Mehr Leistung', [{ t: this.steps3[st.step3].t, cur: true }], (st.step3 + 1) + '/' + this.steps3.length);
      else UI.setObjectives('Kapitel 3 · Mehr Leistung', this.goals3().map(g => ({ t: g.t + ' (' + g.p + ')', ok: g.ok })));
    } else if (this.ext[st.ch]) {
      const C = this.ext[st.ch], i = (st.stepX || {})[st.ch] || 0;
      if (i < C.steps.length) UI.setObjectives('Kapitel ' + st.ch + ' · ' + C.title, [{ t: C.steps[i].t, cur: true }], (i + 1) + '/' + C.steps.length);
      else UI.setObjectives('Kapitel ' + st.ch + ' · ' + C.title, C.goals().map(g => ({ t: g.t + ' (' + g.p + ')', ok: g.ok })));
    } else {
      UI.setObjectives('Freies Spiel', [{ t: 'Alles freigeschaltet – dein PC-Imperium gehört dir!', ok: true }, { t: 'Aufträge erledigt: ' + s.stats.done, ok: true }, { t: 'Im Laden verkauft: ' + ((s.store && s.store.stats && s.store.stats.sales) || 0), ok: true }]);
    }
  },
};
