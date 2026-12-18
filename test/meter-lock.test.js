import assert from 'node:assert/strict';
import test from 'node:test';
import {SCENARIOS,regroup,gradeRoom,scoredAudio,previewAudio,reviewAudio} from '../src/meter-lock-model.js';
import {meterLockProject,meterSocketPoint,meterHandlePoint} from '../src/meter-lock-scene.js';
const {guide,transfer}=SCENARIOS;
const key=s=>regroup(s,s.after).targets.map(t=>t.seconds);
test('5/8 replaces the chamber grouping, eighth pulse, and first legal entry in the independent transfer',()=>{
 assert.notEqual(guide.step,transfer.step);
 assert.deepEqual([guide.before,guide.after],[2,3]);
 assert.deepEqual([transfer.before,transfer.after],[3,2]);
 assert.deepEqual(regroup(guide,3).targets.map(t=>t.tick),[13,15,18,20,23,25,28]);
 assert.deepEqual(regroup(transfer,2).targets.map(t=>t.tick),[15,17,20,22,25,27]);
 assert.equal(regroup(guide,3).targets[0].group,2);
 assert.equal(regroup(transfer,2).targets[0].bar,2);
 assert.equal(regroup(transfer,2).targets[0].group,1);
});
test('formal accompaniment is silent throughout every acceptance window and never serializes the answer timbre',()=>{
 for(const s of [guide,transfer]){
  const audio=scoredAudio(s),plan=regroup(s,s.after);
  assert.equal(audio.events[0].at,0);assert.equal(audio.duration,plan.duration);
  assert.equal(audio.events.some(e=>e.kind==='latch'),false);
  const after=audio.events.filter(e=>e.at>=plan.firstTick*s.step);
  assert.ok(after.every(e=>e.kind==='off'));
  for(const t of plan.targets)assert.ok(audio.events.every(e=>e.at+e.length<t.seconds-s.window||e.at>t.seconds+s.window));
  const half=after.map(e=>Math.round((e.at/s.step)%1*1000));assert.ok(half.every(e=>e===500));
  assert.equal(after.length,20);
 }
});
test('the old and new practice groups actually sound their different second accents; answer audio is review-only',()=>{
 for(const s of [guide,transfer]){
  for(const grp of [s.before,s.after]){
   const p=previewAudio(s,grp);
   assert.deepEqual(p.events.filter(e=>e.kind==='group').map(e=>Math.round(e.at/s.step)),[grp,5+grp]);
  }
  assert.deepEqual(reviewAudio(s).events.filter(e=>e.kind==='latch').map(e=>e.at),key(s));
 }
});
test('a missing or half-pulse-following strike fails; time tolerance is evaluated on the actual target',()=>{
 const k=key(transfer),miss=gradeRoom(transfer,k.slice(1));
 assert.equal(miss.hit,5);assert.equal(miss.missed,1);assert.equal(miss.pass,false);
 const following=k.map(t=>t+transfer.step*.5);
 const z=gradeRoom(transfer,following);assert.equal(z.hit,0);assert.equal(z.extras.length,6);
 assert.equal(gradeRoom(transfer,k.map(t=>t+transfer.window)).pass,true);
 assert.equal(gradeRoom(transfer,k.map(t=>t+transfer.window+.002)).pass,false);
});
test('duplicate windows receive zero credit and old-group, premature, or stray strikes never rescue the round',()=>{
 const g=key(guide);
 assert.equal(gradeRoom(guide,g).pass,true);assert.equal(gradeRoom(guide,[-.05,...g]).pass,false);
 const dup=gradeRoom(guide,[g[0]-.02,...g]);
 assert.equal(dup.hit,6);assert.equal(dup.repeated,1);assert.equal(dup.extras[0].reason,'duplicate');assert.equal(dup.targets[0].state,'repeated');
 assert.equal(gradeRoom(guide,[...g,7.6]).pass,false);
 assert.equal(gradeRoom(guide,g,{overflow:1}).pass,false);
 assert.equal(gradeRoom(guide,regroup(guide,2).targets.map(t=>t.seconds),{split:2}).pass,false);
});

test('the mechanical handle and both split sockets project on screen at desktop and mobile',()=>{
 for(const [w,h] of [[873,448],[294,201]]){
  const p=meterLockProject(w,h),targets=[meterSocketPoint(p,2),meterSocketPoint(p,3),meterHandlePoint(p)];
  for(const [x,y,z] of targets)assert.ok(x>0&&x<w&&y>0&&y<h&&z>0);
  for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++)assert.ok(Math.hypot(targets[i][0]-targets[j][0],targets[i][1]-targets[j][1])>21);
 }
});
