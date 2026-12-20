import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/classroom-adaptation-studio-model.js';

const SLOTS=['first','second','third'], SWAPS=['son','racenica','uncredited'], CLAIMS=['original','authentic','universal'];
const SIG={
 guide:{source:'son',ticks:16,step:150,bounds:[0,8,16],ref:[0,3,6,10,12],pos:[6,9,13],foil:[6,10,13],hz:[480,600,720]},
 transfer:{source:'racenica',ticks:7,step:220,bounds:[0,7],ref:[0,2,4],pos:[0,2,4],foil:[0,3,5],hz:[400,520,640]}
};
const set=(id,d,type,value)=>update(id,d,{type,value});
function resource(id,positions,source,scope){
 let d=emptyDraft(id);
 positions.forEach((value,i)=>{d=update(id,d,{type:'place',slot:SLOTS[i],value});});
 return set(id,set(id,d,'source',source),'scope',scope);
}
test('readings credit precise examples and the distinct reference clocks, with no attached music',()=>{
 const guide=getStudy('guide'),transfer=getStudy('transfer');
 assert.match(guide.reading.url,/folkways-media\.si\.edu/);
 assert.match(transfer.reading.title,/Henrik Norbeck.*Bulchenska Rachenitsa/);
 assert.match(transfer.reading.context,/2\+2\+3\/16/);
 assert.match(transfer.reading.url,/hnrachenitsa0%2F0009$/);
 assert.deepEqual(guide.referenceTicks.map(t=>t<8?0:1),[0,0,0,1,1]);
 for(const [id,x] of Object.entries(SIG)){
  const q=getStudy(id);
  assert.deepEqual(q.boundaries,x.bounds);
  assert.deepEqual(q.referenceTicks,x.ref);
  assert.equal(q.ticks,x.ticks);
  assert.equal(q.tickMs,x.step);
  assert.deepEqual(Object.keys(q.reading).sort(),['context','id','rule','title','url']);
  assert.ok(Object.isFrozen(q.slots[0].choices)&&Object.isFrozen(q.reading));
 }
});

test('honest labels and correct notes are separate, including exact same-count grouping and phase foils',()=>{
 for(const [id,x] of Object.entries(SIG)){
  const d=resource(id,x.pos,x.source,'original'),foil=resource(id,x.foil,x.source,'original');
  assert.equal(grade(id,d).passed,true);
  assert.deepEqual(grade(id,foil),{
   complete:true,placements:{first:true,second:false,third:id==='guide'},
   placement:false,source:true,scope:true,passed:false
  });
  const falseClaim=set(id,d,'scope','authentic');
  assert.deepEqual(auditionPlan(id,d),auditionPlan(id,falseClaim));
  assert.equal(grade(id,falseClaim).placement&&grade(id,falseClaim).source,true);
  assert.equal(grade(id,falseClaim).scope||grade(id,falseClaim).passed,false);
  const wrongSource=set(id,d,'source',id==='guide'?'racenica':'son');
  assert.equal(grade(id,wrongSource).placement&&grade(id,wrongSource).scope,true);
  assert.equal(grade(id,wrongSource).source||grade(id,wrongSource).passed,false);
  assert.equal(auditionPlan(id,foil,'classroom').events.length,auditionPlan(id,d,'classroom').events.length);
 }
 assert.equal(grade('transfer',resource('transfer',[1,3,5],'racenica','original')).placement,false);
});

test('all 351 complete timings and labels yield exactly one resource per case',()=>{
 let count=0,pass=0;
 for(const [id,x] of Object.entries(SIG)){
  const [a,b,c]=getStudy(id).slots.map(s=>s.choices);
  for(const i of a)for(const j of b)for(const k of c)for(const source of SWAPS)for(const scope of CLAIMS){
   const expected=[i,j,k].every((v,n)=>v===x.pos[n])&&source===x.source&&scope==='original';
   const actual=grade(id,resource(id,[i,j,k],source,scope));
   assert.equal(actual.complete,true);assert.equal(actual.passed,expected);
   count++;if(expected)pass++;
  }
 }
 assert.equal(count,351);assert.equal(pass,2);
});

test('audio previews realize only explicit notes; isolated scopes use the same signed time/tone plan',()=>{
 for(const [id,x] of Object.entries(SIG)){
  const d=resource(id,x.pos,x.source,'original'),f=resource(id,x.foil,x.source,'original');
  const empty=emptyDraft(id),partial=update(id,empty,{type:'place',slot:'first',value:x.pos[0]});
  assert.equal(auditionPlan(id,empty,'classroom'),null);
  assert.deepEqual(auditionPlan(id,empty).events,auditionPlan(id,null,'reference').events);
  assert.equal(auditionPlan(id,partial,'classroom').events.length,1);
  const expected=(role,tick,hz,gain,span)=>{
   const atMs=80+tick*x.step;
   return {role,tick,atMs,endMs:atMs+span,hz,gain,attackMs:8,releaseMs:18,wave:'sine'};
  };
  assert.deepEqual(auditionPlan(id,null,'reference').events,x.ref.map(t=>expected('reference',t,300,.075,60)));
  for(const [draft,ticks] of [[d,x.pos],[f,x.foil]]){
   const p=auditionPlan(id,draft);
   assert.equal(p.durationMs,160+x.ticks*x.step);
   assert.deepEqual(p.events.filter(e=>e.role==='reference'),auditionPlan(id,draft,'reference').events);
   assert.deepEqual(p.events.filter(e=>e.role==='classroom'),ticks.map((t,i)=>expected('classroom',t,x.hz[i],.105,92)));
   assert.deepEqual(p.events.filter(e=>e.role==='classroom'),auditionPlan(id,draft,'classroom').events);
  }
 }
});

test('dedicated typed actions and case boundaries reject invented positions and keep old drafts immutable',()=>{
 const id='transfer',d=resource(id,[0,2,4],'racenica','original');
 assert.equal(update(id,d,{type:'place',slot:'first',value:0}),d);
 assert.equal(update(id,d,{type:'place',slot:'first',value:'0'}),null);
 assert.equal(update(id,d,{type:'place',slot:'third',value:7}),null);
 assert.equal(update(id,d,{type:'place',slot:'wrong',value:4}),null);
 assert.equal(update(id,d,{type:'scope',value:'none'}),null);
 assert.equal(update(id,d,{type:'source',get value(){throw Error('read');}}),null);
 assert.equal(grade('guide',d),null);
 assert.equal(auditionPlan('guide',d,'reference'),null);
 assert.equal(grade(id,{...d}),null);
 const revised=update(id,d,{type:'place',slot:'first',value:null});
 assert.equal(grade(id,revised).complete,false);
 assert.equal(grade(id,d).passed,true);
 assert.equal(auditionPlan(id,null,'source-audio'),null);
});
