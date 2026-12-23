import {$,$$,esc,action,tool,logo,icon,portrait,palette,sheet,toast,faction,confirmAction,clock} from './ui.js?v=26';
import {preferences,keyLabel} from './sound.js?v=26';
import {blueprint} from './draw.js?v=26';
import {character,trims} from './crew.js?v=26';
import {sky,wordmark,hangar} from './cosmos.js?v=26';

const compact=(k,title,i)=>action(k,title,i,'btn ghost compact');
const configSummary=s=>`${s.humans} ${s.humans===1?'Person':'Personen'} · ${s.bots} KI · ${s.traitors} ${s.traitors===1?'Saboteur':'Saboteure'}`;
const toggle=(key,name,checked,desc='')=>`<label class="check"><span><b>${esc(name)}</b>${desc?`<small>${esc(desc)}</small>`:''}</span><input type="checkbox" name="${key}" ${checked?'checked':''}></label>`;
const number=(key,title,val,min,max,delta=1)=>`<label class="field"><span>${title}</span><input type="number" name="${key}" min="${min}" max="${max}" step="${delta}" required value="${val}"></label>`;
function select(key,title,choices,val){
  return `<label class="field"><span>${esc(title)}</span><select name="${key}">${Object.entries(choices).map(([k,l])=>`<option value="${esc(k)}" ${String(k)===String(val)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`
}
export function topbar(title,buttons=''){
  return `<div class="topbar"><div class="hgroup">${logo(39)}<b class="brand">SPIELWERK</b>${title?`<i></i><span class="brand small">${esc(title)}</span>`:''}</div><div class="tools">${buttons}${tool('audio','Ton und Steuerung','settings')}</div></div>`
}
export function statusBar(x){
  const state=!x.online?'Verbindung getrennt':x.info.loading?'Lokale KI lädt …':x.info.ai?(x.info.audio?'KI & Sprache bereit':'KI bereit · Sprache offline'):x.info.expectsModel?'Sprachmodell offline · nur Ersatzsätze':'KI im Regelbetrieb';
  return `<span class="chip" data-status><i class="led ${!x.online?'err':x.info.ai?'':'wait'}"></i>${state}</span>`
}
export function menu(x){
  x.root.innerHTML=`<main class="home">
    ${sky(true)}
    ${topbar('',`<span class="private">${icon('lock',16)} Private Partien</span>`+tool('volume','Ton umschalten',x.muted?'mute':'sound')+(x.lab?'':tool('portal','Zum Spielwerk','exit')))}
    <section class="intro">
      ${wordmark()}
      <p>Wem vertraust du im All?</p>
      <div class="home-actions">
        <button data-do="create" class="btn heroAction">${icon('plus',30)}Neue Lobby</button>
        <button data-do="join" class="btn heroAction join">${icon('code',27)}Mit Code beitreten</button>
        ${x.info.orders?`<div class="practiceBar">${action('guide','Spielregeln','book','btn flat')}${action('training','Aufgaben üben','terminal','btn flat')}</div>`:
          action('guide','So wird gespielt','book','btn flat')}
      </div>
    </section>
    <footer class="spread"><div class="row">${statusBar(x)}<span class="dotsep"></span><span>${x.lab?'Lokale Testkonten':'Spielwerk-Konto'}</span></div>
      <span class="edition">${x.info.versions.game} &nbsp; / &nbsp; 4–12 Plätze</span></footer>
  </main>`
}
const soloNames={random:'Zufall',sab:'Imposter',crew:'Crew'};
function soloPicker(settings){
  // Ältere Testhosts verstehen dieses Feld noch nicht.
  if(!Object.hasOwn(settings,'solo'))return '';
  return `<div class="soloField" role="radiogroup" aria-labelledby="soloTitle" aria-describedby="soloInfo" hidden>
    <span id="soloTitle">Dein Team im Solospiel</span>
    <div class="soloChoices">${Object.entries(soloNames).map(([side,name])=>`<label class="teamPick ${side}">
      <input type="radio" name="solo" value="${side}" ${side===settings.solo?'checked':''}>
      <span>${icon('check',16)}${name}</span></label>`).join('')}</div>
    <span class="hint" id="soloInfo" aria-live="polite"></span>
  </div>`
}
function bindSolo(form){
  const pick=$('.soloField',form);
  if(!pick)return;
  const inputs=$$('input[name=solo]',pick);
  const update=()=>{
    const single=Number(form.elements.humans.value)===1;
    pick.hidden=!single;
    if(!single)inputs[0].checked=true;
    inputs.forEach(el=>{el.disabled=!single});
    const side=form.elements.solo.value;
    $('#soloInfo',pick).textContent=side==='random'?'Dein Team wird in jeder Runde neu ausgelost.':
      `Du spielst in dieser Lobby als ${soloNames[side]}. Sonderrollen bleiben zufällig.`;
    const help=$('[data-solo-tip]',form);
    if(help)help.hidden=single;
  };
  form.elements.humans.addEventListener('input',update);
  form.elements.humans.addEventListener('change',update);
  pick.addEventListener('change',update);
  update()
}
export function promptLobby(x,creating){
  const value=x.alias||'';
  const body=`<form id="lobbyEntry" class="group">
    <label class="field"><span>Dein Rufname</span><input id="alias" autocomplete="off" autocapitalize="words" maxlength="18" required placeholder="Name für diese Runde" value="${esc(value)}"></label>
    ${creating?`<div class="split">${number('humans','Menschen',x.info.defaults.humans,1,x.info.capacity||12)}${number('bots','KI-Spieler',x.info.defaults.bots,0,11)}</div>
      ${soloPicker(x.info.defaults)}
      <p class="hint" data-solo-tip>${Object.hasOwn(x.info.defaults,'solo')?'Allein? Stelle «Menschen» auf 1 und wähle dein Team. ':''}${x.lab?'Weitere Testplätze haben einen eigenen Startlink im Hostfenster.':'Teile den Lobbycode mit freigegebenen Freunden.'}</p>`:
      `<label class="field"><span>Privater Lobbycode</span><input id="joinCode" maxlength="6" required pattern="[A-Za-z2-9]{6}" autocomplete="off" autocorrect="off" placeholder="6 Zeichen" value="${esc(x.invite||'')}"></label>`}
    <button class="btn full" type="submit">${creating?'Lobby erstellen':'Lobby beitreten'}${icon('arrow')}</button>
    </form>`;
  const win=sheet(creating?'Neue Lobby':'Mit Code beitreten',body);
  if(creating)bindSolo($('#lobbyEntry',win));
  if(value&&!creating)$('#joinCode',win).focus();else $('#alias',win).focus();
  $('#lobbyEntry',win).onsubmit=e=>{
    e.preventDefault();
    const alias=$('#alias',win).value.trim();
    x.alias=alias;
    try{sessionStorage.setItem('ns-name',alias)}catch{}
    const data={type:creating?'create':'join',name:alias};
    if(creating){
      const f=e.currentTarget,humans=+f.humans.value,bots=+f.bots.value,n=humans+bots;
      if(n<4||n>12){toast('Zusammen brauchen wir 4 bis 12 Plätze.',true);return}
      data.settings={humans,bots,traitors:n>=7?2:1};
      if(humans===1&&f.elements.solo)data.settings.solo=f.elements.solo.value
    }else data.code=$('#joinCode',win).value.toUpperCase();
    x.send(data)
  }
}
export function lobby(x){
  const l=x.lobby,s=l.settings,map=x.map;
  const persons=[...l.seats,...Array.from({length:s.humans-l.seats.length},()=>({empty:true})),...l.bots.map(name=>({name,bot:true}))];
  const all=l.seats.length===s.humans&&l.seats.every(p=>p.ready&&p.online);
  const consent=s.history||s.transcripts;
  const checkKey=JSON.stringify([l.code,s,x.info.retention]);
  const agreed=x.lastRules===checkKey&&$('[name=consent]')?.checked;
  x.lastRules=checkKey;
  const available=palette.map((_,i)=>i).filter(i=>!l.seats.some(t=>t.color===i));
  const roster=persons.map((seat,i)=>{
     const n=seat.color??(seat.empty?0:available[i-s.humans]);
     const style=seat.trim??n;
     const me=seat.name===l.name;
     return `<${me?'button data-do="look" title="Farbe und Zubehör wählen"':'div'} class="dock ${me?'self':''} ${seat.empty?'empty':''} ${!seat.bot&&!seat.online?'away':''}" style="--slot:${i}">
       <span class="dockName">${seat.empty?'Frei':esc(seat.name)+(seat.bot?' (KI)':'')}</span>
       <span class="dockFigure">${seat.empty?icon('plus',28):character(palette[n],style,80,seat.ready?'jump':!seat.bot&&!seat.online?'sleep':'idle','dockArt')}
       ${seat.ready?`<i class="okBadge">${icon('check',18)}</i>`:''}</span>
       ${!seat.bot&&!seat.empty?`<small class="dockTag">${!seat.online?'Offline':seat.host?'Leitung':seat.ready?'Bereit':'Crew'}${me?' · Du':''}</small>`:''}
     </${me?'button':'div'}>`
  }).join('');
  x.root.innerHTML=`<main class="prep">${sky()}
    ${topbar('Nullsignal',tool('guide','Spielregeln','book')+tool('leave','Lobby verlassen','exit'))}
    <div class="lobbyMain">
      <div class="lobbyTitle spread"><div><div class="over">Private Partie</div><h1>Lobby</h1></div>
        <button class="codeBlock" data-do="copy" title="Code kopieren"><span class="eyebrow">Lobbycode</span><b>${esc(l.code)}</b>${icon('copy',18)}</button>
      </div>
      <div class="lobbyGrid">
        <section class="crew"><div class="spread"><h2>Besatzung</h2><span class="dim">${l.seats.length+l.bots.length} von ${s.humans+s.bots}</span></div>
          <div class="bay">${hangar}<div class="dockGrid" style="--cols:${persons.length<=6?3:4}">${roster}</div></div>
          <div class="spread dockTools">${compact('look','Meine Figur','settings')}<span class="hint">${l.seats.filter(seat=>seat.ready).length} von ${s.humans} bereit</span></div>
          <div class="privacy ${consent?'warning':''}"><div class="row">${icon('lock',16)}<b>Lokale Auswertung · ${x.info.retention} Tage</b></div>
          <p>Positionen, Aktionen, Rollen und KI-Entscheidungen werden auf dem Host gespeichert. ${s.transcripts?'Inklusive Namen, Gesprächsverlauf und Modellkontext.':'Persönliche Rufnamen und Gesprächsinhalte werden ausgelassen.'} ${s.history?'Frühere Spielweisen dürfen spätere Partien schwach beeinflussen.':''} Keine Mikrofonaufnahmen im Archiv.</p>
          ${s.voice?'<p>Sprache geht nur in Besprechungen an die Gruppe und die lokale Spracherkennung.</p>':''}
          ${consent&&!l.ready?toggle('consent','Ich stimme den aktivierten Speicheroptionen zu.',agreed):''}</div>
        </section>
        <section class="mapCard"><div class="spread"><h2>${esc(map.name)}</h2>${l.owner?compact('rules','Anpassen','settings'):compact('rules','Regeln','book')}</div>
          <div class="mapwindow"><canvas id="preview"></canvas><span>${esc(map.subtitle)}</span></div>
          <div class="facts">
            <strong>${configSummary(s)}</strong>
            ${l.owner&&s.humans===1&&s.solo?`<span class="soloBadge ${s.solo}">Dein Team · ${soloNames[s.solo]}</span>`:''}
            <span>${s.assignments} Aufträge pro Person · ${x.info.levels[s.level]}</span>
            <span>${s.talk} s Aussprache · ${s.vote} s Abstimmung</span>
            <span>${[s.voice?'Sprechfunk':'',s.text?'Textchat':'',s.roles.length?s.roles.length+' Sonderrollen':'Klassische Rollen'].filter(Boolean).join(' · ')}</span>
          </div>
        </section>
      </div>
      <div class="lobbyFoot spread"><div class="group">${statusBar(x)}<p class="hint">${all?(l.owner?'Alle sind bereit. Du kannst starten.':'Alle bereit. Die Leitung startet die Partie.'):
        l.seats.length<s.humans?'Noch nicht alle Plätze belegt.':l.ready?'Warte auf die übrige Crew.':'Bestätige deine Teilnahme.'}</p></div>
        <div class="row">${action('ready',l.ready?'Bereit zurücknehmen':'Bereit',l.ready?'loop':'check',l.ready?'btn ghost':'btn')}${l.owner?`<button class="btn" data-do="start" ${all?'':'disabled'}>Runde starten ${icon('arrow')}</button>`:''}</div>
      </div>
    </div></main>`;
  const preview=$('#preview');
  requestAnimationFrame(()=>{if(preview.isConnected)blueprint(preview,map)})
}
export function rules(x){
  const l=x.lobby,s=l.settings;
  const titles={parakeet:'Parakeet · mehrsprachig',small:'Whisper Small · Deutsch',swiss:'Whisper Schweiz · langsamer',turbo:'Whisper Turbo · Deutsch'};
  const recognizers=Object.fromEntries((x.info.recognizers||Object.keys(titles)).map(k=>[k,titles[k]]));
  const tabs=['Partie','Rollen','Funk & Daten'];
  const panels=[
    `<div class="split">${select('map','Einsatzort',Object.fromEntries(x.info.maps.map(m=>[m.id,m.name])),s.map)}
      ${select('level','KI-Schwierigkeit',x.info.levels,s.level)}
      ${number('humans','Menschen',s.humans,l.seats.length,x.info.capacity||12)}${number('bots','KI-Spieler',s.bots,0,11)}
      ${soloPicker(s)}
      ${number('traitors','Saboteure',s.traitors,1,3)}${number('assignments','Aufträge pro Person',s.assignments,2,6)}
      ${number('talk','Aussprache in Sekunden',s.talk,20,180)}${number('vote','Wahl in Sekunden',s.vote,10,60)}
      ${number('cooldown','Pause zwischen Angriffen in s',s.cooldown,16,60)}${number('duration','Einsatzdauer in Sekunden',s.duration,180,1200)}
    </div><p class="hint">4 bis 12 Plätze. Maximal eine Sabotagerolle je drei Plätze. Die Einsatzzeit pausiert während der Besprechung.</p>`,
    `<p class="hint">Aktive Sonderrollen werden bei der Verteilung berücksichtigt. Besatzung und Sabotage bleiben die Grundrollen.</p>
      <div>${Object.entries(x.info.roles).filter(([id])=>!['sab','crew'].includes(id)).map(([id,r])=>toggle('role-'+id,(faction(id)?'Sabotage · ':'')+r[0],s.roles.includes(id),r[2])).join('')}</div>
      ${toggle('reveal','Rolle nach einer Abwahl zeigen',s.reveal)}`,
    `<div>${toggle('voice','Sprachchat und KI-Stimmen',s.voice,'Nur während der Aussprache. Ton wird nicht archiviert.')}
      ${toggle('text','Textchat',s.text,'Erlaubt getippte Beiträge und Fragen an die KI.')}</div>
      ${select('stt','Lokale Spracherkennung',recognizers,s.stt)}
      <div>${toggle('history','Langzeitgedächtnis',s.history,'Pseudonyme Erfahrungen über mehrere Runden. Im Menü löschbar.')}
      ${toggle('transcripts','Gesprächsprotokoll',s.transcripts,'Namen, Chat, Transkripte und übergebene KI-Kontexte im lokalen Replay. Nur mit Zustimmung aller Mitspielenden.')}</div>
      <p class="note">Rollen, Wege und Ereignisse bleiben für ${x.info.retention} Tage auf dem Host. Mit einem geänderten Regelwerk muss die Gruppe erneut zustimmen.</p>`
  ];
  const d=sheet('Spielregeln',`<form id="rulesForm" class="group">
     <nav class="tabs">${tabs.map((n,i)=>`<button class="${i===0?'on':''}" data-tab="${i}" type="button">${n}</button>`).join('')}</nav>
     ${panels.map((html,i)=>`<fieldset class="group" ${i?'hidden':''} ${l.owner?'':'disabled'}>${html}</fieldset>`).join('')}
    </form>`,l.owner?'<button form="rulesForm" type="submit" class="btn">Regeln übernehmen</button>':'','wide');
  bindSolo($('#rulesForm',d));
  const show=i=>{$$('fieldset',d).forEach((v,j)=>v.hidden=i!==j);$$('[data-tab]',d).forEach((t,j)=>t.classList.toggle('on',i===j))};
  $$('[data-tab]',d).forEach(t=>t.onclick=()=>show(+t.dataset.tab));
  $('#rulesForm',d).addEventListener('invalid',e=>show($$('fieldset',d).indexOf(e.target.closest('fieldset'))),true);
  $('#rulesForm',d).onsubmit=e=>{
    e.preventDefault();if(!l.owner)return;
    const data=new FormData(e.currentTarget),opts={};
    for(const [key,val] of Object.entries(s)){
      if(key==='solo'){
        opts.solo=Number(data.get('humans'))===1?(data.get('solo')||'random'):'random';
        continue
      }
      opts[key]=key==='roles'?[...data.keys()].filter(n=>n.startsWith('role-')).map(n=>n.slice(5)):
          typeof val==='boolean'?data.has(key):typeof val==='number'?Number(data.get(key)):data.get(key)
    }
    if(opts.humans+opts.bots<4||opts.humans+opts.bots>12||opts.humans+opts.bots<3*opts.traitors){toast('Prüfe die Anzahl Plätze und Saboteure.',true);show(0);return}
    if(!opts.voice&&!opts.text){toast('Bitte mindestens einen Gesprächskanal wählen.',true);show(2);return}
    x.send({type:'configure',settings:opts});d.close()
  }
}

export function audioSettings(x){
  const parts={music:'Musik',sfx:'Effekte',people:'Mitspieler',bots:'KI-Stimmen',zoom:'Kamera'};
  const volume=(k)=>`<label class="controlRange"><span>${parts[k]}</span><input type="range" name="${k}" min="${k==='zoom'?70:0}" max="${k==='zoom'?145:100}" value="${preferences[k]}"><output>${preferences[k]} %</output></label>`;
  const d=sheet('Ton & Steuerung',`<div class="group">${['music','sfx','people','bots'].map(volume).join('')}
    <div class="spread"><span>Sprechtaste</span>${compact('bind',keyLabel(preferences.ptt),'key')}</div>
    ${toggle('caps','Sprachuntertitel',preferences.captions,'Getippte Nachrichten bleiben sichtbar.')}
    ${volume('zoom')}
    <div class="note">Richtung mit WASD oder Pfeiltasten wählen. Ein Klick auf den Boden startet den Weg. Mit M öffnest du die Karte. E bedient eine nahe Konsole, R meldet eine Hülle.</div>
    ${!x.lobby?compact('forget','Meine früheren Erfahrungen löschen','trash'):''}</div>`);
  $$('input[type=range]',d).forEach(input=>input.oninput=()=>{
    input.nextElementSibling.textContent=input.value+' %';x.sound.set(input.name,+input.value);
    if(x.world)x.world.zoom=preferences.zoom/100
  });
  $('[name=sfx]',d).onchange=()=>x.sound.fx('map');
  $('[name=caps]',d).onchange=e=>{x.sound.set('captions',e.target.checked);x.lastChat=''};
  const bind=$('[data-do=bind]',d);
  bind.onclick=()=>{bind.textContent='Taste drücken …';x.binding=true;bind.focus()};
  const onKey=e=>{
    if(!x.binding)return;
    if(e.code==='Escape'){x.binding=false;return}
    e.preventDefault();e.stopPropagation();
    if(!/^(Key[A-Z]|Digit[0-9]|Shift(Left|Right)|Control(Left|Right)|Space)$/.test(e.code)){toast('Bitte eine Buchstaben-, Ziffern- oder Umschalttaste wählen.');return}
    x.sound.set('ptt',e.code);bind.textContent=keyLabel(e.code);x.binding=false
  };
  d.addEventListener('keydown',onKey,true);
  d.addEventListener('close',()=>{x.binding=false;d.removeEventListener('keydown',onKey,true)},{once:true});
  const forget=$('[data-do=forget]',d);
  if(forget)forget.onclick=()=>confirmAction('Erfahrungen löschen?','Deine bisherigen Spielmuster auf diesem Host werden entfernt.','Löschen',()=>x.send({type:'forget'}))
}
export function guide(x){
  const d=sheet('So wird gespielt',`<section class="guide">
    <div class="over">01 / Verdeckte Rollen</div><h3>Bring die Station wieder online.</h3>
    <p>Als Besatzung gewinnt ihr, wenn alle echten Aufträge abgeschlossen sind oder ihr alle Saboteure abwählt. Ausgefallene Crewmitglieder erledigen weiterhin ihre eigenen Aufträge als Echo, ohne am Funk und an Wahlen teilzunehmen.</p>
    <p>Als Saboteur täuschst du Arbeit vor, störst die Systeme und trennst andere von der Station. Ihr gewinnt, sobald mindestens so viele Saboteure wie Crewmitglieder aktiv sind, die Kühlung ausfällt oder die Einsatzzeit abläuft.</p>
    <p>Das Sabotageteam erkennt sich an roten Namen. Unter dem Deck verbinden jeweils drei Luken ein Schachtnetz. V zum Einsteigen und Aussteigen, 1 oder 2 zum Wechseln. Nach zehn Sekunden steigst du automatisch aus. Sichtbare Ein- und Ausstiege können dich verraten. Erst nach 16 Sekunden ist die nächste Fahrt möglich.</p>
    <div class="over">02 / Einsatz</div><h3>Beobachte, wer deinen Weg kreuzt.</h3>
    <p>Mit WASD, Pfeiltasten oder einem Klick bewegst du dich. Ein Klick auf eine Aufgabe setzt den Kurs zur passenden Konsole. Mit E öffnest du sie. Der orange Pfeil zeigt zum Ziel. Mit M öffnest du den Deckplan. Die Markierung «DU» zeigt deinen Standort.</p>
    <p>Störungen schränken die Sicht ein. Behebe sie an der rot markierten Konsole. Die Kühlung hat eine kritische Frist. Der Name mit (KI) zeigt einen computergesteuerten Sitz.</p>
    <div class="over">03 / Besprechung</div><h3>Was hast du selbst gesehen?</h3>
    <p>Mit R meldest du eine Hülle in deiner Nähe. Am zentralen Funkterminal kannst du einmal eine Besprechung einberufen. Sprich mit gedrückter Taste <kbd>${esc(keyLabel(preferences.ptt))}</kbd> oder nutze den Textchat. Ein Name am Anfang deiner Frage spricht die Person direkt an.</p>
    <p>Öffne mit M auch im Gespräch oder bei der Wahl den Deckplan. Er zeigt, wo du beim Ruf standest. Bei einem Fund ist der gemeldete Raum gelb umrandet. Während des Gesprächs kannst du mit offener Karte weitersprechen.</p>
    <p>Die meisten Stimmen entscheiden. Gleichstand oder eine Mehrheit für Enthaltung lassen alle im Spiel. Fehlende Stimmen zählen als Enthaltung. Während der Wahl bleiben die Stimmen verdeckt.</p>
    <details><summary>Alle Rollen und Fähigkeiten</summary>${Object.values(x.info.roles).map(([label,goal,ability,strategy])=>`<h3>${esc(label)}</h3><p>${esc(goal)} ${esc(ability)} ${esc(strategy)}</p>`).join('')}</details>
    <details><summary>Protokoll und Datenschutz</summary><p>Die Spiellogik und KI laufen auf dem Host. Dort werden Rollen, Bewegungen, Ereignisse und technische Messungen für ${x.info.retention} Tage gespeichert. Protokolle der Gespräche und längerfristige Erfahrungen sind optional. Die Markierungsfunktion speichert deine ausdrückliche Notiz. Mikrofonaufnahmen werden nicht gespeichert.</p></details>
  </section>`,action('gotit','Verstanden','check'),'wide');
  $('[data-do=gotit]',d).onclick=()=>d.close()
}

export function dressing(x){
  const l=x.lobby,me=l.seats.find(p=>p.name===l.name);
  let {color,trim}=me;
  const d=sheet('Meine Figur',`<section class="dressing">
    <div id="fitPreview"></div>
    <div><h3>Lackierung</h3><div class="swatches">${palette.map((c,n)=>{
      const taken=l.seats.find(p=>p.color===n&&p.name!==me.name);
      return `<button style="--paint:${c}" data-color="${n}" title="${taken?esc(taken.name)+' trägt diese Farbe':'Farbe '+(n+1)}" aria-label="Farbe ${n+1}" ${taken?'disabled':''}>${taken?icon('lock',18):icon('check',22)}</button>`
    }).join('')}</div>
    <h3>Zubehör</h3><div class="trims">${trims.map((k,i)=>`<button data-trim="${i}" title="${esc(k)}" aria-label="${esc(k)}"></button>`).join('')}</div></div>
    </section><p class="hint">Andere Menschen behalten ihre Farbe. Ein Bot kann dir seine überlassen.</p>`,
    action('pick','Übernehmen','check'),'wide');
  const update=()=>{
    $('#fitPreview',d).innerHTML=character(palette[color],trim,190,'wave')+'<b>'+esc(me.name)+'</b><span>'+trims[trim]+'</span>';
    $$('[data-color]',d).forEach((el,i)=>el.setAttribute('aria-pressed',String(color===i)));
    $$('[data-trim]',d).forEach((el,i)=>{el.innerHTML=character(palette[color],i,60);el.setAttribute('aria-pressed',String(trim===i))});
  };
  $$('[data-color]',d).forEach((el,i)=>el.onclick=()=>{color=i;update()});
  $$('[data-trim]',d).forEach((el,i)=>el.onclick=()=>{trim=i;update()});
  $('[data-do=pick]',d).onclick=()=>{x.send({type:'look',color,trim});d.close()};
  update()
}
