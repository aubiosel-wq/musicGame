import {test} from 'node:test';
import A from 'node:assert/strict';
import {getStudy,emptyDraft,update,getCue,grade,auditionPlan} from '../src/echo-answer-teaching-studio-model.js';
const suites=[
 ['guide',8,[[8,2,64],[11,1,67],[14,2,60]],[[8,1,67],[10,2,62],[14,2,60]]],
 ['guide',10,[[10,2,64],[13,1,67],[14,2,60]],[[10,1,62],[12,1,64],[14,2,60]]],
 ['transfer',6,[[6,1,65],[7,2,69],[9,3,62]],[[6,2,69],[8,1,74],[9,3,62]]],
 ['transfer',7,[[7,1,65],[8,1,69],[9,3,62]],[[7,2,69],[9,3,62]]],
];
function filled(id,entry,a,b){
 let d=emptyDraft(id);
 d=update(id,d,{type:'entry',value:entry});
 d=update(id,d,{type:'pool',pitches:getStudy(id).pitchOptions});
 for(const [k,arr] of Object.entries({a,b}))for(const [at,length,midi] of arr){
  d=update(id,d,{type:'put',answer:k,at,length,midi});A.ok(d);
 }
 return d;
}
const notes=(p,role)=>p.events.filter(x=>x.role===role).map(x=>[x.atTick,x.midi,x.startMs,x.endMs]);
test('four authored routes admit distinct real answers without a reference answer in the partial cue',()=>{
 for(const [id,entry,a,b] of suites){
  const d=filled(id,entry,a,b),cue=getCue(id,d),score=grade(id,d);
  A.ok(score.a.passed&&score.b.passed&&score.different&&score.passed);
  A.deepEqual(Object.keys(cue),['entry','offered','home','landing']);A.equal(cue.entry,entry);
  A.equal(getStudy(id).call,undefined);
  for(const [k,arr] of Object.entries({a,b})){
   const p=auditionPlan(id,d,k),step=getStudy(id).tickMs;
   A.deepEqual(notes(p,'answer'),arr.map(([at,len,m])=>[at,m,p.countMs+at*step,p.countMs+(at+len)*step]));
   A.deepEqual(notes(p,'call'),notes(auditionPlan(id,null,'call'),'call'));
   A.equal(p.durationMs,id==='guide'?5660:4730);
  }
 }
});
test('duration-only variation fails distinctness; both actual plans replay their own lengths',()=>{
 const d=filled('guide',8,[[8,1,64],[14,2,60]],[[8,2,64],[14,2,60]]);
 const g=grade('guide',d);A.ok(g.a.passed&&g.b.passed);A.equal(g.different,false);A.equal(g.passed,false);
 A.notDeepEqual(notes(auditionPlan('guide',d,'a'),'answer'),notes(auditionPlan('guide',d,'b'),'answer'));
});
test('exact home octave and at least two other classes; wrong literal pitch is never replaced',()=>{
 const [id,entry,a,b]=suites[2];
 const d=filled(id,entry,a,b.map(n=>n[0]===9?[9,3,74]:n));
 A.equal(grade(id,d).b.landing,false);A.equal(notes(auditionPlan(id,d,'b'),'answer').at(-1)[1],74);
 const narrow=update(id,d,{type:'pool',pitches:[62,65,74]});
 A.equal(grade(id,narrow).openPrompt,false);
});
test('late first response, wrong cue pitch set and blank cannot be hidden by fixed call',()=>{
 const [id,entry,a,b]=suites[0],d=filled(id,entry,a,b);
 let x=update(id,d,{type:'entry',value:10});A.equal(grade(id,x).a.entry,false);
 x=update(id,d,{type:'pool',pitches:[60,62,64]});A.equal(grade(id,x).a.palette,false);
 A.equal(grade(id,emptyDraft(id)).passed,false);
 A.deepEqual(notes(auditionPlan(id,emptyDraft(id),'a'),'answer'),[]);
 A.deepEqual(notes(auditionPlan(id,x,'a'),'call'),notes(auditionPlan(id,d,'b'),'call'));
 A.equal(update(id,d,{type:'put',answer:'a',at:9,length:2,midi:64}),null);
});

test('missing landing does not hide or fabricate differences before the prescribed landing',()=>{
 const agree=filled('guide',8,[[8,1,64],[10,1,67],[14,2,60]],[[8,1,64],[10,1,67]]);
 A.equal(grade('guide',agree).different,false);
 A.equal(grade('guide',agree).b.landing,false);
 const differ=filled('guide',8,[[8,1,64],[14,2,60]],[[8,1,64],[11,1,67]]);
 A.equal(grade('guide',differ).different,true);
 A.equal(grade('guide',differ).b.landing,false);
 A.equal(grade('guide',differ).passed,false);
});
