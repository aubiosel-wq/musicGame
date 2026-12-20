import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrassTrajectoryTransport} from '../src/brass-trajectory-bridge-audio.js';
import {createTrumpetLipSlurTransport} from '../src/trumpet-lip-slur-audio.js';
import {auditionPlan} from '../src/brass-trajectory-bridge-model.js';

test('only the neutral bridge keeps an identical flat gain plateau for one and two carriers', async t=>{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'AudioContext'),out=[];
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'AudioContext',prior);else delete globalThis.AudioContext;});
 const field=arr=>({setValueAtTime:(value,time)=>arr.push(['set',value,time]),
  exponentialRampToValueAtTime:(value,time)=>arr.push(['ramp',value,time])});
 const node=()=>({connect:n=>n,disconnect(){}});
 class Fake {
  constructor(){this.currentTime=0;this.state='running';this.destination={};this.gains=[];this.oscs=[];out.push(this);}
  addEventListener(){}
  createGain(){const a=[];this.gains.push(a);return {...node(),gain:field(a)};}
  createOscillator(){
   const pitch=[],clocks=[];this.oscs.push({pitch,clocks});
   return {...node(),frequency:field(pitch),start:x=>clocks.push(x),stop:x=>clocks.push(x)};
  }
 }
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:Fake});
 for(const [caseId,order] of [['guide',0],['transfer',4]]){
  for(const card of ['A','B','C']){
   const p=auditionPlan(caseId,order,card);
   const bridge=createBrassTrajectoryTransport(),old=createTrumpetLipSlurTransport();
   assert.ok(await bridge.start(p));assert.ok(await old.start(p));
   const [b,o]=out.slice(-2);
   assert.deepEqual(b.oscs,o.oscs);
   assert.equal(b.oscs.length,p.events.length);
   for(const [i,e] of p.events.entries()){
    const v=b.gains[i+1],oldV=o.gains[i+1];
    assert.equal(v[1][1],.135);assert.equal(v[2][1],.135);
    assert.equal(oldV[1][1],.135);assert.equal(oldV[2][1],.135*(19/24));
    assert.ok(Math.abs(v[2][2]-(.100+e.endMs/1000-.035))<1e-8);
    assert.equal(Object.hasOwn(e,'sustainRatio'),false);
   }
  }
 }
});
