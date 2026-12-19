// Native frame stamps, on-device only. No monitor signal is ever emitted;
// one bounded scratch block is transferred per observation and not retained.
class SightSingingPhraseFrames extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const requested=options.processorOptions;
    this.size=requested.frameSize;
    this.stopAfter=requested.frameLimit;
    this.used=0;
    this.sent=0;
    this.origin=null;
    this.first=null;
    this.scratch=new Float32Array(this.size);
    this.port.onmessage=()=>{
      this.scratch.fill(0);
      this.sent=this.stopAfter;
    };
  }
  process(inputs,outputs) {
    for(const out of outputs)for(const ch of out)ch.fill(0);
    if(this.sent>=this.stopAfter)return false;
    const first=inputs[0]?.[0];
    if(!first?.length){
      if(this.origin!==null)this.port.postMessage({type:'unavailable'});
      this.scratch.fill(0);
      return this.origin===null;
    }
    if(this.origin===null){
      this.origin=currentFrame;
      this.port.postMessage({type:'ready',origin:this.origin});
    }
    let i=0;
    while(i<first.length&&this.sent<this.stopAfter){
      if(!this.used)this.first=currentFrame+i;
      if(this.first+this.used!==currentFrame+i){
        this.port.postMessage({type:'unavailable'});
        this.scratch.fill(0);return false;
      }
      const take=Math.min(this.size-this.used,first.length-i);
      this.scratch.set(first.subarray(i,i+take),this.used);
      i+=take;this.used+=take;
      if(this.used===this.size){
        const pcm=this.scratch;
        this.scratch=new Float32Array(this.size);
        this.used=0;
        this.sent++;
        this.port.postMessage({type:'frame',first:this.first,pcm},[pcm.buffer]);
      }
    }
    return this.sent<this.stopAfter;
  }
}
registerProcessor('overtone-phrase-monitor',SightSingingPhraseFrames);
