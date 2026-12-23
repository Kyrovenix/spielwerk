import {clamp,toast} from './ui.js?v=26';
import {Score,mixer,move,HEADROOM} from './score.js?v=26';
const defaults={music:20,sfx:46,people:86,bots:78,captions:true,ptt:'ShiftRight',zoom:100};
function load(){
  let stored={};
  try{stored=JSON.parse(localStorage.getItem('ns-prefs-1'))||{}}catch{}
  return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,typeof stored[k]===typeof v?
      typeof v==='number'?clamp(stored[k],k==='zoom'?70:0,k==='zoom'?145:100):stored[k]:v]));
}
export const preferences=load();
export const keyLabel=k=>({ShiftRight:'Umschalt rechts',ShiftLeft:'Umschalt links',Space:'Leertaste',AltRight:'Alt rechts',ControlRight:'Strg rechts',ControlLeft:'Strg links'})[k]||k.replace(/^Key/,'');
function decode(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
function encode(a){
  const x=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);
  return btoa(String.fromCharCode(...x))
}
const stops=stream=>stream?.getTracks().forEach(t=>t.stop());
export class Sound{
  constructor(sender,path,update){
    this.send=sender;this.path=path;this.update=update;
    this.prefs=preferences;this.score=new Score(path);this.score.prepare();
    this.ctx=null;this.outputs={};this.active=new Set();
    this.epoch=0;this.lastHuman=0;this.mic=null;
    this.blocked=false;this.waiting=new Map();
    this.life=new AbortController();
    const options={signal:this.life.signal};
    this.visibility=()=>{
      this.score.quiet('hidden',document.hidden);
      if(document.hidden){this.stop(true);this.cut()}
    };
    addEventListener('pagehide',()=>{this.stop(true);this.cut();this.score.quiet('hidden',true)},options);
    document.addEventListener('visibilitychange',this.visibility,options);
    addEventListener('pageshow',this.visibility,options);
    this.visibility()
  }
  set phase(value){this.score.setPhase(value)}
  get phase(){return this.score.phase}
  wake(){
    if(!window.AudioContext||this.score.dead)return;
    if(!this.ctx){
      try{
        this.ctx=new AudioContext({latencyHint:'interactive'});
        this.mix=mixer(this.ctx,this.prefs);
        this.outputs=this.mix.outputs;
        for(const id of ['sfx','music'])if(!this.prefs[id])this.score.level(id,true);
        this.mix.out.gain.value=this.score.mute?0:HEADROOM;
        this.score.attach(this.ctx,this.outputs)
      }catch{this.ctx?.close().catch(()=>{});this.ctx=null;return}
    }
    if(this.ctx.state==='suspended'||this.ctx.state==='interrupted')this.ctx.resume().catch(()=>{});
  }
  mute(value){
    if(value)this.cut();
    this.score.quiet('mute',value);
    if(!value)this.wake();
    if(this.mix)move(this.mix.out.gain,value?0:HEADROOM,this.ctx.currentTime,.009)
  }
  set(k,v){
    this.prefs[k]=v;
    if(this.outputs[k])move(this.outputs[k].gain,v/100,this.ctx.currentTime,.025);
    if(k==='sfx'||k==='music')this.score.level(k,!v);
    if(k==='bots'||k==='people')this.duck();
    try{localStorage.setItem('ns-prefs-1',JSON.stringify(this.prefs))}catch{}
  }
  fx(name,options){return this.score.fx(name,options)}
  duck(){
    if(!this.ctx)return;
    const acting=!!this.mic?.started||Array.from(this.active).some(node=>this.prefs[node.channel]>0);
    if(this.ducked===acting)return;
    this.ducked=acting;
    const t=this.ctx.currentTime;
    for(const [key,ratio] of [['sfx',.41],['music',.24]]){
      move(this.mix.duck[key].gain,acting?ratio:1,t,acting?.009:.138)
    }
  }
  mark(id,now=performance.now()){
    this.waiting.set(id,now);
    for(const [k,v] of this.waiting)if(now-v>25000)this.waiting.delete(k)
  }
  cut(){
    this.epoch++;
    this.lastHuman=0;
    for(const node of this.active)try{node.stop()}catch{}
    this.active.clear();this.duck()
  }
  play(buffer,group,speed=1){
    const ctx=this.ctx;
    const node=ctx.createBufferSource();
    node.buffer=buffer;node.playbackRate.value=speed;
    node.connect(this.outputs[group]);
    const at=group==='people'?Math.max(ctx.currentTime+.018,this.lastHuman):ctx.currentTime+.014;
    node.channel=group;this.active.add(node);this.duck();
    node.onended=()=>{this.active.delete(node);node.disconnect();this.duck()};
    node.start(at);
    if(group==='people')this.lastHuman=at+buffer.duration;
    return at-ctx.currentTime
  }
  async hear(m){
    if(this.score.mute||this.score.hidden||this.phase!=='talk')return;
    if(!this.ctx||this.ctx.state!=='running'){
      if(!this.blocked){toast('Für Ton einmal ins Spiel klicken.');this.blocked=true}return
    }
    let version=this.epoch;
    try{
      if(m.type==='pcm'){
        const a=new Int16Array(decode(m.chunk).buffer);
        const buf=this.ctx.createBuffer(1,a.length,16000),x=buf.getChannelData(0);
        for(let i=0;i<a.length;i++)x[i]=a[i]/32768;
        this.play(buf,'people');return
      }
      const buf=await this.ctx.decodeAudioData(decode(m.data).buffer);
      if(version!==this.epoch||this.phase!=='talk')return;
      const delay=this.play(buf,'bots',m.pitch||1);
      if(m.for&&this.waiting.has(m.for)){
        const elapsed=(performance.now()-this.waiting.get(m.for))/1000+delay;
        this.waiting.delete(m.for);
        if(elapsed<30&&this.prefs.bots>0)this.send({type:'heard',id:m.id,elapsed})
      }
    }catch{toast('Sprachausgabe nicht lesbar. Untertitel bleiben verfügbar.',true)}
  }
  async start(allowed){
    if(!allowed||this.mic)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.AudioWorkletNode){toast('Mikrofon braucht HTTPS oder localhost und einen aktuellen Browser.',true);return}
    this.wake();
    const m=this.mic={stream:null,key:null,seq:0,released:false,state:'Anfrage',queued:[]};
    this.update();
    try{
      m.stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(m!==this.mic||m.released){stops(m.stream);return}
      m.ctx=new AudioContext({sampleRate:16000});
      await m.ctx.audioWorklet.addModule(this.path+'capture.js?v=26');
      if(m!==this.mic||m.released){stops(m.stream);await m.ctx.close().catch(()=>{});return}
      m.source=m.ctx.createMediaStreamSource(m.stream);
      m.node=new AudioWorkletNode(m.ctx,'ns-push',{numberOfOutputs:1,outputChannelCount:[1]});
      m.node.port.onmessage=({data})=>{
        if(m!==this.mic)return;
        if(data==='end'){m.ended=true;this.finish();return}
        if(m.released&&!m.endAt)return;
        const chunk=encode(data);
        if(m.key)this.send({type:'pcm',seq:m.seq++,id:m.key,chunk});
        else if(m.queued.length<16)m.queued.push(chunk)
      };
      this.cut();m.source.connect(m.node);m.node.connect(m.ctx.destination);
      m.state='Verbinden';
      m.started=true;this.duck();
      this.send({type:'ptt'});
      m.limit=setTimeout(()=>this.stop(false),21000);
      m.handshake=setTimeout(()=>{if(m===this.mic&&!m.key)this.stop(true)},2500);
      this.update();
    }catch(e){
      if(m===this.mic){this.stop(true);toast(e.name==='NotAllowedError'?'Kein Mikrofonzugriff. Browserfreigabe prüfen.':'Das Eingabegerät ist nicht verfügbar.',true)}
    }
  }
  grant(key){
    const m=this.mic;
    if(!m||!m.started){this.send({type:'pttCancel',id:key});return}
    clearTimeout(m.handshake);
    m.key=key;m.state='Du sprichst';if(!m.released)this.fx('radioOn');
    for(const chunk of m.queued)this.send({type:'pcm',seq:m.seq++,id:key,chunk});
    m.queued=[];
    this.finish();this.update()
  }
  finish(){
    const m=this.mic;
    if(!m?.key||!m.ended)return;
    this.mark(m.key,m.endAt);
    this.send({type:'voice',id:m.key});
    this.cleanMic()
  }
  cleanMic(){
    const m=this.mic;if(!m)return;
    clearTimeout(m.limit);clearTimeout(m.handshake);clearTimeout(m.drain);
    stops(m.stream);m.node?.disconnect();m.source?.disconnect();
    if(m.ctx)m.ctx.close().catch(()=>{});
    this.mic=null;this.duck();this.update()
  }
  stop(cancel=false){
    const m=this.mic;if(!m)return;
    if(m.released&&!cancel)return;
    m.released=true;
    stops(m.stream);
    if(cancel||!m.started){
      if(m.key)this.send({type:'pttCancel',id:m.key});
      this.cleanMic();return
    }
    m.endAt=performance.now();m.state='Erkennung';
    if(m.key)this.fx('radioOff');
    m.node.port.postMessage('stop');
    m.drain=setTimeout(()=>{if(m===this.mic){m.ended=true;this.finish()}},220);
    this.update()
  }
  dispose(){this.stop(true);this.cut();this.life.abort();this.score.close();this.ctx?.close().catch(()=>{})}
}
