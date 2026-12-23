import {clamp,dist,labelColor} from './ui.js?v=25';
import {botCanvas} from './crew.js?v=25';
import {drawVents,markVents} from './vents.js?v=25';
import {paintDeck,snowLayer,machineryLights,routeColors,U as UNIT,TAU,rect,poly,line,circle,type,edge} from './interior.js?v=25';
const themes={
  orbit:['#263c44','#101e26','#73d9d1','#c99358','#070e17'],
  freight:['#4a4036','#231e1c','#e3a960','#ef7852','#100e13'],
  frost:['#314a57','#142935','#99d8ff','#afb9fc','#122530']
};
function rng(seed){return ()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}}
const edges=[[0,-1],[-1,0],[1,0],[0,1]];
export function geom(map){
  const cells=new Set(), zones=new Map(),obstacles=new Set();
  let w=0,h=0;
  function add(x,y,a,b,z){
    w=Math.max(w,x+a+2);h=Math.max(h,y+b+2);
    for(let i=x;i<x+a;i++) for(let j=y;j<y+b;j++){cells.add(i+j*128);zones.set(i+j*128,z)}
  }
  for(const r of map.corridors)add(...r,'gang');
  for(const [name,x,y,a,b,k] of map.rooms)add(x,y,a,b,k);
  for(const [x,y,a,b] of map.props) for(let i=x;i<x+a;i++) for(let j=y;j<y+b;j++) obstacles.add(i+j*128);
  const walls=[];
  for(const key of cells){
    let x=key%128,y=Math.floor(key/128);
    edges.forEach(([a,b],i)=>{if(!cells.has(x+a+(y+b)*128))walls.push([x,y,i])})
  }
  return {cells,zones,obstacles,walls,w,h,
    free:(x,y)=>{const key=Math.floor(x)+128*Math.floor(y);return cells.has(key)&&!obstacles.has(key)}};
}


