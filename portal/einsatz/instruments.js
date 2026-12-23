import {$,$$,esc,action,icon,sheet,toast} from './ui.js?v=25';
import {machinery} from './machinery.js?v=25';
import {panels} from './panels.js?v=25';
import {standard} from './tasks.js?v=25';

const instruments={
  download:['download','#66deff'],upload:['arrow','#9be89d'],waste:['trash','#ffc65b'],scan:['scan','#60edcc'],
  wires:['bolt','#fd9859'],card:['archive','#95c9ff'],course:['map','#b1a3ff'],rocks:['target','#ff9a76'],
  filter:['wave','#67daff'],shields:['shield','#6de4c9'],align:['arrow','#ffb067'],fuel:['tank','#efc552'],
  refuel:['bolt','#74e8af'],divert:['bolt','#fec953'],relay:['loop','#a2a3ff'],timing:['target','#ff837b'],
  numbers:['plus','#96deff'],beacon:['radio','#76e6f4'],access:['lock','#94baff'],
  power:['bolt','#efc552'],data:['send','#94baff'],sample:['scan','#76e6f4'],diag:['terminal','#98edad'],
  sensor:['radio','#a2a3ff'],cooling:['wave','#64cef1'],cargo:['archive','#ffb067']
};
function abort(x){
  const bench=x.instrument;
  if(!bench)return;
  bench.dispose();
  if(bench.training)x.send({type:'practice',action:'cancel',nonce:bench.nonce})
}
export function training(x){
  if(x.mode!=='menu'||!x.info.orders)return;
  abort(x);
  x.practiced??=new Set();
  x.training='list';
  const tasks=Object.keys(x.info.orders).filter(k=>instruments[k]);
  const win=sheet('Aufgaben üben',`<div class="trainIntro"><span>Wähle eine Konsole und probiere sie in Ruhe aus.</span><b>${x.practiced.size} / ${tasks.length}</b></div>
    <div class="trainList">${tasks.map(k=>{
      const [mark,tone]=instruments[k],done=x.practiced.has(k);
      return `<button data-practice="${k}" style="--tone:${tone}" class="trainChip ${done?'trained':''}">
        <i>${icon(mark,23)}</i><span>${esc(x.info.orders[k][0])}</span>${done?icon('check',15):''}</button>`
    }).join('')}</div>`,'','wide training');
  for(const btn of $$('[data-practice]',win))btn.onclick=()=>{
    if(x.training!=='list')return;
    x.training=btn.dataset.practice;
    x.send({type:'practice',action:'open',kind:x.training})
  };
  const prev=win.querySelector('[data-practice="'+x.lastPractice+'"]');
  if(prev){prev.focus();prev.scrollIntoView({block:'nearest'})}
}
export function practice(x,m){
  if(x.mode!=='menu'||!$('#ns-modal')?.open)return;
  if(m.challenge&&x.training===(m.challenge.kind||m.challenge.key)&&$('#ns-modal').classList.contains('training')){
    x.lastPractice=x.training;
    x.sound.fx('console');
    challenge(x,m.challenge,true)
  }else if(m.done&&x.instrument?.training&&m.done===x.instrument.nonce){
    x.practiced.add(m.kind);x.sound.fx('done');
    x.instrument.dispose();
    training(x);
    toast(x.info.orders[m.kind][0]+' geschafft.')
  }
}

function caseLayout(x,q,trainingMode){
  const [title,hint]=x.info.orders[q.kind],[symbol,tone]=instruments[q.kind];
  const label=trainingMode?'Übung':x.map.zones[q.key];
  const more=q.to?' → '+x.map.zones[q.to]:'';
  return sheet(title,`<div class="instrumentHint" id="instrumentHint">${esc(hint)}</div>
    <div class="instrumentCase" style="--tone:${tone}">
      <div class="instrumentTag">${icon(symbol,17)}<b>${esc(label+more)}</b>
        <span>${q.part?`Schritt ${q.part} / 2`:'NS · '+q.nonce.slice(-3).toUpperCase()}</span>
      </div><div id="puzzle" class="instrumentStage unit-${q.kind}" aria-describedby="instrumentHint"></div>
      <div class="instrumentReadout"><div class="instrumentProgress"><i></i></div>
        <span role="status" aria-live="polite"></span></div>
    </div>`,`${trainingMode?action('backList','Alle Übungen','back','btn compact ghost'):action('abortJob','Schliessen','close','btn compact ghost')}
      ${action('retry','Neu ansetzen','loop','btn compact ghost')}`,'puzzle instrument')
}

