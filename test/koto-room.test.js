import test from 'node:test';
import assert from 'node:assert/strict';
import {STRINGS,HIRA,COACH,TRANSFERS,TOLERANCE,frequency,name,offset,pitch,length,cents,bridgeX,grade,makePlan,visibleTarget} from '../src/koto-room-model.js';

test('the documented pitch-class pattern and octave-below first string are explicit',()=>{
  assert.equal(STRINGS.length,13);
  assert.deepEqual(HIRA.map(name),['D3','G3','A3','B♭3','D4','E♭4','G4','A4','B♭4','D5','E♭5','G5','A5']);
  assert.equal(HIRA[4]-HIRA[0],12);
  assert.equal(HIRA[6]-HIRA[1],12);
  assert.match(COACH.name,/平調子/);
});
test('shortening bridge length raises frequency in the constant-tension model',()=>{
  assert.ok(bridgeX(51)<bridgeX(50));
  assert.equal(frequency(69),440);
  assert.ok(Math.abs(length(62)*2-length(50))<1e-12);
  assert.ok(Math.abs(length(55)*frequency(55)-length(60)*frequency(60))<1e-10);
});
test('transfers shift one whole pitch setup, changing the subset and drift',()=>{
  assert.equal(TRANSFERS.length,2);
  for(const study of TRANSFERS){
    assert.notEqual(study.shift,0);
    assert.notDeepEqual(study.adjustable,COACH.adjustable);
    assert.deepEqual(study.target.map((n,i)=>n-HIRA[i]),Array(13).fill(study.shift));
    assert.ok(study.adjustable.every((i)=>study.start[i]!==study.target[i]));
  }
});
test('cent tolerances and slider bounds are meaningful; noneditable pitches remain pinned',()=>{
  assert.equal(TOLERANCE,10);
  assert.equal(offset(-200),-150);
  assert.equal(offset(18),20);
  assert.equal(pitch(COACH,1,150),COACH.target[1]);
  for(const study of [COACH,...TRANSFERS]){
    const changes=study.target.map((n,i)=>cents(n,study.start[i]));
    assert.ok(grade(study,changes).passed);
    const near=changes.slice();near[study.adjustable[0]]+=10;
    assert.ok(grade(study,near).passed);
    near[study.adjustable[0]]+=5;
    assert.equal(grade(study,near).passed,false);
  }
});
test('A/B visits the hidden reference frequency then the actual adjusted frequency',()=>{
  for(const s of [COACH,...TRANSFERS]){
    const i=s.adjustable[0],adjustments=Array(13).fill(0);adjustments[i]=45;
    const plan=makePlan(s,adjustments,i,'compare');
    assert.deepEqual(plan.events.map(({source,when})=>[source,when]),[['reference',0],['mine',.83]]);
    assert.equal(plan.events[0].frequency,frequency(s.target[i]));
    assert.equal(plan.events[1].frequency,frequency(pitch(s,i,45)));
    const mini=makePlan(s,adjustments,i,'phrase');
    assert.ok(mini.events.every((n)=>n.source==='mine'&&n.frequency===frequency(pitch(s,n.index,adjustments[n.index]))));
    assert.equal(visibleTarget(s,i,false,false),null);
    assert.equal(visibleTarget(s,i,false,true),s.target[i]);
  }
});
