import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,RATE,MAX_MONITOR_PEAK,PATTERNS,publicMeta,emptyDraft,setCapsule,setBranch,setWidth,render,previewPlan,grade}
  from '../src/mid-side-capture-bay-model.js';

const INFO={
  guide:{front:0,frames:240000,seconds:5,f:500,n:48,amplitudes:[.133333333,.045333333],peaks:[.20309232,.20420970],
    left:[6.01727,16.88675],right:[3.55425,8.50810]},
  transfer:{front:30,frames:264000,seconds:5.5,f:750,n:32,amplitudes:[.109090909,.037090909],peaks:[.17963607,.17663925],
    left:[4.35689,10.81138],right:[7.19866,24.08869]},
};
function example(id,reversed=false){
  const yaw=INFO[id].front;
  return {mid:{slot:'coincident',yaw,pattern:'cardioid'},
    side:{slot:'coincident',yaw:yaw+(reversed?90:-90),pattern:'figure8'},
    L:[1,reversed?-1:1,0,0],R:[1,reversed?1:-1,0,0],widths:reversed?[.40,.75]:[.32,.72]};
}
const eq=(a,b,eps=2e-6)=>{
  assert.equal(a.length,b.length);
  let error=0;
  for(let i=0;i<a.length;i++)error=Math.max(error,Math.abs(a[i]-b[i]));
  assert.ok(error<=eps,String(error));
};
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<=eps,a+' vs '+b);
const scalar=(buf,k)=>Float32Array.from(buf,v=>v*k);
const avg=(a,b)=>Float32Array.from(a,(n,i)=>(n+b[i])/2);
const delay=(buf,n)=>Float32Array.from(buf,(_,i)=>i<n?0:buf[i-n]);
function amplitude(signal,[a,b],hz){
  const from=a*48,to=b*48;
  let cos=0,sin=0;
  for(let i=from;i<to;i++){
    const rad=(i-from)*2*Math.PI*hz/RATE;
    cos+=signal[i]*Math.cos(rad);sin+=signal[i]*Math.sin(rad);
  }
  return Math.hypot(cos,sin)*2/(to-from);
}
function peak(x){
  let out=0; for(const n of x)out=Math.max(out,Math.abs(n));return out;
}
const physicalPeak=x=>Math.max(...x.channels.map(peak));
const checksFor=(c,d)=>grade(c,d).checks;

test('actual rotated world pockets and neutral choices with no raw intended reference or goal map in public metadata',()=>{
  assert.deepEqual(PATTERNS,['cardioid','figure8','omni']);
  for(const [key,x] of Object.entries(INFO)){
    const c=publicMeta(key);
    assert.strictEqual(c,CASES[key]);assert.equal(c.frames,x.frames);assert.equal(c.seconds,x.seconds);
    assert.equal(c.sampleRate,48000);assert.equal(c.frontYaw,x.front);
    assert.equal(c.yaws.length,key==='guide'?8:10);assert.equal(c.yaws[0],x.front-180);assert.equal(c.yaws.at(-1),x.front+135);
    assert.deepEqual(c.mounts.coincident.pos,c.anchor);
    const delta=c.mounts.leftSleeve.pos.map((n,i)=>n-c.anchor[i]);
    close(Math.hypot(...delta),.36);
    assert.notDeepEqual(c.sources.L.pos,c.sources.R.pos);
    for(const key of ['events','positive','foils','reference','intendedM','answer','widths'])assert.ok(!Object.hasOwn(c,key));
    assert.throws(()=>{c.mounts.coincident.pos[0]=999;},TypeError);
  }
  assert.deepEqual(CASES.guide.anchor,[0,0]);
  assert.deepEqual(CASES.transfer.anchor,[1.25,-.5]);
});

for(const [key,info] of Object.entries(INFO))test(key+': two valid capture/patch pairs and changed widths preserve selected raw mono and match monitor RMS',()=>{
  const a=example(key),b=example(key,true);
  assert.equal(grade(key,a).pass,true);
  assert.deepEqual(checksFor(key,b),{input:true,mid:true,side:true,decode:true,mono:true,width:true,monitor:true});
  const renders=['narrow','wide'].map(take=>render(key,a,{take}));
  for(const [i,v] of renders.entries()){
    assert.equal(v.frames,info.frames);assert.equal(v.seconds,info.seconds);
    assert.equal(v.monitor.matched,true);assert.equal(v.monitor.limited,false);
    assert.ok(v.monitor.peak<MAX_MONITOR_PEAK);
    close(v.monitor.peak,info.peaks[i],1e-6);
    assert.ok(v.meters.selectedFoldResidual<2e-7);
    assert.ok(v.meters.intendedMidResidual<2e-7);
    close(v.meters.leftDb,info.left[i],.00002);close(v.meters.rightDb,info.right[i],.00002);
    eq(v.raw.fold,v.raw.M);
    eq(v.raw.fold,avg(v.raw.L,v.raw.R),0);
    eq(v.monitor.fold,avg(v.monitor.L,v.monitor.R),0);
    eq(v.monitor.fold,scalar(v.raw.M,v.monitor.gain));
    assert.ok(!Object.hasOwn(v,'intendedM')&&!Object.hasOwn(v.raw,'reference'));
    assert.ok(physicalPeak(previewPlan(v,'stereo'))<=MAX_MONITOR_PEAK);
  }
  assert.notEqual(renders[0].monitor.gain,renders[1].monitor.gain);
  assert.notEqual(renders[0].raw.L[69000],renders[1].raw.L[69000]);
  close(renders[0].monitor.rms,renders[1].monitor.rms,1e-8);
  b.widths=[...a.widths];
  const mirror=render(key,b);
  eq(renders[0].raw.L,mirror.raw.L);
  eq(renders[0].raw.R,mirror.raw.R);
  eq(renders[0].raw.S,scalar(mirror.raw.S,-1));
});

