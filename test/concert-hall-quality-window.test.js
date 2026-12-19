import assert from 'node:assert/strict';
import {test} from 'node:test';
import clock from '../qa/concert-hall-quality-window.cjs';

const {hallWindow}=clock;
const samples=Array.from({length:59},(_,i)=>12+i*20);
const windowOf=(callbacksMs,rest={})=>hallWindow({callbacksMs,durationMs:1200,observedMs:1206,...rest});

test('Hall frame window preserves the rare stall and both unobserved margins, separate from p95',()=>{
 const ideal=windowOf(samples);
 assert.deepEqual([ideal.status,ideal.firstMs,ideal.lastMs,ideal.uncoveredHeadMs,ideal.uncoveredTailMs,ideal.coverage,ideal.gapCount,ideal.gapP95Ms],['measured',12,1172,12,28,.966667,58,20]);
 const oneStall=windowOf(samples.filter((_,i)=>i<18||i>27));
 assert.equal(oneStall.gapP95Ms,20);
 assert.equal(oneStall.maxGapMs,220);
 assert.equal(oneStall.coverage,ideal.coverage);
 assert.equal(Object.hasOwn(oneStall,'relativeGapsMs'),false);
 assert.equal(windowOf(samples,{raw:true}).relativeGapsMs.length,58);
});

test('Hall percentiles do not fabricate coverage, duration, or an available backgrounded window',()=>{
 for(const [list,rest,expected] of [
  [[],{},'no-in-window-callbacks'],[[12,12],{},'no-positive-adjacent-gaps'],
  [samples.slice(0,16),{},'fewer-than-20-positive-gaps'],[samples.slice(18),{},'coverage-below-0.80'],
  [samples,{observedMs:1000},'window-not-completed'],[samples,{issue:'visibility-interrupted'},'visibility-interrupted'],
  [[12,4,26],{},'nonmonotonic-frame-clock'],
 ]){
  const got=windowOf(list,rest);
  assert.equal(got.reason,expected);
  assert.equal(got.gapP95Ms,null);
 }
 assert.equal(windowOf([900,100,110]).maxGapMs,null);
 assert.equal(windowOf([-1,1201]).firstMs,null);
 assert.throws(()=>windowOf(samples,{durationMs:0}),TypeError);
});

test('out-of-window callbacks are counted for diagnostics but cannot bridge frame gaps',()=>{
 const record=windowOf([-10,10,1220,20,30],{raw:true});
 assert.equal(record.callbackCount,5);assert.equal(record.inWindowCount,3);
 assert.deepEqual(record.relativeGapsMs,[10]);
 assert.equal(record.gapP95Ms,null);
});
