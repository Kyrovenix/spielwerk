// Keine Einträge in Suche, Katalog, Bestenlisten, Favoriten oder öffentlicher Lobby.
import {boot, account, moderation} from '../shared/backend.js';

let permitted='', watched='', stop=()=>{}, started=false;
const fresh=snap=>!snap.metadata.hasPendingWrites&&!snap.metadata.fromCache;
export const code=()=>crypto.randomUUID().replaceAll('-','');
export function paintInvitation(){
  const hero=document.getElementById('sw-hero'),existing=document.getElementById('sw-invited');
  if(!hero||account.status!=='member'||!permitted||permitted!==account.uid||moderation.banned){
    existing?.remove();return
  }
  if(existing?.nextElementSibling===hero)return;
  existing?.remove();
  if(!document.getElementById('sw-invited-style')){
    const css=document.createElement('link');
    css.id='sw-invited-style';css.rel='stylesheet';css.href=new URL('eingang.css',import.meta.url).href;
    document.head.append(css);
  }
  const card=document.createElement('section');
  card.id='sw-invited';card.className='sw-panel';
  card.innerHTML=`<div class="sw-orbit" aria-hidden="true"></div>
    <div class="sw-flight"><span class="sw-eyebrow">Für dich freigegeben</span>
    <h2>Null<span>signal</span></h2><span class="sw-note">Privat · 4–12 Plätze · mit KI-Crew</span></div>
    <a class="sw-btn2">Zur Station <span aria-hidden="true">→</span></a>`;
  Promise.all([import('./einsatz/crew.js'),import('./einsatz/cosmos.js')]).then(([{character},{planet}])=>{
    if(!card.isConnected||permitted!==account.uid)return;
    card.querySelector('.sw-orbit').innerHTML=planet+character('#1dd9e8',0,119,'wave','sw-flight-a')+
      character('#ff4c45',2,115,'jump','sw-flight-b');
  }).catch(()=>{});
  const local=/^(127\.0\.0\.1|localhost)$/.test(location.hostname)&&new URLSearchParams(location.search).has('emu');
  card.querySelector('a').href='portal/privat.html'+(local?'?emu':'');
  hero.before(card);
}
export function followInvitation(){
  if(started)return;
  started=true;
  async function sync(){
    const uid=account.status==='member'&&!moderation.banned?account.uid:'';
    if(uid===watched)return;
    stop();watched=uid;permitted='';paintInvitation();
    if(!uid)return;
    const c=await boot();
    if(!c||watched!==uid||c.auth.currentUser?.uid!==uid)return;
    stop=c.F.onSnapshot(c.F.doc(c.fs,'nsAccess',uid),{includeMetadataChanges:true},snap=>{
      if(watched!==uid)return;
      permitted=fresh(snap)&&snap.data()?.enabled===true?uid:'';
      paintInvitation();
    },()=>{if(watched===uid){permitted='';paintInvitation()}});
  }
  account.on(sync);moderation.on(sync);sync();
}

export function invitationPanel(root,players,mods,ask,toast){
  if(!root||account.admin!==true||account.status!=='member')return;
  root.innerHTML=`<details class="sw-panel sw-adetails"><summary>Private Freigaben · Nullsignal</summary>
    <div class="sw-form"><p class="sw-note">Nur bestätigte Konten. Auch das eigene Konto braucht eine Freigabe. Ein Widerruf trennt die Verbindung. Für die Kopplung des Hosts braucht es ausserdem Adminrechte.</p>
    <label class="sw-field"><span>Konto und eindeutiges ID-Ende</span><select data-account></select></label>
    <div class="sw-row"><button data-grant type="button" class="sw-btn2" disabled>Prüfen …</button><span class="sw-note" role="status"></span></div></div></details>`;
  const details=root.querySelector('details'),sel=root.querySelector('select'),button=root.querySelector('[data-grant]'),hint=root.querySelector('[role=status]');
  const owner=account.uid;
  let grants=new Map(),loading=false;
  const available=new Map([[owner,'Mein Konto']]);
  for(const p of players)if(p.k==='m'&&p.uid!==owner)available.set(p.uid,p.n||p.o||'Ohne Namen');
  const alive=()=>root.isConnected&&account.admin===true&&account.uid===owner;
  function show(){
    const uid=sel.value,ban=mods.get(uid),want=!grants.has(uid);
    const blocked=!!(ban?.banPerm||ban?.banUntil>Date.now());
    button.textContent=want?'Freigeben':'Zugang entziehen';
    button.disabled=loading||!uid||want&&(!available.has(uid)||blocked);
    button.classList.toggle('sw-danger',!want);
    hint.textContent=blocked?'Konto gesperrt':want?'Kein Zugang':'Zugang freigegeben';
  }
  async function read(){
    if(loading||!alive())return;
    loading=true;button.disabled=true;hint.textContent='Freigaben werden geprüft …';
    try{
      const c=await boot();
      const all=await c.F.getDocsFromServer(c.F.collection(c.fs,'nsAccess'));
      if(!alive())return;
      grants=new Map(all.docs.map(d=>[d.id,d.data().grant]));
      const prev=sel.value;
      sel.replaceChildren();
      const values=new Map(available);
      for(const id of grants.keys())if(!values.has(id))values.set(id,'Ausserhalb der Liste');
      for(const [id,name] of values){
        const opt=new Option(`${grants.has(id)?'✓ ':''}${name} · …${id.slice(-8)}`,id);sel.add(opt);
      }
      if(values.has(prev))sel.value=prev;
      loading=false;show();
    }catch{
      loading=false;button.disabled=true;button.textContent='Nicht verfügbar';
      hint.textContent='Freigaben konnten nicht geladen werden. Regeln und Verbindung prüfen.';
    }
  }
  sel.onchange=show;
  details.ontoggle=()=>{if(details.open)read()};
  button.onclick=async()=>{
    if(!alive()||button.disabled)return;
    const uid=sel.value,was=grants.get(uid),name=available.get(uid)||'Dieses Konto';
    const confirmed=await ask({title:was?'Freigabe entziehen?':'Zugang freigeben?',
      text:`${name} (…${uid.slice(-8)}) ${was?'verliert den Zugang zur Station.':'darf das private Spiel sehen und ihm beitreten.'}`,
      ok:was?'Entziehen':'Freigeben',danger:!!was});
    if(!confirmed||!alive())return;
    button.disabled=true;hint.textContent='Wird gespeichert …';
    try{
      const {F,fs}=await boot();
      const doc=F.doc(fs,'nsAccess',uid);
      await F.runTransaction(fs,async tx=>{
        const snap=await tx.get(doc);
        if(snap.data()?.grant!==was)throw Error('changed');
        if(was){
          tx.delete(doc);
          for(const col of ['nsAnswers','nsOffers','nsProof','nsHostProof'])tx.delete(F.doc(fs,col,uid));
        }else tx.set(doc,{enabled:true,at:F.serverTimestamp(),grant:code()});
      });
      toast(was?'Freigabe entzogen.':'Freigabe erteilt.');
    }catch{toast('Änderung nicht gespeichert. Die Liste wird neu geladen.')}
    await read();
  };
}
