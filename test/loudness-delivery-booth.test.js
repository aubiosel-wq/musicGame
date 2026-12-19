import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,measure,measureStereo,envelope,auditionPlan,RATE} from '../src/loudness-delivery-booth-model.js';

const compare=(a,b,limit=.051)=>assert.ok(Math.abs(a-b)<=limit,String(a)+' differs from '+b);
const frames=384000;
const signed=[
 ['guide',0,0,-11.9,-6,77],['guide',1,0,-21.5,-6,61],
 ['transfer',0,0,-17.6,-9,77],['transfer',1,0,-26.1,-8,77],
 ['guide',0,-11,-22.9,-17,77],['guide',1,-1.5,-23,-7.5,61],
 ['transfer',0,-1,-18.6,-10,77],['transfer',1,7,-19.1,-1,77],['transfer',1,7.5,-18.6,-.5,77],
];
// Fixtures above verified independently on actual Float32 interleaved PCM with FFmpeg
// 7.1.6 ebur128=peak=sample; printed I/Peak only 0.1 decimals, not standards certification.
const solve=(study,gains,choices)=>gains.reduce((d,value,index)=>update(study,update(study,d,{kind:'gain',index,value}),
 {kind:'decision',index,value:choices[index]}),emptyDraft(study));
test('all four immutable programmes and signed delivery attempts match independent FFmpeg references',()=>{
 for(const [s,i,g,lufs,peak,count] of signed){
  const m=measure(s,i,g),p=auditionPlan(s,i,g),direct=measureStereo(...p.channels);
  assert.equal(p.channels[0].length,frames);assert.equal(p.channels[1].length,frames);
  assert.equal(m.sampleRate,48000);assert.equal(p.sampleRate,48000);assert.equal(m.availableBlocks,77);
  assert.equal(m.blockFrames,19200);assert.equal(m.hopFrames,4800);assert.equal(m.gatedBlocks,count);
  assert.equal(m.truePeakMeasured,false);assert.equal(p.truePeakMeasured,false);
  compare(m.lufs,lufs);compare(m.samplePeakDbfs,peak);
  compare(m.lufs,direct.lufs,5e-6);compare(m.samplePeakDbfs,direct.samplePeakDbfs,5e-6);
 }
});
test('the held and short patterns prove equal sample peak is not equal integrated loudness',()=>{
 const [a,b]=[measure('guide',0),measure('guide',1)];
 compare(a.samplePeakDbfs,b.samplePeakDbfs,1e-6);
 assert.ok(a.lufs-b.lufs>9.5&&a.lufs-b.lufs<9.8);
 const p=grade('guide',solve('guide',[-.5,-.5],['deliver','deliver']));
 assert.equal(p.pass,false);assert.deepEqual(p.tracks.map(r=>[r.target,r.headroom]),[[false,true],[false,true]]);
});
test('both classrooms require independently picked gains and written decisions',()=>{
 const a=grade('guide',solve('guide',[-11,-1.5],['deliver','deliver']));
 const b=grade('guide',solve('guide',[-11.5,-1],['deliver','deliver']));
 const t=grade('transfer',solve('transfer',[-1,7],['deliver','rework']));
 assert.equal(a.pass,true);assert.equal(b.pass,true);assert.equal(t.pass,true);
 assert.equal(t.tracks[1].target,true);assert.equal(t.tracks[1].headroom,false);assert.equal(t.tracks[1].decision,true);
 assert.equal(grade('guide',solve('guide',[-11,-11],['deliver','deliver'])).pass,false);
 assert.equal(grade('guide',solve('guide',[-11,null],['deliver','deliver'])).pass,false);
});
test('rework is earned only with a written target-reaching gain that demonstrates a peak conflict',()=>{
 const t=(g,d)=>grade('transfer',solve('transfer',[-1,g],['deliver',d])).tracks[1];
 assert.equal(t(7,'deliver').pass,false);
 assert.equal(t(null,'rework').pass,false);
 assert.equal(t(4,'rework').pass,false);
 assert.deepEqual([t(4,'rework').target,t(4,'rework').headroom],[false,true]);
 assert.equal(t(8,'rework').pass,false);
 assert.equal(t(7,'rework').pass,true);assert.equal(t(7.5,'rework').pass,true);
 assert.equal(grade('guide',solve('guide',[-11,-1.5],['rework','deliver'])).tracks[0].pass,false);
 const p=getStudy('transfer');
 assert.ok(!p.gainSteps.some(g=>{
  const m=measure('transfer',1,g);return Math.abs(m.lufs-p.targetLufs)<=p.toleranceLu&&m.samplePeakDbfs<=p.maxSamplePeakDbfs;
 }));
});
test('headroom and playback safety are independent; overlevel is refused, never limited',()=>{
 const unsafe=auditionPlan('transfer',1,8),reference=auditionPlan('transfer',1,0),draft=auditionPlan('transfer',1,7);
 assert.equal(unsafe.safeToPlay,false);assert.equal(unsafe.channels,null);assert.equal(unsafe.reason,'above-audition-ceiling');
 compare(unsafe.samplePeakDbfs,0,1e-6);
 assert.equal(measure('transfer',1,8).safeToPlay,false);assert.equal(draft.safeToPlay,true);
 const coefficient=10**(7/20);
 for(const i of [0,262,13389,188272,330112,383999])for(const ch of [0,1])
  compare(draft.channels[ch][i],reference.channels[ch][i]*coefficient,5e-8);
});
test('monitoring copies cannot change original PCM, gate cache or measured peak; silent bins stay null',()=>{
 const a=auditionPlan('guide',0),b=auditionPlan('guide',0);
 const before=b.channels[0][17];a.channels[0][17]=1;
 assert.equal(auditionPlan('guide',0).channels[0][17],before);
 const x=envelope('guide',1),y=envelope('guide',1,-1.5);
 assert.equal(x.length,80);assert.equal(x[0].fromMs,0);assert.equal(x.at(-1).toMs,8000);
 assert.ok(Object.isFrozen(x[0]));assert.ok(x.some(i=>i.peakDbfs===null));
 for(const [i,p] of x.entries())for(const k of ['rmsLeftDbfs','rmsRightDbfs','peakDbfs'])
  assert.equal(y[i][k],p[k]===null?null:p[k]-1.5);
});
const tone=(frequency,amp,count)=>Float32Array.from({length:count},(_,i)=>amp*Math.sin(i*frequency*2*Math.PI/RATE));
test('K weighting responds differently at low, midpoint and upper injected frequencies at equal sample peak',()=>{
 const independent=[[70,-26.7],[997,-23.8],[4000,-20.5]];
 for(const [f,expected] of independent){
  const l=tone(f,.08,3*RATE),r=l.map(x=>-.55*x),m=measureStereo(l,r);
  compare(m.lufs,expected);compare(m.samplePeakDbfs,-21.9);
 }
});
test('stereo powers add without channel averaging or phase cancellation',()=>{
 const l=tone(997,.08,RATE*2),r=l.map(x=>-x);
 const same=measureStereo(l,l),counter=measureStereo(l,r),one=measureStereo(l,new Float32Array(l.length));
 compare(same.lufs,counter.lufs,1e-12);compare(same.lufs-one.lufs,10*Math.log10(2),1e-12);
 compare(same.samplePeakDbfs,one.samplePeakDbfs,1e-12);
});
test('static gain recomputes absolute and relative thresholds instead of adding LU to the original result',()=>{
 const l=Float32Array.from({length:frames},(_,i)=>{
  const t=i/RATE,a=t<2.5?.00047:t<4.5?.04:t<6.5?.00047:0;return a*Math.sin(2*Math.PI*997*t);
 });
 const zero=measureStereo(l,l),down=measureStereo(l,l,-8),q=l.map(v=>v*10**(-8/20)),direct=measureStereo(q,q);
 assert.deepEqual([zero.absoluteGatedBlocks,zero.gatedBlocks,down.absoluteGatedBlocks,down.gatedBlocks],[64,23,23,23]);
 assert.ok(Math.abs(down.relativeThresholdLufs-(zero.relativeThresholdLufs-8))>4);
 compare(direct.lufs,down.lufs,1e-6);compare(direct.relativeThresholdLufs,down.relativeThresholdLufs,1e-6);
});
test('silence and incomplete windows do not fabricate loudness but all samples count towards sample peak',()=>{
 const zeros=new Float32Array(RATE);
 const silent=measureStereo(zeros,zeros);
 assert.equal(silent.lufs,null);assert.equal(silent.samplePeakDbfs,null);assert.equal(silent.gatedBlocks,0);assert.equal(silent.availableBlocks,7);
 const short=tone(997,.1,19199);
 assert.equal(measureStereo(short,short).lufs,null);assert.equal(measureStereo(short,short).availableBlocks,0);
 const exact=tone(997,.1,19200),withTail=new Float32Array(19201);withTail.set(exact);withTail[19200]=.4;
 const a=measureStereo(exact,exact),b=measureStereo(withTail,withTail);
 assert.equal(a.availableBlocks,1);assert.equal(b.availableBlocks,1);assert.equal(a.lufs,b.lufs);
 compare(b.samplePeakDbfs,20*Math.log10(.4),1e-6);
});
test('briefs publish acceptance constraints and choices but no solution or per-track results',()=>{
 const g=getStudy('guide'),t=getStudy('transfer');
 assert.equal(g.playbackCeilingDbfs,-.5);assert.deepEqual([g.targetLufs,g.toleranceLu,g.maxSamplePeakDbfs],[-23,.5,-6.5]);
 assert.deepEqual([t.targetLufs,t.toleranceLu,t.maxSamplePeakDbfs],[-19,.5,-4]);
 assert.deepEqual(g.tracks.map(x=>Object.keys(x).sort()),[['id','label'],['id','label']]);
 assert.deepEqual(t.tracks.map(x=>Object.keys(x).sort()),[['id','label'],['id','label']]);
 assert.equal(g.physicalDeliveryVerified,false);assert.equal(grade('guide',emptyDraft('guide')).pass,false);
});
test('foreign/sparse drafts, non-grid values and invalid PCM fail closed',()=>{
 const d=emptyDraft('guide');
 assert.equal(update('guide',d,{kind:'gain',index:0,value:1.1}),d);
 assert.equal(update('guide',d,{kind:'gain',index:0,value:Infinity}),d);
 assert.equal(update('guide',d,{kind:'decision',index:0,value:'qualified'}),d);
 assert.equal(update('guide',d,{kind:'decision',index:2,value:'deliver'}),d);
 assert.equal(grade('transfer',d).integrity,false);assert.equal(grade('guide',{study:'guide',tracks:Array(2)}).integrity,false);
 assert.throws(()=>measure('guide',0,99),RangeError);
 assert.throws(()=>measureStereo(new Float32Array(1),new Float32Array(2)),TypeError);
 assert.throws(()=>measureStereo(Float32Array.of(NaN),Float32Array.of(0)),RangeError);
});