test('reverse Side alone swaps speakers but passes raw mono; true equivalence requires sign compensation',()=>{
  const d=example('guide'),base=render('guide',d,{take:'wide'});
  d.side.yaw=90;const swap=render('guide',d,{take:'wide'});
  eq(swap.raw.L,base.raw.R);eq(swap.raw.R,base.raw.L);eq(swap.raw.fold,base.raw.M);
  assert.ok(swap.meters.leftDb<-2.5&&swap.meters.rightDb<-2.5);
  assert.deepEqual(checksFor('guide',d),{input:true,mid:true,side:true,decode:false,mono:true,width:false,monitor:true});
  d.L[1]=-1;d.R[1]=1;
  assert.ok(grade('guide',d).pass);
});

test('moving or delaying only the shared Side does not contradict mono identity to selected Mid',()=>{
  const d=example('guide'),c=CASES.guide;
  d.side.slot='leftSleeve';
  let p=render(c,d,{take:'wide'}),g=grade(c,d);
  assert.ok(amplitude(p.raw.S,c.witnessWindows.centerMs,500)>.01);
  eq(p.raw.fold,p.raw.M);
  assert.equal(g.checks.side,false);
  assert.equal(g.checks.mono,true);
  assert.equal(g.checks.mid,true);
  d.side.slot='coincident';d.L[3]=48;d.R[3]=48;
  p=render(c,d,{take:'wide'});g=grade(c,d);
  eq(p.raw.fold,p.raw.M);
  assert.equal(g.checks.side,true);assert.equal(g.checks.mono,true);assert.equal(g.checks.decode,false);
  assert.ok(g.issues.some(i=>i.code==='shared-side-delay'));
});

for(const [key,i] of Object.entries(INFO))test(key+': R Mid-only delay leaves side linkage, notches center f and preserves 2f in actual floating PCM',()=>{
  const d=example(key),c=CASES[key],center=c.witnessWindows.centerMs;
  const base=render(c,d,{take:'wide'});
  d.R[2]=i.n;
  const p=render(c,d,{take:'wide'});
  eq(p.raw.S,base.raw.S,0);
  eq(p.raw.L,base.raw.L,0);
  eq(p.raw.fold,avg(p.raw.M,delay(p.raw.M,i.n)));
  for(const [index,hz] of [i.f,2*i.f].entries())close(amplitude(base.raw.fold,center,hz),i.amplitudes[index],1e-6);
  assert.ok(amplitude(p.raw.fold,center,i.f)<1e-7);
  close(amplitude(p.raw.fold,center,2*i.f),i.amplitudes[1],1e-6);
  assert.ok(peak(p.raw.L)>0&&peak(p.raw.R)>0);
  const g=grade(c,d);
  assert.equal(g.checks.decode,false);
  assert.equal(g.checks.mono,false);
  assert.equal(g.checks.mid,true);assert.equal(g.checks.side,true);
});

test('whole decoded R inversion cancels both central tones while matched stereo still exists; a reflected pole sign is not a delay',()=>{
  for(const [key,i] of Object.entries(INFO)){
    const d=example(key),c=CASES[key],base=render(c,d,{take:'wide'});
    d.R=[-1,1,0,0];
    const p=render(c,d,{take:'wide'});
    eq(p.raw.R,scalar(base.raw.R,-1),0);
    eq(p.raw.fold,scalar(p.raw.S,p.width));
    assert.ok(peak(p.raw.fold)>.03);
    assert.ok(peak(p.raw.L)>0&&peak(p.raw.R)>0);
    assert.ok(amplitude(p.raw.fold,c.witnessWindows.centerMs,i.f)<1e-7);
    assert.ok(amplitude(p.raw.fold,c.witnessWindows.centerMs,i.f*2)<1e-7);
    close(p.monitor.rms,base.monitor.rms,1e-8);
    assert.equal(grade(c,d).checks.mono,false);
  }
});

