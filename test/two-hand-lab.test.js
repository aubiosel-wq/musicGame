import test from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES,RIGHT,twoHandPlan,neutralClicks,audition,hz,gradeHand,gradePerformance} from '../src/two-hand-lab-model.js';
import {notationEvents,renderMeasure,textNote} from '../src/two-hand-lab-notation.js';
const fresh=(p)=>({left:p.left.map(t=>({...t})),right:p.right.map(t=>({...t}))});
test('each arrangement keeps eight distinct left pulses, shifts right phrasing, and schedules neutral scored clicks only',()=>{
  for(const c of EXERCISES){
    const r=twoHandPlan(c),beats=neutralClicks(r);
    assert.deepEqual(r.left.map(n=>n.at),[0,1,2,3,4,5,6,7]);
    assert.ok(r.left.every(n=>n.midi===c.pedal));
    assert.ok(r.right.every(n=>RIGHT.some(key=>key.midi===n.midi)));
    assert.equal(beats.length,10);assert.equal(beats.filter(n=>n.count).length,2);
    assert.equal(beats[2].second,0);
    assert.deepEqual(beats.slice(2).map(n=>n.second),r.left.map(n=>n.second));
    assert.ok(beats.every(e=>e.frequency!==hz(c.pedal)&&r.right.every(n=>e.frequency!==hz(n.midi))));
    assert.ok(r.pulsePairs.length>=2&&r.meetings.length>=2);
  }
  assert.equal(new Set(EXERCISES.map(c=>c.bpm)).size,4);
  assert.equal(new Set(EXERCISES.map(c=>c.right.map(n=>n[0]).join(','))).size,4);
});
test('left and right A/B serialize identically to the corresponding mixed simultaneous notes',()=>{
  for(const c of EXERCISES){
    const plan=twoHandPlan(c),left=audition(plan,'left'),right=audition(plan,'right');
    const mix=audition(plan);
    assert.deepEqual(mix.filter(n=>n.voice==='left'),left);
    assert.deepEqual(mix.filter(n=>n.voice==='right'),right);
    assert.equal(mix.length,left.length+right.length);
    for(const meet of plan.meetings)assert.equal(left[meet.left].second,right[meet.right].second);
    for(const n of mix){assert.equal(n.frequency,hz(n.midi));assert.ok(Math.abs(n.length/plan.beat-n.dur*.88)<1e-9);}
  }
});
test('synchronized taps pass, and moving a simultaneous tap to the other hand cannot cross-credit',()=>{
  for(const e of EXERCISES){
    const plan=twoHandPlan(e),testData=fresh(plan),t=plan.meetings[0];
    assert.ok(gradePerformance(plan,testData).passed);
    const [moved]=testData.left.splice(t.left,1);testData.right.push(moved);
    const r=gradePerformance(plan,testData);
    assert.equal(r.passed,false);assert.equal(r.left.hits,7);assert.equal(r.right.extras,1);
    assert.equal(r.entries[0].separation,null);
  }
});
test('pitch and time are independent and a duplicate cannot preferentially rescue a closer wrong pitch',()=>{
  const plan=twoHandPlan(EXERCISES[0]),right=plan.right;
  const data=[...right.map(t=>({...t}))];
  data[1].midi=60;
  data.push({...right[1],second:right[1].second-.087});
  const result=gradeHand(right,data,plan.tolerance);
  assert.equal(result.hits,right.length);
  assert.equal(result.pitches,right.length-1);
  assert.equal(result.extras,1);
  assert.equal(result.details[1].ms,0);
  assert.equal(result.details[1].tap.midi,60);
});
test('individually in-window taps can still fail continuity and togetherness',()=>{
  const p=twoHandPlan(EXERCISES[0]),d=fresh(p);
  d.left[1].second-=.086;d.left[2].second+=.087;
  d.left[0].second-=.075;d.right[0].second+=.042;
  const r=gradePerformance(p,d);
  assert.equal(r.left.hits,p.left.length);assert.equal(r.right.hits,p.right.length);
  assert.ok(!r.efforts[0].kept&&r.efforts[0].spread===173);
  assert.ok(!r.entries[0].together&&r.entries[0].separation===117);
  assert.equal(r.passed,false);
});
test('syncopated durations cross the beat as tied eighths while the target counts a single attack',()=>{
  const plan=twoHandPlan(EXERCISES[0]),events=notationEvents('right',plan.right,0);
  const tied=events.filter(e=>e.index===1);
  assert.deepEqual(tied.map(e=>[e.at,e.dur,e.midi,Boolean(e.tie),Boolean(e.tied)]),[[1.5,.5,67,true,false],[2,.5,67,false,true]]);
  assert.equal(plan.right.filter(e=>e.midi===67&&e.at>=1.5&&e.at<=2).length,1);
  assert.match(textNote(plan.right[1]),/后半拍.*两个八分同音相连/);
  assert.match(renderMeasure(plan,0),/class="th-tie"/);
  for(const e of EXERCISES){
    const p=twoHandPlan(e);
    for(const m of [0,1])for(const cue of ['left','right']){
      const symbols=notationEvents(cue,p[cue],m);
      assert.equal(symbols.reduce((total,s)=>total+s.dur,0),4);
      assert.ok(!renderMeasure(p,m).includes('NaN'));
    }
  }
});
