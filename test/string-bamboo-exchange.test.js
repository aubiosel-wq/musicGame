import test from 'node:test';
import assert from 'node:assert/strict';
import {STUDIES,HIRA,KUMOI,FINGERS,emptyTimeline,editTimeline,assess,assessWitness,plan,witnessPlan} from '../src/string-bamboo-exchange-model.js';
const t=(at,span,string)=>({kind:'tone',at,span,string});
const h=(at,span,mask)=>({kind:'tone',at,span,mask});
const r=(at,span=1)=>({kind:'rest',at,span});
const w=(at,span=2)=>({kind:'hold',at,span});
const guide={koto:[t(0,1,4),t(1,2,6),t(3,1,7),r(4),t(5,2,0),t(7,1,6)],tube:[h(0,1,0),h(1,2,3),h(3,1,7),r(4),h(5,2,0),h(7,1,3)]};
const held={koto:[t(0,2,8),t(2,1,6),t(3,1,0),r(4),w(5),t(7,1,8),t(8,2,6)],
 tube:[h(0,2,12),h(2,1,3),h(3,1,0),r(4),h(5,2,7),h(7,1,12),h(8,2,3)]};
test('documented octave-realized tuning changes and the fixed 乙 chart have explicit boundaries',()=>{
 assert.deepEqual(KUMOI.map((m,i)=>m-HIRA[i]),[0,0,-1,2,0,0,0,-1,2,0,0,0,0]);
 assert.equal(HIRA[0],62);assert.equal(HIRA[0],HIRA[4]);
 assert.equal(HIRA[7],69);assert.equal(KUMOI[7],68);assert.equal(KUMOI[12],81);
 assert.equal(KUMOI.includes(69),false);assert.equal(KUMOI[8],72);
 assert.deepEqual(FINGERS.map(x=>[x.symbol,x.pitch,x.mask]),[['ロ',62,0],['ツ',65,1],['レ',67,3],['チ',69,7],['ハ',72,12]]);
});
test('source action, target exact register, rests, holes and onset/span are independently tested',()=>{
 assert.equal(assess(STUDIES.guide,guide).pass,true);
 assert.equal(assess(STUDIES.transfer,held).pass,true);
 const sharedOct=structuredClone(guide);sharedOct.koto[0].string=0;
 const source=assess(STUDIES.guide,sharedOct);
 assert.equal(source.source,false);assert.equal(source.receiving,true);
 const variant=structuredClone(held);variant.koto[2].string=4;
 assert.equal(assess(STUDIES.transfer,variant).pass,true);
 for(const bad of [t(5,2,7),t(5,2,12),r(5,2)]){
  const change=structuredClone(held);change.koto[4]=bad;
  const result=assess(STUDIES.transfer,change);
  assert.equal(result.receiving,false);assert.equal(result.timing,true);
 }
 const falseHole=structuredClone(held);falseHole.tube[0].mask=15;
 assert.equal(assess(STUDIES.transfer,falseHole).source,false);
 const displaced=structuredClone(held);displaced.koto.splice(4,1,w(6,1));
 assert.equal(assess(STUDIES.transfer,displaced).timing,false);
 const short=structuredClone(held);short.tube[0].span=1;
 assert.equal(assess(STUDIES.transfer,short).timing,false);
 assert.equal(editTimeline(STUDIES.transfer,held,'koto',6,t(6,1,8)).error,'overlap');
 assert.equal(editTimeline(STUDIES.transfer,emptyTimeline(),'tube',9,h(9,2,0)).error,'input');
});
test('sound is exact same-register A/B when possible; explicit unavailable and rest are both independently silent',()=>{
 const c=STUDIES.transfer,d=plan(c,held,'both'), u=30/112;
 assert.equal(d.events.length,11);
 assert.deepEqual(d.events.filter(e=>e.at===5*u).map(e=>[e.lane,e.midi,e.length]),[['tube',69,2*u]]);
 assert.equal(d.events.some(e=>e.at===4*u),false);
 for(const e of d.events.filter(e=>e.lane==='koto')){
  assert.ok(d.events.some(t=>t.lane==='tube'&&t.at===e.at&&t.length===e.length&&t.midi===e.midi));
 }
 assert.equal(assessWitness(c,held,{at:5,string:7}).pass,true);
 assert.equal(assessWitness(c,held,{at:5,string:12}).pass,false);
 assert.equal(assessWitness(c,held,{at:4,string:7}).pass,false);
 assert.deepEqual(witnessPlan(c,held,{at:5,string:7}).events.map(e=>[e.lane,e.midi,e.at]),[['koto',69,0],['koto',68,.70],['tube',69,1.40]]);
});
