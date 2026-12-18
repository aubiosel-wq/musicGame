import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,demonstration,gradeDevelopment,developmentPlan,measureView,toolEvents,writeBatch} from '../src/development-workbench-model.js';
import {workbenchTargets} from '../src/development-workbench-scene.js';

const {guided,transfer}=CASES;
const second={sequence:7,fragment:'tail',at:2,fragmentShift:-5,augment:5,echo:-5,tonic:74};

test('new motif, key, meter, timing and phrase shape are independently changed in the held-out exercise',()=>{
  assert.notEqual(guided.tonic,transfer.tonic);assert.notEqual(guided.bpm,transfer.bpm);
  assert.equal(guided.ticks,8);assert.equal(transfer.ticks,6);
  assert.notDeepEqual(guided.motif.map(n=>[n.at,n.len]),transfer.motif.map(n=>[n.at,n.len]));
  const intervals=(room)=>room.motif.slice(1).map((n,i)=>n.pitch-room.motif[i].pitch);
  assert.notDeepEqual(intervals(guided),intervals(transfer));
  assert.equal(gradeDevelopment(transfer,demonstration(guided)).passed,false);
});
test('at least two held-out realizations pass four distinct timed relationships through all six measures',()=>{
  const a=demonstration(transfer),b=demonstration(transfer,second);
  assert.notDeepEqual(a,b);
  for(const notes of [a,b]){
    const report=gradeDevelopment(transfer,notes);
    assert.equal(report.passed,true);
    assert.equal(report.rows.filter(r=>r.pitch&&r.rhythm).length,4);
    assert.equal(report.notes,15);
    assert.ok(Array.from({length:6},(_,i)=>measureView(transfer,notes,i)).every(slice=>slice.length));
  }
  assert.equal(gradeDevelopment(guided,demonstration(guided)).passed,true);
});
test('recognizable pitch copying without timed expansion fails; extending only durations still fails',()=>{
  const approved=demonstration(guided);
  const keep=approved.filter(e=>e.at<24||e.at>=40);
  const early=toolEvents(guided,{tool:'copy',bar:3});
  const close=gradeDevelopment(guided,[...keep,...early]);
  assert.deepEqual(close.rows.find(r=>r.id==='augmentation'),{id:'augmentation',pitch:true,rhythm:false,detail:null});
  assert.equal(close.passed,false);
  const spanOnly=gradeDevelopment(guided,[...keep,...early.map(e=>({...e,len:e.len*2}))]);
  assert.equal(spanOnly.rows[2].rhythm,false);
  assert.equal(gradeDevelopment(guided,[...keep,...early.map(e=>({...e,at:24+(e.at-24)*2}))]).rows[2].rhythm,false);
});
test('wrong but plausible fragment and copying the opening literal ending both fail independent objectives',()=>{
  const first=demonstration(transfer);
  const bad=first.map(n=>n.at===13?{...n,pitch:n.pitch+1}:n);
  const fragment=gradeDevelopment(transfer,bad);
  assert.equal(fragment.rows[1].pitch,false);
  assert.equal(fragment.rows[1].rhythm,true);
  assert.equal(fragment.rows[3].pitch,true);
  const noLeading=first.map(n=>n.at===33?{...n,pitch:n.pitch-1}:n);
  const closure=gradeDevelopment(transfer,noLeading);
  assert.equal(closure.rows[3].pitch,false);
  assert.equal(closure.rows[3].rhythm,true);
  assert.equal(closure.passed,false);
});
test('tool batches are atomic: locked source, existing attacks, held tones, and out-of-bounds all reject',()=>{
  assert.equal(writeBatch(guided,[],[{at:1,pitch:65,len:1}]),null);
  const shelf=writeBatch(guided,[],toolEvents(guided,{tool:'double',bar:3}));
  assert.ok(shelf.length===4);
  assert.equal(writeBatch(guided,shelf,[{at:31,pitch:77,len:1}]),null);
  assert.equal(writeBatch(guided,shelf,[{at:30,pitch:72,len:4}],{replace:true}).find(e=>e.at===30).pitch,72);
  assert.equal(writeBatch(guided,shelf,[{at:48,pitch:73,len:1}]),null);
  assert.equal(writeBatch(guided,shelf,[{at:40,pitch:86,len:1}]),null);
});
test('cross-measure augmentation engraves two visible pieces but schedules one full tone without reattack',()=>{
  const piece=demonstration(guided),a=measureView(guided,piece,3).at(-1),b=measureView(guided,piece,4)[0];
  assert.equal(a.at,b.at);assert.equal(a.pitch,b.pitch);
  assert.equal(a.tieOut,true);assert.equal(b.tieIn,true);
  assert.equal(a.duration+b.duration,4);
  const plan=developmentPlan(guided,piece,'stage');
  const sustained=plan.events.filter(n=>n.voice==='melody'&&n.at===a.at);
  assert.equal(sustained.length,1);assert.equal(sustained[0].span,plan.unit*4);
  assert.ok(!plan.events.some(n=>n.voice==='melody'&&n.at===32));
  assert.deepEqual(plan.events.filter(n=>n.voice==='melody'),developmentPlan(guided,piece,'line').events);
});
test('six projected measure placements are on screen and have stable ordering',()=>{
  for(const [w,h] of [[300,182],[366,217],[836,378]]){
    const placements=workbenchTargets(w,h);
    assert.deepEqual(placements.map(n=>n.index),[0,1,2,3,4,5]);
    assert.ok(placements.every(({center:[x,y]})=>x>22&&x<w-22&&y>22&&y<h-22));
  }
});
