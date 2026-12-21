// Diese Datei läuft ausschliesslich im Tab des freigegebenen Admin-Kontos am Host-PC.
import {code} from './einladung.js';
import {current,valid,ref,online,observe,rtc,sendDoc,stamp,localSDP,wire} from './kanal.js?v=22';

const utf=new TextEncoder();
async function sign(secret,data){
  const key=await crypto.subtle.importKey('raw',utf.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const out=await crypto.subtle.sign('HMAC',key,utf.encode(data));
  return Array.from(new Uint8Array(out),x=>x.toString(16).padStart(2,'0')).join('');
}

export async function couple(c,user,grant,password,wan,onDisconnect,progress=()=>{}){
  if(!/^[A-Za-z0-9_-]{32}$/.test(password))throw Error('Den 32-stelligen Einmalcode der lokalen Auswertung eingeben.');
  const uid=user.uid,nonce=code(),peers=new Map(),offers=new Map(),dispose=[];
  const ws=new WebSocket('ws://127.0.0.1:8794/relay');
  let phase='hello',session,hostLink,active=false,closed=false,hiding=false,ok,reject;
  const started=new Promise((res,rej)=>{ok=res;reject=rej});
  const timeout=setTimeout(()=>finish('Kopplung hat zu lange gedauert. Neuen Code anfordern.'),39000);
  function send(msg){
    if(!closed&&ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(msg));
  }
  function finish(msg='Host getrennt. Erneut mit der lokalen Auswertung koppeln.',cause='socket'){
    if(closed)return;
    closed=true;clearTimeout(timeout);
    for(const f of dispose)f();
    for(const channel of [...peers.values()])channel.close();
    try{ws.close()}catch{}
    if(active){
      // Eine neuere Sitzung darf vom alten Tab nicht abgemeldet werden.
      const doc=ref(c,'nsPresence','current');
      const removed=c.F.runTransaction(c.fs,async tx=>{
        const previous=await tx.get(doc);
        if(previous.data()?.session===session)tx.delete(doc);
      }).catch(()=>{});
      // Bei einer aktiven Seite das Abmelden abschliessen, bevor der Tab neu lädt.
      if(!hiding)Promise.race([removed,new Promise(resolve=>setTimeout(resolve,1400))])
        .then(()=>{if(!hiding)onDisconnect(cause)});
    }else reject(Error(msg));
    password='';
  }
  function every(ms,fn,cause){
    const timer=setInterval(()=>fn().catch(()=>finish(undefined,cause)),ms);
    dispose.push(()=>clearInterval(timer));
  }
  const live=async()=>{
    const doc=ref(c,'nsPresence','current');
    await c.F.runTransaction(c.fs,async tx=>{
      const previous=await tx.get(doc);
      if(closed)return;
      if(active&&previous.data()?.session!==session)throw Error('Wechsel der Spielleitung.');
      tx.set(doc,stamp(c,{session,wan:!!wan}));
    });
  };
  const proof=()=>sendDoc(c,'nsHostProof',uid,{session,link:hostLink,grant});
  // Ein laufender Firestore-Stream kann nach einem Schreibabschluss noch die
  // vorherige Sitzung melden. Bei Widerspruch nur den Serverstand verwenden.
  const currentSession=()=>c.F.runTransaction(c.fs,async tx=>
    (await tx.get(ref(c,'nsPresence','current'))).data()?.session);
  let checking=false,repeat=false;
  async function verifyChange(d){
    if(closed||d?.session===session)return;
    if(checking){repeat=true;return}
    checking=true;
    try{
      do{
        repeat=false;
        if(await currentSession()!==session)return finish(undefined,'replaced');
      }while(repeat&&!closed);
    }catch{finish(undefined,'presence')}
    finally{checking=false}
  }
  const peerInput=(lane,payload)=>send({op:'input',lane,payload});

  function localClient(onMessage,onLost,onProgress=()=>{}){
    const lane=code();
    onProgress('Host verbunden','Dein lokaler Platz wird geöffnet …');
    function close(){
      if(!peers.delete(lane))return;
      clearTimeout(limit);
      send({op:'close',lane});
    }
    if(closed){queueMicrotask(()=>onLost('Lokale Kopplung beendet.',false));return {send(){},close(){}}}
    const limit=setTimeout(()=>{
      close();onLost('Die lokale Auswertung konnte deinen Platz nicht bestätigen. Bitte versuche es erneut.',false,'Host verbunden');
    },10500);
    peers.set(lane,{close,receive(m){
      if(m.op==='drop'){close();onLost('Prüfe die Kopplung in der lokalen Auswertung.',false,'Lokaler Platz getrennt')}
      if(m.op==='data'){clearTimeout(limit);onMessage(JSON.parse(m.payload))}
    }});
    send({op:'open',uid,lane});
    return {send:m=>peerInput(lane,JSON.stringify(m)),close};
  }

  function clearSignals(id,link,offered=session){
    const doc=ref(c,'nsOffers',id);
    c.F.runTransaction(c.fs,async tx=>{
      // Ein alter Tab darf keine Daten eines neu gestarteten Hosts entfernen.
      const live=await tx.get(ref(c,'nsPresence','current'));
      if(live.data()?.session!==session)return;
      const s=(await tx.get(doc)).data();
      if(s?.link===link&&s?.session===offered){tx.delete(doc);tx.delete(ref(c,'nsAnswers',id))}
    }).catch(()=>{});
  }
  function clearProof(id,challenge){
    if(!challenge)return;
    const doc=ref(c,'nsProof',id);
    c.F.runTransaction(c.fs,async tx=>{
      const s=(await tx.get(doc)).data();
      if(s?.session===session&&s?.link===challenge)tx.delete(doc);
    }).catch(()=>{});
  }
  async function offer(id,m){
    if(closed||!valid(m.link)||!valid(m.grant)||!/^[A-Za-z0-9_-]{1,128}$/.test(id))return;
    if(m.session!==session||id===uid||!online(m))return clearSignals(id,m.link,m.session);
    if(offers.get(id)?.link===m.link||peers.size>=22)return;
    const lane=code(),pc=rtc(wan),stops=[];
    let conduit,challenge,opened=false,done=false,verified=false;
    const previous=offers.get(id);
    const age=setTimeout(()=>{if(!verified)close()},28000);
    function close(){
      if(done)return;
      done=true;clearTimeout(age);
      stops.forEach(fn=>fn());
      if(offers.get(id)?.lane===lane)offers.delete(id);
      if(peers.delete(lane)&&opened)send({op:'close',lane});
      conduit?.close();pc.close();
      if(!verified)clearSignals(id,m.link);
      if(challenge)clearProof(id,challenge);
    }
    // Eine frische Erlaubnis oder eine Sperre entwertet auch einen offenen Kanal.
    function watch(){
      stops.push(observe(c,'nsAccess',id,d=>{if(d?.grant!==m.grant)close()},close));
      stops.push(observe(c,'mod',id,d=>{if(d?.bp||d?.bu?.toMillis?.()>Date.now())close()},close));
    }
    offers.set(id,{link:m.link,lane,close});
    peers.set(lane,{close,receive(msg){
      if(done)return;
      if(msg.op==='drop'){conduit?.send({op:'drop'});close();return}
      if(msg.op==='prove'){
        challenge=msg.link;
        conduit?.send({op:'prove',link:msg.link,session,station:msg.station});
      }
      if(msg.op==='data'){
        if(!verified){
          verified=true;clearTimeout(age);previous?.close();clearSignals(id,m.link);watch();
        }
        conduit?.send({op:'data',payload:msg.payload});
      }
    }});
    pc.onconnectionstatechange=()=>{if(['closed','failed'].includes(pc.connectionState))close()};
    pc.ondatachannel=e=>{
      if(conduit||e.channel.label!=='station'||done){e.channel.close();return}
      const open=()=>{
        if(opened||done)return;opened=true;
        send({op:'open',lane,uid:id});
      };
      conduit=wire(e.channel,open,data=>{
        if(data.op==='verified'&&!verified){send({op:'verified',lane});return}
        if(verified&&data.op==='input'&&typeof data.payload==='string'&&data.payload.length<=19000){
          peerInput(lane,data.payload);return;
        }
        close();
      },close,20000);
      if(e.channel.readyState==='open')open();
    };
    try{
      await pc.setRemoteDescription({type:'offer',sdp:m.sdp});
      const sdp=await localSDP(pc,await pc.createAnswer());
      if(done||closed)return;
      await sendDoc(c,'nsAnswers',id,{session,link:m.link,grant:m.grant,sdp});
    }catch{close()}
  }

  async function receive(m){
    if(closed)return;
    if(phase==='hello'){
      if(m.op!=='challenge'||!valid(m.session)||!valid(m.link))throw Error();
      phase='proving';session=m.session;hostLink=m.link;
      const brief=nonce+'.'+session+'.'+hostLink;
      if(m.proof!==await sign(password,'station.'+brief))return finish('Der Code passt nicht zu diesem Host oder ist abgelaufen.');
      // Kein Firebase-ID-Token verlässt den Admin-Tab vor Prüfung des lokalen Einmalcodes.
      const mac=await sign(password,'portal.'+brief);
      password='';
      progress('Code bestätigt · Spielwerk prüft deine Hostfreigabe …');
      await proof();
      const token=await user.getIdToken();
      phase='auth';
      send({op:'auth',uid,token,proof:mac});
      return;
    }
    if(phase==='auth'&&m.op==='paired'&&m.session===session){
      phase='paired';
      progress('Lokale Kopplung bestätigt · Station wird geöffnet …');
      await live();
      if(closed)return;
      active=true;clearTimeout(timeout);
      every(27000,live,'refresh');
      every(25*60000,async()=>{send({op:'refresh',token:await user.getIdToken(true)});await proof()},'account');
      dispose.push(c.F.onSnapshot(c.F.collection(c.fs,'nsOffers'),{includeMetadataChanges:true},batch=>{
        if(!current(batch))return;
        for(const d of batch.docs)offer(d.id,d.data()).catch(()=>{});
      },()=>finish(undefined,'offers')));
      dispose.push(observe(c,'nsPresence','current',verifyChange,()=>finish(undefined,'presence')));
      ok({connect:localClient,close:cause=>finish(undefined,cause)});
      return;
    }
    if(m.op==='pulse'){send({op:'pong'});return}
    if(phase==='paired'&&valid(m.lane))peers.get(m.lane)?.receive(m);
  }
  ws.onopen=()=>{progress('Host auf diesem PC gefunden · Einmalcode wird geprüft …');send({op:'hello',nonce})};
  ws.onmessage=e=>{try{receive(JSON.parse(e.data)).catch(()=>finish('Freigabe, Adminrolle oder lokale Kopplung ungültig.','message'))}catch{finish(undefined,'message')}};
  ws.onerror=()=>finish('Der Browser erreicht den Host auf diesem PC nicht. Lass das schwarze Fenster offen, erlaube Spielwerk bei Nachfrage den lokalen Netzwerkzugriff und kopiere einen neuen Code.');
  ws.onclose=()=>finish(active?undefined:'Der Host hat die Kopplung abgelehnt. Zugang und Einmalcode prüfen.');
  window.addEventListener('pagehide',()=>{hiding=true;finish()},{once:true});
  return started;
}