function automaton(c,p,row,me,time,overview){
  const i=row.trim??(Number(row.id.slice(1))-1);
  const isMe=p.id===me.id;
  const off=isMe&&!me.alive||p.dead;
  c.save();c.translate(p.pos[0]*UNIT,p.pos[1]*UNIT);
  if(overview)c.scale(1.8,1.8);
  if(p.hatch){
    const t=p.hatch.progress;
    const f=p.hatch.stage==='in'?t:1-t;
    const depth=clamp((f-.15)/.67,0,1);
    const dip=depth*depth*(3-2*depth);
    c.beginPath();c.rect(-32,-70,64,80);c.clip();
    c.translate(0,54*dip-4*Math.sin(depth*Math.PI*1.7));
    c.rotate(.15*Math.sin(depth*Math.PI));
    c.scale(1-.15*dip,1-.13*dip)
  }
  if(p.veil||off)c.globalAlpha=.55;
  c.lineJoin=c.lineCap='round';
  if(p.shield)circle(c,0,-10,31,'#43ffb92e','#bfffe8',2.7);
  if(!p.hatch){
    c.beginPath();c.ellipse(0,10,16,5,0,0,TAU);
    c.fillStyle='#23234588';c.fill()
  }
  if(isMe&&!p.hatch){
    c.beginPath();c.ellipse(0,9,20,7.4,0,0,TAU);
    c.strokeStyle='#191429';c.lineWidth=3.8;c.stroke();c.strokeStyle='#fff99b';c.lineWidth=2.3;c.stroke()
  }
  c.scale(p.dir<-.04?-.48:.48,.48);c.translate(-50,-83);
  botCanvas(c,row.color,i,p.phase,time,off?'off':p.station?'task':p.moving?'walk':'idle');
  c.restore();
  if(p.station){
    const x=p.pos[0]*UNIT,y=p.pos[1]*UNIT;
    rect(c,x+12,y-40,20,14,'#f8f7fd',edge,6,1.8);
    for(let j=0;j<3;j++)circle(c,x+17+j*5,y-33-Math.sin(time*6+j)*1.4,1.5,'#413e62')
  }
}
function point(c,x,y,key,t,on,emergency=false,near=false){
  c.save();c.translate(x,y);c.lineJoin='round';c.lineCap='round';
  if(key==='hub'){
    const accent=on?'#79f4be':'#fcb957';
    c.beginPath();c.ellipse(0,5,42,29,0,0,TAU);c.fillStyle='#27264750';c.fill();
    const oct=[[-38,-11],[-22,-25],[22,-25],[38,-11],[38,9],[22,25],[-22,25],[-38,9]];
    poly(c,oct,'#555c87',edge,3.2);rect(c,-14,15,28,7,accent,edge,1,2);
    c.translate(0,-8);poly(c,oct,'#808bb2',edge,3.1);
    for(const [x,y] of [[-22,15],[22,15],[-22,-15],[22,-15]])circle(c,x,y,2.3,'#394262');
    circle(c,0,0,19,'#363350',edge,2);
    circle(c,0,-3,15,'#fd8344',edge,2.4);
    circle(c,0,-6,13,accent,edge,1.6);
    circle(c,0,-6,3,'#512e28');
    for(const d of [-1,1]){
      c.beginPath();c.moveTo(d*6,-11);c.quadraticCurveTo(d*10,-6,d*6,-1);
      c.strokeStyle='#512e28';c.lineWidth=2.5;c.stroke()
    }
  }else{
    const glow=on?(emergency?'#ff6964':'#ffeb56'):'#aab8d3';
    if(on){
      rect(c,-23,-30,46,54,'#fbee5433','#2e2034',9,6);
      rect(c,-23,-30,46,54,null,glow,9,3.4);
    }
    rect(c,-17,-19,34,37,'#50516b',edge,5,3);
    for(let i=-10;i<=10;i+=5)line(c,i,9,i,14,'#27283d',2);
    rect(c,-19,-25,38,31,'#bfd0df',edge,5,2.6);
    rect(c,-15,-21,30,20,'#243354',edge,3,1.8);
    if(emergency)type(c,'!',0,-10,'#ff827c',20,'center','Lilita');
    else moduleIcon(c,key,on?'#95ffd1':'#62c9e1',t);
    circle(c,12,2,1.7,'#de686a');rect(c,-12,1,14,2,'#434763');
    if(on&&!near){
      const delta=Math.sin(t*4)*2.4;
      poly(c,[[-10,-48+delta],[10,-48+delta],[0,-36+delta]],glow,edge,2.4)
    }
  }
  c.restore()
}
export function tagNames(c,ordered,st,me,cx,cy,s,w,h,overview,panels=[]){
  const used=[],avatars=[],ref=new Map(st.roster.map(r=>[r.id,r]));
  const point=p=>[(p.pos[0]-cx)*s+w/2,(p.pos[1]-cy)*s+h/2];
  const f=s*(overview?1.8:1);
  for(const p of ordered){const [x,y]=point(p);avatars.push([x,y-.35*f,f*1.05,f*1.24])}
  const overlaps=([x,y,w,h],[a,b,u,v])=>Math.abs(a-x)<.5*(u+w)&&Math.abs(b-y)<.5*(v+h);
  c.save();c.lineJoin='round';c.lineCap='round';c.textAlign='center';c.textBaseline='middle';
  for(const p of [...ordered].sort((a,b)=>Number(a.id!==me.id)-Number(b.id!==me.id)||a.id.localeCompare(b.id))){
    const row=ref.get(p.id);if(!row)continue;
    const [px,py]=point(p);
    if(px<0||py<0||px>w||py>h+f)continue;
    const label=row.name+(row.bot?' (KI)':'');
    const size=overview?12:clamp(s*.348,12,20);
    c.font=`1000 ${size}px Nunito,Arial,sans-serif`;
    const wide=Math.min(c.measureText(label).width+9,Math.max(94,Math.min(f*2.45,196))),ht=size+6;
    let best=null,loss=Infinity;
    const sy=py-f*(p.station?1.07:1.015)-ht/2;
    const candidates=[[0,0],[0,-ht],[-wide*.5,0],[wide*.5,0],[0,-ht*2],[-wide*.69,-ht],[wide*.69,-ht],
       [0,py-sy+f*.41+ht/2],[-wide*.96,0],[wide*.96,0],[-wide*.65,-2*ht],[wide*.65,-2*ht],[0,-3*ht],[-wide,-2*ht],[wide,-2*ht],[0,-4*ht],[-wide,ht],[wide,ht],[-wide*.3,-5*ht],[wide*.8,-3*ht]];
    for(const box of panels){
      if(!overlaps(box,[px,sy,wide+6,ht+4]))continue;
      const [a,b,u,v]=box;
      for(const dy of [0,-ht,ht,-ht*2]){
        candidates.push([a+(a>w/2?-1:1)*((u+wide)/2+3)-px,dy])
      }
      candidates.push([0,b+(b>h/2?-1:1)*((v+ht)/2+3)-sy])
    }
    for(const [dx,dy] of candidates){
      const box=[clamp(px+dx,wide*.5+2,w-wide*.5-2),clamp(sy+dy,ht*.5,h-ht*.5),wide,ht];
      const hit=used.filter(q=>overlaps(q,box)).length*2000+avatars.filter(q=>overlaps(q,box)).length*380+
          (panels.some(q=>overlaps(q,box))?3500:0)+Math.hypot(box[0]-px,box[1]-sy);
      if(hit<loss){loss=hit;best=box;if(!loss)break}
    }
    const [x,y]=best;used.push(best);
    if(Math.abs(x-px)+Math.abs(sy-y)>10&&!overview)line(c,x,y,px,py+(y>py?.32:-.88)*f,'#17132991',1.5);
    c.strokeStyle='#100e21';c.lineWidth=Math.max(3.3,size*.24);c.strokeText(label,x,y,wide-8);
    c.fillStyle=labelColor(me,p.id);c.fillText(label,x,y,wide-8)
  }
  c.restore();return [...used,...avatars,...panels]
}
const rays=Array.from({length:384},(_,i)=>{
  const dx=Math.cos(TAU*(i+.5)/384),dy=Math.sin(TAU*(i+.5)/384);
  return [dx,dy,Math.sign(dx),Math.sign(dy),Math.abs(1/dx),Math.abs(1/dy)]
});
// Grenzen wie beim Host direkt am geschnittenen Gitterfeld bestimmen.
// Die Auswahl sichtbarer Personen und Aktionen kommt allein vom Server.
export function sightLimit(g,p,r,[dx,dy,sx,sy,ax,ay]){
  let x=Math.floor(p[0]),y=Math.floor(p[1]);
  let tx=Math.abs(x+(sx>0?1:0)-p[0])*ax,ty=Math.abs(y+(sy>0?1:0)-p[1])*ay;
  while(tx<r||ty<r){
    const step=Math.min(tx,ty);
    if(Math.abs(tx-ty)<1e-9){
      if(!g.free(x+sx,y)||!g.free(x,y+sy))return step;
      x+=sx;y+=sy;tx+=ax;ty+=ay;
    }else if(tx<ty){x+=sx;tx+=ax}
    else{y+=sy;ty+=ay}
    if(!g.free(x,y))return step;
  }
  return r
}
function shadow(c,g,me,x,y,width,height){
  const p=me.pos,r=me.vision;
  c.save();
  c.beginPath();
  c.rect(x,y,width,height);
  rays.forEach((ray,i)=>{
    const len=sightLimit(g,p,r,ray);
    const a=p[0]+ray[0]*len,b=p[1]+ray[1]*len;
    if(!i)c.moveTo(a*UNIT,b*UNIT);else c.lineTo(a*UNIT,b*UNIT)
  });
  c.closePath();
  c.fillStyle='#100f2978';c.fill('evenodd');c.restore();
  const gradient=c.createRadialGradient(p[0]*UNIT,p[1]*UNIT,0,p[0]*UNIT,p[1]*UNIT,r*UNIT);
  gradient.addColorStop(0,'#a9efec06');gradient.addColorStop(.64,'#00000000');gradient.addColorStop(1,'#16152e25');
  rect(c,x,y,width,height,gradient)
}

