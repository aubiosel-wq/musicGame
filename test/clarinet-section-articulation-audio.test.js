import test from 'node:test';
import a from 'node:assert/strict';
import { createClarinetSectionTransport } from '../src/clarinet-section-articulation-audio.js';
import { auditionPlan, emptyDraft } from '../src/clarinet-section-articulation-model.js';

function createEngine({initial='running',deferred=false,panner=true}={}){
  const contexts=[], schedule=[], disconnects=[];
  let resolve;
  const promise=new Promise(r=>{resolve=r;});
  return {
    contexts,schedule,disconnects,allow:resolve,
    Audio:class{
      constructor(){this.currentTime=5;this.state=initial;this.destination={};this.subscribers=new Map();contexts.push(this);}
      addEventListener(name,callback){this.subscribers.set(name,callback);}
      setState(next){this.state=next;this.subscribers.get('statechange')?.();}
      async resume(){if(deferred)await promise;this.setState('running');}
      createGain(){
        const args=[];
        return {args,gain:{value:1,setValueAtTime:(...a)=>args.push(['set',...a]),linearRampToValueAtTime:(...a)=>args.push(['ramp',...a])},
         connect(next){this.next=next;return next;},disconnect(){disconnects.push(this);}};
      }
      createOscillator(){
        const o={frequency:{value:0},stops:[],start(t){schedule.push(this);this.on=t;},stop(t){this.stops.push(t);},
          connect(next){this.next=next;return next;}};
        return o;
      }
      createStereoPanner(){return panner?{pan:{value:0},connect(next){this.next=next;return next;}}:null;}
    },
  };
}
const guide=[{anchor:'flute',headGate:2,runGate:3,shift:0},{anchor:'principal',headGate:6,runGate:2,shift:0}];
const plan=auditionPlan('guide',guide,'all');
const close=(actual,want)=>a.ok(Math.abs(actual-want)<1e-8,actual+' ≠ '+want);

test('exact scopes schedule native oscillator boundaries and envelope stays inside every signed 31.25ms increment',async()=>{
  const e=createEngine(),t=createClarinetSectionTransport({audio:()=>e.Audio});
  const handle=await t.start(plan);
  a.equal(e.contexts.length,1);a.equal(e.schedule.length,30);
  close(handle.elapsedMs(),-100);
  for(const [i,evt] of plan.events.entries()){
    const o=e.schedule[i], envelopes=o.next.args;
    a.equal(o.type,evt.wave);a.equal(o.frequency.value,evt.hz);a.equal(o.next.next.pan.value,evt.pan);
    close(o.on,5.1+evt.startMs/1000);close(o.stops[0],5.1+evt.endMs/1000);
    a.deepEqual(envelopes.map(x=>x[0]),['set','ramp','set','ramp']);
    a.deepEqual(envelopes.map(x=>x[1]),[0,evt.gain,evt.gain,0]);
    a.ok(envelopes.every((x,i)=>i===0||x[2]>envelopes[i-1][2]));
    close(envelopes.at(-1)[2],o.stops[0]);
  }
  e.contexts[0].currentTime=6.6;close(handle.elapsedMs(),1500);
  const flute=await t.start(auditionPlan('guide',guide,'flute'));
  a.ok(flute);a.equal(handle.elapsedMs(),null);a.equal(e.contexts.length,1);a.equal(e.schedule.length,40);
  a.ok(e.schedule.slice(30).every(o=>o.next.next.pan.value===-.28));
  a.equal(e.disconnects.length,1);
});

test('invalid, duplicated, out-of-scope, empty and unauthorized data open no context',async()=>{
  const e=createEngine(),t=createClarinetSectionTransport({audio:()=>e.Audio});
  const first=plan.events[0];
  for(const p of [null,{...plan,scope:'mine'},{...plan,durationMs:1501},
    {...plan,events:[first,first]}, {...plan,scope:'self',events:[{...first,role:'flute'}]},
    {...plan,events:[{...first,endMs:23}]},{...plan,events:[{...first,pan:Infinity}]},
    auditionPlan('guide',emptyDraft('guide'),'self')]){
    a.equal(await t.start(p),null);
  }
  a.equal(await t.start(plan,()=>false),null);a.equal(e.contexts.length,0);a.equal(e.schedule.length,0);
});

test('a pending permission resume cannot restart old scope; suspension cancels its nodes without auto-resume',async()=>{
  const e=createEngine({initial:'suspended',deferred:true,panner:false});
  let interruptions=0;
  const t=createClarinetSectionTransport({audio:()=>e.Audio,interrupted:()=>interruptions++});
  const old=t.start(plan);
  const next=t.start(auditionPlan('guide',guide,'principal'));
  e.allow();a.equal(await old,null);
  const live=await next;a.ok(live);a.equal(e.schedule.length,10);
  e.contexts[0].setState('suspended');
  a.equal(live.elapsedMs(),null);a.equal(interruptions,1);a.equal(e.disconnects.length,1);
  a.ok(e.schedule.every(x=>x.stops.length===2));
  e.contexts[0].setState('running');
  a.equal(live.elapsedMs(),null);a.equal(e.schedule.length,10);a.equal(interruptions,1);
});
