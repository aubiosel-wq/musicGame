import test from 'node:test';
import assert from 'node:assert/strict';
import {PARTS,WRITABLE,RANGES,getStudy,emptyDraft,update,grade,auditionPlan,noteName} from '../src/open-figured-bass-model.js';

const signed={
 guide:{meter:'4/4',step:300,ticks:16,
  score:[[0,2,48,'5/3'],[2,4,52,'6'],[4,8,41,'6/5'],[8,10,43,'7'],[10,16,48,'5/3']],
  pc:[[0,4,7],[4,7,0],[5,9,0,2],[7,11,2,5],[0,4,7]],
  resolve:{2:[[0,-1]],3:[[11,1],[5,-1]]},
  a:[[52,60,67],[55,60,64],[60,62,69],[59,65,74],[60,64,67]],
  b:[[52,55,60],[55,60,67],[57,62,72],[62,65,71],[55,64,72]],
  parallel:{slot:0,values:[52,55,60],parts:['bass','soprano']},
  counts:[12,10,8,7,12,123,24],
 },
 transfer:{meter:'3/4',step:270,ticks:12,
  score:[[0,2,43,'5/3'],[2,3,46,'6'],[3,6,48,'6'],[6,8,50,'7/#3'],[8,12,43,'5/3']],
  pc:[[7,10,2],[10,2,7],[0,3,9],[2,6,9,0],[7,10,2]],
  resolve:{3:[[6,1],[0,-2]]},
  a:[[50,58,62],[50,55,67],[51,60,69],[57,66,72],[62,67,70]],
  b:[[50,58,67],[50,58,67],[57,63,69],[60,66,69],[58,67,74]],
  parallel:{slot:1,values:[55,62,67],parts:['tenor','soprano']},
  counts:[14,15,12,6,14,698,58],
 },
};
const edit=(id,draft,slot,part,value)=>update(id,draft,{type:'pitch',slot,part,value});
const row=(id,draft,slot,values)=>['tenor','alto','soprano'].reduce((d,part,i)=>edit(id,d,slot,part,values[i]),draft);
const write=(id,values)=>values.reduce((draft,values,slot)=>row(id,draft,slot,values),emptyDraft(id));
const pitches=(plan,slot)=>plan.events.filter(e=>e.slot===slot).map(e=>e.midi);
const sorted=(set)=>[...set].sort((a,b)=>a-b);
const samePCBag=(a,b)=>assert.deepEqual(sorted(a.map(n=>n%12)),sorted(b.map(n=>n%12)));

test('only bass and figures are supplied; three explicit voices first appear on commit, at exact score time',()=>{
 assert.deepEqual(PARTS,['bass','tenor','alto','soprano']);
 assert.deepEqual(WRITABLE,['tenor','alto','soprano']);
 assert.deepEqual(RANGES,{tenor:[48,62],alto:[55,72],soprano:[60,79]});
 for(const [id,o] of Object.entries(signed)){
  const s=getStudy(id),d=emptyDraft(id);
  assert.deepEqual([s.meter,s.tickMs,s.ticks,s.durationMs],[o.meter,o.step,o.ticks,o.ticks*o.step]);
  assert.deepEqual(s.slots.map(x=>[x.atTick,x.endTick,x.bassMidi,x.figure]),o.score);
  assert.ok(s.slots.every(x=>!Object.hasOwn(x,'soprano')&&!Object.hasOwn(x,'requiredMidi')));
  assert.deepEqual(auditionPlan(id,d,'soprano').events,[]);
  assert.deepEqual(auditionPlan(id,d,'upper').events,[]);
  assert.deepEqual(auditionPlan(id).events,auditionPlan(id,d,'bass').events);
  assert.ok(auditionPlan(id).events.every(x=>x.part==='bass'));
  const tall=edit(id,d,0,'soprano',o.a[0][2]),score=auditionPlan(id,tall);
  assert.equal(score.events.length,6);
  assert.deepEqual(pitches(score,0),[o.score[0][2],o.a[0][2]]);
  assert.deepEqual(pitches(auditionPlan(id,edit(id,tall,0,'soprano',null)),0),[o.score[0][2]]);
  const complete=write(id,o.a),plan=auditionPlan(id,complete);
  assert.equal(plan.events.length,20);
  for(const e of plan.events){
   const [start,end,bass]=o.score[e.slot], index=['tenor','alto','soprano'].indexOf(e.part);
   assert.equal(e.midi,e.part==='bass'?bass:o.a[e.slot][index]);
   assert.deepEqual([e.atTick,e.endTick,e.atMs,e.endMs,e.durationMs],
    [start,end,start*o.step,end*o.step,(end-start)*o.step]);
   assert.ok(Math.abs(e.hz-440*2**((e.midi-69)/12))<1e-10);
   assert.ok(Object.isFrozen(e));
  }
  assert.deepEqual(auditionPlan(id,complete,'upper').events,plan.events.filter(n=>n.part!=='bass'));
  for(const part of PARTS)assert.deepEqual(auditionPlan(id,complete,part).events,plan.events.filter(n=>n.part===part));
 }
 assert.deepEqual(getStudy('transfer').slots[3].figures,[{number:7,alter:0},{number:3,alter:1}]);
 assert.equal(noteName(66),'F♯4');
});

