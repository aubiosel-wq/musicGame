import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AXES,TRACKS,SCOPES,CASES,getCase,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm} from '../src/movement-percussion-handoff-model.js';

const correct={handoff:'on-time',pattern:'target',support:'withdraw'};
const expected={
 guide:{durationMs:3200,stepMs:200,slots:16,entry:8,bar:4,group:2,
  neutral:[0,2,4,6,8,10,12,14],accent:[0,4,8,12],prep:[0,2,3,6],wrong:[0,2,4,6],flat:[0,2,4]},
 transfer:{durationMs:4320,stepMs:180,slots:24,entry:12,bar:6,group:3,
  neutral:[0,3,6,9,12,15,18,21],accent:[0,6,12,18],prep:[0,2,3,8,9],wrong:[0,1,3,8,9],flat:[0,3,6,9]},
};
const positions=(p,track)=>p.events.filter(e=>e.track===track).map(e=>e.slot);
const later=(a,n)=>a.map(x=>x+n);
const differing=(a,b)=>a.reduce((n,x,i)=>n+(Object.is(x,b[i])?0:1),0);
const audible=a=>a.some(x=>Math.abs(x)>.025);
const silent=a=>a.every(x=>x===0);

test('work orders are immutable two-bar model/two-bar independent ticks, not individual subdivisions counted as steps',()=>{
 assert.deepEqual(CASES.map(x=>x.id),['guide','transfer']);
 assert.strictEqual(getCase('guide'),CASES[0]);
 assert.equal(getCase('other'),null);
 assert.equal(CASES[0].meter,'2/4');assert.equal(CASES[1].meter,'6/8');
 for(const c of CASES){
  const e=expected[c.id];
  assert.deepEqual([c.stepMs,c.slots,c.entrySlot,c.barEvery,c.groupEvery],[e.stepMs,e.slots,e.entry,e.bar,e.group]);
  assert.equal(c.entrySlot,2*c.barEvery);
  assert.equal(c.slots,4*c.barEvery);
  assert.ok(Object.isFrozen(c)&&Object.isFrozen(c.choices)&&Object.isFrozen(c.choices.pattern[0]));
  const slot=AXES.map(k=>c.choices[k].findIndex(o=>o.id===correct[k]));
  assert.deepEqual(slot,c.id==='guide'?[1,0,0]:[2,2,2]);
 }
});

test('all 54 drafts are evaluated against three independent conditions; exactly one configuration per ticket passes',()=>{
 let seen=0;
 for(const {id,choices} of CASES){
  let total=0,passed=0;
  for(const {id:handoff} of choices.handoff)
   for(const {id:pattern} of choices.pattern)
    for(const {id:support} of choices.support){
     const draft={handoff,pattern,support},g=grade(id,draft),p=makePlan(id,draft);
     total++;seen++;
     assert.deepEqual(g.axes,{handoff:handoff===correct.handoff,pattern:pattern===correct.pattern,support:support===correct.support});
     assert.equal(g.ready,true);
     assert.equal(g.passed,Object.values(g.axes).every(Boolean));
     if(g.passed)passed++;
     for(const k of AXES)assert.match(g.feedback[k],/\S/u);
     assert.ok(p);
     assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.events)&&Object.isFrozen(p.events.at(-1)));
     for(const [i,e] of p.events.entries()){
      assert.equal(e.startMs,e.slot*p.stepMs);assert.ok(e.endMs<=p.durationMs);
      if(i){
       const previous=p.events[i-1];
       assert.ok(e.slot>previous.slot||e.slot===previous.slot&&TRACKS.indexOf(e.track)>TRACKS.indexOf(previous.track));
      }
     }
    }
  assert.equal(total,27);
  assert.equal(passed,1);
 }
 assert.equal(seen,54);
});

test('reference exposes modeled movement and continuing pulse without any independently played percussion',()=>{
 for(const {id} of CASES){
  const e=expected[id],r=makeReferencePlan(id);
  assert.deepEqual([r.durationMs,r.stepMs,r.slots,r.entrySlot,r.percussionEntrySlot],[e.durationMs,e.stepMs,e.slots,e.entry,null]);
  assert.deepEqual(positions(r,'pulse'),e.neutral);
  assert.deepEqual(r.events.filter(x=>x.accent).map(x=>x.slot),e.accent);
  assert.deepEqual(positions(r,'demonstrator'),e.prep);
  assert.deepEqual(positions(r,'percussion'),[]);
 }
 assert.equal(makeReferencePlan('other'),null);
});

test('early and late shift every percussion stroke while neutral footsteps and teacher intervals stay fixed',()=>{
 for(const {id} of CASES){
  const e=expected[id],reference=makeReferencePlan(id);
  for(const [k,shift] of Object.entries({early:-1,'on-time':0,late:1})){
   const p=makePlan(id,{...correct,handoff:k});
   assert.equal(p.entrySlot,e.entry);
   assert.equal(p.percussionEntrySlot,e.entry+shift);
   assert.deepEqual(positions(p,'percussion'),later(e.prep,e.entry+shift));
   assert.deepEqual(p.events.filter(e=>e.track!=='percussion'),reference.events);
  }
 }
});

