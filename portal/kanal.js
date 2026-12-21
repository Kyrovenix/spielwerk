// Sitzungssignale in Firestore, Spielframes ausschliesslich im geordneten Datenkanal.
import {code} from './einladung.js';
import {seat} from './sitz.js';
export const valid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
export const current=s=>!s.metadata.hasPendingWrites&&!s.metadata.fromCache;
export const online=x=>valid(x?.session)&&Number.isFinite(x.at?.toMillis?.())&&Math.abs(Date.now()-x.at.toMillis())<90000;
export const ref=(c,collection,id)=>c.F.doc(c.fs,collection,id);
export const stamp=(c,data)=>({...data,at:c.F.serverTimestamp()});
export const sendDoc=(c,k,id,data)=>c.F.setDoc(ref(c,k,id),stamp(c,data));
export function observe(c,k,id,onValue,onFail){
  return c.F.onSnapshot(ref(c,k,id),{includeMetadataChanges:true},s=>{
    if(current(s))onValue(s.data());
  },onFail);
}
export function rtc(wan){
  return new RTCPeerConnection({iceServers:wan?[{urls:'stun:stun.l.google.com:19302'}]:[],bundlePolicy:'max-bundle'});
}
export async function localSDP(pc,description){
  await pc.setLocalDescription(description);
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
    const finish=()=>{pc.removeEventListener('icegatheringstatechange',on);clearTimeout(t);resolve()};
    const on=()=>{if(pc.iceGatheringState==='complete'||pc.signalingState==='closed')finish()};
    const t=setTimeout(finish,6000);
    pc.addEventListener('icegatheringstatechange',on);
    on();
  });
  if(pc.signalingState==='closed'||!pc.localDescription)throw Error('Kanal geschlossen.');
  return pc.localDescription.sdp;
}
export function wire(channel,onOpen,onMessage,onClose,maxBytes){
  // Ein Datenkanal erhält nur Nachrichten für genau einen Sitz. Geordnete
  // Blöcke verhindern die Überschreitung der SCTP-Grössen bei Sprachpaketen.
  channel.binaryType='arraybuffer';
  const utf=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
  let buffer=[],bytes=0,sendQueue=[],queued=0,closed=false;
  const close=()=>{
    if(closed)return;
    closed=true;buffer=[];sendQueue=[];
    try{channel.close()}catch{}
    onClose();
  };
  channel.onclose=channel.onerror=close;
  channel.onopen=onOpen;
  channel.onmessage=e=>{
    try{
      if(!(e.data instanceof ArrayBuffer))return close();
      const part=new Uint8Array(e.data);
      if(part.length<2||part.length>12001||part[0]>1||buffer.length>=210)return close();
      bytes+=part.length-1;
      if(bytes>maxBytes)return close();
      buffer.push(part.subarray(1));
      if(part[0]===1){
        const data=new Uint8Array(bytes);
        let i=0;for(const p of buffer){data.set(p,i);i+=p.length}
        bytes=0;buffer=[];
        const obj=JSON.parse(decoder.decode(data));
        if(!obj||typeof obj!=='object'||Array.isArray(obj))return close();
        const result=onMessage(obj);
        result?.catch?.(close);
      }
    }catch{close()}
  };
  function flush(){
    if(closed||channel.readyState!=='open')return;
    try{
      while(sendQueue.length&&channel.bufferedAmount<240000){
        const part=sendQueue.shift();queued-=part.byteLength;channel.send(part);
      }
    }catch{close()}
  }
  channel.bufferedAmountLowThreshold=64000;
  channel.onbufferedamountlow=flush;
  return {close,send(obj){
    if(closed||channel.readyState!=='open')return;
    const data=utf.encode(JSON.stringify(obj));
    if(queued+data.length>2600000)return close();
    for(let i=0;i<data.length;i+=12000){
      const end=Math.min(i+12000,data.length),part=new Uint8Array(end-i+1);
      part[0]=Number(end===data.length);part.set(data.subarray(i,end),1);
      sendQueue.push(part);queued+=part.length;
    }
    flush();
  }};
}

