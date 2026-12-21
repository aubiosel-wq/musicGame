import test from 'node:test';
import A from 'node:assert/strict';
import { createDiminishedDraft,getDiminishedCase,getDiminishedPlan,gradeDiminishedDraft,updateDiminishedDraft } from '../src/diminished-voice-route-model.js';
import { createDiminishedTransport,renderDiminished,scheduleDiminished } from '../src/diminished-voice-route-audio.js';

const ids=['low','lower','upper','high'];
const expected={
 guide:{bpm:100,join:1200,center:[51,57,66,72],common:[52,55,67,72],applied:[52,55,67,71],
  order:['common','applied'], labels:['C/E','Em']},
 transfer:{bpm:125,join:960,center:[56,62,71,77],common:[57,60,72,77],applied:[57,60,72,76],
  order:['applied','common'], labels:['Am','F/A']},
};
const draftFor=(id,c,pitches,mode)=>{
 let d=createDiminishedDraft(id,c);
 for(const [i,voice] of ids.entries())d=updateDiminishedDraft(d,{field:'pitch',voice,value:String(pitches[i])});
 return updateDiminishedDraft(d,{field:'continuity',value:mode});
};
function mockBuffer(rate,n){
 const data=new Float32Array(n);
 return {duration:n/rate,getChannelData:i=>{A.equal(i,0);return data;}};
}
const ctx={sampleRate:48000,createBuffer:(channels,n,rate)=>{
 A.equal(channels,1);A.equal(rate,48000);return mockBuffer(rate,n);
}};
const wave=(p)=>renderDiminished(ctx,p).getChannelData(0);

test('both complete cases keep authored pitches, narrow voice choices and distinct context order',()=>{
 for(const [id,e] of Object.entries(expected)){
  const s=getDiminishedCase(id);
  A.equal(s.bpm,e.bpm);A.equal(s.centerMs,e.join);A.equal(s.targetMs,e.join);
  A.deepEqual(s.voices.map(v=>[v.id,v.center.midi]),ids.map((v,i)=>[v,e.center[i]]));
  A.deepEqual(s.contexts.map(c=>c.id),e.order);A.deepEqual(s.contexts.map(c=>c.target),e.labels);
  A.ok(Object.isFrozen(s)&&Object.isFrozen(s.voices[0].choices));
  for(const [i,v] of s.voices.entries()){
   A.equal(new Set(v.choices.map(p=>p.id)).size,3);
   for(const p of v.choices){A.equal(p.id,String(p.midi));A.ok(p.name);A.ok(Math.abs(p.midi-e.center[i])<=2);}
   A.ok(v.choices.some(x=>x.midi===e.common[i]));
   A.ok(v.choices.some(x=>x.midi===e.applied[i]));
  }
  A.deepEqual(s.continuities.map(c=>c.id),['hold','attack']);
 }
 A.notDeepEqual(getDiminishedCase('guide').voices.map((v,i)=>v.choices.map(p=>p.midi-expected.guide.center[i])),
                getDiminishedCase('transfer').voices.map((v,i)=>v.choices.map(p=>p.midi-expected.transfer.center[i])));
 A.equal(getDiminishedCase('constructor'),null);
});

test('an arbitrary pitch card, lane, route, or copied draft cannot contaminate another case or context',()=>{
 const d=createDiminishedDraft('guide','common');
 A.equal(createDiminishedDraft('guide','__proto__'),null);
 A.equal(createDiminishedDraft('third','common'),null);
 A.equal(gradeDiminishedDraft({...d}),null);
 A.equal(updateDiminishedDraft({...d},{field:'pitch',voice:'low',value:'52'}),null);
 A.equal(updateDiminishedDraft(d,{field:'pitch',voice:'__proto__',value:'52'}),d);
 A.equal(updateDiminishedDraft(d,{field:'pitch',voice:'low',value:'57'}),d);
 A.equal(updateDiminishedDraft(d,{field:'pitch',voice:'low',value:52}),d);
 A.equal(updateDiminishedDraft(d,{field:'continuity',value:'voiceover'}),d);
 const written=updateDiminishedDraft(d,{field:'pitch',voice:'low',value:'52'});
 A.equal(d.route.low,null);A.equal(written.route.low,'52');
 A.ok(Object.isFrozen(written.route));
 A.equal(updateDiminishedDraft(written,{field:'pitch',voice:'low',value:null}).route.low,null);
 A.equal(getDiminishedPlan('guide','applied','draft',written),null);
 A.equal(getDiminishedPlan('transfer','common','draft',written),null);
 A.equal(getDiminishedPlan('guide','common','answer',written),null);
});

