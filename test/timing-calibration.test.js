import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEventClock, eventPerformanceMs, estimateTapOffset, metronomePlan, correctedTaps } from '../src/timing-calibration-model.js';
import { PHRASES, beatLength, scoreReading } from '../src/score-pavilion-model.js';
import { gradeTaps } from '../src/graduate-model.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
test('output timestamp maps directly to audible clock without adding latency',()=>{
  let now=6000;
  const ctx={state:'running',currentTime:3.1,getOutputTimestamp:()=>({contextTime:2.95,performanceTime:5980}),
    get outputLatency(){throw new Error('must not use audio latency estimate');}};
  const clock=createAudioEventClock(()=>ctx,{now:()=>now});
  const point=clock.read({timeStamp:5990});
  assert.equal(point.source,'output');near(point.seconds,2.96);
  now=6010;near(clock.read().seconds,2.98);
});
test('invalid or epoch mismatched stamps and invalid output pairs use deterministic fallbacks',()=>{
  const now=4232;
  assert.equal(eventPerformanceMs({timeStamp:0},now),now);
  assert.equal(eventPerformanceMs({timeStamp:Infinity},now),now);
  assert.equal(eventPerformanceMs({timeStamp:1700000000000},now),now);
  assert.equal(eventPerformanceMs({timeStamp:3020},now,1300),3020);
  const ctx={state:'running',currentTime:4.2,getOutputTimestamp:()=>({contextTime:Infinity,performanceTime:now})};
  const clock=createAudioEventClock(()=>ctx,{now:()=>now});
  assert.equal(clock.read({timeStamp:4212}).source,'fallback');near(clock.read({timeStamp:4212}).seconds,4.18);
  const noContext=createAudioEventClock(()=>null,{now:()=>now});
  assert.deepEqual(noContext.read({timeStamp:4000}),{performanceMs:4000,seconds:4,source:'performance'});
});
test('after resume an old output anchor falls back until a fresh browser pair appears',()=>{
  let at=3000,pair={contextTime:.42,performanceTime:2980};
  const ctx={state:'running',currentTime:.5,getOutputTimestamp:()=>pair};
  const clock=createAudioEventClock(()=>ctx,{now:()=>at});
  assert.equal(clock.read().source,'output');
  ctx.state='suspended';at=3100;assert.equal(clock.read().source,'fallback');
  ctx.state='running';at=3130;clock.markResume();
  assert.equal(clock.read().source,'fallback');
  pair={contextTime:.49,performanceTime:3131};at=3140;
  assert.equal(clock.read().source,'output');
  near(clock.read().seconds,.499);
});
const fixture=(offsets,source='output')=>{
  const {targets}=metronomePlan(1);
  return {targets,events:offsets.map((m,i)=>({seconds:targets[i]+m/1000,source}))};
};
test('signed median tolerates deterministic jitter, discards outliers and marks hardware unverified',()=>{
  const {targets,events}=fixture([77,81,88,80,83,145,82,84,85,79]);
  const estimate=estimateTapOffset(targets,events);
  assert.equal(estimate.valid,true);assert.equal(estimate.offsetMs,82);assert.equal(estimate.rejected,1);
  assert.equal(estimate.hardwareVerified,false);
  const early=fixture([-54,-48,-51,-45,-44,-47,-48,-49,-51,-47],'fallback');
  const negative=estimateTapOffset(early.targets,early.events);
  assert.equal(negative.offsetMs,-48);assert.equal(negative.source,'fallback');
});
test('duplicate taps do not bias zero and unstable mixed sources or sample count cannot be applied',()=>{
  const {targets,events}=fixture([81,80,82,82,80,76,83,84,81,80]);
  events.push({seconds:targets[2],source:'output'},{seconds:targets[3],source:'output'});
  const estimate=estimateTapOffset(targets,events);
  assert.equal(estimate.duplicateTargets,2);assert.equal(estimate.valid,true);
  assert.equal(estimate.offsetMs,81);
  events[0].source='fallback';
  assert.equal(estimateTapOffset(targets,events).quality,'clock-changed');
  assert.equal(estimateTapOffset(targets,events.slice(0,6)).valid,false);
  const tooLate=fixture(Array(10).fill(175));
  assert.equal(estimateTapOffset(tooLate.targets,tooLate.events).quality,'unstable');
});
test('disabled offset is a no-op; application improves known absolute fixture without changing relative sight reading',()=>{
  const {targets,events}=fixture(Array(10).fill(90));
  const profile=estimateTapOffset(targets,events);
  const raw=events.map(({seconds})=>seconds);
  assert.equal(correctedTaps(raw,null),raw);
  assert.equal(correctedTaps(raw,profile,false),raw);
  assert.equal(gradeTaps(targets,raw).average,90);
  assert.equal(gradeTaps(targets,correctedTaps(raw,profile)).average,0);
  const phrase=PHRASES.transfer;
  const performance=phrase.notes.map(({at,pitch})=>({pitch,at:16+at*beatLength(phrase)}));
  const translated=performance.map(({pitch,at})=>({pitch,at:at+.19}));
  assert.deepEqual(scoreReading(phrase,translated),scoreReading(phrase,performance));
});
