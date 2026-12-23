import {banks} from './score-index.js?v=25';

const locations=new Map();
for(const [id,bank] of Object.entries(banks)){
  for(const [name,cuts] of Object.entries(bank.cuts))locations.set(name,{id,cuts,loop:bank.loop});
}
const small=new Set(['key','swatch','toggle','chat','radioOn','radioOff','ready','equip','open','close']);
const steps=new Set(['ice','hold','deck']);
const varying=new Set(['ventIn','ventOut','ventHop','power','sensor','cargo','cooling','data','sample','ballot','hit']);
const important=/^(role_|alarm_|crew(?:Win|Lose)|sab(?:Win|Lose)|report$|call$|vote$|eject$|skip$|cut$|abort$)/;
const groupLimit={step:2,ui:4,effect:7,scene:3};
const bus=name=>steps.has(name)?'step':small.has(name)?'ui':important.test(name)?'scene':'effect';
const now=()=>performance.now();

// Alle Stimmen und Geräusche passieren dieselbe letzte Schutzstufe.
// Die vier Benutzerregler bleiben unabhängig von Momentabsenkung und Stummschaltung.
// Reserve für Spitzen zwischen den Abtastwerten und überlappende Stimmen.
export const HEADROOM=.765;
export function mixer(ctx,levels){
  const gain=(to,value=1)=>{
    const node=ctx.createGain();node.gain.value=value;node.connect(to);return node
  };
  const out=gain(ctx.destination,HEADROOM),safe=ctx.createDynamicsCompressor();
  safe.threshold.value=-5.5;
  safe.knee.value=5;safe.ratio.value=14;safe.attack.value=.002;safe.release.value=.135;
  safe.connect(out);
  const duck={sfx:gain(safe),music:gain(safe)};
  const outputs={};
  for(const id of ['people','bots','sfx','music'])outputs[id]=gain(duck[id]||safe,levels[id]/100);
  return {outputs,out,duck,safe}
}

export function move(param,value,t,seconds=.033){
  if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(t);
  else {const v=param.value;param.cancelScheduledValues(t);param.setValueAtTime(v,t)}
  // Ein Bus ohne aktive Quellen kann zwischen zwei Renderblöcken schlafen.
  // Auch nach einer längeren Pause muss der nächste Klang den Zielpegel haben.
  param.setTargetAtTime(value,t,seconds);
  param.setValueAtTime(value,t+seconds*5)
}

