import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,targetSegments,assess,events,validDraft,tiesTo} from '../src/tie-engraving-model.js';

test('a weak attack exposes the assigned middle beat or barline and not a spurious reattack',()=>{
  assert.deepEqual(targetSegments(CASES[0]),[{at:3,length:1,tie:true},{at:4,length:2,tie:false}]);
  assert.deepEqual(targetSegments(CASES[1]),[{at:5,length:1,tie:true},{at:6,length:3,tie:false}]);
  for(const c of CASES){const d=targetSegments(c);assert.deepEqual(assess(c,d),{time:true,written:true,joined:true,passed:true});
    assert.deepEqual(events(c,d),[{at:c.start,length:c.length,midi:c.pitch}]);}
});
test('a long unsplit value sounds correctly but hides the beat and fails notation',()=>{
  for(const c of CASES){
    const d=[{at:c.start,length:c.length,tie:false}];
    assert.deepEqual(assess(c,d),{time:true,written:false,joined:false,passed:false});
    assert.deepEqual(events(c,d),[{at:c.start,length:c.length,midi:c.pitch}]);
  }
});
test('two correct symbols without a tie reattack and therefore fail the linkage column',()=>{
  for(const c of CASES){
    const d=targetSegments(c).map(x=>({...x,tie:false}));
    assert.deepEqual(assess(c,d),{time:true,written:true,joined:false,passed:false});
    assert.equal(events(c,d).length,2);
  }
});
test('overlaps, dangling ties and truncated duration are not accepted',()=>{
  const c=CASES[0],d=targetSegments(c);
  assert.equal(assess(c,[...d,{at:4,length:1,tie:true}]).passed,false);
  assert.equal(assess(c,d.map(x=>({...x,tie:true}))).joined,false);
  assert.equal(assess(c,[d[0]]).time,false);
});

test('an overlapping editable draft cannot claim a sounding tie across an intermediate attack',()=>{
  const c=CASES[0],d=[{at:3,length:3,tie:true},{at:4,length:1,tie:false},{at:6,length:1,tie:false}];
  assert.equal(validDraft(c,d),false);
  assert.equal(tiesTo(d[0],d[1]),false);
  assert.equal(assess(c,d).passed,false);
  assert.deepEqual(events(c,d),[]);
});
