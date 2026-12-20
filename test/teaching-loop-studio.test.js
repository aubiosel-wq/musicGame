import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/teaching-loop-studio-model.js';
const tracks=['pulse','backing','answer','score'];
const stamp=(p,role)=>p.events.filter(e=>e.role===role).map(e=>[e.startMs,e.endMs,e.midi]);
const edit=(id,d,type,r)=>{const next=update(id,d,{type,...r});assert.ok(next);return next;};
const cut=(id,d,startTick,endTick)=>edit(id,d,'cut',{startTick,endTick});
const route=(id,d,station,track,enabled=true)=>edit(id,d,'route',{station,track,enabled});
function pack(id,span){
 let d=cut(id,emptyDraft(id),...span);d=edit(id,d,'seam',{value:'next'});
 for(const t of tracks)d=route(id,d,'teacher',t);
 for(const t of tracks.slice(0,2))d=route(id,d,'learner',t);
 return d;
}
const good={guide:[[1,17],[2,18],[3,19]],transfer:[[1,13],[2,14]]};
const clean={length:true,pickup:true,tail:true,seam:true,teacherAudio:true,teacherScore:true,learnerAudio:true,learnerScore:true,passed:true};
test('resource requirements admit every proper cut, irrespective of grid origin, and keep author content out of public brief',()=>{
 let windows=0;
 for(const [id,accepted] of Object.entries(good)){
  const s=getStudy(id),legal=[];
  assert.equal(Object.hasOwn(s,'answer'),false);assert.equal(Object.hasOwn(s,'events'),false);
  for(const lo of s.starts)for(const hi of s.ends){
   windows++;
   const d=pack(id,[lo,hi]),verdict=grade(id,d),p=auditionPlan(id,d,'teacher');
   assert.equal(verdict.length,hi-lo===(id==='guide'?16:12));
   assert.equal(verdict.pickup,lo<=(id==='guide'?3:2));
   assert.equal(verdict.tail,hi>=(id==='guide'?17:13));
   if(verdict.passed){
    legal.push([lo,hi]);assert.ok(p.scoreEvents.every(e=>!e.trimStart&&!e.trimEnd));
    assert.equal(stamp(p,'answer').length,10);
   }
  }
  assert.deepEqual(legal,accepted);
 }
 assert.equal(windows,41);
});
test('different meters retain exact authored pickups, tails and repeated half-open windows; bad cuts are heard literally',()=>{
 for(const [id,span,seam,total,first,last,badTail,badPickup] of [
  ['guide',[2,18],4000,8100,[250,500,63],[3250,3750,60],[0,16],[4,20]],
  ['transfer',[2,14],2520,5140,[0,210,62],[1890,2310,62],[0,12],[3,15]],
 ]){
  const d=pack(id,span),p=auditionPlan(id,d,'teacher'),answer=stamp(p,'answer');
  assert.deepEqual(grade(id,d),clean);assert.equal(p.loopMs,seam);assert.equal(p.durationMs,total);
  assert.deepEqual(answer[0],first);assert.deepEqual(answer[4],last);
  assert.deepEqual(answer.slice(5),answer.slice(0,5).map(([s,e,m])=>[s+seam,e+seam,m]));
  const tail=pack(id,badTail),trim=auditionPlan(id,tail,'teacher');
  assert.deepEqual(grade(id,tail),{...clean,tail:false,passed:false});
  assert.equal(trim.events.filter(e=>e.role==='answer'&&e.trimEnd).length,2);
  assert.equal(trim.scoreEvents.at(-1).trimEnd,true);
  const pickup=pack(id,badPickup),removed=auditionPlan(id,pickup,'teacher');
  assert.deepEqual(grade(id,pickup),{...clean,pickup:false,passed:false});
  assert.equal(stamp(removed,'answer').length,8);
  assert.notEqual(stamp(removed,'answer')[0][2],first[2]);
 }
});
test('a duplicated internal seam changes actual scheduled markers but neither score nor any phrase note',()=>{
 for(const id of Object.keys(good)){
  const d=pack(id,good[id][0]),p=auditionPlan(id,d,'teacher'),times=v=>stamp(v,'seam').map(e=>e[0]);
  assert.deepEqual(times(p),[0,p.loopMs]);
  const dbl=edit(id,d,'seam',{value:'both'}),q=auditionPlan(id,dbl,'teacher');
  assert.deepEqual(times(q),[0,p.loopMs,p.loopMs]);
  assert.equal(new Set(q.events.map(e=>e.id)).size,q.events.length);
  assert.deepEqual(q.events.filter(e=>e.role!=='seam'),p.events.filter(e=>e.role!=='seam'));
  assert.deepEqual(q.scoreEvents,p.scoreEvents);
  assert.deepEqual(grade(id,dbl),{...clean,seam:false,passed:false});
  assert.deepEqual(times(auditionPlan(id,edit(id,d,'seam',{value:'none'}),'teacher')),[]);
 }
});
test('every routing combination produces only its own audio and its own score, independent of identical transport time',()=>{
 for(const id of Object.keys(good)){
  const base=pack(id,good[id][0]),ref=auditionPlan(id,base,'teacher');
  for(let mask=0;mask<256;mask++){
   let d=base;
   const teacher=mask&15,learner=mask>>4;
   for(const [station,m] of [['teacher',teacher],['learner',learner]])for(const [i,t] of tracks.entries())d=route(id,d,station,t,!!(m&(1<<i)));
   const g=grade(id,d);
   assert.equal(g.passed,teacher===15&&learner===3);
   assert.equal(g.teacherAudio,(teacher&7)===7);assert.equal(g.learnerAudio,(learner&7)===3);
   assert.equal(g.teacherScore,teacher>=8);assert.equal(g.learnerScore,learner<8);
   for(const [st,m] of [['teacher',teacher],['learner',learner]]){
    const p=auditionPlan(id,d,st);
    assert.equal(p.durationMs,ref.durationMs);
    assert.deepEqual(p.events,ref.events.filter(e=>m&(1<<tracks.indexOf(e.track))));
    assert.deepEqual(p.scoreEvents,m&8?ref.scoreEvents:[]);
   }
  }
 }
});
test('invalid edits do not mutate packets and score-only inspection does not invent audio',()=>{
 const d=pack('guide',[2,18]),before=structuredClone(d);
 for(const a of [{type:'cut',startTick:9,endTick:18},{type:'route',station:'external',track:'answer',enabled:true},
  {type:'route',station:'teacher',track:'answer',enabled:1},{type:'seam',value:'unknown'},null]){
  assert.equal(update('guide',d,a),null);
 }
 assert.deepEqual(d,before);
 assert.equal(auditionPlan('guide',emptyDraft('guide'),'teacher'),null);
 assert.equal(auditionPlan('guide',d,'external'),null);
 let only=cut('guide',emptyDraft('guide'),2,18);
 only=route('guide',only,'learner','score');
 assert.equal(auditionPlan('guide',only,'learner').events.length,0);
 assert.equal(auditionPlan('guide',only,'learner').scoreEvents.length,5);
 assert.equal(auditionPlan('guide',only,'teacher').scoreEvents.length,0);
});