export class Score{
  constructor(path){
    this.path=path;this.loaded=new Map();this.pending=new Map();this.failed=new Map();
    this.current=new Set();this.loops=new Map();this.last=new Map();this.roll=new Map();
    this.phase='menu';this.theme='orbit';this.generation=0;this.hidden=false;this.mute=false;
    this.disabled=new Set();this.dead=false;this.alert=false;this.controllers=new Set()
  }
  attach(ctx,outputs){
    this.ctx=ctx;this.outputs=outputs;
    this.refresh()
  }
  async load(id){
    if(this.dead||!(id in banks))return;
    if(this.loaded.has(id))return this.loaded.get(id);
    if(this.pending.has(id))return this.pending.get(id);
    if((this.failed.get(id)||0)>now())return;
    const job=this.read(id).finally(()=>this.pending.delete(id));
    this.pending.set(id,job);
    return job
  }
  async read(id){
    const meta=banks[id];
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),24000);
    this.controllers.add(controller);
    try{
      const res=await fetch(this.path+meta.file+'?v='+meta.revision,{signal:controller.signal,
          credentials:'same-origin',priority:id==='keys'||id==='cast'?'high':'low'});
      if(!res.ok)throw Error('HTTP '+res.status);
      const data=await res.arrayBuffer();
      if(this.dead)return;
      // Vor der ersten Eingabe ist nur die Offline-Dekodierung aktiv.
      // Es öffnet sich kein Ausgabegerät. Alle Rollen werden gemeinsam geladen.
      this.decoder??=new OfflineAudioContext(2,1,48000);
      const audio=await this.decoder.decodeAudioData(data);
      if(this.dead)return;
      const diff=audio.duration-meta.duration;
      if(audio.numberOfChannels!==2||Math.abs(diff)>.08)throw Error('Unerwartete Audiodaten');
      // Ein Decoder ohne Auswertung des LAME-Headers lässt 1 105 Samples Vorlauf.
      const pad=diff>.022?1105/48000:0;
      const track={audio,pad};
      this.loaded.set(id,track);this.failed.delete(id);
      return track
    }catch(e){
      if(!this.dead){
        this.failed.set(id,now()+4800);
        console.warn('Klangdatei nicht verfügbar',meta.file,e.message)
      }
    }finally{clearTimeout(timer);this.controllers.delete(controller)}
  }
  prepare(full=false){
    // Reihenfolge und Mengen sind für alle Rollen gleich.
    for(const id of full?Object.keys(banks):['keys','cast','lobby'])this.load(id)
  }
  select(name,size){
    if(size===1)return 0;
    let entry=this.roll.get(name);
    if(!entry?.bag.length){
      const bag=Array.from({length:size},(_,i)=>i);
      for(let i=size-1;i>0;i--){
        const j=Math.floor(Math.random()*(i+1));
        [bag[i],bag[j]]=[bag[j],bag[i]]
      }
      if(entry?.last===bag.at(-1))[bag[0],bag[size-1]]=[bag[size-1],bag[0]];
      entry={bag};this.roll.set(name,entry)
    }
    return entry.last=entry.bag.pop()
  }
  audible(which){
    return !this.dead&&!this.mute&&!this.hidden&&this.ctx&&this.ctx.state!=='closed'&&!this.disabled.has(which)
  }
  fx(name,{gain=1,pan=0,skip=0,at=null}={}){
    const clip=locations.get(name);
    if(!clip||clip.loop||!this.audible('sfx')||gain<=0)return;
    const kind=bus(name),t=this.ctx.currentTime;
    const gap=kind==='step'?.139:kind==='ui'?.051:kind==='scene'?.26:.042;
    if(t-(this.last.get(name)??-10)<gap)return;
    this.last.set(name,t);
    const context=this.generation,requested=now();
    const play=track=>{
      if(!track||context!==this.generation||!this.audible('sfx'))return;
      const wait=(now()-requested)/1000;
      if(wait>(name.startsWith('role_')?1.48:kind==='scene'?.55:kind==='effect'?.17:.093))return;
      const offset=skip+(kind==='scene'||name.startsWith('vent')?wait:0);
      const which=this.select(name,clip.cuts.length);
      const [start,duration]=clip.cuts[which];
      if(offset>=duration-.024)return;
      const variation=kind==='step'?.035:kind==='ui'?.022:varying.has(name)?.012:0;
      const rate=1+variation*(Math.random()*2-1);
      const amount=variation?gain*(.955+Math.random()*.08):gain;
      const active=Array.from(this.current).filter(n=>n.kind===kind);
      if(active.length>=groupLimit[kind])this.retire(active[0],.018);
      const item=this.playback(name,track,[start,duration],kind,'sfx',pan);
      this.current.add(item);
      const when=Math.max(this.ctx.currentTime,at??0);
      const param=item.fader.gain;
      if(offset>.002){
        param.setValueAtTime(0,when);param.linearRampToValueAtTime(amount,when+.008)
      }else param.setValueAtTime(amount,when);
      item.src.playbackRate.value=rate;
      item.src.start(when,start+track.pad+offset,duration-offset);
      return item
    };
    const ready=this.loaded.get(clip.id);
    if(ready)return play(ready);
    this.load(clip.id).then(play)
  }
  playback(name,track,cut,kind,channel,pan=0){
    const c=this.ctx,src=c.createBufferSource(),fader=c.createGain();
    src.buffer=track.audio;src.connect(fader);
    const steer=pan&&c.createStereoPanner?c.createStereoPanner():null;
    if(steer){
      steer.pan.value=Math.max(-.78,Math.min(.78,pan));
      fader.connect(steer);steer.connect(this.outputs[channel])
    }else fader.connect(this.outputs[channel]);
    const item={name,src,fader,kind,channel,cut};
    src.onended=()=>{
      this.current.delete(item);
      if(this.loops.get(name)===item)this.loops.delete(name);
      src.disconnect();fader.disconnect();steer?.disconnect()
    };
    return item
  }
  retire(item,seconds=.045){
    this.current.delete(item);
    if(this.loops.get(item.name)===item)this.loops.delete(item.name);
    const t=this.ctx.currentTime;
    move(item.fader.gain,0,t,seconds/5);
    try{item.src.stop(t+seconds+.008)}catch{}
  }
  clear(){
    this.generation++;this.last.clear();
    for(const i of this.current)this.retire(i)
  }
  setPhase(phase,theme=this.theme){
    if(phase===this.phase&&theme===this.theme)return;
    if(!(this.phase==='menu'&&phase==='lobby'||this.phase==='lobby'&&phase==='menu'))this.clear();
    this.phase=phase;this.theme=theme;this.alert=false;
    if(phase==='lobby'||phase==='reveal')this.prepare(true);
    this.refresh()
  }
  level(which,off){
    if(off)this.disabled.add(which);else this.disabled.delete(which);
    if(off&&which==='sfx')this.clear();
    this.refresh()
  }
  quiet(key,value){
    if(this[key]===value)return;
    this[key]=value;
    if(value)this.clear();
    this.refresh()
  }
  setAlert(value){
    if(this.alert===value)return;
    this.alert=value;this.refresh()
  }
  refresh(){
    const targets=new Map();
    const want=(name,channel,gain)=>{
      if(this.audible(channel))targets.set(name,{channel,gain})
    };
    if(['menu','lobby'].includes(this.phase))want('lobby','music',.94);
    if(['field','talk','vote','result'].includes(this.phase)){
      want('field','music',this.phase==='talk'?.19:this.phase==='field'?(this.alert?.47:.93):.47);
      if(this.phase==='field')want('air_'+this.theme,'sfx',.76)
    }
    for(const [key,item] of this.loops){
      if(!targets.has(key))this.retire(item,this.mute||this.hidden?.048:this.phase==='reveal'?.114:.48)
    }
    const run=this.targets=targets;
    for(const [name,{channel,gain}] of targets){
      const old=this.loops.get(name);
      if(old){
        move(old.fader.gain,gain,this.ctx.currentTime,.153);continue
      }
      const clip=locations.get(name);if(!clip)continue;
      this.load(clip.id).then(track=>{
        if(this.targets!==run||!track||!this.audible(channel))return;
        const c=this.ctx,cut=clip.cuts[0];
        const item=this.playback(name,track,cut,'loop',channel);
        this.loops.set(name,item);
        const t=c.currentTime,start=cut[0]+track.pad;
        item.fader.gain.setValueAtTime(0,t);
        item.fader.gain.linearRampToValueAtTime(gain,t+(name==='field'?1.44:.68));
        item.src.loop=true;item.src.loopStart=start;item.src.loopEnd=start+cut[1];item.src.start(t,start)
      })
    }
  }
  close(){
    this.dead=true;this.clear();this.refresh();
    for(const c of this.controllers)c.abort();
    this.decoder=null;this.loaded.clear()
  }
}
