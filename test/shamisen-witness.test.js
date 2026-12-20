import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan,referencePlan} from '../src/shamisen-witness-model.js';

const signed={
 guide:{f0:174.61411571650194,pitches:['e3','f3','fs3'],answer:['f3','B','C','late'],
  on:140,coreEnd:1110,total:1460,early:[140,215],late:[450,790],tails:[[278,915],[300,940]],base:'A'},
 transfer:{f0:220,pitches:['ab3','a3','bb3'],answer:['a3','C','A','late'],
  on:190,coreEnd:1220,total:1540,early:[190,278],late:[530,880],tails:[[352,1020],[375,1050]],base:'B'},
};
const cards=['A','B','C'];
const keys=['pitch','lateCard','earlyCard','witnessWindow'];
const put=(id,values)=>values.reduce((d,v,i)=>update(id,d,{type:keys[i],value:v}),emptyDraft(id));
const events=(id,c,s)=>auditionPlan(id,c,s).events;
const first=p=>({role:'core',atMs:p.on,endMs:p.coreEnd,hz:p.f0,gain:.110,floorGain:.024,attackMs:7,releaseMs:140,wave:'sine'});
const equalHz=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
const reduced=e=>[e.role,e.atMs,e.endMs,e.hz,e.gain,e.floorGain,e.attackMs,e.releaseMs,e.wave];

test('signed studies expose neutral cards, candidate references and fixed time windows without target labels',()=>{
 for(const [id,s] of Object.entries(signed)){
  const p=getStudy(id);
  assert.deepEqual(Object.keys(p),['id','title','durationMs','cards','pitches','scopes','windows']);
  assert.equal(p.durationMs,s.total);
  assert.deepEqual(p.cards.map(c=>c.id),cards);
  assert.ok(p.cards.every(c=>Object.keys(c).join()==='id,label'));
  assert.deepEqual(p.pitches.map(f=>f.id),s.pitches);
  assert.deepEqual(p.scopes.map(f=>f.id),['mix','core','color']);
  assert.deepEqual(p.windows.map(w=>[w.id,w.fromMs,w.toMs]),[['early',...s.early],['late',...s.late],['whole',0,s.total]]);
  assert.ok(Object.isFrozen(p.pitches)&&Object.isFrozen(p.windows[1]));
 }
 assert.notDeepEqual(getStudy('guide').pitches,getStudy('transfer').pitches);
});

test('every card keeps literal base frequency and native plan supports are bounded',()=>{
 for(const [id,s] of Object.entries(signed)){
  for(const card of cards){
   const p=auditionPlan(id,card);
   assert.deepEqual(p.events,[...events(id,card,'core'),...events(id,card,'color')]);
   assert.deepEqual(events(id,card,'core'),[first(s)]);
   assert.equal(p.durationMs,s.total);
   assert.ok(Object.isFrozen(p.events[0])&&Object.isFrozen(p.events));
   for(const e of p.events){
    assert.ok(e.atMs>=s.on&&e.endMs<=p.durationMs);
    assert.ok(e.atMs+e.attackMs<e.endMs-e.releaseMs);
    assert.ok(e.gain>e.floorGain&&e.floorGain>0);
   }
  }
 }
});

