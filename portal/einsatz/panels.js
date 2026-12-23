import {icon} from './ui.js?v=25';

const clamp=(x,n=10)=>Math.max(0,Math.min(n,Math.round(x)));
const cableColors=['#ff7965','#6de9ff','#ffe36a','#ba98ff'];
const symbols=['●','▲','■','◆'];
const button=(i,label,body,cls='')=>`<button type="button" data-step="${i}" aria-label="${label}" class="${cls}">${body}</button>`;
const bad=(a,msg,p=0)=>{a.fx('cargo',.4);a.say(msg,p,'warn')};
function wires(a){
  const {board,q,one,all,on,say,fx,finish}=a;
  function sockets(list,side){
    return `<div class="wireBank ${side}">${list.map((id,i)=>`<button type="button" data-${side}="${i}" style="--c:${cableColors[id]}"
       aria-label="${side==='source'?'Kabel':'Buchse'} ${id+1}"><i>${symbols[id]}</i></button>`).join('')}</div>`
  }
  board.innerHTML=`<div class="patchField">${sockets([0,1,2,3],'source')}
    <svg viewBox="0 0 300 240" preserveAspectRatio="none" class="cables" aria-hidden="true"></svg>
    ${sockets(q.cells,'socket')}</div>`;
  const cable=one('.cables'),starts=all('[data-source]'),ends=all('[data-socket]');
  let chosen=-1,done=0,ans=Array(4).fill(-1),pointer=null;
  function redraw(x=0,y=0){
    let paths='';
    for(let i=0;i<4;i++){
      if(ans[i]<0&&(i!==chosen||!x))continue;
      const X=ans[i]>=0?301:x,Y=ans[i]>=0?30+ans[i]*60:y;
      const line=`M0 ${30+i*60} C ${X*.48} ${30+i*60+11} ${X*.57} ${Y-9} ${X} ${Y}`;
      paths+=`<path d="${line}" stroke="#090d22" stroke-width="17"/><path d="${line}" stroke="${cableColors[i]}" stroke-width="10"/>`
    }
    cable.innerHTML=paths
  }
  function select(i){
    if(ans[i]>=0)return;
    chosen=i;fx('power',.6);
    starts.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(j===i)));
    say('Passendes Ende wählen · '+symbols[i],done/4)
  }
  function connect(j){
    if(chosen<0||ans[chosen]>=0)return;
    if(q.cells[j]!==chosen){bad(a,'Die Symbole passen nicht',done/4);redraw();return}
    ans[chosen]=j;done++;
    starts[chosen].disabled=ends[j].disabled=true;
    starts[chosen].setAttribute('aria-pressed','false');
    chosen=-1;redraw();fx('power');say(done+' von 4 verbunden',done/4);
    if(done===4)finish(ans)
  }
  starts.forEach((btn,i)=>{
    on(btn,'click',e=>{if(e.detail===0)select(i)});
    on(btn,'pointerdown',e=>{
      if(e.button||pointer!==null)return;
      pointer=e.pointerId;btn.setPointerCapture(pointer);select(i)
    });
    on(btn,'pointermove',e=>{
      if(pointer!==e.pointerId||chosen!==i)return;
      const r=cable.getBoundingClientRect();
      redraw((e.clientX-r.left)*300/r.width,(e.clientY-r.top)*240/r.height)
    });
    on(btn,'pointerup',e=>{
      if(pointer!==e.pointerId)return;
      pointer=null;
      const end=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-socket]');
      if(end)connect(+end.dataset.socket);
      redraw()
    });
    on(btn,'lostpointercapture',()=>{pointer=null;redraw()})
  });
  ends.forEach((el,i)=>on(el,'click',()=>connect(i)));
  say('Ziehen oder beide Enden antippen')
}

