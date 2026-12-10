// Panels of Factory Tycoon: build bar, goals, machine info, research tree, market, orders and
// statistics. Each panel builds its markup when its structure changes and then only updates
// the numbers (elements with data-v), so buttons stay clickable while the factory runs.
import { ITEMS, ITEM, RECIPES, RECIPE, recipesFor, BUILDINGS, BUILDING, CATS, RESEARCH, RES, TIERS, GOALS, DEPOSITS, REFUND, FUEL } from './data.js';
import { esc, fmt, fmtK, fmtKw, fmtDur, ICON } from './ui.js';

const NI = ITEMS.length;
const pct = (v) => Math.round(v * 100) + ' %';

export const STATUS = {
  ok: ['ok', 'Läuft'],
  lowpower: ['warn', 'Zu wenig Strom, läuft langsamer'],
  nopower: ['bad', 'Kein Strom: Das Netz liefert nichts'],
  nonet: ['bad', 'Nicht am Stromnetz: Strommast oder Windrad in die Nähe bauen'],
  noinput: ['warn', 'Wartet auf Material'],
  blocked: ['warn', 'Ausgang voll: Band am gelben Pfeil anschliessen'],
  norecipe: ['warn', 'Kein Rezept: unten wählen oder einfach Material anliefern'],
  nodeposit: ['bad', 'Kein abbaubares Vorkommen'],
  nofuel: ['bad', 'Kein Brennstoff: Holz, Bretter, Kohle oder Rohöl per Band anliefern'],
  idle: ['', 'Bereit'],
};

export class Panels {
  constructor(root, game) {
    this.root = root;
    this.g = game; // { sim, icons, controls, sound, toast, open, ... }
    this.$ = (id) => root.querySelector('#' + id);
    this.cat = 'gewinnung';
    this.infoKey = '';
    this.goalsMin = false;
  }
  get sim() { return this.g.sim; }
  ii(id, cls = 'ic') { const s = this.g.icons?.i?.[id]; return s ? `<img class="${cls}" src="${s}" alt="" title="${esc(ITEM[id]?.name || '')}">` : ''; }
  bi(id, cls = 'ic') { const s = this.g.icons?.b?.[id]; return s ? `<img class="${cls}" src="${s}" alt="">` : ''; }

  // ---------- build bar ----------
  renderCats() {
    this.$('ft-cats').innerHTML = CATS.map((c) => `<button type="button" role="tab" data-cat="${c.id}" class="${c.id === this.cat ? 'on' : ''}" title="${esc(c.name)} (Tab wechselt)">${esc(c.name)}</button>`).join('');
  }
  renderBuild() {
    const sim = this.sim, ctl = this.g.controls;
    const list = BUILDINGS.filter((b) => b.cat === this.cat);
    this.buildSig = this.cat + ':' + [...sim.unlockB].length + ':' + (ctl?.type || '');
    this.$('ft-items').innerHTML = list.map((b, i) => {
      const open = sim.unlockB.has(b.id);
      const need = open ? '' : RESEARCH.find((r) => (r.unlock.b || []).includes(b.id));
      const title = open ? `${b.name}: ${b.desc}${b.kw > 0 ? ` (${b.kw} kW)` : ''}` : `${b.name}: benötigt die Forschung «${need?.name || '?'}»`;
      return `<button type="button" class="ft-item${ctl?.tool === 'build' && ctl.type === b.id ? ' on' : ''}" data-build="${b.id}" ${open ? '' : 'disabled'} title="${esc(title)}">
        ${i < 9 ? `<span class="hk">${i + 1}</span>` : ''}${open ? '' : ICON.lock}${this.bi(b.id).replace('class="ic"', '')}<span class="n">${esc(b.name)}</span><span class="p" data-v="bcost" data-b="${b.id}">${sim.sandbox ? 'frei' : fmt(b.cost)}</span></button>`;
    }).join('');
    this.root.querySelectorAll('#ft-cats button').forEach((x) => x.classList.toggle('on', x.dataset.cat === this.cat));
  }
  liveBuild() {
    const sim = this.sim;
    if (sim.sandbox) return;
    for (const el of this.root.querySelectorAll('#ft-items [data-v="bcost"]')) el.classList.toggle('no', BUILDING[el.dataset.b].cost > sim.money);
  }

  // ---------- goals and active contracts ----------
  renderGoals() {
    const sim = this.sim, el = this.$('ft-goals');
    el.hidden = sim.sandbox && !sim.contracts.length;
    if (el.hidden) return;
    const open = GOALS.filter((g) => !sim.goals.has(g.id)).slice(0, 3);
    const done = sim.goals.size;
    let h = `<div class="hd" data-act="goals"><span class="ft-eyebrow">Ziele ${done} / ${GOALS.length}</span><span class="dim" style="font-size:12px">${this.goalsMin ? 'zeigen' : 'ausblenden'}</span></div>`;
    for (const g of open) {
      const v = Math.min(g.n, sim.goalProgress(g));
      h += `<div class="g"><b>${esc(g.name)}</b><span>${esc(g.desc)}</span><div class="ft-bar good"><i style="width:${(v / g.n) * 100}%"></i></div><div class="row"><span>${goalText(g, v)}</span><span>${g.reward ? '+' + fmt(g.reward) + ' Cr' : ''}</span></div></div>`;
    }
    for (const c of sim.contracts) {
      h += `<div class="c">${this.ii(ITEMS[c.item].id, 'ic s')}<div><span><b>${esc(c.client)}</b>: ${c.got} / ${c.n} ${esc(ITEMS[c.item].name)}</span><div class="ft-bar blue"><i style="width:${(c.got / c.n) * 100}%"></i></div></div><span class="dim num" style="font-size:11.5px">${fmtDur(c.limit - c.t)}</span></div>`;
    }
    if (!open.length && !sim.contracts.length) h += `<div class="g"><span>Alle Ziele erreicht. Kundenaufträge gibt es unter «Aufträge».</span></div>`;
    if (h !== this._goalsH) { el.innerHTML = h; this._goalsH = h; }
    el.classList.toggle('min', this.goalsMin);
  }

