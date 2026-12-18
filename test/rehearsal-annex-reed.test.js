import test from 'node:test';
import assert from 'node:assert/strict';
import {MARKS,REED_EXCERPT,stationAt,reedExcerpt,cueAt} from '../src/rehearsal-annex-model.js';
import {practiceTargets,stageTargets} from '../src/rehearsal-annex-scene.js';
import {ROUNDS,assess,schedule,take} from '../src/reed-breath-bridge-model.js';

const A=[[6,23],[6,26]],B=[[6,23],[9,26]],g=ROUNDS.guide;
const at=(score,t,i)=>score.segments.find(n=>n.i===i&&n.from<=t&&t<n.to)?.midi??null;
test('the score-bounded excerpts come from the published reed schedules and preserve the true written rest',()=>{
 assert.deepEqual(assess(g,A).issues.map(({code,t})=>[code,t]),[['hole',6],['hole',7]]);
 assert.equal(assess(g,B).pass,true);
 const {from,to}=REED_EXCERPT;
 assert.ok(g.pitches.some(([a])=>a===from));assert.ok(g.pitches.some(([,b])=>b===to));
 assert.equal(reedExcerpt('bad'),null);assert.deepEqual([from,to],[0,22]);
 for(const [id,draft] of [['a',A],['b',B]]){
  const result=reedExcerpt(id),raw=schedule(g,draft);
  assert.ok(result.duration>=7.5&&result.duration<=8);
  assert.equal(result.duration,(to-from)*g.step);
  const src=take(g,draft);
  for(let i=0;i<2;i++)for(let t=from;t<to;t++)assert.equal(at(result,t-from,i),src[t].heard[i]?src[t].midi:null);
  assert.deepEqual(result.segments,raw.segments.filter(s=>s.from<to));
  for(const n of result.segments){assert.equal(n.when,n.from*g.step);assert.equal(n.stop,n.to*g.step);}
  assert.ok(Object.isFrozen(result));assert.ok(Object.isFrozen(result.segments));
 }
 for(const t of [6,7]){
  assert.equal(at(reedExcerpt('a'),t,0),null);assert.equal(at(reedExcerpt('a'),t,1),null);
  assert.equal(at(reedExcerpt('b'),t,0),null);assert.equal(at(reedExcerpt('b'),t,1),65);
 }
 for(const t of [16,17])for(const key of ['a','b'])for(const i of [0,1])assert.equal(at(reedExcerpt(key),t,i),null);
});
test('bench and seats remain exclusive and the physical bench audio pads do not overlap with navigation',()=>{
 for(const id of ['arrival','west','east'])assert.equal(stationAt(MARKS[id].pos),null);
 assert.equal(stationAt(MARKS.bench.pos),'reed');assert.equal(cueAt(MARKS.bench.pos),null);
 for(const id of ['center','right'])assert.equal(stationAt(MARKS[id].pos),'choir');
 assert.equal(stationAt([MARKS.bench.pos[0]-.201,MARKS.bench.pos[1]]),null);
 for(const [w,h] of [[272,260],[703,432]]){
  const v={at:MARKS.bench.pos,station:'reed'},enabled=practiceTargets(w,h,v),adjacent=stageTargets(w,h,v.at,'bench').filter(n=>n.enabled);
  assert.deepEqual(enabled.map(t=>t.key),['a','b']);
  const [a,b]=enabled;
  assert.ok(Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1])>a.radius+b.radius+9);
  for(const pad of enabled)for(const n of adjacent)assert.ok(Math.hypot(pad.point[0]-n.point[0],pad.point[1]-n.point[1])>pad.radius+n.radius+20);
  assert.equal(practiceTargets(w,h,{...v,activeKind:'a'})[0].enabled,false);
  assert.deepEqual(practiceTargets(w,h,{...v,traveling:true}),[]);
  assert.deepEqual(practiceTargets(w,h,{...v,station:'choir'}),[]);
 }
});
