import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,candidates,patchScore,checkConstraints,assess,audible,measureBeat} from '../src/breathing-score-model.js';
import {scoreMarkup} from '../src/breathing-score-notation.js';
const get=(c,id)=>candidates(c).find(n=>n.id===id);
test('independent cases identify the first actual violating half-beat, not the marked note onset or new entrance',()=>{
  assert.deepEqual(CASES.map(c=>checkConstraints(c)),[[9],[7],[9],[]]);
  assert.match(measureBeat(9),/第 2 小节第 1 拍后半拍/);
  assert.match(measureBeat(7),/第 1 小节第 4 拍后半拍/);
});
test('detection and correction are graded independently with multiple valid edits and mandatory no-op when safe',()=>{
  const [coach,bow,hold,safe]=CASES;
  for(const id of ['t2','t3'])assert.ok(assess(coach,'9',get(coach,id)).passed);
  assert.deepEqual([3,5,6,7,9].map(i=>assess(bow,'7',get(bow,'b'+i)).remedy),[false,true,true,true,false]);
  assert.deepEqual([2,3,4].map(i=>assess(hold,'9',get(hold,'t'+i)).remedy),[true,true,false]);
  const wrongSpot=assess(coach,'8',get(coach,'t3'));
  assert.equal(wrongSpot.location,false);assert.equal(wrongSpot.remedy,true);
  const badEdit=assess(bow,'7',get(bow,'b9'));
  assert.equal(badEdit.location,true);assert.equal(badEdit.remedy,false);
  assert.equal(assess(safe,'none',null).passed,false);
  assert.equal(assess(safe,'none',{kind:'none'}).passed,true);
  assert.equal(assess(safe,'none',get(safe,'t2')).remedy,false);
});
test('a legal repair preserves all pitches and onsets; off-limits operations are rejected',()=>{
  for(const c of CASES)for(const candidate of candidates(c)){
    const d=patchScore(c,candidate);
    assert.equal(d.legal,true);
    assert.deepEqual(d.notes.map(n=>[n.at,n.midi]),c.notes.map(n=>[n.at,n.midi]));
  }
  assert.equal(patchScore(CASES[0],{kind:'trim',noteId:0,len:1}).legal,false);
  assert.equal(patchScore(CASES[1],{kind:'bow',at:4}).legal,false);
});
test('before/after score audio is audible and changes only the authorized release or new bow accent',()=>{
  const coach=CASES[0],bow=CASES[1],safe=CASES[3];
  const A=audible(coach),B=audible(coach,get(coach,'t3'));
  assert.deepEqual(B.filter(e=>e.layer==='support'),A.filter(e=>e.layer==='support'));
  const a=A.filter(e=>e.layer==='line'),b=B.filter(e=>e.layer==='line');
  assert.deepEqual(b.map(e=>[e.at,e.hz]),a.map(e=>[e.at,e.hz]));
  assert.ok(Math.abs((a[3].dur-b[3].dur)-coach.beat/2)<1e-9);
  assert.ok(a.slice(0,3).every((x,i)=>x.dur===b[i].dur));
  const left=audible(bow,null,true),right=audible(bow,get(bow,'b6'),true);
  assert.deepEqual(right.map(e=>({...e,accent:false})),left);
  assert.equal(right.find(e=>e.accent).at,6*bow.beat/2);
  assert.deepEqual(audible(safe),audible(safe,{kind:'none'}));
});
test('notations draw original timing, actual shortened marks and review lines only after grading',()=>{
  const coach=CASES[0],bow=CASES[1],edit=patchScore(coach,get(coach,'t3'));
  const before=scoreMarkup(coach,coach.notes,coach.bows),after=scoreMarkup(coach,edit.notes,edit.bows);
  assert.match(before,/固定入口/);
  assert.match(before,/D5 2 拍/);assert.match(after,/D5 1.5 拍/);
  assert.ok(!before.includes('bs-svg-review'));assert.match(scoreMarkup(coach,coach.notes,coach.bows,9),/bs-svg-review/);
  assert.match(scoreMarkup(bow,bow.notes,[6]),/bs-svg-bow/);
});
