import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyDraft,startingDraft,update,auditionPlan} from '../src/opera-pit-handoff-model.js';
import {createOperaHandoffTransport} from '../src/opera-pit-handoff-audio.js';
function harness(suspended=false){
 const sources=[],contexts=[];let finish;
 class Context {
  constructor(){this.state=suspended?'suspended':'running';this.currentTime=5;this.destination={};contexts.push(this);}
  addEventListener(_,fn){this.change=fn;}
  resume(){return new Promise(resolve=>{finish=()=>{this.state='running';resolve();};});}
  createGain(){const x={gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect:n=>n,disconnect(){x.disconnected=true;}};(this.gains??=[]).push(x);return x;}
  createStereoPanner(){return {pan:{},connect:n=>n};}
  createOscillator(){const r={frequency:{},connect:n=>n,start:t=>{r.startTime=t;sources.push(r);},stop:t=>{r.endTime??=t;}};return r;}
 }
 return {Context,sources,contexts,resume:()=>finish()};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
function currentGuide(){
 const rows={'support1':['line1',0],'support2':['line2',1],prep:['ready',1],launch:['ready',4]};
 let d=emptyDraft('guide');
 for(const [slot,[anchor,offset]] of Object.entries(rows))d=update('guide',d,{type:'bind',slot,anchor,offset});
 return d;
}
test('the real transport interface uses only pitched events; no nodes are minted for silent flags or out-of-scope tracks',async()=>{
 const h=harness(),t=createOperaHandoffTransport({audio:()=>h.Context});
 const d=currentGuide(),p=auditionPlan('guide',d,{take:'a',version:'draft',scope:'all'});
 const audible=await t.start(p);
 assert.equal(h.sources.length,46);assert.equal(audible.elapsedMs()<0,true);
 assert.ok(!h.sources.some(n=>Math.abs(n.startTime-12.3)<1e-9),'silent ready at 7200 ms has no oscillator');
 const y=auditionPlan('guide',d,{take:'a',version:'draft',scope:'pit'}),prev=h.sources.length;
 await t.start(y);assert.equal(audible.elapsedMs(),null);
 assert.equal(h.sources.length-prev,15);assert.equal(h.contexts.length,1);
 const first=h.sources[prev];near(first.startTime,8.2);near(first.endTime,8.4);
 assert.equal(h.contexts[0].gains[0].disconnected,true);
 assert.equal(await t.start({...p,scope:'pit'}),null);
 assert.equal(h.sources.length,61);
});
test('a replaced suspended audition cannot produce stale notes or a context-clock receipt',async()=>{
 let a=0;const h=harness(true),t=createOperaHandoffTransport({audio:()=>h.Context,interrupted:()=>a++});
 const p=auditionPlan('transfer',startingDraft('transfer'),{take:'a',version:'draft',scope:'stage'});
 const pending=t.start(p);t.stop();h.resume();
 assert.equal(await pending,null);assert.deepEqual(h.sources,[]);
 const current=await t.start(p);assert.ok(h.sources.length>0);
 h.contexts[0].state='suspended';h.contexts[0].change();
 assert.equal(current.elapsedMs(),null);assert.equal(a,1);
});
