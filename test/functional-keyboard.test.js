import test from 'node:test';
import assert from 'node:assert/strict';
import {REGISTER,SLOTS,GUIDE_SAMPLE,EXERCISES,blankLine,gradeBass,suggestedClasses,accompanimentPlan,noteName} from '../src/functional-keyboard-model.js';
import {keyboardStageTargets} from '../src/functional-keyboard-scene.js';
import {melodyMarkup,melodyWords} from '../src/functional-keyboard-notation.js';

const guideOther=[36,43,null,45,48,null,43,50,47,48,43];
const transferOne=[50,45,null,47,42,null,49,45,49,50,45];
const transferTwo=[38,45,null,47,54,null,49,52,51,50,45];

test('both exercises accept well-formed but different octave placements and chromatic approaches',()=>{
  assert.equal(gradeBass(EXERCISES.guided,GUIDE_SAMPLE).passed,true);
  assert.equal(gradeBass(EXERCISES.guided,guideOther).passed,true);
  assert.equal(gradeBass(EXERCISES.transfer,transferOne).passed,true);
  assert.equal(gradeBass(EXERCISES.transfer,transferTwo).passed,true);
  assert.notDeepEqual(transferOne,transferTwo);
  assert.equal(gradeBass(EXERCISES.transfer,GUIDE_SAMPLE).passed,false);
  assert.equal(gradeBass(EXERCISES.guided,blankLine()).passed,false);
});
test('slash-note inversions are strong-beat requirements, not replacement harmonic roots',()=>{
  const error=[...GUIDE_SAMPLE];error[3]=41;
  const guide=gradeBass(EXERCISES.guided,error);
  assert.deepEqual(guide.strong,[true,false,true,true]);
  assert.deepEqual(guide.support,[true,true,true,true]);
  assert.equal(guide.links[0].state,'unresolved');assert.equal(guide.passed,false);
  assert.deepEqual(suggestedClasses(EXERCISES.guided,SLOTS[3]),[9]);
  assert.deepEqual(suggestedClasses(EXERCISES.guided,SLOTS[4]),[5,0]);
  assert.deepEqual(suggestedClasses(EXERCISES.transfer,SLOTS[6]),[1]);
  assert.deepEqual(suggestedClasses(EXERCISES.transfer,SLOTS[7]),[9,4]);
});
test('optional accents may be left blank but the line needs at least one genuine link into a correct anchor',()=>{
  const noApproach=guideOther.slice();noApproach[8]=null;
  const unlinked=gradeBass(EXERCISES.guided,noApproach);
  assert.equal(unlinked.connections,0);assert.equal(unlinked.passed,false);
  assert.equal(unlinked.links.every(x=>x.state==='unused'),true);
  for(const candidate of [45,48]){
    const wrong=guideOther.slice();wrong[8]=candidate;
    assert.equal(gradeBass(EXERCISES.guided,wrong).links[2].state,'unresolved');
  }
  assert.equal(gradeBass(EXERCISES.guided,guideOther).links[2].distance,1);
  const wholeStep=guideOther.slice();wholeStep[8]=46;
  assert.equal(gradeBass(EXERCISES.guided,wholeStep).passed,true);
});
test('pitch classes alone cannot excuse out-of-range or excessive leaps',()=>{
  const outside=guideOther.slice();outside[0]=24;
  assert.deepEqual(gradeBass(EXERCISES.guided,outside).invalid,[0]);
  const forcedLeap=guideOther.slice();forcedLeap[1]=55;
  const verdict=gradeBass(EXERCISES.guided,forcedLeap);
  assert.deepEqual(verdict.support,[true,true,true,true]);
  assert.ok(verdict.leaps.some(({from,to})=>from===0&&to===1));
  assert.equal(verdict.passed,false);
});
test('combined playback retains fixed melody/harmony and authentic synthetic editable MIDI pitches',()=>{
  for(const [id,draft] of [['guided',GUIDE_SAMPLE],['transfer',transferTwo]]){
    const work=EXERCISES[id],combined=accompanimentPlan(work,draft),reference=accompanimentPlan(work,draft,{mode:'reference'});
    const bass=accompanimentPlan(work,draft,{mode:'bass'});
    assert.deepEqual(combined.events.filter(e=>e.kind!=='bass'),reference.events);
    assert.deepEqual(combined.events.filter(e=>e.kind==='bass'),bass.events);
    assert.equal(bass.events.length,draft.filter(Number.isInteger).length);
    for(const event of bass.events){
      const slot=SLOTS[event.slot];
      assert.equal(event.at,(slot.bar*4+slot.beat)*combined.beat);
      assert.equal(event.pitch,draft[event.slot]);
      assert.ok(event.length>0&&event.length<=combined.beat*1.8);
    }
    assert.equal(reference.events.filter(e=>e.kind==='harmony').every(e=>e.pitch>=60||e.pitch===59),true);
    assert.equal(combined.events.at(0).at,0);
  }
  assert.notEqual(EXERCISES.guided.tempo,EXERCISES.transfer.tempo);
  assert.ok(exactBars(EXERCISES.guided)&&exactBars(EXERCISES.transfer));
});
const exactBars=(work)=>work.bars.every(bar=>bar.notes.reduce((sum,n)=>sum+n.length,0)===4);
test('both octaves and every editable 3D chord-slot center remain inside the stage',()=>{
  for(const [w,h] of [[290,180],[366,224],[836,381]]){
    const {keys,slots}=keyboardStageTargets(w,h);
    assert.deepEqual(keys.map(k=>k.note).sort((a,b)=>a-b),Array.from({length:24},(_,i)=>REGISTER[0]+i));
    assert.equal(slots.length,11);
    assert.ok([...keys,...slots].every(({center:[x,y]})=>x>0&&y>0&&x<w&&y<h));
  }
  assert.ok(melodyMarkup(EXERCISES.transfer,EXERCISES.transfer.bars[0],0).includes('♯'));
  assert.match(melodyWords(EXERCISES.transfer.bars[0]),/C♯5 八分音符/);
  assert.equal(noteName(49),'C♯3');
});
