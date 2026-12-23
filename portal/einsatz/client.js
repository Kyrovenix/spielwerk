import {$,$$,action,esc,icon,logo,frame,toast,confirmAction,sheet} from './ui.js?v=26';
import {menu,lobby,rules,promptLobby,guide,audioSettings,statusBar,dressing} from './lobby.js?v=26';
import {Sound,preferences} from './sound.js?v=26';
import {blueprint} from './draw.js?v=26';
import {field,showMap,interact,mark,roleInfo} from './field.js?v=26';
import {meeting,ending,speakState,correction,meetingPlan} from './meeting.js?v=26';
import {reveal} from './reveal.js?v=26';
import {stateSound,uiSound} from './signals.js?v=26';
import {training,practice} from './instruments.js?v=26';

export function open({ticket,lab,assets,connect=null,alias='',invite='',leave=null}){
  frame(assets);
  const x={
    root:$('#ns'),assets,lab,alias,invite,online:false,info:null,state:null,lobby:null,owner:false,
    binding:false,world:null,prefs:preferences,keys:new Set(),axis:[0,0],mode:'connecting',muted:false,
    lastChat:'',nonce:null,currentRole:null,ended:false,send:m=>link?.send(m)
  };
  if(!x.alias)try{x.alias=sessionStorage.getItem('ns-name')||''}catch{}
  let link=null,lastPacket=performance.now(),retry=0,renew=null,heartbeat=null,attempt=0,opening=false;
  const sound=x.sound=new Sound(x.send,assets,()=>speakState(x));
  const modal=$('#ns-modal');
  function clean(){
    x.chatWatch?.disconnect();x.chatWatch=null;
    x.instrument?.dispose();x.training=null;
    x.world?.dispose();x.world=null;
    x.keys.clear();x.axis=[0,0];x.lastChat='';x.currentRole=null;x.lastNote=null;
    sound.stop(true);sound.cut();x.nonce=null;
    if(modal.open)modal.close();
  }
  function connection(message,sub='',retry=false){
    let layer=$('#ns-cover');
    if(!layer){layer=document.createElement('aside');layer.id='ns-cover';layer.className='cover';document.body.append(layer)}
    layer.innerHTML=`<div>${logo(66)}<h2>${esc(message)}</h2><p>${esc(sub)}</p>${retry?action('retryLink','Erneut verbinden','loop'):''}${leave?action('portal','Zum Spielwerk','back','btn ghost'):''}</div>`
  }
  function lost(message,automatic=true,title='Host offline'){
    if(!x.online&&!opening)return;
    x.online=false;opening=false;clearInterval(heartbeat);
    sound.stop(true);sound.cut();sound.score.setPhase('connecting');clearTimeout(renew);
    if(modal.open)modal.close();
    connection(title,message||'Beim Wiederverbinden bleibt dein Platz reserviert.',true);
    if(automatic&&!x.ended)renew=setTimeout(wire,Math.min(16000,900*1.7**retry++))
  }
  function wire(){
    if(x.ended)return;
    const gen=++attempt;
    clearInterval(heartbeat);clearTimeout(renew);link?.close();link=null;
    opening=true;
    connection('Verbindung wird aufgebaut',lab?'Lokaler Testbetrieb':'Die Station wird geöffnet …');
    const onMessage=m=>{
      if(gen!==attempt)return;
      lastPacket=performance.now();
      if(m.type==='welcome'){
        retry=0;x.online=true;opening=false;
        $('#ns-cover')?.remove();x.info=m;
        clearInterval(heartbeat);
        heartbeat=setInterval(()=>{
          if(performance.now()-lastPacket>18500){link?.close();lost('Der Host antwortet nicht mehr.');return}
          x.send({type:'ping'})
        },5000)
      }else route(m)
    };
    const onLost=(msg,auto=true,title)=>{if(gen===attempt)lost(msg,auto,title)};
    const onProgress=(title,detail)=>{if(gen===attempt&&opening&&!x.ended)connection(title,detail)};
    if(connect){
      link=connect(onMessage,onLost,onProgress);
    }else{
      const ws=new WebSocket('ws://'+location.host+'/session');
      ws.onopen=()=>ws.send(ticket);
      ws.onmessage=ev=>onMessage(JSON.parse(ev.data));
      ws.onclose=e=>onLost(e.code===4403?'Dieser Startlink ist abgelaufen. Öffne den aktuellen Link des Hosts.':'',e.code!==4403);
      link={send:m=>{if(ws.readyState===1)ws.send(JSON.stringify(m))},close:()=>ws.close()}
    }
  }
  function route(m){
    if(m.type==='replaced'){
      x.ended=true;clean();lost('Dieses Konto ist bereits in einem anderen Fenster aktiv.',false);
      connection('Sitz übernommen','Dieses Konto ist in einem anderen Fenster aktiv.');link?.close();return
    }
    if(m.type==='error'||m.type==='info'){
      if(m.type==='error'&&sound.mic&&!sound.mic.key)sound.stop(true);
      if(m.type==='error'){
        if(x.lastNote?.sentUntil){x.lastNote.sentUntil=0;speakState(x)}
        sound.fx('error')
      }
      toast(m.message,m.type==='error');return
    }
    if(m.type==='pong'){
      if(!x.info)return;
      x.info.ai=m.model;x.info.audio=m.audio;x.info.loading=m.loading;
      const status=$('[data-status]');if(status)status.outerHTML=statusBar(x);
      return
    }
    if(m.type==='menu'||m.type==='reset'){
      clean();x.state=null;x.lobby=null;x.mode='menu';sound.phase='menu';menu(x);
      if(x.invite&&m.type==='menu'){promptLobby(x,false);x.invite=''}
      return
    }
    if(m.type==='practice'){practice(x,m);return}
    if(m.type==='lobby'){
      const prev=x.lobby;
      x.lobby=m;x.owner=m.owner;x.map=x.info.maps.find(map=>map.id===m.settings.map);
      if(x.state&&m.playing){
        if(x.mode==='end'&&prev?.owner!==m.owner)ending(x);
        return
      }
      if(x.state){clean();x.state=null;sound.phase='menu'}
      sound.score.setPhase('lobby',x.map.theme);
      if(!prev||prev.code!==m.code){if(modal.open)modal.close();sound.fx('join')}
      else if(m.ready!==prev.ready)sound.fx(m.ready?'ready':'toggle');
      else if(m.seats.length>prev.seats.length)sound.fx('join',{gain:.59});
      x.mode='lobby';lobby(x);return
    }
    if(m.type==='pttAck'){sound.grant(m.id);return}
    if(m.type==='recognized'){x.lastNote=m;speakState(x);return}
    if(m.type==='cut'){sound.cut();if(x.state?.phase!=='talk')sound.stop(true);return}
    if(m.type==='audio'||m.type==='pcm'){sound.hear(m);return}
    if(m.type!=='state'||!x.lobby)return;
    const state=m.state,prev=x.state;
    const newRound=!prev||prev.id!==state.id;
    const change=newRound||prev.phase!==state.phase;
    if(change){
      clean();x.mode=state.phase;
    }
    if(!change&&sound.phase!==state.phase)sound.score.setPhase(state.phase,x.map.theme);
    stateSound(x,state,prev,change);
    x.owner=m.owner;x.state=state;
    if(state.phase==='reveal')reveal(x,change);
    else if(state.phase==='field')field(x,change,prev?.phase==='reveal'?null:prev,newRound||prev?.phase==='reveal');
    else if(state.phase==='end'){if(change)ending(x)}
    else meeting(x,change,prev);
  }
  function stopMoving(){
    x.keys.clear();
    if(x.axis[0]||x.axis[1]){x.axis=[0,0];if(x.mode==='field')x.send({type:'move',x:0,y:0})}
  }
  function act(key){
    if(key==='retryLink'){wire();return}
    if(key==='portal'){leave?.();return}
    if(!x.online)return;
    if(key==='ptt'&&!maySpeak())return;
    if(['create','join','rules','audio','guide','map','mark','role','leave','pause','alarm'].includes(key))stopMoving();
    switch(key){
      case 'create':case 'join':promptLobby(x,key==='create');break;
      case 'rules':rules(x);break;
      case 'look':dressing(x);break;
      case 'guide':guide(x);break;
      case 'training':training(x);break;
      case 'copy':navigator.clipboard?.writeText(x.lobby.code).then(()=>toast('Lobbycode kopiert.')).catch(()=>toast('Code '+x.lobby.code));break;
      case 'audio':audioSettings(x);break;
      case 'volume':{
        x.muted=!x.muted;
        sound.mute(x.muted);
        $('[data-do=volume]').innerHTML=icon(x.muted?'mute':'sound');break
      }
      case 'ready':{
        const consent=$('[name=consent]');
        if(consent&&!consent.checked){toast('Bitte bestätige zuerst die aktivierten Speicheroptionen.',true);consent.focus();break}
        x.send({type:'ready',ready:!x.lobby.ready,consent:!!consent?.checked});break
      }
      case 'start':{
        if(x.lobby?.settings.bots&&x.info.expectsModel&&!x.info.ai){
          if(x.info.loading){toast('Das Sprachmodell lädt noch. Bitte kurz warten.');break}
          confirmAction('Ohne Sprachmodell starten?',
            'Die Bots verwenden nur Ersatzsätze. Für freie Gespräche öffne am Host-PC die Auswertung und wähle «KI erneut laden».',
            'Nur mit Ersatzsätzen starten',()=>x.send({type:'start',allowRules:true}));
          break
        }
        x.send({type:'start'});break
      }
      case 'again':x.send({type:'again'});break;
      case 'leave':
        if(x.state&&x.mode!=='end')confirmAction('Partie verlassen?','Eine KI übernimmt deinen Platz für den Rest der Runde.','Verlassen',()=>x.send({type:'leave'}));
        else x.send({type:'leave'});
        break;
      case 'abort':confirmAction('Partie für alle beenden?','Die Runde wird als abgebrochen protokolliert.','Partie beenden',()=>x.send({type:'abort',confirm:x.state.id}));break;
      case 'pause':{
        const d=sheet('Partiemenü',`<p>Der Einsatz läuft währenddessen weiter.</p><div class="group">${action('audio','Ton & Steuerung','settings','btn ghost')+action('guide','Spielregeln','book','btn ghost')+action('mark','Fehler markieren','flag','btn ghost')+action('leave','Partie verlassen','exit','btn ghost')}${x.owner?action('abort','Für alle beenden','','btn danger'):''}</div>`);
        break
      }
      case 'mark':mark(x);break;
      case 'role':roleInfo(x);break;
      case 'map':if(x.mode==='field')showMap(x);else meetingPlan(x);break;
      case 'correct':correction(x);break;
      case 'skip':x.send({type:'vote',target:'skip'});break;
      case 'extend':x.send({type:'skill'});break;
      case 'fullscreen':if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>toast('Vollbild ist hier nicht verfügbar.'));break;
      case 'focusChat':$('#textChat')?.focus();break;
      default:if(x.mode==='field')interact(x,key);
    }
  }
  document.addEventListener('pointerdown',e=>{if(!x.muted)sound.wake();if(e.target.closest('[data-do=ptt]')){e.preventDefault();sound.start(maySpeak())}},{capture:true});
  document.addEventListener('pointerup',()=>{if(!x.keys.has(preferences.ptt))sound.stop()});
  document.addEventListener('pointercancel',()=>sound.stop(true));
  document.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if(!el||el.disabled)return;
    const key=el.dataset.do;
    uiSound(sound,el,key);
    if(key)act(key);
    if(el.dataset.vote)x.send({type:'vote',target:el.dataset.vote})
  });
  document.addEventListener('change',e=>{
    if(e.target.matches('input[type=checkbox],select'))sound.fx('toggle')
  });
  const maySpeak=()=>x.mode==='talk'&&x.online&&x.info.audio&&x.state.me.alive&&x.lobby.settings.voice&&(!modal.open||modal.classList.contains('meetingPlan'))&&
    (!x.state.speaker||!['human','stt'].includes(x.state.speaker.kind));
  function movement(){
    if(x.state?.me?.duct)return;
    const has=(k,b)=>Number(x.keys.has(k)||x.keys.has(b));
    let dx=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft'),dy=has('KeyS','ArrowDown')-has('KeyW','ArrowUp');
    if(x.axis[0]!==dx||x.axis[1]!==dy){
      x.axis=[dx,dy];x.send({type:'move',x:dx,y:dy})
    }
  }
  addEventListener('keydown',e=>{
    if(x.binding||e.isComposing)return;
    if(!x.muted)sound.wake();
    if(modal.open){
      if(e.repeat)return;
      if(e.code===preferences.ptt&&modal.classList.contains('meetingPlan')&&(!e.ctrlKey||e.code.startsWith('Control'))&&!e.altKey&&!e.metaKey&&maySpeak()){
        e.preventDefault();x.keys.add(e.code);sound.start(true);return
      }
      if(e.code==='KeyM'&&modal.classList.contains('deckplan')&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();sound.fx('close');modal.close()}
      else if(e.code==='Escape')sound.fx('close');
      return
    }
    if(e.target.closest('input,textarea,select,[contenteditable]')){
      if(e.code==='Escape')e.target.blur();
      return
    }
    if(!x.online||e.ctrlKey&&e.code!==preferences.ptt||e.altKey||e.metaKey)return;
    if(e.code===preferences.ptt&&maySpeak()){
      e.preventDefault();if(!e.repeat){x.keys.add(e.code);sound.start(true)}return
    }
    if(e.repeat)return;
    if(x.mode==='field'){
      if(x.state.me.duct){
        const cmd={KeyV:'vent',Digit1:'hop-0',Digit2:'hop-1',ArrowLeft:'hop-0',ArrowRight:'hop-1',Escape:'pause',F8:'mark'}[e.code];
        if(cmd){e.preventDefault();act(cmd)}
        return
      }
      if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
        e.preventDefault();x.keys.add(e.code);movement();return
      }
      const action={KeyM:'map',KeyE:'use',KeyR:'report',KeyF:'skill',KeyQ:'hit',KeyX:'alarm',KeyC:'call',KeyV:'vent',Escape:'pause'}[e.code];
      if(action){e.preventDefault();if(action==='map')sound.fx('map');if(['pause','alarm'].includes(action))sound.fx('open');act(action)}
    }else if(['talk','vote','result'].includes(x.mode)&&e.code==='KeyM'){e.preventDefault();sound.fx('map');act('map')}
    else if(x.mode==='talk'&&e.code==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();act('focusChat')}
    if(e.code==='F8'&&x.state&&x.mode!=='reveal'){e.preventDefault();act('mark')}
  });
  addEventListener('keyup',e=>{
    x.keys.delete(e.code);
    if(e.code===preferences.ptt)sound.stop();
    if(x.mode==='field')movement()
  });
  addEventListener('blur',()=>{stopMoving();sound.stop(true)});
  addEventListener('resize',()=>{if(x.mode==='lobby')blueprint($('#preview'),x.map);if(x.mode==='field'&&x.state)x.miniAt=0});
  setInterval(()=>{if(x.online&&x.mode==='field'&&(x.axis[0]||x.axis[1]))x.send({type:'move',x:x.axis[0],y:x.axis[1]})},135);
  // Zeitbasiert zeichnen. Ein sehr schneller Monitor soll der lokalen Sprache CPU-Zeit lassen.
  let due=0;
  const render=t=>{
    if(!document.hidden&&x.mode==='field'&&x.world&&t+.65>=due){
      x.world.draw(t);
      due=(t-due>1000/60?t:due)+1000/60
    }
    if(!x.ended)requestAnimationFrame(render)
  };
  requestAnimationFrame(render);
  addEventListener('pagehide',()=>{clearInterval(heartbeat);clearTimeout(renew);attempt++;link?.close()});
  addEventListener('pageshow',e=>{if(e.persisted)wire()});
  wire()
}