test('same-side sign, differential Side delay, width-zero and unsigned-polar foils show different independent failures',()=>{
  const d=example('guide');d.R=[1,1,0,0];
  const same=render('guide',d,{take:'wide'});
  eq(same.raw.L,same.raw.R,0);eq(same.raw.fold,same.raw.L,0);
  assert.ok(same.meters.selectedFoldResidual>.04);
  const e=example('transfer'),good=render('transfer',e,{take:'wide'});
  e.R[3]=32;const delayed=render('transfer',e,{take:'wide'});
  const expected=Float32Array.from(delayed.raw.M,(m,j)=>m+delayed.width/2*(delayed.raw.S[j]-(j>=32?delayed.raw.S[j-32]:0)));
  eq(delayed.raw.fold,expected);
  for(const hz of [750,1500])close(amplitude(delayed.raw.fold,CASES.transfer.witnessWindows.centerMs,hz),
    amplitude(good.raw.M,CASES.transfer.witnessWindows.centerMs,hz));
  assert.equal(grade('transfer',e).checks.mono,false);
  e.R[3]=0;e.widths=[0,0];const mono=render('transfer',e);
  eq(mono.raw.M,mono.raw.L,0);
  assert.equal(grade('transfer',e).checks.mono,true);assert.equal(grade('transfer',e).checks.width,false);
  e.widths=[.32,.72];e.side.pattern='unsigned8';
  const unsigned=render('transfer',e,{take:'wide'});
  eq(unsigned.raw.fold,unsigned.raw.M);
  assert.ok(unsigned.meters.rightDb<-2.5);
  assert.equal(grade('transfer',e).checks.side,false);
});

test('held-out copied source orientation can fold to its actual Mid while failing intended capture',()=>{
  const d=example('transfer'),c=CASES.transfer;
  const mid=setCapsule(c,d,'mid',{yaw:0});
  assert.equal(mid.ok,true);
  const side=setCapsule(c,mid.draft,'side',{yaw:-90});
  assert.equal(side.ok,true);
  const p=render(c,side.draft,{take:'wide'}),base=render(c,d,{take:'wide'});
  close(p.meters.intendedMidResidual,.03239890,1e-6);
  assert.ok(p.meters.selectedMidRms>.02);
  eq(p.raw.fold,p.raw.M);
  for(const hz of [750,1500])close(amplitude(p.raw.M,c.witnessWindows.centerMs,hz)/
    amplitude(base.raw.M,c.witnessWindows.centerMs,hz),.9330127019,1e-6);
  const g=grade(c,side.draft);
  assert.equal(g.checks.input,true);assert.equal(g.checks.mid,false);assert.equal(g.checks.mono,true);
  assert.equal(g.checks.side,false);assert.equal(g.pass,false);
});

test('monitor routes are bounded and isolated; matching is not faked by silence, gain limit, or clipping',()=>{
  const d=example('guide'),p=render('guide',d);
  const stereo=previewPlan(p,'stereo'),fold=previewPlan(p,'fold');
  assert.equal(stereo.channels.length,2);assert.equal(fold.channels.length,2);
  assert.ok(stereo.matched&&!fold.matched);
  eq(fold.channels[0],avg(stereo.channels[0],stereo.channels[1]),0);
  for(const mode of ['fold','mid','side','left','right']){
    const v=previewPlan(p,mode);
    assert.equal(v.channels.length,2);
    assert.notStrictEqual(v.channels[0],v.channels[1]);
    eq(v.channels[0],v.channels[1],0);
    assert.ok(physicalPeak(v)<=MAX_MONITOR_PEAK);
  }
  eq(previewPlan(p,'mid').channels[0],p.raw.M);
  const q=emptyDraft();
  const silent=render('guide',q);
  assert.equal(silent.monitor.matched,false);assert.equal(silent.monitor.silent,true);
  assert.equal(checksFor('guide',q).mono,false);
  d.widths=[.01,.01];d.L[0]=0;d.R[0]=0;
  const limited=render('guide',d);
  assert.equal(limited.monitor.limited,true);
  assert.equal(limited.monitor.matched,false);
  assert.ok(limited.monitor.gain<=2&&limited.monitor.peak<=MAX_MONITOR_PEAK);
  stereo.channels[0][0]=17;
  assert.equal(p.monitor.L[0],0);
  p.monitor.L[0]=1;
  const bounded=previewPlan(p,'stereo');
  assert.equal(physicalPeak(bounded),MAX_MONITOR_PEAK);
  assert.equal(bounded.matched,false);
});

test('physical and patch choices are real, independently editable, validated and immutable at the transaction boundary',()=>{
  const d=emptyDraft(),set=setCapsule('guide',d,'mid',{slot:'coincident',yaw:0,pattern:'cardioid'});
  assert.ok(set.ok);assert.deepEqual(d,emptyDraft());
  const r=setBranch('guide',set.draft,'R',{mSign:1,sSign:-1,mDelay:48});
  assert.ok(r.ok);assert.deepEqual(r.draft.R,[1,-1,48,0]);
  assert.ok(setWidth('guide',r.draft,'narrow',.37).ok);
  assert.equal(setBranch('guide',d,'L',{sDelay:25}).reason,'patch-option');
  assert.equal(setCapsule('guide',d,'mid',{yaw:2}).reason,'capsule-option');
  assert.equal(setCapsule('guide',d,'side',{pattern:'unsigned8'}).reason,'capsule-option');
  assert.equal(setWidth('guide',d,'wide',.33333).reason,'width-input');
});