test('same stroke count can be wrong; support foils change only the teacher after handoff',()=>{
 for(const {id} of CASES){
  const e=expected[id],p=makePlan(id,correct),pWrong=makePlan(id,{...correct,pattern:'same-count'}),
   pFlat=makePlan(id,{...correct,pattern:'flatten'});
  assert.equal(positions(pWrong,'percussion').length,positions(p,'percussion').length);
  assert.notDeepEqual(positions(pWrong,'percussion'),positions(p,'percussion'));
  assert.deepEqual(positions(pWrong,'percussion'),later(e.wrong,e.entry));
  assert.deepEqual(positions(pFlat,'percussion'),later(e.flat,e.entry));
  assert.equal(grade(id,{...correct,pattern:'same-count'}).axes.pattern,false);
  for(const [v,extra] of Object.entries({'entry-only':[e.entry],double:later(e.prep,e.entry)})){
   const f=makePlan(id,{...correct,support:v}),g=grade(id,{...correct,support:v});
   assert.deepEqual(positions(f,'demonstrator'),e.prep.concat(extra));
   assert.deepEqual(f.events.filter(x=>x.track!=='demonstrator'),p.events.filter(x=>x.track!=='demonstrator'));
   assert.deepEqual(g.axes,{handoff:true,pattern:true,support:false});
  }
 }
});

test('rendered neutral and learner are isolated from cue/support foils, and a withheld demonstrator is exactly silent',()=>{
 for(const {id} of CASES){
  const e=expected[id],r=makeReferencePlan(id),p=makePlan(id,correct),
   f=makePlan(id,{...correct,pattern:'same-count'}),manual=makePlan(id,{...correct,support:'double'}),
   tick=e.entry*e.stepMs*48;
  const pulse=renderPcm(p,48000,'pulse'),teacher=renderPcm(p,48000,'demonstrator'),child=renderPcm(p,48000,'percussion');
  assert.equal(pulse.length,e.durationMs*48);
  assert.deepEqual(pulse,renderPcm(r,48000,'pulse'));
  assert.deepEqual(pulse,renderPcm(manual,48000,'pulse'));
  assert.deepEqual(teacher,renderPcm(r,48000,'demonstrator'));
  assert.deepEqual(child,renderPcm(manual,48000,'percussion'));
  assert.ok(silent(renderPcm(r,48000,'percussion')));
  assert.ok(silent(teacher.subarray(tick)));
  assert.ok(silent(child.subarray(0,tick)));
  assert.ok(audible(teacher.subarray(0,tick)));
  assert.ok(audible(child.subarray(tick)));
  assert.ok(audible(renderPcm(manual,48000,'demonstrator').subarray(tick)));
  assert.ok(differing(child,renderPcm(f,48000,'percussion'))>5000);
 }
});

test('native-rate sample boundaries, scopes, gain headroom and exact isolated component sum',()=>{
 for(const {id} of CASES)for(const rate of [48000,44100]){
  const e=expected[id],p=makePlan(id,{...correct,support:'double'});
  const [all,pulse,demo,child]=SCOPES.map(s=>renderPcm(p,rate,s));
  assert.equal(all.length,Math.round(rate*e.durationMs/1000));
  let max=0,err=0;
  for(let i=0;i<all.length;i++){
   max=Math.max(max,Math.abs(all[i]));
   err=Math.max(err,Math.abs(all[i]-pulse[i]-demo[i]-child[i]));
  }
  assert.ok(max>.09&&max<.5,String(max));
  assert.ok(err<5e-8,String(err));
  for(const event of p.events.filter(x=>x.track==='percussion')){
   const start=Math.round(event.startMs*rate/1000),end=Math.round(event.endMs*rate/1000);
   assert.equal(child[start],0);assert.equal(child[end-1],0);assert.equal(child[end],0);
   assert.ok(audible(child.subarray(start,end)));
  }
 }
});

test('unoffered, partial and forged values do not silently become new plans or sounds',()=>{
 for(const bad of [emptyDraft(),null,[],{...correct,pattern:'unseen'},{...correct,extra:1},Object.create(correct)]){
  assert.equal(makePlan('guide',bad),null);
  assert.equal(grade('guide',bad).ready,false);
 }
 assert.equal(makePlan('typo',correct),null);
 assert.deepEqual(renderPcm(null),new Float32Array(0));
 assert.throws(()=>renderPcm(makePlan('guide',correct),0),/Unsupported/);
 assert.throws(()=>renderPcm(makePlan('guide',correct),48000,'wrong'),/Unsupported/);
 const p=makePlan('guide',correct);
 const badTone={...p,events:[{...p.events[0],frequency:100},...p.events.slice(1)]};
 assert.throws(()=>renderPcm(badTone),/tone/);
 const badClock={...p,events:[...p.events].reverse()};
 assert.throws(()=>renderPcm(badClock),/clock/);
});
