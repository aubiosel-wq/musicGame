import assert from 'node:assert/strict';
import test from 'node:test';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/rote-to-note-classroom-model.js';
const A=(at,ticks,midi)=>({at,ticks,kind:'attack',midi}),C=(at,ticks)=>({at,ticks,kind:'carry'}),R=(at,ticks)=>({at,ticks,kind:'rest'});
const guide=[A(0,2,60),R(2,1),A(3,1,67),C(4,2),R(6,1),A(7,1,64)];
const transfer=[R(0,1),A(1,1,62),A(2,1,62),C(3,2),R(5,1),A(6,3,69),R(9,1),A(10,2,65)];
const signed={guide:[[0,60,1000,1500],[3,67,1750,2500],[7,64,2750,3000]],transfer:[[1,62,1540,1760],[2,62,1760,2420],[6,69,2640,3300],[10,65,3520,3960]]};
const timed=(plan,role='phrase')=>plan.events.filter(n=>n.role===role).map(n=>[n.atTick,n.midi,n.startMs,n.endMs]);
const pass={pulse:true,coverage:true,notation:true,links:true,attacks:true,sounding:true,passed:true};
function draft(id,tiles,pulse=getStudy(id).groupTicks){
 let d=update(id,emptyDraft(id),{type:'pulse',value:pulse});
 for(const t of tiles){d=update(id,d,{type:'tile',...t});assert.ok(d);}
 return d;
}
test('public brief has no answer fields and case IDs fail closed',()=>{
 for(const id of Object.keys(signed)){
  const s=getStudy(id);
  assert.deepEqual(Object.keys(s).sort(),['barTicks','countTicks','groupTicks','id','meter','pitchMax','pitchMin','pulseOptions','spanOptions','tickMs','ticks','title']);
  assert.deepEqual(emptyDraft(id),{pulse:null,tiles:[]});assert.equal(grade(id,emptyDraft(id)).passed,false);
 }
 for(const id of [null,'constructor','__proto__','Guide'])assert.equal(auditionPlan(id),null);
});
test('original call and literal equivalent readback have exact independent clocks',()=>{
 for(const [id,tiles,length,count] of [['guide',guide,3120,1000],['transfer',transfer,4080,1320]]){
  const d=draft(id,tiles),call=auditionPlan(id,null,'call'),read=auditionPlan(id,d,'readback');
  assert.deepEqual(grade(id,d),pass);assert.deepEqual(timed(call),signed[id]);assert.deepEqual(call.events,read.events);
  assert.equal(call.durationMs,length);assert.equal(call.countMs,count);
  assert.deepEqual(timed(call,'count').map(e=>e[2]),[0,count/2]);
  assert.deepEqual(auditionPlan(id,{pulse:99,tiles:[]},'call'),call);
  for(const e of call.events)assert.equal(e.endMs-e.startMs,e.durationMs);
 }
});
test('bit-identical sounding session can fail written rest coverage or beat division independently',()=>{
 const d=draft('guide',guide);
 for(const [foil,key] of [[update('guide',d,{type:'erase',at:6}),'coverage'],[draft('guide',[A(0,2,60),R(2,1),A(3,3,67),R(6,1),A(7,1,64)]),'notation']]){
  assert.deepEqual(auditionPlan('guide',foil,'readback').events,auditionPlan('guide',d,'readback').events);
  assert.deepEqual(grade('guide',foil),{...pass,[key]:false,passed:false});
 }
});
test('same pitches sounding cannot hide missing/extra new attacks; orphan tie remains silent',()=>{
 for(const [at,t,key] of [[2,C(2,1),'attacks'],[3,A(3,2,62),'attacks'],[0,C(0,1),'links'],[2,A(2,1,63),'sounding']]){
  const x=draft('transfer',transfer.map(v=>v.at===at?t:v));
  assert.deepEqual(grade('transfer',x),{...pass,[key]:false,passed:false});
 }
 const joined=draft('transfer',transfer.map(t=>t.at===2?C(2,1):t));
 assert.deepEqual(timed(auditionPlan('transfer',joined,'readback'))[0],[1,62,1540,2420]);
 assert.deepEqual(timed(auditionPlan('transfer',draft('transfer',transfer.map(t=>t.at===0?C(0,1):t)),'readback')),signed.transfer);
});
test('pulse comparison follows actual wrong authored grouping but does not change notes or count',()=>{
 const d=draft('transfer',transfer),wrong=update('transfer',d,{type:'pulse',value:2});
 assert.deepEqual(timed(auditionPlan('transfer',d,'pulse'),'pulse').map(n=>n[0]),[0,3,6,9]);
 assert.deepEqual(timed(auditionPlan('transfer',wrong,'pulse'),'pulse').map(n=>n[0]),[0,2,4,6,8,10]);
 assert.deepEqual(timed(auditionPlan('transfer',wrong,'readback')),signed.transfer);
 assert.deepEqual(grade('transfer',wrong),{...pass,pulse:false,passed:false});
 assert.deepEqual(timed(auditionPlan('transfer',emptyDraft('transfer'),'pulse'),'pulse'),[]);
});
test('admit all within-beat alternate partitions, not one notation card solution',()=>{
 const count=total=>total===0?[[]]:[1,2,3].filter(n=>n<=total).flatMap(n=>count(total-n).map(rows=>[n,...rows]));
 for(const [id,rests,regions,total,accepted] of [['guide',[2,6],[[0,2,60],[3,6,67],[7,8,64]],8,4],
  ['transfer',[0,5,9],[[1,2,62],[2,5,62],[6,9,69],[10,12,65]],32,16]]){
  let rows=[rests.map(x=>R(x,1))],valid=0;
  for(const [start,end,p] of regions)rows=rows.flatMap(r=>count(end-start).map(parts=>{
   let at=start;
   return r.concat(parts.map((t,i)=>{const o=i?C(at,t):A(at,t,p);at+=t;return o;}));
  }));
  for(const tiles of rows){
   const d=draft(id,tiles),g=grade(id,d),beat=getStudy(id).groupTicks;
   assert.deepEqual(timed(auditionPlan(id,d,'readback')),signed[id]);
   const readable=Array.from({length:3},(_,i)=>(i+1)*beat).every(b=>!tiles.some(t=>t.at<b&&b<t.at+t.ticks));
   assert.deepEqual(g,{...pass,notation:readable,passed:readable});if(g.passed)valid++;
  }
  assert.equal(rows.length,total);assert.equal(valid,accepted);
 }
});
test('malformed overlap, fabricated carry pitch and overflow never mutate existing draft',()=>{
 const d=draft('guide',guide),before=structuredClone(d);
 for(const action of [{type:'tile',...A(0,3,60)},{type:'tile',...A(7,2,60)},{type:'tile',...A(-1,1,60)},
  {type:'tile',...A(7,1,70)},{type:'tile',...C(7,1),midi:67},{type:'pulse',value:'3'},{type:'erase',at:8},null])
  assert.equal(update('guide',d,action),null);
 assert.deepEqual(d,before);
 assert.equal(grade('guide',{pulse:2,tiles:[,A(1,1,60)]}),null);
 assert.equal(auditionPlan('guide',d,'shadow'),null);
});