function numbered(a){
  const {board,q,one,all,on,say,finish,fx}=a,course=q.kind==='course';
  const pos=[[12,28],[46,19],[84,26],[18,75],[56,80],[88,66]];
  board.innerHTML=`<div class="${course?'constellation starNoise':'valveMatrix'}">
    ${course?'<svg class="plotted" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="#8cfff1" vector-effect="non-scaling-stroke" stroke-width="4"/></svg>':''}
    ${q.cells.map((n,i)=>button(i,(course?'Funkfeuer ':'Ventil ')+n,`<b>${n}</b>`)).join('')}</div>`;
  let order=[],drawing=false;
  const keys=all('button');
  function hit(i){
    if(order.includes(i))return;
    if(q.cells[i]!==order.length+1){bad(a,'Als Nächstes die '+(order.length+1),order.length/keys.length);return}
    order.push(i);keys[i].classList.add('linked');fx(course?'sensor':'cooling');
    if(course)one('polyline').setAttribute('points',order.map(n=>pos[n].join(',')).join(' '));
    say('Weiter mit '+(order.length+1),order.length/keys.length);
    if(order.length===keys.length)finish(order)
  }
  keys.forEach((key,i)=>{
    if(course){key.style.left=pos[i][0]+'%';key.style.top=pos[i][1]+'%'}
    on(key,'click',()=>hit(i))
  });
  if(course){
    on(board,'pointerdown',e=>{
      const first=e.target.closest('[data-step]');
      if(!first||e.button||!e.isPrimary)return;
      drawing=true;
      if(q.cells[+first.dataset.step]===order.length+1)hit(+first.dataset.step)
    });
    on(board,'pointermove',e=>{
      if(!drawing||!e.buttons)return;
      const button=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-step]');
      if(button&&q.cells[+button.dataset.step]===order.length+1)hit(+button.dataset.step)
    });
    for(const event of ['pointerup','pointercancel'])on(window,event,()=>{drawing=false})
  }
  say('Beginne mit der 1')
}

function debris(a){
  const {board,q,all,fx,say,on,finish}=a,filter=q.kind==='filter';
  const rock=`<svg viewBox="0 0 60 55" aria-hidden="true" stroke="#111429" stroke-linejoin="round" stroke-width="3.5">
    <path d="M4 28L14 8 33 3l18 12 6 21-18 15-22-2Z" fill="#946959"/>
    <path d="M4 28L14 8 33 3l18 12-6 13-21 10Z" fill="#d6a078" stroke="none"/>
    <path d="M11 20L16 10 31 6" stroke="#f7c59c" fill="none"/>
    <ellipse cx="35" cy="18" rx="7" ry="5" fill="#91644d"/><circle cx="18" cy="31" r="4" fill="#745348"/></svg>`;
  const lint=`<svg viewBox="0 0 60 55" aria-hidden="true" stroke="#151c30" stroke-width="3.8" stroke-linejoin="round">
    <path d="M10 42Q1 13 50 5Q52 49 10 42Z" fill="#aee16e"/>
    <path d="M6 48L39 16M26 28V17M26 28H37" fill="none" stroke="#36573f"/></svg>`;
  board.innerHTML=`<div class="debrisField ${filter?'mesh':'starNoise'}">
    ${filter?'<div class="intake"></div>':'<div class="reticle"></div>'}
    ${q.cells.map((c,i)=>button(c,(filter?'Blatt ':'Brocken ')+(i+1),filter?lint:rock,'piece')).join('')}</div>`;
  const done=[];
  function hit(btn){
    if(btn.disabled)return;
    btn.disabled=true;btn.classList.add('cleared');done.push(+btn.dataset.step);
    fx(filter?'ice':'cargo',.7);say((q.cells.length-done.length)+' übrig',done.length/q.cells.length);
    if(done.length===q.cells.length)finish(done)
  }
  all('button').forEach((btn,i)=>{
    const c=+btn.dataset.step;
    btn.style.left=((filter?11:13)+(c%4)*(filter?21:24)+(i%2)*1.7)+'%';
    btn.style.top=(17+31*Math.floor(c/4)+i%3*2.4)+'%';
    btn.style.setProperty('--angle',(c*41)+'deg');
    btn.style.animationDelay=(-i*.8)+'s';
    on(btn,'click',()=>hit(btn));
    if(filter){
      on(btn,'pointerdown',e=>{if(e.button===0)hit(btn)});
      on(board,'pointermove',e=>{
        if(e.buttons&&document.elementFromPoint(e.clientX,e.clientY)?.closest('.piece')===btn)hit(btn)
      })
    }
  });
  say(q.cells.length+' übrig')
}

