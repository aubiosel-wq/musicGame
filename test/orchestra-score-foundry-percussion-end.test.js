import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrchestraScoreTransport} from '../src/orchestra-score-foundry-audio.js';

const holder=()=>({
  value:1, departures:[],
  setValueAtTime(value,at){this.departures.push(['set',value,at]);},
  exponentialRampToValueAtTime(value,at){this.departures.push(['exp',value,at]);},
});

function soundDouble({filter=true}={}){
  const events=[],instances=[];
  const node=kind=>({
    kind, outputs:[], handlers:new Map(), disconnected:0,
    connect(target){this.outputs.push(target);return target;},
    disconnect(){this.disconnected++;events.push(['disconnect',this]);},
    addEventListener(type,handler){this.handlers.set(type,handler);},
  });
  function src(kind){
    return Object.assign(node(kind),{
      frequency:holder(), started:[], stopped:[],
      start(when){this.started.push(when);events.push(['start',this]);},
      stop(when){this.stopped.push(when);events.push(['stop',this]);},
      finish(){this.handlers.get('ended')?.();},
    });
  }
  class Context{
    constructor(){
      this.currentTime=0;this.sampleRate=48000;this.state='running';this.destination=node('speaker');
      this.gains=[];this.oscillators=[];this.buffers=[];this.filters=[];
      if(!filter)this.createBiquadFilter=undefined;
      instances.push(this);
    }
    addEventListener(){}
    createGain(){const n=Object.assign(node('gain'),{gain:holder()});this.gains.push(n);return n;}
    createStereoPanner(){return Object.assign(node('pan'),{pan:holder()});}
    createOscillator(){const n=src('oscillator');this.oscillators.push(n);return n;}
    createBufferSource(){const n=src('buffer');this.buffers.push(n);return n;}
    createBiquadFilter(){const n=Object.assign(node('filter'),{frequency:holder()});this.filters.push(n);return n;}
    createBuffer(ch,length,sampleRate){
      assert.equal(ch,1);assert.equal(sampleRate,this.sampleRate);
      const data=new Float32Array(length);return {getChannelData:()=>data};
    }
  }
  return {events,instances,Context};
}

async function withContext(double,exercise){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:double.Context});
  try{await exercise();}
  finally{
    if(prior)Object.defineProperty(globalThis,'AudioContext',prior);
    else delete globalThis.AudioContext;
  }
}

const cym={id:'cym-15',partId:'P18',kind:'unpitched',written:null,concertMidi:null,
  gain:.09,pan:.31,atMs:400,durationMs:500};
const flute={id:'held-flute',partId:'P01',kind:'pitched',concertMidi:69,gain:.19,pan:-.15,
  atMs:600,durationMs:200,continuesAtStart:true,continuesAtEnd:true};
const plan={durationMs:1200,events:[cym,flute]};

test('filtered percussion has a separate audio-clock mute without changing the live envelope or pitched route',async()=>{
  const h=soundDouble();
  await withContext(h,async()=>{
    const transport=createOrchestraScoreTransport();
    const run=await transport.start(plan);
    const ctx=h.instances[0], [mix,wetEnvelope,wetEnd,heldEnvelope]=ctx.gains;
    const [cymbal]=ctx.buffers,[pipe]=ctx.oscillators,[filter]=ctx.filters;
    const begin=.12+.4,end=begin+.5;
    assert.equal(run.elapsedMs(),-120);
    assert.deepEqual(cymbal.started,[begin]);assert.deepEqual(cymbal.stopped,[end]);
    assert.equal(cymbal.loop,true);assert.equal(filter.type,'highpass');assert.equal(filter.frequency.value,2500);
    assert.equal(cymbal.outputs[0],filter);assert.equal(filter.outputs[0],wetEnvelope);
    assert.equal(wetEnvelope.outputs[0],wetEnd);assert.equal(wetEnd.outputs[0].pan.value,.31);
    assert.equal(wetEnd.outputs[0].outputs[0],mix);
    assert.equal(wetEnd.gain.value,1);
    assert.deepEqual(wetEnd.gain.departures,[['set',0,end]]);
    assert.deepEqual(wetEnvelope.gain.departures,[['set',.0001,begin],['exp',.09,begin+.008],
      ['exp',.09*.13,end-.042],['exp',.0001,end]]);

    const from=.12+.6,to=from+.2;
    assert.equal(pipe.type,'sine');assert.equal(pipe.frequency.value,440);
    assert.deepEqual(pipe.started,[from]);assert.deepEqual(pipe.stopped,[to]);
    assert.equal(pipe.outputs[0],heldEnvelope);assert.equal(heldEnvelope.outputs[0].pan.value,-.15);
    assert.equal(heldEnvelope.outputs[0].outputs[0],mix);
    assert.deepEqual(heldEnvelope.gain.departures,[['set',.0001,from],['exp',.19*.66,from+.022],
      ['exp',.19*.70,to-.020],['exp',.0001,to]]);

    // Natural ended removes graph nodes. It never writes new automation or
    // advances another source; the mute was already scheduled before playing.
    cymbal.finish();
    assert.deepEqual([cymbal,filter,wetEnvelope,wetEnd].map(n=>n.disconnected),[1,1,1,1]);
    assert.equal(pipe.disconnected,0);assert.equal(mix.disconnected,0);
    assert.deepEqual(wetEnd.gain.departures,[['set',0,end]]);
    pipe.finish();
    assert.deepEqual([pipe.disconnected,heldEnvelope.disconnected],[1,1]);
  });
});

test('stopping disconnects the master before pending nodes, and a no-filter device keeps the direct branch',async()=>{
  const h=soundDouble({filter:false});
  await withContext(h,async()=>{
    const transport=createOrchestraScoreTransport(),run=await transport.start(plan);
    const ctx=h.instances[0], [master,envelope]=ctx.gains,[cymbal]=ctx.buffers;
    assert.equal(ctx.gains.length,3); // No percussion filter or cutoff needed.
    assert.equal(cymbal.outputs[0],envelope);
    assert.equal(envelope.outputs[0].kind,'pan');
    const atStop=h.events.length;
    transport.stop();
    assert.deepEqual(h.events[atStop],['disconnect',master]);
    assert.deepEqual(h.events.slice(atStop+1,atStop+3).map(item=>item[0]),['stop','stop']);
    assert.equal(run.elapsedMs(),null);
    cymbal.finish();
    assert.equal(envelope.disconnected,1);
  });
});
