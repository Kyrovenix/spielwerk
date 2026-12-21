// Eine einzige Zeichnung liefert Porträts, die Figuren im Hangar und die animierten Spielfiguren.
// Alle Pfade sind lokal entworfen. Die empfangenen Farbwerte dürfen nur RGB-Hexwerte sein.
export const palette=['#1dd9e8','#ff4c45','#995cff','#ffda37','#387aff','#ff75bc','#8fdd37','#ff9131','#1ccd88','#bf784f','#e4e9fa','#fa427f'];
export const trims=['Antennen','Stern','Blitz','Schleife','Propeller','Blatt','Kopfhörer','Pflaster','Doppelflossen','Saphir','Technik','Streifen'];
const ink='#141124',blk='#0e0c1e',glass='#132239',light='#a4fffa',white='#fffef6';
const layers=new Map(),paths=new Map();
function colorOK(c){return /^#[a-fA-F0-9]{6}$/.test(c)?c:palette[0]}
function tone(col,mul,add=0){
  return '#'+col.slice(1).match(/../g).map(v=>Math.min(255,Math.round(parseInt(v,16)*mul+add)).toString(16).padStart(2,'0')).join('')
}
const dot=(x,y,r)=>`M${x-r},${y}a${r},${r} 0 1 0 ${2*r},0a${r},${r} 0 1 0 ${-2*r},0Z`;
const star='M18 16L20 23L27 26L20 29L18 36L15 29L8 26L15 23Z';
function parts(color,style){
  color=colorOK(color);style=Math.max(0,Math.trunc(style||0))%12;
  const key=color+'-'+style;
  if(layers.has(key))return layers.get(key);
  const lo=tone(color,.56,3),shine=tone(color,.63,97);
  const s={},add=name=>s[name]=[];
  // d, Fläche, Kontur, Breite
  const P=(d,f=color,stroke=ink,w=3.7)=>[d,f,stroke,w];
  const A=(d,f)=>[d,f,null,0];
  const L=(d,k,w=3)=>[d,null,k,w];
  add('shoe').push(
    P('M-9 -11Q-11 -1 -10 4Q-11 10 -3 10L8 10Q14 10 13 4Q13 0 7 -2L8 -11Z',lo),
    A('M-7 -6L5 -6L5 0Q10 1 11 5L-8 5Z',color),L('M-4 -2H1',shine,2.6));
  add('torso').push(
    P('M26 60Q20 67 23 80Q24 91 33 92Q47 95 64 92Q74 90 74 79L72 64Z',lo),
    A('M26 72Q43 76 70 69Q70 87 46 87Q28 87 26 72Z',color),
    P('M45 75L57 75L51 81H56L43 90L46 83L41 83Z','#fff091',ink,2.3));
  add('paw').push(P('M-9 -4Q-8 -10 0 -9Q6 -9 8 -3Q12 4 5 8Q-1 12 -7 8Q-11 4 -9 -4Z',lo),
    A('M-8 -2Q-7 -8 -2 -7Q4 -8 6 -3Q5 3 -3 4Q-9 4 -8 -2Z',color),
    L('M-4 -3Q-4 -5 -1 -5',shine,2.7));
  add('helm').push(
    P('M18 50Q6 36 9 14Q10 7 17 10Q26 13 34 24L65 24Q76 11 85 10Q91 10 91 17Q93 34 83 50Z',lo),
    A('M12 14Q15 8 32 26L13 35Z',color),A('M68 25Q83 9 88 14L86 35Z',color),
    L('M16 15L23 20M84 15L78 20',shine,3.1),
    P('M12 50Q11 27 31 23Q45 19 64 22Q88 25 89 48Q91 69 73 74Q53 80 30 75Q11 72 12 50Z',lo),
    A('M14 48Q15 25 39 24Q65 20 80 32Q70 68 40 68Q14 68 14 48Z',color),
    L('M23 34Q28 28 38 28',shine,4.1),
    P('M21 51Q20 36 34 35Q51 33 69 35Q84 37 83 51Q84 66 69 68Q54 71 34 68Q20 66 21 51Z',glass,blk,3.8),
    A('M24 50Q23 39 36 38Q56 36 71 39Q46 42 29 60Q24 59 24 50Z','#274462'),
    L('M29 44Q32 40 39 41','#547594',2.9),
    L('M70 65Q76 64 78 60','#305273',2.5),
    L('M49 59Q52 62 55 59',light,2.4)
  );
  add('eyes').push(A('M33 50C33 39 42 39 42 50C42 60 33 60 33 50ZM62 50C62 39 71 39 71 50C71 60 62 60 62 50Z',light),
    A(dot(36,46,1.8)+dot(65,46,1.8),white));
  add('smile').push(L('M32 53Q37 42 43 53M61 53Q66 42 72 53',light,4.6));
  add('blink').push(L('M32 52H43M61 52H72',light,3.6));
  add('sad').push(L('M33 46L42 55M42 46L33 55M62 46L71 55M71 46L62 55','#ff6465',4));
  add('trim');
  add('back');
  const accent='#ffe05d';
  switch(style){
    case 0:s.back.push(L('M50 25L44 9',ink,4),P(dot(44,8,5.1),accent,ink,2.7),A(dot(42.8,6.7,1.6),white));break;
    case 1:s.trim.push(P(star,accent,ink,2.7),A(dot(16.4,25,1.8),white));break;
    case 2:s.trim.push(P('M82 11L68 25L75 26L70 37L89 20L82 20L86 11Z',accent,ink,2.9));break;
    case 3:s.trim.push(P('M67 22Q50 7 51 21Q48 36 67 28Q86 37 84 21Q85 9 67 22Z','#ff5485',ink,3),P(dot(67,25,5.4),'#ffb6e7',ink,2.7),L('M56 20L59 22M77 20L74 22',white,2.3));break;
    case 4:s.back.push(L('M50 25L50 11',ink,5),P('M49 10Q22 -1 25 10Q28 18 49 12Q75 22 77 12Q79 4 49 10Z',accent,ink,2.7),P(dot(51,11,4.5),'#ed5766',ink,2.5));break;
    case 5:s.back.push(L('M46 22Q46 12 55 8',ink,4),P('M48 20Q47 3 70 5Q65 22 48 20Z','#8be251',ink,3),L('M49 18L59 11','#399644',2));break;
    case 6:s.back.push(L('M12 45C4 -2 96 -2 90 46',ink,9),L('M12 45C4 -2 96 -2 90 46','#bea5ef',3.5));
      s.trim.push(P('M15 40Q4 38 4 50Q4 65 17 61Z','#ffc637',ink,3),P('M86 40Q97 38 97 50Q97 65 84 61Z','#ffc637',ink,3));break;
    case 7:s.trim.push(P('M17 29L23 35L40 22L34 17Z','#ffe2aa',ink,2),L('M23 28L25 29M31 23L33 23','#b87853',2.2));break;
    case 8:s.back.push(P('M28 26L29 11L44 22M50 23L55 9L65 24',color,ink,3));break;
    case 9:s.trim.push(P('M42 25L51 15L60 25L51 33Z','#60fff4',ink,2.7),A('M45 25L51 19L51 25Z',white));break;
    case 10:s.trim.push(P(dot(21,25,8.8),'#8d99b9',ink,3.1),P(dot(21,25,3.6),'#cce6f1',ink,2.4),L('M18 27L23 23',ink,2));break;
    case 11:s.trim.push(L('M56 24L51 32M64 25L59 32',white,4.3));break;
  }
  if(layers.size<100)layers.set(key,s);
  return s
}
function paintPaths(c,items){
  for(const [d,fill,line,width] of items){
    let path=paths.get(d);if(!path){path=new Path2D(d);paths.set(d,path)}
    if(fill){c.fillStyle=fill;c.fill(path)}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(path)}
  }
}
export function botCanvas(c,color,style=0,phase=0,time=0,pose='idle'){
  const s=parts(color,style),walk=pose==='walk',p=walk?Math.sin(phase):0;
  const b=walk?-Math.abs(p)*6:Math.sin(time*3+style*2)*1.2;
  c.lineJoin=c.lineCap='round';
  const part=(key,x,y,r=0)=>{c.save();c.translate(x,y);if(r)c.rotate(r);paintPaths(c,s[key]);c.restore()};
  for(const i of [-1,1])part('shoe',48+13*i+p*i*8,97-Math.max(0,i*p)*9,i*p*.44);
  c.save();c.translate(0,b);
  paintPaths(c,s.torso);
  c.save();c.translate(50,56);c.rotate(.042*p+Math.sin(time*1.5+style)*.022);c.translate(-50,-56);
  for(const key of ['back','helm',pose==='off'?'sad':pose==='cheer'?'smile':(time+style*1.27)%4.2<.1?'blink':'eyes','trim'])paintPaths(c,s[key]);
  c.restore();
  part('paw',17-p*6,76+p*5,-.12);
  part('paw',80+p*6,pose==='task'?59+Math.cos(time*12)*4:76-p*6,.12);
  c.restore()
}
function pathsSVG(list){
  return list.map(([d,c,a,w])=>`<path d="${d}" fill="${c||'none'}"${a?` stroke="${a}" stroke-width="${w}"`:''}/>`).join('')
}
export function character(color,index=0,size=76,pose='idle',className='portrait'){
  const s=parts(color,index),part=key=>pathsSVG(s[key]);
  const party=pose==='jump',wave=pose==='wave',flat=pose==='sleep',up=party||wave;
  return `<svg class="${className}" width="${size}" height="${size}" viewBox="-5 -1 110 114" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <g transform="translate(34 ${up?94:97}) rotate(${up?22:0})">${part('shoe')}</g>
    <g transform="translate(64 ${party?92:97}) rotate(${party?-32:wave?-14:0})">${part('shoe')}</g>
    <g class="shell">${part('torso')}
      <g class="head">${part('back')+part('helm')}<g class="eyes">${part(flat?'blink':party?'smile':'eyes')}</g>${part('trim')}</g>
      <g transform="translate(${party?7:16} ${party?47:76}) rotate(-12)">${part('paw')}</g>
      <g transform="translate(${up?93:80} ${up?43:76}) rotate(12)"><g class="paw">${part('paw')}</g></g>
    </g></svg>`
}
export const portrait=(color,index=0,size=44)=>character(color,index,size);