function shields(a){
  const {board,q,all,fx,say,on,finish}=a;
  const state=[...q.cells];
  board.innerHTML=`<div class="shieldArray">${state.map((n,i)=>button(i,'Schild '+(i+1),'')).join('')}</div>`;
  const keys=all('button');
  function draw(){
    keys.forEach((el,i)=>{
      const x=i?50+31*Math.sin((i-1)*Math.PI/3):50,y=i?50+31*Math.cos((i-1)*Math.PI/3):50;
      el.style.left=x+'%';el.style.top=y+'%';
      el.setAttribute('aria-pressed',String(!!state[i]));el.innerHTML=icon(state[i]?'shield':'close',26)
    });
    const n=state.reduce((a,b)=>a+b,0);say(n+' von 7 aktiv',n/7);
    if(n===7)finish(state)
  }
  keys.forEach((btn,i)=>on(btn,'click',()=>{state[i]=1-state[i];fx('shield',.58);draw()}));draw()
}
function sliders(a){
  const {board,q,one,all,say,on,fx,finish}=a,align=q.kind==='align';
  const state=[...q.cells];
  board.innerHTML=`<div class="${align?'jetPanel':'breakerPanel'}">
    ${state.map((v,i)=>`<label class="${i===q.target?'wanted':''}">
      ${align?`<div class="jet">${icon('arrow',34)}</div>`:`<b>${i===q.target?icon('bolt',18):'ABCDE'[i]}</b>`}
      <input aria-label="${(align?'Schub ':'Stromkreis ')+(i+1)}" type="range" min="0" max="10" step="1" value="${v}">
      <span>${v}</span></label>`).join('')}</div>`;
  const sliders=all('input');
  function draw(){
    const goal=state.map((n,i)=>align?5:i===q.target?10:q.cells[i]);
    let score=0;
    sliders.forEach((input,i)=>{
      const label=input.parentElement,value=state[i];
      const ok=value===goal[i];
      label.classList.toggle('lit',ok);
      label.querySelector('span').textContent=value+' / '+goal[i];
      if(align)label.querySelector('.jet').style.setProperty('--deflection',((value-5)*7)+'deg');
      score+=ok?1:0
    });
    say(align?'Zielwert 5 · '+score+' von 2':'Regler '+('ABCDE'[q.target])+' hochschieben',
        align?score/2:(state[q.target]/10));
    if(score===state.length)finish(state)
  }
  sliders.forEach((input,i)=>{
    on(input,'input',()=>{state[i]=+input.value;draw()});
    on(input,'change',()=>fx(align?'sensor':'power'));
    if(!align&&i!==q.target)input.disabled=true
  });draw()
}
function relay(a){
  const {board,one,q,on,say,fx,finish}=a;
  let angle=q.cells[0];
  board.innerHTML=`<div class="coupling"><i></i><button data-turn aria-label="Kontakt um 90 Grad drehen">
    <span></span>${icon('bolt',38)}</button><i></i></div>`;
  const dial=one('[data-turn]');
  const turn=()=>{dial.style.setProperty('--turn',(angle*90)+'deg')};
  turn();say('Drehen, bis der Pfeil nach rechts zeigt');
  on(dial,'click',()=>{
    angle++;turn();fx('power');
    if(angle%4===0){dial.disabled=true;finish([0])}
  })
}
function code(a){
  const {board,one,q,all,on,say,fx,finish}=a;
  let values=[];
  board.innerHTML=`<div class="pinConsole"><div class="pinCard"><small>Zugangscode</small><b>${q.cells.join(' ')}</b><i></i></div>
    <div class="pinKeys"><output>· · · · ·</output>${[1,2,3,4,5,6,7,8,9,0].map(i=>button(i,'Ziffer '+i,i)).join('')}</div></div>`;
  function digit(i){
    if(i!==q.cells[values.length]){values=[];bad(a,'Code falsch · erneut eingeben')}
    else{
      values.push(i);fx('data',.54);say('Code eingeben',values.length/5);
      if(values.length===q.cells.length)finish(values)
    }
    one('output').textContent=[...values,...Array(5-values.length).fill('·')].join(' ')
  }
  all('button').forEach(btn=>on(btn,'click',()=>digit(+btn.dataset.step)));
  on(board,'keydown',e=>{if(!e.repeat&&/^\d$/.test(e.key)){e.preventDefault();digit(+e.key)}});
  say('Fünf Ziffern eingeben')
}