export function remoteClient(c,user,grant,admin=false){
  return (onMessage,onLost,onProgress=()=>{})=>{
    const link=code(),uid=user.uid;
    let keys,read=Promise.resolve(),writes=Promise.resolve();
    let stop=()=>{},unwatch=()=>{},pc,wireline,session,ready=false,closed=false,submitted=false,proofTimer,answered=false;
    let deadline,stage='Spielwerk kontaktieren',advice='Spielwerk antwortet nicht. Prüfe deine Internetverbindung.';
    function progress(title,detail,ms,reason){
      if(closed||ready)return;
      clearTimeout(deadline);stage=title;advice=reason;
      onProgress(title,detail);
      deadline=setTimeout(()=>fail(reason,false),ms);
    }
    function close(){
      if(closed)return;
      closed=true;clearTimeout(deadline);clearInterval(proofTimer);stop();unwatch();
      wireline?.close();pc?.close();
    }
    function fail(reason,automatic=ready,title){
      if(closed)return;
      close();
      onLost(reason||(ready?'Dein Platz bleibt beim Wiederverbinden reserviert.':advice),automatic,
        title||(ready?'Verbindung unterbrochen':stage));
    }
    async function prove(challenge,station){
      if(!valid(challenge)||submitted||closed)throw Error();
      submitted=true;
      progress('Gastplatz bestätigen','Die Verbindung steht. Die Station prüft deine Freigabe.',12000,
        'Die Bestätigung deines Platzes fehlt. Die Spielleitung kann die Kopplung in der Auswertung prüfen.');
      keys=await seat(session,challenge,uid,station);
      if(closed)return;
      const renew=()=>sendDoc(c,'nsProof',uid,{session,link:challenge,grant,station,client:keys.client});
      await renew();
      if(closed)return;
      proofTimer=setInterval(()=>renew().catch(()=>fail('Freigabe nicht mehr gültig.',false)),30*60000);
      wireline.send({op:'verified'});
    }
    async function packet(m){
      if(closed)return;
      if(m.op==='prove'&&!ready&&m.session===session)return prove(m.link,m.station);
      if(m.op==='drop')return fail('Die Freigabe oder Sitzung ist abgelaufen.',false);
      if(m.op!=='data'||typeof m.payload!=='string'||!submitted)throw Error();
      const payload=await keys.open(m.payload);
      if(closed)return;
      if(!ready){
        if(payload.type!=='welcome')throw Error();
        ready=true;clearTimeout(deadline);stop();unwatch();
      }
      onMessage(payload);
    }
    async function start(){
      progress('Station suchen','Spielwerk prüft, ob die Spielleitung noch verbunden ist.',8500,advice);
      const presence=await c.F.getDocFromServer(ref(c,'nsPresence','current'));
      if(closed)return;
      const active=presence.data();
      if(!online(active))return fail('Warte, bis die Spielleitung ihr Spielmenü sieht. Versuche es dann erneut.',false,'Host offline');
      session=active.session;
      if(admin){
        const own=await c.F.getDocFromServer(ref(c,'nsHostProof',uid)).catch(err=>{
          if(err.code!=='permission-denied')throw err;
        });
        if(closed)return;
        if(own?.data()?.session===session)return fail('Wechsle in den gekoppelten Tab. Ist er geschlossen, kopple deinen PC erneut über die lokale Auswertung.',false,'Du leitest die Partie');
      }
      unwatch=observe(c,'nsPresence','current',d=>{
        if(!ready&&d?.session!==session)fail(d?'Der Host wurde neu gekoppelt. Du kannst dich jetzt erneut verbinden.':
          'Die Kopplung wurde getrennt. Warte, bis die Spielleitung wieder im Spielmenü ist.',false,d?'Station neu gestartet':'Host getrennt');
      },()=>fail('Spielwerk kann die Sitzung nicht mehr bestätigen.',false));
      if(!globalThis.RTCPeerConnection)return fail('Dieser Browser unterstützt keine direkte Verbindung. Öffne Spielwerk in einem aktuellen Browser.',false,'WebRTC fehlt');
      const hint=active.wan?'Die Station antwortet, aber die Geräte erreichen sich nicht direkt. Versucht es zum Vergleich im selben WLAN.':
        'Die Station antwortet im lokalen Modus. Nutzt dasselbe WLAN oder koppelt den Host mit der Internetoption neu.';
      progress('Direktverbindung vorbereiten',active.wan?'Dein Browser sucht einen Weg über das Internet.':'Dein Browser sucht im lokalen Netz.',8500,
        'Der Browser konnte die Verbindung nicht vorbereiten. Prüfe, ob WebRTC verfügbar ist.');
      pc=rtc(active.wan);
      pc.onconnectionstatechange=()=>{if(['closed','failed'].includes(pc.connectionState))fail()};
      const dc=pc.createDataChannel('station',{ordered:true});
      wireline=wire(dc,()=>progress('Station erreicht','Dein Gastplatz wird angefordert.',8000,
        'Die Station konnte keinen Gastplatz öffnen. Die Spielleitung sollte die Kopplung prüfen.'),
        m=>(read=read.then(()=>packet(m))),()=>fail(),2300000);
      const sdp=await localSDP(pc,await pc.createOffer());
      if(closed)return;
      progress('Kontakt zur Spielleitung','Warte auf eine Antwort aus dem Host-Tab …',11000,
        'Der Host-Tab antwortet nicht. Die Spielleitung muss das Spielmenü geöffnet haben. Danach kannst du es erneut versuchen.');
      stop=observe(c,'nsAnswers',uid,data=>{
        if(closed||answered||!data||data.link!==link||data.grant!==grant||data.session!==session)return;
        answered=true;
        progress('Host hat geantwortet','Die Geräte verbinden sich direkt …',11500,hint);
        pc.setRemoteDescription({type:'answer',sdp:data.sdp}).catch(()=>fail('Verbindungsangebot ungültig.',false));
      },()=>fail('Anmeldung abgelaufen.',false));
      await sendDoc(c,'nsOffers',uid,{session,grant,link,sdp});
    }
    start().catch(()=>fail('Spielwerk konnte die Gastanfrage nicht abschliessen. Bitte prüfe den Zugang und den Hoststatus.',false));
    return {close,send:m=>{
      if(ready&&!closed)writes=writes.then(async()=>{
        const payload=await keys.seal(m);
        if(!closed)wireline.send({op:'input',payload});
      }).catch(()=>fail());
    }};
  };
}
