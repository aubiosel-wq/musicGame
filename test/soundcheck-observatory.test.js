import test from 'node:test';
import assert from 'node:assert/strict';
import {BRIEFS,SAMPLE_RATE,MONITOR_PAD,TOLERANCE_DB,TRIM_MIN,TRIM_MAX,toTrim,buildProbe,digitalAt,samplePeak,goalMatched,loadFixture,compareArchived,inspectSoundcheck} from '../src/soundcheck-observatory-model.js';
import {soundcheckProject,soundcheckBayPoint,soundcheckFaderPoint} from '../src/soundcheck-observatory-scene.js';
const answers={digital:'dbfs',physical:'spl',missing:'not-known',verdict:'insufficient'};
test('digital sample-peak dBFS is derived from actual synthesized PCM, separate from the monitor gain',()=>{
 for(const b of Object.values(BRIEFS)){
  const probe=buildProbe(b),d=digitalAt(probe,b.inputTrim);
  assert.equal(probe.sampleRate,SAMPLE_RATE);assert.equal(probe.peak,samplePeak(probe.data));
  assert.ok(probe.seconds<1);assert.equal(probe.data[0],0);
  assert.ok(Math.abs(d.peak-probe.peak*10**(b.inputTrim/20))<1e-12);
  assert.equal(d.dbfs,20*Math.log10(d.peak));assert.equal(d.monitorPeak,d.peak*MONITOR_PAD);
  assert.ok(Math.abs(d.dbfs-b.goal)<=TOLERANCE_DB);
  assert.equal(goalMatched(b,digitalAt(probe,b.inputTrim+1)),false);
 }
});
test('monitor is opt-in short-signal design and mathematically capped independently of the fictional room parameters',()=>{
 for(const b of Object.values(BRIEFS)){
  const probe=buildProbe(b);
  for(let k=-40;k<18;k++){const x=digitalAt(probe,k);assert.ok(x.monitorPeak<.029&&x.trim<=TRIM_MAX&&x.trim>=TRIM_MIN);}
 }
 assert.equal(toTrim(NaN),TRIM_MIN);assert.equal(toTrim(Infinity),TRIM_MIN);
});
test('two separate archived readings share a digital test but the reading order reverses in a new transfer room',()=>{
 const [g,t]=Object.values(BRIEFS);
 for(const [brief,order] of [[g,'B'],[t,'A']]){
  const a=loadFixture(brief,'A',brief.inputTrim).record,b=loadFixture(brief,'B',brief.inputTrim).record;
  assert.equal(a.trim,b.trim);assert.equal(a.metric,'LZeq,1s');assert.equal(b.unit,'dB SPL');
  assert.notEqual(a.level,b.level);assert.notEqual(a.distance,b.distance);assert.notEqual(a.gain,b.gain);
  assert.equal(compareArchived(a,b),order);
 }
 assert.notEqual(g.goal,t.goal);assert.notDeepEqual(g.tones,t.tones);
});
test('unmeasured C and nonreference levels never yield a physical forecast or safety verdict',()=>{
 for(const b of Object.values(BRIEFS)){
  assert.deepEqual(loadFixture(b,'C',b.inputTrim),{ok:false,reason:'missing-record'});
  assert.deepEqual(loadFixture(b,'A',b.inputTrim-1),{ok:false,reason:'unmeasured-setting'});
  assert.deepEqual(loadFixture(b,'A',b.inputTrim+1),{ok:false,reason:'unmeasured-setting'});
  const x=inspectSoundcheck(b,buildProbe(b),b.inputTrim,{},answers);
  assert.equal(x.unknownPhysical,true);assert.equal(x.userAssessment,null);assert.equal(x.levelForecast,null);
 }
});
test('assessment requires both same-reference records, separate units and refusal of an unsupported verdict',()=>{
 for(const b of Object.values(BRIEFS)){
  const asset=buildProbe(b),A=loadFixture(b,'A',b.inputTrim).record,B=loadFixture(b,'B',b.inputTrim).record;
  const records={A,B},right={...answers,comparison:compareArchived(A,B)};
  assert.equal(inspectSoundcheck(b,asset,b.inputTrim,records,right).pass,true);
  assert.equal(inspectSoundcheck(b,asset,b.inputTrim+1,records,right).checks.archive,false);
  assert.equal(inspectSoundcheck(b,asset,b.inputTrim,{A},right).checks.comparison,false);
  assert.equal(inspectSoundcheck(b,asset,b.inputTrim,records,{...right,verdict:'frombays'}).checks.verdict,false);
  assert.equal(inspectSoundcheck(b,asset,b.inputTrim,records,{...right,digital:'spl',physical:'dbfs'}).checks.units,false);
  assert.equal(inspectSoundcheck(b,asset,b.inputTrim,{A:{...A,unit:'dBFS'},B},right).checks.archive,false);
 }
});
test('3D fader ends and both meters remain projected into desktop and touch viewports',()=>{
 for(const [w,h] of [[873,448],[294,201]]){
  const p=soundcheckProject(w,h);
  for(const b of Object.values(BRIEFS)){
   const points=[soundcheckFaderPoint(p,TRIM_MIN),soundcheckFaderPoint(p,TRIM_MAX),...['A','B'].map(id=>soundcheckBayPoint(p,id,b))];
   assert.ok(points.every(([x,y,z])=>x>0&&x<w&&y>0&&y<h&&z>0));
  }
 }
});