// Standort zuerst gegen die Beschriftungen versetzen, dann über alle Figuren zeichnen.
function locator(c,x,y,color,w,h,avoid,mini){
  const ink='#11152d',mint='#85ffdc';
  if(!mini){
    const choices=[[0,-27],[0,27],[32,0],[-32,0],[25,-24],[-25,-24],[25,24],[-25,24]];
    const ranked=choices.map(([dx,dy],index)=>{
      const a=clamp(x+dx,18,w-18),b=clamp(y+dy,12,h-12);
      const near=avoid.reduce((n,[u,v,rx,ry])=>n+Number(Math.abs(u-a)<rx+18&&Math.abs(v-b)<ry+12),0);
      const cost=(Math.abs(x-a)<24&&Math.abs(y-b)<19?100:0)+near*10+index;
      return {a,b,cost}
    });
    const {a,b}=ranked.sort((p,q)=>p.cost-q.cost)[0];
    line(c,a,b,x,y,ink,5);line(c,a,b,x,y,mint,2.5);
    rect(c,a-15,b-9,30,18,mint,ink,7,2);
    type(c,'DU',a,b+.5,ink,11)
  }
  const r=mini?5.7:8.5;
  circle(c,x,y,r,ink,ink,3);
  circle(c,x,y,r-1.3,color,'#fff',mini?2:2.6);
}

