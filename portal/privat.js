import {boot,account,moderation} from '../shared/backend.js';
import {current,online,ref,remoteClient} from './kanal.js';

const el=id=>document.getElementById(id);
const local=/^(127\.0\.0\.1|localhost)$/.test(location.hostname)&&new URLSearchParams(location.search).has('emu');
const back=local?'../?emu':'../';
const leave=()=>location.replace(back);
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
  const {portrait}=await import('./einsatz/crew.js');
  if(going)return;
  document.title='Nullsignal · Spielwerk';
  el('title').insertAdjacentHTML('beforebegin',`<div class="crew-badge">${portrait('#1dd9e8',0,82)}${portrait('#ff4c45',1,68)}</div>`);
  el('title').textContent='Nullsignal';
  el('status').textContent='Host wird gesucht …';
  el('invitation').innerHTML=`<button type="button" id="enter" disabled>Zur Station</button>
    <p>Das Spiel läuft auf dem PC der Spielleitung. Eine Direktverbindung kann den beteiligten Geräten Netzwerkadressen zeigen. Die Anmeldung und der Verbindungsaufbau nutzen Spielwerk.</p>
    <small id="mode"></small>
    ${admin?`<details id="connect-local">
      <summary>Diesen PC koppeln</summary>
      <form id="couple">
        <p>Nur auf dem eigenen Host-PC verwenden. Die lokale Auswertung zeigt dir einen Einmalcode. Der Zugang bleibt an dieses Tab gebunden.</p>
        <label>Einmalcode<input id="secret" type="password" autocomplete="off" required maxlength="32" minlength="32" spellcheck="false"></label>
        <label><input id="wan" type="checkbox"> Verbindungen über das Internet unterstützen</label>
        <small>Mit dieser Option fragen die Browser einen STUN-Server von Google nach ihrer öffentlichen Netzwerkadresse. Ohne die Option versuchen sie eine direkte Verbindung im lokalen Netz. Es wird kein kostenpflichtiger Relay-Dienst verwendet.</small>
        <button id="link" type="submit">Mit dem Host verbinden</button>
        <p role="alert" id="problem"></p>
      </form>
    </details>`:''}`;

  const showStatus=()=>{
    if(active||going)return;
    const live=online(last);
    el('enter').disabled=!live;
    el('status').textContent=live?'Host online · Dein Zugang ist freigeschaltet.':'Host offline · Die Station öffnet, sobald die Spielleitung diesen PC verbindet.';
    el('mode').textContent=live?(last.wan?'Internetmodus · Dein Browser fragt für den Verbindungsaufbau den STUN-Dienst von Google nach seiner Netzwerkadresse.':'Lokaler Modus · Du musst den Host im selben Netzwerk erreichen können.'):'Diese Anzeige aktualisiert sich automatisch.';
  };
  const stop=F.onSnapshot(ref(c,'nsPresence','current'),{includeMetadataChanges:true},d=>{
    if(current(d))last=d.data();
    else if(!d.metadata.hasPendingWrites)last=null;
    showStatus();
  },()=>{last=null;showStatus()});
  const timer=setInterval(showStatus,3500);
  async function enter(connect){
    if(going||active)return;
    const check=await F.getDocFromServer(access);
    if(!current(check)||check.data()?.grant!==grant||check.data()?.enabled!==true||account.uid!==uid||moderation.banned)return exit();
    const client=await import('./einsatz/client.js');
    if(going||active)return;
    active=true;stop();clearInterval(timer);
    let alias='';
    try{alias=JSON.parse(localStorage.getItem('spielwerk.profile')||'{}').name||''}catch{}
    client.open({lab:false,assets:new URL('./einsatz/',import.meta.url).href,connect,alias:typeof alias==='string'?alias:'',leave:exit});
  }
  el('enter').onclick=()=>enter(remoteClient(c,user,grant)).catch(exit);
  if(admin&&location.hash==='#koppeln'){
    el('connect-local').open=true;
    el('secret').focus();
    history.replaceState(null,'',location.pathname+location.search);
  }
  if(admin)el('couple').onsubmit=async e=>{
    e.preventDefault();
    if(active||going)return;
    const link=el('link');
    link.disabled=true;el('enter').disabled=true;
    el('problem').textContent='Lokale Kopplung wird geprüft …';
    const key=el('secret').value.trim();
    el('secret').value='';
    try{
      const {couple}=await import('./kopplung.js');
      localHost=await couple(c,user,grant,key,el('wan').checked,()=>{if(!going)location.reload()});
      await enter(localHost.connect);
    }catch(err){
      if(!going&&el('problem')){
        el('problem').textContent=err.message||'Verbindung fehlgeschlagen.';
        link.disabled=false;showStatus();
      }
    }
  };
  addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}
main().catch(()=>{if(el('title'))unavailable();else leave()});
