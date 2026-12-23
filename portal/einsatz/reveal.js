import {$,esc,faction,who} from './ui.js?v=26';
import {character} from './crew.js?v=26';
import {sky} from './cosmos.js?v=26';

// Die Rollenkarte und ihr Klang sind nur für diesen Platz bestimmt.
export const roles={
  crew:    {hue:'#70f8c0',shade:'#14797e',goal:'Erledige deine Aufträge und finde die Saboteure.'},
  tech:    {hue:'#ffda5c',shade:'#a66b1e',goal:'Du kannst eine Störung aus der Ferne beheben.'},
  analyst: {hue:'#73ebff',shade:'#1569a2',goal:'Scanne eine Hülle vor der Meldung. So erfährst du den Zeitraum des Ausfalls.'},
  mediator:{hue:'#e7b5ff',shade:'#7645b0',goal:'Rufe die Gruppe von überall zusammen oder verlängere die Aussprache.'},
  guard:   {hue:'#87bcff',shade:'#3657a3',goal:'Schütze eine Person in deiner Nähe für zwölf Sekunden.'},
  sab:     {hue:'#ff535a',shade:'#a71c3b',goal:'Störe die Anlagen und schalte die Besatzung unbemerkt aus.'},
  mask:    {hue:'#ff607c',shade:'#9f2752',goal:'Tarne dich sieben Sekunden lang. Im Verborgenen kannst du nicht angreifen.'},
  breaker: {hue:'#ff6a52',shade:'#af323a',goal:'Löse einmal zusätzlich Funkstille aus, auch während der Sperrzeit.'}
};
export function playRole(sound,role){
  if(Object.hasOwn(roles,role))return sound.fx('role_'+role)
}

function sparkles(){
  let rays='';
  for(let i=0;i<32;i++){
    const theta=(i*11.25-2)*Math.PI/180;
    const dx=Math.cos(theta),dy=Math.sin(theta);
    const a=143+(i*57)%104,b=a+25+(i*13)%95,d=1+i%3;
    rays+=`<path d="M${dx*a-dy*d} ${dy*a+dx*d}L${dx*b} ${dy*b}L${dx*a+dy*d} ${dy*a-dx*d}Z"/>`
  }
  return `<svg viewBox="-370 -370 740 740" class="burst" aria-hidden="true">${rays}
    <path d="M-214 49l7 23 19 7-19 5-7 30-7-30-22-5 22-7Z M201-131l5 22 20 6-20 5-5 29-6-29-18-5 18-6Z M167 88l3 13 14 4-14 4-3 18-4-18-13-4 13-4Z" fill="#fff7bc"/>
  </svg>`
}
const burst=sparkles();
function cast(p,primary,sab){
  return `<div class="castMember ${primary?'principal':'partner'}">
   <div class="actorArt">${character(p.color,p.trim,260,primary?(sab?'idle':'wave'):'idle','introBot')}</div>
   <b class="introName">${who(p)}</b></div>`
}
export function reveal(x,init){
  const s=x.state,me=s.me;
  const key=me.role,details=roles[key],sab=faction(key);
  if(init){
    const pilot=s.roster.find(p=>p.id===me.id);
    const team=sab?s.roster.filter(p=>me.allies?.includes(p.id)):[];
    const title=x.info.roles[key][0];
    const side=(key==='crew'||key==='sab')?'Deine Rolle':sab?'Sabotageteam':'Besatzung';
    const crew=team.length===2?[team[0],pilot,team[1]]:[pilot,...team];
    x.root.innerHTML=`<main class="briefing${sab?' hostile':''}" style="--cue:${details.hue};--light:${details.shade}" aria-label="Deine geheime Rolle">
      ${sky()}<div class="introGlow" aria-hidden="true"></div>
      <div class="introHead"><span class="sideTag">${esc(side)}</span>
        <h1>${esc(title)}</h1></div>
      <div class="revealScene">
        <div class="beam" aria-hidden="true"></div>${burst}
        <div class="lightPad" aria-hidden="true"><i></i></div>
        <div class="cast size${crew.length}">${crew.map(p=>cast(p,p.id===pilot.id,sab)).join('')}</div>
      </div>
      <div class="introGoal"><p>${esc(details.goal)}</p></div>
      <div class="introFooter"><span>${esc(x.map.name)}</span>
        <i aria-hidden="true"><b></b></i><span id="briefTime"></span></div>
      <div class="scanner" aria-hidden="true"></div>
    </main>`;
    if(!x.muted&&x.sounded!==s.id&&s.left>s.duration-1.6)playRole(x.sound,key);
    x.sounded=s.id;
    window.scrollTo(0,0)
  }
  const text='Start in '+Math.ceil(s.left)+' s';
  const el=$('#briefTime');
  if(el.textContent!==text)el.textContent=text;
  $('.introFooter i b').style.transform='scaleX('+Math.min(1,Math.max(0,1-s.left/s.duration))+')'
}
