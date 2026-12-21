// 16-kHz-Mono direkt aus dem AudioContext. Ohne Speicherdatei und ohne Dauerzugriff.
class PushTalk extends AudioWorkletProcessor{
  constructor(){
    super();
    this.chunk=new Int16Array(2048);this.i=0;this.open=true;
    this.port.onmessage=e=>{
      if(e.data==='stop'){
        this.open=false;
        if(this.i)this.port.postMessage(this.chunk.slice(0,this.i));
        this.port.postMessage('end');
      }
    }
  }
  process(inputs){
    if(!this.open)return false;
    const a=inputs[0]?.[0];
    if(!a)return true;
    for(let x of a){
      this.chunk[this.i++]=Math.round(Math.max(-1,Math.min(1,x))*32767);
      if(this.i===this.chunk.length){this.port.postMessage(this.chunk);this.i=0}
    }
    return true
  }
}
registerProcessor('ns-push',PushTalk);
