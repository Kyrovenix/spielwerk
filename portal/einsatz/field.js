import {$,$$,action,tool,esc,icon,clock,dist,faction,portrait,names,who,sheet,toast} from './ui.js?v=26';
import {World,blueprint} from './draw.js?v=26';
import {challenge} from './instruments.js?v=26';
import {badge} from './crew.js?v=26';
import {ventButton,ventPanel} from './vents.js?v=26';

const actionLabels={hit:['Trennen','bolt','Q'],report:['Melden','flag','R'],use:['Bedienen','terminal','E'],skill:['Fähigkeit','shield','F'],alarm:['Stören','wave','X'],call:['Besprechung','radio','C']};
const skills={tech:'Fernzugriff',guard:'Schützen',mask:'Tarnen',mediator:'Fernruf',analyst:'Analysieren',breaker:'Funkstille'};
actionLabels.vent=['Schacht','vent','V'];
const alarmText={data:'Funkstille',cooling:'Kühlung kritisch',power:'Netzausfall'};
function controls(x){
  const s=x.state,me=s.me,sab=faction(me.role),p=me.pos;
  if(me.duct)return {};
  const bodies=[...s.bodies].sort((a,b)=>dist(p,a.pos)-dist(p,b.pos));
  const people=s.people.filter(q=>q.id!==me.id&&(!sab||!me.allies.includes(q.id))).sort((a,b)=>dist(p,a.pos)-dist(p,b.pos));
  const pad=Object.entries(x.map.pads).filter(([k,v])=>me.tasks.includes(k)||me.alive&&s.alarm?.key===k).sort((a,b)=>dist(p,a[1])-dist(p,b[1]))[0];
  const nearby=pad&&dist(p,pad[1])<1.9;
  const body=bodies.length&&dist(p,bodies[0].pos)<3.1?bodies[0].id:null;
  const person=people.length&&dist(p,people[0].pos)<(me.role==='guard'?3:1.68)?people[0].id:null;
  const hub=dist(p,x.map.spawn)<=2.5;
  const current={};
  function add(id,enabled,target=null,label='',time=0){
    current[id]={enabled:!!enabled,target,label:label||actionLabels[id][0],time:Math.ceil(time)}
  }
  if((!sab||me.alive)&&(!me.hatch||nearby))add('use',nearby,pad?.[0],nearby&&s.alarm?.key===pad[0]?'Beheben':sab?'Vortäuschen':'Bedienen');
  if(me.hatch)add('vent',!me.hidden&&!me.vent,me.hatch,'Schacht',Math.max(me.hidden,me.vent));
  if(me.alive){
    if(body)add('report',true,body);
    if(hub&&!body&&me.calls)add('call',!me.callIn&&!s.alarm,null,'Besprechung',me.callIn);
    if(skills[me.role]&&!(['tech','mediator','breaker'].includes(me.role)&&!me.charges)){
      const conditions={guard:person,analyst:body,tech:s.alarm,breaker:!s.alarm,mask:!me.hidden,mediator:!s.alarm&&!me.callIn};
      const target=me.role==='guard'?person:me.role==='analyst'?body:null;
      add('skill',!me.skill&&conditions[me.role],target,skills[me.role],me.skill||((me.role==='mediator')?me.callIn:0));
    }
    if(sab){
      add('alarm',!s.alarm&&!me.sabotage,null,'Stören',me.sabotage);
      add('hit',!me.hidden&&!me.attack&&person,person,'Trennen',me.attack||me.hidden);
    }
  }
  return current
}
function mapOptions(x){
  const s=x.state;
  const others=s.people.filter(p=>p.id!==s.me.id).map(p=>({pos:p.pos,color:s.roster.find(r=>r.id===p.id).color}));
  const own={pos:s.me.pos,color:s.roster.find(r=>r.id===s.me.id).color,active:true};
  return {people:[...others,own],
          tasks:s.me.tasks,alarm:s.alarm?.key,focus:x.world?.aim,geom:x.world?.g,vents:faction(s.me.role)};
}
function taskRows(x){
  const me=x.state.me,active=x.world?.aim;
  return me.tasks.map((id,i)=>{
    const order=me.orders?.[id],name=x.info.orders?.[order?.kind]?.[0]||x.info.tasks[id][0];
    return `<button class="mission ${active===id?'track':''}" data-do="go-${id}"><b>${i+1}</b><span>${esc(x.map.zones[id])}<small>${esc(name)}${order?.part?' · '+order.part+'/2':''}</small></span>${icon('target',15)}</button>`
  }).join('')||
    `<div class="hint">${faction(me.role)?'Deine Tarnaufträge sind erledigt.':'Alle eigenen Aufträge erledigt.'}</div>`;
}
function refresh(el,html){if(el&&el._html!==html){el.innerHTML=html;el._html=html}}
export function field(x,init,prev,newRound){
  const s=x.state,me=s.me,sab=faction(me.role);
  if(init){
    x.root.innerHTML=`<main class="fieldScreen"><canvas id="world" aria-label="Einsatz auf ${esc(x.map.name)}"></canvas>
      <div class="hudTop">
        <div class="hudLocation"><div class="over">${esc(x.map.name)}</div><strong id="zone"></strong></div>
        <div class="hudProgress"><div class="spread"><span>Aufträge</span><span id="count"></span></div><div class="rail"><i id="fill"></i></div></div>
        <div class="tools">${tool('mark','Fehler markieren (F8)','flag')}${tool('fullscreen','Vollbild','expand')}${tool('pause','Menü (Esc)','menu')}</div>
      </div>
      <div class="hudLeft">
        <button data-do="role" class="hudRole ${sab?'traitor':''}">${portrait(s.roster.find(r=>r.id===me.id).color,s.roster.find(r=>r.id===me.id).trim,48)}
         <span><small>Deine Rolle</small><b>${esc(x.info.roles[me.role][0])}</b></span>${icon('info',16)}</button>
        <div class="hudList"><button class="spread" data-do="fold">${sab?'Tarnaufträge':'Deine Aufträge'}${icon('minus',16)}</button><div id="taskRows"></div></div>
      </div>
      <button class="mini" data-do="map"><canvas id="mini"></canvas><span>${icon('map',16)} Deckplan <kbd>M</kbd></span></button>
      <div class="fieldClock">${icon('clock',15)}<time id="roundtime"></time></div>
      <div id="notice"></div><div id="fieldAlarm"></div>
      <div id="controls"></div>
      <div id="ductControls" hidden></div>
      <div class="shortcuts"><kbd>WASD</kbd> Bewegen <span>·</span> Klick auf Ziel</div>

    </main>`;
    x.world=new World($('#world'),x.map);x.world.zoom=x.prefs.zoom/100;
    if(x.folded??matchMedia('(max-width:790px),(max-height:530px)').matches)interact(x,'fold');
    x.world.aim=s.alarm?.key||me.tasks[0];
    x.miniAt=0;
    const el=$('#world');
    el.addEventListener('pointerdown',ev=>{
      if(!x.world.camera||ev.button!==0||x.state.me.duct)return;
      const [a,b]=x.world.at(ev.clientX,ev.clientY);
      if(x.world.g.free(a,b))x.send({type:'goto',x:a,y:b});
      else toast('Wähle einen begehbaren Bereich.')
    });
  }
  if(prev&&me.tasks.length<prev.me.tasks.length&&!newRound)toast('Modul abgeschlossen.');
  const nextStep=prev?.me.challenge?.to;
  if(nextStep&&me.orders?.[nextStep]?.part===2&&!me.challenge&&!newRound){
    x.world.aim=nextStep;x.sound.fx('done');
    toast('Weiter zum zweiten Schritt · '+x.map.zones[nextStep]);
  }
  if(!newRound&&prev?.me.alive&&!me.alive)toast('Kontakt getrennt. Deine Stimme ist jetzt stumm.');
  if(!newRound&&!prev?.alarm&&s.alarm){
    if(prev?.me.challenge?.key===s.alarm.key&&!me.challenge)toast('Auftrag unterbrochen. Die Anlage ist gestört.')
  }
  if(!newRound&&prev?.me.challenge?.repair&&!s.alarm&&!me.challenge&&me.alive){
    toast('Die Störung ist vorbei. Die Konsole ist wieder frei.')
  }
  if((x.world.aim&&!me.tasks.includes(x.world.aim)&&x.world.aim!=='hub')||!x.world.aim)x.world.aim=me.tasks[0];
  if(s.alarm&&me.alive&&!sab)x.world.aim=s.alarm.key;
  x.world.update(s);
  ventPanel(x,prev);
  $('#zone').textContent=me.zone;
  $('#count').textContent=s.progress+' / '+s.total;
  $('#fill').style.width=100*s.progress/s.total+'%';
  $('#roundtime').textContent=clock(s.left);
  refresh($('#taskRows'),taskRows(x));
  if(performance.now()>x.miniAt){
    const plan=$('#ns-modal[open] #plan');
    if(plan)paintPlan(x,plan);
    blueprint($('#mini'),x.map,{...mapOptions(x),mini:true,plain:true});x.miniAt=performance.now()+260
  }
  const note=!me.alive?(sab?'Kontakt verloren. Du bist nicht mehr im Einsatz.':me.tasks.length?'Echo · Erledige deine offenen Aufträge.':'Echo · Deine Aufträge sind abgeschlossen.'):
    me.hidden?'Getarnt · '+Math.ceil(me.hidden)+' s':me.clues.length?clue(x,me.clues.at(-1)):'';
  refresh($('#notice'),note?`<span>${esc(note)}</span>`:'');
  refresh($('#fieldAlarm'),s.alarm?`<button data-do="go-${s.alarm.key}">${icon('alert',20)}${alarmText[s.alarm.key]} · ${esc(x.map.zones[s.alarm.key])}<b>${clock(s.alarm.left)}</b></button>`:'');
  x.controls=controls(x);
  refresh($('#controls'),Object.entries(x.controls).map(([id,v])=>{
    const key=actionLabels[id][2];
    return `<button data-do="${id}" class="cmd ${id} ${v.enabled?'active':''}" ${!v.enabled?'disabled':''}>
      <div class="stamp">${badge(id)}${v.time?`<small>${v.time} s</small>`:''}<kbd>${key}</kbd></div><span>${esc(v.label)}</span></button>`
  }).join(''));
  if(me.challenge)challenge(x,me.challenge);
  else if(x.nonce){x.nonce=null;if($('#ns-modal').classList.contains('puzzle'))$('#ns-modal').close()}
}
function allies(x){
  if(!x.state.me.allies?.length)return '';
  return `<p class="bad">Dein Team · ${x.state.me.allies.map(id=>esc(names(x.state.roster,id))).join(', ')}</p>`
}
function clue(x,q){return 'Scan · '+names(x.state.roster,q.target)+' bei '+q.zone+' · '+clock(q.from)+'–'+clock(q.to)}
export function roleInfo(x){
  const me=x.state.me,[name,goal,ability,strategy]=x.info.roles[me.role];
  sheet(name,`<div class="over">${faction(me.role)?'Sabotage':'Besatzung'}</div><h3>Dein Ziel</h3><p>${esc(goal)}</p>
    ${allies(x)}<h3>Fähigkeit</h3><p>${esc(ability)}</p>
    ${faction(me.role)?'<h3>Schächte</h3><p>Mit V an der Luke einsteigen. Mit 1 oder 2 wechseln, mit V wieder aussteigen. Nach zehn Sekunden geht es automatisch nach oben. Du siehst im Schacht niemanden. Die Abklingzeit für Angriffe pausiert. Welche Luke du benutzt, können andere vor Ort sehen.</p>':''}
    <h3>Taktik</h3><p>${esc(strategy)}</p>
    <p class="hint">${me.calls?'Am Funkterminal in der Mitte kannst du einmal eine Besprechung ausrufen.':'Dein Ruf am Funkterminal ist aufgebraucht.'}</p>
    ${me.clues.map(q=>`<div class="note">${esc(clue(x,q))}</div>`).join('')}`)
}
function paintPlan(x,el){
  const s=x.state;
  el.project=blueprint(el,x.map,{...mapOptions(x),numbers:true,layer:x.simpleMap?null:x.world.layer,path:s.me.path});
  el.dataset.tick=String(s.t);
  const note=$('#planNote');
  if(note){
    const k=s.alarm?.key;
    const text='Du · '+s.me.zone+(k?' · Störung · '+x.map.zones[k]:'');
    if(note.textContent!==text)note.textContent=text;
    note.classList.toggle('urgent',!!k)
  }
}
export function showMap(x){
  if(x.state.me.duct)return;
  const d=sheet(x.map.name,`<div class="planTools"><div class="planStyle" aria-label="Kartenansicht">
    <button type="button" data-layer="full">Deck</button><button type="button" data-layer="simple">Schema</button></div>
    <b id="planNote" class="hint"></b></div>
    <canvas id="plan" aria-label="Karte mit Aufträgen und deiner Position"></canvas>
    <p class="hint">«DU» markiert deinen Standort. Wähle ein freies Feld oder einen Auftrag als Laufziel.${faction(x.state.me.role)?' A und B sind getrennte Schachtnetze. Klicke eine Luke an und steige dort mit V ein.':''}</p>
    <div class="planlist">${taskRows(x)}<button class="mission" data-do="go-hub">${icon('radio')}Funkterminal</button></div>`,'','wide deckplan');
  const el=$('#plan',d),options=$$('[data-layer]',d);
  function style(simple){
    x.simpleMap=simple;
    for(const btn of options)btn.setAttribute('aria-pressed',String((btn.dataset.layer==='simple')===simple));
    paintPlan(x,el)
  }
  for(const btn of options)btn.onclick=()=>style(btn.dataset.layer==='simple');
  style(!!x.simpleMap);
  el.onclick=e=>{
    const box=el.getBoundingClientRect(),[a,b]=el.project(e.clientX-box.left,e.clientY-box.top);
    if(faction(x.state.me.role)){
      const vent=Object.values(x.map.vents||{}).find(v=>dist(v.pos,[a,b])<1.65);
      if(vent){x.send({type:'goto',x:vent.pos[0],y:vent.pos[1]});d.close();return}
    }
    if(!x.world.g.free(a,b)){toast('Wähle einen begehbaren Bereich.');return}
    x.send({type:'goto',x:a,y:b});d.close()
  }
}
export function interact(x,id){
  if(id==='vent'||id.startsWith('hop-'))return ventButton(x,id);
  if(x.state.me.duct&&id!=='fold')return;
  if(id==='fold'){
    const row=$('#taskRows'),btn=$('[data-do=fold]');
    x.folded=row.hidden=!row.hidden;
    btn.setAttribute('aria-expanded',String(!x.folded));
    btn.querySelector('svg').outerHTML=icon(x.folded?'plus':'minus',16);return
  }
  if(id.startsWith('go-')){
    const k=id.slice(3),pos=k==='hub'?x.map.spawn:x.map.pads[k];
    if(!pos)return;
    x.world.aim=k;
    x.send({type:'goto',x:pos[0],y:pos[1]});$('#ns-modal').close();return
  }
  if(id==='alarm'&&x.controls?.alarm?.enabled){
    const d=sheet('Anlage stören',`<div class="group">${Object.keys(alarmText).map(k=>`<button class="btn ghost spread" data-fault="${k}">${alarmText[k]} <small>${esc(x.map.zones[k])}</small></button>`).join('')}
      <p class="hint">Störungen verkürzen die Sicht. Fällt die Kühlung für 42 Sekunden aus, gewinnt die Sabotage.</p></div>`);
    $$('[data-fault]',d).forEach(el=>el.onclick=()=>{x.send({type:'alarm',target:el.dataset.fault});d.close()});return
  }
  const a=x.controls?.[id];
  if(a?.enabled){x.send({type:id,target:a.target});return}
  if(actionLabels[id])toast('Noch nicht bereit oder ausser Reichweite.')
}
export function mark(x){
  const d=sheet('Situation markieren',`<div class="group">
    <div class="over">Spielzeit ${clock(x.state.t)}</div>
    <label class="field"><span>Was ist aufgefallen?</span><select id="markKind">${Object.entries(x.info.marks).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
    <label class="field"><span>Betroffene Person</span><select id="markBot"><option value="">Keine Zuordnung</option>${x.state.roster.map(p=>`<option value="${p.id}" ${p.id===x.state.speaker?.id?'selected':''}>${esc(p.name)}${p.bot?' (KI)':''}</option>`).join('')}</select></label>
    <label class="field"><span>Notiz (optional)</span><textarea rows="2" maxlength="180" id="markNote" placeholder="Was sollte der Host prüfen?"></textarea></label>
    <p class="hint">Zeitpunkt und Notiz werden lokal gespeichert. Bitte keine persönlichen Angaben eintragen.</p>
  </div>`,action('saveMark','Markierung speichern','flag'));
  const at=x.state.t;
  $('[data-do=saveMark]',d).onclick=()=>{
    x.send({type:'mark',at,kind:$('#markKind').value,target:$('#markBot').value,note:$('#markNote').value});
    d.close()
  }
}
