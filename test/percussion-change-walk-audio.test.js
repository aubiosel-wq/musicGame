import test from 'node:test';
import assert from 'node:assert/strict';
import { auditionPlan,emptyDraft,getStudy,update,walkAt } from '../src/percussion-change-walk-model.js';
import { makePercussionWalkTransport,renderPercussionChangeWalk } from '../src/percussion-change-walk-audio.js';
import { projectPercussionChangeWalk,hitPercussionChangeWalk,drawPercussionChangeWalk } from '../src/percussion-change-walk-scene.js';
const blank=(id='transfer')=>emptyDraft(id);
const synth=(d,id='transfer')=>auditionPlan(id,d,'draft');
const withRoute=(id,pad,t,cue)=>[['pad',pad],['depart',t],['cue',cue]].reduce((d,[type,value])=>update(id,d,{type,value}),blank(id));
const gain=()=>({setValueAtTime(){},linearRampToValueAtTime(){}});
const neck=()=>({drops:0,connect(n){return n;},disconnect(){this.drops++;}});
function context(state='running'){
 const nodes=[],levels=[],listeners=new Map();
 const source=type=>{
  const n={...neck(),type,frequency:gain(),starts:[],stops:[],start(t){this.starts.push(t);},stop(t){this.stops.push(t);}};
  nodes.push(n);return n;
 };
 return {state, sampleRate:48000, currentTime:0,destination:neck(),nodes,levels,listeners,
  addEventListener(k,f){listeners.set(k,f);},
  createGain(){const n={...neck(),gain:gain()};levels.push(n);return n;},
  createBuffer(c,n){const channels=Array.from({length:c},()=>new Float32Array(n));return {length:n,getChannelData:x=>channels[x]};},
  createBufferSource:()=>source('buffer'),createOscillator:()=>source('osc')};
}

test('original cymbal is a bounded decaying buffer independent from selected route or cue',()=>{
 const right=withRoute('transfer','east',9,'flute'), early=withRoute('transfer','east',9,'early'), h=context(),n=context();
 const a=renderPercussionChangeWalk(h,synth(right),.1),b=renderPercussionChangeWalk(n,synth(early),.1);
 assert.equal(a.durationMs,b.durationMs);assert.equal(a.durationMs,6000);
 assert.deepEqual(h.nodes.map(x=>[x.starts,x.stops]),n.nodes.map(x=>[x.starts,x.stops]));
 assert.equal(h.nodes.length,5);assert.equal(h.nodes[0].buffer.length,120000);
 assert.deepEqual(h.nodes[0].buffer.getChannelData(0),n.nodes[0].buffer.getChannelData(0));
 const sound=h.nodes[0].buffer.getChannelData(0);
 assert.ok(sound.slice(25000,29000).some(x=>Math.abs(x)>.04)); // movement has already begun
 a.close();a.close();b.close();
 assert.ok(h.nodes.every(x=>x.stops.length===2&&x.drops===1));
});

test('actual context interruption discards completion and resumes no old route',async()=>{
 const c=context(),done=[],t=makePercussionWalkTransport(()=>c);
 const d=withRoute('transfer','west',10,'flute');
 const run=await t.start(synth(d),s=>done.push(s));
 assert.ok(run.elapsed()<0);c.currentTime=2.85;assert.equal(Math.round(run.elapsed()),2750);
 c.state='suspended';c.listeners.get('statechange')();
 assert.equal(run.elapsed(),null);assert.deepEqual(done,[false]);
 let allow;c.resume=()=>new Promise(r=>{allow=r;});
 const pending=t.start(synth(d),s=>done.push(s));t.stop();c.state='running';allow();
 assert.equal(await pending,null);assert.deepEqual(done,[false]);assert.equal(c.nodes.length,5);
});

test('actual model positions feed protected perspective and the two pads have nonoverlapping real hit areas',()=>{
 const s=getStudy('transfer'),d=withRoute('transfer','west',10,'flute');
 const w=264,h=452,pose=walkAt(s.id,d,2875),view={draft:d,play:{scope:'draft',elapsedMs:2875,pose,cymbalRinging:true}};
 const p=projectPercussionChangeWalk(w,h,s,view);
 assert.deepEqual([p.pose.x,p.pose.z],[-.5,1]);assert.equal(p.pose,pose);
 assert.ok(p.targets[0].anchor.x<p.targets[1].anchor.x);
 assert.ok(p.targets[0].right+5<p.targets[1].left);
 for(const k of p.targets)assert.equal(hitPercussionChangeWalk(p,k.x,k.y).value,k.value);
 const seen=[];
 const c=new Proxy({}, {get(_,k){
  if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});
  if(k==='ellipse')return (...x)=>{assert.ok(x.length>=7);if(x[2]===4.5&&x[3]===4.6)seen.push(x);};
  return ()=>{};
 },set(){return true;}});
 drawPercussionChangeWalk(c,p,s,view);
 const actual=p.P(-.5,.87,1);assert.deepEqual(seen.map(x=>x.slice(0,2)),[[actual.x,actual.y]]);
 const forged=projectPercussionChangeWalk(w,h,s,{...view,play:{...view.play,pose:{...pose,x:-1,z:0}}});
 assert.equal(forged.pose,s.stage.nodes.home);
 const score=projectPercussionChangeWalk(w,h,s,{...view,play:{...view.play,scope:'score'}});
 assert.equal(score.pose,s.stage.nodes.home);
});