export function blueprint(el,map,opts={}){
  if(!el||!map)return;
  const w=el.clientWidth||300,h=el.clientHeight||160;
  const d=Math.min(devicePixelRatio,2);
  el.width=Math.round(w*d);el.height=Math.round(h*d);
  let c=el.getContext('2d');c.scale(d,d);
  const g=opts.geom||geom(map);
  const s=Math.min((w-10)/g.w,(h-10)/g.h);
  const l=(w-g.w*s)*.5,top=(h-g.h*s)*.5;
  const proj=(x,y)=>[l+x*s,top+y*s];
  const primary=themes[map.theme][2];
  if(!opts.plain){
    for(let x=w/2%19;x<w;x+=19)line(c,x,0,x,h,'#b9e9ed09');
    for(let y=h/2%19;y<h;y+=19)line(c,0,y,w,y,'#b9e9ed09');
  }
  c.save();c.translate(l,top);c.scale(s,s);
  if(opts.layer){
    c.imageSmoothingQuality='high';
    c.drawImage(opts.layer,0,0,g.w,g.h)
  }else for(let pass=0;pass<2;pass++){
    for(const r of map.corridors){
      const [x,y,a,b]=r;
      rect(c,x,y,a,b,pass?'#8795b9':'#192342',pass?null:'#0b1026',.16,4.6/s)
    }
    for(const [,x,y,a,b,k] of map.rooms){
      rect(c,x,y,a,b,pass?routeColors(k,map.theme)[0]:'#192342',pass?null:'#070b20',.83,4.5/s);
      if(pass)rect(c,x+.38,y+.38,a-.76,b-.76,null,'#eeeef765',.47,1.8/s)
    }
  }
  if(!opts.mini&&!opts.layer)for(const [x,y,a,b] of map.props)rect(c,x,y,a,b,'#23254270');
  c.restore();
  let tasks=opts.tasks||[];
  if(opts.vents)markVents(c,map,proj,opts.mini);
  const labels=[],avoid=[];
  const self=opts.people?.find(p=>p.active);
  const own=self?proj(...self.pos):null;
  if(opts.found){
    const room=map.rooms.find(r=>r[0]===opts.found);
    if(room){
      const [,x,y,a,b]=room,[u,v]=proj(x,y);
      rect(c,u,v,a*s,b*s,'#ffb75222','#241432',Math.min(10,s),5);
      rect(c,u,v,a*s,b*s,null,'#ffd558',Math.min(10,s),2.6)
    }
  }
  for(const [key,pos] of Object.entries(map.pads)){
    const [x,y]=proj(...pos),active=tasks.includes(key),fault=key===opts.alarm;
    if(fault||active){
      const col=fault?'#ff786c':'#ffb459';
      if(opts.focus===key)circle(c,x,y,10,null,col,1.5);
      rect(c,x-4,y-4,8,8,col,'#22150b',1.5);
      if(!opts.mini && opts.numbers)labels.push([x,y,fault?'!':1+tasks.indexOf(key),fault])
    }else if(!opts.mini){
      circle(c,x,y,Math.max(1,s*.34),primary+'9e')
    }
  }
  if(!opts.mini&&(s>=3.4||own||opts.numbers)){
    const badges=opts.vents?Object.values(map.vents||{}).map(v=>proj(...v.pos)):[];
    const slots=badges.concat(labels.map(([x,y])=>[x,y]),opts.numbers?[proj(...map.spawn)]:[]);
    if(own)slots.push(own);
    for(const [x,y] of slots)avoid.push([x,y,9,9]);
    for(const [name,x,y,a,b] of map.rooms){
      const [cx,topLabel]=proj(x+a*.5,y+(opts.numbers?(s>5?1.5:1.05):b*.5));
      const fs=clamp(s*1.46,9,17);
      c.save();c.font=`900 ${fs}px Nunito,sans-serif`;
      const ww=Math.min(c.measureText(name).width+8,Math.max(45,a*s+3),w-4);
      const X=clamp(cx,ww/2+1,w-ww/2-1);
      const candidates=[topLabel,y*s+top+fs*.22,y*s+top+b*s-fs*.9,y*s+top+b*s*.5,y*s+top-fs*.4,y*s+top+b*s+fs*.45];
      const Y=opts.vents||own?(candidates
          .find(py=>py>=fs*.72&&py<=h-fs*.72&&avoid.every(([px,cy,rx,ry])=>Math.abs(px-X)>ww*.5+rx+2||Math.abs(cy-py)>fs*.71+ry+1))??topLabel):topLabel;
      rect(c,X-ww/2,Y-fs*.71,ww,fs*1.42,'#12142de0',null,4);
      avoid.push([X,Y,ww/2,fs*.71]);
      c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';
      c.fillText(name,X,Y,ww-6);c.restore()
    }
  }
  if(opts.numbers){
    const [x,y]=proj(...map.spawn);
    circle(c,x,y,8.5,'#eed9ff','#221637',2);
    circle(c,x,y,3,'#7143a9','#221637',1.4);
    if(opts.path){
      const [px,py]=proj(...opts.path);
      circle(c,px,py,11.5,null,'#f6fbff',2.2);
      line(c,px-3,py,px+3,py,'#fff',2.2);line(c,px,py-3,px,py+3,'#fff',2.2)
    }
  }
  for(const [x,y,n,fault] of labels)if(fault||n>0){
    const r=s<5?7:9;
    circle(c,x,y,r,fault?'#ff6657':'#ffcf50','#21190e',1.8);type(c,String(n),x,y,'#132029',r+3.5)
  }
  for(const p of opts.people||[]){
    if(p.active)continue;
    const [x,y]=proj(...p.pos);
    circle(c,x,y,4,p.color,'#051114',1.4);
    avoid.push([x,y,5,5])
  }
  if(own)locator(c,...own,self.color,w,h,avoid,opts.mini);
  return (x,y)=>[(x-l)/s,(y-top)/s]
}

