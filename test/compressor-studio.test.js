import test from 'node:test';
import assert from 'node:assert/strict';
import {TASKS,DEFAULTS,MONITOR_PAD,amp,hardKnee,compressBlock,probe,gradeCompression,audition,samplePeak} from '../src/compressor-studio-model.js';
import {compressorProject,kneePoint,ratioPoint} from '../src/compressor-studio-scene.js';
const controls=t=>({threshold:t.threshold,ratio:t.ratio,makeup:0});
const near=(a,b,t=2e-4)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
test('continuous hard knee preserves every below threshold dB and divides only the excess by ratio',()=>{
 assert.equal(hardKnee(-35,-24,4),-35);assert.equal(hardKnee(-24,-24,4),-24);
 assert.equal(hardKnee(-20,-24,4),-23);assert.equal(hardKnee(-12,-24,4),-21);
 near(hardKnee(-23.999999,-24,4),-24);
});
test('the compressor multiplies actual PCM by one plateau gain, preserving phase/shape rather than sample clipping',()=>{
 const samples=new Float32Array([0,-.43,.13,.27,-.2,.33]);
 const p=compressBlock(samples,controls(TASKS.guide));
 near(p.inputDb,20*Math.log10(.43));near(p.actualDb,hardKnee(p.inputDb,-24,4));
 const factor=amp(p.compressionDb);
 for(let i=0;i<samples.length;i++)near(p.output[i],samples[i]*factor,1e-7);
 assert.ok(p.output[1]<0);assert.ok(p.output[3]>p.output[2]);
 assert.equal(compressBlock(new Float32Array(8),DEFAULTS).actualDb,-Infinity);
});
test('measured PCM verifies knee, slope, below, boundary and all above points on two independently different signals',()=>{
 for(const t of Object.values(TASKS)){
  const p=probe(t,controls(t)),g=gradeCompression(t,p);
  near(p.knee,t.threshold);near(p.ratio,t.ratio);
  assert.deepEqual(g.checks,{knee:true,slope:true,below:true,boundary:true,above:true});
  for(const n of p.test)near(n.output,hardKnee(n.input,t.threshold,t.ratio));
 }
 assert.notEqual(TASKS.guide.signal,TASKS.transfer.signal);
 assert.notEqual(TASKS.guide.ratio,TASKS.transfer.ratio);
 assert.notDeepEqual(TASKS.guide.probes,TASKS.transfer.probes);
});
test('output gain matching one high probe cannot pass knee or independent below-and-above checks',()=>{
 const t=TASKS.transfer,shortcut=probe(t,{threshold:t.threshold,ratio:1,makeup:-6});
 const g=gradeCompression(t,shortcut),one=g.test.find(x=>x.nominal===-21);
 near(one.output,one.target);
 assert.deepEqual(g.checks,{knee:false,slope:false,below:false,boundary:false,above:false});
 assert.equal(g.pass,false);
 const disguised=gradeCompression(t,probe(t,{...controls(t),makeup:1}));
 assert.equal(disguised.checks.knee,true);assert.equal(disguised.checks.slope,true);
 assert.equal(disguised.checks.below,false);assert.equal(disguised.checks.above,false);assert.equal(disguised.pass,false);
});
test('A/B are short, same-length actual PCM with below parity, reduced high plateaus and an independent monitor bound',()=>{
 for(const t of Object.values(TASKS)){
  const q=audition(t,controls(t)),worst=audition(t,{...controls(t),ratio:1,makeup:3});
  assert.equal(q.dry.length,q.wet.length);assert.equal(q.seconds,1.56);
  for(const slot of q.slots){
   if(slot.nominal<t.threshold)assert.deepEqual(q.dry.slice(slot.start,slot.end),q.wet.slice(slot.start,slot.end));
   else assert.ok(samplePeak(q.wet,slot.start,slot.end)<samplePeak(q.dry,slot.start,slot.end));
  }
  assert.ok(samplePeak(worst.wet)*MONITOR_PAD<.048);
 }
});
test('3D knee and ratio handle projections stay separate and visible on desktop and mobile',()=>{
 for(const [w,h]of [[873,448],[294,201]]){
  const p=compressorProject(w,h);
  for(const t of Object.values(TASKS)){
   const a=kneePoint(p,controls(t)),b=ratioPoint(p,controls(t));
   assert.ok([a,b].every(([x,y,z])=>x>0&&x<w&&y>0&&y<h&&z>0));
   assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])>25);
  }
 }
});
