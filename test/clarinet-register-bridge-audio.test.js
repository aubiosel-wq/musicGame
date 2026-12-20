import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,startingDraft,update,auditionPlan} from '../src/clarinet-register-bridge-model.js';
import {createClarinetBridgeTransport} from '../src/clarinet-register-bridge-audio.js';

function harness(){
 const starts=[],contexts=[];
 class Context{
  constructor(){this.destination={};this.currentTime=4;this.state='running';contexts.push(this);}
  addEventListener(_,fn){this.change=fn;}
  createGain(){const n={gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect:k=>k,disconnect(){n.off=true;}};(this.gains??=[]).push(n);return n;}
  createStereoPanner(){return {pan:{},connect:k=>k};}
  createOscillator(){
   const r={values:[],stops:[],connect:n=>n,start(at){r.startAt=at;starts.push(r);},stop:t=>r.stops.push(t)};
   r.frequency={setValueAtTime:(hz,sec)=>r.values.push([hz,sec])};return r;
  }
 }
 return {Context,starts,contexts};
}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9);
test('the native graph requests one uninterrupted source for a continuous register change',async()=>{
 const h=harness(),t=createClarinetBridgeTransport({audio:()=>h.Context});
 const id='guide',before=startingDraft(id);
 const d=update(id,before,{type:'register',atTick:4,active:true});
 const p=auditionPlan(id,d,{scope:'all',version:'draft'});
 const clock=await t.start(p);
 assert.equal(h.starts.length,4);assert.equal(h.contexts.length,1);
 const clarinet=h.starts.find(s=>s.type==='triangle');
 near(clarinet.startAt,4.1);near(clarinet.stops[0],6.1);
 assert.deepEqual(clarinet.values,[[440*2**((50-69)/12),4.1],[440,5.1]]);
 const fixed=h.starts.at(-1);near(fixed.startAt,6.35);near(fixed.stops[0],6.85);
 const split=update(id,d,{type:'articulation',value:'split'});
 await t.start(auditionPlan(id,split,{scope:'clarinet',version:'draft'}));
 assert.equal(clock.elapsedMs(),null);
 const [a,b]=h.starts.slice(4);
 near(a.stops[0],5.0375);near(b.startAt,5.1);assert.equal(a.values.length,1);assert.equal(b.values.length,1);
});
test('valid alternate key states change the current plan but malformed or out-of-scope sources never play',async()=>{
 const h=harness();let cuts=0;const t=createClarinetBridgeTransport({audio:()=>h.Context,interrupted:()=>cuts++});
 const id='transfer',base=startingDraft(id),p=auditionPlan(id,base,{scope:'all',version:'draft'});
 const [reed]=p.events.filter(x=>x.role==='clarinet');
 assert.equal(await t.start({...p,scope:'band'}),null);
 assert.equal(await t.start({...p,events:[{...reed,steps:[{},...reed.steps]}]}),null);
 assert.equal(h.contexts.length,0);
 const d=update(id,base,{type:'body',atTick:3,body:'f-b'});
 const c=await t.start(auditionPlan(id,d,{scope:'clarinet',version:'draft'}));
 assert.equal(h.starts.length,1);
 near(h.starts[0].values[1][1],4.1+3*getStudy(id).tickMs/1000);
 h.contexts[0].state='suspended';h.contexts[0].change();
 assert.equal(c.elapsedMs(),null);assert.equal(cuts,1);assert.equal(h.contexts[0].gains[0].off,true);
});