for(const [id,e] of Object.entries(expected)){
 test(id+': exactly one complete solution in each context’s 768 bounded drafts',()=>{
  const choices=getDiminishedCase(id).voices.map(v=>[null,...v.choices.map(x=>x.id)]);
  for(const c of ['common','applied']){
   const start=createDiminishedDraft(id,c),targets=e[c].map(String);
   let encountered=0,success=0;
   for(const a of choices[0])for(const b of choices[1])for(const k of choices[2])for(const d of choices[3])
   for(const form of [null,'hold','attack']){
    encountered++;
    const vals=[a,b,k,d];
    let draft=start;
    for(const [i,voice] of ids.entries())draft=updateDiminishedDraft(draft,{field:'pitch',voice,value:vals[i]});
    draft=updateDiminishedDraft(draft,{field:'continuity',value:form});
    const byPitch=vals.map((v,i)=>v===targets[i]);
    const retains=d===String(e.center[3]);
    const complete=form!==null&&!vals.includes(null),playable=complete&&(form!=='hold'||retains);
    const correctJoin=c==='common'?form==='hold'&&retains:form==='attack';
    const pass=playable&&correctJoin&&byPitch.every(Boolean);
    const g=gradeDiminishedDraft(draft);
    A.deepEqual(g.pitches,Object.fromEntries(ids.map((v,i)=>[v,byPitch[i]])));
    A.equal(g.complete,complete);A.equal(g.playable,playable);A.equal(g.continuity,correctJoin);
    A.equal(g.retainsHighPitch,retains);A.equal(g.pass,pass);
    if(g.pass)success++;
   }
   A.equal(encountered,768);A.equal(success,1);
  }
 });
 test(id+': output plan carries one high event only when the same pitch is held across join',()=>{
  const common=getDiminishedPlan(id,'common','reference'),applied=getDiminishedPlan(id,'applied','reference');
  A.equal(common.durationMs,e.join*2);A.equal(applied.durationMs,e.join*2);
  const neutral=getDiminishedPlan(id,'common','center'),otherNeutral=getDiminishedPlan(id,'applied','center');
  A.equal(neutral.durationMs,e.join);
  A.deepEqual(neutral.events,otherNeutral.events);
  const voices=(p,v)=>p.events.filter(x=>x.voice===v).map(o=>[o.midi,o.startMs,o.endMs]);
  for(const [i,v] of ids.entries()){
   const source=[e.center[i],0,e.join];
   A.deepEqual(voices(neutral,v),[source]);
   A.deepEqual(voices(applied,v),[source,[e.applied[i],e.join,2*e.join]]);
   A.deepEqual(voices(common,v),v==='high'?[[e.center[i],0,2*e.join]]:[source,[e.common[i],e.join,2*e.join]]);
  }
  const reattack=draftFor(id,'common',e.common,'attack');
  const g=gradeDiminishedDraft(reattack);
  A.ok(g.playable&&g.complete&&g.retainsHighPitch&&Object.values(g.pitches).every(Boolean));
  A.equal(g.continuity,false);A.equal(g.pass,false);
  A.deepEqual(voices(getDiminishedPlan(id,'common','draft',reattack),'high'),
    [[e.center[3],0,e.join],[e.center[3],e.join,2*e.join]]);
  const blocked=draftFor(id,'applied',e.applied,'hold');
  A.ok(gradeDiminishedDraft(blocked).complete&&Object.values(gradeDiminishedDraft(blocked).pitches).every(Boolean));
  A.equal(gradeDiminishedDraft(blocked).continuity,false);A.equal(gradeDiminishedDraft(blocked).playable,false);
  A.equal(getDiminishedPlan(id,'applied','draft',blocked),null);
 });
 test(id+': 48 kHz full prefix and center-only are bit-identical; high join difference really sounds',()=>{
  const j=Math.round(.001*e.join*ctx.sampleRate);
  const common=getDiminishedPlan(id,'common','reference');
  const applied=getDiminishedPlan(id,'applied','reference');
  const attackPlan=getDiminishedPlan(id,'common','draft',draftFor(id,'common',e.common,'attack'));
  const [neutral,neutral2,a,b,repeated]=[
   getDiminishedPlan(id,'common','center'),getDiminishedPlan(id,'applied','center'),common,applied,attackPlan,
  ].map(wave);
  for(const p of [neutral2,a,b,repeated])A.deepEqual(neutral,p.subarray(0,j));
  A.ok(a.some((x,i)=>i>j+.04*ctx.sampleRate&&Math.abs(x-b[i])>.06));
  A.notDeepEqual(a.subarray(j,j+576),repeated.subarray(j,j+576));
  A.deepEqual(a.subarray(j+576),repeated.subarray(j+576));
  const isolate=p=>wave({...p,events:p.events.filter(x=>x.voice==='high')});
  const heldHigh=isolate(common),repeatedHigh=isolate(attackPlan),frequency=440*2**((e.center[3]-69)/12);
  for(const n of [-777,-1,0,1,110,321,577]){
   const signed=Math.sin(2*Math.PI*frequency*n/48000)*.095;
   A.ok(Math.abs(heldHigh[j+n]-signed)<8e-9);
   A.ok(Math.abs(repeatedHigh[j+n]-signed*(n<0?1:Math.min(n/576,1)))<8e-9);
  }
 });
}

