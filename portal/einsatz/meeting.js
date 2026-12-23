import {$,$$,esc,action,tool,sheet,clock,who,icon,portrait,names,faction,toast,redName} from './ui.js?v=26';
import {keyLabel} from './sound.js?v=26';
import {topbar} from './lobby.js?v=26';
import {sky} from './cosmos.js?v=26';
import {character} from './crew.js?v=26';
import {blueprint} from './draw.js?v=26';

function swap(el,html){if(el&&el._html!==html){el.innerHTML=html;el._html=html}}
const person=(x,id)=>x.state.roster.find(row=>row.id===id);
function visibleName(s,id){
  const name=esc(names(s.roster,id));
  return redName(s.me,id)?`<strong class="sabName">${name}</strong>`:name
}
function composer(x){
  const me=x.state.me,s=x.lobby.settings;
  if(!me.alive)return '<div class="note">Als Echo hörst du zu. Du kannst nicht mitsprechen oder abstimmen.</div>';
  return `<div class="composer">
    ${s.text?`<form id="say"><input id="textChat" aria-label="Nachricht an die Crew" placeholder="Frage oder Beobachtung …" maxlength="260" autocomplete="off"><button type="submit" class="btn" aria-label="Senden">${icon('send',19)}</button></form>`:''}
    ${s.voice?`<div class="spread"><button class="btn ghost ptt" data-do="ptt" id="ptt" aria-label="Zum Sprechen gedrückt halten">${icon('mic',17)}<span>Sprechen</span><kbd>${esc(keyLabel(x.prefs.ptt))}</kbd></button>
    <span class="hint" id="micState"></span></div><div id="transcriptCorrection"></div>`:''}
    </div>`
}
export function speakState(x){
  if(x.mode!=='talk'||!x.state||!$('#ptt'))return;
  const m=x.sound.mic, speaker=x.state.speaker,el=$('#ptt');
  const active=!!m;
  el.classList.toggle('recording',active);
  el.disabled=(!x.info.audio||!!speaker&&['human','stt'].includes(speaker.kind)&&!active);
  el.querySelector('span').textContent=active?m.state:'Sprechen';
  el.querySelector('kbd').textContent=keyLabel(x.prefs.ptt);
  $('#micState').textContent=active?'Zum Senden loslassen':!x.info.audio?'Sprachdienst offline':
    !speaker?'Mikrofon aus':speaker.kind==='stt'?'Sprache wird erkannt …':names(x.state.roster,speaker.id)+' spricht';
  $('#micState').classList.toggle('sabName',!!speaker&&!active&&speaker.kind!=='stt'&&redName(x.state.me,speaker.id));
  const planMic=$('#ns-modal[open] #planMic');
  if(planMic){
    planMic.disabled=el.disabled;
    planMic.classList.toggle('recording',active);
    $('span',planMic).textContent=$('span',el).textContent;
    $('#planSpeaking').textContent=$('#micState').textContent;
    $('#planSpeaking').classList.toggle('sabName',$('#micState').classList.contains('sabName'));
  }
  if(x.lastNote&&x.state.speech.some(y=>y.source==='correction'&&y.actor===x.state.me.id&&y.replaces===x.lastNote.turn)){
    x.lastNote=null
  }
  const note=x.lastNote;
  const hint=note?.term==='Vent'?'Vent':'safen';
  const pending=note?.sentUntil>performance.now();
  const canEdit=note&&x.state.speech.some(y=>y.turn===note.turn&&x.state.t-y.t<21.5);
  swap($('#transcriptCorrection'),canEdit&&pending?'<small role="status">Korrektur wird gesendet …</small>':
    canEdit?`<div class="spread"><small>${note.original?'Angepasst · ':''}${esc(note.text)}</small>
    ${note.alternative?action('useSafen','„'+hint+'“ gemeint?','','btn compact'):''}
    ${action('correct','Korrigieren','','btn compact ghost')}</div>`:'');
  const suggest=$('[data-do=useSafen]');
  if(suggest)suggest.onclick=()=>{if(x.lastNote===note)sendCorrection(x,note,note.alternative)}
}
function sendCorrection(x,note,text){
  if(!note||!text||x.lastNote!==note||note.sentUntil>performance.now())return;
  const id=crypto.randomUUID();x.sound.mark(id);
  note.sentUntil=performance.now()+3000;
  note.draft=text;
  x.send({type:'correct',turn:note.turn,text,id});speakState(x)
}
export function correction(x){
  const last=x.lastNote;if(!last)return;
  const d=sheet('Erkennung korrigieren',`<textarea class="full" rows="3" maxlength="220" id="fixed">${esc(last.draft||last.text)}</textarea>
  ${last.original?`<p class="hint">Ursprünglich erkannt · ${esc(last.original)}</p>${action('restoreWords','Original übernehmen','','btn compact ghost')}`:''}
  <p class="hint">Die Korrektur ist für die ganze Gruppe sichtbar.</p>`,action('sendCorrection','Korrektur senden','send'));
  if(last.original)$('[data-do=restoreWords]',d).onclick=()=>{$('#fixed',d).value=last.original};
  $('[data-do=sendCorrection]',d).onclick=()=>{
    const text=$('#fixed').value.trim();if(!text)return;
    sendCorrection(x,last,text);d.close()
  }
}
function address(x,name){
  const input=$('#textChat');
  if(!input||!name||!x.state.roster.some(p=>p.name===name&&!p.out&&p.id!==x.state.me.id))return;
  const prefix=name+', ';
  // Nur eine mit dieser Taste gesetzte Anrede ersetzen. Freitext bleibt erhalten.
  const old=input._address||'';
  let body=old&&input.value.startsWith(old)?input.value.slice(old.length):input.value;
  if(body.startsWith(prefix))body=body.slice(prefix.length);
  if(prefix.length+body.length>input.maxLength){
    toast('Die Anrede passt nicht mehr in die Nachricht.');return
  }
  input.value=prefix+body;input._address=prefix;
  input.focus();input.setSelectionRange(input.value.length,input.value.length)
}
function bindChat(x){
  const area=$('#lines'),jump=$('#newLines');
  if(!area||!jump)return;
  const changed=()=>{
    if(area._height!==area.clientHeight&&area._following)area.scrollTop=area.scrollHeight;
    area._height=area.clientHeight;
    const remaining=area.scrollHeight-area.scrollTop-area.clientHeight;
    area._following=remaining<28;
    area.classList.toggle('older',area.scrollTop>3);
    if(area._following)jump.hidden=true
  };
  area.addEventListener('scroll',changed,{passive:true});
  area.onclick=e=>{
    const name=e.target.closest('[data-address]')?.dataset.address;
    if(name)address(x,name)
  };
  jump.onclick=()=>{area.scrollTop=area.scrollHeight;changed();area.focus({preventScroll:true})};
  // Eine eingeklappte Tastatur oder die Korrekturzeile ändert die sichtbare Höhe.
  x.chatWatch=new ResizeObserver(()=>{
    if(!area.isConnected)return;
    if(area._following)area.scrollTop=area.scrollHeight;
    changed()
  });
  x.chatWatch.observe(area);
  changed()
}
function chat(x){
  const s=x.state;
  const area=$('#lines');
  if(!area)return;
  const last=s.speech.at(-1)?.turn||0,key=last+'-'+Number(x.prefs.captions);
  if(key===x.lastChat)return;
  const bottom=area._following||area.scrollHeight-area.scrollTop-area.clientHeight<28;
  const entries=s.speech.filter(r=>x.prefs.captions||r.source==='text'||r.source==='correction'||(r.source==='bot'&&!x.lobby.settings.voice));
  const corrected=new Set(s.speech.filter(r=>r.source==='correction').map(r=>r.replaces));
  const active=new Set(entries.map(r=>String(r.turn)));
  const previous=new Map();
  for(const row of [...area.children]){
    if(active.has(row.dataset.turn))previous.set(row.dataset.turn,row);
    else row.remove()
  }
  const fresh=entries.some(r=>r.turn>(area._latest||0));
  const canReply=!!$('#textChat');
  let cursor=area.firstElementChild;
  for(const r of entries){
    const p=person(x,r.actor);
    const title=`<b class="chatTitle${redName(s.me,p.id)?' sabName':''}">${who(p)}</b>`;
    const head=canReply&&!p.out&&p.id!==s.me.id?
      `<button type="button" class="address" data-address="${esc(p.name)}" title="${esc(p.name)} im Gruppenfunk antworten" aria-label="${esc(p.name)} im Gruppenfunk antworten">${title}${icon('reply',15)}</button>`:title;
    const code=String(r.turn);
    let row=previous.get(code);
    if(!row){
      row=document.createElement('article');
      row.className='line'+(p.id===s.me.id?' mine':'');row.dataset.turn=code;
      row.innerHTML=`${portrait(p.color,p.trim,38)}
      <div class="bubble"><div class="row">${head}
      ${r.source==='voice'?`<span title="Automatisch erkannt">${icon('mic',14)}</span>`:r.source==='correction'?'<small>Korrektur</small>':''}<time>${clock(r.t)}</time></div>
      <div class="sentence"></div></div>`;
      area.insertBefore(row,cursor)
    }
    if(row._corrected!==corrected.has(r.turn)){
      row._corrected=corrected.has(r.turn);
      $('.sentence',row).innerHTML=row._corrected?`<s>${esc(r.text)}</s> <small>berichtigt</small>`:esc(r.text)
    }
    cursor=row.nextElementSibling
  }
  if(!entries.length)area.innerHTML=`<div class="quiet">${icon('wave',34)}<span>${x.prefs.captions?'Die Leitung ist frei. Wer hat etwas beobachtet?':'Sprachuntertitel sind ausgeblendet.'}</span></div>`;
  const jump=$('#newLines');
  if(bottom||!x.lastChat||s.speech.at(-1)?.actor===s.me.id){
    area.scrollTop=area.scrollHeight;area._following=true;jump.hidden=true
  }else if(fresh){
    jump.hidden=false
  }
  area._latest=last;
  x.lastChat=key
}
function namesPanel(x){
  const s=x.state,isVote=s.phase==='vote',result=s.phase==='result';
  const box=$('#candidates');
  // Identische Sitznummern behalten ihr Element, auch wenn eine Stimme eingeht.
  // So bleiben Tastaturfokus, Scrollposition und laufende Klicks erhalten.
  const seats=s.roster.map(p=>[p.id,p.color,p.trim].join('.')).join('/');
  if(box._seats!==seats){
    box.innerHTML=s.roster.map(p=>`<button type="button" class="candidate" disabled>
      ${portrait(p.color,p.trim,36)}<div class="seattitle"><b></b><small></small></div>
      <span class="seatstatus"></span></button>`).join('');
    box._seats=seats
  }
  s.roster.forEach((p,i)=>{
    const can=isVote&&s.me.alive&&!s.ballot&&!p.out&&p.id!==s.me.id;
    const self=p.id===s.me.id,speaks=s.speaker?.id===p.id,button=box.children[i];
    const num=s.verdict?.counts[p.id]||0,voted=isVote&&s.voted.includes(p.id);
    const status=p.out?'Ausgefallen':self?'Du':!p.online?'Getrennt':speaks?'Am Funk':can?'Stimme abgeben':s.me.allies?.includes(p.id)?'Verbündet':'Aktiv';
    const key=[p.name,p.bot,can,speaks,s.ballot===p.id,num,voted,status].join('|');
    if(button._key===key)return;
    button._key=key;
    button.disabled=!can;
    if(can)button.dataset.vote=p.id;else delete button.dataset.vote;
    button.classList.toggle('out',p.out);
    button.classList.toggle('speaking',speaks);
    button.classList.toggle('chosen',s.ballot===p.id);
    $('.seattitle b',button).classList.toggle('sabName',redName(s.me,p.id));
    swap($('.seattitle b',button),who(p));
    $('.seattitle>small',button).textContent=status;
    swap($('.seatstatus',button),speaks?icon('wave'):result?String(num):voted?icon('check'):p.out?icon('minus',16):'');
    button.setAttribute('aria-label',[p.name,p.bot?'KI':'',status,voted?'Hat abgestimmt':'',result?num+(num===1?' Stimme':' Stimmen'):''].filter(Boolean).join(', '))
  });
  const me=s.me;
  const hint=!me.alive?'Du kannst als Echo nicht abstimmen.':s.ballot?'Deine Wahl · '+visibleName(s,s.ballot):'Wähle eine Person aus der Liste.';
  swap($('#choice'),isVote?`<p class="hint">${hint}</p>${me.alive&&!s.ballot?action('skip','Enthalten','minus','btn ghost full'):''}`:
    me.role==='mediator'&&me.charges&&me.alive&&s.phase==='talk'?action('extend','20 Sekunden ergänzen','clock','btn ghost full'):'')
}
export function meetingPlan(x){
  const s=x.state,m=s?.meeting;
  if(!m||!['talk','vote','result'].includes(x.mode))return;
  const mine=person(x,s.me.id);
  const canTalk=x.mode==='talk'&&s.me.alive&&x.lobby.settings.voice;
  const roomFound=m.body&&x.map.rooms.some(r=>r[0]===m.zone);
  const d=sheet('Deckplan · '+x.map.name,`<div class="planHead">
    <div><span class="locationKey">DU</span> Beim Ruf <b>${esc(s.me.zone)}</b></div>
    ${m.body?`<div>${roomFound?'<i class="foundKey"></i>':''} Fundort <b>${esc(m.zone)}</b></div>`:''}
    <span class="planCountdown">${icon('clock',17)}<b id="planRemaining">${clock(Math.ceil(s.left))}</b></span>
  </div><canvas id="plan" aria-label="Dein Standort beim Ruf · ${esc(s.me.zone)}${m.body?', Fundort · '+esc(m.zone):''}"></canvas>
  <div class="planFoot">${canTalk?`<button class="btn ghost ptt" id="planMic" data-do="ptt" aria-label="Zum Sprechen gedrückt halten">${icon('mic',17)}<span>Sprechen</span><kbd>${esc(keyLabel(x.prefs.ptt))}</kbd></button>
    <small id="planSpeaking"></small>`:''}
    <button class="btn ghost" data-do="close">${icon('back',18)} Zurück <kbd>M</kbd></button>
  </div>`,'','wide deckplan meetingPlan');
  const el=$('#plan',d);
  $('.planFoot [data-do=close]',d).onclick=()=>d.close();
  // Nur die eigene Position aus der Sitzansicht. Die Fundstelle ist ein öffentlich
  // genannter Raum, keine vom Server nachgereichte genaue Körperposition.
  const options={people:[{pos:s.me.pos,color:mine.color,active:true}],found:m.body?m.zone:null};
  const paint=()=>{if(d.open&&el.isConnected)blueprint(el,x.map,options)};
  const observer=new ResizeObserver(paint);
  observer.observe(el);
  d.addEventListener('close',()=>observer.disconnect(),{once:true});
  paint();speakState(x)
}
export function meeting(x,init,previous){
  const s=x.state,m=s.meeting;
  if(!m)return;
  const result=s.phase==='result',isVote=s.phase==='vote';
  const title=result?'Wahlergebnis':isVote?'Abstimmung':'Besprechung';
  if(init){
    x.root.innerHTML=`<main class="meeting${isVote?' voting':''}">${sky()}
      ${topbar('Funkraum',tool('role','Eigene Rolle','info')+tool('mark','Fehler markieren (F8)','flag')+tool('pause','Menü','menu'))}
      <section class="callContent">
       <div class="spread callTitle"><div><div class="over">Runde ${String(m.number).padStart(2,'0')} / ${esc(m.zone)}</div><h1>${title}</h1></div>
        <div class="callTime">${icon('clock',22)}<b id="remaining"></b></div></div>
       <div class="announcement"><span>${icon('radio',20)}</span><div>
        <b>${visibleName(s,m.caller)}</b> ${m.body?`hat <b>${visibleName(s,m.body)}</b> gefunden. Fundort · ${esc(m.zone)}`:'hat die Gruppe zusammengerufen.'}
        ${m.missing.filter(x=>x!==m.body).map(id=>`<span> Auch ${visibleName(s,id)} fehlt.</span>`).join('')}</div>
        <button type="button" data-do="map" class="planAccess" aria-label="Deckplan mit deinem Standort öffnen (M)">${icon('map',19)}<span>Deckplan</span><kbd>M</kbd></button>
       </div>
       <div class="talkGrid">
        <section class="discussion"><header class="spread"><h2>${result?'Auswertung':'Gruppenfunk'}</h2><span class="chip" id="speaking"></span></header>
        ${result?verdict(x):`<div class="talkStream"><div id="lines" tabindex="0" role="log" aria-label="Gruppenfunk" aria-live="polite"></div>
        <button type="button" id="newLines" hidden>${icon('arrow',16)}Neue Beiträge</button></div>${!isVote?composer(x):'<div class="note">Der Funk ist geschlossen. Wähle jetzt oder enthalte dich.</div>'}`}
        </section>
        <section class="voters"><div class="spread"><h2>${isVote?'Deine Stimme':'Besatzung'}</h2><span id="voted" class="dim"></span></div>
          <div id="candidates"></div><div id="choice"></div></section>
       </div>
      </section></main>`;
    window.scrollTo(0,0);
    bindChat(x);
    const form=$('#say');
    if(form)form.onsubmit=e=>{
      e.preventDefault();
      const input=$('#textChat'),text=input.value.trim();if(!text)return;
      const id=crypto.randomUUID();x.sound.mark(id);
      x.send({type:'chat',text,id});input.value='';input._address='';input.focus()
    }
  }
  $('#remaining').textContent=clock(Math.ceil(s.left));$('#remaining').classList.toggle('bad',s.left<8);
  const countdown=$('#ns-modal[open] #planRemaining');
  if(countdown){countdown.textContent=$('#remaining').textContent;countdown.classList.toggle('bad',s.left<8)}
  $('#voted').textContent=(isVote?s.voted.length+' / ':'')+s.roster.filter(p=>!p.out).length+(isVote?' Stimmen':' aktiv');
  const mic=s.speaker;
  swap($('#speaking'),mic?`<span class="led"></span>${visibleName(s,mic.id)} · ${mic.kind==='stt'?'Erkennung':'spricht'}`:isVote?'Wahl läuft':result?'Ausgezählt':`<span class="led"></span>Verbunden`);
  namesPanel(x);chat(x);speakState(x);
}
function verdict(x){
  const s=x.state,v=s.verdict;
  return `<div class="verdict">${v.target?portrait(person(x,v.target).color,person(x,v.target).trim,112):icon('shield',54)}
    <h2>${v.target?visibleName(s,v.target)+' wurde abgewählt':'Niemand wurde abgewählt'}</h2>
    <p>${v.role?esc(x.info.roles[v.role][0])+' · ':''}${v.counts.skip} Enthaltungen einschliesslich fehlender Stimmen.</p>
    <div class="voteList">${Object.entries(v.votes).map(([a,b])=>`<span>${visibleName(s,a)} → ${visibleName(s,b)}</span>`).join('')}</div></div>`
}
export function ending(x){
  const s=x.state,r=s.result;
  const sab=r.winner==='sab',abort=r.winner==='abort';
  const win=abort?'Runde beendet':sab?'Die Sabotage gewinnt':'Die Besatzung gewinnt';
  const won=faction(s.me.role)===sab;
  x.root.innerHTML=`<main class="closing">${sky()}${topbar('Einsatzende',tool('mark','Fehler markieren','flag'))}
    <div class="outcome"><div class="teamPoster ${sab?'betray':''}">${s.roster.filter(p=>!abort&&faction(r.roles[p.id])===sab).map(p=>character(p.color,p.trim,100,'jump','winner')).join('')}</div><div class="over">${abort?'Abgebrochen':won?'Dein Team hat gewonnen':'Dein Team hat verloren'} · ${clock(s.t)} Minuten</div>
      <h1>${esc(win)}</h1><p>${esc(r.reason)} ${s.progress} von ${s.total} Aufträgen erledigt.</p>
      <div class="resultCards">${s.roster.map((p,i)=>`<div class="seat ${faction(r.roles[p.id])?'disrupt':''}">
        ${portrait(p.color,p.trim,46)}<div class="seattitle"><b class="${redName(s.me,p.id)?'sabName':''}">${who(p)}</b><small>${esc(x.info.roles[r.roles[p.id]][0])}${p.id===s.me.id?' · Du':''}</small></div></div>`).join('')}</div>
      <div class="spread"><p class="hint">${x.owner?'Die Gruppe kann für eine weitere Partie zusammenbleiben.':'Die Leitung kann eine weitere Partie starten.'}</p>
        <div class="row wrap">${action('leave','Zum Menü','exit','btn ghost')}${x.owner?action('again','Zur Lobby','arrow'):''}</div></div>
    </div></main>`
}