  // ---------- machine info ----------
  infoSig(e) {
    if (!e) return '';
    return [e.id, e.type, e.recipe, e.filter, e.r, e.def.kind === 'belt' ? e.dir : '', this.sim.unlockR.size].join(':');
  }
  renderInfo(id) {
    const sim = this.sim, el = this.$('ft-info'), e = id ? sim.ents.get(id) : null;
    if (!e) { el.hidden = true; this.infoKey = ''; return; }
    const key = this.infoSig(e);
    if (key === this.infoKey && !el.hidden) { this.liveInfo(e); return; }
    this.infoKey = key;
    el.hidden = false;
    const d = e.def, k = d.kind;
    let h = `<div class="hd">${d.kind === 'belt' ? this.bi(d.id) : this.bi(d.id)}<div><h3>${esc(d.name)}</h3><div class="ft-status" data-v="status"></div></div><button type="button" class="x" data-act="close" aria-label="Schliessen">${ICON.x}</button></div>`;
    h += `<p>${esc(d.desc)}</p>`;
    h += `<div class="ft-io" data-v="warn" hidden></div>`;
    if (k === 'craft') {
      const rs = recipesFor(e.type);
      h += `<div class="ft-bar"><i data-v="prog" style="width:0%"></i></div>`;
      if (e.recipe) {
        const r = RECIPE[e.recipe];
        h += `<div class="ft-slots">${Object.entries(r.in).map(([id, n]) => `<span class="ft-slot" data-v="in" data-t="${ITEM[id].idx}" data-n="${n}">${this.ii(id, 'ic s')}<span>0</span>/${n}</span>`).join('')}<span class="ft-arrow">→</span>${Object.entries(r.out).map(([id, n]) => `<span class="ft-slot" data-v="out">${this.ii(id, 'ic s')}<span>0</span></span><span class="dim" style="font-size:11.5px">${n > 1 ? n + ' Stück' : ''}</span>`).join('')}</div>`;
        let matV = 0;
        for (const [id, n] of Object.entries(r.in)) matV += ITEM[id].v * n;
        const outId = Object.keys(r.out)[0], outN = r.out[outId], prodV = ITEM[outId].v * outN;
        h += `<div class="ft-kv"><span>Leistung</span><span data-v="rate"></span><span>Strom</span><span>${d.kw} kW</span><span>Materialwert pro Durchgang</span><span>${matV.toFixed(1).replace('.', ',')} Cr</span><span>Produktwert</span><span class="good">${prodV.toFixed(1).replace('.', ',')} Cr (+${Math.round((prodV / Math.max(0.01, matV) - 1) * 100)} %)</span></div>`;
      }
      h += `<div class="ft-eyebrow">Rezept</div><div class="ft-recipes">${rs.map((r) => {
        const open = sim.unlockR.has(r.id);
        const need = open ? null : RESEARCH.find((x) => (x.unlock.r || []).includes(r.id));
        return `<button type="button" class="ft-recipe${e.recipe === r.id ? ' on' : ''}" data-recipe="${r.id}" ${open ? '' : 'disabled'} title="${open ? '' : esc('Benötigt Forschung: ' + (need?.name || ''))}">${Object.entries(r.in).map(([id, n]) => `${n}×${this.ii(id, 'ic s')}`).join(' + ')}<span class="ft-arrow">→</span>${Object.entries(r.out).map(([id, n]) => `${n}×${this.ii(id, 'ic s')}<b style="font-size:12.5px">${esc(ITEM[id].name)}</b>`).join('')}<span class="t">${open ? r.t + ' s' : 'gesperrt'}</span></button>`;
      }).join('')}</div>`;
    } else if (k === 'extract') {
      const r = e.recipe ? RECIPE[e.recipe] : null;
      h += `<div class="ft-bar"><i data-v="prog" style="width:0%"></i></div>`;
      if (r) {
        const out = Object.keys(r.out)[0];
        h += `<div class="ft-slots"><span class="ft-arrow">Fördert</span><span class="ft-slot" data-v="out">${this.ii(out, 'ic s')}<span>0</span></span><b>${esc(ITEM[out].name)}</b></div>`;
        h += `<div class="ft-kv"><span>Vorkommen</span><span>${esc(DEPOSITS[r.deposit].name)}</span><span>Ertrag</span><span>${pct(e.f)}</span><span>Leistung</span><span data-v="rate"></span><span>Strom</span><span>${d.kw} kW</span></div>`;
      }
    } else if (k === 'recycle') {
      h += `<div class="ft-bar"><i data-v="prog" style="width:0%"></i></div><div class="ft-kv"><span>Im Zerlegen</span><span data-v="rin"></span><span>Teile in der Ausgabe</span><span data-v="rout"></span><span>Strom</span><span>${d.kw} kW</span></div>`;
    } else if (k === 'storage') {
      h += `<div class="ft-kv"><span>Belegt</span><span data-v="fill"></span></div><div class="ft-slots" data-v="contents"></div>`;
    } else if (k === 'hq') {
      h += `<div class="ft-kv"><span>Waren im Lager</span><span data-v="hqn"></span><span>Lagerwert</span><span data-v="hqv"></span></div><div class="ft-slots" data-v="contents"></div><div class="ft-acts"><button type="button" class="ft-btn pri" data-act="market">${ICON.cart}Markt und Lager</button></div>`;
    } else if (k === 'sell') {
      h += `<p>Tipp: Lege den Ausgang einer Produktionslinie direkt hierher. Verkaufte Waren drücken kurzfristig den Preis.</p>`;
    } else if (k === 'burner') {
      h += `<div class="ft-kv"><span>Leistung jetzt</span><span data-v="pout"></span><span>Auslastung</span><span data-v="load"></span><span>Brennstoff</span><span data-v="fuel"></span><span>Brennt noch</span><span data-v="burn"></span></div>`;
    } else if (k === 'wind' || k === 'solar') {
      h += `<div class="ft-kv"><span>Leistung jetzt</span><span data-v="pout"></span><span>${k === 'wind' ? 'Wind' : 'Sonne'}</span><span data-v="env"></span></div>`;
    } else if (k === 'battery') {
      h += `<div class="ft-bar good"><i data-v="charge" style="width:0%"></i></div><div class="ft-kv"><span>Ladung</span><span data-v="chg"></span><span>Fluss</span><span data-v="flow"></span></div>`;
    } else if (k === 'belt') {
      h += `<div class="ft-kv"><span>Geschwindigkeit</span><span>${d.speed} Felder/s</span><span>Durchsatz bis</span><span>${Math.round(d.speed * 4 * 60)} / min</span><span>Auf diesem Feld</span><span data-v="bitems"></span></div>`;
    } else if (k === 'sorter' || k === 'arm') {
      h += `<div class="ft-eyebrow">${k === 'sorter' ? 'Diese Ware geht geradeaus' : 'Nur diese Ware greifen'}</div><div class="ft-filter">${this.filterButtons(e)}</div>`;
      if (k === 'arm') h += `<p>Neben der Zentrale greift der Arm Waren aus dem Lager, wenn ein Filter gesetzt ist.</p>`;
    } else if (k === 'splitter' || k === 'merger') {
      h += `<p>${k === 'splitter' ? 'Eingang hinten, Ausgänge links, vorne und rechts (gelber Pfeil zeigt nach vorne).' : 'Eingänge links, hinten und rechts, Ausgang vorne (gelber Pfeil).'}</p>`;
    }
    h += this.ioText(e);
    if (d.area != null) h += `<div class="ft-kv"><span>Netz: Erzeugung</span><span data-v="netp"></span><span>Netz: Verbrauch</span><span data-v="netd"></span><span>Versorgt</span><span data-v="netc"></span></div>`;
    if (k !== 'hq') {
      h += `<div class="ft-acts"><button type="button" class="ft-btn" data-act="rotate">${ICON.rotate}Drehen</button><button type="button" class="ft-btn" data-act="move">${ICON.move}Verschieben</button><button type="button" class="ft-btn warnb" data-act="demolish">${ICON.trash}Abreissen${sim.sandbox ? '' : ` +${fmt(Math.round(d.cost * REFUND))}`}</button></div>`;
    }
    el.innerHTML = h;
    this.liveInfo(e);
  }
  // where goods go in and out, in plain words with the colours of the arrows
  ioText(e) {
    const k = e.def.kind;
    const IN = '<b class="good">Eingang</b>', OUT = '<b class="warn">Ausgang</b>';
    let t = '';
    if (k === 'craft' || k === 'recycle') {
      const r = e.recipe ? RECIPE[e.recipe] : null;
      const need = r ? Object.keys(r.in).map((id) => this.ii(id, 'ic s')).join('') : '';
      t = `${IN}: jede Seite mit grüner Leiste. Ein Band muss in die Maschine <i>hinein</i>zeigen.${need ? ` Nimmt an: ${need}` : k === 'recycle' ? ' Nimmt jedes hergestellte Produkt.' : ''}<br>${OUT}: die gelbe Rinne (gelber Pfeil). Dort ein Band <i>weg</i>führen, nie hinein.`;
    } else if (k === 'extract') t = `Nur ein ${OUT}: die gelbe Rinne. Ein Band führt von dort weg zur nächsten Maschine.`;
    else if (k === 'storage') t = `${IN}: alle Seiten mit grüner Leiste. ${OUT}: gelbe Rinne beim Rolltor, gibt die Waren der Reihe nach wieder aufs Band.`;
    else if (k === 'hq') t = `${IN} auf allen Seiten, kein Ausgang. Was hier ankommt, liegt im Lager für Forschung und Aufträge.`;
    else if (k === 'sell') t = `${IN} auf allen Seiten, kein Ausgang. Alles wird sofort verkauft.`;
    else if (k === 'burner') t = `${IN} für Brennstoff auf allen Seiten. Erzeugt Strom, kein Warenausgang.`;
    else if (k === 'splitter') t = `${IN}: hinten (grün). ${OUT}: links, vorne und rechts (gelb), abwechselnd.`;
    else if (k === 'merger') t = `${IN}: links, hinten und rechts (grün). ${OUT}: vorne (gelb).`;
    else if (k === 'sorter') t = `${IN}: hinten (grün). ${OUT}: vorne für die gewählte Ware, links und rechts für alles andere.`;
    else if (k === 'arm') t = `Greift hinten (grün) aus Band, Maschine oder Lager und legt vorne (gelb) ab.`;
    else if (k === 'belt') t = `Fährt in Pfeilrichtung. Zeigt das Ende in eine Maschine, liefert es dorthin.`;
    if (!t) return '';
    return `<div class="ft-io"><span class="ft-eyebrow">Ein- und Ausgänge</span><p>${t}</p><p class="dim" style="font-size:11.5px">Taste <kbd>G</kbd> zeigt alle Pfeile jederzeit.</p></div>`;
  }
  // a short warning when something is connected the wrong way
  warnText(e) {
    const sim = this.sim, k = e.def.kind;
    if (k === 'belt') {
      if (e.bad === 'output') return 'Dieses Band führt in einen <b>Ausgang</b> (gelbe Rinne). Dort kommt nichts hinein. Drehe das Band oder die Maschine, oder führe das Band an eine Seite mit grüner Leiste.';
      if (e.bad === 'noinput') return `Dieses Band führt in ${esc(e.nextB.def.name)}, das hier nichts annimmt.`;
      if (e.why === 'wrong') return `Die Maschine am Ende nimmt <b>${esc(ITEMS[e.items[0]?.t]?.name || 'diese Ware')}</b> nicht an. Wähle ein passendes Rezept oder sortiere die Ware vorher aus.`;
      return '';
    }
    if (e.outCell != null) {
      const o = sim.ents.get(sim.grid[e.outCell]);
      if (o && o.def.kind === 'belt' && o.bad === 'output') return 'Ein Band führt in den <b>Ausgang</b> dieser Maschine (gelbe Rinne). Dort kommt nichts hinein. Lege das Band an eine Seite mit grüner Leiste.';
    }
    if (k === 'craft' || k === 'storage' || k === 'recycle' || k === 'extract') {
      if (e.status === 'blocked' && !e.outT) return 'Am <b>Ausgang</b> (gelbe Rinne) ist kein Band angeschlossen. Lege eines, das von dort wegführt.';
    }
    for (const b of sim.belts) if (b.nextB === e && b.why === 'wrong') return `Ein Band bringt <b>${esc(ITEMS[b.items[0]?.t]?.name || 'eine Ware')}</b>, die hier nicht passt. Es steht still.`;
    return '';
  }
  filterButtons(e) {
    const sim = this.sim;
    const avail = new Set();
    for (const r of RECIPES) if (sim.unlockR.has(r.id)) for (const id of Object.keys(r.out)) avail.add(id);
    return `<button type="button" data-filter="-1" class="${e.filter < 0 ? 'on' : ''}" title="Alle Waren" style="font:700 11px var(--ft-body)">Alle</button>` + ITEMS.filter((it) => avail.has(it.id)).map((it) => `<button type="button" data-filter="${it.idx}" class="${e.filter === it.idx ? 'on' : ''}" title="${esc(it.name)}">${this.ii(it.id).replace('class="ic"', '')}</button>`).join('');
  }
  liveInfo(e) {
    const sim = this.sim, el = this.$('ft-info'), d = e.def;
    const q = (v) => el.querySelector(`[data-v="${v}"]`);
    const wv = q('warn');
    if (wv) { const w = this.warnText(e); if (wv._w !== w) { wv._w = w; wv.innerHTML = w ? `<b class="bad">Achtung:</b> ${w}` : ''; wv.hidden = !w; wv.classList.add('warnbox'); } }
    const st = q('status');
    if (st) {
      let [cls, txt] = STATUS[e.status] || ['', e.status];
      if (e.status === 'lowpower') txt = `Zu wenig Strom: läuft mit ${pct(e.sat)}`;
      if (d.kind === 'belt') { cls = 'ok'; txt = e.items.length ? 'Transportiert' : 'Leer'; }
      if (d.kind === 'hq' || d.kind === 'sell' || d.kind === 'splitter' || d.kind === 'merger' || d.kind === 'pole') { cls = 'ok'; txt = d.kind === 'pole' ? (e.net >= 0 ? 'Verbunden' : 'Kein Netz') : 'Bereit'; }
      if (d.kind === 'storage') { cls = 'ok'; txt = e.outT ? 'Gibt Waren vorne aus' : 'Sammelt (Ausgang nicht angeschlossen)'; }
      if (d.kind === 'battery') { cls = e.flow > 0 ? 'ok' : e.flow < 0 ? 'warn' : ''; txt = e.flow > 0 ? 'Lädt' : e.flow < 0 ? 'Gibt Strom ab' : 'Bereit'; }
      if (d.kind === 'wind' || d.kind === 'solar') { cls = e.out > 1 ? 'ok' : ''; txt = e.out > 1 ? 'Erzeugt Strom' : d.kind === 'solar' ? 'Nacht: keine Leistung' : 'Windstill'; }
      if (d.kind === 'burner') { cls = e.status === 'nofuel' ? 'bad' : e.load > 0.01 ? 'ok' : ''; txt = e.status === 'nofuel' ? STATUS.nofuel[1] : e.load > 0.01 ? 'Erzeugt Strom' : 'Bereit, springt bei Bedarf an'; }
      st.className = 'ft-status ' + cls;
      st.textContent = txt;
    }
    const pg = q('prog');
    if (pg) pg.style.width = (Math.min(1, e.prog || 0) * 100).toFixed(1) + '%';
    for (const s of el.querySelectorAll('[data-v="in"]')) {
      const have = e.inb?.[+s.dataset.t] || 0;
      s.querySelector('span').textContent = have;
      s.classList.toggle('miss', have < +s.dataset.n && !e.working);
    }
    const o = q('out');
    if (o) o.querySelector('span').textContent = Array.isArray(e.out) ? e.out.length : e.out || 0;
    const rt = q('rate');
    if (rt && e.recipe) {
      const r = RECIPE[e.recipe], n = Object.values(r.out)[0];
      const per = (60 / r.t) * n * sim.speedMul * (d.kind === 'extract' ? e.f : 1);
      rt.textContent = `${per.toFixed(per < 10 ? 1 : 0).replace('.', ',')} / min`;
    }
    const set = (v, t) => { const x = q(v); if (x) x.textContent = t; };
    if (d.kind === 'recycle') { set('rin', e.inItem >= 0 ? ITEMS[e.inItem].name : '–'); set('rout', String(e.out.length)); }
    if (d.kind === 'storage' || d.kind === 'hq') {
      const counts = new Map();
      if (d.kind === 'storage') for (const t of e.q) counts.set(t, (counts.get(t) || 0) + 1);
      else for (let t = 0; t < NI; t++) if (sim.stock[t] >= 1) counts.set(t, Math.floor(sim.stock[t]));
      const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12);
      const c = q('contents');
      const hh = top.map(([t, n]) => `<span class="ft-slot">${this.ii(ITEMS[t].id, 'ic s')}${fmt(n)}</span>`).join('') || '<span class="dim" style="font-size:12.5px">leer</span>';
      if (c && c._h !== hh) { c.innerHTML = hh; c._h = hh; }
      if (d.kind === 'storage') set('fill', `${e.q.length} / ${d.cap * sim.storageMul}`);
      else { let n = 0, v = 0; for (let t = 0; t < NI; t++) { n += Math.floor(sim.stock[t]); v += sim.stock[t] * ITEMS[t].v; } set('hqn', fmt(n)); set('hqv', fmt(v) + ' Cr'); }
    }
    if (d.kind === 'burner') { set('pout', fmtKw(e.out || 0)); set('load', pct(e.load || 0)); set('fuel', e.fuel.length ? `${e.fuel.length} × ${ITEMS[e.fuel[0]].name}` : 'leer'); set('burn', e.load > 0.01 ? fmtDur(e.energy / Math.max(1, e.out)) : '–'); }
    if (d.kind === 'wind') { set('pout', fmtKw(e.out || 0)); set('env', pct(sim.wind)); }
    if (d.kind === 'solar') { set('pout', fmtKw(e.out || 0)); set('env', pct(sim.sun)); }
    if (d.kind === 'battery') { const c = q('charge'); if (c) c.style.width = ((e.charge / d.cap) * 100).toFixed(1) + '%'; set('chg', `${(e.charge / 1000).toFixed(1).replace('.', ',')} / ${d.cap / 1000} MJ`); set('flow', e.flow ? (e.flow > 0 ? '+' : '') + fmtKw(e.flow) : '0 kW'); }
    if (d.kind === 'belt') set('bitems', `${e.items.length} ${e.items.length === 1 ? 'Gegenstand' : 'Gegenstände'}`);
    if (d.area != null) {
      const n = sim.nets[e.net];
      set('netp', n ? fmtKw(n.prod) + ' von ' + fmtKw(n.cap) : '–');
      set('netd', n ? fmtKw(n.demand) + (n.sat < 0.999 ? ` (nur ${pct(n.sat)} gedeckt)` : '') : '–');
      set('netc', n ? `${n.cons.length} Maschinen` : '–');
    }
  }

  // ---------- research ----------
  research() {
    const sim = this.sim;
    const sig = [...sim.done].join(',') + '|' + (sim.research?.id || '');
    const card = this.$('ft-mcard');
    if (card.dataset.kind === 'research' && card.dataset.sig === sig) { this.liveResearch(); return; }
    card.dataset.kind = 'research'; card.dataset.sig = sig;
    const unl = (r) => {
      const u = r.unlock, parts = [];
      for (const b of u.b || []) parts.push(this.bi(b, 'ic s').replace('alt=""', `alt="" title="${esc(BUILDING[b].name)}"`));
      for (const x of u.r || []) { const out = Object.keys(RECIPE[x].out)[0]; parts.push(this.ii(out, 'ic s')); }
      if (u.speed) parts.push(`<span class="ft-slot">+${Math.round(u.speed * 100)} % Tempo</span>`);
      if (u.storage) parts.push(`<span class="ft-slot">Lager ×${u.storage}</span>`);
      return parts.join('');
    };
    let h = `<div class="mhd"><h2>Forschung</h2><span class="dim" style="font-size:13px">Forschung kostet Geld und Produkte aus der Zentrale oder deinen Lagerhäusern. Es läuft immer eine Forschung gleichzeitig.</span><button type="button" class="ft-btn sp" data-act="closemodal">${ICON.x}Schliessen</button></div><div class="mbody"><div class="ft-tree">`;
    for (const T of TIERS) {
      h += `<section class="ft-tier"><header><b>Stufe ${T.n} · ${esc(T.name)}</b><span>${esc(T.desc)}</span></header>`;
      for (const r of RESEARCH.filter((x) => x.tier === T.n)) {
        const s = sim.researchState(r.id);
        h += `<div class="ft-node ${s}" data-res="${r.id}"><b>${esc(r.name)}</b><p>${esc(r.desc)}</p><div class="ft-unl">${unl(r)}</div>`;
        if (s === 'done') h += `<span class="good" style="font-size:12px;font-weight:700">Erforscht</span>`;
        else if (s === 'running') h += `<div class="ft-bar blue"><i data-v="rprog" style="width:0%"></i></div><div style="display:flex;justify-content:space-between;align-items:center;font-size:12px"><span data-v="rleft"></span><button type="button" class="ft-btn" data-act="rcancel">Abbrechen</button></div>`;
        else {
          h += `<div class="cost">${r.cost ? `<span class="ft-slot" data-v="rmoney" data-n="${r.cost}">${fmtK(r.cost)} Cr</span>` : ''}${Object.entries(r.items).map(([id, n]) => `<span class="ft-slot" data-v="ritem" data-t="${ITEM[id].idx}" data-n="${n}">${this.ii(id, 'ic s')}<span></span>/${n}</span>`).join('')}<span class="ft-slot dim">${fmtDur(r.t)}</span></div>`;
          if (s === 'locked') h += `<span class="req">Benötigt: ${r.req.map((q) => esc(RES[q].name)).join(', ')}</span>`;
          else h += `<button type="button" class="ft-btn pri" data-research="${r.id}" data-v="rbtn">Erforschen</button>`;
        }
        h += `</div>`;
      }
      h += `</section>`;
    }
    h += `</div></div>`;
    card.innerHTML = h;
    this.liveResearch();
  }
  liveResearch() {
    const sim = this.sim, card = this.$('ft-mcard');
    for (const el of card.querySelectorAll('[data-v="ritem"]')) {
      const have = sim.available(+el.dataset.t);
      el.querySelector('span').textContent = fmt(Math.min(have, 99999));
      el.classList.toggle('miss', have < +el.dataset.n);
    }
    for (const el of card.querySelectorAll('[data-v="rmoney"]')) el.classList.toggle('miss', !sim.sandbox && sim.money < +el.dataset.n);
    for (const el of card.querySelectorAll('[data-v="rbtn"]')) {
      const missing = sim.missingFor(el.dataset.research), miss = missing.length;
      el.title = miss ? 'Es fehlt: ' + missing.map((m) => (m.what === 'money' ? `${fmt(m.need - m.have)} Cr` : `${fmt(m.need - m.have)} × ${ITEM[m.what].name}`)).join(', ') + ' (Waren zählen aus Zentrale und Lagerhäusern)' : '';
      el.disabled = !!miss || !!sim.research;
      el.textContent = sim.research ? 'Andere Forschung läuft' : miss ? 'Es fehlt noch etwas' : 'Erforschen';
    }
    if (sim.research) {
      const r = RES[sim.research.id];
      const p = card.querySelector('[data-v="rprog"]'); if (p) p.style.width = ((sim.research.t / r.t) * 100).toFixed(1) + '%';
      const l = card.querySelector('[data-v="rleft"]'); if (l) l.textContent = 'noch ' + fmtDur(r.t - sim.research.t);
    }
  }

  // ---------- market ----------
  marketItems() {
    const sim = this.sim, avail = new Set();
    for (const r of RECIPES) if (sim.unlockR.has(r.id)) for (const id of Object.keys(r.out)) avail.add(ITEM[id].idx);
    for (let t = 0; t < NI; t++) if (sim.stock[t] >= 1 || sim.st.produced[t] > 0) avail.add(t);
    return [...avail].sort((a, b) => a - b);
  }
  market() {
    const sim = this.sim, card = this.$('ft-mcard');
    const items = this.marketItems();
    const sig = items.join(',') + '|' + (sim.marketEvent?.t ?? '') + '|' + this.marketTab;
    if (card.dataset.kind === 'market' && card.dataset.sig === sig) { this.liveMarket(); return; }
    card.dataset.kind = 'market'; card.dataset.sig = sig;
    const tab = this.marketTab || 'all';
    const shown = items.filter((t) => tab === 'all' || (tab === 'raw' ? ITEMS[t].raw : tab === 'stock' ? sim.stock[t] >= 1 : !ITEMS[t].raw));
    const ev = sim.marketEvent;
    let h = `<div class="mhd"><h2>Markt und Lager</h2><div class="ft-tabs">${[['all', 'Alle'], ['raw', 'Rohstoffe'], ['made', 'Produkte'], ['stock', 'Im Lager']].map(([k, l]) => `<button type="button" data-mtab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><button type="button" class="ft-btn sp" data-act="closemodal">${ICON.x}Schliessen</button></div><div class="mbody" style="display:grid;gap:10px;align-content:start">`;
    if (ev) h += `<div class="ft-banner">${this.ii(ITEMS[ev.t].id)}<span><b>Hohe Nachfrage:</b> ${esc(ITEMS[ev.t].name)} bringt +${Math.round((ev.mul - 1) * 100)} %, noch <span data-v="evleft"></span>.</span></div>`;
    h += `<p class="dim" style="margin:0;font-size:12.5px">Waren, die per Band in die Zentrale kommen, landen im Lager. Forschung und Kundenaufträge nehmen sich von dort. Lagerhäuser zählen für Forschung und Aufträge mit. «Überschuss» verkauft in der Zentrale alles über 200 Stück automatisch. Wer viel von einer Ware verkauft, drückt ihren Preis, er erholt sich innerhalb von Minuten.</p>`;
    h += `<table class="ft-tab"><thead><tr><th>Ware</th><th class="r" title="Im Lager der Zentrale">Zentrale</th><th class="r" title="In allen Lagerhäusern zusammen">Lagerhäuser</th><th class="r">Auf Bändern</th><th class="r">Wert</th><th class="r">Preis jetzt</th><th class="r">Prod. / min</th><th class="r">Verbr. / min</th><th>Zentrale</th><th class="r">Verkaufen</th></tr></thead><tbody>`;
    for (const t of shown) {
      const it = ITEMS[t];
      h += `<tr><td><span class="nm">${this.ii(it.id)}${esc(it.name)}</span></td><td class="r" data-v="mstock" data-t="${t}"></td><td class="r" data-v="mstore" data-t="${t}"></td><td class="r dim" data-v="mbelt" data-t="${t}"></td><td class="r">${it.v.toFixed(it.v < 10 ? 1 : 0).replace('.', ',')}</td><td class="r" data-v="mprice" data-t="${t}"></td><td class="r" data-v="mprod" data-t="${t}"></td><td class="r dim" data-v="muse" data-t="${t}"></td>
        <td><select data-sellmode="${t}" aria-label="Verhalten in der Zentrale">${[[0, 'Lagern'], [1, 'Überschuss verkaufen'], [2, 'Alles verkaufen']].map(([v, l]) => `<option value="${v}"${sim.sellMode[t] === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
        <td class="r" style="white-space:nowrap"><button type="button" class="ft-btn" data-sell="${t}" data-n="10">10</button> <button type="button" class="ft-btn" data-sell="${t}" data-n="all">Alle</button></td></tr>`;
    }
    if (!shown.length) h += `<tr><td colspan="10" class="dim">Hier ist noch nichts.</td></tr>`;
    h += `</tbody></table></div>`;
    card.innerHTML = h;
    this.liveMarket();
  }
  liveMarket() {
    const sim = this.sim, card = this.$('ft-mcard');
    const belts = sim.onBelts(), stores = sim.inStorage();
    for (const el of card.querySelectorAll('[data-v]')) {
      const t = +el.dataset.t, v = el.dataset.v;
      if (v === 'mstock') el.textContent = fmt(Math.floor(sim.stock[t]));
      else if (v === 'mstore') el.textContent = fmt(stores[t]);
      else if (v === 'mbelt') el.textContent = fmt(belts[t]);
      else if (v === 'mprice') { const m = sim.priceMul(t); el.innerHTML = `${sim.price(t).toFixed(1).replace('.', ',')} <span class="${m >= 0.999 ? 'good' : m < 0.7 ? 'bad' : 'warn'}" style="font-size:11px">${m >= 1.001 ? '▲' : m >= 0.999 ? '' : '▼'}${Math.round(m * 100)} %</span>`; }
      else if (v === 'mprod') el.textContent = fmt(sim.itemRate(t));
      else if (v === 'muse') el.textContent = fmt(sim.itemUse(t));
      else if (v === 'evleft' && sim.marketEvent) el.textContent = fmtDur(sim.marketEvent.until - sim.time);
    }
    for (const b of card.querySelectorAll('[data-sell]')) b.disabled = sim.stock[+b.dataset.sell] < 1;
  }

  // ---------- orders ----------
  orders() {
    const sim = this.sim, card = this.$('ft-mcard');
    const sig = [...sim.goals].join(',') + '|' + sim.offers.map((o) => o.id).join(',') + '|' + sim.contracts.map((o) => o.id).join(',');
    if (card.dataset.kind === 'orders' && card.dataset.sig === sig) { this.liveOrders(); return; }
    card.dataset.kind = 'orders'; card.dataset.sig = sig;
    let h = `<div class="mhd"><h2>Aufträge</h2><span class="dim" style="font-size:13px">Ziele bringen Belohnungen. Kunden zahlen für Lieferungen an die Zentrale deutlich mehr als der Markt.</span><button type="button" class="ft-btn sp" data-act="closemodal">${ICON.x}Schliessen</button></div><div class="mbody"><div class="ft-orders">`;
    h += `<section class="ft-list"><div class="ft-eyebrow">Kundenaufträge · aktiv ${sim.contracts.length} / 3</div>`;
    for (const c of sim.contracts) {
      const it = ITEMS[c.item];
      h += `<div class="ft-contract act" data-c="${c.id}"><div class="top">${this.ii(it.id, 'ic l')}<div><b>${c.n} × ${esc(it.name)}</b><div class="dim" style="font-size:12px">${esc(c.client)} · per Band in die Zentrale oder aus dem Lager</div></div><span class="ft-slot" style="color:var(--ft-acc)">${fmt(c.reward)} Cr</span></div><div class="ft-bar blue"><i data-v="cprog" data-c="${c.id}" style="width:0%"></i></div><div class="meta"><span data-v="cgot" data-c="${c.id}"></span><span data-v="cleft" data-c="${c.id}"></span></div><div class="ft-acts"><button type="button" class="ft-btn" data-deliver="${c.id}" data-v="cdel" data-c="${c.id}" title="Nimmt die Ware aus der Zentrale und aus deinen Lagerhäusern">Aus dem Lager liefern</button><button type="button" class="ft-btn" data-cancel="${c.id}">Aufgeben</button></div></div>`;
    }
    if (!sim.contracts.length) h += `<p class="dim" style="margin:0;font-size:13px">Kein Auftrag angenommen. Wähle unten ein Angebot.</p>`;
    h += `<div class="ft-eyebrow" style="margin-top:8px">Angebote</div>`;
    for (const o of sim.offers) {
      const it = ITEMS[o.item];
      h += `<div class="ft-contract"><div class="top">${this.ii(it.id, 'ic l')}<div><b>${o.n} × ${esc(it.name)}</b><div class="dim" style="font-size:12px">${esc(o.client)} · Zeit: ${fmtDur(o.limit)} · Marktwert ${fmt(o.n * it.v)} Cr</div></div><span class="ft-slot" style="color:var(--ft-acc)">${fmt(o.reward)} Cr</span></div><div class="ft-acts"><button type="button" class="ft-btn pri" data-accept="${o.id}" ${sim.contracts.length >= 3 ? 'disabled' : ''}>Annehmen</button></div></div>`;
    }
    if (!sim.offers.length) h += `<p class="dim" style="margin:0;font-size:13px">Neue Angebote kommen alle ein bis drei Minuten.</p>`;
    h += `</section><section class="ft-list"><div class="ft-eyebrow">Ziele · ${sim.goals.size} / ${GOALS.length}</div>`;
    for (const g of GOALS) {
      const done = sim.goals.has(g.id);
      h += `<div class="ft-goal${done ? ' done' : ''}"><span class="ck"></span><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(g.name)}</b><span class="rw">${g.reward ? '+' + fmt(g.reward) + ' Cr' : ''}</span></div><span>${esc(g.desc)}${done ? '' : ` · <b class="num" data-v="gprog" data-g="${g.id}"></b>`}</span></div>`;
    }
    h += `</section></div></div>`;
    card.innerHTML = h;
    this.liveOrders();
  }
  liveOrders() {
    const sim = this.sim, card = this.$('ft-mcard');
    for (const el of card.querySelectorAll('[data-v]')) {
      const v = el.dataset.v;
      if (v === 'gprog') { const g = GOALS.find((x) => x.id === el.dataset.g); el.textContent = goalText(g, Math.min(g.n, sim.goalProgress(g))); continue; }
      const c = sim.contracts.find((x) => x.id === +el.dataset.c);
      if (!c) continue;
      if (v === 'cprog') el.style.width = ((c.got / c.n) * 100).toFixed(1) + '%';
      if (v === 'cgot') { const z = Math.floor(sim.stock[c.item]), l = sim.inStores(c.item); el.textContent = `${c.got} / ${c.n} geliefert · auf Lager: ${fmt(z)} in der Zentrale, ${fmt(l)} in Lagerhäusern`; }
      if (v === 'cleft') el.textContent = 'noch ' + fmtDur(c.limit - c.t);
      if (v === 'cdel') { const a = sim.available(c.item); el.disabled = a < 1; el.textContent = a < 1 ? 'Nichts auf Lager' : `Aus dem Lager liefern (${fmt(Math.min(a, c.n - c.got))})`; }
    }
  }

  // ---------- statistics ----------
  stats() {
    const sim = this.sim, card = this.$('ft-mcard');
    if (card.dataset.kind !== 'stats') {
      card.dataset.kind = 'stats'; card.dataset.sig = '';
      card.innerHTML = `<div class="mhd"><h2>Statistik</h2><span class="dim" style="font-size:13px">Werte der letzten Minute und Verlauf seit Spielbeginn (ein Punkt pro halbe Spielminute).</span><button type="button" class="ft-btn sp" data-act="closemodal">${ICON.x}Schliessen</button></div><div class="mbody"><div class="ft-stats">
        <div class="ft-sbox"><span class="ft-eyebrow">Firmenwert</span><span class="ft-big" data-v="worth"></span><canvas data-chart="worth"></canvas></div>
        <div class="ft-sbox"><span class="ft-eyebrow">Geld pro Minute</span><div class="ft-legend"><span><i style="background:#3fd18b"></i>Einnahmen <b data-v="inc"></b></span><span><i style="background:#ff6a5a"></i>Wartung <b data-v="exp"></b></span><span><i style="background:#8ab0ff"></i>Investitionen <b data-v="inv"></b></span></div><canvas data-chart="money"></canvas></div>
        <div class="ft-sbox"><span class="ft-eyebrow">Produktion pro Minute</span><span class="ft-big" data-v="rate"></span><canvas data-chart="prod"></canvas></div>
        <div class="ft-sbox"><span class="ft-eyebrow">Strom</span><span class="ft-big" data-v="kw"></span><canvas data-chart="kw"></canvas></div>
        <div class="ft-sbox"><span class="ft-eyebrow">Gesamt</span><div class="ft-kv" data-v="totals"></div></div>
        <div class="ft-sbox"><span class="ft-eyebrow">Herstellung pro Minute</span><div class="ft-kv" data-v="items"></div></div>
      </div></div>`;
    }
    this.liveStats();
  }
  liveStats() {
    const sim = this.sim, card = this.$('ft-mcard');
    const set = (v, t) => { const e = card.querySelector(`[data-v="${v}"]`); if (e && e._t !== t) { e.innerHTML = t; e._t = t; } };
    set('worth', fmtK(sim.worth()) + ' Cr');
    set('inc', fmt(sim.incomePerMin()) + ' Cr');
    set('exp', fmt(sim.expensePerMin()) + ' Cr');
    set('inv', fmt(sim.investPerMin()) + ' Cr');
    set('rate', fmt(sim.ratePerMin()) + ' Gegenstände');
    set('kw', fmtKw(sim.power.prod) + ' / ' + fmtKw(sim.power.cap));
    const st = sim.st;
    const eb = sim.earnedBy || {}, sb = sim.spentBy || {};
    set('totals', [
      ['Spielzeit', fmtDur(st.playTime)], ['Verkauft für', fmt(st.soldValue) + ' Cr'], ['Aus Aufträgen', fmt(eb.contract || 0) + ' Cr'], ['Belohnungen', fmt(eb.goal || 0) + ' Cr'],
      ['Ausgaben Bau', fmt(sb.build || 0) + ' Cr'], ['Ausgaben Forschung', fmt(sb.research || 0) + ' Cr'], ['Ausgaben Land', fmt(sb.land || 0) + ' Cr'], ['Wartung', fmt(sb.upkeep || 0) + ' Cr (' + fmt(sim.upkeepPerMin || 0) + ' / min)'],
      ['Gegenstände hergestellt', fmt(st.items)], ['Gebäude', fmt(sim.ents.size - sim.belts.length)], ['Förderbänder', fmt(sim.belts.length)], ['Aufträge erfüllt', fmt(st.contractsDone)], ['Rekord aktive Maschinen', fmt(st.maxActive)],
    ].map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join(''));
    const rows = ITEMS.map((it, t) => [t, sim.itemRate(t)]).filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 12);
    set('items', rows.length ? rows.map(([t, n]) => `<span style="display:flex;gap:6px;align-items:center">${this.ii(ITEMS[t].id, 'ic s')}${esc(ITEMS[t].name)}</span><span>${fmt(n)}</span>`).join('') : '<span>Noch keine Produktion</span><span></span>');
    const H = sim.hist;
    const now = { worth: sim.worth(), inc: sim.incomePerMin(), exp: sim.expensePerMin(), inv: sim.investPerMin(), prod: sim.ratePerMin(), kw: sim.power.prod };
    const series = (k) => [...H.map((x) => x[k] ?? 0), now[k]];
    drawChart(card.querySelector('[data-chart="worth"]'), [{ v: series('worth'), c: '#ffd23a' }]);
    drawChart(card.querySelector('[data-chart="money"]'), [{ v: series('inc'), c: '#3fd18b' }, { v: series('exp'), c: '#ff6a5a' }, { v: series('inv'), c: '#8ab0ff' }]);
    drawChart(card.querySelector('[data-chart="prod"]'), [{ v: series('prod'), c: '#5ac8ff' }]);
    drawChart(card.querySelector('[data-chart="kw"]'), [{ v: series('kw'), c: '#ffb547' }]);
  }
}

