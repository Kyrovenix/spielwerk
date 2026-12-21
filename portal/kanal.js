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

export function remoteClient(c,user,grant){
  return (onMessage,onLost)=>{
    const link=code(),uid=user.uid;
    let keys,read=Promise.resolve(),writes=Promise.resolve();
    let stop=()=>{},pc,wireline,session,ready=false,closed=false,submitted=false,proofTimer,answered=false;
    const deadline=setTimeout(()=>fail('Keine Direktverbindung. Prüfe die Verbindung des Hosts oder versuche es mit einem anderen Netz.',false),29000);
    function close(){
      if(closed)return;
      closed=true;clearTimeout(deadline);clearInterval(proofTimer);stop();
      wireline?.close();pc?.close();
    }
    function fail(reason='Verbindung zur Station unterbrochen.',retry=true){
      if(closed)return;
      close();onLost(reason,retry);
    }
    async function prove(challenge,station){
      if(!valid(challenge)||submitted||closed)throw Error();
      submitted=true;
      keys=await seat(session,challenge,uid,station);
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
        ready=true;clearTimeout(deadline);stop();
      }
      onMessage(payload);
    }
    async function start(){
      const presence=await c.F.getDocFromServer(ref(c,'nsPresence','current'));
      if(closed)return;
      const active=presence.data();
      if(!online(active))return fail('Der Host ist gerade offline.');
      session=active.session;
      pc=rtc(active.wan);
      pc.onconnectionstatechange=()=>{if(['closed','failed'].includes(pc.connectionState))fail()};
      const dc=pc.createDataChannel('station',{ordered:true});
      wireline=wire(dc,()=>{},m=>(read=read.then(()=>packet(m))),()=>fail(),2300000);
      const sdp=await localSDP(pc,await pc.createOffer());
      if(closed)return;
      stop=observe(c,'nsAnswers',uid,data=>{
        if(closed||answered||!data||data.link!==link||data.grant!==grant||data.session!==session)return;
        answered=true;
        pc.setRemoteDescription({type:'answer',sdp:data.sdp}).catch(()=>fail('Verbindungsangebot ungültig.',false));
      },()=>fail('Anmeldung abgelaufen.',false));
      await sendDoc(c,'nsOffers',uid,{session,grant,link,sdp});
    }
    start().catch(()=>fail('Kein Zugang zum Host. Bitte den Portalstatus prüfen.',false));
    return {close,send:m=>{
      if(ready&&!closed)writes=writes.then(async()=>{
        const payload=await keys.seal(m);
        if(!closed)wireline.send({op:'input',payload});
      }).catch(()=>fail());
    }};
  };
}
