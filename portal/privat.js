import {boot,account,moderation} from '../shared/backend.js';
import {current,online,ref,remoteClient} from './kanal.js?v=22';

const el=id=>document.getElementById(id);
const local=/^(127\.0\.0\.1|localhost)$/.test(location.hostname)&&new URLSearchParams(location.search).has('emu');
const back=local?'../?emu':'../';
const leave=()=>location.replace(back);
const notices=new Map([
  ['socket','Die Verbindung zum lokalen Host wurde unterbrochen. Lass das schwarze Fenster offen und kopple erneut.'],
  ['replaced','Ein anderer Spieltab hat die Station übernommen oder geschlossen. Verwende den aktiven Tab oder kopple erneut.'],
  ['presence','Spielwerk konnte die aktuelle Station nicht bestätigen. Prüfe deine Internetverbindung und die eigene Freigabe.'],
  ['offers','Spielwerk kann keine Gastanfragen empfangen. Prüfe die Adminfreigabe und die Firestore-Regeln für die Station.'],
  ['refresh','Der Hoststatus konnte nicht erneuert werden. Prüfe, ob Spielwerk noch verbunden ist.'],
  ['account','Spielwerk konnte die Anmeldung nicht erneuern. Bitte melde dich erneut an.'],
  ['message','Der lokale Host und die Spielseite konnten keine Spieldaten austauschen. Lade die Seite neu.'],
  ['module','Der Browser konnte das Spiel nicht laden. Lade die Seite mit Strg+F5 neu, bevor du erneut koppelst.']
]);
el('return').href=back;
function unavailable(){
  el('title').textContent='Spielwerk';
  el('status').textContent='Für dieses Konto ist hier nichts verfügbar.';
  el('invitation').replaceChildren();
}
async function main(){
  if(window!==window.top)return unavailable();
  const c=await boot(),user=c?.auth.currentUser;
  if(!c||!user||user.isAnonymous||!user.emailVerified||account.status!=='member')return unavailable();
  const {F,fs}=c,uid=user.uid,access=ref(c,'nsAccess',uid);
  const allowed=await F.getDocFromServer(access);
  if(!allowed.exists()||!current(allowed)||allowed.data().enabled!==true||moderation.banned||account.uid!==uid)return unavailable();
  const grant=allowed.data().grant;
  const owner=await F.getDocFromServer(F.doc(fs,'admins',uid));
  const admin=owner.exists()&&current(owner);
  let going=false,active=false,last=null,localHost=null;
  function exit(){
    if(going)return;
    going=true;
    localHost?.close();
    document.body.replaceChildren();
    leave();
  }
  if(account.uid!==uid)return exit();
  F.onSnapshot(access,{includeMetadataChanges:true},d=>{
    if((current(d)&&(!d.exists()||d.data().grant!==grant||d.data().enabled!==true))||
       d.metadata.hasPendingWrites&&!d.exists())exit();
  },exit);
  account.on(()=>{if(uid!==account.uid||account.status!=='member')exit()});
  moderation.on(()=>{if(moderation.banned)exit()});
  const {portrait}=await import('./einsatz/crew.js?v=26');
  if(going)return;
  document.title='Nullsignal · Spielwerk';
  el('title').insertAdjacentHTML('beforebegin',`<div class="crew-badge">${portrait('#1dd9e8',0,82)}${portrait('#ff4c45',1,68)}</div>`);
  el('title').textContent='Nullsignal';
  el('status').textContent='Host wird gesucht …';
  el('invitation').innerHTML=`<section id="visit" hidden>
    <button type="button" id="enter" disabled>Als Gast beitreten</button>
    <p>Das Spiel läuft auf dem PC der Spielleitung. Die Verbindung kann beiden Geräten Netzwerkadressen zeigen.</p>
    <small id="mode"></small>
  </section>
  ${admin?`<details id="connect-local">
    <summary>Diesen PC koppeln</summary>
    <form id="couple">
      <p>Öffne auf diesem PC die lokale Auswertung und wähle <b>Portal koppeln → Code kopieren</b>.</p>
      <label>Einmalcode vom Host-PC<input id="secret" type="password" autocomplete="off" required maxlength="32" minlength="32" spellcheck="false" placeholder="32 Zeichen"></label>
      <label><input id="wan" type="checkbox"> Mein Freund spielt in einem anderen Netzwerk</label>
      <small>Mit Häkchen fragen die Browser den STUN-Dienst von Google nach ihrer öffentlichen Netzwerkadresse. Ohne Häkchen bleibt der Verbindungsversuch im lokalen Netz. Beide Geräte können Netzwerkadressen voneinander sehen.</small>
      <button id="link" type="submit">Host verbinden und spielen</button>
    </form>
  </details>`:''}
  <p role="alert" id="problem"></p>`;
  const panel=el('connect-local'),visit=el('visit'),button=el('enter'),status=el('status'),problem=el('problem');
  const here=location.pathname+location.search;
  let busy=false,own='',checking='',lookupFailed=false,offline=false;
  function showStatus(){
    if(active||going||busy)return;
    const live=online(last),mine=live&&own===last.session;
    const pairing=panel?.open===true;
    const verifying=admin&&live&&(checking===last.session||lookupFailed);
    visit.hidden=pairing||mine||verifying;
    button.disabled=visit.hidden||!live;
    if(pairing){
      status.textContent='Host einrichten · Nach dem Verbinden öffnet sich das Spiel hier automatisch.';
    }else if(mine){
      status.textContent='Dieses Konto ist die Spielleitung. Wechsle zum gekoppelten Tab. Ist er geschlossen, fordere in der lokalen Auswertung einen neuen Code an und kopple diesen PC erneut.';
    }else if(verifying){
      status.textContent=lookupFailed?'Hoststatus vorübergehend nicht verfügbar. Bitte die Seite neu laden.':'Spielleitung wird geprüft …';
    }else if(offline){
      status.textContent='Spielwerk kann den Hoststatus gerade nicht abrufen. Prüfe die Verbindung und lade die Seite neu.';
    }else if(!live){
      status.textContent=admin?'Host offline · Starte die Testversion und kopple diesen PC.':'Host offline · Warte, bis die Spielleitung das Spiel geöffnet hat.';
    }else{
      status.textContent='Host online · Dein Zugang ist freigeschaltet.';
    }
    el('mode').textContent=live?(last.wan?'Internetmodus · Für die Verbindung fragt dein Browser den STUN-Dienst von Google nach seiner Netzwerkadresse.':'Lokaler Modus · Du musst den Host im selben Netzwerk erreichen können.'):'Diese Anzeige aktualisiert sich automatisch.';
  }
  let seen='';
  async function checkOwner(session){
    if(!admin||!session||seen===session||checking===session)return;
    checking=session;lookupFailed=false;
    showStatus();
    try{
      const proof=await F.getDocFromServer(ref(c,'nsHostProof',uid));
      if(checking!==session||going)return;
      if(current(proof)&&proof.data()?.session===session&&proof.data()?.grant===grant)own=session;
    }catch(err){
      // Ohne eigenen aktiven Hostnachweis verweigern die Regeln das Lesen.
      if(checking===session&&err.code!=='permission-denied')lookupFailed=true;
    }finally{
      if(checking===session){seen=session;checking='';showStatus()}
    }
  }
  if(admin){
    const reason=location.hash.split('-')[1]||'socket';
    const lost=location.hash==='#getrennt'||location.hash.startsWith('#getrennt-');
    panel.open=location.hash==='#koppeln'||lost;
    if(lost)problem.textContent=notices.get(reason)||notices.get('socket');
    panel.addEventListener('toggle',()=>{
      if(active||going)return;
      history.replaceState(null,'',here+(panel.open?'#koppeln':''));
      if(!panel.open){el('secret').value='';problem.textContent=''}
      watchStatus();showStatus();
    });
    panel.querySelector('summary').addEventListener('click',e=>{if(busy)e.preventDefault()});
    addEventListener('hashchange',()=>{
      if(active||busy||going||location.hash!=='#koppeln')return;
      panel.open=true;
      showStatus();
      el('secret').focus({preventScroll:true});
    });
    if(panel.open)el('secret').focus({preventScroll:true});
  }
  let unsubscribe=null;
  function stop(){unsubscribe?.();unsubscribe=null}
  function watchStatus(){
    if(panel?.open||active||going){stop();last=null;return}
    if(unsubscribe)return;
    unsubscribe=F.onSnapshot(ref(c,'nsPresence','current'),{includeMetadataChanges:true},d=>{
      if(current(d)){last=d.data();offline=false}
      else if(!d.metadata.hasPendingWrites){last=null;offline=true}
      if(online(last))checkOwner(last.session);
      showStatus();
    },()=>{last=null;offline=true;showStatus()});
  }
  watchStatus();
  const timer=setInterval(showStatus,2500);
  function lock(message){
    busy=true;button.disabled=true;problem.textContent='';
    if(panel)for(const control of el('couple').elements)control.disabled=true;
    status.textContent=message;
  }
  function unlock(message){
    if(going||active)return;
    busy=false;
    if(panel)for(const control of el('couple').elements)control.disabled=false;
    problem.textContent=message;
    showStatus();
  }
  async function enter(connect){
    if(going||active)return;
    status.textContent='Freigabe bestätigt · Das Spiel wird geladen …';
    const [check,client]=await Promise.all([F.getDocFromServer(access),import('./einsatz/client.js?v=26')]);
    if(!current(check)||check.data()?.grant!==grant||check.data()?.enabled!==true||account.uid!==uid||moderation.banned)return exit();
    if(going||active)return;
    active=true;stop();clearInterval(timer);
    let alias='';
    try{alias=JSON.parse(localStorage.getItem('spielwerk.profile')||'{}').name||''}catch{}
    client.open({lab:false,assets:new URL('./einsatz/',import.meta.url).href,connect,alias:typeof alias==='string'?alias:'',leave:exit});
  }
  button.onclick=()=>{
    if(active||going||busy||button.disabled||panel?.open||!online(last)||own===last.session)return;
    lock('Gastzugang wird geprüft …');
    enter(remoteClient(c,user,grant,admin)).catch(()=>unlock('Das Spiel konnte nicht geladen werden. Bitte nochmals versuchen.'));
  };
  if(admin)el('couple').onsubmit=async e=>{
    e.preventDefault();
    if(active||going||busy||!panel.open)return;
    stop();
    const key=el('secret').value.trim(),wan=el('wan').checked;
    el('secret').value='';
    lock('Verbindung zum Host auf diesem PC wird geöffnet …');
    const progress=message=>{if(busy&&!going&&!active)status.textContent=message};
    const disconnected=cause=>{
      if(going)return;
      going=true;
      history.replaceState(null,'',here+'#getrennt-'+(notices.has(cause)?cause:'socket'));
      location.reload();
    };
    try{
      const {couple}=await import('./kopplung.js?v=23');
      if(going)return;
      localHost=await couple(c,user,grant,key,wan,disconnected,progress);
      if(going){localHost.close();return}
      await enter(localHost.connect);
    }catch(err){
      if(localHost){localHost.close('module');return}
      unlock(err.message||'Kopplung fehlgeschlagen. Bitte den lokalen Host prüfen.');
    }
  };
  showStatus();
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}
main().catch(()=>{if(el('title'))unavailable();else leave()});
