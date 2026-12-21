/* Fest gezeichnete Räume, nur einmal in ein Offscreen-Bild gerendert.
   40 Pixel pro begehbarer Zelle. Wände liegen an den Servergrenzen. */
export const U=40,TAU=Math.PI*2,edge='#181a2d';
export function rect(c,x,y,w,h,fill,stroke=null,r=0,width=1){
  c.beginPath();if(r)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
}
export function poly(c,arr,fill,stroke=null,width=1){
  c.beginPath();arr.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
}
export function line(c,x,y,a,b,col,w=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.lineWidth=w;c.strokeStyle=col;c.stroke()
}
export function circle(c,x,y,r,col,stroke=null,w=1){
  c.beginPath();c.arc(x,y,r,0,TAU);
  if(col){c.fillStyle=col;c.fill()}
  if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
}
export function type(c,s,x,y,color,size=14,align='center',face='Nunito'){
  c.font=`900 ${size}px ${face}, Arial, sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
}
function round(c,x,y,sx,sy,col,outline=null,w=1){
  c.beginPath();c.ellipse(x,y,sx,sy,0,0,TAU);c.fillStyle=col;c.fill();
  if(outline){c.lineWidth=w;c.strokeStyle=outline;c.stroke()}
}
const roomStyles={
  nav:['#7a98b6','#809ebb','#3c5f86','#cdf1ff'],
  reactor:['#b98370','#c08c77','#844e4c','#ffd85e'],
  security:['#7795a2','#89a9ae','#426682','#c7d9e8'],
  hub:['#b5bed0','#c2ccdc','#6576a2','#e8edf5'],
  archive:['#9790b5','#a49abe','#59567a','#ddd3fa'],
  bio:['#87b7ad','#95c7b3','#3f827b','#d7faf5'],
  lab:['#bac1cf','#cbcfd5','#6386a0','#c3ebf6'],
  cargo:['#b18363','#bd926b','#775547','#ffe1a1'],
  mechanic:['#a58a77','#b19881','#74584e','#ffc761'],
  coolant:['#79a8c9','#8bb4d2','#436985','#c3ecff']
};
const fleets={
  orbit:['#73849f','#9cacc0','#516485','#bfd7ec','#697fbd'],
  freight:['#7d787a','#a9a0a1','#605965','#ffcf6a','#b75044'],
  frost:['#738cad','#92afc2','#4f7194','#fffafa','#398eae']
};
export function routeColors(k,m){
  if(k==='hub'&&m==='freight')return ['#c98c71','#d29779','#94504e','#fadeab'];
  if(k==='hub'&&m==='frost')return ['#aad2df','#bfdfe2','#618dae','#e6ffff'];
  if(k==='gang'){
    const f=fleets[m];return [f[0],f[1],f[2],f[3]]
  }
  return roomStyles[k]||roomStyles.nav
}
function grate(c,x,y,w=32,h=25,tint='#616a82'){
  rect(c,x,y,w,h,tint,edge,4,2.2);
  for(let i=y+4;i<y+h-4;i+=5)line(c,x+5,i,x+w-5,i,'#262a46',2.9);
  line(c,x+4,y+h-3,x+w-4,y+h-3,'#adbed6',1.6)
}
function rivet(c,x,y){circle(c,x,y,2.25,'#44465b');circle(c,x,y-.9,.98,'#ced7e5')}
function hazard(c,x,y,w,h=12){
  c.save();c.translate(x,y);rect(c,0,0,w,h,'#57484d');
  c.clip();for(let j=-12;j<w;j+=18)poly(c,[[j,0],[j+9,0],[j+2,h],[j-7,h]],'#ecc566');c.restore()
}
function sign(c,x,y,w,text){
  rect(c,x-w/2,y-13,w,28,'#263550',edge,6,3);
  rect(c,x-w/2+4,y-10,w-8,3,'#445777');
  type(c,text,x,y+2,'#fff5dd',17,'center','Lilita')
}
function floor(c,map,g,r){
  const m=map.theme,fleet=fleets[m];
  for(const k of g.cells){
    const i=k%128,j=Math.floor(k/128),x=i*U,y=j*U,kind=g.zones.get(k),[base,alt,tone,highlight]=routeColors(kind,m);
    const hall=kind==='gang';
    const alternate=kind==='hub'||kind==='archive'||kind==='nav'||kind==='bio';
    rect(c,x,y,U+.3,U+.3,alternate&&(i+j)%2?alt:base);
    if(hall){
      rect(c,x+1,y+1,38,38,i%3===0?'#08092306':'#e6e9fb11','#20263741',3,1.3);
      if((i+j)%8===0)grate(c,x+6,y+10,28,18,tone);
      for(const [d,a,b] of [[-128,0,-1],[128,0,1],[-1,-1,0],[1,1,0]]){
        if(!g.cells.has(k+d)){
          c.save();c.translate(x+20,y+20);c.rotate(Math.atan2(a,-b));rect(c,-20,-18,40,9,tone);rect(c,-20,-12,40,3,highlight);c.restore()
        }else if(g.zones.get(k+d)!=='gang'){
          c.save();c.translate(x+20,y+20);c.rotate(Math.atan2(a,-b));rect(c,-20,-24,40,11,tone,edge,1,1.7);
          rect(c,-18,-22,36,3,'#b4cbdf');rect(c,-7,-18,14,3,highlight);c.restore()
        }
      }
    }else{
      rect(c,x,y,40,40,null,'#28253c25',0,1.45);
      if((i+j)%3===1)for(const off of [4,36])circle(c,x+off,y+4,1,'#30364943');
      if(kind==='cargo'||kind==='mechanic'||kind==='reactor'){
        line(c,x+1,y+10,x+39,y+10,tone+'4a',1.5);
        line(c,x+1,y+13,x+39,y+13,alt+'7f',1);
        if((i*5+j)%29===0)grate(c,x+6,y+17,28,19,tone)
      }else if(kind==='bio'){
        line(c,x+8,y+7,x+32,y+7,highlight+'6e',1.8)
      }else if(kind==='archive'){
        rect(c,x+8,y+8,24,24,null,tone+'24',6,2)
      }else if(kind==='nav'||kind==='security'){
        if((i+j)%2===1)line(c,x+5,y+3,x+3,y+5,highlight+'40',3)
      }else if(kind==='coolant'){
        line(c,x+3,y+6,x+37,y+6,highlight+'4b',1.7);line(c,x+5,y+34,x+32,y+34,tone+'29',1.2)
      }
    }
    if(r()>.8)line(c,x+8,y+21,x+13+r()*12,y+19-r()*4,'#37364519',1.3)
  }
  for(const [ii,[name,x,y,a,b,k]] of map.rooms.entries()){
    const [base,alt,tone,high]=routeColors(k,m),W=a*U,H=b*U;
    c.save();c.translate(x*U,y*U);
    rect(c,11,11,W-22,H-22,null,tone+'bb',12,4);
    rect(c,17,17,W-34,H-34,null,high+'a6',9,2);
    const cx=(map.spawn[0]-x)*U,cy=(map.spawn[1]-y)*U;
    if(k==='hub'){
      const R=Math.min(W,H)*.295;
      circle(c,cx,cy,R,tone+'55',tone,4);circle(c,cx,cy,R-13,base,high,4);
      circle(c,cx,cy,R-34,alt+'90',tone+'68',2);
      for(let j=0;j<36;j++){
        c.save();c.translate(cx,cy);c.rotate(j*TAU/36);
        rect(c,-(j%3===0?5:2),R-11,j%3===0?10:4,8,high,null,1);c.restore()
      }
      for(const [vx,vy] of [[-1,0],[1,0],[0,-1],[0,1]]){
        c.save();c.translate(cx,cy);c.rotate(Math.atan2(vx,-vy));
        for(let n=R+15;n<Math.min((vx<0?cx:W-cx)*(vx?1:5),(vy<0?cy:H-cy)*(vy?1:5))-22;n+=25){
          if(!vx||Math.abs(n-232)>22)poly(c,[[-11,-n],[-11,-n-5],[0,-n-12],[11,-n-5],[11,-n],[0,-n-7]],tone+'80')
        }
        c.restore()
      }
      for(const d of [-1,1]){
        c.save();c.translate(cx+232*d,cy+2);c.rotate(Math.PI*.5*d);
        type(c,(m==='orbit'?'KEPLER  01':m==='frost'?'KALTGRAT  03':'ASTER  02'),0,0,tone+'91',27,'center','Lilita');c.restore()
      }
    }else{
      for(const offset of [26,H-31])if(['reactor','mechanic','cargo'].includes(k))hazard(c,W*.29,offset-5,W*.42);
      if(['coolant','security','bio','lab'].includes(k)){
        for(const i of [0,1]){
          const y=i?H-31:26;
          rect(c,44,y,W*.27,5,high+'aa',null,2);
          for(let a=0;a<4;a++)rect(c,51+W*.27+a*10,y,5,5,tone+'aa',null,2)
        }
      }
      type(c,String(ii+1).padStart(2,'0'),47,H-52,tone+'97',44,'center','Lilita');
      if(k==='cargo'||k==='mechanic')for(let xx=72;xx<W-60;xx+=107){
        for(let yy=69;yy<H-24;yy+=97)rect(c,xx-32,yy-16,86,63,null,high+'69',4,3)
      }
    }
    c.restore()
  }
}
function walls(c,map,g,r){
  const [,face,tone,lamp,ribbon]=fleets[map.theme];
  const dirs=[[0,-1],[-1,0],[1,0],[0,1]];
  for(const [x,y,i] of g.walls){
    const [a,b]=dirs[i];
    c.save();c.translate((x+.5+.5*a)*U,(y+.5+.5*b)*U);
    c.rotate(Math.atan2(a,-b));
    if(i===0){
      rect(c,-20,-39,40,40,face,edge,0,2);
      rect(c,-20,-29,40,9,ribbon);rect(c,-20,-21,40,2,'#d4edf4');
      rect(c,-20,-10,40,12,tone,edge,0,1);
      rect(c,-20,2,40,9,'#21224447');
      if(x%4===0){
        rect(c,-16,-34,32,10,'#343950',edge,3,1.5);rect(c,-13,-32,26,5,lamp,null,1)
      }else if(x%7===0){
        grate(c,-14,-29,28,17,tone)
      }else for(const d of [-16,16])rivet(c,d,-15);
      if((x%3===1)&&map.theme==='frost')rect(c,-20,-39,40,9,'#eafcff',null,3)
    }else{
      rect(c,-20,-9,40,15,tone);rect(c,-20,2,40,i===3?5:8,'#262c4395');
    }
    c.restore()
  }
  for(const [x,y,i] of g.walls){
    const [a,b]=dirs[i];
    c.save();c.translate((x+.5+.5*a)*U,(y+.5+.5*b)*U);
    c.rotate(Math.atan2(a,-b));
    const h=i===0?-40:-4;
    rect(c,-22,h-4,44,9,edge);
    rect(c,-19,h-3,38,4,i===0?'#626b88':'#404459');
    if((x+y)%6===0&&i!==0)rect(c,-10,h-2,20,3,lamp,null,1);
    c.restore()
  }
  for(const [name,x,y,a,b,k] of map.rooms){
    const label=name.toLocaleUpperCase('de-CH');
    c.font='900 17px Lilita, Arial, sans-serif';
    const width=Math.max(86,Math.ceil(c.measureText(label).width)+22);
    const choices=Array.from({length:a},(_,i)=>x+i).sort((u,v)=>Math.abs(u-x-(a-1)/2)-Math.abs(v-x-(a-1)/2));
    const mid=choices.find(i=>{
      const span=Math.floor(width/(2*U)+.5);
      return i>=x+span&&i<x+a-span&&Array.from({length:2*span+1},(_,n)=>i-span+n).every(t=>!g.cells.has(t+(y-1)*128))
    });
    if(mid!==undefined)sign(c,(mid+.5)*U,y*U-20,width,label);
    if(k==='hub'||k==='nav'||k==='bio'){
      for(const dx of [1,a-2]){
        const t=x+dx;
        if((mid!==undefined&&Math.abs(mid-t)*U<width/2+52)||[-1,0,1].some(i=>g.cells.has(t+i+(y-1)*128)))continue;
        c.save();c.translate((t+.5)*U,y*U-18);
        rect(c,-47,-16,94,31,'#171938',edge,8,4);
        rect(c,-43,-13,86,25,'#283267','#687698',6,2);
        for(let i=0;i<9;i++)circle(c,-38+r()*75,-9+r()*18,.9,'#fafdff');
        if(map.theme==='frost'){
          poly(c,[[-41,9],[-25,-1],[-17,5],[7,-7],[28,4],[39,10]],'#94badd')
        }else round(c,14,5,8,7,map.theme==='orbit'?'#cc94ae':'#a695ed');
        for(let i of [-21,21])rect(c,i-1,-12,3,25,edge);
        line(c,-37,-9,-11,-9,'#6c85b0',2);
        c.restore()
      }
    }
  }
}

// Die Raumfunktion bestimmt den Einbau. Nur die ursprünglichen blockierten Zellen belegen.
function roomAt(map,x,y){
  return map.rooms.find(([,l,t,w,h])=>x>=l&&x<l+w&&y>=t&&y<t+h)?.[0]
}
function worktop(c,w,h,r){
  cabinet(c,0,0,w,h,'#ad7753','#68526a',edge,11);
  rect(c,5,-6,w-10,h-11,'#875a43','#643d2d',5,2);
  for(let y=5;y<h-22;y+=15)line(c,9,y,w-9,y,'#6e4c39',1.8);
  for(let i=0;i<5;i++)rect(c,8+i*11,h-8,7,4,i%2?'#8b9caa':'#efb75d',edge,2,1.6);
  rect(c,w-37,h-10,26,9,'#344355',edge,3,2);
  line(c,w-31,h-6,w-17,h-6,'#ffe4a3',2);
  c.save();c.translate(w*.25,h*.47-11);c.rotate(-.23);
  rect(c,-22,-11,44,23,'#2a8069',edge,3,2.7);
  for(let j=0;j<3;j++){
    run(c,[[-19,7-j*6],[-13,7-j*6],[-9,3-j*4],[12,3-j*4]],'#a4e897',1.6);
    circle(c,-19,7-j*6,1.5,'#ffe389')
  }
  rect(c,-5,-6,14,13,'#38435f',edge,1.8,2);
  rect(c,-2,-4,6,5,'#6879a7');
  for(let i=0;i<4;i++)circle(c,15,-7+4.6*i,1.25,'#f0da65');c.restore();
  c.save();c.translate(w*.66,h*.44-12);c.rotate(h>60?-.77:-.1);
  line(c,-16,1,14,1,edge,10);line(c,-16,1,14,1,'#afc9d7',5.5);
  circle(c,-17,1,7,'#b9d3df',edge,2.4);circle(c,-17,1,2.7,'#554d5a',edge,1.5);
  poly(c,[[9,-2],[14,-8],[21,-8],[16,-2],[18,3],[24,3],[28,-3],[29,4],[22,10],[14,8],[9,4]],'#cde2ea',edge,2.4);
  c.restore();
  if(h>55){
    c.save();c.translate(w*.3,h*.67);c.rotate(.17);
    rect(c,-25,-10,50,18,'#b2393e',edge,4,2.8);
    rect(c,-25,-15,50,15,'#ff724d',edge,4,2.6);
    rect(c,-8,-18,16,5,'#353650',edge,2,2);
    for(const x of [-16,12])rect(c,x,-3,6,7,'#f2e6bf',edge,2,2);
    c.restore();
    for(let j=0;j<3;j++)circle(c,w*.6+j*9,h*.66+r()*7,3.8,'#a2adbe',edge,1.9)
  }
}
function signalDesk(c,w,h){
  cabinet(c,0,0,w,h,'#435172','#2b3255',edge,9);
  const screen=Math.min(41,h*.64);
  rect(c,2,-14,w-4,screen,'#9198af',edge,4,2.8);
  rect(c,6,-10,w-12,screen-8,'#1d3850',edge,3,2);
  const a=screen/2-14;
  for(let i=0;i<3;i++)line(c,8,-9+(screen-10)*i/2,w-8,-9+(screen-10)*i/2,'#306877',1);
  const trace=[[8,a]];
  for(let j=0;j<7;j++)trace.push([8+(w-16)*(j+1)/8,a+Math.sin(j*1.9)*screen*.23]);
  trace.push([w-8,a]);run(c,trace,'#7cfae5',2.2);
  for(let j=0;j<Math.floor(w/18);j++){
    const x=10+j*16;
    circle(c,x,screen-7,4.5,j?'#71d7ce':'#f5994a',edge,1.9)
  }
  if(h>55){
    rect(c,5,h-35,w-10,20,'#323a58',edge,3,2);
    for(let i=0;i<Math.floor((w-10)/11);i++){
      const x=11+i*11;
      line(c,x,h-31,x,h-18,edge,3);
      rect(c,x-3.8,h-30+(i%3)*4,7.6,5,'#bad2db',edge,1,1.5)
    }
  }
}
function navigation(c,w,h,theme){
  cabinet(c,0,0,w,h,'#859bb4','#465875',edge,11);
  const d=Math.min(22,h*.34),y=-h*.05-12+d;
  rect(c,2,y-d-6,w-4,2*d+12,'#687991',edge,8,3.4);
  rect(c,6,y-d-2,w-12,2*d+4,'#102b49',edge,5,2.4);
  const x=w*.5;
  for(let i=1;i<4;i++){
    const rx=d*i/3;
    circle(c,x,y,rx,null,'#318086',1.35)
  }
  line(c,10,y,w-10,y,'#4aaca8',1.3);line(c,x,y-d,x,y+d,'#4aaca8',1);
  for(const [a,b] of [[-.3,.4],[.57,-.35],[-.67,-.23]])circle(c,x+a*d,y+b*d,1.9,'#ffe683');
  if(w>95){
    rect(c,10,y-7,19,13,'#1c465e','#4aa3a9',2,1.2);
    run(c,[[13,y+2],[18,y],[22,y+3],[26,y-3]],'#7af8dc',1.6);
    for(let i=0;i<4;i++)rect(c,w-28+5*i,y+4-i*3,3,4+i*3,'#6fe4e0')
  }
  if(h>63){
    rect(c,8,y+d+10,w-16,h-22-y-d,'#4c6081',edge,4,2.3);
    if(h>90){
      const j=h-50;
      rect(c,12,j-19,w-24,31,theme==='frost'?'#8edbe1':'#1b2e55',edge,3,2);
      run(c,[[17,j+6],[w*.44,j-11],[w*.68,j-3],[w-17,j-6]],'#789cd7',2);
      circle(c,w*.44,j-11,4,'#ffc86e',edge,1.4);
      circle(c,w*.68,j-3,3,'#f7e9ff',edge,1.4)
    }
    for(let i=0;i<Math.floor((w-24)/9);i++)rect(c,13+i*9,h-32,7,7,i%3===1?'#ffb955':'#bfdbdf',edge,1.5,1.6)
  }else for(let i=0;i<5;i++)rect(c,12+i*12,h-12,8,5,i===4?'#ffa455':'#d0e4e9',edge,1,1.5)
}
function sweep(c,x,y,w,h,t){
  c.save();c.translate(x,y);
  const d=Math.min(22,h*.34);
  c.rotate(t*1.63+x*.002);
  for(let j=0;j<4;j++){
    c.beginPath();c.moveTo(0,0);c.arc(0,0,d,-(j+1)*.23,-j*.23);c.closePath();
    c.fillStyle=['#69ffc980','#69ffc94f','#69ffc92a','#69ffc912'][j];c.fill()
  }
  line(c,0,0,d,0,'#92ffdc',1.8);circle(c,0,0,1.95,'#defee5');c.restore()
}
function galley(c,w,h){
  cabinet(c,0,0,w,h,'#d4aa75','#985a54',edge,10);
  rect(c,5,-4,w-10,h-13,'#ffe7bd','#774247',5,2);
  for(const [a,b] of [[.35,.18],[.65,.62]]){
    const x=a*w,y=b*h;
    round(c,x,y+4,20,16,'#96544256');round(c,x,y,19,16,'#b9d8d6',edge,2.3);
    round(c,x,y-2,15,12,'#f9fcfa','#779baa',1.4);
    for(let i=0;i<2;i++)poly(c,[[x-11,y+5-i*5],[x,y-7-i*5],[x+12,y+4-i*5]],i?'#ffbd4b':'#7bc55b','#5e3530',2);
    circle(c,x+2,y-6,2.4,'#da6155')
  }
  rect(c,w*.67,2,12,20,'#b9d3f4',edge,4,2.4);
  rect(c,w*.67+3,-1,6,5,'#f9573c',edge,1,1.7);
  line(c,11,h-33,20,h-45,'#c7a17e',4);
  circle(c,17,h-29,8,'#ea5752',edge,2.1);circle(c,14,h-32,2,'#ffd7a4')
}
function borer(c,w,h){
  cabinet(c,0,0,w,h,'#546982','#324761',edge,12);
  for(const x of [6,w-25]){
    rect(c,x,-6,19,h-12,'#879db0',edge,4,3);
    for(let j=0;j<5;j++)rect(c,x+3,2+j*18,13,10,'#48596b',edge,2,1.8);
    for(const y of [1,h-25])circle(c,x+9,y,5,'#ffc658',edge,2)
  }
  c.save();c.translate(w*.5,h*.5-9);
  for(const [r,k] of [[49,'#ffab37'],[42,'#a86045'],[37,'#25273b'],[31,'#12142b']])circle(c,0,0,r,k,edge,3);
  for(let j=0;j<12;j++){
    c.rotate(TAU/12);rect(c,-3,-48,6,9,'#544051',edge,1,1)
  }
  c.restore()
}
function drillHead(c,x,y,t){
  c.save();c.translate(x,y);c.rotate(.54*t);c.lineJoin='round';
  for(let i=0;i<3;i++){
    c.rotate(TAU/3);
    poly(c,[[0,0],[0,-29],[11,-25],[24,-13],[16,-8],[9,-11],[13,5]],'#91bac9',edge,2.3);
    line(c,4,-25,11,-21,'#d5eeed',2.6)
  }
  circle(c,0,0,11,'#4685a1',edge,2.5);circle(c,0,0,5,'#b5e3e5',edge,2);
  c.restore()
}

function cabinet(c,x,y,w,h,top,front,stroke=edge,lift=12){
  rect(c,x,y-lift,w,h+lift,front,stroke,7,3.6);
  rect(c,x,y-lift,w,h,top,stroke,7,3.2);
  line(c,x+6,y+4-lift,x+w-6,y+4-lift,'#ffffff59',3.5);
  for(const a of [6,w-6])rivet(c,x+a,y+h-lift*.5)
}
function greens(c,w,h,r){
  cabinet(c,0,0,w,h,'#dfc8ab','#927d79');
  rect(c,5,-7,w-10,h-11,'#60403b',edge,6,2);
  c.save();c.translate(w/2,h/2-14);
  const cols=Math.ceil(w/40),rows=Math.ceil(h/35);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    c.save();c.translate((x-(cols-1)*.5)*w/cols,(y-(rows-1)*.5)*h/rows);
    c.rotate(r()*1.1);
    for(let i=0;i<5;i++){
      c.rotate(TAU/5);
      const H=18+r()*10;
      c.beginPath();c.moveTo(0,1);c.bezierCurveTo(-10,-8,-10,-15,0,-H);c.bezierCurveTo(11,-12,8,-5,0,1);
      c.fillStyle=['#5cab56','#9acf4e','#2f9a6c','#58bd75'][Math.floor(r()*4)];c.fill();
      c.strokeStyle='#153832';c.lineWidth=2.3;c.stroke();
      line(c,0,-2,0,-H+7,'#256848',1.4)
    }
    if(r()>.4){circle(c,0,-3,5,'#ff9056','#4c2632',1.8);circle(c,1,-5,1.2,'#ffe368')}
    c.restore()
  }c.restore()
}
function couches(c,w,h,r){
  const n=Math.max(1,Math.round(w/39));
  cabinet(c,0,0,w,h,'#9e414d','#652f4a',edge,8);
  for(let j=0;j<n;j++){
    const x=j*(w-10)/n+5,a=(w-10)/n-1;
    rect(c,x,0,a,h-10,'#ef726b','#672c45',5,2.6);
    rect(c,x+3,3,a-6,h-19,'#ff8f76',null,4);
    rect(c,x,-19,a,25,'#d45464',edge,7,2.8);
    line(c,x+5,-14,x+a-5,-14,'#ffada2',3.2)
  }
  for(const i of [0,w-7])rect(c,i,-14,8,h-1,'#a94658',edge,4,2.7);
  if(w>=76&&h>=60){
    const x=w*.65;
    round(c,x,h*.48,16,10,'#65364c70');
    rect(c,x-11,h*.48-17,22,17,'#f4d9ce',edge,4,2);
    round(c,x,h*.48-17,10,5,'#784133',edge,2);
    circle(c,x+12,h*.48-8,4,null,edge,2)
  }
}
function core(c,w,h){
  const d=Math.min(w,h),r=d*.465;
  cabinet(c,0,0,w,h,'#525371','#332f47',edge,9);
  hazard(c,7,h-25,w-14,11);
  for(let i=0;i<4;i++){
    const x=(i%2===0?10:w-10),y=i<2?12:h-31;
    circle(c,x,y,5.2,'#ffb144',edge,2);
    rect(c,7+i*(w-14)/4,-9,(w-14)/4-3,7,'#bec9e8',edge,3,1.5)
  }
  c.save();c.translate(w/2,h/2-13);
  for(let j=0;j<12;j++){
    c.save();c.rotate(TAU*j/12);
    rect(c,-r*.15,-r,r*.3,r*.75,'#ab5b49',edge,4,2.6);
    line(c,-r*.08,-r*.9,-r*.08,-r*.7,'#f8985d',3);
    c.restore()
  }
  for(const [m,col] of [[.84,'#b2a9a4'],[.72,'#343348'],[.61,'#ff8139'],[.43,'#ffdb56'],[.26,'#fff3b2']])circle(c,0,0,r*m,col,edge,2.9);
  for(const i of [-1,1]){
    c.save();c.rotate(.76*i);rect(c,-5,-r*.92,10,r*.32,'#ffc555',edge,4,2.4);c.restore()
  }
  poly(c,[[0,-r*.33],[-r*.18,1],[0,1],[-r*.08,r*.31],[r*.22,-r*.06],[4,-r*.06],[r*.16,-r*.33]],'#f46638',edge,1.7);
  c.restore()
}
function freighter(c,w,h,r){
  const cols=Math.max(1,Math.round(w/66)),rows=Math.max(1,Math.round(h/64));
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=i*w/cols,y=j*h/rows,a=w/cols-3,b=h/rows-4;
    const [hi,lo,rim]=r()>.45?['#769788','#496b69','#324f50']:['#dda960','#9d654a','#844932'];
    cabinet(c,x,y,a,b,hi,lo,edge,13);
    rect(c,x+6,y-6,a-12,b-15,null,rim,4,3);
    line(c,x+9,y-4,x+a-9,y+b-25,rim,5);
    line(c,x+a-9,y-4,x+9,y+b-25,rim,5);
    rect(c,x+a*.54,y+b-36,a*.36,11,'#ffffd5',rim,2,1);
    for(let q=0;q<4;q++)rect(c,x+a*.6+q*3,y+b-34,q%2+1,6,'#383345');
    rect(c,x+a/2-6,y+b-18,12,13,'#7785a2',edge,2,2)
  }
}
function machinery(c,w,h,kind,r){
  const rack=kind==='rack',tank=kind==='tank',n=Math.max(1,Math.round(w/(rack?36:tank?42:26)));
  cabinet(c,0,0,w,h,'#4e556c','#323956');
  for(let j=0;j<n;j++){
    const i=6+j*(w-12)/n,a=(w-12)/n-2;
    if(rack){
      for(let k=-5;k<h-31;k+=18){
        rect(c,i,k,a,16,'#262e49',edge,3,2);
        for(let m=0;m<3;m++)circle(c,i+5+m*5,k+6,1.7,r()>.45?'#85fbbf':'#ffc850');
        line(c,i+4,k+11,i+a-4,k+11,'#68769c',2)
      }
      continue
    }
    const dark=tank?'#36789a':'#785766',base=tank?'#42c2d8':'#bd8075',light=tank?'#aefbff':'#f9b696';
    rect(c,i,-9,a,h-5,dark,edge,7,3);
    rect(c,i+2,-6,a*.7,h-13,base,null,6);
    rect(c,i+4,0,a*.23,h-29,light,null,4);
    for(const yp of [-7,h-27]){
      rect(c,i-3,yp,a+6,11,'#8996a9',edge,4,2.3);
      line(c,i,yp+3,i+a-4,yp+3,'#cedbe0',2)
    }
    if(tank){
      for(let k=0;k<4;k++)circle(c,i+.35*a+r()*a*.4,9+r()*(h-39),1+r()*3,'#b7fff5');
      rect(c,i+4,h-43,a-8,13,'#a4ddea',edge,3,2);
      line(c,i+8,h-36,i+a-8,h-36,'#2c6696',2.6)
    }
  }
}
function consoleDesk(c,w,h,k,r){
  cabinet(c,0,0,w,h,'#c8cfdd','#7d8aa5');
  if(k==='desk'){
    const n=Math.max(1,Math.floor(w/42));
    for(let i=0;i<n;i++){
      const x=18+i*(w-20)/n,y=(h-30)*.5;
      let col=['#e66e8c','#37d5a8','#fba936'][i%3];
      round(c,x+4,y+8,12,7,'#3f506848');
      poly(c,[[x-5,y-18],[x+5,y-18],[x+5,y-7],[x+12,y+7],[x+10,y+11],[x-10,y+11],[x-12,y+7],[x-5,y-7]],'#c6f6f6',edge,2.5);
      poly(c,[[x-6,y-3],[x+6,y-3],[x+9,y+8],[x-9,y+8]],col);
      rect(c,x-6,y-18,12,4,'#d3a26b',edge,1,2);
      circle(c,x-2,y+1,1.6,'#fff')
    }
    if(h>57)grate(c,w-38,h-36,31,18);return
  }
  const n=Math.max(1,Math.floor(w/48));
  for(let j=0;j<n;j++){
    const x=j*w/n+5,a=w/n-10,t=Math.min(h*.63,45);
    rect(c,x,-19,a,t,'#2b3d63',edge,5,3.4);
    for(let m=0;m<3;m++)line(c,x+5,-12+5*m,x+5+(a-10)*(.25+r()*.74),-12+5*m,'#69e9e4',2);
    line(c,x+a/2,t-18,x+a/2,t-14,edge,4);
    for(let k=0;k<4;k++)rect(c,x+1+k*a/5,t-11,a/6,4,'#485573');
    circle(c,x+a-3,t-9,3.3,'#f9766a',edge,1);
    if(h>66){grate(c,x,h-39,a,22);circle(c,x+6,35,4,'#eeb55e',edge,1.3)}
  }
}
export function paintDeck(map,g,resolution=1){
  let seed=7983;
  const r=()=>{seed=Math.imul(seed,48271)>>>0;return seed/4294967296};
  const layer=document.createElement('canvas');layer.width=g.w*U*resolution;layer.height=g.h*U*resolution;
  const c=layer.getContext('2d');c.scale(resolution,resolution);c.lineJoin='round';c.lineCap='round';
  exteriorParts(c,map,g);floor(c,map,g,r);deckMarkings(c,map);walls(c,map,g,r);
  for(const [x,y,a,b,k] of [...map.props].sort((u,v)=>u[1]-v[1])){
    const w=a*U-3,h=b*U-3;
    c.save();c.translate(x*U+1.5,y*U+1);
    rect(c,4,6,w,h,'#20204055',null,8);
    const room=roomAt(map,x,y);
    if(k==='core'&&room==='Bohrung')borer(c,w,h);
    else if(k==='core')core(c,w,h);
    else if(k==='crate')freighter(c,w,h,r);
    else if(k==='garden')greens(c,w,h,r);
    else if(k==='bench'&&['Technik','Hangar','Werkstatt'].includes(room))worktop(c,w,h,r);
    else if(k==='bench'&&room==='Messe'&&b>=3)galley(c,w,h);
    else if(k==='bench')couches(c,w,h,r);
    else if(k==='desk'&&['Schleuse','Leitwarte','Funkraum','Wetterturm'].includes(room))signalDesk(c,w,h);
    else if(k==='console')navigation(c,w,h,map.theme);
    else if(['tank','pipe','rack'].includes(k))machinery(c,w,h,k,r);
    else consoleDesk(c,w,h,k,r);
    c.restore()
  }
  return layer
}

// Flach eingelassene Leitungen und Bodenmarkierungen sind immer begehbar.
// Die kräftige Aussenkontur bleibt festen Hindernissen vorbehalten.
function run(c,pts,color,weight=4){
  c.beginPath();
  pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;c.lineWidth=weight;c.stroke()
}
function conduit(c,pts,accent,width=6){
  run(c,pts,'#2b304a79',width+5);
  run(c,pts,accent,width);
  c.save();c.setLineDash([3,27]);run(c,pts,'#303044af',width+2);c.restore();
  for(const [x,y] of [pts[0],pts.at(-1)]){
    circle(c,x,y,width+3,'#697087','#353b5490',1.7);
    circle(c,x,y,width*.67,accent)
  }
}
function landing(c,x,y,w,h,col,stencil){
  c.save();c.translate(x,y);
  for(const k of [-1,1])for(const j of [-1,1]){
    run(c,[[k*w,j*(h-21)],[k*w,j*h],[k*(w-22),j*h]],col,5);
    rect(c,k*(w-9)-3,j*(h-9)-3,6,6,col)
  }
  type(c,stencil,0,0,col,21,'center','Lilita');c.restore()
}
function deckMarkings(c,map){
  for(const [name,x,y,a,b,k] of map.rooms){
    c.save();c.translate(x*U,y*U);
    const W=a*U,H=b*U,theme=map.theme;
    const [,alt,tone,hi]=routeColors(k,theme),light=hi+'a2',dark=tone+'9a';
    rect(c,14,14,W-28,H-28,null,null,10);c.clip();
    if(k==='hub'){
      const X=(map.spawn[0]-x)*U,Y=(map.spawn[1]-y)*U;
      for(const d of [-1,1]){
        c.save();c.translate(X,Y);c.scale(d,d);
        for(const j of [0,1,2]){
          const r=Math.min(W,H)*.295+8;
          c.beginPath();c.arc(0,0,r,.23+j*.42,.52+j*.42);
          c.strokeStyle=j===0?'#ffe286':dark;c.lineWidth=5;c.stroke()
        }
        c.restore()
      }
      if(theme==='orbit'){
        for(const d of [-1,1]){
          const u=d<0?44:W-44;
          rect(c,u-15,84,30,H-168,'#6673a432',null,14);
          for(let i=104;i<H-100;i+=21)line(c,u-7,i,u+7,i-6,light,3.2)
        }
      }else if(theme==='frost'){
        for(const e of [-1,1])floe(c,X+e*289,Y,32,light);
      }else{
        for(const [dx,dy] of [[.81,.21],[.28,.87]])landing(c,W*dx,H*dy,49,31,light,'A2')
      }
    }else if(k==='reactor'){
      const [X,Y]=map.pads.power.map((v,i)=>(v-(i?y:x))*U);
      if(theme==='orbit'){
        // Zwei getrennte Leitungen führen an der Konsole vorbei zum Reaktor.
        conduit(c,[[0,124],[86,124],[117,93],[X-20,93]],'#ffc368');
        conduit(c,[[0,145],[96,145],[129,112],[X-20,112]],'#db6858');
        conduit(c,[[X+15,Y],[W-55,Y],[W-55,247],[W-92,247]],'#ffb255');
        conduit(c,[[X+17,Y+19],[W-76,Y+19],[W-76,217],[W-101,217]],'#6cbdcf');
        conduit(c,[[98,H-86],[160,H-86],[184,H-110],[184,312],[220,312]],'#db6e52');
        landing(c,106,250,53,56,light,'R • 1');
      }else if(theme==='frost'){
        for(const j of [0,1]){
          const t=j*19;
          conduit(c,[[163+t,181],[163+t,223-t],[253+t,223-t],[253+t,364]],j?'#68c9d8':'#ffce68');
          conduit(c,[[206,455+t],[143-t,455+t],[106-t,418+t],[106-t,350]],j?'#ffca6b':'#b5685d');
        }
        landing(c,W-112,95,55,40,light,'S • 3')
      }else{
        for(let j=0;j<3;j++){
          const v=20*j;
          conduit(c,[[219,245+v],[269,245+v],[314+v,200],[314+v,109]],['#e27554','#f9bd61','#6dc9cc'][j])
        }
        landing(c,W-120,H-95,59,33,light,'T • 2')
      }
    }else if(k==='bio'||k==='lab'){
      // Schablonen für Probenlager, Labor und Bohrstelle.
      const [D,E]=name==='Probenbank'?[W*.31,H*.72]:name==='Gewächshaus'?[W*.35,H*.73]:[W*.72,H*.32];
      c.save();c.translate(D,E);
      circle(c,0,0,52,alt+'7d',light,4);
      if(name==='Bohrung'){
        for(const r of [14,26,38])circle(c,0,0,r,null,dark,4)
      }else{
        for(const [tx,ty] of [[-16,-11],[13,-19],[16,15],[-11,19]]){
          line(c,0,0,tx,ty,dark,6);circle(c,tx,ty,8,hi,tone+'c4',4)
        }
        circle(c,0,0,10,tone,light,3)
      }
      c.restore();
      for(const [sx,sy,ex,ey] of [[35,78,35,H-72],[W-34,71,W-34,H-106]]){
        line(c,sx,sy,ex,ey,dark,5);
        for(let j=sy+8;j<ey;j+=20)line(c,sx+1,j,sx+8,j,dark,2)
      }
      if(k==='bio')for(const [px,py,w,h,n] of map.props){
        if(n!=='garden'||px<x||py<y||px>=x+a||py>=y+b)continue;
        const lx=(px-x)*U+w*20,ly=(py-y)*U+h*20;
        conduit(c,[[lx,ly],[lx,ly>H/2?H-35:35],[lx>W/2?W-32:32,ly>H/2?H-35:35]],'#5aadb4',4)
      }
    }else if(k==='nav'||k==='security'){
      const cx=W*(k==='nav'?.5:.55),cy=H*.58,R=Math.min(W,H)*.244;
      for(const r of [R,R*.69,R*.37])circle(c,cx,cy,r,null,light,2);
      for(let i=0;i<16;i++){
        const theta=i*TAU/16,dx=Math.cos(theta),dy=Math.sin(theta);
        const u=i%4===0?0:R-9;
        line(c,cx+dx*u,cy+dy*u,cx+dx*(R+3),cy+dy*(R+3),light,i%4===0?2:3)
      }
      if(k==='nav'){
        poly(c,[[cx,cy-R*.72],[cx+R*.26,cy+R*.3],[cx,cy+R*.12],[cx-R*.26,cy+R*.3]],dark);
        poly(c,[[cx,cy-R*.72],[cx+R*.26,cy+R*.3],[cx,cy+R*.12]],light);
      }else{
        for(const [j,q] of [[.55,-.25],[-.12,-.53],[-.39,.32]])circle(c,cx+j*R,cy+q*R,5,light)
      }
    }else if(k==='archive'){
      for(let i=0;i<4;i++){
        const offset=11*i;
        run(c,[[38,H-102-offset],[W*.47,H-102-offset],[W*.61,H-144-offset],[W*.61,57+offset],[W-54,57+offset]],dark,4);
        circle(c,W-54,57+offset,3.7,hi,tone,1.4)
      }
    }else if(k==='coolant'){
      const cx=W*.5,cy=H*.5;
      const px=theme==='orbit'?W*.5:W*.23;
      floe(c,px,cy,56,light);
      for(const n of [0,1]){
        const x=36+n*(W-72);
        conduit(c,[[x,52],[x,H-82],[x+(n?-1:1)*29,H-54],[cx,H-54]],'#79d6ec',6)
      }
    }else if(k==='mechanic'||k==='cargo'){
      for(const i of [-1,1]){
        const dy=H*(i<0?.425:.575);
        line(c,19,dy,W-19,dy,dark,6);
        for(let j=34;j<W-28;j+=28)line(c,j,dy-3,j+5,dy+3,light,3)
      }
      for(let dx=76;dx<W-74;dx+=125){
        for(let j=0;j<2;j++)run(c,[[dx+10*j-6,H/2-8],[dx+10*j,H/2],[dx+10*j-6,H/2+8]],light,4)
      }
    }
    c.restore()
  }
}
function floe(c,x,y,R,col){
  c.save();c.translate(x,y);
  for(let i=0;i<6;i++){
    c.rotate(TAU/6);
    line(c,0,0,0,-R,col,R*.082);
    for(const j of [-1,1])line(c,0,-R*.52,j*R*.235,-R*.76,col,R*.08)
  }
  c.restore()
}

// Der Schnee liegt auf einer eigenen kachelbaren Ebene unter der Basis.
export function snowLayer(c){
  const tile=document.createElement('canvas');
  tile.width=900;tile.height=720;
  const d=tile.getContext('2d');d.lineJoin=d.lineCap='round';
  rect(d,0,0,900,720,'#5481a4');
  let s=893;const r=()=>{s=Math.imul(s,48271)>>>0;return s/4294967296};
  for(let i=0;i<102;i++){
    const x=r()*900,y=r()*720,l=r()*17;
    line(d,x,y,x+l,y-l*.34,i%3?'#93ccdf90':'#375e82bb',1.6+r()*3)
  }
  for(const [x,y,a,b] of [[90,146,.7,0],[565,212,1.12,1],[393,483,.52,0],[754,465,.9,1],[203,610,1.1,0]]){
    d.save();d.translate(x,y);d.scale(a,a);
    poly(d,[[-97,24],[-50,-10],[-42,-33],[-21,-39],[-10,-58],[2,-62],[10,-46],[65,-21],[118,2],[47,29]],'#315475');
    poly(d,[[-65,12],[-46,-17],[-22,-37],[-9,-57],[8,-61],[31,-35],[65,-17],[94,0],[41,16]],'#77b1d6','#375e85',4);
    poly(d,[[-61,9],[-37,-21],[-22,-37],[-9,-57],[8,-61],[31,-35],[50,-22],[14,-29],[2,-20],[-7,-29],[-22,-14],[-29,-16]],'#c0e8f6');
    if(b)poly(d,[[0,2],[37,-21],[44,-45],[86,-4],[67,18]],'#6190bb','#3b607e',4);
    line(d,26,33,85,24,'#80b6d2',4);line(d,-39,24,-4,21,'#7cacc6',4);
    d.restore()
  }
  for(const [x,y] of [[274,120],[548,521],[122,397],[656,640]]){
    d.save();d.translate(x,y);
    run(d,[[-18,-36],[-9,-10],[17,-8],[21,31],[41,46]],'#3f688c',6);
    run(d,[[-16,-39],[-8,-13],[21,-11],[26,28],[47,44]],'#8ebdd6',3);
    run(d,[[19,-9],[43,-17],[49,-30]],'#477295',3);
    d.restore()
  }
  return c.createPattern(tile,'repeat')
}
function solar(c,x,y,w,h,angle){
  c.save();c.translate(x*U,y*U);c.rotate(angle);
  rect(c,-7,-h*.65,14,h*1.3,'#76819f',edge,5,4);
  rect(c,-w*.5-4,-h*.5+7,w+8,h,'#313862',edge,4,4);
  rect(c,-w*.5-4,-h*.5,w+8,h,'#749ac4',edge,4,4);
  rect(c,-w*.5,-h*.5+4,w,h-8,'#385596',edge,0,2);
  c.clip();
  for(let i=-w*.5;i<w*.5;i+=25)line(c,i,-h*.5,i,h*.5,'#92bddd',2);
  for(let j=-h*.5;j<h*.5;j+=20)line(c,-w*.5,j,w*.5,j,'#88a1cf',1.8);
  for(const j of [-w*.3,w*.2])poly(c,[[j,-h*.5],[j+w*.21,-h*.5],[j-w*.1,h*.5],[j-w*.3,h*.5]],'#acdeff38');
  c.restore()
}
function exteriorParts(c,map,g){
  if(map.theme==='orbit'){
    solar(c,42,4,148,78,-.11);solar(c,52,2,201,69,0);
    solar(c,36,32,245,75,0);solar(c,22.5,31,141,54,.17);
  }else if(map.theme==='frost'){
    solar(c,7,20,227,83,-.12);solar(c,17.5,26,177,73,-.06);
    solar(c,17.5,34.7,177,73,-.06);solar(c,35,18.6,129,66,.14)
  }else{
    for(const [x,y,a,b] of [[15,12,4,16],[28,15,6,9],[31,21,3,8],[52,24,5,5],[65,4,4,6]]){
      c.save();c.translate(x*U,y*U);
      rect(c,0,0,a*U,b*U,'#282538',edge,6,4);
      for(let i=14;i<a*U;i+=26){
        rect(c,i-7,6,15,b*U-10,i%3?'#4a4051':'#6d4853',edge,6,2);
        for(let j=21;j<b*U;j+=90)rect(c,i-9,j,19,9,'#938296',edge,3,2)
      }
      rect(c,0,0,a*U,b*U,'#110f225a');
      c.restore()
    }
  }
  if(map.theme==='frost'){
    for(const [x,y,i] of g.walls){
      if(i!==3)continue;
      const a=x*U,b=(y+1)*U;
      rect(c,a-5,b-8,50,22,'#355474',null,9);
      rect(c,a-3,b-7,46,15,'#9dcede',null,8)
    }
  }
}
export function machineryLights(c,map,ms,x0,y0,w0,h0){
  const t=ms*.001;
  for(const [x,y,a,b,k] of map.props){
    const u=x*U+1.5,v=y*U+1,W=a*U-3,H=b*U-3;
    if(u+W<x0-30||u>x0+w0+30||v+H<y0-30||v>y0+h0+30)continue;
    if(k==='core'&&roomAt(map,x,y)==='Bohrung'){
      drillHead(c,u+W*.5,v+H*.5-9,t)
    }else if(k==='console'){
      sweep(c,u+W*.5,v-H*.05-12+Math.min(22,H*.34),W,H,t)
    }else if(k==='core'){
      c.save();c.translate(u+W/2,v+H/2-13);
      const R=Math.min(W,H)*.465;
      circle(c,0,0,R*.68,'#ffde5d'+Math.round(29+15*Math.sin(3*t)).toString(16).padStart(2,'0'));
      for(let j=0;j<3;j++){
        const base=t*1.32+j*TAU/3;
        c.beginPath();c.arc(0,0,R*.66,base,base+.62);
        c.strokeStyle='#fff3a3';c.lineWidth=2.9;c.stroke()
      }
      c.restore()
    }else if(k==='rack'){
      for(let j=0;j<Math.floor(H/20);j++){
        const yp=v+1+18*j;
        if(yp>v+H-24)break;
        if(Math.sin(5*t+3.1*j)>.16)circle(c,u+11,yp,2,'#9dffe5')
      }
    }else if(k==='tank'&&H>70){
      const n=Math.max(1,Math.round(W/42));
      for(let j=0;j<n;j++){
        const f=t*.27+j*.37+x*.5;
        const amp=(f%1);
        circle(c,u+(j+.5)*W/n+Math.sin(9*amp)*3,v+8+(H-55)*(1-amp),1+Math.sin(Math.PI*amp)*2,'#e4ffffdb')
      }
    }
  }
}
