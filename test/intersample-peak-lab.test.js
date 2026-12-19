import test from 'node:test';
import a from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,measure,measureStereo,calibrationPcm,waveform} from '../src/intersample-peak-lab-model.js';

const P=48000*4, raw={
 guide:[[-3.3648752,-3.3648752],[-3.3648752,-.354141]],
 transfer:[[-4.7000004,-4.7000004],[-3.3648752,-2.116088]],
};
const witness=s=>s==='guide'?{channel:'left',quarterIndex:P+2}:{channel:'right',quarterIndex:P+3};
function build(s,label=['within','above'],anchor=['none',witness(s)],gain=[0,-1]){
 return [0,1].reduce((d,index)=>[{kind:'verdict',value:label[index]},{kind:'witness',value:anchor[index]},{kind:'gain',value:gain[index]}]
 .reduce((r,q)=>update(s,r,{...q,index}),d),emptyDraft(s));
}
const approx=(v,x,delta=2e-5)=>a.ok(Math.abs(v-x)<=delta,String(v)+' vs '+x);
test('whole normalized Float32 calibrations recover signed 4x estimates and carry no listening claim',()=>{
 for(const [s,values] of Object.entries(raw))for(const [i,[peak,tp]] of values.entries()){
  const q=calibrationPcm(s,i);a.equal(q.sampleRate,48000);a.equal(q.frameCount,96000);a.equal(q.calibrationMuted,true);
  for(const ch of q.channels){a.equal(ch.length,q.frameCount);a.equal(Math.abs(ch[0]),0);a.equal(Math.abs(ch.at(-1)),0);}
  const m=measure(s,i);approx(m.samplePeakDbfs,peak);approx(m.truePeakDbtp,tp);
  a.equal(m.oversampleRate,192000);a.equal(m.physicalPeakMeasured,false);a.equal(m.truePeakIsEstimate,true);
  const check=measureStereo(...q.channels);a.deepEqual(m.channels,check.channels);
 }
});
test('guide source equal samples can disagree on reconstructed ceiling',()=>{
 const [x,y]=[measure('guide',0),measure('guide',1)];
 a.equal(x.samplePeakDbfs,y.samplePeakDbfs);
 a.ok(x.sampleMarginDb>0&&y.sampleMarginDb>0&&x.truePeakMarginDb>0&&y.truePeakMarginDb<0);
});
test('plateau visual cardinal nodes reproduce literal original samples and quarter timings',()=>{
 for(const s of Object.keys(raw))for(const i of [0,1])for(const [k,side] of ['left','right'].entries()){
  const w=waveform(s,i,side),pcm=calibrationPcm(s,i).channels[k];
  a.deepEqual([w.startFrame,w.endFrame,w.samples.length,w.reconstructed.length],[48000,48012,13,49]);
  for(const [j,p] of w.reconstructed.entries()){
   a.equal(p.quarterIndex,P+j);a.equal(p.frame,48000+j/4);a.equal(p.isBetween,j%4!==0);
   if(j%4===0){a.equal(w.samples[j/4].frame,p.frame);a.equal(w.samples[j/4].value,p.value);a.equal(p.value,pcm[p.frame]);}
  }
 }
});
test('numeric waveform and metric scale exactly, cloned PCM cannot corrupt the fixed cache',()=>{
 const w=waveform('guide',1),preview=waveform('guide',1,'left',-1),z=10**(-1/20);
 const x=calibrationPcm('guide',1);x.channels[0][48000]=9;
 for(const [i,p] of w.reconstructed.entries())a.equal(preview.reconstructed[i].value,p.value*z);
 a.notEqual(calibrationPcm('guide',1).channels[0][48000],9);
 const raw=measure('guide',1),gain=measure('guide',1,-1);
 approx(gain.truePeakDbtp,raw.truePeakDbtp-1,1e-12);approx(gain.samplePeakDbfs,raw.samplePeakDbfs-1,1e-12);
});
test('the actual signed witness crosses only between two samples below ceiling',()=>{
 for(const s of Object.keys(raw)){
  const w=witness(s),v=waveform(s,1,w.channel),q=v.reconstructed.find(n=>n.quarterIndex===w.quarterIndex);
  const ceiling=10**(getStudy(s).ceilingDbtp/20);
  const edges=v.samples.filter(n=>n.frame===Math.floor(q.frame)||n.frame===Math.ceil(q.frame));
  a.equal(edges.length,2);a.ok(edges.every(x=>Math.abs(x.value)<ceiling));a.ok(Math.abs(q.value)>ceiling);
  a.equal(q.isBetween,true);
  const other=waveform(s,1,w.channel==='left'?'right':'left').reconstructed.find(n=>n.quarterIndex===q.quarterIndex);
  a.ok(Math.abs(other.value)<ceiling);
 }
});
test('valid alternatives—not a single prescribed gain—pass in both cases',()=>{
 for(const s of Object.keys(raw)){
  a.equal(grade(s,build(s)).pass,true);
  a.equal(grade(s,build(s,['within','above'],['none',witness(s)],[-.5,-1.5])).pass,true);
  const offset=s==='guide'?8:6, other={...witness(s),quarterIndex:witness(s).quarterIndex+offset};
  a.equal(grade(s,build(s,['within','above'],['none',other],[0,-1])).pass,true);
 }
});
test('sample-only safe verdict, wrong-channel marker, and on-sample marker independently fail',()=>{
 for(const s of Object.keys(raw)){
  const w=witness(s),flip=w.channel==='left'?'right':'left';
  const wrong=grade(s,build(s,['within','within'],['none',w])).takes[1];
  a.deepEqual(wrong,{verdict:false,witness:true,ceiling:true,retained:true,pass:false});
  const wrongSide=grade(s,build(s,['within','above'],['none',{...w,channel:flip}])).takes[1];
  const onNode=grade(s,build(s,['within','above'],['none',{...w,quarterIndex:P}])).takes[1];
  for(const x of [wrongSide,onNode])a.deepEqual(x,{verdict:true,witness:false,ceiling:true,retained:true,pass:false});
 }
});
test('gain constraints reject both no repair and blanket excessive attenuation',()=>{
 for(const s of Object.keys(raw)){
  const low=grade(s,build(s,['within','above'],['none',witness(s)],[0,-6])).takes[1];
  const high=grade(s,build(s,['within','above'],['none',witness(s)],[0,0])).takes[1];
  a.equal(low.ceiling,true);a.equal(low.retained,false);
  a.equal(high.ceiling,false);a.equal(high.retained,true);
  a.equal(grade(s,build(s,['within','above'],['none',witness(s)],[null,-1])).pass,false);
 }
});
test('sample stereo peaks are max across channels, not correlated sum or gain adjustment to the loud channel only',()=>{
 const aLeft=calibrationPcm('guide',0).channels[0], bLeft=calibrationPcm('guide',1).channels[0];
 const m=measureStereo(aLeft,bLeft), reverse=measureStereo(bLeft,aLeft);
 a.equal(m.truePeakDbtp,reverse.truePeakDbtp);
 a.equal(m.channels.left.truePeakDbtp,reverse.channels.right.truePeakDbtp);
 a.ok(m.channels.right.truePeakDbtp>m.channels.left.truePeakDbtp);
 const silent=measureStereo(new Float32Array(12),new Float32Array(12));
 a.equal(silent.truePeakDbtp,null);a.equal(silent.samplePeakDbfs,null);
});
test('malformed input, structural cheating and tampering stay outside the model',()=>{
 const d=emptyDraft('guide');
 a.equal(update('guide',d,{kind:'gain',index:0,value:99}),d);
 a.equal(update('guide',d,{kind:'verdict',index:0,value:'looks-safe'}),d);
 a.equal(update('guide',d,{kind:'witness',index:0,value:{channel:'left',quarterIndex:P-1}}),d);
 a.equal(update('guide',d,{kind:'witness',index:0,value:{channel:'rear',quarterIndex:P+2}}),d);
 a.equal(grade('transfer',d).integrity,false);a.equal(grade('guide',{study:'guide',takes:Array(2)}).integrity,false);
 a.throws(()=>measureStereo(Float32Array.of(NaN),Float32Array.of(1)),RangeError);
 a.throws(()=>measureStereo(Float32Array.of(1),Float32Array.of(1,2)),TypeError);
 a.throws(()=>waveform('guide',0,'right',NaN),RangeError);
});