export class World{
  constructor(el,map){
    this.canvas=el;
    this.ctx=el.getContext('2d',{alpha:false});
    this.map=map;
    this.g=geom(map);
    const density=Math.min(innerWidth/21.4,innerHeight/15.65)*Math.min(devicePixelRatio,1.65);
    this.layer=paintDeck(map,this.g,clamp(Math.ceil(density/UNIT*2)/2,1,2));
    this.tundra=map.theme==='frost'?snowLayer(this.ctx):null;
    this.camera=null;
    this.focus=null;
    this.people=new Map();
    this.zoom=1;
    this.offset=0;
    this.aim=null;
    this.rain=[];
    let r=rng(87109);
    for(let i=0;i<155;i++)this.rain.push([r(),r(),.6+r()*1.1]);
  }
  dispose(){if(this.layer){this.layer.width=1;this.layer.height=1}this.layer=null}
  panels(ms,w,h){
    const el=this.canvas;
    if(el.id!=='world'||!el.parentElement)return [];
    if(this.obstacles&&ms<this.nextMeasure&&this.lastW===w&&this.lastH===h)return this.obstacles;
    this.lastW=w;this.lastH=h;this.nextMeasure=ms+135;
    const outer=el.getBoundingClientRect();
    const slots=el.parentElement.querySelectorAll('.hudLeft,.mini,.hudProgress,.hudLocation,.fieldClock,.hudTop .tools,.cmd,.shortcuts,#notice span,#fieldAlarm button');
    this.obstacles=[];
    for(const slot of slots){
      const r=slot.getBoundingClientRect();
      if(!r.width||!r.height||getComputedStyle(slot).visibility==='hidden')continue;
      this.obstacles.push([r.left-outer.left+r.width/2,r.top-outer.top+r.height/2,r.width+6,r.height+6])
    }
    return this.obstacles
  }
  at(x,y){
    const box=this.canvas.getBoundingClientRect();
    return [this.camera[0]+(x-box.left-box.width/2)/this.scale,this.camera[1]+(y-box.top-box.height/2)/this.scale]
  }
  update(state,stamp=performance.now()){
    this.state=state;
    let now=new Map();
    for(const p of state.people){
      const before=this.people.get(p.id);
      const moving=before && dist(before.target,p.pos)>.018;
      const pos=before&&dist(before.pos,p.pos)<2.8?before.pos:p.pos;
      now.set(p.id,{...p,pos,target:p.pos,from:pos,last:stamp,dir:moving&&Math.abs(p.pos[0]-before.target[0])>.015?p.pos[0]-before.target[0]:(before?.dir||1),
                    moving,phase:before?.phase||0});
    }
    this.people=now
  }
  draw(ms,overview=false){
    if(!this.state||!this.layer)return;
    const c=this.ctx,el=this.canvas,st=this.state,me=st.me;
    const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(1.65,devicePixelRatio||1);
    if(w<2||h<2)return;
    if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)}
    c.setTransform(dpr,0,0,dpr,0,0);
    const t=ms/1000;
    const dt=clamp(t-(this.last||t),0,.1);this.last=t;
    for(const p of this.people.values()){
      const u=clamp((ms-p.last)/104,0,1);
      p.pos=p.target.map((x,i)=>p.from[i]+(x-p.from[i])*u);
      if(p.hatch&&el.id==='world'){
        p.baseSlide??=p.hatch.progress;
        p.hatch={...p.hatch,progress:clamp(p.baseSlide+Math.min(110,Math.max(0,ms-p.last))/650,0,1)}
      }
      if(p.moving)p.phase+=dt*12;
    }
    const focus=this.people.get(this.focus||me.id);
    const follow=focus?.pos||me.pos;
    const center=overview?[this.g.w/2,this.g.h/2]:follow;
    if(!this.camera||dist(this.camera,center)>5||overview)this.camera=[...center];
    else this.camera=this.camera.map((x,i)=>x+(center[i]-x)*(1-Math.exp(-21*dt)));
    const s=this.scale=overview?Math.min(w/this.g.w,h/this.g.h):clamp(Math.min(h/15.65,w/21.4),30,88)*this.zoom;
    const [cx,cy]=this.camera;
    const space=themes[this.map.theme][4];
    if(this.tundra){
      c.save();c.translate(w*.5-cx*s,h*.5-cy*s);c.scale(s/UNIT,s/UNIT);
      rect(c,UNIT*(cx-w/2/s)-1,UNIT*(cy-h/2/s)-1,UNIT*w/s+2,UNIT*h/s+2,this.tundra);c.restore()
    }else rect(c,0,0,w,h,space);
    for(const [x,y,r] of this.rain){
      let a=(x*w-cx*r*1.6+w)%w,b=(y*h-cy*r*1.3+h)%h;
      if(this.tundra){
        a=(a+t*14*r)%w;b=(b+t*28*r)%h;
        line(c,a,b,a-1.3*r,b-2*r,'#e7ffffcf',r*1.5)
      }else if(r>1.65){
        const k=4+1.8*Math.sin(x*20+t*1.8);
        poly(c,[[a-k,b],[a-1,b-1],[a,b-1.35*k],[a+1,b-1],[a+k,b],[a+1,b+1],[a,b+1.35*k],[a-1,b+1]],'#d2e4ff')
      }else circle(c,a,b,r*.78,r>1.15?'#dedff4cc':'#8eaff4aa');
    }
    c.save();c.translate(w*.5-cx*s,h*.5-cy*s);c.scale(s/UNIT,s/UNIT);
    c.drawImage(this.layer,0,0,this.g.w*UNIT,this.g.h*UNIT);
    const X=UNIT*(cx-w/2/s),Y=UNIT*(cy-h/2/s),W=UNIT*w/s,H=UNIT*h/s;
    if(!overview)machineryLights(c,this.map,ms,X,Y,W,H);
    drawVents(c,this.map,this.people,me,t,[X,Y,W,H]);
    const hot=st.alarm?.key;
    for(const [id,[x,y]] of Object.entries(this.map.pads)){
      const active=me.tasks.includes(id),alarm=id===hot;
      point(c,x*UNIT,y*UNIT,id,t,active||alarm,alarm,Math.hypot(follow[0]-x,follow[1]-y)<1.25)
    }
    point(c,this.map.spawn[0]*UNIT,this.map.spawn[1]*UNIT,'hub',t,!me.callIn&&me.calls&&!hot);
    if(!overview&&me.vision)shadow(c,this.g,{...me,pos:follow},X,Y,W,H);
    if(me.path&&!overview){
      const [x,y]=me.path;
      circle(c,x*UNIT,y*UNIT,12+Math.cos(t*4)*3,'#f7c17412','#f7c174af',1.2);
      circle(c,x*UNIT,y*UNIT,2.6,'#ffaf53')
    }
    for(const body of st.bodies){
      const [x,y]=body.pos.map(v=>v*UNIT);
      const row=st.roster.find(q=>q.id===body.id);
      c.save();c.translate(x,y);c.rotate(-1.05);c.scale(.43,.43);c.translate(-50,-73);
      botCanvas(c,row?.color||'#ff7253',row?.trim||0,0,0,'off');c.restore();
      circle(c,x,y-31,10,'#ff5344',edge,2.2);type(c,'!',x,y-30,'#fff',17,'center','Lilita')
    }
    const ordered=[...this.people.values()].sort((a,b)=>a.pos[1]-b.pos[1]);
    // Bei überlappenden Positionen bleibt die eigene Figur am tatsächlichen Standort sichtbar.
    const own=ordered.findIndex(p=>p.id===me.id);
    if(own>=0&&!overview)ordered.push(...ordered.splice(own,1));
    for(const p of ordered){
      const row=st.roster.find(q=>q.id===p.id);
      if(row&&Math.abs(p.pos[0]-cx)<w/2/s+2&&Math.abs(p.pos[1]-cy)<h/2/s+2)automaton(c,p,row,me,t,overview)
    }
    c.restore();
    const reserved=tagNames(c,ordered,st,me,cx,cy,s,w,h,overview,overview?[]:this.panels(ms,w,h));
    if(!overview&&this.aim){
      const pointAt=this.map.pads[this.aim]||this.map.spawn;
      const px=(pointAt[0]-cx)*s,py=(pointAt[1]-cy)*s;
      if(Math.hypot(px,py)>s*3){
        const angle=Math.atan2(py,px);
        const dx=Math.cos(angle),dy=Math.sin(angle);
        const limit=Math.min((w/2-26)/Math.abs(dx),(h/2-26)/Math.abs(dy),Math.hypot(px,py)-s);
        const goal=Math.min(w*.27,h*.28,s*4.9,limit);
        let R=goal;
        for(let i=0;i<22;i++){
          const r=goal+(i%2?-1:1)*Math.ceil(i/2)*12;
          if(r<s*1.52||r>limit)continue;
          if(reserved.every(([x,y,a,b])=>Math.abs(w/2+dx*r-x)>a/2+18||Math.abs(h/2+dy*r-y)>b/2+18)){R=r;break}
        }
        c.save();c.translate(w*.5+dx*R,h*.5+dy*R);
        c.rotate(angle);
        poly(c,[[17,0],[-12,-12],[-5,0],[-12,12]],hot===this.aim?'#ff665e':'#ffe74c','#181527',3);
        c.restore()
      }
    }
  }
}

