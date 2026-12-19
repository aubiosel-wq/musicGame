import assert from 'node:assert/strict';
import {CASES,put,newDraft,draftScore,publicMeta} from '../src/fugue-answer-atelier-model.js';
import {projectFugueAnswer,printedFugueAnswer,mountFugueAnswer} from '../src/fugue-answer-atelier-scene.js';
const fixtures={
 guide:{tempo:250,atk:6,hold:10,joint:8,wrong:74,right:72,answer:[72,71,72,69,67],counter:[55,57,60,59],carry:18,firstCarryMidi:60,all:24,kind:'tonal',at:0},
 transfer:{tempo:300,atk:4,hold:7,joint:6,wrong:72,right:74,answer:[74,78,76,73,74],counter:[62,61,66,67],carry:13,firstCarryMidi:67,all:18,kind:'real',at:'none'}
};
let layouts=0,targets=0,sounds=0;
assert.equal(mountFugueAnswer(null).available,false);
assert.equal(mountFugueAnswer({getContext(){throw Error('disabled');}}).available,false);
for(const [scene,f] of Object.entries(fixtures)){
 const meta=publicMeta(CASES[scene]);const blank=newDraft(scene);
 const build=(first,launch=f.joint,carry=f.carry,shift=5)=>{
  let d=blank;const p=x=>d=put(scene,d,x);
  p({kind:'entry',lane:'answer',at:launch});p({kind:'entry',lane:'carry',at:carry});p({kind:'carry-shift',semitones:shift});
  p({kind:'answer-kind',answerKind:f.kind});p({kind:'witness',witness:f.at});
  for(const [slot,midi] of f.answer.entries())p({kind:'pitch',lane:'answer',slot,midi:slot===0?first:midi});
  for(const [slot,midi] of f.counter.entries())p({kind:'pitch',lane:'counter',slot,midi});
  return d;
 };
 const exact=build(f.right),wrong=build(f.wrong),late=build(f.right,f.joint+1,f.carry-1,7);
 for(const [w,h] of [[247,522],[286,568],[390,604],[760,655],[1170,680]]){
  const projection=(d,tool='answer',extra={})=>projectFugueAnswer(w,h,{meta,draft:d,tool,selection:{slot:0,midi:null}},extra);
  const all=projection(exact),start=projection(blank),bad=projection(wrong),after=projection(late,'transfer');
  const marked=projection(exact,'witness',{area:'witness'});
  assert.equal(marked.items[0].witness,null);assert.equal(marked.items[1].witness,'none');
  assert.ok(marked.items.filter(x=>x.kind==='witness').some(x=>x.witness===0));

  assert.deepEqual(start.events.map(e=>e.role),draftScore(scene,blank).map(e=>e.role));
  assert.equal(start.events.length,10);assert.equal(start.moves.length,0);
  assert.ok(start.events.every(e=>e.line!=='b'));
  const tonic=p=>p.events.find(e=>e.id===meta.support.tieFrom);
  for(const p of [all,start,bad,after]){
   const t=tonic(p);
   assert.deepEqual([t.at,t.joint,t.endTick,t.attack,t.length],[f.atk,f.joint,f.hold,true,f.hold-f.atk]);
   assert.ok(p.events.every(e=>!(e.line==='a'&&e.at===f.joint)));
   assert.deepEqual([t.x,t.jointX,t.x2],[p.x(f.atk),p.x(f.joint),p.x(f.hold)]);
   assert.ok(t.x<t.jointX&&t.jointX<t.x2);
   const c=p.events.filter(e=>e.line==='c');
   assert.deepEqual(c.map(({sourceId,midi,at})=>[sourceId,midi,at]),meta.subject.map(e=>[e.id,e.midi+12,e.at+meta.frameTicks*2]));
   sounds+=p.events.length;
  }
  const xa=all.events.find(e=>e.role==='answer'),ya=bad.events.find(e=>e.role==='answer'),la=after.events.find(e=>e.role==='answer');
  assert.deepEqual([xa.at,xa.midi,ya.at,ya.midi,la.at,la.midi],[f.joint,f.right,f.joint,f.wrong,f.joint+1,f.right]);
  assert.equal(xa.x,ya.x);assert.notEqual(xa.y,ya.y);assert.ok(la.x>xa.x);
  for(const [i,m] of all.moves.entries()){
   assert.equal(m.from.midi,f.counter[i]);assert.equal(m.to.midi,m.from.midi+5);
   assert.deepEqual([m.from.line,m.to.line,m.from.role,m.to.role],['a','b','counter','carry']);
   assert.equal(m.to.sourceId,m.from.id);assert.ok(m.to.x>m.from.x);
   assert.equal(m.from.length,m.to.length);
  }
  assert.deepEqual([all.moves[0].to.at,all.moves[0].to.midi],[f.carry,f.firstCarryMidi]);
  assert.deepEqual([after.moves[0].to.at,after.moves[0].to.midi],[f.carry-1,f.firstCarryMidi+2]);
  const p=printedFugueAnswer(meta,exact);
  assert.equal(p.svg,null);
  const joint=p.description.filter(x=>x.includes('那里没有重新起音'));
  assert.equal(joint.length,1);assert.ok(joint[0].includes('原谱格 '+f.atk+'–'+f.hold));
  assert.ok(p.description.some(x=>x.includes('承接 A 的 Q0')));
  const tools={answer:['slot','pitch','launch'],counter:['slot','pitch'],transfer:['launch','register'],witness:['witness','answer-kind']};
  for(const [tool,areas] of Object.entries(tools))for(const area of areas){
   const max=projection(exact,tool,{area}).pages;
   for(let page=0;page<max;page++){
    const g=projection(exact,tool,{area,page});
    for(const [i,a] of g.controls.entries()){
     assert.ok(a.w>=46&&a.h>=46&&a.left>=0&&a.top>=0&&a.right<=w&&a.bottom<=h);
     for(const b of g.controls.slice(i+1))assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
       [w,h,tool,area,page,a.kind,b.kind].join('/'));
    }
    layouts++;targets+=g.controls.length;
   }
  }
 }
}
console.log(JSON.stringify({ok:true,layouts,targets,sounds,heldTonicSingleVisualAttack:true,answerFoilsSeparate:true,immutableReturn:true,carryMotionAndIdentity:true,noneDistinctFromUnset:true,canvasFallback:true}));
