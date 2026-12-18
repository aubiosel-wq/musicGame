import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,TICKS,VERSIONS,tickSeconds,toggleBoundary,underlay,assess,makeAudioPlan} from '../src/lyric-prosody-stage-model.js';

const solutions={
 guide:{a:[[0,3,4,5,6,9,10],[0,3,4,5,7,9,10]],b:[[0,1,2,3,4,7,10],[0,1,2,3,5,7,10]]},
 transfer:{a:[[0,1,2,3,6,9,10],[0,1,2,4,7,9,10]],b:[[0,1,2,4,5,7,10],[0,1,3,4,5,7,10]]},
};
test('two valid underlays per reading, with divergent A/B semantic focus and no label-only credit',()=>{
 for(const [name,brief] of Object.entries(CASES))for(const id of VERSIONS){
  const other=id==='a'?'b':'a';
  for(const starts of solutions[name][id]){
   assert.equal(assess(brief,id,starts).pass,true,name+id+': '+JSON.stringify(starts));
   assert.equal(assess(brief,other,starts).pass,false);
   const groups=underlay(brief,starts), target=groups[brief.readings[id].focus];
   assert.ok(target.notes.length>=2);
   assert.ok(target.length>=groups[brief.readings[other].focus].length+2);
   assert.deepEqual(groups.flatMap(x=>x.notes),brief.notes);
  }
 }
 assert.notEqual(CASES.guide.tempo,CASES.transfer.tempo);
 assert.notDeepEqual(CASES.guide.notes,CASES.transfer.notes);
});
test('not merely a boundary count: reject inverted lexical length, impossible placements, and count-only work',()=>{
 const brief=CASES.transfer,wrongLex=[0,1,2,4,7,8,9];
 assert.equal(assess(brief,'a',wrongLex).checks.find(c=>c.id==='word').pass,false);
 assert.equal(assess(brief,'a',wrongLex).pass,false);
 const bad=[[0],[0,1,2,3,4,5,6],[0,1,2,4,5,8,11],[0,2,1,4,5,7,10],[0,1,1,4,5,7,10],[,1,2,4,5,7,10]];
 for(const starts of bad) assert.equal(assess(brief,'a',starts).pass,false);
 for(const i of [-1,0,11,2.1])assert.deepEqual(toggleBoundary(brief,[0,3],i),[0,3]);
 assert.deepEqual(toggleBoundary(brief,[0,3],2),[0,2,3]);
 assert.deepEqual(toggleBoundary(brief,[0,2,3],2),[0,3]);
 assert.equal(assess(brief,'invalid',[0]).pass,false);
});
test('original melody time is conserved but group onsets and envelope duration actually move',()=>{
 const brief=CASES.transfer,dt=tickSeconds(brief);
 const [a,b,raw]=[solutions.transfer.a[0],solutions.transfer.b[0],null].map(starts=>makeAudioPlan(brief,starts));
 const rawTimeline=raw.voices.flatMap(g=>g.notes);
 for(const take of [a,b,raw]){
  assert.deepEqual(take.voices.flatMap(g=>g.notes),rawTimeline);
  assert.equal(take.duration,TICKS*dt);
 }
 assert.equal(a.voices[3].at,4*dt);
 assert.equal(a.voices[3].length,4*dt);
 assert.equal(b.voices[5].at,9*dt);
 assert.equal(b.voices[5].length,4*dt);
 assert.notDeepEqual(a.voices.map(v=>v.at),b.voices.map(v=>v.at));
 assert.equal(raw.voices.length,brief.notes.length);
 assert.equal(a.voices.length,brief.syllables.length);
});
