// Gemeinsame, lokal ausgelieferte Bedienelemente. Fremde Texte nur als Text oder über esc.
export const $ = (sel,root=document)=>root.querySelector(sel);
export const $$ = (sel,root=document)=>[...root.querySelectorAll(sel)];
export const esc = x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const clock=sec=>Math.floor(Math.max(0,sec)/60)+':'+String(Math.max(0,Math.floor(sec))%60).padStart(2,'0');
export const fmt=x=>Number.isFinite(x)?x.toLocaleString('de-CH',{maximumFractionDigits:2}):'–';
export const date=ts=>new Date(ts*1000).toLocaleString('de-CH',{dateStyle:'medium',timeStyle:'short'});
export const faction=role=>['sab','mask','breaker'].includes(role);
// Nur die private Sicht des aktuellen Platzes darf Teamfarben freischalten.
export const redName=(me,id)=>faction(me?.role)&&(id===me.id||!!me.allies?.includes(id));
export const labelColor=(me,id)=>redName(me,id)?'#ff5158':id===me?.id?'#fff492':'#fff';
export const names=(roster,id)=>roster.find(x=>x.id===id)?.name??(id==='skip'?'Enthaltung':'–');
export {palette,portrait} from './crew.js?v=26';
const paths={
 reply:'M10 5 4 11l6 6M5 11h8q7 0 7 8',
 tank:'M8 6V3h8v3M7 6h10l2 4v10H5V10zM5 12h14M10 16h4',
 arrow:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',close:'M6 6l12 12M6 18 18 6',
 plus:'M4 12h16M12 4v16',minus:'M4 12h16',check:'M4 12l5 5L20 6',play:'M7 4v16l13-8z',pause:'M8 5v14M16 5v14',
 people:'M14 20v-2c0-5-11-5-11 0v2M15 5a3.5 3.5 0 0 1 0 7M17 15q4 0 4 5M12 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 settings:'M4 5h7m4 0h5M4 12h3m4 0h9M4 19h10m4 0h2M11 3v4h4V3zM7 10v4h4v-4zM14 17v4h4v-4z',
 book:'M12 6v15C10 18 5 18 2 19V4q6-2 10 2 4-4 10-2v15q-6-2-10 2',
 code:'M9 3 6 21m12-18-3 18M3 8h18M2 16h18',
 lock:'M6 10h12q2 0 2 2v8q0 1-1 1H5q-1 0-1-1v-9q0-1 2-1m1 0V7a5 5 0 0 1 10 0v3m-5 4v3',
 copy:'M9 8h11v13H9zM5 16H3V3h12v2',
 flag:'M5 22V3q4-2 8 0 3 2 7 0v11q-4 2-8 0-3-2-7 0',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6 3V6',
 target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0m-6 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6',
 sound:'M4 9h4l5-5v16l-5-5H4zM16 8q4 4 0 8m3-11q7 7 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5',
 wave:'M2 10v4m4-9v14m4-16v18m4-14v10m4-12v14m4-9v4',
 alert:'M12 3 2 21h20zM12 9v5m0 3v.2',
 bolt:'M13 2 4 14h7l-1 8 10-13h-8z',
 radio:'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 6q-6 6 0 12M18 6q6 6 0 12M8 9q-3 3 0 6m8-6q3 3 0 6',
 eye:'M1.5 12q10.5-16 21 0-10.5 16-21 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 scan:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M2 12h20',
 exit:'M10 4H4v16h6M9 12h12l-5-5m5 5-5 5',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
 shield:'M12 2 4 5v6q0 8 8 11 8-3 8-11V5z',
 terminal:'M3 4h18v14H3zM9 22h6M6 8l3 3-3 3m6 0h5',
 send:'M3 4l18 8-18 8 3-8zm3 8h10',key:'M3 6h18v12H3zm4 4h.2m3.8 0h.2m3.8 0h.2M8 14h8',
 download:'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
 trash:'M4 6h16M9 6V3h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7',
 archive:'M3 3h18v5H3zm2 5v13h14V8m-10 5h6',loop:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v6m0-10v.4',menu:'M3 6h18M3 12h18M3 18h18',
 expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'
};
export const icon=(name,size=20)=>`<svg aria-hidden="true" class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]||paths.info}"/></svg>`;
export const logo=(size=40)=>`<svg class="brandmark" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none"><g transform="rotate(-32 24 24)"><circle cx="24" cy="24" r="16" stroke="currentColor" stroke-width="4" stroke-dasharray="41 9.265" stroke-dashoffset="-4"/><path d="M0 24h16l3-6 5 13 4-11 3 4h17" stroke="currentColor" stroke-width="3" stroke-linejoin="bevel"/></g></svg>`;
export const action=(key,title,symbol,style='btn')=>`<button class="${style}" type="button" data-do="${esc(key)}">${symbol?icon(symbol):''}${esc(title)}</button>`;
export const tool=(key,title,symbol)=>`<button type="button" class="tool" data-do="${esc(key)}" title="${esc(title)}" aria-label="${esc(title)}">${icon(symbol)}</button>`;
export function sheet(heading,body,foot='',klass=''){
  const d=$('#ns-modal');
  if(d.contains($('#ns-toast')))document.body.append($('#ns-toast'));
  d.className=klass;
  d.innerHTML=`<header><h2>${esc(heading)}</h2>${tool('close','Schliessen','close')}</header><div class="sheetBody">${body}</div>${foot?`<footer>${foot}</footer>`:''}`;
  d.querySelector('[data-do="close"]').onclick=()=>d.close();
  if(!d.open) d.showModal();
  d.querySelector('.sheetBody').scrollTop=0;
  return d;
}
export function confirmAction(title,copy,label,accept){
  const d=sheet(title,`<p>${esc(copy)}</p>`,action('no','Zurück','','btn ghost')+action('yes',label,'','btn danger'));
  $('[data-do=no]',d).onclick=()=>d.close();
  $('[data-do=yes]',d).onclick=()=>{d.close();accept()};
}
let toastTimer;
export function toast(text,bad=false){
  const bar=$('#ns-toast');
  if(!bar) return;
  bar.textContent=text;
  bar.className=bad?'bad open':'open';
  const d=$('#ns-modal');
  if(d?.open) d.append(bar); else $('body').append(bar);
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>bar.className='',3800);
}
export function frame(assets,control=false){
  document.documentElement.lang='de';
  document.title=control?'Nullsignal · Auswertung':'Nullsignal · Spielwerk';
  for(const f of control?['base','control']:['base','game','comic','instruments']){
    const link=document.createElement('link');
    link.rel='stylesheet';link.href=assets+f+'.css?v=26';
    document.head.appendChild(link);
  }
  document.body.innerHTML='<div id="ns"></div><dialog id="ns-modal"></dialog><div id="ns-toast" role="status"></div>';
  $('#ns-modal').addEventListener('close',e=>{
    const d=e.currentTarget;if(d.open)return;
    const bar=$('#ns-toast');
    if(bar&&d.contains(bar)){document.body.append(bar);bar.className=''}
    d.replaceChildren()
  });
}
export function dateTitle(map){
  return ({orbit:'Kepler-Ring',freight:'Schiff Aster',frost:'Basis Kaltgrat'})[map]||map;
}
export const who=p=>esc(p?.name??'–')+(p?.bot?' <small>(KI)</small>':'');