test('meter-only safety applies the same -0.5 dBFS decision for all 244 programme/gain combinations',()=>{
 for(const study of ['guide','transfer'])for(const index of [0,1]){
  const c=getStudy(study),base=auditionPlan(study,index),peak=base.channels.reduce((p,channel)=>{
   let high=p;for(const sample of channel)high=Math.max(high,Math.abs(sample));return high;
  },0);
  const clipThreshold=10**((c.playbackCeilingDbfs+1e-7)/20);
  const allowed=[],blocked=[];
  for(const gainDb of c.gainSteps){
   const m=measure(study,index,gainDb),analytical=peak*10**(gainDb/20)<=clipThreshold;
   assert.equal(m.safeToPlay,analytical);
   (analytical?allowed:blocked).push(gainDb);
  }
  // Verify real buffer eligibility directly on both sides of the boundary,
  // avoiding 244 temporary stereo allocations in the fast-path test.
  assert.ok(allowed.length&&blocked.length);
  const last=allowed.at(-1),first=blocked[0];
  assert.equal(auditionPlan(study,index,last).safeToPlay,true);
  const unsafe=auditionPlan(study,index,first);
  assert.equal(unsafe.safeToPlay,false);assert.equal(unsafe.channels,null);
 }
 const measureBoundary=measure('transfer',1,7.5);
 assert.ok(measureBoundary.samplePeakDbfs>-.5&&measureBoundary.samplePeakDbfs<=-.5+1e-7);
 assert.equal(measureBoundary.safeToPlay,true);
 assert.equal(auditionPlan('transfer',1,7.5).safeToPlay,true);
});