export function goalText(g, v) {
  if (g.kind === 'sold' || g.kind === 'worth') return `${fmtK(v)} / ${fmtK(g.n)} Cr`;
  if (g.kind === 'power') return `${fmt(v)} / ${fmt(g.n)} kW`;
  if (g.kind === 'rate') return `${fmt(v)} / ${fmt(g.n)} pro min`;
  if (g.kind === 'auto' || g.kind === 'research') return v >= 1 ? 'erreicht' : 'offen';
  return `${fmt(v)} / ${fmt(g.n)}`;
}

function drawChart(cv, lines) {
  if (!cv) return;
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(50, Math.round(r.width * dpr)), Hh = Math.max(40, Math.round(r.height * dpr));
  if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, Hh);
  let max = 1;
  for (const l of lines) for (const v of l.v) if (v > max) max = v;
  max *= 1.1;
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1;
  for (let i = 1; i < 4; i++) { const y = Math.round((Hh * i) / 4) + 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.fillStyle = 'rgba(163,180,205,0.8)'; g.font = `${11 * dpr}px Archivo, sans-serif`;
  g.fillText(fmtK(max / 1.1), 4 * dpr, 12 * dpr);
  for (const l of lines) {
    const n = l.v.length;
    if (n < 2) { g.fillText('Der Verlauf erscheint nach 30 Sekunden Spielzeit', 4 * dpr, Hh / 2); continue; }
    g.strokeStyle = l.c; g.lineWidth = 2 * dpr; g.lineJoin = 'round';
    g.beginPath();
    l.v.forEach((v, i) => { const x = (i / (n - 1)) * (W - 4 * dpr) + 2 * dpr, y = Hh - (v / max) * (Hh - 6 * dpr) - 2 * dpr; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
    g.globalAlpha = 0.12; g.fillStyle = l.c; g.lineTo(W - 2 * dpr, Hh); g.lineTo(2 * dpr, Hh); g.closePath(); g.fill(); g.globalAlpha = 1;
  }
}
