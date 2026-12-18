import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CASES,FPS,RATE,TICK,emptyPlan,setup,renderPlan,sumSigned,inspectSignals,cancellationDemo} from '../src/stem-null-studio-model.js';
import {reparseWave,waveBytes,verifyExport,inspectWritten} from '../src/stem-null-studio-audio.js';

const guide={music:{source:'ember',offset:-2001,sign:1,gain:'half'},fx:{source:'beryl',offset:2000,sign:-1,gain:'unit'}};
const transfer={music:{source:'prism',offset:2,sign:-1,gain:'double'},fx:{source:'nickel',offset:-4000,sign:1,gain:'half'},air:{source:'quartz',offset:1999,sign:1,gain:'unit'}};
const on=[['guide',guide],['transfer',transfer]];
const distinct=(a,b)=>assert.notDeepEqual(a,b);

test('original native-rate sources are reversible integers and share the declared picture window',()=>{
 assert.equal(FPS,24);assert.equal(RATE,48000);assert.equal(TICK,2000);
 for(const [id,p] of on){
  const c=CASES[id],{raw,reference}=setup(c),result=renderPlan(c,p);
  assert.equal(result.complete,true);assert.equal(result.clips,0);
  assert.equal(c.length,c.frames*TICK);
  for(const r of c.roles){
   assert.equal(raw[p[r].source].length,c.length);
   assert.ok(reference[r].every(k=>k%4===0));
   assert.ok(raw[p[r].source].every(k=>k%2===0));
   assert.deepEqual(result.stems[r],reference[r]);
  }
  const {guards,peak}=inspectSignals(c,result.stems,result.master);
  assert.ok(guards.every(g=>g.pass));assert.ok(peak>0&&peak<32_768);
 }
 distinct(setup(CASES.guide).reference.music,setup(CASES.transfer).reference.music.subarray(0,CASES.guide.length));
});
test('correct local deliverables reparse independently and their hashes match actual exact bytes',async()=>{
 for(const [id,p] of on){
  const c=CASES[id],expected=setup(c),result=await verifyExport(c,p);
  assert.ok(result.report);
  assert.equal(result.report.certifiesProductionStandard,false);
  assert.equal(result.report.timebase.samples,c.length);
  assert.equal(Object.keys(result.files).length,c.roles.length+1);
  assert.deepEqual(result.report.mastersMinusReference,{min:0,max:0,peak:0,rms:0,nonzero:0,first:null});
  assert.ok(result.report.quietGuards.every(g=>g.pass));
  for(const [role,{payload,byteLength,sha256}] of Object.entries(result.files)){
   assert.equal(byteLength,44+2*c.length);
   assert.equal(createHash('sha256').update(payload).digest('hex'),sha256);
   const pcm=reparseWave(payload,c.length);
   const ref=role==='master'?expected.master:expected.reference[role];
   assert.ok(pcm.every((v,i)=>v===ref[i]));
  }
 }
});
test('each of role, one-sample shift, polarity and level independently blocks export',async()=>{
 const c=CASES.guide,valid=structuredClone(guide);
 for(const [tag,bad] of [
  ['dup',{...guide,music:{...guide.music,source:'beryl'}}],
  ['shift',{...guide,music:{...guide.music,offset:-2000}}],
  ['invert',{...guide,music:{...guide.music,sign:-1}}],
  ['gain',{...guide,music:{...guide.music,gain:'unit'}}]
 ]){
  const r=await verifyExport(c,bad);
  assert.equal(r.report,null,tag);assert.deepEqual(r.files,{},tag);
  if(tag==='shift')assert.equal(r.analysis.guards[0].places.music,80000);
  if(tag==='invert'){
   assert.ok(r.analysis.mixNull.min<0&&r.analysis.mixNull.max>0);
  }
 }
 assert.equal((await verifyExport(c,valid)).report.timebase.frames,96);
 assert.ok(!(await verifyExport(CASES.transfer,emptyPlan(CASES.transfer))).complete);
});
test('signed cancellation reaches master null but fails the written per-stem quiet guard',()=>{
 const c=CASES.transfer,dirty=cancellationDemo(c);
 const {master,stems}=dirty;
 assert.deepEqual(master,setup(c).master);
 const files=Object.fromEntries(Object.entries({...stems,master}).map(([r,p])=>[r,waveBytes(p)]));
 const report=inspectWritten(c,files);
 assert.equal(report.mixNull.nonzero,0);assert.equal(report.stemSum.nonzero,0);
 assert.equal(report.guards[0].places.master,null);assert.ok(report.guards[0].places.music!=null&&report.guards[0].places.fx!=null);
 assert.ok(!report.guards[0].pass);assert.ok(!report.pass);
});
test('file math rejects sample overflow, wrong timeline, and mutated signed master samples',()=>{
 const sum=sumSigned([Int16Array.of(32767,-32768),Int16Array.of(2,-2)],2);
 assert.deepEqual([...sum.pcm],[32769,-32770]);assert.equal(sum.clips,2);
 assert.throws(()=>waveBytes(sum.pcm),/range/);
 const c=CASES.guide,r=renderPlan(c,guide),files=Object.fromEntries(Object.entries({...r.stems,master:r.master}).map(([n,p])=>[n,waveBytes(p)]));
 const malformed=files.master.slice();malformed[24]=99;
 assert.throws(()=>reparseWave(malformed,c.length),/wave type/);
 const bad=files.master.slice(),view=new DataView(bad.buffer);
 view.setInt16(44+2*12000,-6,true);files.master=bad;
 const p=inspectWritten(c,files);
 assert.equal(p.mixNull.min,-6);assert.equal(p.stemSum.nonzero,1);assert.equal(p.stemSum.first,12000);assert.ok(!p.pass);
});
