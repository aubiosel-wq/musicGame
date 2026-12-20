import test from 'node:test';
import assert from 'node:assert/strict';
import { createTeachingLoopTransport, usableTeachingLoopAudio } from '../src/teaching-loop-studio-audio.js';

function harness(suspend=false) {
  const entries=[], contexts=[];
  let resume;
  class Context {
    constructor() { this.state=suspend?'suspended':'running';this.currentTime=7;this.destination={};contexts.push(this); }
    addEventListener(_evt,cb) { this.change=cb; }
    resume() { return new Promise(resolve=>{resume=()=>{this.state='running';resolve();};}); }
    createGain() {
      const r={param:[],disconnected:false,gain:{
        setValueAtTime:(value,at)=>r.param.push(['set',value,at]),
        linearRampToValueAtTime:(value,at)=>r.param.push(['ramp',value,at])
      },connect:n=>{r.to=n;return n;},disconnect:()=>{r.disconnected=true;}};
      (this.gains??=[]).push(r);return r;
    }
    createStereoPanner() {
      const r={pan:{},connect:n=>n};(this.stereos??=[]).push(r);return r;
    }
    createOscillator() {
      const r={frequency:{},connect:n=>n,starts:[],stops:[],
        start:at=>r.starts.push(at), stop:at=>r.stops.push(at)};
      entries.push(r);return r;
    }
  }
  return {Context,entries,contexts,resume:()=>resume()};
}
const pulse={track:'pulse',startMs:0,endMs:40,hz:784,gain:.04,wave:'sine'};
const answer={track:'answer',startMs:875,endMs:1210,hz:392,gain:.16,wave:'triangle'};
const plan=(station,events)=>({station,durationMs:2600,events});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b].join(' vs '));

test('silent, sparse and malformed routes never instantiate a transport', async()=>{
  const h=harness(),t=createTeachingLoopTransport({audio:()=>h.Context});
  for(const input of [null,plan('teacher',[]),plan('learner',Array(1)),plan('learner',[null]),
    plan('x',[pulse]),plan('teacher',[{...pulse,track:'score'}]),
    plan('teacher',[{...pulse,endMs:2601}]),plan('teacher',[{...pulse,hz:Infinity}])]){
    assert.equal(usableTeachingLoopAudio(input),false);
    assert.equal(await t.start(input),null);
  }
  assert.equal(h.contexts.length,0);
});

test('common pulse aligns between buses and literal answer leakage is not automatically removed', async()=>{
  const h=harness(),t=createTeachingLoopTransport({audio:()=>h.Context});
  const r=await t.start(plan('teacher',[pulse,answer]));
  assert.equal(h.contexts.length,1);
  near(h.entries[0].starts[0],7.1);near(h.entries[0].stops[0],7.14);
  near(h.entries[1].starts[0],7.975);near(h.entries[1].stops[0],8.31);
  assert.deepEqual(h.entries.map(o=>o.type),['sine','triangle']);
  assert.deepEqual(h.contexts[0].stereos.map(n=>n.pan.value),[0,.21]);
  assert.equal(h.contexts[0].gains[2].param.at(-1)[1],0);
  await t.start(plan('learner',[pulse]));
  assert.equal(r.elapsedMs(),null);
  assert.equal(h.contexts[0].gains[0].disconnected,true);
  near(h.entries[0].starts[0],h.entries[2].starts[0]);
  near(h.entries[0].stops[0],h.entries[2].stops[0]);
  await t.start(plan('learner',[pulse,answer]));
  near(h.entries[1].starts[0],h.entries[4].starts[0]);
  assert.equal(h.entries[4].frequency.value,392);
});

test('no old sound after pending cancellation or a real active state transition',async()=>{
  let interruptions=0;
  const h=harness(true),t=createTeachingLoopTransport({audio:()=>h.Context,interrupted:()=>interruptions++});
  const pending=t.start(plan('teacher',[pulse]));
  t.stop();
  h.resume();
  assert.equal(await pending,null);
  assert.deepEqual(h.entries,[]);
  let owner=true;
  h.contexts[0].state='suspended';
  const replaced=t.start(plan('teacher',[pulse]),()=>owner);
  owner=false;h.resume();assert.equal(await replaced,null);
  assert.deepEqual(h.entries,[]);
  const now=await t.start(plan('learner',[pulse]));
  assert.ok(now.elapsedMs()<0);
  h.contexts[0].state='suspended';h.contexts[0].change();
  assert.equal(now.elapsedMs(),null);
  assert.equal(interruptions,1);
  assert.equal(h.contexts[0].gains[0].disconnected,true);
  assert.equal(h.entries[0].stops.at(-1),undefined);
});