function timing(a){
  const {board,one,all,q,say,fx,on,animate,finish}=a;
  const ans=[];
  board.innerHTML=`<div class="rotorRack">${q.cells.map((n,i)=>`<div style="--sector:${n*36}deg"><span>${i+1}</span><i></i></div>`).join('')}</div>
    <button class="stationKey" data-stop>${icon('target')}Rotor stoppen</button>`;
  const wheels=all('.rotorRack>div'),key=one('[data-stop]');
  let start=performance.now(),speed=0,reading=0;
  function step(t){
    const i=ans.length;if(i===3)return false;
    const wheel=wheels[i];
    wheel.classList.add('turning');
    const period=(a.reduced?4800:2960)-i*170+speed;
    reading=((t-start)/period*360+214+360)%360;
    wheel.querySelector('i').style.transform=`rotate(${reading}deg)`;
    key.classList.toggle('sweet',reading<=29||reading>=331)
  }
  animate(step);
  on(key,'click',()=>{
    const i=ans.length;if(i>=3)return;
    step(performance.now());
    if(reading>32&&reading<328){
      const current=(performance.now()-start)/((a.reduced?4800:2960)-i*170+speed);
      speed=Math.min(speed+440,2400);
      start=performance.now()-current*((a.reduced?4800:2960)-i*170+speed);
      bad(a,'Knapp daneben · Rotor langsamer',i/3);return
    }
    wheels[i].className='latched';key.classList.remove('sweet');fx('sensor');
    ans.push(q.cells[i]);start=performance.now();speed=0;
    say(ans.length+' von 3 arretiert',ans.length/3);
    if(ans.length===3)finish(ans)
  });
  say('Am grünen Bogen stoppen')
}

function beacon(a){
  const {board,q,say,one,on,fx,finish,wait}=a;
  board.innerHTML=`<div class="aerial starNoise"><button data-cross aria-label="Antenne mit Pfeiltasten zum Signal bewegen">
      <span class="radarPing"></span><i class="crossHair"></i></button></div>`;
  const sky=one('[data-cross]'),cross=one('.crossHair'),ping=one('.radarPing');
  let state=[5,5],ready=0;
  const move=(what,x,y)=>{what.style.left=(x*10)+'%';what.style.top=(y*10)+'%'};
  move(ping,...q.cells);move(cross,...state);
  function adjust(x,y){
    const s=[clamp(x),clamp(y)];
    if(state.join()===s.join())return;
    state=s;move(cross,...s);
    const n=++ready;
    const delta=Math.hypot(s[0]-q.cells[0],s[1]-q.cells[1]);
    sky.classList.toggle('onTarget',!delta);
    say(delta?'Signal suchen':'Signal gefunden',Math.max(0,1-delta/7));
    if(!delta){fx('sensor');wait(480,()=>{if(n===ready)finish(s)})}
  }
  function pointer(e){
    const r=sky.getBoundingClientRect();
    adjust((e.clientX-r.left)*10/r.width,(e.clientY-r.top)*10/r.height)
  }
  on(sky,'pointerdown',e=>{sky.setPointerCapture(e.pointerId);pointer(e)});
  on(sky,'pointermove',e=>{if(e.buttons)pointer(e)});
  on(sky,'keydown',e=>{
    const step={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(step){e.preventDefault();adjust(state[0]+step[0],state[1]+step[1])}
  });
  say('Ziel antippen oder Pfeiltasten nutzen')
}

export function panels(a){
  ({wires,course:numbered,numbers:numbered,rocks:debris,filter:debris,shields,align:sliders,
    divert:sliders,relay,timing,beacon,access:code})[a.q.kind](a)
}
