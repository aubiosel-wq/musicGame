import test from 'node:test';
import assert from 'node:assert/strict';
import {REGISTER,GAP,GUIDE,TRANSFER,DEMOS,blankDraft,optimalPaths,gradeGuides,gradeHearing,guideTonePlan,nameOf} from '../src/guide-tone-chamber-model.js';
import {chamberTargets} from '../src/guide-tone-chamber-scene.js';

test('major ii–V–I guide tones allow several global optima rather than one memorized voicing',()=>{
  for(const [room,count] of [[GUIDE,3],[TRANSFER,2]]){
    const {min,paths}=optimalPaths(room);
    assert.equal(min,2);assert.equal(paths.length,count);
    for(const path of paths)assert.equal(gradeGuides(room,path).passed,true);
    const ambiguity=new Set(paths.map(JSON.stringify));assert.equal(ambiguity.size,count);
  }
  const narrow=gradeGuides(GUIDE,DEMOS.guideClose);
  assert.deepEqual(narrow.moves.map(x=>x.distances),[[0,1],[1,0]]);
  assert.deepEqual(narrow.voicings.map(x=>x.roles),[['third','seventh'],['seventh','third'],['third','seventh']]);
});
test('wider renditions preserve correct thirds, sevenths and register but fail the stated closest-motion objective',()=>{
  for(const [room,draft] of [[GUIDE,DEMOS.guideWide],[TRANSFER,DEMOS.transferA]]){
    const result=gradeGuides(room,draft);
    assert.ok(result.voicings.every(x=>x.ok));
    assert.ok(result.moves.every(x=>x.linked));
    assert.ok(result.total>result.min);assert.equal(result.passed,false);
  }
  assert.equal(gradeGuides(TRANSFER,DEMOS.transferB).passed,true);
});
test('crossing, duplicate chord roles, root use, wrong ordering and bad role links are rejected independently',()=>{
  const crossed=[[60,53],[53,59],[52,59]];
  assert.equal(gradeGuides(GUIDE,crossed).voicings[0].shape,false);
  assert.equal(gradeGuides(GUIDE,[[53,65],[53,59],[52,59]]).voicings[0].distinct,false);
  assert.equal(gradeGuides(GUIDE,[[50,60],[53,59],[52,59]]).voicings[0].distinct,false);
  assert.equal(gradeGuides(GUIDE,[[41,60],[53,59],[52,59]]).voicings[0].ranged,false);
  const wrongLink=gradeGuides(GUIDE,[[53,60],[59,65],[59,64]]);
  assert.equal(wrongLink.voicings.every(x=>x.ok),true);assert.equal(wrongLink.moves[0].linked,false);
  assert.equal(gradeGuides(TRANSFER,[[56,63],[56,62],[55,62]]).voicings[0].orientation,false);
  assert.equal(gradeGuides(TRANSFER,blankDraft()).passed,false);
  assert.deepEqual(REGISTER,[50,74]);assert.deepEqual(GAP,[3,12]);
});
test('A/B differs only in guide voice octave realization, not bass, timing, or pitch classes',()=>{
  const a=guideTonePlan(TRANSFER,DEMOS.transferA),b=guideTonePlan(TRANSFER,DEMOS.transferB);
  assert.equal(a.duration,b.duration);
  assert.deepEqual(a.events.map(n=>({...n,pitch:n.pitch%12})),b.events.map(n=>({...n,pitch:n.pitch%12})));
  assert.deepEqual(a.events.filter(n=>n.voice==='bass'),b.events.filter(n=>n.voice==='bass'));
  assert.deepEqual(gradeHearing(['A','B'],'A'),{passed:false});
  assert.deepEqual(gradeHearing(['A','B'],'B'),{passed:true});
  assert.equal(gradeHearing(['B'],'B'),null);
});
test('solo stems use the same notes and onsets as their combined mix',()=>{
  for(const [room,voices] of [[GUIDE,DEMOS.guideClose],[TRANSFER,DEMOS.transferB]]){
    const full=guideTonePlan(room,voices);
    for(const voice of ['bass','low','high']){
      const solo=guideTonePlan(room,voices,[voice]);
      assert.equal(solo.duration,full.duration);
      assert.deepEqual(solo.events,full.events.filter(e=>e.voice===voice));
    }
  }
  assert.equal(nameOf(63,true),'E♭4');assert.equal(nameOf(68,true),'A♭4');
  assert.equal(guideTonePlan(GUIDE,blankDraft(),['high']).events.length,0);
});
test('empty and extreme-register stage note centers remain hittable on mobile and desktop',()=>{
  for(const [w,h] of [[294,180],[366,221],[840,381]]){
    for(const draft of [blankDraft(),[[50,74],[50,74],[50,74]]]){
      const marks=chamberTargets(w,h,draft);
      assert.equal(marks.length,6);
      assert.ok(marks.every(({x,y,r})=>x>r&&x<w-r&&y>0&&y<h));
    }
  }
});