test('two different student-authored soprano lines pass; an identical chord-class bag can change parallel motion',()=>{
 for(const [id,o] of Object.entries(signed)){
  const a=write(id,o.a),b=write(id,o.b);
  assert.equal(grade(id,a).passed,true);
  assert.equal(grade(id,b).passed,true);
  assert.notDeepEqual(auditionPlan(id,a,'soprano').events.map(n=>n.midi),
   auditionPlan(id,b,'soprano').events.map(n=>n.midi));
  const altered=row(id,a,o.parallel.slot,o.parallel.values);
  samePCBag(o.a[o.parallel.slot],o.parallel.values);
  const result=grade(id,altered);
  assert.deepEqual([result.figures,result.shape,result.overlap,result.leap,result.parallel,result.tendency,result.passed],
   [true,true,true,true,false,true,false]);
  assert.deepEqual(result.issues,[{tag:'parallel',slot:1,parts:o.parallel.parts,semitoneClass:0}]);
  assert.deepEqual(pitches(auditionPlan(id,altered),o.parallel.slot),[o.score[o.parallel.slot][2],...o.parallel.values]);
  assert.deepEqual(auditionPlan(id,a,'bass'),auditionPlan(id,altered,'bass'));
 }
});

test('same absolute chord bag with crossed input is never sorted; overlap with a previous voice has its own axis',()=>{
 const id='guide',a=write(id,signed.guide.a),cross=row(id,a,0,[52,67,60]);
 const original=pitches(auditionPlan(id,a),0),crossed=pitches(auditionPlan(id,cross),0);
 assert.deepEqual(sorted(original),sorted(crossed));
 assert.deepEqual(crossed,[48,52,67,60]);
 assert.equal(auditionPlan(id,cross,'soprano').events[0].midi,60);
 const g=grade(id,cross);
 assert.equal(g.figures,true);
 assert.equal(g.shape,false);
 assert.ok(g.issues.some(i=>i.tag==='crossing'&&i.slot===0));
 const before=write(id,[[55,64,67],[55,64,72],[60,69,74],[59,65,74],[60,64,67]]);
 assert.equal(grade(id,before).passed,true);
 const overlap=row(id,before,1,[60,64,67]),r=grade(id,overlap);
 assert.deepEqual([r.figures,r.shape,r.overlap,r.leap,r.parallel,r.tendency,r.passed],
  [true,true,false,true,true,true,false]);
 assert.deepEqual(r.issues,[{tag:'overlap',slot:2,parts:['alto','soprano']}]);
});

test('raised third, leading tone and seventh sound literally and cannot be traded across voices',()=>{
 const cases=[
  ['guide','a',4,[55,64,67],'leading','tenor',59,55,60],
  ['guide','b',3,[53,62,71],'seventh','tenor',53,55,52],
  ['transfer','a',4,[58,62,70],'leading','alto',66,62,67],
  ['transfer','a',4,[58,67,74],'seventh','soprano',72,74,70],
 ];
 for(const [id,which,slot,values,tag,part,fromMidi,toMidi,expectedMidi] of cases){
  const draft=row(id,write(id,signed[id][which]),slot,values),g=grade(id,draft);
  assert.deepEqual([g.figures,g.shape,g.overlap,g.leap,g.parallel,g.tendency,g.passed],
   [true,true,true,true,true,false,false]);
  assert.deepEqual(g.issues,[{tag,slot:4,parts:[part],fromMidi,toMidi,expectedMidi}]);
  assert.equal(auditionPlan(id,draft,part).events[4].midi,toMidi);
 }
 const id='transfer',a=write(id,signed[id].a),wrong=edit(id,a,3,'alto',65);
 assert.equal(grade(id,wrong).figures,false);
 assert.equal(auditionPlan(id,wrong,'alto').events[3].midi,65);
 assert.equal(auditionPlan(id,a,'alto').events[3].midi,66);
 assert.deepEqual(auditionPlan(id,wrong,'bass'),auditionPlan(id,a,'bass'));
});