// Farbige Aktionssymbole mit etwas breiteren Konturen als die kleinen Menüsymbole.
export function badge(op){
  const unit={
    vent:`<path d="M5 29L16 17H48L59 29V52H5Z" fill="#717fa1"/><rect x="5" y="26" width="54" height="30" rx="6" fill="#bfcee3"/><path d="M14 34H50M14 41H50M14 48H50" stroke="#2a2950" stroke-width="4"/><path d="M26 4H38V16H48L32 30L16 16H26Z" fill="#ff594e"/>`,
    use:`<path fill="#ffb858" d="M12 8H52Q56 8 56 12V43Q56 47 52 47H12Q8 47 8 43V12Q8 8 12 8Z"/><path fill="#435173" d="M15 15H49V39H15Z"/><path fill="#9effe1" d="M20 22L27 28L20 34L18 31L22 28L18 25Z" stroke="none"/><path stroke="#9effe1" d="M32 33H41"/><path fill="#cd743d" d="M10 47H54L60 55Q60 58 56 58H8Q4 58 4 55Z"/><path d="M23 52H41"/>`,
    call:`<path d="M12 55L20 45H44L52 55Z" fill="#7a8fce"/><path d="M17 44L24 29H40L47 44Q32 50 17 44Z" fill="#c5e5ee"/><circle cx="32" cy="25" r="11" fill="#ffe358"/><path d="M16 15Q7 25 16 35M48 15Q57 25 48 35M10 9Q-4 25 10 41M54 9Q68 25 54 41" fill="none"/><path d="M31 21Q28 22 28 24" stroke="white"/>`,
    report:`<path d="M19 34L17 57Q25 60 28 56L29 34Z" fill="#93a3b9"/><path d="M9 22H23V42H9Q2 32 9 22Z" fill="#ff625f"/><path fill="#fff3c2" d="M22 21L48 10V51L22 42Z"/><path d="M22 21L48 10V18L22 28Z" fill="#ffc445" stroke="none"/><path d="M48 9V51" stroke="#ff574c" stroke-width="6"/><path d="M54 20L59 16M56 30H62M54 40L59 44"/>`,
    alarm:`<path d="M11 47L21 43V31Q21 19 32 19Q44 19 44 31V43L54 47V53H11Z" fill="#ff514f"/><path d="M26 32Q26 24 33 24" stroke="#ffe5ba" stroke-width="4" fill="none"/><path d="M28 54Q32 61 37 54ZM32 6V13M13 11L18 17M51 11L46 17M5 26H12M59 26H52"/>`,
    hit:`<path d="M19 13H36L30 27L49 23L23 57L27 36L13 39Z" fill="#ffde4b"/><path d="M9 14L14 18M46 9L43 15M54 40L59 44M9 50L15 46M5 31H10" stroke="#fff" stroke-width="4"/>`,
    skill:`<path fill="#8beaff" d="M32 5Q40 13 56 13Q55 45 32 58Q9 45 8 13Q24 13 32 5Z"/><path d="M32 13L47 19Q45 37 32 48Q19 38 17 19Z" fill="#6779b9"/><path d="M32 17L36 26L44 30L36 33L32 42L28 33L20 30L28 26Z" fill="white" stroke-width="2.4"/>`
  };
  return `<svg class="badgeArt" aria-hidden="true" viewBox="0 0 64 64" stroke="#171326" stroke-width="3.7" stroke-linecap="round" stroke-linejoin="round">${unit[op]||unit.skill}</svg>`;
}
