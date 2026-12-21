import {$,$$,esc,action,tool,icon,sheet,toast} from './ui.js?v=24';

const codes={power:'Spannung',sensor:'Ringe',data:'Pakete',cooling:'Durchfluss',sample:'Spektrum',cargo:'Kennungen',diag:'Relais'};
export function challenge(x,q){
  if(!q)return;
  if(x.nonce===q.nonce)return;
  const d=$('#ns-modal');
  const info=x.info.tasks[q.key];
  x.nonce=q.nonce;
  const win=sheet(q.repair?'Störung beheben':info[0],`<div class="over">${esc(x.map.zones[q.key])} / ${codes[q.key]}</div><p class="puzzlehint">${esc(info[1])}</p>
          <div id="puzzle"></div>`,action('retry','Neu ansetzen','loop','btn ghost compact')+
          action('submit','Bestätigen','check'),'puzzle');
  const board=$('#puzzle');
  let state=[],flashing=false,timer;
  const submit=$('[data-do=submit]',win);
  const submitAnswer=()=>{x.send({type:'solve',nonce:q.nonce,answer:state})};
  const update=()=>{
    if(!board.isConnected)return;
    const value=state.reduce((s,id)=>s+q.cells[id],0);
    let html='';
    if(q.key==='power'){
      html=`<div class="volts"><span class="${value===q.target?'mint':value>q.target?'bad':''}">${value} V</span>
      ${icon('arrow',28)}<span>${q.target} V</span></div>
      <div class="cellGrid">${q.cells.map((n,i)=>`<button data-value="${i}" aria-pressed="${state.includes(i)}" class="switch ${state.includes(i)?'on':''}">${icon('bolt',23)} ${n} V</button>`).join('')}</div>`;
      submit.disabled=value!==q.target
    }else if(q.key==='data'||q.key==='diag'){
      const hidden=q.key==='diag'&&!flashing;
      html=`<div class="packetRow">${q.target.map((n,i)=>`<label class="packet ${state[i]!==undefined?'on':''}" data-packet="${i}">${state[i]!==undefined?q.cells[state[i]]:(hidden||flashing?'·':n)}</label>`).join('')}</div>
        <div class="switches">${q.cells.map((n,i)=>`<button class="switch ${state.includes(i)?'on':''}" data-value="${i}" ${state.includes(i)||flashing?'disabled':''}>${n}</button>`).join('')}</div>
        <p class="hint">${q.key==='diag'?'Merke dir die Leuchtfolge. Mit „Neu ansetzen“ wiederholst du sie.':'Lies die obere Reihe von links nach rechts.'}</p>`;
      submit.disabled=state.length!==q.cells.length
    }else if(q.key==='sample'){
      html=`<div class="samples">${q.cells.map((arr,i)=>`<button data-value="${i}" class="switch ${state[0]===i?'on':''}" aria-label="Probe ${i+1}, Werte ${arr.join(' ')}">
          <span class="bars">${arr.map(v=>`<i style="height:${v*11}px"></i>`).join('')}</span><small>Probe ${i+1}</small></button>`).join('')}</div>`;
      submit.disabled=!state.length
    }else if(q.key==='cargo'){
      html=`<div class="freightlist"><div class="spread eyebrow"><span>Frachtbrief</span><span>Container</span></div>${q.cells.map((str,i)=>`<button data-value="${i}" class="switch ${state[0]===i?'on':''}"><b>${esc(q.target[i])}</b><span>${esc(str)}</span></button>`).join('')}</div>`;
      submit.disabled=!state.length
    }else{
      const rings=q.key==='sensor';
      // Beim Drehen bleiben die Tasten für weitere Eingaben und den Fokus erhalten.
      const gauges=$$('.gauge',board);
      if(gauges.length===state.length){
        gauges.forEach((g,i)=>{
          const value=state[i];
          g.classList.toggle('on',value===q.target[i]);
          if(rings)$('.dial b',g).style.transform=`rotate(${value*45}deg)`;
          else $('.liquid b',g).style.height=`${value*10+4}%`;
          $('strong',g).textContent=`${value} / ${q.target[i]}`
        });
        submit.disabled=!state.every((v,i)=>v===q.target[i]);
        return
      }
      html=`<div class="gauges">${state.map((v,i)=>`<div class="gauge ${v===q.target[i]?'on':''}">
        <div class="eyebrow">${rings?'Ring':'Kreis'} ${i+1}</div>
        ${rings?`<div class="dial"><i style="transform:rotate(${q.target[i]*45}deg)"></i><b style="transform:rotate(${v*45}deg)"></b></div>`:
          `<div class="liquid"><b style="height:${v*10+4}%"></b><i style="bottom:${q.target[i]*10+4}%"></i></div>`}
        <strong>${v} / ${q.target[i]}</strong><div class="row"><button class="tool" data-mod="-1" data-value="${i}" aria-label="Verringern ${i+1}">${icon('minus')}</button><button class="tool" data-mod="1" data-value="${i}" aria-label="Erhöhen ${i+1}">${icon('plus')}</button></div></div>`).join('')}</div>`;
      submit.disabled=!state.every((v,i)=>v===q.target[i])
    }
    board.innerHTML=html
  };
  function init(){
    clearInterval(timer);
    state=['sensor','cooling'].includes(q.key)?[...q.cells]:[];
    flashing=q.key==='diag';update();
    if(flashing){
      let i=0;
      timer=setInterval(()=>{
        if(!board.isConnected){clearInterval(timer);return}
        $$('.switch',board).forEach(el=>el.classList.remove('pulse'));
        if(i===q.target.length){clearInterval(timer);flashing=false;update();return}
        const cell=q.cells.indexOf(q.target[i++]);
        x.sound.fx('diag'+cell);
        $('[data-value="'+cell+'"]',board).classList.add('pulse')
      },520)
    }
  }
  board.onclick=e=>{
    const el=e.target.closest('[data-value]');if(!el||flashing||el.disabled)return;
    const v=+el.dataset.value;
    if(q.key==='power')state=state.includes(v)?state.filter(i=>i!==v):[...state,v];
    else if(q.key==='cargo'||q.key==='sample')state=[v];
    else if(q.key==='data'||q.key==='diag')state.push(v);
    else state[v]=(state[v]+Number(el.dataset.mod)+q.limit)%q.limit;
    x.sound.fx(q.key==='diag'?'diag'+v:q.key);
    const keyboard=e.detail===0;
    update();
    if(keyboard&&!el.isConnected)$('[data-value="'+v+'"]'+(el.dataset.mod?'[data-mod="'+el.dataset.mod+'"]':''),board)?.focus()
  };
  submit.onclick=submitAnswer;
  $('[data-do=retry]',win).onclick=init;
  d.addEventListener('close',()=>{
    clearInterval(timer);
    if(x.nonce===q.nonce){
      x.nonce=null;
      if(x.state?.me?.challenge?.nonce===q.nonce)x.send({type:'cancel',nonce:q.nonce})
    }
  },{once:true});
  init()
}
