import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,DEMO,assess,compare,scorePlan,overlap,revise,locate} from '../src/jazz-comping-stand-model.js';
const rows=(...x)=>x.map(([at,len,...pitches])=>({at,len,pitches}));
const guideB=rows([2,2,57,60,65],[14,2,59,62,65],[16,1,55,59,64],[19,1,55,59,64],[23,1,55,61],[25,1,57,60,65]);
const heldA=rows([1,1,53,57,62],[7,2,50,56,59],[9,2,52,55,60],[13,2,53,57,60],[19,2,52,54,60]);
const heldB=rows([4,2,50,53,57],[6,1,56,59,62],[11,1,55,60,64],[17,1,57,60,65],[23,1,54,60,64]);
const {guide,transfer}=CASES;
test('new key/form, meter, tempo, interruptions, half-diminished and minor-sixth genuinely transfer, with plural passing rhythms/voicings',()=>{
 assert.deepEqual(DEMO.map(d=>d.at),[1,9,17,21,30]);assert.deepEqual(heldB.map(d=>d.at),[4,6,11,17,23]);
 assert.deepEqual(guide.chords.map(h=>h.at),[0,8,16,20,24]);assert.deepEqual(transfer.chords.map(h=>h.at),[0,6,9,12,18]);
 assert.equal(guide.tempo,104);assert.equal(transfer.tempo,128);
 assert.equal(locate(guide,9),'第 2 小节 · 1&');assert.equal(locate(transfer,9),'第 2 小节 · 2&');
 for(const [c,a,b] of [[guide,DEMO,guideB],[transfer,heldA,heldB]]){
  for(const draft of [a,b])assert.deepEqual(assess(c,draft).issues,[]);
  assert.deepEqual(compare(c,a,b),{pass:true,both:true,distinct:true});
  assert.equal(compare(c,b,[...b].reverse().map(e=>({...e,pitches:[...e.pitches].reverse()}))).distinct,false);
 }
 assert.equal(assess(transfer,DEMO).pass,false);
});
test('note release boundary is independent from nominal attack, coverage and offbeat counts',()=>{
 const bad=revise(DEMO,9,3,[53,59,62]),r=assess(guide,bad);
 assert.equal(r.count,assess(guide,DEMO).count);assert.equal(r.sync,4);
 assert.deepEqual(r.issues,[{code:'space',at:9,end:12,start:11,stop:14}]);
 assert.equal(assess(guide,revise(DEMO,9,2,[53,59,62])).pass,true);
 assert.deepEqual(assess(transfer,revise(heldA,19,3,[52,54,60])).issues,[{code:'space',at:19,end:22,start:21,stop:23}]);
 const cross=revise(heldB,6,3,[56,59,62]);assert.equal(assess(transfer,cross).pass,true);
 const c=assess(guide,revise(guideB,19,2,[55,59,64]));
 assert.equal(c.issues.some(x=>x.code==='change'&&x.limit===20),true);
 const overlapScore=assess(guide,revise(DEMO,2,1,[53,57,60]));
 assert.equal(overlapScore.issues.some(x=>x.code==='stack'),true);
 assert.ok(assess(guide,[]).issues.some(x=>x.code==='coverage'));
});
test('half-diminished requires actual flat fifth, minor-sixth not seventh; no root or octave-doubling loophole',()=>{
 const root=assess(transfer,revise(heldA,19,2,[54,57,60]));
 assert.deepEqual(root.issues[0].outside,[9]);
 assert.deepEqual(assess(transfer,revise(heldA,19,2,[52,55,60])).issues[0],{code:'voicing',at:19,chord:'Am6',missing:[6],outside:[7]});
 assert.deepEqual(assess(transfer,revise(heldA,1,1,[54,57,62])).issues[0],{code:'voicing',at:1,chord:'Bm7♭5',missing:[5],outside:[6]});
 assert.equal(assess(guide,revise(DEMO,1,2,[53,60,65])).pass,false);
});
test('actual audio plan never changes fixed lead/bass/drum pitches, starts or ends and keeps non-solo voices out of protected intervals',()=>{
 for(const [c,a,b] of [[guide,DEMO,guideB],[transfer,heldA,heldB]]){
  const fixed=scorePlan(c,[],'no-piano'),takeA=scorePlan(c,a),takeB=scorePlan(c,b);
  for(const take of [takeA,takeB]){
   assert.deepEqual(take.events.filter(e=>e.voice!=='piano'),fixed.events);
   for(const [lo,hi] of c.space){
    assert.ok(take.events.some(e=>e.voice==='lead'&&overlap(lo,hi,e.at,e.end)));
    assert.ok(take.events.filter(e=>e.voice!=='lead').every(e=>!overlap(lo,hi,e.at,e.end)));
   }
  }
  const pianoB=scorePlan(c,b,'piano');
  assert.deepEqual(pianoB.events,takeB.events.filter(e=>e.voice==='piano'));
  assert.notDeepEqual(takeA.events.filter(e=>e.voice==='piano'),pianoB.events);
  assert.equal(takeA.duration,c.end*60/c.tempo/2);
 }
});
