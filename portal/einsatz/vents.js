import {$,esc,clamp,faction,portrait,toast} from './ui.js?v=25';
import {badge} from './crew.js?v=25';
import {U,rect,poly,circle,line,type,edge} from './interior.js?v=25';

const rim='#252339';
const energy={A:'#ff705e',B:'#d890ff'};

// Festes Bodenblech und zwei gegenläufige Schieber. Nur für sichtbare
// Bewegungen öffnet sich die Luke. Die Fahrt selbst bleibt privat.
export function drawVents(c,map,people,me,t,bounds){
  const [left,top,w,h]=bounds;
  for(const [key,v] of Object.entries(map.vents||{})){
    const x=v.pos[0]*U,y=v.pos[1]*U;
    if(x<left-45||y<top-45||x>left+w+45||y>top+h+45)continue;
    let lift=0;
    for(const p of people.values()){
      if(p.hatch?.door===key){
        const n=p.hatch.progress;
        lift=Math.max(lift,clamp(Math.min(n,1-n)*5.8,0,1))
      }
    }
    const active=me.hatch===key&&!me.vent&&!me.hidden;
    const show=me.alive&&faction(me.role);
    const color=energy[key[0]];
    c.save();c.translate(x,y);c.lineJoin=c.lineCap='round';
    if(active){
      const s=3+Math.sin(t*5);
      rect(c,-33-s,-18-s,66+2*s,36+2*s,'#ff716c55',color,9,2.8)
    }
    const frame=[[-30,-11],[-25,-16],[25,-16],[30,-11],[30,10],[25,15],[-25,15],[-30,10]];
    c.translate(0,3);poly(c,frame,'#4b516e',edge,2.8);
    c.translate(0,-4);poly(c,frame,'#8996aa',edge,2.9);
    line(c,-23,-13,23,-13,'#cfdbea',1.8);
    for(const i of [-1,1]){
      for(const j of [-1,1]){
        circle(c,i*26,j*9,1.65,'#2f354e');
        circle(c,i*26-.35,j*9-.6,.7,'#c2deed')
      }
    }
    rect(c,-23,-10,46,20,'#11152b',rim,3,2);
    if(lift){
      for(let i=0;i<4;i++)line(c,10,-6+4*i,18,-6+4*i,'#424566',1.3);
      line(c,9,-8,9,9,'#464b69',1.5);line(c,19,-8,19,9,'#464b69',1.5)
    }
    for(const side of [-1,1]){
      c.save();c.scale(side,1);c.translate(21.8*lift,0);
      rect(c,0,-9.3,22,18.6,'#62718d',rim,2.2,2);
      for(const y of [-6,-2,2,6]){
        line(c,3,y,18,y,'#23283a',2.6);line(c,4,y+.95,17,y+.95,'#abc2cf',.95)
      }
      c.restore()
    }
    for(let j=-2;j<=2;j++){
      const dx=j*6.7;
      poly(c,[[dx-3,14],[dx-.6,10.5],[dx+3,10.5],[dx+.5,14]],show?color:'#ffd376')
    }
    if(show){
      rect(c,-10,-21,20,12,active?color:'#28243b',edge,4,2);
      type(c,key,0,-14.5,active?'#16182a':color,10)
    }
    c.restore()
  }
}

export function markVents(c,map,proj,mini){
  if(!map.vents)return;
  const vents=Object.entries(map.vents);
  c.save();
  if(!mini){
    c.setLineDash([5,4]);
    for(const [key,v] of vents)for(const id of v.links)if(key<id){
      line(c,...proj(...v.pos),...proj(...map.vents[id].pos),energy[key[0]]+'a8',2)
    }
    c.setLineDash([])
  }
  for(const [key,v] of vents){
    const [x,y]=proj(...v.pos),ink=energy[key[0]];
    if(mini)rect(c,x-2.5,y-1.75,5,3.5,ink,edge,1,1);
    else{
      rect(c,x-10,y-7,20,14,ink,edge,4,2.4);
      type(c,key,x,y+.5,edge,10.7)
    }
  }
  c.restore()
}

export function ventPanel(x,previous){
  const s=x.state,me=s.me,d=me.duct,el=$('#ductControls');
  const show=d&&['inside','travel'].includes(d.stage);
  el.hidden=!show;
  el.closest('.fieldScreen').classList.toggle('inDuct',!!d);
  if(!d&&previous?.me.duct)el.replaceChildren();
  if(!show)return;
  const hatch=x.map.vents[d.door],travel=d.stage==='travel';
  const who=s.roster.find(q=>q.id===me.id);
  const route=hatch.links.indexOf(d.target);
  const identity=[d.door,d.target,s.id].join('|');
  if(el.dataset.state!==identity||!el.firstElementChild){
    el.dataset.state=identity;
    el.innerHTML=`<section class="ductBox" aria-labelledby="ductRoom" style="--ductTint:${energy[d.door[0]]}">
      <header><span class="ductIcon">${badge('vent')}</span><div><small>Schachtnetz ${d.door[0]}</small>
        <h2 id="ductRoom" aria-live="polite">${travel?'Nach '+esc(x.map.vents[d.target].zone):esc(hatch.zone)}</h2></div>
        <b id="ductTime"></b></header>
      <div class="ductLine"><i></i></div>
      <div class="ductWays">
        <div class="ductPipe"><i class="ductPulse"></i></div>
        ${hatch.links.map((k,i)=>`<button type="button" data-do="hop-${i}" class="ductStop${i===route?' destination':''}" ${travel?'disabled':''}>
           <span><kbd>${i+1}</kbd>${k}</span><b>${esc(x.map.vents[k].zone)}</b>
           <small>${i===route?'Unterwegs':'Wechseln'}</small></button>`).join('')}
        <div class="ductAvatar">${portrait(who.color,who.trim,74)}</div>
      </div>
      <footer><span>${travel?'Im Schacht unterwegs':'Automatischer Ausstieg nach Ablauf'}</span>
        <button class="ductExit" type="button" data-do="vent" ${travel?'disabled':''}><kbd>V</kbd> Aussteigen</button>
      </footer></section>`;
    el.querySelector('.ductBox').classList.toggle('travelling',travel)
  }
  $('#ductTime').textContent=Math.ceil(d.left)+' s';
  el.style.setProperty('--ductTime',String(d.left/10));
  el.classList.toggle('critical',d.left<=3);
  const progress=travel?(1-d.wait/1.2)*(route===1?1:-1):0;
  el.style.setProperty('--ductTravel',String(progress));
  for(const btn of el.querySelectorAll('.ductStop'))btn.disabled=travel||d.left<=1.3
}

export function ventButton(x,id){
  const me=x.state.me,d=me.duct;
  if(!faction(me.role)||!me.alive)return;
  if(d){
    if(d.stage!=='inside')return;
    const target=id==='vent'?d.door:x.map.vents[d.door].links[Number(id.slice(4))];
    if(target&&(!id.startsWith('hop-')||d.left>1.3))x.send({type:'vent',door:d.door,target});
    return
  }
  if(id!=='vent')return;
  if(!me.hatch){toast('Geh zu einer Luke. Auf dem Deckplan sind die Schächte markiert.');return}
  if(me.vent||me.hidden){toast(me.hidden?'Erst die Tarnung abwarten.':'Zugang in '+Math.ceil(me.vent)+' Sekunden frei.');return}
  x.keys.clear();x.axis=[0,0];
  x.send({type:'vent',door:me.hatch})
}
