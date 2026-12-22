import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,createTrial} from '../src/compound-tide-metric-contrast-model.js';
import {createTideMetricContrastTransport} from '../src/compound-tide-metric-contrast-audio.js';

const event={isTrusted:true};
const plan=auditionPlan(createTrial('guide',0),{take:'a',scope:'mix'});
function harness(){
 let ctx;
 const receipts=[],markers=[];let interruptions=0;
 const node=()=>({connect(){},disconnect(){},start(){},stop(){}});
 class Context{
  constructor(){ctx=this;}
  state='running';currentTime=0;sampleRate=44100;
  destination={};
  addEventListener(){}
  createGain(){return {...node(),gain:{setValueAtTime(){},linearRampToValueAtTime(){}}};}
  createOscillator(){return {...node(),frequency:{}};}
  createBuffer(){return {};}
  createBufferSource(){
   const marker={...node(),onended:null,stop(when){
    if(when===undefined)this.onended?.(event);
    else this.end=when;
   }};
   markers.push(marker);return marker;
  }
 }
 const transport=createTideMetricContrastTransport({audio:()=>Context,interrupted:()=>interruptions++});
 return {receipts,markers,transport,start:()=>transport.start(plan,()=>true,w=>receipts.push(w)),
  context:()=>ctx,interruptions:()=>interruptions};
}

// A deterministic model of the control-thread clock read at native dispatch.
// The browser fixture separately observes real Web Audio events and trusted keys.
test('current trusted Tide end within one render quantum credits the full scheduled take once',async()=>{
 const h=harness();await h.start();
 const [m]=h.markers,c=h.context(),dispatch=m.onended;
 c.currentTime=m.end-6/c.sampleRate;
 dispatch(event);dispatch(event);
 assert.deepEqual(h.receipts,[{natural:true,nativeClock:true,elapsedMs:3000,eventsScheduled:20}]);
 assert.equal(m.onended,null);assert.equal(h.interruptions(),0);
});
test('premature or suspended Tide ends cannot receive native credit',async()=>{
 for(const mode of ['early','suspended']){
  const h=harness();await h.start();
  const [m]=h.markers,c=h.context();
  c.currentTime=m.end+(mode==='early'?-129:0)/c.sampleRate;
  if(mode==='suspended')c.state='suspended';
  m.onended(event);
  assert.deepEqual(h.receipts,[]);assert.equal(h.interruptions(),1);
 }
});
test('Tide rejects untrusted, manually cut and stale ended callbacks',async()=>{
 const h=harness();await h.start();
 const first=h.markers[0],c=h.context(),stale=first.onended;
 c.currentTime=first.end;
 stale({isTrusted:false});assert.deepEqual(h.receipts,[]);
 h.transport.stop();
 assert.equal(first.onended,null);assert.deepEqual(h.receipts,[]);
 await h.start();
 const [_,second]=h.markers;
 c.currentTime=second.end;
 stale(event);assert.deepEqual(h.receipts,[]);
 second.onended(event);assert.equal(h.receipts.length,1);
});