test('renderer/scheduler validates clock, content and the single native buffer source',()=>{
 const template=getDiminishedPlan('guide','common','reference');
 A.throws(()=>renderDiminished(ctx,{...template,durationMs:NaN}),RangeError);
 A.throws(()=>renderDiminished(ctx,{...template,events:[{voice:'nobody',midi:60,startMs:0,endMs:1000}]}),RangeError);
 A.throws(()=>renderDiminished(ctx,{...template,events:[{voice:'high',midi:60,startMs:1,endMs:1000}]}),RangeError);
 const target={kind:'sink'},calls=[];
 class Node extends EventTarget{
  connect(x){calls.push(['connect',x]);}
  disconnect(){calls.push(['disconnect']);}
  start(t){calls.push(['start',t]);}
 }
 const fake={...ctx,destination:target,createBufferSource(){calls.push(['new source']);return new Node();}};
 const source=scheduleDiminished(fake,template,.04);
 A.deepEqual(calls,[['new source'],['connect',target],['start',.04]]);
 A.equal(source.buffer.duration,2.4);
 source.dispatchEvent(new Event('ended'));
 A.deepEqual(calls.at(-1),['disconnect']);
 A.throws(()=>scheduleDiminished(fake,template,-1),RangeError);
});

test('live scheduler stamps after rendering, distinguishes cancellation, replacement and early interruption',async()=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 const template=getDiminishedPlan('transfer','common','reference');
 let latest;
 class Source extends EventTarget{
  connect(out){this.destination=out;}
  disconnect(){this.disconnected=true;}
  start(t){this.startTime=t;}
  stop(){this.stopped=true;this.dispatchEvent(new Event('ended'));}
 }
 class Context extends EventTarget{
  constructor(){super();this.currentTime=2;this.sampleRate=48000;this.state='running';this.sources=[];this.destination={};latest=this;}
  createBuffer(_,n,rate){this.currentTime+=.15;return mockBuffer(rate,n);}
  createGain(){return {gain:{},connect(){},disconnect(){this.closed=true;}};}
  createBufferSource(){const source=new Source();this.sources.push(source);return source;}
 }
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:Context});
 let ended=0,interrupted=0;
 try{
  const music=createDiminishedTransport(()=>interrupted++);
  const first=await music.play(template,()=>ended++);
  A.ok(Math.abs(first.start-2.235)<1e-9,'live scheduling occurs after the slow render');
  music.stop();
  A.ok(latest.sources[0].stopped);A.ok(latest.sources[0].destination.closed);
  A.equal(ended,0);A.equal(interrupted,0);
  await music.play(template,()=>ended++);
  const replacement=await music.play(template,()=>ended++);
  A.ok(latest.sources[1].stopped);
  latest.currentTime=replacement.end;
  latest.sources[2].dispatchEvent(new Event('ended'));
  A.equal(ended,1);A.equal(interrupted,0);
  await music.play(template,()=>ended++);
  latest.state='interrupted';latest.dispatchEvent(new Event('statechange'));
  A.equal(ended,1);A.equal(interrupted,1);A.ok(latest.sources[3].stopped);
 }finally{
  if(saved)Object.defineProperty(globalThis,'AudioContext',saved);
  else delete globalThis.AudioContext;
 }
});