test('early pickup is byte-for-byte identical before later components; bright foil only doubles short detail',()=>{
 for(const [id,s] of Object.entries(signed)){
  const [,late,bright]=s.answer;
  const neutral=events(id,s.base,'color'),supported=events(id,late,'color'),sharp=events(id,bright,'color');
  assert.equal(neutral.length,2);assert.equal(supported.length,4);assert.equal(sharp.length,2);
  assert.deepEqual(supported.slice(0,2),neutral);
  assert.deepEqual(neutral.map(reduced),[
   ['strike',s.on,s.on+80,s.f0*4.83,.029,.002,3,38,'sine'],
   ['strike',s.on+6,s.on+94,s.f0*7.37,.018,.0015,4,34,'sine'],
  ]);
  assert.deepEqual(sharp,neutral.map(n=>({...n,gain:2*n.gain,floorGain:2*n.floorGain})));
  assert.deepEqual(supported.slice(2).map(reduced),[
   ['tail',...s.tails[0],s.f0*6.37,.030,.008,50,130,'sine'],
   ['tail',...s.tails[1],s.f0*8.21,.019,.005,60,135,'sine'],
  ]);
  const active=([lo,hi])=>e=>e.endMs>lo&&e.atMs<hi;
  assert.equal(sharp.filter(active(s.late)).length,0);
  assert.equal(neutral.filter(active(s.late)).length,0);
  assert.equal(supported.filter(active(s.late)).length,2);
  assert.deepEqual(supported.filter(active(s.early)),neutral);
  for(const r of [4.83,7.37,6.37,8.21])assert.notEqual(r,Math.round(r));
 }
});

test('neutral reference is explicitly chosen; it is not an auto-selected target or attached to a card',()=>{
 for(const [id,s] of Object.entries(signed)){
  assert.equal(referencePlan(id),null);
  for(const f of getStudy(id).pitches){
   const p=referencePlan(id,f.id);
   assert.equal(p.scope,'reference');assert.equal(p.card,null);assert.equal(p.pitchId,f.id);
   assert.equal(p.events.length,1);equalHz(p.events[0].hz,f.hz);
   assert.deepEqual([p.events[0].atMs,p.events[0].endMs],[s.on,s.on+580]);
   assert.equal(p.events[0].role,'reference');
   assert.equal(p.events[0].hz===s.f0,f.id===s.answer[0]);
  }
 }
});

test('all 162 answers independently require correct fundamental, steady-late vs bright-only card and window',()=>{
 for(const [id,s] of Object.entries(signed)){
  let passes=0;
  for(const f of s.pitches)for(const a of cards)for(const b of cards)for(const w of ['early','late','whole']){
   const supplied=[f,a,b,w],g=grade(id,put(id,supplied));
   const axes=supplied.map((v,i)=>v===s.answer[i]);
   assert.deepEqual([g.pitch,g.lateCard,g.earlyCard,g.witnessWindow],axes);
   assert.equal(g.passed,axes.every(Boolean));
   if(g.passed)passes++;
  }
  assert.equal(passes,1);
  assert.equal(grade(id,put(id,s.answer.map((x,i)=>i===3?'whole':x))).passed,false);
 }
});

test('unwritten, repeat, corrupted or cross-study choices cannot supply a playback receipt or passing grade',()=>{
 const d=emptyDraft('guide');
 assert.equal(grade('guide',d).complete,false);
 assert.equal(grade('guide',{...d}),null);
 assert.equal(grade('transfer',d),null);
 assert.equal(update('transfer',d,{type:'pitch',value:'a3'}),null);
 assert.equal(update('guide',d,{type:'pitch',value:'a3'}),null);
 assert.equal(update('guide',d,{type:'pitch',value:null}),d);
 assert.equal(update('guide',d,{type:'pitch',value:'f3',heard:true}),null);
 assert.equal(update('guide',d,{type:'lateCard',value:'base'}),null);
 assert.equal(update('guide',d,{type:'heardAll',value:true}),null);
 assert.equal(update('guide',d,{type:'witnessWindow',value:[450,790]}),null);
 assert.ok(Object.isFrozen(d));
 assert.equal(auditionPlan('guide','A','win'),null);
 assert.equal(auditionPlan('guide','toString','core'),null);
 assert.equal(getStudy('constructor'),null);
 assert.equal(referencePlan('guide','a3'),null);
 const p=put('guide',signed.guide.answer.slice(0,3));
 assert.equal(grade('guide',p).complete,false);
 assert.equal(grade('guide',p).passed,false);
});
