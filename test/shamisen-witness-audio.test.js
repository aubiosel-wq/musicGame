import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,referencePlan} from '../src/shamisen-witness-model.js';
import {renderShamisenWitness,validateShamisenWitnessPlan,createShamisenWitnessTransport} from '../src/shamisen-witness-audio.js';
function mock(){
 const state={currentTime:3,destination:{},nodes:[],gains:[]};
 const path=()=>({connect(o){this.to=o;return o;},disconnect(){this.closed=true;}});
 function param(events){return {value:440,setValueAtTime:(...a)=>events.push(['set',...a]),linearRampToValueAtTime:(...a)=>events.push(['ramp',...a])};}
 state.createGain=()=>{const events=[],o={...path(),events,gain:param(events)};state.gains.push(o);return o;};
 state.createOscillator=()=>{const events=[],o={...path(),events,frequency:param(events),start(t){events.push(['on',t]);},stop(t){events.push(['off',t]);}};
  state.nodes.push(o);return o;};
 return state;
}
test('each native voice initializes its pitch before its bounded exact-time envelope',()=>{
 const ctx=mock(),plan=auditionPlan('guide','B','mix');
 const run=renderShamisenWitness(ctx,plan,3.1);
 assert.equal(ctx.nodes.length,5);
 for(const [i,n] of ctx.nodes.entries()){
  const e=plan.events[i],t=3.1+e.atMs/1000,end=3.1+e.endMs/1000;
  assert.equal(n.frequency.value,e.hz);
  assert.deepEqual(n.events,[['set',e.hz,t],['on',t],['off',end]]);
  assert.deepEqual(ctx.gains[i+1].events,[['set',0,t],['ramp',e.gain,t+e.attackMs/1000],['ramp',e.floorGain,end-e.releaseMs/1000],['ramp',0,end]]);
 }
 run.stop();assert.ok(ctx.nodes.every(n=>n.closed));assert.ok(ctx.gains.every(n=>n.closed));
});
test('malformed plans and a deliberately cancelled pending resume cannot create voices',async t=>{
 const n=mock();let resolved;
 n.state='suspended';n.addEventListener=()=>{};n.resume=()=>new Promise(r=>{resolved=()=>{n.state='running';r();};});
 const desc=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:function(){return n;},configurable:true});
 t.after(()=>{if(desc)Object.defineProperty(globalThis,'AudioContext',desc);else delete globalThis.AudioContext;});
 const plan=referencePlan('transfer','a3'),v=createShamisenWitnessTransport();
 assert.equal(validateShamisenWitnessPlan({...plan,events:[{...plan.events[0],floorGain:.351}]}),false);
 assert.equal(await v.start({...plan,events:[]}),null);
 const pending=v.start(plan);v.stop();resolved();assert.equal(await pending,null);assert.equal(n.nodes.length,0);
 const actual=await v.start(plan);assert.equal(actual.durationMs,1540);assert.equal(n.nodes.length,1);
 assert.ok(Math.abs(actual.elapsedMs()+100)<1e-8);v.stop();assert.equal(actual.elapsedMs(),null);
});
