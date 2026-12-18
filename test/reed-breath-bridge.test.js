import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUNDS,BREATH,slot,revise,take,assess,schedule} from '../src/reed-breath-bridge-model.js';
import {markAt,laneLabelAt,PAGE_SIZE} from '../src/reed-breath-bridge-scene.js';
const guide=[[6,23],[9,26]],guide2=[[9,25],[6,27]];
const held=[[3,14,32],[1,12,34]],held2=[[10,21,34],[8,19,36]];
test('two original room schedules each allow decisively different authored solutions',()=>{
 for(const [r,options] of [[ROUNDS.guide,[guide,guide2]],[ROUNDS.transfer,[held,held2]]]){
  assert.notDeepEqual(options[0],options[1]);
  for(const draft of options)assert.equal(assess(r,draft).pass,true);
  assert.equal(assess(r,[]).pass,false);
 }
});
test('mutual breath fixture otherwise meets both players budgets while punching four holes in continuous score',()=>{
 const r=ROUNDS.guide,result=assess(r,[[6,23],[6,23]]);
 assert.deepEqual(result.issues.map(e=>[e.code,e.t]),[['hole',6],['hole',7],['hole',23],['hole',24]]);
 assert.equal(result.stats.every(st=>st.every(x=>x.k===x.count&&x.max<=x.cap)),true);
});
test('swapping the roles does not fix protected parts even when continuous coverage is exact',()=>{
 for(const [r,draft] of [[ROUNDS.guide,guide],[ROUNDS.transfer,held]]){
  const swapped=[...draft].reverse(),pass=assess(r,draft),bad=assess(r,swapped);
  assert.equal(pass.pass,true);assert.equal(bad.pass,false);
  assert.equal(bad.issues.some(x=>x.code==='exposed'),true);
  assert.equal(bad.issues.some(x=>x.code==='hole'),false);
 }
});
test('written rests survive rendering, every unmarked note span has at least one valid sounding part',()=>{
 for(const [r,draft] of [[ROUNDS.guide,guide],[ROUNDS.transfer,held]]){
  const score=take(r,draft),[a,b]=r.shared;
  assert.deepEqual(score.filter(x=>x.midi===null).map(x=>x.t),Array.from({length:b-a},(_,i)=>a+i));
  for(const row of score)assert.equal(row.heard.some(Boolean),row.midi!==null);
  for(const s of schedule(r,draft).segments){
   assert.ok(s.to<=a||s.from>=b);
   assert.equal(s.when,s.from*r.step);assert.equal(s.stop,s.to*r.step);
   for(let t=s.from;t<s.to;t++){assert.equal(score[t].heard[s.i],true);assert.equal(score[t].midi,s.midi);}
  }
  assert.ok(schedule(r,draft,0).segments.every(x=>x.i===0));assert.ok(schedule(r,draft,1).segments.every(x=>x.i===1));
 }
});
test('bounds require a sounding cell around each phrase edge, no overlap or end spill, revisions are immutable',()=>{
 const r=ROUNDS.guide,d=[[],[]];
 assert.equal(slot(r,0),null);assert.equal(slot(r,14),null);assert.equal(slot(r,18),null);assert.equal(slot(r,32),null);
 assert.ok(slot(r,1));assert.equal(BREATH,2);
 const updated=revise(r,d,0,6);assert.deepEqual(updated,[[6],[]]);assert.deepEqual(d,[[],[]]);
 assert.deepEqual(revise(r,updated,0,6),[[],[]]);
 assert.equal(assess(r,[[6,8,23],[9,26]]).issues.some(x=>x.code==='self-gap'),true);
});
test('projection keeps 16 time targets visible and ordered in two distinct lanes',()=>{
 for(const [w,h] of [[270,240],[320,245],[680,370],[960,370]]){
  const lanes=[0,1].map(r=>Array.from({length:PAGE_SIZE},(_,i)=>markAt(w,h,r,i)));
  for(const marks of lanes)for(const [i,[x,y]] of marks.entries()){
   assert.ok(x>10&&x<w-10&&y>20&&y<h-20,[w,h,i,x,y]);
   if(i)assert.ok(x-marks[i-1][0]>=25,[w,h,i,x]);
  }
  assert.ok(lanes[1][0][1]>lanes[0][0][1]+46);
  for(let row=0;row<2;row++){
   const [x,y]=laneLabelAt(w,h,row);
   assert.ok(x>=12&&x<w-12&&y>=9);
   assert.equal(x,lanes[row][0][0]);assert.ok(lanes[row][0][1]-y>=21);
  }
 }
});
