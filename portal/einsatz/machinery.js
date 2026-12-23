import {character} from './crew.js?v=25';
import {icon,esc} from './ui.js?v=25';

const clamp=n=>Math.max(0,Math.min(1,n));
const svg=(view,content,cls='')=>`<svg class="${cls}" viewBox="${view}" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${content}</svg>`;
const screws=`<g fill="#9bacd2" stroke="#10152e" stroke-width="3">${[[14,14],[126,14],[14,124],[126,124]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5"/><path d="M${x-2} ${y+2}l4-4"/>`).join('')}</g>`;
function vault(){
  return svg('0 0 140 138',`<g stroke="#11172f" stroke-width="5"><rect x="3" y="3" width="134" height="132" rx="19" fill="#4c618c"/>
    <rect x="7" y="6" width="126" height="120" rx="16" fill="#829ac3" stroke="none"/>
    <rect x="18" y="24" width="104" height="90" rx="10" fill="#26375b"/>
    ${[34,61,88].map((y,i)=>`<g transform="translate(24 ${y})"><rect width="92" height="20" rx="5" fill="#475686" stroke-width="3"/>
      <path d="M10 9h32" stroke="#121e38"/><circle class="rackLED" cx="79" cy="10" r="5" stroke-width="2" fill="${i===1?'#ffe491':'#65ffd4'}"/></g>`).join('')}</g>${screws}`)
}
function module(){
  return svg('0 0 140 138',`<g stroke="#11172f" stroke-width="5">
    <path d="M43 38V8h54v30" fill="#edc679"/><path d="M57 16v17m13-17v17m13-17v17" stroke="#927146"/>
    <path d="M26 40q0-10 12-10h64q12 0 12 10v76l-14 14H40l-14-14z" fill="#008f9f"/>
    <rect x="26" y="30" rx="12" width="88" height="88" fill="#47dacb"/>
    <rect x="39" y="43" rx="7" width="62" height="48" fill="#152b46"/>
    <path d="M50 67h10l7-12 9 24 7-12h7" stroke="#6affa7" stroke-width="4" fill="none"/>
    <path d="M47 104h46" stroke-width="6"/></g>`)
}

function powerButton(api,config){
  const {q,on,one,animate,fx,finish,say}=api;
  const button=one('[data-start]');
  let active=false;
  say(config.idle);
  on(button,'click',()=>{
    if(active)return;
    button.disabled=true;active=true;button.classList.add('running');
    const start=performance.now();
    api.prime();fx(config.sound);
    let mark=0;
    animate(now=>{
      const p=clamp((now-start)/q.ms);
      const step=Math.floor(3*p);
      if(step>mark&&step<3){fx(config.tick||'data',.42);mark=step}
      config.paint(p,step);
      if(p>=1){finish(q.cells);return false}
    })
  })
}
function transfer(api){
  const {board,q,one,say}=api,up=q.kind==='upload';
  const a=up?module():vault(),b=up?vault():module();
  const device=(pic,title)=>`<div class="fileNode">${pic}<b>${title}</b></div>`;
  board.innerHTML=`<div class="fileLine">${device(a,up?'Modul':'Speicher')}
    <div class="conduit"><span class="fileCount">0 %</span>
      <div class="filePipe">${[0,1,2,3,4].map(i=>`<i style="--n:${i}"></i>`).join('')}</div>
      <div class="fileTicks">${'<i></i>'.repeat(12)}</div></div>
      ${device(b,up?'Basis':'Modul')}</div>
    <button data-start class="stationKey">${icon(up?'arrow':'download',22)}${up?'Upload':'Download'} starten</button>`;
  const count=one('.fileCount'),lights=api.all('.fileTicks i');
  powerButton(api,{sound:'console',idle:up?'Verbindung bereit':'Speichermodul bereit',paint(p,step){
    board.classList.add('streaming');
    const value=clamp(p+.017*Math.sin(p*Math.PI*5));
    count.textContent=Math.floor(value*100)+' %';
    lights.forEach((led,i)=>led.classList.toggle('lit',i<12*value));
    say(['Leitung prüfen','Daten übertragen','Inhalt vergleichen','Fertig'][step],value)
  }})
}
function scan(api){
  const {seat,board,one,say}=api;
  const model=character(seat?.color||'#14d6c4',seat?.trim??1,172,'idle','scanModel');
  const marks=Array.from({length:17},(_,i)=>`<path d="M${i%4===0?4:10} ${i*10+5}H22"/>`).join('');
  board.innerHTML=`<div class="bioScene">
    <div class="bioGlass">${svg('0 0 26 170',marks,'bioMarks')}
       <div class="bioFoot"></div>${model}<div class="scanbeam"></div></div>
    <div class="bioPanel"><small>${esc(seat?.name||'Testfigur')}</small>
      ${['Optik','Gehäuse','Antrieb'].map((label,i)=>`<div data-scan="${i}"><i></i>${label}${icon('check',16)}</div>`).join('')}
      ${svg('0 0 130 36','<path d="M1 20h24l5-6 6 11 7-9 6 4h10l6-17 9 30 6-13h8l6-8 6 8h29" fill="none" stroke="#6bf1cc" stroke-width="3"/>','bioSignal')}
    </div></div><button data-start class="stationKey">${icon('target')}Scan starten</button>`;
  const beam=one('.scanbeam'),parts=api.all('[data-scan]');
  powerButton(api,{sound:'scan',tick:'sensor',idle:'Im Messfeld bereit',paint(p,n){
    beam.style.top=7+p*84+'%';beam.style.opacity=1;
    parts.forEach((el,i)=>el.classList.toggle('checked',i<n));
    say('Messung · '+Math.floor(p*100)+' %',p)
  }})
}

function press(api,btn,{start,move,stop,keySkip=false}){
  let pointer=null,keyboard=false;
  const begin=e=>{
    if(keyboard||pointer!==null||btn.disabled)return;
    if(e.type==='keydown'){
      if(e.repeat||!['Space','Enter','ArrowDown','ArrowRight'].includes(e.code))return;
      keyboard=true
    }else{
      if(!e.isPrimary||e.button!==0)return;
      pointer=e.pointerId;btn.setPointerCapture(pointer)
    }
    e.preventDefault();btn.focus({preventScroll:true});start(e,keyboard)
  };
  const release=(e,cancel=false)=>{
    if(!keyboard&&pointer===null)return;
    if(!cancel&&e.type==='keyup'&&(!keyboard||!['Space','Enter','ArrowDown','ArrowRight'].includes(e.code)))return;
    if(e.pointerId!==undefined&&pointer!==e.pointerId)return;
    const keys=keyboard;
    pointer=null;keyboard=false;
    stop(e,keys,cancel)
  };
  api.on(btn,'pointerdown',begin);
  api.on(btn,'pointermove',e=>{if(pointer===e.pointerId)move?.(e)});
  api.on(btn,'pointerup',e=>release(e));
  api.on(btn,'pointercancel',e=>release(e,true));
  api.on(btn,'lostpointercapture',e=>release(e,true));
  if(!keySkip){
    api.on(btn,'keydown',begin);
    api.on(btn,'keyup',e=>release(e));
    api.on(btn,'blur',e=>release(e,true))
  }
  api.on(window,'blur',e=>release(e,true))
}

function hold(api,config){
  const {q,fx,animate,say,finish,one}=api;
  const btn=one('[data-hold]');
  let active=false,attempt=0,initial=0,held=false,complete=false;
  say(config.idle);
  function reset(){
    if(complete)return;
    active=false;attempt++;config.paint(0);
    btn.classList.remove('pulling');say(config.idle)
  }
  function run(){
    if(active||complete)return;
    active=true;const generation=++attempt,start=performance.now();
    api.prime();fx(config.sound);btn.classList.add('pulling');
    animate(t=>{
      if(!active||attempt!==generation)return false;
      const p=clamp((t-start)/q.ms);
      config.paint(p);
      say(config.status+' · '+Math.floor(100*p)+' %',p);
      if(p>=1){complete=true;finish(q.cells);return false}
    })
  }
  press(api,btn,{
    start(e,keys){
      held=keys;initial=e.clientY;
      if(!config.lever||keys)run();
      else say('Zieh den Griff nach unten')
    },
    move(e){
      if(!config.lever||held||complete)return;
      const delta=e.clientY-initial;
      if(delta>24)run();
      else if(delta<6&&active)reset()
    },
    stop(){reset()}
  });
}
const trash=[
 '<path d="M6 1h22l-3 31H9Z" fill="#d96c54"/><path d="M6 8h21M9 23h16" stroke="#f5c799"/>',
 '<path d="M2 12L12 1l8 4 13-1-5 19-13 8L4 27Z" fill="#d1dded"/><path d="M4 12l16 6-7 12m7-12 8-14" stroke="#7e8cb3" fill="none"/>',
 '<path d="M14 2h9v6l7 6v15H5V14l9-6Z" fill="#54cbbd"/><path d="M7 18h21v6H7Z" fill="#ffe8c0"/>',
 '<path d="M4 9l18-5 8 9-3 16H5Z" fill="#f4b064"/><path d="M4 9l9 8 16-4m-16 4v12" fill="none"/>'
];
function waste(api){
  const {board,all,one}=api;
  const pieces=Array.from({length:16},(_,i)=>{
    const x=12+(i%5)*48+(i%2)*9,y=123-Math.floor(i/5)*32;
    return `<g transform="translate(${x} ${y})"><g class="debris"><g transform="rotate(${(i*47)%160-80} 16 16)">${trash[i%4]}</g></g></g>`
  }).join('');
  board.innerHTML=`<div class="wasteMachine"><div class="compactor">
    ${svg('0 0 260 202',`<g stroke="#101933" stroke-width="3">${pieces}</g><g stroke="#0d142e" stroke-width="4">
     <rect class="hatchLeft" x="-3" y="161" width="133" height="23" rx="3" fill="url(#stripes)"/>
     <rect class="hatchRight" x="130" y="161" width="133" height="23" rx="3" fill="url(#stripes)"/></g>
     <defs><pattern id="stripes" width="22" height="26" patternUnits="userSpaceOnUse" patternTransform="skewX(-32)"><rect width="22" height="26" fill="#182037"/><rect width="11" height="26" fill="#fabc3f"/></pattern></defs>`)}
    </div><div class="handleTrack"><i>${icon('download',26)}</i>
    <button class="lever" data-hold aria-label="Zum Entleeren nach unten ziehen und halten oder Leertaste halten"><span></span></button>
    </div></div>`;
  const bits=all('.debris'),left=one('.hatchLeft'),right=one('.hatchRight');
  hold(api,{sound:'ventOut',lever:true,idle:'Griff ziehen oder Leertaste halten',status:'Schleuse offen',paint(p){
    const d=clamp(p*4)*136;
    left.setAttribute('transform',`translate(${-d} 0)`);
    right.setAttribute('transform',`translate(${d} 0)`);
    bits.forEach((g,i)=>{
      const t=clamp((p-.06-i*.022)*1.8);
      g.setAttribute('transform',`translate(${Math.sin(i*19)*t*21} ${t*t*255}) rotate(${t*(i%2?55:-80)} 15 15)`)
    })
  }})
}

function fuel(api){
  const {q,board,one}=api;
  const fill=q.kind==='fuel';
  board.innerHTML=`<div class="tanks">
    ${['Quelle',fill?'Kanister':'Antrieb'].map((text,i)=>`<div class="cylinder"><span>${text}</span><div class="tankGlass"><i style="height:${i?0:100}%"></i></div></div>`)
    .join(`<div class="tube">${icon('arrow',30)}</div>`)}</div>
    <button data-hold class="stationKey">${icon('bolt')}${fill?'Pumpe halten':'Hahn offen halten'}</button>`;
  const tanks=api.all('.tankGlass i');
  hold(api,{sound:'cooling',idle:'Gedrückt halten',status:'Durchfluss',paint(p){
    tanks[0].style.height=(1-p)*100+'%';tanks[1].style.height=p*100+'%';
    one('.tube').classList.toggle('flowing',p>0)
  }})
}

function card(api){
  const {board,q,fx,say,one,animate,seat,finish}=api;
  board.innerHTML=`<div class="badgeReader">
    <div class="badgeScreen"><span>Lesetempo</span><div class="speedBar"><b></b><i></i></div></div>
    <div class="cardTrack"><div class="cardLine">${icon('arrow',29)}</div>
      <button data-swipe class="idCard" aria-label="Ausweis nach rechts ziehen oder Leertaste im grünen Bereich loslassen">
      <b>NS · ${q.cells.join('')}</b>${character(seat?.color||'#ffa443',seat?.trim??2,59)}
      <i></i></button>
    </div></div>`;
  const badge=one('[data-swipe]'),track=one('.cardTrack'),needle=one('.speedBar i');
  let start=0,left=0,width=0,ratio=0,tick=0;
  say('Ziehen oder Leertaste kurz halten');
  function set(x){ratio=clamp(x);badge.style.transform='translateX('+(ratio*width)+'px)'}
  press(api,badge,{
    start(e,keyboard){
      width=track.clientWidth-badge.offsetWidth-12;left=e.clientX;start=performance.now();api.prime();fx('deck');
      const turn=++tick;
      badge.classList.add('slide');
      set(0);say('Im grünen Bereich loslassen');
      animate(t=>{
        if(turn!==tick)return false;
        const elapsed=t-start;
        needle.style.left=clamp(elapsed/1450)*100+'%';
        if(keyboard)set(elapsed/640);
        return elapsed<1650
      })
    },
    move(e){set((e.clientX-left)/width)},
    stop(e,keyboard,cancel){
      tick++;
      const ms=performance.now()-start;
      if(!keyboard&&!cancel)set((e.clientX-left)/width);
      badge.classList.remove('slide');
      if(!cancel&&ms>=340&&ms<=1120&&(keyboard||ratio>.84)){
        set(1);fx('data');finish(q.cells);return
      }
      set(0);needle.style.left='0%';fx('cargo',.47);
      say(cancel?'Nochmal versuchen':ms<340?'Zu schnell · etwas langsamer':ms>1120?'Zu langsam · etwas schneller':'Bis ganz nach rechts ziehen',0,'warn')
    }
  });
}

export function machinery(api){
  const kind=api.q.kind;
  if(kind==='download'||kind==='upload')transfer(api);
  else if(kind==='scan')scan(api);
  else if(kind==='waste')waste(api);
  else if(kind==='card')card(api);
  else fuel(api)
}
