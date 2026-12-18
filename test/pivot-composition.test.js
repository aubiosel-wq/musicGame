import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,blankDraft,chord,chooseVoicing,gradeComposition,identify,modelDraft,compositionPlan,analysisName,pc} from '../src/pivot-composition-model.js';
import {compositionTargets} from '../src/pivot-composition-scene.js';

test('both keys allow literal common triads in different justified bass inversions',()=>{
  for(const room of Object.values(CASES)){
    const wide=modelDraft(room),minor=modelDraft(room,{pivot:5,pred:1});
    assert.notDeepEqual(wide.upper,minor.upper);
    for(const [d,expected,index] of [[wide,[0,3],0],[minor,[5,1],1]]){
      const verdict=gradeComposition(room,d);
      assert.deepEqual(verdict.typed,{chordBass:true,pivot:true,arrival:true});
      assert.deepEqual(verdict.actualRoles,expected);
      assert.equal(verdict.rows[0].inversion,index);
    }
  }
});
test('a shared bass note and a recognizable old IV do not make a common-chord pivot',()=>{
  const room=CASES.transfer,solution=modelDraft(room);
  const wrong=chord(room.home,3,{flatNames:true});
  solution.upper[0]=chooseVoicing(room.bass[2],wrong);
  const r=gradeComposition(room,solution);
  assert.equal(r.typed.chordBass,true);
  assert.equal(r.identity,false);assert.equal(r.typed.pivot,false);
  assert.equal(r.typed.arrival,true);
  assert.equal(analysisName(room,room.bass[2],wrong),'A♭ / E♭');
});
test('real pitch-set and fixed bass, not the written role label, determine chord admissibility',()=>{
  const room=CASES.guided,d=modelDraft(room);
  d.upper[0][0]=d.upper[0][1];
  assert.equal(gradeComposition(room,d).typed.chordBass,false);
  assert.equal(gradeComposition(room,d).passed,false);
  const good=modelDraft(room);good.roles=[4,0];
  assert.deepEqual(gradeComposition(room,good).typed,{chordBass:true,pivot:false,arrival:true});
  assert.equal(identify(room,room.bass[2],[56,61,66]).recognized,null);
});
test('an exact first target cadence plus tonic final root does not waive second confirmation',()=>{
  for(const room of Object.values(CASES)){
    const short=modelDraft(room,{brief:true}),full=modelDraft(room);
    assert.deepEqual(short.upper.slice(0,4),full.upper.slice(0,4));
    const grade=gradeComposition(room,short);
    assert.deepEqual(grade.typed,{chordBass:true,pivot:true,arrival:false});
    assert.equal(grade.first,true);assert.equal(grade.confirm,false);
    assert.equal(grade.rows[5].recognized.root,room.target.tonic);
  }
});
test('second root-position V7 to I with wrong tendency motion is independently rejected',()=>{
  const room=CASES.transfer,d=modelDraft(room);
  d.upper[5]=[53,58,62];
  const r=gradeComposition(room,d);
  assert.equal(r.typed.chordBass,true);assert.equal(r.typed.pivot,true);
  assert.equal(r.first,true);assert.equal(r.confirm,false);
  assert.equal(r.secondMotion.leading,false);
  assert.equal(room.home.pcs.includes(pc(room.bass[3])),false);
  assert.equal(room.target.pcs.includes(pc(room.bass[3])),true);
});
test('bass-only and differently harmonized browser plans preserve the same bass harmonization context',()=>{
  const room=CASES.transfer,bass=compositionPlan(room,blankDraft(),'bass');
  assert.equal(bass.events.length,8);
  assert.notDeepEqual(room.bass,CASES.guided.bass);assert.notDeepEqual(room.timing,CASES.guided.timing);
  const a=compositionPlan(room,modelDraft(room)),b=compositionPlan(room,modelDraft(room,{pivot:5,pred:1}));
  assert.deepEqual(a.events.filter(e=>e.part==='bass'),bass.events);
  assert.deepEqual(b.events.filter(e=>e.part==='bass'),bass.events);
  assert.notDeepEqual(a.events.filter(e=>e.part!=='bass'),b.events.filter(e=>e.part!=='bass'));
  assert.equal(a.events.filter(e=>e.slot>=0&&e.part!=='bass').length,18);
});
test('all projected cells stay visible at common viewport sizes',()=>{
  for(const [w,h] of [[294,177],[367,222],[840,379]]){
    const targets=compositionTargets(w,h,modelDraft(CASES.transfer));
    assert.equal(targets.length,18);
    assert.ok(targets.every(({center:[x,y]})=>x>10&&x<w-10&&y>10&&y<h-10));
  }
});
