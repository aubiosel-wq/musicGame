import test from 'node:test';
import assert from 'node:assert/strict';
import {ORIGINAL} from '../src/arrangement-atelier-model.js';
import {SCENES,makeDraft,originalDraft,applyRepair,takeEvents,assessRepair,makePlan} from '../src/showcase-soundcheck-model.js';

const direction=p=>p.slice(1).map((n,i)=>Math.sign(n-p[i]));
test('the two soundcheck excerpts use exact authored pitches, onsets and durations of distinct real phrases',()=>{
 for(const [id,start] of [['guide',0],['transfer',7]]){
  const c=SCENES[id];
  assert.deepEqual(c.source.map(({sourceEvent,at,pitch,length})=>[sourceEvent,at+ORIGINAL[start].at,pitch,length]),
    ORIGINAL.slice(start,start+6).map(n=>[n.i,n.at,n.pitch,n.len]));
  assert.deepEqual(direction(c.source.map(n=>n.pitch)),direction(makeDraft(c).map(n=>n.pitch)));
  assert.ok(makeDraft(c).some((n,i)=>n.pitch!==c.source[i].pitch));
 }
 assert.notEqual(SCENES.guide.tempo,SCENES.transfer.tempo);
 assert.notEqual(SCENES.guide.pitchError,SCENES.transfer.pitchError);
 assert.notEqual(SCENES.guide.attackError,SCENES.transfer.attackError);
});
test('actual pitched edits and true one-attack restorations are both required and wrong sites fail',()=>{
 for(const c of Object.values(SCENES)){
  const d=makeDraft(c);
  const pitchOnly=applyRepair(c,d,c.pitchError,'lower'), attackOnly=applyRepair(c,d,c.attackError,'attack');
  assert.deepEqual(assessRepair(c,d),{pass:false,pitch:false,attack:false,events:false});
  assert.deepEqual(assessRepair(c,pitchOnly),{pass:false,pitch:true,attack:false,events:false});
  assert.deepEqual(assessRepair(c,attackOnly),{pass:false,pitch:false,attack:true,events:false});
  const similarButWrong=applyRepair(c,attackOnly,(c.pitchError+1)%6,'lower');
  assert.equal(assessRepair(c,similarButWrong).pass,false);
  assert.equal(assessRepair(c,applyRepair(c,pitchOnly,c.attackError,'attack')).pass,true);
  assert.equal(assessRepair(c,applyRepair(c,attackOnly,c.pitchError,'lower')).pass,true);
  assert.equal(assessRepair(c,{length:6}).pass,false);
  assert.equal(applyRepair(c,d,0,'noop'),d);assert.equal(applyRepair(c,d,7,'attack'),d);
 }
});
test('split keeps the total duration, adds a genuine same-pitch onset; timbre is not part of grade',()=>{
 for(const c of Object.values(SCENES)){
  const d=makeDraft(c), ref=takeEvents(c,originalDraft(c)),actual=takeEvents(c,d),split=actual.filter(n=>n.index===c.attackError);
  assert.equal(actual.length,7);assert.equal(ref.length,6);assert.equal(split.length,2);
  assert.equal(split[0].at,ref[c.attackError].at);
  assert.equal(split[0].at+split[0].length,split[1].at);
  assert.equal(split.reduce((v,n)=>v+n.length,0),ref[c.attackError].length);
  assert.equal(split[0].pitch,split[1].pitch);
  const legal=originalDraft(c),recolor=makePlan(c,legal),source=makePlan(c,legal,{reference:true});
  const want=x=>x.voices.map(e=>[e.index,e.at,e.length,e.pitch]);
  assert.deepEqual(want(recolor),want(source));
  assert.notEqual(recolor.voices[0].harmonic,source.voices[0].harmonic);
  const near=makePlan(c,d,{near:c.attackError});
  assert.equal(near.voices.length,4);assert.equal(near.voices[0].at,0);
 }
});
