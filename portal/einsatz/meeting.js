import {$,$$,esc,action,tool,sheet,clock,who,icon,portrait,names,faction,toast,redName} from './ui.js?v=24';
import {keyLabel} from './sound.js?v=24';
import {topbar} from './lobby.js?v=24';
import {sky} from './cosmos.js?v=24';
import {character} from './crew.js?v=24';
import {blueprint} from './draw.js?v=24';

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
  const note=x.lastNote;
  const canEdit=note&&x.state.speech.some(y=>y.turn===note.turn&&x.state.t-y.t<21.5);
  swap($('#transcriptCorrection'),canEdit?`<div class="spread"><small>${esc(note.text)}</small>${action('correct','Korrigieren','','btn compact ghost')}</div>`:'')
}
export function correction(x){
  const last=x.lastNote;if(!last)return;
  const d=sheet('Erkennung korrigieren',`<textarea class="full" rows="3" maxlength="220" id="fixed">${esc(last.text)}</textarea>
  <p class="hint">Die Korrektur ist für die ganze Gruppe sichtbar.</p>`,action('sendCorrection','Korrektur senden','send'));
  $('[data-do=sendCorrection]',d).onclick=()=>{
    const text=$('#fixed').value.trim();if(!text)return;
    const id=crypto.randomUUID();x.sound.mark(id);x.send({type:'correct',turn:last.turn,text,id});x.lastNote=null;d.close()
  }
}
function chat(x){
  const s=x.state;
  const speaker=s.speaker;
  const area=$('#lines');
  if(!area)return;
  const last=s.speech.at(-1)?.turn||0,key=last+'-'+Number(x.prefs.captions);
  if(key===x.lastChat)return;
  const bottom=area.scrollHeight-area.scrollTop-area.clientHeight<85;
  const entries=s.speech.filter(r=>x.prefs.captions||r.source==='text'||r.source==='correction'||(r.source==='bot'&&!x.lobby.settings.voice));
  const corrected=new Set(s.speech.filter(r=>r.source==='correction').map(r=>r.replaces));
  area.innerHTML=entries.map(r=>{
    const p=person(x,r.actor);
    return `<article class="line ${p.id===s.me.id?'mine':''}">${portrait(p.color,p.trim,38)}
      <div class="bubble"><div class="row"><b class="chatTitle${redName(s.me,p.id)?' sabName':''}">${who(p)}</b>
      ${r.source==='voice'?`<span title="Automatisch erkannt">${icon('mic',14)}</span>`:r.source==='correction'?'<small>Korrektur</small>':''}<time>${clock(r.t)}</time></div>
      <div class="sentence">${corrected.has(r.turn)?`<s>${esc(r.text)}</s> <small>berichtigt</small>`:esc(r.text)}</div></div></article>`
  }).join('')||`<div class="quiet">${icon('wave',34)}<span>${x.prefs.captions?'Die Leitung ist frei. Wer hat etwas beobachtet?':'Sprachuntertitel sind ausgeblendet.'}</span></div>`;
  if(bottom||!x.lastChat||s.speech.at(-1)?.actor===s.me.id)area.scrollTop=area.scrollHeight;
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
        ${result?verdict(x):`<div id="lines" role="log" aria-live="polite"></div>${!isVote?composer(x):'<div class="note">Der Funk ist geschlossen. Wähle jetzt oder enthalte dich.</div>'}`}
        </section>
        <section class="voters"><div class="spread"><h2>${isVote?'Deine Stimme':'Besatzung'}</h2><span id="voted" class="dim"></span></div>
          <div id="candidates"></div><div id="choice"></div></section>
       </div>
      </section></main>`;
    window.scrollTo(0,0);
    const form=$('#say');
    if(form)form.onsubmit=e=>{
      e.preventDefault();
      const input=$('#textChat'),text=input.value.trim();if(!text)return;
      const id=crypto.randomUUID();x.sound.mark(id);
      x.send({type:'chat',text,id});input.value='';input.focus()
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
