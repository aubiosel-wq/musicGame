import test from 'node:test';import assert from 'node:assert/strict';
import {CASES,IDS,intervalSeries,contour,same,audio,grade} from '../src/contour-relay-model.js';
test('A/B adversarial comparisons match starts, ends, two opening intervals, timing and timbre across registers',()=>{
  for(const c of CASES){
    const a=audio(c,'A'),b=audio(c,'B');
    assert.equal(a[0].midi,b[0].midi);assert.equal(a.at(-1).midi,b.at(-1).midi);
    assert.deepEqual(a.slice(0,3).map(n=>n.midi),b.slice(0,3).map(n=>n.midi));
    assert.deepEqual(a.map(({at,dur,timbre})=>[at,dur,timbre]),b.map(({at,dur,timbre})=>[at,dur,timbre]));
    assert.notEqual(c.roots.R,c.roots.A);
    assert.equal(contour(c.offsets.A).filter((x,i)=>x!==contour(c.offsets.B)[i]).length,1);
  }
  assert.equal(new Set(CASES.map(c=>c.roots.A)).size,4);
});
test('direction identity is invariant under literal transposition and can survive changed internal semitone sizes',()=>{
  for(const c of CASES){
    const notes=audio(c,c.good).map(e=>e.midi),up=notes.map(x=>x+12);
    assert.deepEqual(contour(notes),contour(up));
    assert.deepEqual(contour(c.offsets.R),contour(c.offsets[c.good]));
    assert.equal(same(intervalSeries(c.offsets.R),intervalSeries(c.offsets[c.good])),c.id==='octave');
  }
});
test('correct candidate alone or correct endpoints alone cannot pass independent reconstruction',()=>{
  for(const c of CASES){
    const correct=Object.fromEntries(IDS.map(id=>[id,contour(c.offsets[id])]));
    assert.ok(grade(c,correct,c.good).passed);
    assert.ok(!grade(c,{},c.good).passed);
    const bad=c.good==='A'?'B':'A';correct[bad]=[...correct[c.good]];
    const result=grade(c,correct,c.good);
    assert.equal(result.by[bad].score,4);
    assert.equal(result.relationCorrect,true);assert.equal(result.passed,false);
  }
});
test('two-note replay preserves the true pair intervals without supplying the comparison answer',()=>{
  for(const c of CASES)for(const id of IDS)for(let i=0;i<5;i++){
    const all=audio(c,id),two=audio(c,id,i);
    assert.equal(two[0].at,0);
    assert.equal(two[1].at,all[i+1].at-all[i].at);
    assert.equal(two[1].midi-two[0].midi,intervalSeries(c.offsets[id])[i]);
    assert.deepEqual(two.map(n=>n.hz),all.slice(i,i+2).map(n=>n.hz));
  }
});