function catalogAt(o,i){
 const list=[],want=o.pc[i];
 for(let t=48;t<=62;t++)for(let a=55;a<=72;a++)for(let s=60;s<=79;s++){
  const midi=[o.score[i][2],t,a,s],pcs=midi.map(m=>m%12);
  if(midi[0]<t&&t<a&&a<s&&a-t<=12&&s-a<=12&&
     want.every(n=>pcs.includes(n))&&pcs.every(n=>want.includes(n)))list.push(midi);
 }
 return list;
}
function independent(o,left,right,index){
 const movements=right.map((r,i)=>r-left[i]);
 if(movements.slice(1).some(d=>Math.abs(d)>7))return false;
 for(let i=0;i<3;i++)if(right[i]>left[i+1]||right[i+1]<left[i])return false;
 for(let i=0;i<3;i++)for(let j=i+1;j<4;j++){
  const d0=(left[j]-left[i])%12,d1=(right[j]-right[i])%12;
  if((d0===0||d0===7)&&d0===d1&&movements[i]*movements[j]>0)return false;
 }
 return (o.resolve[index-1]??[]).every(([pc,delta])=>left.every((m,i)=>m%12!==pc||movements[i]===delta));
}
test('independent exhaustive candidate search finds and verifies 821 solutions across the two fixed basses',()=>{
 for(const [id,o] of Object.entries(signed)){
  const grids=o.score.map((_,i)=>catalogAt(o,i));
  let valid=grids[0].map(x=>[x]),foils=0;
  for(let i=1;i<grids.length;i++)valid=valid.flatMap(path=>grids[i]
   .filter(r=>independent(o,path.at(-1),r,i)).map(r=>[...path,r]));
  assert.deepEqual([...grids.map(a=>a.length),valid.length,new Set(valid.map(rows=>rows.map(r=>r[3]).join(','))).size],o.counts);
  for(const a of valid){
   const draft=write(id,a.map(r=>r.slice(1)));
   assert.equal(grade(id,draft).passed,true);
   // Controlled one-column completion with legal chord content but illegal transitions.
   for(const alt of grids[3]){
    const allowed=independent(o,a[2],alt,3)&&independent(o,alt,a[4],4);
    const changed=row(id,draft,3,alt.slice(1)),actual=grade(id,changed);
    assert.equal(actual.figures,true);
    assert.equal(actual.shape,true);
    assert.equal(actual.passed,allowed);
    if(!allowed)foils++;
   }
  }
  assert.ok(foils>valid.length);
 }
});

test('invalid scopes, revision/case mismatch and malformed input are rejected, no unwritten solution leaks',()=>{
 const blank=emptyDraft('guide');
 assert.equal(getStudy('__proto__'),null);
 assert.equal(emptyDraft('more'),null);
 assert.equal(grade('transfer',blank),null);
 assert.equal(grade('guide',{...blank}),null);
 assert.equal(auditionPlan('transfer',blank),null);
 assert.equal(auditionPlan('guide',blank,'realized'),null);
 assert.equal(grade('guide',blank).submitted,false);
 assert.equal(grade('guide',blank).passed,false);
 assert.deepEqual(grade('guide',blank).issues,[]);
 for(const action of [{type:'pitch',slot:0,part:'bass',value:49},{type:'pitch',slot:0,part:'soprano',value:59},
  {type:'pitch',slot:0,part:'alto',value:'60'},{type:'pitch',slot:5,part:'alto',value:60},
  {type:'pitch',slot:0,part:'tenor',value:63},{type:'pitch',slot:0,part:'soprano',value:62,solution:true}]){
  assert.equal(update('guide',blank,action),null);
 }
 assert.equal(edit('guide',blank,0,'soprano',null),blank);
 assert.ok(Object.isFrozen(blank.rows[0]));
 assert.ok(Object.isFrozen(getStudy('transfer').slots[3].figures));
});