export function challenge(x,q,trainingMode=false){
  if(!q||x.nonce===q.nonce)return;
  if(q.kind&&(!instruments[q.kind]||!x.info.orders?.[q.kind])){
    toast('Bitte lade die Station neu, um diesen Auftrag zu öffnen.',true);return
  }
  abort(x);
  const seat=x.state?.roster?.find(p=>p.id===x.state.me.id);
  const basic=q.kind?null:standard(x,q,trainingMode,send);
  const win=basic?.win||caseLayout(x,q,trainingMode);
  let cycle,disposed=false,busy=false;
  const life=new AbortController();
  const session={training:trainingMode,nonce:q.nonce,dispose(){
    if(disposed)return;
    disposed=true;cycle?.abort();life.abort();basic?.dispose();
    if(x.instrument===session)x.instrument=null;
    if(x.nonce===q.nonce)x.nonce=null
  }};
  x.instrument=session;x.nonce=q.nonce;
  win.addEventListener('close',()=>{
    if(win.open||disposed)return;
    const stillOpen=x.nonce===q.nonce;
    session.dispose();
    if(!stillOpen||!x.online)return;
    if(trainingMode)x.send({type:'practice',action:'cancel',nonce:q.nonce});
    else if(x.state?.me?.challenge?.nonce===q.nonce)x.send({type:'cancel',nonce:q.nonce})
  },{signal:life.signal});
  function send(type,extra={}){
    if(disposed||!win.open||x.nonce!==q.nonce)return;
    x.send({...(trainingMode?{type:'practice',action:type}:{type}),nonce:q.nonce,...extra})
  }
  if(trainingMode)$('[data-do=backList]',win).onclick=()=>training(x);
  if(basic)return;
  const board=$('#puzzle',win),readout=$('.instrumentReadout',win),meter=$('i',readout),message=$('span',readout);
  const retry=$('[data-do=retry]',win);
  if(!trainingMode)$('[data-do=abortJob]',win).onclick=()=>win.close();
  function init(){
    if(disposed)return;
    cycle?.abort();cycle=new AbortController();
    const {signal}=cycle;
    busy=false;retry.disabled=false;board.inert=false;
    board.classList.remove('completed');
    board.replaceChildren();
    const one=s=>$(s,board);
    const all=s=>$$(s,board);
    const on=(el,event,fn)=>el.addEventListener(event,e=>{if(!busy&&!disposed)fn(e)},{signal});
    const wait=(ms,cb)=>{
      const id=setTimeout(()=>{if(!signal.aborted&&!disposed&&board.isConnected&&win.open)cb()},ms);
      signal.addEventListener('abort',()=>clearTimeout(id),{once:true})
    };
    const animate=fn=>{
      const step=t=>{
        if(!disposed&&!signal.aborted&&!busy&&board.isConnected&&win.open&&fn(t)!==false)requestAnimationFrame(step)
      };
      requestAnimationFrame(step)
    };
    const say=(line,percent=0,tone='')=>{
      if(line!==message.textContent)message.textContent=line;
      meter.style.transform='scaleX('+Math.min(1,Math.max(0,percent))+')';
      readout.dataset.tone=tone
    };
    const fx=(key,gain=.82)=>{if(!disposed)x.sound.fx(key,{gain})};
    const finish=answer=>{
      if(busy||disposed||signal.aborted)return;
      // Tastatur, Multitouch und ein bereits gezogener Regler dürfen die
      // abgeschlossene Eingabe während der Schlussanimation nicht verändern.
      const submitted=answer.slice();
      busy=true;board.inert=true;board.classList.add('completed');retry.disabled=true;say('Wird geprüft …',1,'good');
      wait(260,()=>send('solve',{answer:submitted}));
      // Bei einer zurückgewiesenen Eingabe bleibt ein sichtbarer Neustart möglich.
      wait(2100,()=>{retry.disabled=false;say('Noch offen · Neu ansetzen',0,'warn')})
    };
    const api={board,q,seat,one,all,on,wait,animate,fx,finish,prime:()=>send('prime'),say,signal,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    say('Bereit');
    if(['download','upload','waste','scan','fuel','refuel','card'].includes(q.kind))machinery(api);
    else panels(api);
    const focus=one('button:not(:disabled),input');
    if(focus)focus.focus({preventScroll:true})
  }
  retry.onclick=init;
  init()
}