function moduleIcon(c,key,tint,t){
  c.save();c.translate(0,-11);
  if(key==='power')poly(c,[[1,-8],[-7,1],[-1,1],[-4,8],[7,-2],[2,-2],[5,-8]],'#ffdc61');
  if(key==='sample'){
    poly(c,[[-3,-7],[3,-7],[3,-2],[8,6],[-8,6],[-3,-2]],tint);
    line(c,-4,-7,4,-7,tint,2);line(c,-2,1,2,1,'#213252',2)
  }
  if(key==='cooling'){
    for(let j=0;j<3;j++){c.rotate(TAU/6);line(c,0,-7,0,7,tint,2);circle(c,0,6,1.65,tint);circle(c,0,-6,1.65,tint)}
  }
  if(key==='cargo'){
    rect(c,-8,-6,16,12,tint,null,1);
    line(c,-1,-6,-1,-1,'#233556',2.4);line(c,2,3,5,3,'#233556',1.6)
  }
  if(key==='sensor'){
    circle(c,0,0,7,null,tint,1.5);circle(c,-3,-2,1.6,tint);
    line(c,0,0,Math.cos(t*2.5)*6,Math.sin(t*2.5)*6,tint,1.8)
  }
  if(key==='diag'){
    const wave=[[-11,1],[-6,1],[-3,-7],[0,6],[4,-2],[7,1],[11,1]];
    for(let i=1;i<wave.length;i++)line(c,...wave[i-1],...wave[i],tint,2)
  }
  if(key==='data'){
    for(let i=0;i<2;i++){
      line(c,-9,-3,6,-3,tint,2.6);poly(c,[[5,-7],[11,-3],[5,1]],tint);c.rotate(Math.PI)
    }
  }
  c.restore()
}
